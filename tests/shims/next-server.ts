/** Test-only stand-in for `next/server`: the service runs on plain Web Request/Response. */
export class NextRequest extends Request {}
export const NextResponse = {
  json: (body: unknown, init?: ResponseInit) =>
    new Response(JSON.stringify(body), { ...init, headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) } }),
};
