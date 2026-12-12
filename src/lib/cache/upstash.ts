import { Redis } from "@upstash/redis";
import { CACHE_TTLS } from "@/config/constants";
import { capabilities, env } from "@/config/env";
import { logger } from "@/lib/logger";

let redisClient: Redis | null = null;

export function getRedisClient(): Redis | null {
  if (!capabilities.hasUpstash()) {
    return null;
  }
  if (!redisClient) {
    redisClient = new Redis({
      url: env.upstash.url,
      token: env.upstash.token,
      automaticDeserialization: true,
    });
  }
  return redisClient;
}

/**
 * Strict Tenant-Scoped Cache Key Registry.
 * Every key is namespaced by `gb:v1:` and scoped to an explicit slug or sellerId,
 * guaranteeing zero cross-tenant cache bleed.
 */
export const cacheKeys = {
  slugLookup: (slug: string) => `gb:v1:slug:${slug.toLowerCase()}`,
  sellerProfile: (sellerId: string) => `gb:v1:seller:${sellerId}:profile`,
  sellerProducts: (sellerId: string) => `gb:v1:seller:${sellerId}:products`,
  sellerPublicQna: (sellerId: string) => `gb:v1:seller:${sellerId}:qna`,
  sellerReviews: (sellerId: string) => `gb:v1:seller:${sellerId}:reviews`,
} as const;

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: NodeJS.Timeout | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Redis timeout after ${timeoutMs}ms`)), timeoutMs);
  });
  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function cacheGet<T>(key: string): Promise<T | null> {
  const client = getRedisClient();
  if (!client) return null;

  try {
    const val = await withTimeout(client.get<T>(key), CACHE_TTLS.REDIS_TIMEOUT_MS);
    return val ?? null;
  } catch (err) {
    logger.warn("UPSTASH_CACHE", "Cache GET failed or timed out — falling back cleanly", {
      key,
      reason: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

export async function cacheSet<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
  const client = getRedisClient();
  if (!client) return;

  try {
    await withTimeout(
      client.set(key, value, { ex: ttlSeconds }),
      CACHE_TTLS.REDIS_TIMEOUT_MS
    );
  } catch (err) {
    logger.warn("UPSTASH_CACHE", "Cache SET failed or timed out — continuing without failure", {
      key,
      reason: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function cacheDel(...keys: string[]): Promise<void> {
  const client = getRedisClient();
  if (!client || keys.length === 0) return;

  try {
    await withTimeout(client.del(...keys), CACHE_TTLS.REDIS_TIMEOUT_MS);
  } catch (err) {
    logger.warn("UPSTASH_CACHE", "Cache DEL failed or timed out — TTL expiry will self-heal", {
      keys,
      reason: err instanceof Error ? err.message : String(err),
    });
  }
}

/**
 * Fault-Tolerant Read-Through Cache Helper.
 * 1. Tries Upstash Redis within 450ms circuit-breaker window.
 * 2. On cache miss OR Redis outage, reads directly from Firestore (`fetcher`).
 * 3. Writes result back asynchronously without blocking if Redis fails.
 */
export async function withCache<T>(
  key: string,
  ttlSeconds: number,
  fetcher: () => Promise<T>
): Promise<T> {
  const cached = await cacheGet<T>(key);
  if (cached !== null) {
    return cached;
  }

  const fresh = await fetcher();
  if (fresh !== null && fresh !== undefined) {
    await cacheSet(key, fresh, ttlSeconds);
  }
  return fresh;
}

export async function pingRedisHealth(): Promise<{
  configured: boolean;
  healthy: boolean;
  latencyMs?: number;
}> {
  const client = getRedisClient();
  if (!client) {
    return { configured: false, healthy: false };
  }
  const start = Date.now();
  try {
    const pong = await withTimeout(client.ping(), CACHE_TTLS.REDIS_TIMEOUT_MS);
    return {
      configured: true,
      healthy: pong === "PONG",
      latencyMs: Date.now() - start,
    };
  } catch {
    return { configured: true, healthy: false, latencyMs: Date.now() - start };
  }
}
