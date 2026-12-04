import { describe, it, expect, vi } from "vitest";
import { createHandler } from "../src/handler";

const KEY = "passthrough-test-key-0123";
const RECEIPT_HTML = "<html><body><table><tr><td>Invoice No.</td><td>DGS1BJ2WJ3</td></tr></table></body></html>";

function upstream(status = 200, body = RECEIPT_HTML, url = "https://transactioninfo.ethiotelecom.et/receipt/DGS1BJ2WJ3") {
  const response = new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8" } });
  Object.defineProperty(response, "url", { value: url });
  return vi.fn().mockResolvedValue(response);
}

const get = (path: string, auth: string | null = KEY) =>
  new Request(`http://localhost${path}`, { headers: auth ? { authorization: `Bearer ${auth}` } : {} });

describe("Telebirr receipt passthrough", () => {
  it("is open when no key is configured", async () => {
    for (const apiKey of [undefined, "", "   "]) {
      const res = await createHandler({ apiKey, fetchImpl: upstream() })(get("/telebirr/receipt/DGS1BJ2WJ3", null));
      expect(res.status).toBe(200);
    }
  });

  it("serves /health without auth", async () => {
    const res = await createHandler({ apiKey: KEY })(get("/health", null));
    expect(res.status).toBe(200);
  });

  it("returns Ethio Telecom's page unchanged", async () => {
    const fetchImpl = upstream();
    const res = await createHandler({ apiKey: KEY, fetchImpl })(get("/telebirr/receipt/dgs1bj2wj3"));
    expect(fetchImpl).toHaveBeenCalledWith(
      "https://transactioninfo.ethiotelecom.et/receipt/DGS1BJ2WJ3",
      expect.objectContaining({ headers: expect.any(Object) })
    );
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/html");
    expect(await res.text()).toBe(RECEIPT_HTML);
  });

  it("passes Ethio Telecom's status through", async () => {
    const res = await createHandler({ apiKey: KEY, fetchImpl: upstream(404, "Not Found") })(
      get("/telebirr/receipt/DGS1BJ2WJ3")
    );
    expect(res.status).toBe(404);
  });

  it("requires the key when one is configured", async () => {
    const fetchImpl = upstream();
    const handle = createHandler({ apiKey: KEY, fetchImpl });
    expect((await handle(get("/telebirr/receipt/DGS1BJ2WJ3", null))).status).toBe(401);
    expect((await handle(get("/telebirr/receipt/DGS1BJ2WJ3", "wrong-key-0123456789xxxx"))).status).toBe(401);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("also accepts the key in X-Api-Key", async () => {
    const handle = createHandler({ apiKey: KEY, fetchImpl: upstream() });
    const req = new Request("http://localhost/telebirr/receipt/DGS1BJ2WJ3", { headers: { "x-api-key": KEY } });
    expect((await handle(req)).status).toBe(200);
  });

  it("only accepts receipt codes, so it can't be used as an open proxy", async () => {
    const fetchImpl = upstream();
    const handle = createHandler({ apiKey: KEY, fetchImpl });
    for (const path of ["/telebirr/receipt/ab", "/telebirr/receipt/..%2Fadmin", "/telebirr/receipt/A%20B%20C%20D%20E%20F"]) {
      expect((await handle(get(path))).status, path).toBe(400);
    }
    expect((await handle(get("/telebirr/receipt/DGS1BJ2WJ3/x"))).status).toBe(404);
    expect((await handle(get("/anything"))).status).toBe(404);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it("refuses a redirect away from Ethio Telecom", async () => {
    const res = await createHandler({ apiKey: KEY, fetchImpl: upstream(200, "x", "https://evil.example.com/") })(
      get("/telebirr/receipt/DGS1BJ2WJ3")
    );
    expect(res.status).toBe(502);
  });

  it("answers 504 on timeout and 502 when unreachable", async () => {
    const timeout = vi.fn().mockRejectedValue(Object.assign(new Error("timed out"), { name: "TimeoutError" }));
    const down = vi.fn().mockRejectedValue(new Error("ECONNREFUSED"));
    expect((await createHandler({ apiKey: KEY, fetchImpl: timeout })(get("/telebirr/receipt/DGS1BJ2WJ3"))).status).toBe(504);
    expect((await createHandler({ apiKey: KEY, fetchImpl: down })(get("/telebirr/receipt/DGS1BJ2WJ3"))).status).toBe(502);
  });
});
