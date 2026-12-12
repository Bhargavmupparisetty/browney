import { CACHE_TTLS } from "@/config/constants";
import { AppError } from "@/lib/errors";
import { getRedisClient } from "@/lib/cache/upstash";
import { logger } from "@/lib/logger";

export interface RateLimitPolicy {
  readonly limit: number;
  readonly windowSeconds: number;
  readonly prefix: string;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
  source: "upstash" | "memory-fallback";
}

interface MemoryBucket {
  timestamps: number[];
  expiresAt: number;
}

const MAX_MEMORY_BUCKETS = 5000;
const memoryBuckets = new Map<string, MemoryBucket>();

/**
 * Bounded In-Memory Sliding-Window Fallback Rate Limiter.
 * Automatically engages if Upstash Redis is down, unconfigured, or exceeds 450ms timeout,
 * guaranteeing safeguards like `3 calls/min` NEVER fail open during a cache outage.
 */
export function checkMemoryRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
  nowMs = Date.now()
): RateLimitResult {
  const windowMs = windowSeconds * 1000;
  const cutoff = nowMs - windowMs;

  if (memoryBuckets.size >= MAX_MEMORY_BUCKETS) {
    for (const [k, v] of memoryBuckets) {
      if (v.expiresAt <= nowMs) memoryBuckets.delete(k);
      if (memoryBuckets.size < MAX_MEMORY_BUCKETS * 0.8) break;
    }
    if (memoryBuckets.size >= MAX_MEMORY_BUCKETS) {
      const oldestKey = memoryBuckets.keys().next().value;
      if (oldestKey) memoryBuckets.delete(oldestKey);
    }
  }

  const existing = memoryBuckets.get(key);
  const validTimestamps = existing
    ? existing.timestamps.filter((ts) => ts > cutoff)
    : [];

  if (validTimestamps.length >= limit) {
    const earliest = validTimestamps[0]!;
    const retryAfterSeconds = Math.max(1, Math.ceil((earliest + windowMs - nowMs) / 1000));
    memoryBuckets.set(key, {
      timestamps: validTimestamps,
      expiresAt: nowMs + windowMs,
    });
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
      source: "memory-fallback",
    };
  }

  validTimestamps.push(nowMs);
  memoryBuckets.set(key, {
    timestamps: validTimestamps,
    expiresAt: nowMs + windowMs,
  });

  return {
    allowed: true,
    remaining: Math.max(0, limit - validTimestamps.length),
    retryAfterSeconds: 0,
    source: "memory-fallback",
  };
}

export function extractClientIp(request: Request): string {
  const cfIp = request.headers.get("cf-connecting-ip");
  if (cfIp) return cfIp.trim();

  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }

  const realIp = request.headers.get("x-real-ip");
  if (realIp) return realIp.trim();

  return "127.0.0.1";
}

export async function checkRateLimit(
  policy: RateLimitPolicy,
  identifier: string
): Promise<RateLimitResult> {
  const cleanId = identifier.replace(/[^a-zA-Z0-9:._-]/g, "_").slice(0, 96);
  const windowSlot = Math.floor(Date.now() / (policy.windowSeconds * 1000));
  const redisKey = `gb:v1:${policy.prefix}:${cleanId}:${windowSlot}`;
  const memoryKey = `gb:v1:${policy.prefix}:${cleanId}`;

  const redis = getRedisClient();
  if (!redis) {
    return checkMemoryRateLimit(memoryKey, policy.limit, policy.windowSeconds);
  }

  try {
    const pipeline = redis.pipeline();
    pipeline.incr(redisKey);
    pipeline.expire(redisKey, policy.windowSeconds + 2);

    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error("Upstash ratelimit timeout")), CACHE_TTLS.REDIS_TIMEOUT_MS)
    );

    const results = (await Promise.race([pipeline.exec(), timeoutPromise])) as [number, number];
    const count = Number(results[0] ?? 1);

    if (count > policy.limit) {
      const elapsedInSlot = Math.floor(Date.now() / 1000) % policy.windowSeconds;
      const retryAfterSeconds = Math.max(1, policy.windowSeconds - elapsedInSlot);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds,
        source: "upstash",
      };
    }

    return {
      allowed: true,
      remaining: Math.max(0, policy.limit - count),
      retryAfterSeconds: 0,
      source: "upstash",
    };
  } catch (err) {
    logger.warn("RATELIMIT", "Upstash rate limit degraded — switching to in-memory safeguard", {
      prefix: policy.prefix,
      reason: err instanceof Error ? err.message : String(err),
    });
    return checkMemoryRateLimit(memoryKey, policy.limit, policy.windowSeconds);
  }
}

export async function enforceRateLimit(
  request: Request,
  policy: RateLimitPolicy,
  customIdentifier?: string
): Promise<RateLimitResult> {
  const id = customIdentifier || extractClientIp(request);
  const res = await checkRateLimit(policy, id);

  if (!res.allowed) {
    throw new AppError(
      "RATE_LIMITED",
      `Too many requests. Please wait ${res.retryAfterSeconds} seconds before trying again.`,
      429,
      { retryAfterSeconds: res.retryAfterSeconds }
    );
  }

  return res;
}
