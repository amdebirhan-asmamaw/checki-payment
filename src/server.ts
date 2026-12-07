/**
 * Node entrypoint: adapts node:http to the Web-standard handler.
 *
 *   RELAY_API_KEY / CHEKI_API_KEY
 *                   optional shared secret for callers (Authorization: Bearer ...);
 *                   unset leaves /relay/fetch unauthenticated
 *   PORT            default 8080
 *   HOST            default 0.0.0.0
 *
 * Telebirr and M-Pesa only answer Ethiopian IPs: run this on an Ethiopian
 * network for those. Every other bank works from anywhere.
 */
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { Readable } from "node:stream";
import { createHandler } from "./service/handler";

const apiKey = process.env.RELAY_API_KEY?.trim() || process.env.CHEKI_API_KEY?.trim() || "";
const handler = createHandler({ apiKey });
if (!apiKey) {
  console.warn("RELAY_API_KEY / CHEKI_API_KEY not set: /relay/fetch accepts unauthenticated requests.");
}
const port = Number(process.env.PORT ?? 8080);
const host = process.env.HOST ?? "0.0.0.0";

function toRequest(req: IncomingMessage): Request {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (Array.isArray(value)) value.forEach((v) => headers.append(name, v));
    else if (value !== undefined) headers.set(name, value);
  }
  // No proxy in front: key the rate limiter by the socket address.
  if (!headers.has("x-real-ip") && !headers.has("x-forwarded-for") && req.socket.remoteAddress) {
    headers.set("x-real-ip", req.socket.remoteAddress);
  }
  const method = req.method ?? "GET";
  const hasBody = method !== "GET" && method !== "HEAD";
  return new Request(`http://localhost${req.url ?? "/"}`, {
    method,
    headers,
    body: hasBody ? (Readable.toWeb(req) as ReadableStream<Uint8Array>) : undefined,
    // Required by undici when streaming a request body.
    ...(hasBody ? { duplex: "half" } : {}),
  } as RequestInit);
}

async function send(res: ServerResponse, response: Response): Promise<void> {
  res.statusCode = response.status;
  response.headers.forEach((value, name) => res.setHeader(name, value));
  res.end(Buffer.from(await response.arrayBuffer()));
}

const server = createServer((req, res) => {
  const started = Date.now();
  handler(toRequest(req))
    .then((response) => send(res, response).then(() => response.status))
    .then((status) => {
      if (req.url !== "/health") console.log(`${req.method} ${req.url} ${status} ${Date.now() - started}ms`);
    })
    .catch(() => {
      if (!res.headersSent) res.statusCode = 500;
      res.end();
    });
});

server.listen(port, host, () => console.log(`payment-verification-relay on http://${host}:${port}`));

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
