const assert = require("node:assert/strict");
const { Readable } = require("node:stream");
const test = require("node:test");
const proxy = require("../api/proxy.js");

const originalEnv = { ...process.env };

function configureEnvironment() {
  process.env.API_BASE_URL = "https://api.example.test";
  process.env.DASHBOARD_API_TOKEN = "private-dashboard-token-with-at-least-32-characters";
  process.env.DASHBOARD_LOGIN_PASSWORD = "private-dashboard-password";
  process.env.DASHBOARD_SESSION_SECRET = "private-session-signing-key-with-at-least-32-characters";
}

function responseStub() {
  return {
    headers: {},
    setHeader(name, value) { this.headers[name.toLowerCase()] = value; },
    end(value) { this.body = value; },
  };
}

test.afterEach(() => {
  process.env = { ...originalEnv };
});

test("rejects backend requests without a signed dashboard session", async () => {
  configureEnvironment();
  const req = Readable.from([]);
  req.url = "/api/campaigns";
  req.method = "GET";
  req.headers = {};
  const res = responseStub();

  await proxy(req, res);

  assert.equal(res.statusCode, 401);
  assert.deepEqual(JSON.parse(res.body), { detail: "Sign in to continue." });
});

test("sets an HTTP-only session cookie after password verification", async () => {
  configureEnvironment();
  const req = Readable.from([JSON.stringify({ password: process.env.DASHBOARD_LOGIN_PASSWORD })]);
  req.url = "/api/auth/login";
  req.method = "POST";
  req.headers = { "content-type": "application/json", "x-forwarded-proto": "https" };
  const res = responseStub();

  await proxy(req, res);

  assert.equal(res.statusCode, 200);
  assert.match(res.headers["set-cookie"], /HttpOnly/);
  assert.match(res.headers["set-cookie"], /Secure/);
  assert.match(res.headers["set-cookie"], /SameSite=Strict/);
});

test("forwards authenticated requests with the server-side API token", async () => {
  configureEnvironment();
  const secret = process.env.DASHBOARD_SESSION_SECRET;
  const session = proxy.signSession(secret, Date.now() + 60_000);
  const req = Readable.from([]);
  req.url = "/api/campaigns?limit=5";
  req.method = "GET";
  req.headers = { cookie: `dashboard_session=${session}` };
  const res = responseStub();
  const originalFetch = global.fetch;
  let observed;
  global.fetch = async (url, options) => {
    observed = { url: String(url), options };
    return new Response('[{"id":1}]', {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };

  try {
    await proxy(req, res);
  } finally {
    global.fetch = originalFetch;
  }

  assert.equal(observed.url, "https://api.example.test/campaigns?limit=5");
  assert.equal(observed.options.headers.Authorization, `Bearer ${process.env.DASHBOARD_API_TOKEN}`);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.toString(), '[{"id":1}]');
});

test("forwards paths routed through the Vercel proxy rewrite", async () => {
  configureEnvironment();
  const session = proxy.signSession(
    process.env.DASHBOARD_SESSION_SECRET,
    Date.now() + 60_000,
  );
  const req = Readable.from([]);
  req.url = "/api/proxy?__proxy_path=campaigns&limit=5";
  req.method = "GET";
  req.headers = { cookie: `dashboard_session=${session}` };
  const res = responseStub();
  const originalFetch = global.fetch;
  let observedUrl;
  global.fetch = async (url) => {
    observedUrl = String(url);
    return new Response("[]", {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };

  try {
    await proxy(req, res);
  } finally {
    global.fetch = originalFetch;
  }

  assert.equal(observedUrl, "https://api.example.test/campaigns?limit=5");
});

test("reports HTML responses as an API routing error", async () => {
  const { requestJson } = await import("./src/api.js");
  const originalFetch = global.fetch;
  global.fetch = async () =>
    new Response("<!doctype html>", {
      status: 200,
      headers: { "content-type": "text/html" },
    });

  try {
    await assert.rejects(
      requestJson("auth/session"),
      /Expected JSON from \/api\/auth\/session, received text\/html/,
    );
  } finally {
    global.fetch = originalFetch;
  }
});

test("rejects expired and modified session signatures", () => {
  const secret = "private-session-signing-key";
  const expired = proxy.signSession(secret, Date.now() - 1);
  const valid = proxy.signSession(secret, Date.now() + 60_000);

  assert.equal(proxy.hasValidSession(`dashboard_session=${expired}`, secret), false);
  assert.equal(proxy.hasValidSession(`dashboard_session=${valid}x`, secret), false);
  assert.equal(proxy.hasValidSession(`dashboard_session=${valid}`, secret), true);
});
