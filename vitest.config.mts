import { defineConfig } from "vitest/config";
import path from "path";

const r = (p: string) => path.resolve(import.meta.dirname, p);

export default defineConfig({
  test: {
    globals: true,
    environment: "node",
    include: ["tests/**/*.test.ts"],
    // The limits the route tests were written against.
    env: { CHEKI_RATE_LIMIT_VERIFY: "30", CHEKI_RATE_LIMIT_BATCH: "5" },
  },
  resolve: {
    alias: [
      { find: "next/server", replacement: r("tests/shims/next-server.ts") },
      { find: "@/app/api/verify/batch/route", replacement: r("tests/shims/verify-batch-route.ts") },
      { find: "@/app/api/verify/route", replacement: r("tests/shims/verify-route.ts") },
      { find: "@", replacement: r("src") },
    ],
  },
});
