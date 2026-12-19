// ============================================================
// Rate limiter — optional Cloudflare native binding + bounded in-memory limiter
// Pair with Cloudflare WAF Rate Limiting rules for global cross-PoP protection.
// ============================================================

const WINDOW_MS = 60_000;
const MAX_TRACKED_KEYS = 5_000;

export const RATE_LIMIT_TIERS = {
  auth: { name: 'auth', limit: 25 },          // POST /api/auth/login|register
  publicWrite: { name: 'pubw', limit: 30 },   // POST /api/public/payment/*/utr|customer
  apiWrite: { name: 'apiw', limit: 120 },     // POST /api/payments*
  general: { name: 'gen', limit: 180 },       // Everything else
};

const buckets = new Map();

export function resolveClientIp(request) {
  return (
    request.headers.get('cf-connecting-ip') ||
    request.headers.get('x-forwarded-for')?.split(',')[0].trim() ||
    'unknown'
  );
}

export function resolveTier(path, method) {
  if (path === '/' || path === '/api/healthz') return null;

  if ((path === '/api/auth/login' || path === '/api/auth/register') && method === 'POST') {
    return RATE_LIMIT_TIERS.auth;
  }
  if (path.startsWith('/api/public/payment/') && method === 'POST') {
    return RATE_LIMIT_TIERS.publicWrite;
  }
  if (path.startsWith('/api/payments') && method === 'POST') {
    return RATE_LIMIT_TIERS.apiWrite;
  }
  return RATE_LIMIT_TIERS.general;
}

function checkMemoryLimit(key, limit) {
  const now = Date.now();
  const entry = buckets.get(key);

  if (!entry || now >= entry.resetAt) {
    if (buckets.size >= MAX_TRACKED_KEYS) {
      for (const [k, v] of buckets) {
        if (now >= v.resetAt) buckets.delete(k);
      }
      if (buckets.size >= MAX_TRACKED_KEYS) {
        const oldestKey = buckets.keys().next().value;
        buckets.delete(oldestKey);
      }
    }
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return { allowed: true, retryAfter: 0 };
  }

  entry.count += 1;
  if (entry.count > limit) {
    return {
      allowed: false,
      retryAfter: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)),
    };
  }
  return { allowed: true, retryAfter: 0 };
}

export async function checkRateLimit(request, env, path, method) {
  const tier = resolveTier(path, method);
  if (!tier) return { allowed: true, retryAfter: 0 };

  const ip = resolveClientIp(request);
  const key = `${tier.name}:${ip}`;

  // Use Cloudflare Workers Rate Limiting binding when configured in wrangler.toml
  if (env?.RATE_LIMITER && typeof env.RATE_LIMITER.limit === 'function') {
    try {
      const outcome = await env.RATE_LIMITER.limit({ key });
      if (!outcome.success) {
        return { allowed: false, retryAfter: 60 };
      }
    } catch (err) {
      console.error('[rateLimit] Native binding error, falling back to memory:', err);
    }
  }

  return checkMemoryLimit(key, tier.limit);
}
