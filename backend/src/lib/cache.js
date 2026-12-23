// ============================================================
// Cache utility — Cloudflare KV (optional) + bounded in-memory TTL cache
// Offloads hot D1 reads safely; callers invalidate keys immediately on writes.
// ============================================================

const MAX_MEMORY_ENTRIES = 2_000;
const memoryCache = new Map();

function pruneIfNeeded(now) {
  if (memoryCache.size < MAX_MEMORY_ENTRIES) return;
  for (const [k, v] of memoryCache) {
    if (now >= v.expiresAt) memoryCache.delete(k);
  }
  while (memoryCache.size >= MAX_MEMORY_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value;
    memoryCache.delete(oldestKey);
  }
}

export const cacheKeys = {
  publicPayment: (txnId) => `pub:pay:${txnId}`,
  merchantStats: (merchantId) => `stats:m:${merchantId}`,
  orderStatus: (orderId) => `status:ord:${orderId}`,
  apiKeyMerchant: (keyHash) => `apikey:${keyHash}`,
};

export async function cacheGet(env, key) {
  const now = Date.now();
  const mem = memoryCache.get(key);
  if (mem) {
    if (now < mem.expiresAt) return mem.value;
    memoryCache.delete(key);
  }

  if (env?.CACHE && typeof env.CACHE.get === 'function') {
    try {
      const value = await env.CACHE.get(key, { type: 'json' });
      if (value !== null && value !== undefined) {
        pruneIfNeeded(now);
        // Short local L1 fill to avoid repeated KV round-trips within the same isolate
        memoryCache.set(key, { value, expiresAt: now + 2_000 });
        return value;
      }
    } catch (err) {
      console.error('[cache] KV get error:', err);
    }
  }

  return null;
}

export async function cacheSet(env, key, value, ttlSeconds) {
  const ttl = Math.max(1, Math.floor(ttlSeconds));
  const now = Date.now();
  pruneIfNeeded(now);
  memoryCache.set(key, { value, expiresAt: now + ttl * 1000 });

  // Cloudflare KV enforces a minimum expirationTtl of 60 seconds; only persist
  // entries with TTL >= 60s to KV, keeping ultra-short hot caches in-isolate.
  if (ttl >= 60 && env?.CACHE && typeof env.CACHE.put === 'function') {
    try {
      await env.CACHE.put(key, JSON.stringify(value), { expirationTtl: ttl });
    } catch (err) {
      console.error('[cache] KV put error:', err);
    }
  }
}

export async function cacheDelete(env, ...keys) {
  const validKeys = keys.filter(Boolean);
  for (const key of validKeys) {
    memoryCache.delete(key);
  }

  if (env?.CACHE && typeof env.CACHE.delete === 'function') {
    await Promise.all(
      validKeys.map(async (key) => {
        try {
          await env.CACHE.delete(key);
        } catch (err) {
          console.error('[cache] KV delete error:', err);
        }
      })
    );
  }
}
