/**
 * Per-IP limits of the verification service, one entry per route family.
 * `limiters` in ./rate-limit is built from this table.
 */
const MINUTE = 60 * 1000;

/** Overridable per deployment: CHEKI_RATE_LIMIT_VERIFY / CHEKI_RATE_LIMIT_BATCH (per minute). */
function perMinute(name: string, fallback: number): number {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
}

export const RATE_LIMITS = {
  /** Single verifications; batch items also count against this bucket. */
  verify: { limit: perMinute("CHEKI_RATE_LIMIT_VERIFY", 120), windowMs: MINUTE },
  /** Batch requests themselves. */
  batch: { limit: perMinute("CHEKI_RATE_LIMIT_BATCH", 20), windowMs: MINUTE },
  /** Relay fetch calls from the main Boardverse backend. */
  relay: { limit: perMinute("CHEKI_RATE_LIMIT_RELAY", 600), windowMs: MINUTE },
} as const;
