const { createHmac, timingSafeEqual } = require("node:crypto");

const SESSION_COOKIE = "dashboard_session";
const SESSION_DURATION_SECONDS = 8 * 60 * 60;
const MAX_BODY_BYTES = 4 * 1024 * 1024;
const ALLOWED_API_PREFIXES = [
  "campaigns",
  "discovery",
  "exports",
  "influencers",
  "messages",
  "outreach",
];

function configuration() {
  const { API_BASE_URL, DASHBOARD_API_TOKEN, DASHBOARD_LOGIN_PASSWORD, DASHBOARD_SESSION_SECRET } =
    process.env;
  if (!API_BASE_URL || !/^https?:\/\//i.test(API_BASE_URL)) {
    throw new Error("API_BASE_URL must be set to the deployed FastAPI URL.");
  }
  if (!DASHBOARD_API_TOKEN || DASHBOARD_API_TOKEN.length < 32) {
    throw new Error("DASHBOARD_API_TOKEN must contain at least 32 characters.");
  }
  if (!DASHBOARD_LOGIN_PASSWORD || DASHBOARD_LOGIN_PASSWORD.length < 16) {
    throw new Error("DASHBOARD_LOGIN_PASSWORD must contain at least 16 characters.");
  }
  if (!DASHBOARD_SESSION_SECRET || DASHBOARD_SESSION_SECRET.length < 32) {
    throw new Error("DASHBOARD_SESSION_SECRET must contain at least 32 characters.");
  }
  return {
    API_BASE_URL: API_BASE_URL.replace(/\/+$/, ""),
    DASHBOARD_API_TOKEN,
    DASHBOARD_LOGIN_PASSWORD,
    DASHBOARD_SESSION_SECRET,
  };
}

function constantTimeEqual(left, right) {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return (
    leftBuffer.length === rightBuffer.length &&
    timingSafeEqual(leftBuffer, rightBuffer)
  );
}

function signSession(secret, expiresAt) {
  const payload = Buffer.from(String(expiresAt)).toString("base64url");
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

function hasValidSession(cookieHeader, secret, now = Date.now()) {
  const cookie = (cookieHeader || "")
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  if (!cookie) return false;

  const [payload, signature, ...rest] = cookie.slice(SESSION_COOKIE.length + 1).split(".");
  if (!payload || !signature || rest.length) return false;
  const expected = createHmac("sha256", secret).update(payload).digest("base64url");
  if (!constantTimeEqual(signature, expected)) return false;

  const expiresAt = Number(Buffer.from(payload, "base64url").toString("utf8"));
  return Number.isSafeInteger(expiresAt) && expiresAt > now;
}

function cookieOptions(req, maxAge) {
  const secure = req.headers["x-forwarded-proto"] === "https";
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
}

function sendJson(res, status, value, headers = {}) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  for (const [name, value] of Object.entries(headers)) res.setHeader(name, value);
  res.end(JSON.stringify(value));
}

async function readBody(req) {
  if (Buffer.isBuffer(req.body)) {
    if (req.body.length > MAX_BODY_BYTES) throw new Error("Request body exceeds 4 MB.");
    return req.body;
  }
  if (typeof req.body === "string") {
    const body = Buffer.from(req.body);
    if (body.length > MAX_BODY_BYTES) throw new Error("Request body exceeds 4 MB.");
    return body;
  }
  if (req.body !== undefined && req.body !== null) {
    const body = Buffer.from(JSON.stringify(req.body));
    if (body.length > MAX_BODY_BYTES) throw new Error("Request body exceeds 4 MB.");
    return body;
  }

  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buffer.length;
    if (total > MAX_BODY_BYTES) throw new Error("Request body exceeds 4 MB.");
    chunks.push(buffer);
  }
  return Buffer.concat(chunks);
}

async function handler(req, res) {
  let settings;
  try {
    settings = configuration();
  } catch (error) {
    return sendJson(res, 503, { detail: error.message });
  }

  const requestUrl = new URL(req.url, "http://localhost");
  const proxyPath = requestUrl.searchParams.get("__proxy_path");
  const route = (
    proxyPath ?? requestUrl.pathname.replace(/^\/(?:api\/)?/, "")
  ).replace(/^\/+|\/+$/g, "");

  if (route === "auth/login") {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return sendJson(res, 405, { detail: "Method not allowed." });
    }
    let body;
    try {
      body = JSON.parse((await readBody(req)).toString("utf8"));
    } catch {
      return sendJson(res, 400, { detail: "Invalid login request." });
    }
    if (
      typeof body.password !== "string" ||
      !constantTimeEqual(body.password, settings.DASHBOARD_LOGIN_PASSWORD)
    ) {
      return sendJson(res, 401, { detail: "Invalid dashboard password." });
    }
    const expiresAt = Date.now() + SESSION_DURATION_SECONDS * 1000;
    const session = signSession(settings.DASHBOARD_SESSION_SECRET, expiresAt);
    const secure = req.headers["x-forwarded-proto"] === "https";
    const cookie = `${SESSION_COOKIE}=${session}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_DURATION_SECONDS}${secure ? "; Secure" : ""}`;
    return sendJson(res, 200, { authenticated: true }, { "Set-Cookie": cookie });
  }

  if (route === "auth/logout") {
    if (req.method !== "POST") {
      res.setHeader("Allow", "POST");
      return sendJson(res, 405, { detail: "Method not allowed." });
    }
    return sendJson(res, 200, { authenticated: false }, {
      "Set-Cookie": cookieOptions(req, 0),
    });
  }

  if (route === "auth/session") {
    if (req.method !== "GET") {
      res.setHeader("Allow", "GET");
      return sendJson(res, 405, { detail: "Method not allowed." });
    }
    return sendJson(res, 200, {
      authenticated: hasValidSession(
        req.headers.cookie,
        settings.DASHBOARD_SESSION_SECRET,
      ),
    });
  }

  if (!hasValidSession(req.headers.cookie, settings.DASHBOARD_SESSION_SECRET)) {
    return sendJson(res, 401, { detail: "Sign in to continue." });
  }

  const apiPath = route.replace(/^\/+|\/+$/g, "");
  const isAllowed = ALLOWED_API_PREFIXES.some(
    (prefix) => apiPath === prefix || apiPath.startsWith(`${prefix}/`),
  );
  if (!isAllowed) return sendJson(res, 404, { detail: "Not found." });

  const target = new URL(`${settings.API_BASE_URL}/${apiPath}`);
  const forwardedQuery = new URLSearchParams(requestUrl.searchParams);
  forwardedQuery.delete("__proxy_path");
  target.search = forwardedQuery.toString();
  let body;
  try {
    if (req.method !== "GET" && req.method !== "HEAD") {
      body = await readBody(req);
    }
  } catch (error) {
    return sendJson(res, 413, { detail: error.message });
  }

  try {
    const response = await fetch(target, {
      method: req.method,
      headers: {
        Authorization: `Bearer ${settings.DASHBOARD_API_TOKEN}`,
        ...(req.headers["content-type"]
          ? { "Content-Type": req.headers["content-type"] }
          : {}),
      },
      body,
      signal: AbortSignal.timeout(30_000),
    });
    const responseBody = Buffer.from(await response.arrayBuffer());
    res.statusCode = response.status;
    const contentType = response.headers.get("content-type");
    const disposition = response.headers.get("content-disposition");
    if (contentType) res.setHeader("Content-Type", contentType);
    if (disposition) res.setHeader("Content-Disposition", disposition);
    return res.end(responseBody);
  } catch (error) {
    console.error("Dashboard API proxy request failed:", error);
    return sendJson(res, 502, { detail: "Could not connect to the backend API." });
  }
}

module.exports = handler;
module.exports.hasValidSession = hasValidSession;
module.exports.signSession = signSession;
