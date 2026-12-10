import { redis } from "../config/redis.js";

// Read a link cache entry, distinguishing cached null values from real misses.
export async function getCachedLink(code) {
  try {
    const val = await redis.get(`link:${code}`);

    if (val === "__NULL__") {
      return { status: "NOT_FOUND" };
    }

    if (val !== null) {
      return { status: "HIT", data: JSON.parse(val) };
    }

    return { status: "MISS" };
  } catch {
    return { status: "MISS" };
  }
}

// Cache found links for one hour and missing lookups for one minute.
export async function setCachedLink(code, linkData) {
  try {
    if (linkData === null) {
      await redis.set(`link:${code}`, "__NULL__", "EX", 60);
      return;
    }

    await redis.set(`link:${code}`, JSON.stringify(linkData), "EX", 3600);
  } catch {
    // Redis failures should not block the main application flow.
  }
}

// Remove a link cache entry after its source data changes or is deleted.
export async function invalidateLinkCache(code) {
  try {
    await redis.del(`link:${code}`);
  } catch {
    // Redis failures should not block the main application flow.
  }
}
