import { describe, it, expect, vi, afterEach } from "vitest";
import { handleRelayFetch } from "@/relay/fetch-handler";
import { ResponseTooLargeError } from "@/lib/http/safe-fetch";
import { HostNotAllowedError } from "@/lib/security/hosts";

function relayReq(body: unknown) {
  return new Request("http://localhost/relay/fetch", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

afterEach(() => vi.restoreAllMocks());

describe("handleRelayFetch", () => {
  it("blocks non-allowlisted hosts with 403 HOST_NOT_ALLOWED", async () => {
    const res = await handleRelayFetch(relayReq({ url: "https://127.0.0.1/secret" }));
    expect(res.status).toBe(403);
    const payload = (await res.json()) as { ok: boolean; errorCode: string; retryable: boolean };
    expect(payload.ok).toBe(false);
    expect(payload.errorCode).toBe("HOST_NOT_ALLOWED");
    expect(payload.retryable).toBe(false);
  });

  it("maps HostNotAllowedError from fetchFn to 403", async () => {
    const res = await handleRelayFetch(
      relayReq({ url: "https://receipt.ebirr.com/nib/abc" }),
      vi.fn().mockRejectedValue(new HostNotAllowedError()),
    );
    expect(res.status).toBe(403);
  });

  it("maps ResponseTooLargeError to 413 RESPONSE_TOO_LARGE", async () => {
    const res = await handleRelayFetch(
      relayReq({ url: "https://receipt.ebirr.com/nib/abc" }),
      vi.fn().mockRejectedValue(new ResponseTooLargeError()),
    );
    expect(res.status).toBe(413);
    const payload = (await res.json()) as { errorCode: string; retryable: boolean };
    expect(payload.errorCode).toBe("RESPONSE_TOO_LARGE");
    expect(payload.retryable).toBe(false);
  });

  it("maps timeout errors to 504 UPSTREAM_TIMEOUT with retryable=true", async () => {
    const err = new Error("The operation timed out");
    err.name = "TimeoutError";
    const res = await handleRelayFetch(
      relayReq({ url: "https://transactioninfo.ethiotelecom.et/receipt/DET0SAMPLE" }),
      vi.fn().mockRejectedValue(err),
    );
    expect(res.status).toBe(504);
    const payload = (await res.json()) as { errorCode: string; retryable: boolean };
    expect(payload.errorCode).toBe("UPSTREAM_TIMEOUT");
    expect(payload.retryable).toBe(true);
  });

  it("rejects non-object or missing url requests", async () => {
    expect((await handleRelayFetch(relayReq([]))).status).toBe(400);
    expect((await handleRelayFetch(relayReq({ url: "" }))).status).toBe(400);
    expect((await handleRelayFetch(relayReq("{bad-json"))).status).toBe(400);
  });
});
