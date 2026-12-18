/**
 * Token-bucket rate limits (SEC-07). Pure, no `@wix/*` import, clock injected for tests.
 * Memory per server instance: best effort, not shared between instances (architecture §9.7).
 * Keys: `rateKey(instanceId, memberId)` for member limits, `rateKey(instanceId)` for per-site limits.
 */

export interface RatePreset {
  /** Requests allowed per window (bucket capacity). */
  limit: number;
  windowMs: number;
}

/** SEC-07 presets. */
export const RATE_LIMITS = Object.freeze({
  quizStart: { limit: 10, windowMs: 60_000 },
  quizSubmit: { limit: 20, windowMs: 60_000 },
  enroll: { limit: 10, windowMs: 60_000 },
  /** Per site, not per member. */
  certificateVerify: { limit: 30, windowMs: 60_000 },
  checkout: { limit: 5, windowMs: 60_000 },
  /** The course widget polls every 3 s for up to 30 s after checkout. */
  checkoutConfirm: { limit: 30, windowMs: 60_000 },
} satisfies Record<string, RatePreset>);

export type RateLimitName = keyof typeof RATE_LIMITS;

export type RateResult = { ok: true; remaining: number } | { ok: false; retryAfterSec: number };

export const RATE_LIMIT_MESSAGE = 'Too many requests. Try again in a minute';

interface Bucket {
  tokens: number;
  at: number;
}

export class RateLimiter {
  readonly preset: RatePreset;
  private readonly now: () => number;
  private readonly maxKeys: number;
  private readonly buckets = new Map<string, Bucket>();

  constructor(preset: RatePreset, now: () => number = Date.now, maxKeys = 5000) {
    this.preset = preset;
    this.now = now;
    this.maxKeys = maxKeys;
  }

  private refill(bucket: Bucket, t: number): void {
    const rate = this.preset.limit / this.preset.windowMs;
    const elapsed = Math.max(0, t - bucket.at);
    bucket.tokens = Math.min(this.preset.limit, bucket.tokens + elapsed * rate);
    bucket.at = t;
  }

  /** Takes one token for `key`. */
  take(key: string): RateResult {
    const t = this.now();
    let bucket = this.buckets.get(key);
    if (bucket) {
      this.refill(bucket, t);
      // Move to the end: Map order = least recently used first.
      this.buckets.delete(key);
    } else {
      bucket = { tokens: this.preset.limit, at: t };
      this.evict();
    }
    this.buckets.set(key, bucket);
    if (bucket.tokens >= 1) {
      bucket.tokens -= 1;
      return { ok: true, remaining: Math.floor(bucket.tokens) };
    }
    const msPerToken = this.preset.windowMs / this.preset.limit;
    return { ok: false, retryAfterSec: Math.max(1, Math.ceil(((1 - bucket.tokens) * msPerToken) / 1000)) };
  }

  /** Number of keys held (tests, memory checks). */
  get size(): number {
    return this.buckets.size;
  }

  private evict(): void {
    while (this.buckets.size >= this.maxKeys) {
      const oldest = this.buckets.keys().next().value;
      if (oldest === undefined) return;
      this.buckets.delete(oldest);
    }
  }
}

/** One limiter per preset, shared by the endpoints of one server instance. */
export function createRateLimiters(now: () => number = Date.now): Record<RateLimitName, RateLimiter> {
  const out = {} as Record<RateLimitName, RateLimiter>;
  for (const name of Object.keys(RATE_LIMITS) as RateLimitName[]) out[name] = new RateLimiter(RATE_LIMITS[name], now);
  return out;
}

export function rateKey(...parts: string[]): string {
  return parts.join('|');
}
