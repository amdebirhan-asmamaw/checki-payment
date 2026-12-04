/**
 * The private service layer: auth, routing and the verify contract.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { createHandler } from "@/service/handler";
import type { Verifier } from "@/lib";

const KEY = "service-test-key-0123456789";
let ip = 0;
const nextIp = () => `10.99.${Math.floor(++ip / 250)}.${ip % 250}`;

function request(path: string, init: RequestInit & { auth?: string | null } = {}) {
  const headers = new Headers(init.headers);
  headers.set("x-real-ip", nextIp());
  if (init.auth !== null) headers.set("authorization", `Bearer ${init.auth ?? KEY}`);
  if (init.body) headers.set("content-type", "application/json");
  return new Request(`http://localhost${path}`, { ...init, headers });
}

function fakeVerifier(result: unknown): Verifier {
  return { verify: vi.fn().mockResolvedValue(result), verifyBatch: vi.fn() } as unknown as Verifier;
}

afterEach(() => vi.restoreAllMocks());

describe("service handler", () => {
  it("refuses to start without a real API key", () => {
    expect(() => createHandler({ apiKey: "" })).toThrow(/CHEKI_API_KEY/);
    expect(() => createHandler({ apiKey: "short" })).toThrow(/CHEKI_API_KEY/);
  });

  it("serves /health without auth", async () => {
    const res = await createHandler({ apiKey: KEY })(request("/health", { auth: null }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });

  it("rejects a missing or wrong key on every other route", async () => {
    const handle = createHandler({ apiKey: KEY });
    for (const path of ["/verify", "/verify/batch", "/banks"]) {
      expect((await handle(request(path, { method: "POST", auth: null, body: "{}" }))).status, path).toBe(401);
      expect((await handle(request(path, { method: "POST", auth: "wrong-key-0123456789xx", body: "{}" }))).status, path).toBe(401);
    }
  });

  it("answers 404 for unknown paths and 405 for the wrong method", async () => {
    const handle = createHandler({ apiKey: KEY });
    expect((await handle(request("/api/ocr", { method: "POST", body: "{}" }))).status).toBe(404);
    expect((await handle(request("/verify"))).status).toBe(405);
    expect((await handle(request("/banks", { method: "POST", body: "{}" }))).status).toBe(405);
  });

  it("lists banks, flagging the geo-blocked wallets", async () => {
    const res = await createHandler({ apiKey: KEY })(request("/banks"));
    const { banks } = (await res.json()) as { banks: { id: string; geoBlocked: boolean }[] };
    expect(banks.find((b) => b.id === "telebirr")?.geoBlocked).toBe(true);
    expect(banks.find((b) => b.id === "cbe")?.geoBlocked).toBe(false);
  });

  it("returns a verified receipt in the cheki JSON shape", async () => {
    const receipt = {
      verified: true,
      bank: "Telebirr",
      bankCode: "telebirr",
      reference: "DET0SAMPLE",
      sourceUrl: "https://transactioninfo.ethiotelecom.et/receipt/DET0SAMPLE",
      amount: 100,
      receiverName: "Sample Name",
    };
    const verifier = fakeVerifier({ ok: true, value: receipt });
    const res = await createHandler({ apiKey: KEY, verifier })(
      request("/verify", { method: "POST", body: JSON.stringify({ bank: "telebirr", reference: "DET0SAMPLE9", fromLink: true }) })
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ success: true, verified: true, amount: 100, cached: false });
    // Only the documented fields reach the verifier; `fromLink` is dropped.
    expect(verifier.verify).toHaveBeenCalledWith({
      bank: "telebirr",
      reference: "DET0SAMPLE9",
      accountNumber: undefined,
      phoneNumber: undefined,
      qrData: undefined,
    });
  });

  it("maps verifier failures to the error payload and status", async () => {
    const verifier = fakeVerifier({
      ok: false,
      error: { kind: "ENDPOINT_ERROR", bank: "Telebirr", message: "Telebirr did not answer." },
    });
    const res = await createHandler({ apiKey: KEY, verifier })(
      request("/verify", { method: "POST", body: JSON.stringify({ bank: "telebirr", reference: "DET0SAMPLE8" }) })
    );
    expect(res.status).toBe(502);
    expect(await res.json()).toMatchObject({ success: false, error: "[Telebirr] Telebirr did not answer." });
  });

  it("rejects a non-object body", async () => {
    const res = await createHandler({ apiKey: KEY })(request("/verify", { method: "POST", body: "[1,2]" }));
    expect(res.status).toBe(400);
  });
});
