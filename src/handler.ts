/**
 * Telebirr receipt passthrough.
 *
 * Ethio Telecom's receipt page only answers Ethiopian IP addresses, so servers
 * hosted abroad (Vercel, Render) can't read it. This service runs on an
 * Ethiopian network, fetches the official receipt page and hands it back
 * unchanged. Parsing and validation stay with the caller.
 *
 *   GET /telebirr/receipt/:ref   -> Ethio Telecom's status code and HTML body, as received
 *   GET /health                  -> {"status":"ok"}
 *
 * Open by default. If CHEKI_API_KEY is set, receipt requests must carry it
 * (Authorization: Bearer <key> or X-Api-Key: <key>).
 *
 * Not an open proxy: the upstream is fixed and only receipt codes are accepted.
 */
import { timingSafeEqual } from "node:crypto";

export const DEFAULT_UPSTREAM_URL = "https://transactioninfo.ethiotelecom.et/receipt";
export const REF_PATTERN = /^[A-Z0-9]{6,20}$/;

export interface HandlerOptions {
  /** Optional. Empty or missing means no key is required. */
  apiKey?: string;
  upstreamUrl?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

/** `Authorization: Bearer <key>`, or `X-Api-Key: <key>` (some shared hosts drop Authorization). */
function authorized(request: Request, apiKey: string): boolean {
  const bearer = /^Bearer\s+(.+)$/i.exec((request.headers.get("authorization") ?? "").trim());
  const key = (bearer?.[1] ?? request.headers.get("x-api-key") ?? "").trim();
  if (!key) return false;
  const given = Buffer.from(key);
  const expected = Buffer.from(apiKey);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

const mask = (ref: string) => `****${ref.slice(-4)}`;

export function createHandler(options: HandlerOptions): (request: Request) => Promise<Response> {
  const apiKey = (options.apiKey ?? "").trim();
  const upstream = (options.upstreamUrl || DEFAULT_UPSTREAM_URL).replace(/\/+$/, "");
  const upstreamHost = new URL(upstream).host;
  const timeoutMs = options.timeoutMs ?? 15_000;
  const doFetch = options.fetchImpl ?? fetch;

  return async (request: Request) => {
    const path = new URL(request.url).pathname.replace(/\/+$/, "") || "/";

    if (path === "/health") {
      return request.method === "GET" ? json({ status: "ok" }, 200) : json({ error: "Method not allowed." }, 405);
    }

    const match = /^\/telebirr\/receipt\/([^/]+)$/.exec(path);
    if (!match) return json({ error: "Not found." }, 404);
    if (apiKey && !authorized(request, apiKey)) return json({ error: "Unauthorized." }, 401);
    if (request.method !== "GET") return json({ error: "Method not allowed." }, 405);

    let ref: string;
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
        signal: AbortSignal.timeout(timeoutMs),
      });
      // A redirect must not take the request anywhere but Ethio Telecom.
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
          "Cache-Control": "no-store",
        },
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
