import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { createWebsiteServer } from "../server.js";

test("bootstraps one employee, provides persistent sessions, and limits failed logins", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "epsilon-employee-test-"));
  const databasePath = path.join(directory, "employees.sqlite");
  const createApp = () => createWebsiteServer({
    databasePath,
    setupToken: "test-only-bootstrap-token",
    logBootstrap: false,
    logger: { error() {}, info() {} },
    secureCookies: false,
  });
  let app = createApp();
  let origin;

  try {
    const startServer = async () => {
      await new Promise((resolve, reject) => {
        app.server.once("error", reject);
        app.server.listen(0, "127.0.0.1", resolve);
      });
      origin = `http://127.0.0.1:${app.server.address().port}`;
    };
    await startServer();

    const request = (endpoint, body, headers = {}) => fetch(`${origin}${endpoint}`, {
      method: body === undefined ? "GET" : "POST",
      headers: body === undefined ? headers : {
        "Content-Type": "application/json",
        Origin: origin,
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });

    const initialStatus = await request("/api/employee/status");
    assert.deepEqual(await initialStatus.json(), {
      authenticated: false,
      email: null,
      setupRequired: true,
    });

    const blockedOrigin = await request("/api/employee/setup", {
      email: "staff@example.com",
      password: "own-pass",
    }, {
      Origin: "https://not-epsilon.example",
      "X-Employee-Setup-Token": "test-only-bootstrap-token",
    });
    assert.equal(blockedOrigin.status, 403);

    const emptyPassword = await request("/api/employee/setup", {
      email: "staff@example.com",
      password: "",
    }, { "X-Employee-Setup-Token": "test-only-bootstrap-token" });
    assert.equal(emptyPassword.status, 400);

    const setup = await request("/api/employee/setup", {
      email: "staff@example.com",
      password: "own-pass",
    }, { "X-Employee-Setup-Token": "test-only-bootstrap-token" });
    assert.equal(setup.status, 201);

    const duplicateSetup = await request("/api/employee/setup", {
      email: "another@example.com",
      password: "Another-fresh-password-123",
    }, { "X-Employee-Setup-Token": "test-only-bootstrap-token" });
    assert.equal(duplicateSetup.status, 409);

    const incorrectLogin = await request("/api/employee/login", {
      email: "staff@example.com",
      password: "incorrect-password",
    });
    assert.equal(incorrectLogin.status, 401);
    assert.equal((await incorrectLogin.json()).message, "Email or password is incorrect.");

    const login = await request("/api/employee/login", {
      email: "STAFF@example.com",
      password: "own-pass",
      remember: true,
    });
    assert.equal(login.status, 200);
    const cookie = login.headers.get("set-cookie");
    assert.match(cookie, /HttpOnly/);
    assert.match(cookie, /SameSite=Strict/);
    assert.match(cookie, /Max-Age=2592000/);

    const status = await request("/api/employee/status", undefined, { Cookie: cookie.split(";")[0] });
    assert.deepEqual(await status.json(), {
      authenticated: true,
      email: "staff@example.com",
      setupRequired: false,
    });

    await app.close();
    app = createApp();
    await startServer();
    const persistedStatus = await request("/api/employee/status", undefined, { Cookie: cookie.split(";")[0] });
    assert.deepEqual(await persistedStatus.json(), {
      authenticated: true,
      email: "staff@example.com",
      setupRequired: false,
    });

    const logout = await request("/api/employee/logout", {}, { Cookie: cookie.split(";")[0] });
    assert.equal(logout.status, 200);
    assert.match(logout.headers.get("set-cookie"), /Max-Age=0/);

    let lastFailure;
    for (let attempt = 0; attempt < 5; attempt += 1) {
      lastFailure = await request("/api/employee/login", {
        email: `unknown-${attempt}@example.com`,
        password: "incorrect-password",
      });
    }
    assert.equal(lastFailure.status, 429);

    const blockedLogin = await request("/api/employee/login", {
      email: "staff@example.com",
      password: "own-pass",
    });
    assert.equal(blockedLogin.status, 429);

    const sourceFile = await request("/server.js");
    assert.equal(sourceFile.status, 404);
    const databaseFile = await request("/data/private/employees.sqlite");
    assert.equal(databaseFile.status, 404);
  } finally {
    if (app) await app.close();
    await rm(directory, { recursive: true, force: true });
  }
});
