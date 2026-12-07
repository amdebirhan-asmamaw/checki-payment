/**
 * Payment verification relay service layer tests: auth, routing, and /relay/fetch contract.
 */
import { describe, it, expect, vi, afterEach } from "vitest";
import { createHandler } from "@/service/handler";
import type { SafeFetchFn } from "@/relay/fetch-handler";

const KEY = "service-test-key-0123456789";
let ip = 0;
const nextIp = () => `10.99.${Math.floor(++ip / 250)}.${ip % 250}`;

function request(
  path: string,
  init: RequestInit & { auth?: string | null } = {},
) {
  const headers = new Headers(init.headers);
  headers.set("x-real-ip", nextIp());
  if (init.auth !== null)
    headers.set("authorization", `Bearer ${init.auth ?? KEY}`);
  if (init.body) headers.set("content-type", "application/json");
  return new Request(`http://localhost${path}`, { ...init, headers });
}

afterEach(() => vi.restoreAllMocks());

describe("relay service handler", () => {
  it("refuses a key that is set but too short", () => {
    expect(() => createHandler({ apiKey: "short" })).toThrow(/CHEKI_API_KEY/);
  });

  it("skips auth on /relay/fetch when no key is configured", async () => {
    for (const handle of [createHandler({}), createHandler({ apiKey: "  " })]) {
      const res = await handle(
        request("/relay/fetch", { method: "POST", auth: null, body: "{}" }),
      );
      expect(res.status).toBe(400);
    }
  });

  it("serves /health without auth", async () => {
    const res = await createHandler({ apiKey: KEY })(
      request("/health", { auth: null }),
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      status: string;
      service: string;
      allowlistedHosts: number;
    };
    expect(json.status).toBe("ok");
    expect(json.service).toBe("payment-verification-relay");
    expect(json.allowlistedHosts).toBeGreaterThan(5);
  });

  it("rejects missing or wrong key on /relay/fetch", async () => {
    const handle = createHandler({ apiKey: KEY });
    expect(
      (
        await handle(
          request("/relay/fetch", { method: "POST", auth: null, body: "{}" }),
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await handle(
          request("/relay/fetch", {
            method: "POST",
            auth: "wrong-key-0123456789xx",
            body: "{}",
          }),
        )
      ).status,
    ).toBe(401);
  });

  it("answers 404 for legacy /verify routes and 405 for wrong methods", async () => {
    const handle = createHandler({ apiKey: KEY });
    expect(
      (await handle(request("/verify", { method: "POST", body: "{}" }))).status,
    ).toBe(404);
    expect((await handle(request("/banks", { method: "GET" }))).status).toBe(
      404,
    );
    expect(
      (await handle(request("/relay/fetch", { method: "GET" }))).status,
    ).toBe(405);
  });

  it("relays allowlisted fetches and returns base64 body", async () => {
    const fetchFn: SafeFetchFn = vi.fn().mockResolvedValue({
      status: 200,
      contentType: "application/json",
      headers: {
        "content-type": "application/json",
        "x-bank-trace": "trace-1",
      },
      url: "https://mb.cbe.com.et/api/v1/transactions/public/transaction-detail/abc",
      body: Buffer.from('{"amount":100}'),
    });
    const res = await createHandler({ apiKey: KEY, fetchFn })(
      request("/relay/fetch", {
        method: "POST",
        body: JSON.stringify({
          url: "https://mb.cbe.com.et/api/v1/transactions/public/transaction-detail/abc",
          headers: { "X-App-ID": "test-id", Host: "evil.example" },
          timeoutMs: 8000,
        }),
      }),
    );
    expect(res.status).toBe(200);
    const json = (await res.json()) as {
      ok: boolean;
      status: number;
      headers: Record<string, string>;
      bodyBase64: string;
    };
    expect(json.ok).toBe(true);
    expect(json.status).toBe(200);
    expect(json.headers["x-bank-trace"]).toBe("trace-1");
    expect(Buffer.from(json.bodyBase64, "base64").toString("utf8")).toBe(
      '{"amount":100}',
    );
    expect(fetchFn).toHaveBeenCalledWith(
      "https://mb.cbe.com.et/api/v1/transactions/public/transaction-detail/abc",
      expect.objectContaining({
        headers: { "X-App-ID": "test-id" },
        timeoutMs: 8000,
      }),
    );
  });

  it("serves GET /telebirr/receipt/:ref returning raw HTML and leaves /relay/fetch intact", async () => {
    const html = "<html><body>Telebirr Receipt DGS1BJ2WJ3</body></html>";
    const fetchFn: SafeFetchFn = vi.fn().mockResolvedValue({
      status: 200,
      contentType: "text/html; charset=utf-8",
      headers: { "content-type": "text/html; charset=utf-8" },
      url: "https://transactioninfo.ethiotelecom.et/receipt/DGS1BJ2WJ3",
      body: Buffer.from(html),
    });

    const handle = createHandler({ apiKey: KEY, fetchFn });

    // Unauthorized when apiKey is set
    expect(
      (
        await handle(
          request("/telebirr/receipt/DGS1BJ2WJ3", {
            method: "GET",
            auth: null,
          }),
        )
      ).status,
    ).toBe(401);

    // Wrong HTTP method -> 405
    expect(
      (
        await handle(
          request("/telebirr/receipt/DGS1BJ2WJ3", { method: "POST" }),
        )
      ).status,
    ).toBe(405);

    // Works with Bearer token
    const okBearer = await handle(
      request("/telebirr/receipt/DGS1BJ2WJ3", { method: "GET" }),
    );
    expect(okBearer.status).toBe(200);
    expect(okBearer.headers.get("content-type")).toBe(
      "text/html; charset=utf-8",
    );
    expect(await okBearer.text()).toBe(html);

    // Works with X-Api-Key header
    const okHeader = await handle(
      request("/telebirr/receipt/DGS1BJ2WJ3", {
        method: "GET",
        auth: null,
        headers: { "x-api-key": KEY },
      }),
    );
    expect(okHeader.status).toBe(200);

    // Works without auth when no apiKey is configured
    const openHandle = createHandler({ fetchFn });
    const okOpen = await openHandle(
      request("/telebirr/receipt/DGS1BJ2WJ3", { method: "GET", auth: null }),
    );
    expect(okOpen.status).toBe(200);
    expect(await okOpen.text()).toBe(html);
  });
});
