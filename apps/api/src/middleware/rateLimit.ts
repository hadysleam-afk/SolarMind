import { Request, Response, NextFunction } from 'express';

/**
 * Small in-memory fixed-window limiter.
 *
 * It is deliberately dependency-free. The API runs as a single instance, so a process
 * local counter is enough to stop password guessing and sign-up floods; a multi-instance
 * deployment would need a shared store instead.
 */

interface Bucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, Bucket>();
const MAX_TRACKED_KEYS = 5000;

/**
 * Keep the map bounded.
 *
 * Expired buckets are dropped on every call, not only once the map is full: an address
 * that stops calling should stop taking memory. If the map is still at the ceiling after
 * that - many distinct addresses inside one window - the oldest buckets go first, so a
 * client rotating addresses cannot grow the map without limit.
 */
const prune = (now: number) => {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }

  if (buckets.size < MAX_TRACKED_KEYS) return;

  const overflow = buckets.size - MAX_TRACKED_KEYS + 1;
  const oldest = Array.from(buckets.entries())
    .sort((a, b) => a[1].resetAt - b[1].resetAt)
    .slice(0, overflow);
  for (const [key] of oldest) buckets.delete(key);
};

export interface RateLimitOptions {
  /** Stable name so two limiters never share a counter. */
  name: string;
  windowMs: number;
  max: number;
  /** Return null to skip limiting for this request. */
  key: (req: Request) => string | null;
  message?: string;
}

export const rateLimit = (options: RateLimitOptions) => {
  const { name, windowMs, max, key, message } = options;

  return (req: Request, res: Response, next: NextFunction) => {
    const rawKey = key(req);
    if (!rawKey) return next();

    const now = Date.now();
    prune(now);

    const bucketKey = `${name}:${rawKey}`;
    const bucket = buckets.get(bucketKey);

    if (!bucket || bucket.resetAt <= now) {
      buckets.set(bucketKey, { count: 1, resetAt: now + windowMs });
      return next();
    }

    bucket.count += 1;

    if (bucket.count > max) {
      const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAt - now) / 1000));
      res.setHeader('Retry-After', String(retryAfterSeconds));
      return res.status(429).json({
        success: false,
        error: message || 'Too many attempts. Try again later.',
      });
    }

    return next();
  };
};

/** Clear a counter, for example after a successful sign-in. */
export const resetRateLimit = (name: string, rawKey: string) => {
  buckets.delete(`${name}:${rawKey}`);
};

/** Test helper: forget every counter. */
export const resetAllRateLimits = () => {
  buckets.clear();
};

/** The caller's address. Behind a proxy this is the proxy hop, which is why account keys matter too. */
export const clientIp = (req: Request): string => req.ip || req.socket?.remoteAddress || 'unknown';
