/**
 * payment-verification-relay (formerly cheki verification service):
 * Lightweight, framework-free HTTP fetch relay deployed on an Ethiopian server.
 *
 * All verification, QR decoding, parsing, and deposit matching logic lives in
 * Boardverse's backend (`apps/api/src/modules/payment-verifier`). This service
 * strictly authenticates callers and relays allowlisted HTTPS bank fetches.
 *
 *   POST /relay/fetch   fetch an allowlisted bank receipt URL and return raw bytes (base64)
 *   GET  /health        liveness & allowlist count
 */
import { timingSafeEqual } from "node:crypto";
import { allowedHosts } from "../lib/security/hosts";
import { limiters, rateLimited } from "../lib/rate-limit";
import { handleRelayFetch, type SafeFetchFn } from "../relay/fetch-handler";

export interface HandlerOptions {
  /** Shared Bearer secret. Empty or omitted disables auth on /relay/fetch. */
  apiKey?: string;
  fetchFn?: SafeFetchFn;
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...headers,
    },
  });
}

function authorized(request: Request, apiKey: string): boolean {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match) return false;
  const given = Buffer.from(match[1].trim());
  const expected = Buffer.from(apiKey);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export function createHandler(options: HandlerOptions): (request: Request) => Promise<Response> {
  const apiKey = options.apiKey?.trim() ?? "";
  if (apiKey && apiKey.length < 16) {
    throw new Error("CHEKI_API_KEY must be at least 16 characters when set.");
  }

  return async (request: Request) => {
    const { pathname } = new URL(request.url);
    const path = pathname.replace(/\/+$/, "") || "/";

    try {
      if (path === "/health" && request.method === "GET") {
        return json({
          status: "ok",
          service: "payment-verification-relay",
          allowlistedHosts: allowedHosts().size,
        });
      }

      if (path !== "/relay/fetch") {
        return json({ ok: false, errorCode: "NOT_FOUND", message: "Not found." }, 404);
      }

      if (apiKey && !authorized(request, apiKey)) {
        return json({ ok: false, errorCode: "UNAUTHORIZED", message: "Unauthorized." }, 401);
      }

      if (request.method !== "POST") {
        return json({ ok: false, errorCode: "METHOD_NOT_ALLOWED", message: "Method not allowed." }, 405);
      }

      const limited = rateLimited(limiters.relay, request.headers);
      if (limited) return json(limited.body, limited.status, limited.headers);

      return await handleRelayFetch(request, options.fetchFn);
    } catch {
      return json(
        { ok: false, errorCode: "INTERNAL_ERROR", message: "Internal server error." },
        500,
      );
    }
  };
}
