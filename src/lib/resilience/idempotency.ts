import "server-only";
import { cacheGet, cacheSet } from "@/lib/cache/redis";

interface StoredIdempotentResponse {
  status: number;
  body: unknown;
}

/**
 * Ensures mutating POST requests carrying an Idempotency-Key header
 * execute at most once within the TTL window across retries or double-taps.
 */
export async function executeIdempotent(
  scope: string,
  idempotencyKey: string | null,
  ttlSeconds: number,
  executor: () => Promise<{ status: number; body: unknown }>
): Promise<{ status: number; body: unknown; replayed: boolean }> {
  const cleanKey = idempotencyKey?.trim();
  if (!cleanKey || cleanKey.length < 6 || cleanKey.length > 128) {
    const res = await executor();
    return { ...res, replayed: false };
  }

  const cacheKey = `idem:${scope}:${cleanKey}`;
  const cached = await cacheGet<StoredIdempotentResponse>(cacheKey);
  if (cached) {
    return { ...cached, replayed: true };
  }

  const fresh = await executor();
  if (fresh.status >= 200 && fresh.status < 500) {
    await cacheSet(cacheKey, fresh, ttlSeconds);
  }
  return { ...fresh, replayed: false };
}
