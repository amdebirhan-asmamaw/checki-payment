/**
 * A Telebirr receipt QR only supplies the transaction number. Everywhere it
 * enters (detection, verifier, API, batch) it must behave exactly like the
 * typed number, and the QR alone must never produce a verified result.
 * Payloads are synthetic (tests/fixtures/telebirr-qr.ts).
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { Verifier } from "@/lib";
import { verificationState } from "@/lib/banks";
import { getBank } from "@/lib/manifest/loader";
import { inputOnlyFormats, isCheckableFormat, isInputOnlyFormat, primaryFormat, secondaryFormats, selectFormat, supportedFormats } from "@/lib/manifest/formats";
import { getAllBanks } from "@/lib";
import { POST as verifyPOST } from "@/app/api/verify/route";
import { POST as batchPOST } from "@/app/api/verify/batch/route";
import { SYNTHETIC_QR, SYNTHETIC_REF, TAG80_VALUE, telebirrQr } from "../fixtures/telebirr-qr";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const RECEIPT_URL = (ref: string) => `https://transactioninfo.ethiotelecom.et/receipt/${ref}`;

/** A Telebirr receipt page for `ref` (synthetic). */
const receiptHtml = (ref: string, status = "Completed") =>
  `<html><title>telebirr receipt</title><table>` +
  `<tr><td>Payer Name</td><td>Test Payer</td></tr>` +
  `<tr><td>Credited Party name</td><td>Test Shop</td></tr>` +
  `<tr><td>transaction status</td><td>${status}</td></tr>` +
  `<tr><td>Invoice No.</td><td>${ref}</td></tr>` +
  `<tr><td>Settled Amount</td><td>101.00 Birr</td></tr>` +
  `</table></html>`;

let ip = 0;
const req = (url: string, body: unknown) =>
  new NextRequest(`https://cheki.et${url}`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-real-ip": `10.88.${Math.floor(++ip / 250)}.${ip % 250}` },
    body: JSON.stringify(body),
  });

describe("Verifier: qrData", () => {
  const v = new Verifier();

  it("looks the transaction number up at Telebirr, like a typed reference", async () => {
    const fetchMock = vi.fn(async () => new Response(receiptHtml(SYNTHETIC_REF), { status: 200, headers: { "content-type": "text/html" } }));
    vi.stubGlobal("fetch", fetchMock);
    const r = await v.verify({ bank: "telebirr", qrData: SYNTHETIC_QR });
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toBe(RECEIPT_URL(SYNTHETIC_REF));
    // Verified because Telebirr's own page confirmed it, through the normal gate.
    expect(r.ok && r.value.verified).toBe(true);
    if (r.ok) {
      expect(r.value.reference).toBe(SYNTHETIC_REF);
      expect(r.value.sourceUrl).toBe(RECEIPT_URL(SYNTHETIC_REF));
      expect(r.value.decodedOnly).toBeUndefined();
    }
  });

  it("no bank named: the QR still goes to Telebirr", async () => {
    const fetchMock = vi.fn(async () => { throw new Error("ETIMEDOUT"); });
    vi.stubGlobal("fetch", fetchMock);
    await v.verify({ bank: "", qrData: SYNTHETIC_QR });
    expect(String((fetchMock.mock.calls[0] as unknown[])[0])).toBe(RECEIPT_URL(SYNTHETIC_REF));
  });

  it("the QR alone never verifies: Telebirr unreachable (geo-block) is a failure, not decodedOnly", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("ETIMEDOUT"); }));
    const r = await v.verify({ bank: "telebirr", qrData: SYNTHETIC_QR });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error.kind).toBe("ENDPOINT_ERROR");
  });

  it("the QR alone never verifies: Telebirr has no such receipt", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html><body>This request is not correct</body></html>", { status: 200, headers: { "content-type": "text/html" } })));
    const r = await v.verify({ bank: "telebirr", qrData: SYNTHETIC_QR });
    expect(r.ok && r.value.verified).toBeFalsy();
  });

  it("a receipt for a different transaction number does not pass the gate", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(receiptHtml("ZZZ9Y8X7W6"), { status: 200, headers: { "content-type": "text/html" } })));
    const r = await v.verify({ bank: "telebirr", qrData: SYNTHETIC_QR });
    expect(r.ok && r.value.verified).toBeFalsy();
  });

  it("a failed transaction does not pass the gate", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(receiptHtml(SYNTHETIC_REF, "Failed"), { status: 200, headers: { "content-type": "text/html" } })));
    const r = await v.verify({ bank: "telebirr", qrData: SYNTHETIC_QR });
    expect(r.ok && r.value.verified).toBeFalsy();
  });

  it("with another bank named it is rejected before any fetch (never sent to BOA's decryptor)", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    for (const bank of ["boa", "cbe", "mpesa"]) {
      const r = await v.verify({ bank, qrData: SYNTHETIC_QR });
      expect(r.ok).toBe(false);
      if (!r.ok) {
        expect(r.error.kind).toBe("MISSING_INPUT");
        expect(r.error.message).toMatch(/Telebirr receipt/);
      }
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("a malformed Telebirr QR is not resolved to a Telebirr reference", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const r = await v.verify({ bank: "telebirr", qrData: telebirrQr(SYNTHETIC_REF, { crc: "0000" }) });
    expect(r.ok).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("manifest: input-only formats", () => {
  const telebirr = getBank("telebirr")!;

  it("Telebirr's receipt QR is input-only, via the HTML receipt, never fetched", () => {
    const qr = telebirr.formats!.find((f) => f.id === "telebirr-receipt-qr")!;
    expect(isInputOnlyFormat(qr)).toBe(true);
    expect(qr.parser).toBeUndefined();
    expect(qr.endpoint).toBeUndefined();
    expect(qr.linkHosts).toBeUndefined();
    expect(supportedFormats(telebirr).map((f) => f.id)).toEqual(["telebirr-receipt-html"]);
    expect(primaryFormat(telebirr)?.id).toBe("telebirr-receipt-html");
    expect(secondaryFormats(telebirr)).toEqual([]);
    expect(inputOnlyFormats(telebirr).map((f) => f.id)).toEqual(["telebirr-receipt-qr"]);
    expect(selectFormat(telebirr, { reference: SYNTHETIC_REF })).toMatchObject({ ok: true, format: { id: "telebirr-receipt-html" } });
  });

  it("every input-only format points at a supported format of the same bank", () => {
    for (const bank of getAllBanks()) {
      for (const f of inputOnlyFormats(bank)) {
        const target = bank.formats!.find((x) => x.id === f.via);
        expect(target, `${bank.id}:${f.id} via ${f.via}`).toBeTruthy();
        expect(isCheckableFormat(bank, f), `${bank.id}:${f.id}`).toBe(true);
        expect(target && isInputOnlyFormat(target)).toBe(false);
      }
    }
  });

  it("the QR format has a dated changelog entry", () => {
    expect(telebirr.endpointHistory?.some((e) => e.formatId === "telebirr-receipt-qr")).toBe(true);
  });
});
