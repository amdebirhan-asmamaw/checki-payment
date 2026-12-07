/**
 * Direct Telebirr HTML receipt passthrough handler.
 *
 *   GET /telebirr/receipt/:ref
 *
 * Validates the Telebirr receipt code, fetches the official HTML page from
 * `https://transactioninfo.ethiotelecom.et/receipt/{ref}` via `safeFetch`,
 * and returns Ethio Telecom's upstream status code, Content-Type, and raw
 * HTML body unchanged.
 */
import {
  safeFetch,
  MAX_TEXT_BYTES,
  ResponseTooLargeError,
} from "../lib/http/safe-fetch";
import { HostNotAllowedError } from "../lib/security/hosts";
import type { SafeFetchFn } from "./fetch-handler";

const TELEBIRR_RECEIPT_BASE_URL = "https://transactioninfo.ethiotelecom.et/receipt";
const TELEBIRR_REF_RE = /^[A-Z0-9]{6,20}$/;
const MIN_TIMEOUT_MS = 1000;
const MAX_TIMEOUT_MS = 35_000;
const DEFAULT_TIMEOUT_MS = 15_000;
const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36";

function jsonError(
  status: number,
  errorCode: string,
  message: string,
  retryable = false,
): Response {
  return new Response(
    JSON.stringify({ ok: false, errorCode, message, retryable }),
    {
      status,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "no-store",
      },
    },
  );
}

function parseTimeoutMs(requestUrl: string): number {
  const raw = new URL(requestUrl).searchParams.get("timeoutMs");
  if (!raw) return DEFAULT_TIMEOUT_MS;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return DEFAULT_TIMEOUT_MS;
  return Math.max(MIN_TIMEOUT_MS, Math.min(MAX_TIMEOUT_MS, Math.floor(parsed)));
}

function mapTelebirrFetchError(e: unknown): Response {
  if (e instanceof HostNotAllowedError) {
    return jsonError(403, "HOST_NOT_ALLOWED", e.message, false);
  }
  if (e instanceof ResponseTooLargeError) {
    return jsonError(413, "RESPONSE_TOO_LARGE", e.message, false);
  }
  if (
    e instanceof Error &&
    (e.name === "TimeoutError" || e.name === "AbortError" || /timeout/i.test(e.message))
  ) {
    return jsonError(504, "UPSTREAM_TIMEOUT", "Telebirr did not answer in time.", true);
  }
  return jsonError(502, "UPSTREAM_NETWORK_ERROR", "Telebirr could not be reached.", true);
}

export async function handleTelebirrReceipt(
  rawRef: string,
  request: Request,
  fetchFn: SafeFetchFn = safeFetch,
): Promise<Response> {
  let ref: string;
  try {
    ref = decodeURIComponent(rawRef).trim().toUpperCase();
  } catch {
    return jsonError(400, "BAD_REQUEST", "Invalid receipt code.");
  }

  if (!TELEBIRR_REF_RE.test(ref)) {
    return jsonError(400, "BAD_REQUEST", "Invalid receipt code.");
  }

  const targetUrl = `${TELEBIRR_RECEIPT_BASE_URL}/${ref}`;
  const timeoutMs = parseTimeoutMs(request.url);

  try {
    const resp = await fetchFn(targetUrl, {
      headers: {
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "User-Agent": USER_AGENT,
      },
      timeoutMs,
      maxBytes: MAX_TEXT_BYTES,
    });

    return new Response(new Uint8Array(resp.body), {
      status: resp.status,
      headers: {
        "Content-Type": resp.contentType || "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  } catch (e) {
    return mapTelebirrFetchError(e);
  }
}
