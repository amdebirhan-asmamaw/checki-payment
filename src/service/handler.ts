/**
 * cheki verification service: a framework-free request handler built on the
 * Web `Request` / `Response` types, so it runs on Node (src/server.ts) and is
 * testable without a socket.
 *
 *   POST /verify        one receipt   { bank, reference?, accountNumber?, phoneNumber?, qrData? }
 *   POST /verify/batch  up to 20      { receipts: [...] }
 *   GET  /banks         supported banks and their formats
 *   GET  /health        liveness
 *
 * Every route except /health requires `Authorization: Bearer <CHEKI_API_KEY>`.
 * The JSON bodies are the same as cheki's original /api/verify and
 * /api/verify/batch routes.
 */
import { timingSafeEqual } from "node:crypto";
import { Verifier, errorToHttpStatus, errorPayload, getAllBanks } from "../lib";
import { verificationState, type VerifyResult } from "../lib/banks";
import { getCached, setCached, verificationCacheKey } from "../lib/receipt-cache";
import { limiters, rateLimited } from "../lib/rate-limit";
import { readJsonCapped, bodyErrorResponse } from "../lib/http/read-body";
import { formatAccountDigits, isCheckableFormat } from "../lib/manifest/formats";

const MAX_BODY_BYTES = 16 * 1024;
const MAX_BATCH_BODY_BYTES = 64 * 1024;
export const MAX_BATCH_SIZE = 20;

type ReceiptInput = {
  bank: string;
  reference?: string;
  accountNumber?: string;
  phoneNumber?: string;
  qrData?: string;
};

export interface HandlerOptions {
  apiKey: string;
  verifier?: Verifier;
}

function json(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...headers },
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

const str = (v: unknown) => (typeof v === "string" ? v : undefined);

function toInput(raw: unknown): ReceiptInput {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    bank: str(r.bank) ?? "",
    reference: str(r.reference),
    accountNumber: str(r.accountNumber),
    phoneNumber: str(r.phoneNumber),
    qrData: str(r.qrData),
  };
}

async function readBody<T>(request: Request, maxBytes: number): Promise<{ ok: true; body: T } | { ok: false; res: Response }> {
  try {
    return { ok: true, body: await readJsonCapped<T>(request, maxBytes) };
  } catch (e) {
    const be = bodyErrorResponse(e);
    if (be) return { ok: false, res: json({ success: false, error: be.error }, be.status) };
    throw e;
  }
}

async function verifyOne(request: Request, verifier: Verifier): Promise<Response> {
  const limited = rateLimited(limiters.verify, request.headers);
  if (limited) return json(limited.body, limited.status, limited.headers);

  const read = await readBody<Record<string, unknown>>(request, MAX_BODY_BYTES);
  if (!read.ok) return read.res;
  const body = read.body;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return json({ success: false, error: "Request body must be a JSON object." }, 400);
  }

  const input = toInput(body);
  // A receipt is immutable, so a repeat check never needs the bank again.
  const key = verificationCacheKey(input);
  const cached = getCached(key);
  if (cached) {
    return json({ ...cached, cached: true, durationMs: undefined }, 200, { "x-cheki-cache": "hit" });
  }

  const result = await verifier.verify(input);
  if (!result.ok) {
    // Failures are never cached: a timeout or geo-block must retry live.
    return json(errorPayload(result.error), errorToHttpStatus(result.error));
  }

  const payload = { success: true, ...result.value };
  if (verificationState(payload) === "verified") setCached(key, payload);
  return json({ ...payload, cached: false }, 200, { "x-cheki-cache": "miss" });
}

async function verifyBatch(request: Request, verifier: Verifier): Promise<Response> {
  const limited = rateLimited(limiters.batch, request.headers);
  if (limited) return json(limited.body, limited.status, limited.headers);

  const read = await readBody<{ receipts?: unknown }>(request, MAX_BATCH_BODY_BYTES);
  if (!read.ok) return read.res;
  const receipts = read.body && typeof read.body === "object" ? read.body.receipts : undefined;
  if (!Array.isArray(receipts) || receipts.length === 0) {
    return json({ success: false, error: "receipts array is required." }, 400);
  }
  if (receipts.length > MAX_BATCH_SIZE) {
    return json({ success: false, error: `Maximum ${MAX_BATCH_SIZE} receipts per batch.` }, 400);
  }
  // Every receipt counts against the per-IP verify budget too.
  const itemLimited = rateLimited(limiters.verify, request.headers, receipts.length);
  if (itemLimited) return json(itemLimited.body, itemLimited.status, itemLimited.headers);

  const inputs = receipts.map(toInput);
  const keys = inputs.map((r) => verificationCacheKey(r));
  const hits = keys.map((k) => getCached(k));
  const missIndices = hits.flatMap((h, i) => (h ? [] : [i]));
  const fresh = missIndices.length > 0 ? await verifier.verifyBatch(missIndices.map((i) => inputs[i])) : [];

  let cursor = 0;
  type BatchItem = { [key: string]: unknown; success?: boolean };
  const stateOf = (row: BatchItem): Pick<VerifyResult, "success" | "verified" | "decodedOnly" | "parsed"> => ({
    success: row.success === true,
    verified: row.verified === true,
    decodedOnly: row.decodedOnly === true,
    parsed: row.parsed === true,
  });
  const results: BatchItem[] = inputs.map((_, i) => {
    const hit = hits[i];
    if (hit) return { ...hit, cached: true, durationMs: undefined };
    const r = fresh[cursor++];
    if (!r) throw new Error("verifyBatch returned no result for a miss");
    if (!r.ok) return { ...errorPayload(r.error), status: errorToHttpStatus(r.error) };
    const payload = { success: true, ...r.value };
    if (verificationState(payload) === "verified") setCached(keys[i], payload);
    return { ...payload, cached: false };
  });

  const verified = results.filter((row) => verificationState(stateOf(row)) === "verified").length;
  return json({
    success: true,
    results,
    cached: results.filter((r) => r.cached === true).length,
    total: results.length,
    verified,
    failed: results.length - verified,
  });
}

function listBanks(): Response {
  const banks = getAllBanks().map((b) => ({
    id: b.id,
    name: b.name,
    type: b.type,
    status: b.status,
    ...(b.beta ? { beta: true } : {}),
    geoBlocked: b.geoBlocked === true,
    requiresAccount: b.requiresAccount,
    accountDigits: b.accountDigits,
    requiresPhone: b.requiresPhone,
    endpoint: b.endpoint,
    formats: (b.formats ?? []).map((f) => ({
      id: f.id,
      status: f.status,
      label: f.label,
      inputs: f.inputs.map((i) => i.name),
      accountDigits: formatAccountDigits(f),
      responseType: f.responseType,
      supported: isCheckableFormat(b, f),
    })),
  }));
  return json({ banks });
}

export function createHandler(options: HandlerOptions): (request: Request) => Promise<Response> {
  if (!options.apiKey || options.apiKey.length < 16) {
    throw new Error("CHEKI_API_KEY must be set (at least 16 characters).");
  }
  const verifier = options.verifier ?? new Verifier();

  return async (request: Request) => {
    const { pathname } = new URL(request.url);
    const path = pathname.replace(/\/+$/, "") || "/";
    try {
      if (path === "/health" && request.method === "GET") return json({ status: "ok" });

      const route =
        path === "/verify" || path === "/api/verify"
          ? "verify"
          : path === "/verify/batch" || path === "/api/verify/batch"
            ? "batch"
            : path === "/banks" || path === "/api/banks"
              ? "banks"
              : null;
      if (!route) return json({ success: false, error: "Not found." }, 404);
      if (!authorized(request, options.apiKey)) return json({ success: false, error: "Unauthorized." }, 401);

      if (route === "banks") {
        return request.method === "GET" ? listBanks() : json({ success: false, error: "Method not allowed." }, 405);
      }
      if (request.method !== "POST") return json({ success: false, error: "Method not allowed." }, 405);
      return route === "verify" ? await verifyOne(request, verifier) : await verifyBatch(request, verifier);
    } catch {
      return json({ success: false, error: "Internal server error." }, 500);
    }
  };
}
