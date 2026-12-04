/**
 * Node entrypoint for the Telebirr receipt passthrough.
 *
 *   CHEKI_API_KEY        optional; when set, callers must send it
 *                        ("Authorization: Bearer <key>" or "X-Api-Key: <key>")
 *   PORT / HOST          default 8080 / 0.0.0.0
 *   UPSTREAM_TIMEOUT_MS  default 15000
 *   BASE_PATH            optional URL prefix to strip, e.g. "/cheki" when a
 *                        host mounts the app under a sub-path (cPanel)
 *
 * Must run on an Ethiopian network: Ethio Telecom blocks foreign IPs.
 */
import { createServer } from "node:http";
import { createHandler } from "./handler";

const handler = createHandler({
  apiKey: (process.env.CHEKI_API_KEY ?? "").trim(),
  timeoutMs: Number(process.env.UPSTREAM_TIMEOUT_MS) || undefined,
});
const port = Number(process.env.PORT ?? 8080);
const host = process.env.HOST ?? "0.0.0.0";
const basePath = (process.env.BASE_PATH ?? "").trim().replace(/\/+$/, "");

function stripBasePath(url: string): string {
  if (basePath && (url === basePath || url.startsWith(`${basePath}/`) || url.startsWith(`${basePath}?`))) {
    return url.slice(basePath.length) || "/";
  }
  return url;
}

const server = createServer((req, res) => {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) {
    if (typeof value === "string") headers.set(name, value);
  }
  handler(new Request(`http://localhost${stripBasePath(req.url ?? "/")}`, { method: req.method, headers }))
    .then(async (response) => {
      res.statusCode = response.status;
      response.headers.forEach((value, name) => res.setHeader(name, value));
      res.end(Buffer.from(await response.arrayBuffer()));
    })
    .catch(() => {
      if (!res.headersSent) res.statusCode = 500;
      res.end();
    });
});

server.listen(port, host, () => console.log(`Telebirr receipt passthrough on http://${host}:${port}`));

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
