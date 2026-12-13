import { Redis } from "@upstash/redis";
import { capabilities, env } from "@/config/env";

let cachedClient: Redis | null = null;

/**
 * Shared Upstash Redis HTTP client (`@upstash/redis`) configured from
 * `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` (with `KV_REST_API_*` fallback).
 * Returns `null` when credentials are not configured yet so the app degrades gracefully.
 */
export function getRedis(): Redis | null {
  if (!capabilities.hasUpstash() && !process.env.KV_REST_API_URL) {
    return null;
  }

  if (!cachedClient) {
    cachedClient =
      env.upstash.url && env.upstash.token
        ? new Redis({
            url: env.upstash.url,
            token: env.upstash.token,
            automaticDeserialization: true,
          })
        : Redis.fromEnv();
  }

  return cachedClient;
}

export const redis = getRedis();
