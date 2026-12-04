/**
 * ZamZam Bank: receipt links, the numeric receipt id, the JSON record, the
 * masking of the full account number, and the verify / receipt / health
 * paths around them. All data is synthetic (tests/fixtures/zamzam/records.ts).
 */
import { describe, it, expect, afterEach, vi } from "vitest";
import { NextRequest } from "next/server";
import { detectBankFromUrl } from "@/lib/adapters/url-detector";
import { ZamZamParser, maskAccount, checkZamzamId } from "@/lib/parsers/zamzam";
import { getParser } from "@/lib/parsers/registry";
import { Verifier } from "@/lib";
import { isAllowedUrl } from "@/lib/security/hosts";
import { safeFetch } from "@/lib/http/safe-fetch";
import { verificationGate } from "@/lib/core/gate";
import { getBank } from "@/lib/manifest/loader";
import { verificationCacheKey } from "@/lib/receipt-cache";
import { POST as verifyPOST } from "@/app/api/verify/route";
import { POST as batchPOST } from "@/app/api/verify/batch/route";
import "@/lib/parsers";
import {
  SYNTH_ZAMZAM_ACCOUNT,
  SYNTH_ZAMZAM_ACCOUNT_MASKED,
  SYNTH_ZAMZAM_CHARGE,
  SYNTH_ZAMZAM_CREDIT,
  SYNTH_ZAMZAM_DEBIT,
  SYNTH_ZAMZAM_ID,
  SYNTH_ZAMZAM_LINK,
  json,
} from "../fixtures/zamzam/records";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const API = "https://receipt-backend.zamzambank.com.et/api/v1/invoice/";
const BASIC = `Basic ${Buffer.from("zzbmob:zzb@12#2024").toString("base64")}`;

let ipCounter = 0;
function freshIp(): Record<string, string> {
  ipCounter++;
  return { "x-forwarded-for": `10.77.${Math.floor(ipCounter / 250)}.${ipCounter % 250}` };
}

/** fetch stub answering every request with `body`, recording URL + headers. */
function stubFetch(body: string, status = 200) {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: RequestInit) => {
      calls.push({ url: String(url), headers: { ...(init?.headers as Record<string, string>) } });
      return new Response(body, { status, headers: { "content-type": "application/json" } });
    })
  );
  return calls;
}

describe("detectBankFromUrl: ZamZam links", () => {
  it("reads the receipt id from the link", () => {
    expect(detectBankFromUrl(SYNTH_ZAMZAM_LINK)).toEqual({ bank: "zamzam", reference: SYNTH_ZAMZAM_ID });
  });

  it("ignores a trailing slash, a query and a fragment", () => {
    expect(detectBankFromUrl(`${SYNTH_ZAMZAM_LINK}/`)).toEqual({ bank: "zamzam", reference: SYNTH_ZAMZAM_ID });
    expect(detectBankFromUrl(`${SYNTH_ZAMZAM_LINK}?lang=en&x=1`)).toEqual({ bank: "zamzam", reference: SYNTH_ZAMZAM_ID });
    expect(detectBankFromUrl(`${SYNTH_ZAMZAM_LINK}/?utm=a#top`)).toEqual({ bank: "zamzam", reference: SYNTH_ZAMZAM_ID });
    expect(detectBankFromUrl(SYNTH_ZAMZAM_LINK.replace("https://receipt.", "HTTPS://RECEIPT."))).toEqual({ bank: "zamzam", reference: SYNTH_ZAMZAM_ID });
  });

  it("only recognises exactly receipt.zamzambank.com.et and /receipt/{id}", () => {
    expect(detectBankFromUrl(`https://evil.example/receipt/${SYNTH_ZAMZAM_ID}`)).toBeNull();
    expect(detectBankFromUrl(`https://receipt.zamzambank.com.et.evil.example/receipt/${SYNTH_ZAMZAM_ID}`)).toBeNull();
    expect(detectBankFromUrl(`https://x.receipt.zamzambank.com.et/receipt/${SYNTH_ZAMZAM_ID}`)).toBeNull();
    expect(detectBankFromUrl(`https://receipt-backend.zamzambank.com.et/api/v1/invoice/${SYNTH_ZAMZAM_ID}`)).toBeNull();
    expect(detectBankFromUrl("https://receipt.zamzambank.com.et/")).toBeNull();
    expect(detectBankFromUrl(`https://receipt.zamzambank.com.et/other/${SYNTH_ZAMZAM_ID}`)).toBeNull();
    expect(detectBankFromUrl(`https://user:pw@receipt.zamzambank.com.et/receipt/${SYNTH_ZAMZAM_ID}`)).toBeNull();
  });

  it("passes a non-numeric id through so the parser rejects it with a clear message", () => {
    expect(detectBankFromUrl("https://receipt.zamzambank.com.et/receipt/abc")).toEqual({ bank: "zamzam", reference: "abc" });
  });
});

describe("ZamZam receipt id", () => {
  it("accepts digits only, up to 12", () => {
    expect(checkZamzamId(` ${SYNTH_ZAMZAM_ID} `)).toEqual({ ok: true, value: SYNTH_ZAMZAM_ID });
    expect(checkZamzamId("999999999999").ok).toBe(true);
    expect(checkZamzamId("0012345678")).toEqual({ ok: true, value: SYNTH_ZAMZAM_ID });
    expect(checkZamzamId("0")).toEqual({ ok: true, value: "0" });
    for (const bad of ["", "abc", "1234a678", "1234567890123", "12345678-12345690", "1..9", "../1", "12 34", "1e5", "-1"]) {
      expect(checkZamzamId(bad).ok, bad).toBe(false);
    }
  });

  it("builds the backend URL on the fixed host and never puts the credential in it", () => {
    const p = getParser("zamzam")!;
    const url = p.buildUrl(SYNTH_ZAMZAM_ID);
    expect(url).toBe(`${API}${SYNTH_ZAMZAM_ID}`);
    expect(url).not.toMatch(/zzbmob|@|Basic/);
    expect(() => p.buildUrl("../x")).toThrow();
    expect(() => p.buildUrl("1-9")).toThrow();
  });

  it("the backend host is allowlisted; the receipt page host is not fetched", () => {
    expect(isAllowedUrl(`${API}${SYNTH_ZAMZAM_ID}`)).toBe(true);
    expect(isAllowedUrl(`http://receipt-backend.zamzambank.com.et/api/v1/invoice/1`)).toBe(false);
    expect(isAllowedUrl(SYNTH_ZAMZAM_LINK)).toBe(false);
  });
});

describe("maskAccount", () => {
  it("keeps the first digit and the last 4", () => {
    expect(maskAccount(SYNTH_ZAMZAM_ACCOUNT)).toBe(SYNTH_ZAMZAM_ACCOUNT_MASKED);
    expect(maskAccount("1234567")).toBe("1**4567");
    expect(maskAccount("12345")).toBe("*****");
    expect(maskAccount("NULL")).toBeUndefined();
    expect(maskAccount(null)).toBeUndefined();
  });
});

describe("ZamZamParser.parseRecord", () => {
  it("debit: the account holder is the sender, account masked, date only, vat unmapped", () => {
    const { parsed, notFound } = ZamZamParser.parseRecord(json(SYNTH_ZAMZAM_DEBIT), SYNTH_ZAMZAM_ID);
    expect(notFound).toBe(false);
    expect(parsed).toMatchObject({
      verified: true,
      senderName: "TEST HOLDER ONE",
      senderAccount: SYNTH_ZAMZAM_ACCOUNT_MASKED,
      amount: 50,
      currency: "ETB",
      date: "2026-08-26",
      reference: "000TEST00000001",
      transactionType: "TELE BIRR OUT GOING",
    });
    // other_NAME "NULL" is missing, so there is no receiver at all (no empty keys).
    expect("receiverName" in parsed).toBe(false);
    expect("receiverAccount" in parsed).toBe(false);
    expect(parsed.serviceFeeVat).toBeUndefined();
    expect(parsed.serviceFee).toBeUndefined();
    for (const v of Object.values(parsed)) expect(v).not.toBe("NULL");
  });

  it("credit: the account holder is the receiver, other_NAME the sender", () => {
    const { parsed } = ZamZamParser.parseRecord(json(SYNTH_ZAMZAM_CREDIT), "12345679");
    expect(parsed).toMatchObject({
      verified: true,
      senderName: "TEST SENDER TWO",
      receiverName: "TEST HOLDER ONE",
      receiverAccount: SYNTH_ZAMZAM_ACCOUNT_MASKED,
      amount: 1250.5,
    });
    expect("senderAccount" in parsed).toBe(false);
  });

  it("a charge record (CH1) parses like a debit", () => {
    const { parsed } = ZamZamParser.parseRecord(json(SYNTH_ZAMZAM_CHARGE), "12345680");
    expect(parsed).toMatchObject({ verified: true, senderName: "TEST HOLDER ONE", amount: 5, transactionType: "CHARGES" });
  });

  it("keeps the full account number and the names out of raw", () => {
    for (const rec of [SYNTH_ZAMZAM_DEBIT, SYNTH_ZAMZAM_CREDIT]) {
      const { parsed } = ZamZamParser.parseRecord(json(rec), String(rec.id));
      expect(parsed.raw).toBeTruthy();
      expect(parsed.raw).not.toContain(SYNTH_ZAMZAM_ACCOUNT);
      expect(parsed.raw).not.toContain("TEST HOLDER ONE");
      expect(parsed.raw).not.toContain("TEST SENDER TWO");
      expect(JSON.stringify(parsed)).not.toContain(SYNTH_ZAMZAM_ACCOUNT);
    }
  });

  it("null body: not found", () => {
    expect(ZamZamParser.parseRecord("null", SYNTH_ZAMZAM_ID)).toEqual({ parsed: { verified: false }, notFound: true });
    expect(ZamZamParser.parseRecord(" null\n", SYNTH_ZAMZAM_ID).notFound).toBe(true);
  });

  it("a record for another id, an unknown drcr, or junk is never verified", () => {
    expect(ZamZamParser.parseRecord(json(SYNTH_ZAMZAM_DEBIT), "87654321").parsed.verified).toBe(false);
    expect(ZamZamParser.parseRecord(json({ ...SYNTH_ZAMZAM_DEBIT, id: null }), SYNTH_ZAMZAM_ID).parsed.verified).toBe(false);
    for (const body of ["", "{", "[]", "[{}]", "\"x\"", "42", "<html></html>"]) {
      expect(ZamZamParser.parseRecord(body, SYNTH_ZAMZAM_ID).parsed.verified, body).toBe(false);
    }
    // Unknown side: parsed, but no party, so the shared gate fails it.
    const odd = ZamZamParser.parseRecord(json({ ...SYNTH_ZAMZAM_DEBIT, drcr: "X" }), SYNTH_ZAMZAM_ID).parsed;
    expect(verificationGate(odd, { referenceIsOpaqueToken: true, requestedReference: SYNTH_ZAMZAM_ID })).toEqual({ ok: false, reason: "party" });
  });

  it("the gate accepts the record although its reference differs from the id", () => {
    const { parsed } = ZamZamParser.parseRecord(json(SYNTH_ZAMZAM_DEBIT), SYNTH_ZAMZAM_ID);
    expect(verificationGate(parsed, { referenceIsOpaqueToken: true, requestedReference: SYNTH_ZAMZAM_ID })).toEqual({ ok: true });
  });

  it("a zero or missing amount fails the gate", () => {
    const zero = ZamZamParser.parseRecord(json({ ...SYNTH_ZAMZAM_DEBIT, amount: "0" }), SYNTH_ZAMZAM_ID).parsed;
    expect(verificationGate(zero, { referenceIsOpaqueToken: true })).toMatchObject({ ok: false, reason: "amount" });
    const none = ZamZamParser.parseRecord(json({ ...SYNTH_ZAMZAM_DEBIT, amount: "NULL" }), SYNTH_ZAMZAM_ID).parsed;
    expect(verificationGate(none, { referenceIsOpaqueToken: true })).toMatchObject({ ok: false, reason: "amount" });
  });
});

describe("safeFetch: credentials never follow a cross-origin redirect", () => {
  it("drops Authorization on a redirect to another allowlisted host, keeps it on the same origin", async () => {
    const seen: { url: string; auth?: string }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        const h = (init?.headers ?? {}) as Record<string, string>;
        seen.push({ url: String(url), auth: h.Authorization });
        if (seen.length === 1) return new Response(null, { status: 302, headers: { location: `${API}2` } });
        if (seen.length === 2) return new Response(null, { status: 302, headers: { location: "https://cs.bankofabyssinia.com/api/onlineSlip/getDetails/?id=x" } });
        return new Response("{}", { status: 200 });
      })
    );
    await safeFetch(`${API}1`, { headers: { Authorization: BASIC, "User-Agent": "t" }, timeoutMs: 5000, maxBytes: 1024 });
    expect(seen.map((s) => s.auth)).toEqual([BASIC, BASIC, undefined]);
  });
});
