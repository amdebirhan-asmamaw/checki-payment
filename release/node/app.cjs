"use strict";

// src/server.ts
var import_node_http = require("node:http");

// src/handler.ts
var import_node_crypto = require("node:crypto");
var DEFAULT_UPSTREAM_URL = "https://transactioninfo.ethiotelecom.et/receipt";
var REF_PATTERN = /^[A-Z0-9]{6,20}$/;
function json(body, status) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" }
  });
}
function authorized(request, apiKey) {
  const bearer = /^Bearer\s+(.+)$/i.exec((request.headers.get("authorization") ?? "").trim());
  const key = (bearer?.[1] ?? request.headers.get("x-api-key") ?? "").trim();
  if (!key) return false;
  const given = Buffer.from(key);
  const expected = Buffer.from(apiKey);
  return given.length === expected.length && (0, import_node_crypto.timingSafeEqual)(given, expected);
}
var mask = (ref) => `****${ref.slice(-4)}`;
function createHandler(options) {
  const apiKey = (options.apiKey ?? "").trim();
  const upstream = (options.upstreamUrl || DEFAULT_UPSTREAM_URL).replace(/\/+$/, "");
  const upstreamHost = new URL(upstream).host;
  const timeoutMs = options.timeoutMs ?? 15e3;
  const doFetch = options.fetchImpl ?? fetch;
  return async (request) => {
    const path = new URL(request.url).pathname.replace(/\/+$/, "") || "/";
    if (path === "/health") {
      return request.method === "GET" ? json({ status: "ok" }, 200) : json({ error: "Method not allowed." }, 405);
    }
    const match = /^\/telebirr\/receipt\/([^/]+)$/.exec(path);
    if (!match) return json({ error: "Not found." }, 404);
    if (apiKey && !authorized(request, apiKey)) return json({ error: "Unauthorized." }, 401);
    if (request.method !== "GET") return json({ error: "Method not allowed." }, 405);
    let ref;
    try {
      ref = decodeURIComponent(match[1]).trim().toUpperCase();
    } catch {
      return json({ error: "Invalid receipt code." }, 400);
    }
    if (!REF_PATTERN.test(ref)) return json({ error: "Invalid receipt code." }, 400);
    const started = Date.now();
    try {
      const response = await doFetch(`${upstream}/${ref}`, {
        headers: { Accept: "text/html,application/xhtml+xml", "User-Agent": "FriendsBingo/1.0" },
        signal: AbortSignal.timeout(timeoutMs)
      });
      if (response.url && new URL(response.url).host !== upstreamHost) {
        console.warn(`telebirr ${mask(ref)} -> redirected off ${upstreamHost}`);
        return json({ error: "Upstream redirected elsewhere." }, 502);
      }
      const body = await response.text();
      console.log(`telebirr ${mask(ref)} -> ${response.status} in ${Date.now() - started}ms`);
      return new Response(body, {
        status: response.status,
        headers: {
          "Content-Type": response.headers.get("content-type") ?? "text/html; charset=utf-8",
          "Cache-Control": "no-store"
        }
      });
    } catch (error) {
      const timedOut = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
      console.warn(
        `telebirr ${mask(ref)} -> ${timedOut ? "timeout" : "error"}: ${error instanceof Error ? error.message : String(error)}`
      );
      return json({ error: timedOut ? "Telebirr did not answer in time." : "Telebirr could not be reached." }, timedOut ? 504 : 502);
    }
  };
}

// src/server.ts
var handler = createHandler({
  apiKey: (process.env.CHEKI_API_KEY ?? "").trim(),
  timeoutMs: Number(process.env.UPSTREAM_TIMEOUT_MS) || void 0
});
var port = Number(process.env.PORT ?? 8080);
var host = process.env.HOST ?? "0.0.0.0";
var basePath = (process.env.BASE_PATH ?? "").trim().replace(/\/+$/, "");
function stripBasePath(url) {
  if (basePath && (url === basePath || url.startsWith(`${basePath}/`) || url.startsWith(`${basePath}?`))) {
    return url.slice(basePath.length) || "/";
  }
  return url;
}
var server = (0, import_node_http.createServer)((req, res) => {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (typeof value === "string") headers.set(name, value);
  }
  handler(new Request(`http://localhost${stripBasePath(req.url ?? "/")}`, { method: req.method, headers })).then(async (response) => {
    res.statusCode = response.status;
    response.headers.forEach((value, name) => res.setHeader(name, value));
    res.end(Buffer.from(await response.arrayBuffer()));
  }).catch(() => {
    if (!res.headersSent) res.statusCode = 500;
    res.end();
  });
});
server.listen(port, host, () => console.log(`Telebirr receipt passthrough on http://${host}:${port}`));
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
