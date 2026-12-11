import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { createWebsiteServer, validateLead } from "../server.js";

const goodLead = {
  name: "Asha Patel", city: "Mumbai", countryCode: "+91", phone: "98675 61744",
  email: "asha@example.com", ageGroup: "26–35", consent: true,
  attribution: { utm_campaign: "mumbai_reels", utm_source: "facebook", fbclid: "abc", ignored: "x" },
};

test("validateLead accepts a good lead and rejects bad ones", () => {
  const ok = validateLead(goodLead);
  assert.deepEqual(ok.errors, []);
  assert.equal(ok.lead.phone, "+919867561744");
  assert.equal(ok.lead.attribution.utm_campaign, "mumbai_reels");
  assert.equal(ok.lead.attribution.ignored, undefined);
  assert.ok(validateLead({ ...goodLead, phone: "123" }).errors.length > 0);
  assert.ok(validateLead({ ...goodLead, email: "nope" }).errors.length > 0);
  assert.ok(validateLead({ ...goodLead, consent: false }).errors.length > 0);
  assert.ok(validateLead({ ...goodLead, name: "" }).errors.length > 0);
});

async function startApp(options) {
  const directory = await mkdtemp(path.join(tmpdir(), "epsilon-lead-test-"));
  const app = createWebsiteServer({
    databasePath: path.join(directory, "db.sqlite"),
    logBootstrap: false,
    logger: { error() {}, info() {} },
    ...options,
  });
  await new Promise((resolve) => app.server.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${app.server.address().port}`;
  const post = (body) => fetch(`${origin}/api/lead`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: origin },
    body: JSON.stringify(body),
  });
  return { app, origin, post };
}

test("stores a lead and forwards it to the Google Sheet webhook with formula-safe cells", async () => {
  const sent = [];
  const fakeFetch = async (url, init) => {
    sent.push({ url, body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };
  const { app, post } = await startApp({ leadWebhookUrl: "https://script.example/exec", leadWebhookSecret: "s3cret", fetch: fakeFetch });
  try {
    const response = await post({ ...goodLead, name: "=HYPERLINK(\"x\")" });
    assert.equal(response.status, 201);
    const data = await response.json();
    assert.equal(data.ok, true);
    await app.idle();
    assert.equal(sent.length, 1);
    assert.equal(sent[0].body.secret, "s3cret");
    assert.equal(sent[0].body.lead.name, "'=HYPERLINK(\"x\")");
    assert.equal(sent[0].body.lead.utm_campaign, "mumbai_reels");
    assert.equal(sent[0].body.lead.phone, "+919867561744");
  } finally {
    await app.close();
  }
});

test("keeps the lead and answers success even when the webhook is down", async () => {
  const { app, post } = await startApp({
    leadWebhookUrl: "https://script.example/exec",
    fetch: async () => { throw new Error("network down"); },
  });
  try {
    const response = await post(goodLead);
    assert.equal(response.status, 201);
    await app.idle();
  } finally {
    await app.close();
  }
});

test("rejects invalid leads, swallows honeypot bots and refuses cross-origin posts", async () => {
  const { app, origin, post } = await startApp({});
  try {
    assert.equal((await post({ ...goodLead, email: "bad" })).status, 400);
    const bot = await post({ ...goodLead, website: "http://spam" });
    assert.equal(bot.status, 200);
    assert.equal((await bot.json()).id, 0);
    const cross = await fetch(`${origin}/api/lead`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "https://evil.example" },
      body: JSON.stringify(goodLead),
    });
    assert.equal(cross.status, 403);
  } finally {
    await app.close();
  }
});
