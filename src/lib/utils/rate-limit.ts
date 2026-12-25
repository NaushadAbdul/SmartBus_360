import { isRedisConfigured, redisIncrWindow } from "@/lib/cache/redis";

interface RateBucket {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, RateBucket>();

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): { allowed: boolean; remaining: number; resetAt: number } {
  const now = Date.now();
  const existing = buckets.get(key);

  if (!existing || now > existing.resetAt) {
    const resetAt = now + windowMs;
    buckets.set(key, { count: 1, resetAt });
    return { allowed: true, remaining: maxRequests - 1, resetAt };
  }

  if (existing.count >= maxRequests) {
    return { allowed: false, remaining: 0, resetAt: existing.resetAt };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - existing.count),
    resetAt: existing.resetAt,
  };
}

/**
 * Distributed Redis-backed rate limiter when UPSTASH_REDIS_REST_URL is set,
 * automatically falling back to local sliding-window memory.
 */
export async function checkRateLimitAsync(
  key: string,
  maxRequests: number,
  windowMs: number
): Promise<{ allowed: boolean; remaining: number; resetAt: number }> {
  if (isRedisConfigured()) {
    const windowSec = Math.max(1, Math.ceil(windowMs / 1000));
    const redisCount = await redisIncrWindow(`rl:${key}`, windowSec);
    if (redisCount !== null) {
      return {
        allowed: redisCount <= maxRequests,
        remaining: Math.max(0, maxRequests - redisCount),
        resetAt: Date.now() + windowSec * 1000,
      };
    }
  }
  return checkRateLimit(key, maxRequests, windowMs);
}
