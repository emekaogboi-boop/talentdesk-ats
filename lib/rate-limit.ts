import type { NextRequest } from "next/server";
import { HttpError } from "./api";

interface Bucket {
  count: number;
  resetAt: number;
}

declare global {
  var __talentdeskBuckets: Map<string, Bucket> | undefined;
}

// Best-effort, per-process limiter. It slows brute force and spam but is not a
// substitute for a shared limiter (Redis, edge firewall) on multi-instance hosts.
function buckets() {
  return (globalThis.__talentdeskBuckets ??= new Map<string, Bucket>());
}

export function clientIp(request: NextRequest): string {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

export function rateLimit(key: string, limit: number, windowMs: number): void {
  const now = Date.now();
  const map = buckets();

  if (map.size > 5000) {
    for (const [k, b] of map) if (b.resetAt <= now) map.delete(k);
  }

  const bucket = map.get(key);
  if (!bucket || bucket.resetAt <= now) {
    map.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  bucket.count += 1;
  if (bucket.count > limit) {
    const retryAfter = Math.ceil((bucket.resetAt - now) / 1000);
    throw new HttpError(429, "Too many requests, try again later", undefined, {
      "Retry-After": String(retryAfter),
    });
  }
}

export function resetRateLimit(key: string): void {
  buckets().delete(key);
}
