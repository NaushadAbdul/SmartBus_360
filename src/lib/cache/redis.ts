import "server-only";

interface MemoryCacheEntry {
  value: string;
  expiresAt: number;
}

const MAX_MEMORY_ENTRIES = 500;
const memoryCache = new Map<string, MemoryCacheEntry>();

export function isRedisConfigured(): boolean {
  return Boolean(
    process.env.UPSTASH_REDIS_REST_URL && process.env.UPSTASH_REDIS_REST_TOKEN
  );
}

async function redisCommand(command: (string | number)[]): Promise<unknown> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(command),
      signal: controller.signal,
      cache: "no-store",
    });
    if (!res.ok) return null;
    const json = (await res.json()) as { result?: unknown };
    return json.result ?? null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function evictExpiredMemory() {
  const now = Date.now();
  for (const [k, entry] of memoryCache.entries()) {
    if (now > entry.expiresAt) memoryCache.delete(k);
  }
  while (memoryCache.size > MAX_MEMORY_ENTRIES) {
    const oldest = memoryCache.keys().next().value;
    if (!oldest) break;
    memoryCache.delete(oldest);
  }
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  if (isRedisConfigured()) {
    const raw = await redisCommand(["GET", key]);
    if (typeof raw === "string") {
      try {
        return JSON.parse(raw) as T;
      } catch {
        return null;
      }
    }
  }

  const mem = memoryCache.get(key);
  if (!mem) return null;
  if (Date.now() > mem.expiresAt) {
    memoryCache.delete(key);
    return null;
  }
  return JSON.parse(mem.value) as T;
}

export async function cacheSet<T>(
  key: string,
  value: T,
  ttlSeconds: number
): Promise<void> {
  const serialized = JSON.stringify(value);
  evictExpiredMemory();
  memoryCache.set(key, {
    value: serialized,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });

  if (isRedisConfigured()) {
    await redisCommand(["SET", key, serialized, "EX", ttlSeconds]);
  }
}

export async function cacheDelete(...keys: string[]): Promise<void> {
  for (const k of keys) {
    memoryCache.delete(k);
  }
  if (isRedisConfigured() && keys.length > 0) {
    await redisCommand(["DEL", ...keys]);
  }
}

export async function cacheInvalidatePrefix(prefix: string): Promise<void> {
  for (const key of memoryCache.keys()) {
    if (key.startsWith(prefix)) {
      memoryCache.delete(key);
    }
  }
  if (isRedisConfigured()) {
    const keys = (await redisCommand(["KEYS", `${prefix}*`])) as string[] | null;
    if (Array.isArray(keys) && keys.length > 0) {
      await redisCommand(["DEL", ...keys]);
    }
  }
}

export async function cacheThrough<T>(
  key: string,
  ttlSeconds: number,
  fetcher: () => Promise<T>
): Promise<T> {
  const cached = await cacheGet<T>(key);
  if (cached !== null) return cached;
  const fresh = await fetcher();
  await cacheSet(key, fresh, ttlSeconds);
  return fresh;
}

export async function redisIncrWindow(
  key: string,
  windowSeconds: number
): Promise<number | null> {
  if (!isRedisConfigured()) return null;
  const count = (await redisCommand(["INCR", key])) as number | null;
  if (count === 1) {
    await redisCommand(["EXPIRE", key, windowSeconds]);
  }
  return typeof count === "number" ? count : null;
}

export function getCacheBackendName(): "upstash-redis" | "in-memory-lru" {
  return isRedisConfigured() ? "upstash-redis" : "in-memory-lru";
}
