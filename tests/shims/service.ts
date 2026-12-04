/**
 * Test-only: exposes the service handler under the old Next route signatures
 * (`POST(request)`), adding the API key, so route-level tests run unchanged.
 */
import { createHandler } from "@/service/handler";

export const TEST_API_KEY = "test-api-key-0123456789";
const handler = createHandler({ apiKey: TEST_API_KEY });

export function call(request: Request): Promise<Response> {
  const headers = new Headers(request.headers);
  if (!headers.has("authorization")) headers.set("authorization", `Bearer ${TEST_API_KEY}`);
  return handler(new Request(request, { headers }));
}
