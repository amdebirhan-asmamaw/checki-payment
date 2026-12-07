import { describe, it, expect, vi, afterEach } from "vitest";
import { handleTelebirrReceipt } from "@/relay/telebirr-handler";
import { ResponseTooLargeError } from "@/lib/http/safe-fetch";
import { HostNotAllowedError } from "@/lib/security/hosts";

function makeReq(path = "/telebirr/receipt/DGS1BJ2WJ3") {
  return new Request(`http://localhost${path}`, { method: "GET" });
}

afterEach(() => vi.restoreAllMocks());

describe("handleTelebirrReceipt", () => {
  it("normalizes lowercase ref and returns upstream HTML and status unchanged", async () => {
    const html = "<html><body><h1>Telebirr Receipt</h1></body></html>";
    const fetchFn = vi.fn().mockResolvedValue({
      status: 200,
      contentType: "text/html; charset=utf-8",
      headers: { "content-type": "text/html; charset=utf-8" },
      url: "https://transactioninfo.ethiotelecom.et/receipt/DGS1BJ2WJ3",
      body: Buffer.from(html, "utf8"),
    });

    const res = await handleTelebirrReceipt("dgs1bj2wj3", makeReq("/telebirr/receipt/dgs1bj2wj3"), fetchFn);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toBe("text/html; charset=utf-8");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.text()).toBe(html);
    expect(fetchFn).toHaveBeenCalledWith(
      "https://transactioninfo.ethiotelecom.et/receipt/DGS1BJ2WJ3",
      expect.objectContaining({ timeoutMs: 15_000 }),
    );
  });

  it("preserves non-200 upstream status codes (e.g. 404) and HTML body", async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      status: 404,
      contentType: "text/html",
      headers: {},
      url: "https://transactioninfo.ethiotelecom.et/receipt/DGS1BJ2WJ3",
      body: Buffer.from("<html>Not Found</html>", "utf8"),
    });

    const res = await handleTelebirrReceipt("DGS1BJ2WJ3", makeReq(), fetchFn);
    expect(res.status).toBe(404);
    expect(await res.text()).toBe("<html>Not Found</html>");
  });

  it("rejects invalid receipt codes with 400 BAD_REQUEST without calling fetchFn", async () => {
    const fetchFn = vi.fn();
    for (const bad of ["abc", "waytoolong1234567890123", "bad-ref!", "%ZZ"]) {
      const res = await handleTelebirrReceipt(bad, makeReq(), fetchFn);
      expect(res.status).toBe(400);
      const payload = (await res.json()) as { ok: boolean; errorCode: string };
      expect(payload.ok).toBe(false);
      expect(payload.errorCode).toBe("BAD_REQUEST");
    }
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it("respects bounded timeoutMs query parameter", async () => {
    const fetchFn = vi.fn().mockResolvedValue({
      status: 200,
      contentType: "text/html",
      headers: {},
      url: "https://transactioninfo.ethiotelecom.et/receipt/DGS1BJ2WJ3",
      body: Buffer.from("ok"),
    });

    await handleTelebirrReceipt(
      "DGS1BJ2WJ3",
      makeReq("/telebirr/receipt/DGS1BJ2WJ3?timeoutMs=90000"),
      fetchFn,
    );
    expect(fetchFn).toHaveBeenCalledWith(
      "https://transactioninfo.ethiotelecom.et/receipt/DGS1BJ2WJ3",
      expect.objectContaining({ timeoutMs: 35_000 }),
    );
  });

  it("maps upstream timeout, network, size, and host errors cleanly", async () => {
    const timeoutErr = new Error("timed out");
    timeoutErr.name = "TimeoutError";
    expect((await handleTelebirrReceipt("DGS1BJ2WJ3", makeReq(), vi.fn().mockRejectedValue(timeoutErr))).status).toBe(504);
    expect((await handleTelebirrReceipt("DGS1BJ2WJ3", makeReq(), vi.fn().mockRejectedValue(new Error("ECONNREFUSED")))).status).toBe(502);
    expect((await handleTelebirrReceipt("DGS1BJ2WJ3", makeReq(), vi.fn().mockRejectedValue(new ResponseTooLargeError()))).status).toBe(413);
    expect((await handleTelebirrReceipt("DGS1BJ2WJ3", makeReq(), vi.fn().mockRejectedValue(new HostNotAllowedError()))).status).toBe(403);
  });
});
