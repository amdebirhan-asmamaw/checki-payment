/**
 * Pure HTTP fetch relay handler for Ethiopian bank & mobile-money endpoints.
 *
 * Security boundaries:
 *   - URL must pass `assertAllowedUrl` (HTTPS + strict host allowlist from banks.json).
 *   - Redirects are followed manually inside `safeFetch` with host re-checks on every hop.
 *   - Inbound headers are filtered to an explicit allowlist of safe bank-request headers.
 *   - Request body, timeout, and upstream response size are strictly capped.
 */
import { readJsonCapped, bodyErrorResponse } from "../lib/http/read-body";
import {
  safeFetch,
  describeFetchError,
  MAX_PDF_BYTES,
  MAX_TEXT_BYTES,
  ResponseTooLargeError,
} from "../lib/http/safe-fetch";
import { HostNotAllowedError } from "../lib/security/hosts";

const MAX_RELAY_BODY_BYTES = 16 * 1024;
const MIN_TIMEOUT_MS = 1000;
const MAX_TIMEOUT_MS = 35_000;
const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_ALLOWED_RESPONSE_BYTES = 8 * 1024 * 1024; // 8 MiB (covers M-Pesa base64 PDF JSON envelope)

const ALLOWED_OUTBOUND_HEADERS = new Set([
  "accept",
  "accept-language",
  "authorization",
  "origin",
  "referer",
  "user-agent",
  "x-app-id",
  "x-app-version",
]);

export interface RelayFetchRequestBody {
  url?: unknown;
  headers?: unknown;
  timeoutMs?: unknown;
  maxBytes?: unknown;
}

export interface RelayFetchSuccessPayload {
  ok: true;
  status: number;
  contentType: string;
  headers: Record<string, string>;
  url: string;
  bodyBase64: string;
  durationMs: number;
}

export interface RelayFetchErrorPayload {
  ok: false;
  errorCode:
    | "BAD_REQUEST"
    | "HOST_NOT_ALLOWED"
    | "RESPONSE_TOO_LARGE"
    | "UPSTREAM_TIMEOUT"
    | "UPSTREAM_NETWORK_ERROR";
  message: string;
  retryable: boolean;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

function sanitizeHeaders(raw: unknown): Record<string, string> | undefined {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v !== "string") continue;
    const lower = k.trim().toLowerCase();
    if (!ALLOWED_OUTBOUND_HEADERS.has(lower)) continue;
    if (/[\r\n]/.test(v)) continue;
    out[k.trim()] = v.slice(0, 1024);
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(raw)));
}

function mapFetchFailure(e: unknown): { status: number; payload: RelayFetchErrorPayload } {
  if (e instanceof HostNotAllowedError) {
    return {
      status: 403,
      payload: {
        ok: false,
        errorCode: "HOST_NOT_ALLOWED",
        message: e.message,
        retryable: false,
      },
    };
  }
  if (e instanceof ResponseTooLargeError) {
    return {
      status: 413,
      payload: {
        ok: false,
        errorCode: "RESPONSE_TOO_LARGE",
        message: e.message,
        retryable: false,
      },
    };
  }
  if (
    e instanceof Error &&
    (e.name === "TimeoutError" || e.name === "AbortError" || /timeout/i.test(e.message))
  ) {
    return {
      status: 504,
      payload: {
        ok: false,
        errorCode: "UPSTREAM_TIMEOUT",
        message: describeFetchError(e),
        retryable: true,
      },
    };
  }
  return {
    status: 502,
    payload: {
      ok: false,
      errorCode: "UPSTREAM_NETWORK_ERROR",
      message: describeFetchError(e),
      retryable: true,
    },
  };
}

export type SafeFetchFn = typeof safeFetch;

export async function handleRelayFetch(
  request: Request,
  fetchFn: SafeFetchFn = safeFetch,
): Promise<Response> {
  let body: RelayFetchRequestBody;
  try {
    body = await readJsonCapped<RelayFetchRequestBody>(request, MAX_RELAY_BODY_BYTES);
  } catch (e) {
    const be = bodyErrorResponse(e);
    if (be) {
      return jsonResponse(
        {
          ok: false,
          errorCode: "BAD_REQUEST",
          message: be.error,
          retryable: false,
        } satisfies RelayFetchErrorPayload,
        be.status,
      );
    }
    throw e;
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return jsonResponse(
      {
        ok: false,
        errorCode: "BAD_REQUEST",
        message: "Request body must be a JSON object.",
        retryable: false,
      } satisfies RelayFetchErrorPayload,
      400,
    );
  }

  if (typeof body.url !== "string" || !body.url.trim()) {
    return jsonResponse(
      {
        ok: false,
        errorCode: "BAD_REQUEST",
        message: "A valid target url string is required.",
        retryable: false,
      } satisfies RelayFetchErrorPayload,
      400,
    );
  }

  const targetUrl = body.url.trim();
  const headers = sanitizeHeaders(body.headers);
  const timeoutMs = clampInt(body.timeoutMs, MIN_TIMEOUT_MS, MAX_TIMEOUT_MS, DEFAULT_TIMEOUT_MS);
  const maxBytes = clampInt(
    body.maxBytes,
    1024,
    MAX_ALLOWED_RESPONSE_BYTES,
    MAX_TEXT_BYTES,
  );

  const startedAt = Date.now();
  try {
    const resp = await fetchFn(targetUrl, { headers, timeoutMs, maxBytes });
    const payload: RelayFetchSuccessPayload = {
      ok: true,
      status: resp.status,
      contentType: resp.contentType,
      headers: resp.headers ?? {},
      url: resp.url,
      bodyBase64: resp.body.toString("base64"),
      durationMs: Date.now() - startedAt,
    };
    return jsonResponse(payload, 200);
  } catch (e) {
    const mapped = mapFetchFailure(e);
    return jsonResponse(mapped.payload, mapped.status);
  }
}
