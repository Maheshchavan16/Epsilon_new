import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, statSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const scrypt = promisify(scryptCallback);
const MAX_BODY_BYTES = 16 * 1024;
const SESSION_COOKIE = "epsilon_session";
const SESSION_HOURS = 8;
const REMEMBER_DAYS = 30;
const FAILED_LOGIN_LIMIT = 5;
const LOCKOUT_MS = 15 * 60 * 1000;
const ATTEMPT_WINDOW_MS = 15 * 60 * 1000;
const MIME_TYPES = new Map([
  [".css", "text/css; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".ico", "image/x-icon"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".png", "image/png"],
  [".svg", "image/svg+xml; charset=utf-8"],
  [".webp", "image/webp"],
  [".txt", "text/plain; charset=utf-8"],
  [".xml", "application/xml; charset=utf-8"],
]);

function hash(value) {
  return createHash("sha256").update(value).digest("hex");
}

function safeEqual(left, right) {
  const leftBuffer = Buffer.from(left || "");
  const rightBuffer = Buffer.from(right || "");
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function sendJson(response, statusCode, data, headers = {}) {
  response.writeHead(statusCode, {
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
    ...headers,
  });
  response.end(JSON.stringify(data));
}

function readJson(request) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let settled = false;

    request.on("data", (chunk) => {
      if (settled) return;
      size += chunk.length;
      if (size > MAX_BODY_BYTES) {
        settled = true;
        reject(Object.assign(new Error("Request body is too large."), { status: 413 }));
        request.resume();
        return;
      }
      chunks.push(chunk);
    });

    request.on("error", (error) => {
      if (settled) return;
      settled = true;
      reject(error);
    });
    request.on("end", () => {
      if (settled) return;
      try {
        const body = Buffer.concat(chunks).toString("utf8");
        settled = true;
        resolve(body ? JSON.parse(body) : {});
      } catch {
        settled = true;
        reject(Object.assign(new Error("Request body must be valid JSON."), { status: 400 }));
      }
    });
  });
}

function parseCookie(request, name) {
  const cookieHeader = request.headers.cookie || "";
  const cookie = cookieHeader.split(";").map((part) => part.trim()).find((part) => part.startsWith(`${name}=`));
  return cookie ? decodeURIComponent(cookie.slice(name.length + 1)) : "";
}

function validEmail(value) {
  return typeof value === "string" && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

const LEAD_ATTRIBUTION_KEYS = [
  "utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term",
  "fbclid", "gclid", "landing_page", "referrer", "page", "event_id",
];
const LEAD_RATE_LIMIT = 20;
const LEAD_RATE_WINDOW_MS = 60 * 60 * 1000;
const FORWARD_RETRY_MS = 10 * 60 * 1000;

function cleanText(value, max) {
  if (typeof value !== "string") return "";
  return value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

// Stops spreadsheet formula injection when a lead lands in Google Sheets.
function safeCell(value) {
  return /^[=+\-@]/.test(value) ? `'${value}` : value;
}

export function validateLead(body) {
  const errors = [];
  const name = cleanText(body.name, 80);
  const city = cleanText(body.city, 60);
  const countryCode = /^\+\d{1,4}$/.test(body.countryCode || "") ? body.countryCode : "+91";
  const phoneDigits = String(body.phone || "").replace(/\D/g, "");
  const email = cleanText(body.email, 254);
  const ageGroup = cleanText(body.ageGroup, 30);
  if (name.length < 2) errors.push("Enter your name.");
  if (!city) errors.push("Choose your city.");
  if (phoneDigits.length < 7 || phoneDigits.length > 15) errors.push("Enter a valid mobile number.");
  if (!validEmail(email)) errors.push("Enter a valid email address.");
  if (body.consent !== true) errors.push("Please accept the consent checkbox.");
  const attribution = {};
  for (const key of LEAD_ATTRIBUTION_KEYS) {
    const value = cleanText(body.attribution?.[key], 300);
    if (value) attribution[key] = value;
  }
  return { errors, lead: { name, city, phone: `${countryCode}${phoneDigits}`, email, ageGroup, attribution } };
}

function applySecurityHeaders(response) {
  // GTM, Meta Pixel (loaded through GTM) and GA4 are allowed here. Inline scripts stay blocked,
  // so use GTM's built-in tag templates (not Custom HTML) for the Meta Pixel.
  const csp = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "script-src 'self' https://www.googletagmanager.com https://connect.facebook.net https://www.google-analytics.com",
    "style-src 'self'",
    "img-src 'self' data: https://www.googletagmanager.com https://www.google-analytics.com https://www.facebook.com https://*.google-analytics.com",
    "connect-src 'self' https://www.googletagmanager.com https://*.google-analytics.com https://*.analytics.google.com https://www.facebook.com https://connect.facebook.net",
    "font-src 'self'",
    "frame-src https://www.googletagmanager.com",
    "frame-ancestors 'none'",
    "form-action 'self' mailto:",
  ].join("; ");
  response.setHeader("Content-Security-Policy", csp);
  response.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  response.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  response.setHeader("X-Content-Type-Options", "nosniff");
  response.setHeader("X-Frame-Options", "DENY");
}

export function createWebsiteServer(options = {}) {
  const databasePath = options.databasePath || process.env.EPSILON_DB_PATH || path.join(ROOT, "data", "private", "employees.sqlite");
  const logger = options.logger || console;
  const secureCookies = options.secureCookies ?? process.env.EPSILON_COOKIE_SECURE === "true";
  const configuredOrigin = options.publicOrigin || process.env.EPSILON_PUBLIC_ORIGIN;
  const webhookUrl = options.leadWebhookUrl ?? process.env.EPSILON_LEAD_WEBHOOK_URL ?? "";
  const webhookSecret = options.leadWebhookSecret ?? process.env.EPSILON_LEAD_WEBHOOK_SECRET ?? "";
  const doFetch = options.fetch || globalThis.fetch;

  mkdirSync(path.dirname(databasePath), { recursive: true });
  const database = new DatabaseSync(databasePath);
  database.exec(`
    PRAGMA foreign_keys = ON;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS employees (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      email TEXT NOT NULL UNIQUE,
      password_salt TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS employee_sessions (
      token_hash TEXT PRIMARY KEY,
      employee_id INTEGER NOT NULL REFERENCES employees(id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      remember_me INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS leads (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      created_at TEXT NOT NULL,
      name TEXT NOT NULL,
      city TEXT NOT NULL,
      phone TEXT NOT NULL,
      email TEXT NOT NULL,
      age_group TEXT NOT NULL DEFAULT '',
      attribution TEXT NOT NULL DEFAULT '{}',
      forward_status TEXT NOT NULL DEFAULT 'pending',
      forward_attempts INTEGER NOT NULL DEFAULT 0
    );
  `);

  let bootstrapToken = null;
  const employeeCount = database.prepare("SELECT COUNT(*) AS count FROM employees").get().count;
  if (employeeCount === 0) {
    bootstrapToken = options.setupToken || randomBytes(32).toString("base64url");
    if (options.logBootstrap !== false) {
      logger.info(`Initial employee setup token: ${bootstrapToken}`);
    }
  }

  const failedAttempts = new Map();
  const insertEmployee = database.prepare(
    "INSERT INTO employees (id, email, password_salt, password_hash, created_at) VALUES (1, ?, ?, ?, ?)",
  );
  const findEmployee = database.prepare("SELECT id, email, password_salt, password_hash FROM employees WHERE email = ?");
  const findSession = database.prepare(`
    SELECT employee_sessions.token_hash, employee_sessions.expires_at, employees.email
    FROM employee_sessions
    JOIN employees ON employees.id = employee_sessions.employee_id
    WHERE employee_sessions.token_hash = ? AND employee_sessions.expires_at > ?
  `);
  const deleteSession = database.prepare("DELETE FROM employee_sessions WHERE token_hash = ?");

  const insertLead = database.prepare(
    "INSERT INTO leads (created_at, name, city, phone, email, age_group, attribution) VALUES (?, ?, ?, ?, ?, ?, ?)",
  );
  const markLead = database.prepare("UPDATE leads SET forward_status = ?, forward_attempts = forward_attempts + 1 WHERE id = ?");
  const unsentLeads = database.prepare(
    "SELECT * FROM leads WHERE forward_status != 'sent' AND forward_attempts < 20 ORDER BY id LIMIT 50",
  );
  const leadHits = new Map();
  const pendingForwards = new Set();

  function leadRateLimited(request) {
    const key = hash(request.socket.remoteAddress || "unknown");
    const now = Date.now();
    const entry = leadHits.get(key);
    if (!entry || entry.resetAt <= now) {
      leadHits.set(key, { count: 1, resetAt: now + LEAD_RATE_WINDOW_MS });
      return false;
    }
    entry.count += 1;
    return entry.count > LEAD_RATE_LIMIT;
  }

  // Sends one lead to the Google Apps Script web app, which appends a Sheet row and emails the team.
  async function forwardLead(row) {
    if (!webhookUrl) return;
    try {
      const attribution = JSON.parse(row.attribution || "{}");
      const payload = {
        secret: webhookSecret,
        lead: {
          id: row.id,
          created_at: row.created_at,
          name: safeCell(row.name),
          city: safeCell(row.city),
          phone: row.phone, // already validated as +digits; the Sheet column is formatted as plain text
          email: safeCell(row.email),
          age_group: safeCell(row.age_group),
          ...Object.fromEntries(Object.entries(attribution).map(([key, value]) => [key, safeCell(value)])),
        },
      };
      const result = await doFetch(webhookUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(10000),
      });
      const text = await result.text();
      if (!result.ok || !/"ok"\s*:\s*true/.test(text)) throw new Error(`Webhook replied ${result.status}`);
      markLead.run("sent", row.id);
    } catch (error) {
      markLead.run("failed", row.id);
      logger.error(`Lead ${row.id} could not be forwarded to the Google Sheet webhook. It is safe in the database and will be retried.`, error.message);
    }
  }

  function trackForward(row) {
    const task = forwardLead(row).finally(() => pendingForwards.delete(task));
    pendingForwards.add(task);
    return task;
  }

  function retryUnsentLeads() {
    if (!webhookUrl) return;
    for (const row of unsentLeads.all()) trackForward(row);
  }
  retryUnsentLeads();
  const retryTimer = setInterval(retryUnsentLeads, FORWARD_RETRY_MS);
  retryTimer.unref();

  function getCurrentEmployee(request) {
    const token = parseCookie(request, SESSION_COOKIE);
    if (!token) return null;
    const tokenHash = hash(token);
    const session = findSession.get(tokenHash, Date.now());
    if (!session) {
      deleteSession.run(tokenHash);
      return null;
    }
    return { email: session.email, tokenHash };
  }

  function requestOriginIsValid(request) {
    const origin = request.headers.origin;
    const host = request.headers.host;
    if (!origin || !host) return false;
    const protocol = request.socket.encrypted ? "https" : "http";
    return origin === (configuredOrigin || `${protocol}://${host}`);
  }

  function setSessionCookie(response, token, maxAge) {
    const attributes = [
      `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
      "Path=/",
      "HttpOnly",
      "SameSite=Strict",
    ];
    if (maxAge) attributes.push(`Max-Age=${maxAge}`);
    if (secureCookies) attributes.push("Secure");
    response.setHeader("Set-Cookie", attributes.join("; "));
  }

  function clearSessionCookie(response) {
    const attributes = [`${SESSION_COOKIE}=`, "Path=/", "HttpOnly", "SameSite=Strict", "Max-Age=0"];
    if (secureCookies) attributes.push("Secure");
    response.setHeader("Set-Cookie", attributes.join("; "));
  }

  function rateLimitKey(request, email) {
    const addressHash = hash(request.socket.remoteAddress || "unknown");
    return `${addressHash}:${email}`;
  }

  function currentAttemptBucket(key) {
    const now = Date.now();
    const stored = failedAttempts.get(key);
    if (!stored || stored.windowEndsAt <= now) {
      const fresh = { count: 0, windowEndsAt: now + ATTEMPT_WINDOW_MS, lockedUntil: 0 };
      failedAttempts.set(key, fresh);
      return fresh;
    }
    return stored;
  }

  function recordFailedAttempt(key) {
    const bucket = currentAttemptBucket(key);
    bucket.count += 1;
    if (bucket.count >= FAILED_LOGIN_LIMIT) bucket.lockedUntil = Date.now() + LOCKOUT_MS;
    return bucket.lockedUntil > Date.now();
  }

  async function handleApi(request, response, url) {
    if (url.pathname === "/api/employee/status" && request.method === "GET") {
      const currentEmployee = getCurrentEmployee(request);
      const count = database.prepare("SELECT COUNT(*) AS count FROM employees").get().count;
      sendJson(response, 200, {
        authenticated: Boolean(currentEmployee),
        email: currentEmployee?.email || null,
        setupRequired: count === 0,
      });
      return;
    }

    if (!["POST"].includes(request.method)) {
      sendJson(response, 405, { message: "Method not allowed." }, { Allow: "GET, POST" });
      return;
    }

    if (!requestOriginIsValid(request)) {
      sendJson(response, 403, { message: "This request was not accepted. Reload the page and try again." });
      return;
    }

    if (request.headers["content-type"]?.split(";")[0] !== "application/json") {
      sendJson(response, 415, { message: "This endpoint accepts JSON requests only." });
      return;
    }

    const body = await readJson(request);

    if (url.pathname === "/api/lead") {
      if (leadRateLimited(request)) {
        sendJson(response, 429, { message: "Too many enquiries from this connection. Please call or WhatsApp Epsilon instead." });
        return;
      }
      if (body.website) {
        // Hidden honeypot field: real visitors never fill it. Pretend success so bots move on.
        sendJson(response, 200, { ok: true, id: 0 });
        return;
      }
      const { errors, lead } = validateLead(body);
      if (errors.length > 0) {
        sendJson(response, 400, { message: errors[0], errors });
        return;
      }
      const createdAt = new Date().toISOString();
      const info = insertLead.run(createdAt, lead.name, lead.city, lead.phone, lead.email, lead.ageGroup, JSON.stringify(lead.attribution));
      const id = Number(info.lastInsertRowid);
      trackForward({
        id, created_at: createdAt, name: lead.name, city: lead.city, phone: lead.phone,
        email: lead.email, age_group: lead.ageGroup, attribution: JSON.stringify(lead.attribution),
      });
      sendJson(response, 201, { ok: true, id });
      return;
    }

    if (url.pathname === "/api/employee/setup") {
      const count = database.prepare("SELECT COUNT(*) AS count FROM employees").get().count;
      if (count > 0 || !bootstrapToken) {
        sendJson(response, 409, { message: "Initial employee setup has already been completed." });
        return;
      }

      const suppliedToken = request.headers["x-employee-setup-token"];
      if (!safeEqual(suppliedToken, bootstrapToken)) {
        sendJson(response, 401, { message: "The one-time setup token is incorrect." });
        return;
      }

      if (!validEmail(body.email)) {
        sendJson(response, 400, { message: "Enter a valid email address." });
        return;
      }
      if (typeof body.password !== "string" || body.password.length < 1 || body.password.length > 128) {
        sendJson(response, 400, { message: "Choose a password between 1 and 128 characters." });
        return;
      }

      const salt = randomBytes(16);
      const passwordHash = await scrypt(body.password, salt, 64, {
        N: 16384,
        r: 8,
        p: 1,
        maxmem: 64 * 1024 * 1024,
      });
      try {
        insertEmployee.run(body.email.trim().toLocaleLowerCase(), salt.toString("base64"), passwordHash.toString("base64"), new Date().toISOString());
      } catch (error) {
        if (error.code === "SQLITE_CONSTRAINT_PRIMARYKEY" || error.code === "SQLITE_CONSTRAINT_UNIQUE") {
          sendJson(response, 409, { message: "Initial employee setup has already been completed." });
          return;
        }
        throw error;
      }

      bootstrapToken = null;
      sendJson(response, 201, { created: true });
      return;
    }

    if (url.pathname === "/api/employee/login") {
      const email = typeof body.email === "string" ? body.email.trim().toLocaleLowerCase() : "";
      const keys = [...new Set([rateLimitKey(request, email), rateLimitKey(request, "*")])];
      if (keys.some((key) => currentAttemptBucket(key).lockedUntil > Date.now())) {
        sendJson(response, 429, { message: "Too many sign-in attempts. Try again in 15 minutes." });
        return;
      }

      const employee = findEmployee.get(email);
      const salt = employee ? Buffer.from(employee.password_salt, "base64") : Buffer.alloc(16);
      const passwordHash = await scrypt(typeof body.password === "string" ? body.password : "", salt, 64, {
        N: 16384,
        r: 8,
        p: 1,
        maxmem: 64 * 1024 * 1024,
      });
      const hashMatches = employee
        ? safeEqual(passwordHash, Buffer.from(employee.password_hash, "base64"))
        : safeEqual(passwordHash, Buffer.alloc(64));

      if (!employee || !hashMatches) {
        let isLocked = false;
        keys.forEach((key) => {
          isLocked = recordFailedAttempt(key) || isLocked;
        });
        sendJson(response, isLocked ? 429 : 401, {
          message: isLocked ? "Too many sign-in attempts. Try again in 15 minutes." : "Email or password is incorrect.",
        });
        return;
      }

      keys.forEach((key) => failedAttempts.delete(key));
      const remember = body.remember === true;
      const durationSeconds = remember ? REMEMBER_DAYS * 24 * 60 * 60 : SESSION_HOURS * 60 * 60;
      const token = randomBytes(32).toString("base64url");
      const now = Date.now();
      database.prepare(`
        INSERT INTO employee_sessions (token_hash, employee_id, expires_at, created_at, remember_me)
        VALUES (?, ?, ?, ?, ?)
      `).run(hash(token), employee.id, now + durationSeconds * 1000, now, Number(remember));
      database.prepare("DELETE FROM employee_sessions WHERE expires_at <= ?").run(now);
      setSessionCookie(response, token, remember ? durationSeconds : 0);
      sendJson(response, 200, { authenticated: true, email: employee.email });
      return;
    }

    if (url.pathname === "/api/employee/logout") {
      const currentEmployee = getCurrentEmployee(request);
      if (currentEmployee) deleteSession.run(currentEmployee.tokenHash);
      clearSessionCookie(response);
      sendJson(response, 200, { signedOut: true });
      return;
    }

    sendJson(response, 404, { message: "API endpoint not found." });
  }

  async function serveStatic(request, response, pathname) {
    if (!["GET", "HEAD"].includes(request.method)) {
      sendJson(response, 405, { message: "Method not allowed." }, { Allow: "GET, HEAD" });
      return;
    }

    const safePathname = pathname === "/" ? "/index.html" : pathname;
    let decodedPath;
    try {
      decodedPath = decodeURIComponent(safePathname);
    } catch {
      sendJson(response, 400, { message: "Invalid URL path." });
      return;
    }

    const relativePath = path.normalize(decodedPath.replace(/^[/\\]+/, ""));
    const normalizedRelativePath = relativePath.replace(/\\/g, "/").toLocaleLowerCase();
    const filePath = path.resolve(ROOT, relativePath);
    const relativeToRoot = path.relative(ROOT, filePath);
    if (
      relativeToRoot.startsWith("..")
      || path.isAbsolute(relativeToRoot)
      || normalizedRelativePath.startsWith("data/private/")
      || normalizedRelativePath.startsWith("node_modules/")
      || normalizedRelativePath.startsWith("tests/")
      || normalizedRelativePath.startsWith(".git/")
      || ["server.js", "package.json", "package-lock.json", "tailwind.config.cjs", ".gitignore"].includes(normalizedRelativePath)
    ) {
      sendJson(response, 404, { message: "Not found." });
      return;
    }

    const contentType = MIME_TYPES.get(path.extname(filePath).toLocaleLowerCase());
    if (!contentType || !existsSync(filePath) || !statSync(filePath).isFile()) {
      sendJson(response, 404, { message: "Not found." });
      return;
    }

    const fileStats = statSync(filePath);
    response.writeHead(200, {
      "Cache-Control": contentType.startsWith("image/") ? "public, max-age=86400" : "no-cache",
      "Content-Length": fileStats.size,
      "Content-Type": contentType,
    });
    if (request.method === "HEAD") {
      response.end();
      return;
    }

    const stream = createReadStream(filePath);
    stream.on("error", (error) => {
      logger.error("Static file read failed.", error);
      if (!response.headersSent) sendJson(response, 500, { message: "The requested file could not be served." });
      else response.destroy(error);
    });
    stream.pipe(response);
  }

  const server = http.createServer((request, response) => {
    applySecurityHeaders(response);
    let url;
    try {
      url = new URL(request.url, "http://localhost");
    } catch {
      sendJson(response, 400, { message: "Invalid request URL." });
      return;
    }

    if (url.pathname.startsWith("/api/")) {
      handleApi(request, response, url).catch((error) => {
        logger.error("Employee API request failed.", error);
        if (!response.headersSent) {
          const statusCode = Number.isInteger(error.status) ? error.status : 500;
          sendJson(response, statusCode, {
            message: statusCode >= 500 ? "The employee request could not be completed." : error.message,
          });
        } else {
          response.destroy(error);
        }
      });
      return;
    }

    serveStatic(request, response, url.pathname).catch((error) => {
      logger.error("Static website request failed.", error);
      if (!response.headersSent) sendJson(response, 500, { message: "The requested page could not be served." });
      else response.destroy(error);
    });
  });

  return {
    server,
    idle() {
      return Promise.allSettled([...pendingForwards]);
    },
    close() {
      clearInterval(retryTimer);
      return new Promise((resolve, reject) => {
        server.close((error) => {
          database.close();
          if (error) reject(error);
          else resolve();
        });
      });
    },
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const host = process.env.EPSILON_HOST || "127.0.0.1";
  const port = Number(process.env.PORT || 8000);
  const app = createWebsiteServer();
  app.server.listen(port, host, () => {
    console.info(`Epsilon Clubs site ready at http://${host}:${port}`);
  });
}
