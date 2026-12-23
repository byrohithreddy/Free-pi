// ============================================================
// Free Pi — Unified Cloudflare Worker (API + Static Assets)
// Cloudflare serves frontend/dist directly from the edge via [assets]
// and runs this Worker for /api/* routes (run_worker_first = ["/api/*"]).
// ============================================================

import { handleAuth } from './routes/auth.js';
import { handlePayments } from './routes/payments.js';
import { handleMerchant } from './routes/merchant.js';
import { handlePublic } from './routes/public.js';
import { handleStatusChecker } from './routes/statusChecker.js';
import { checkRateLimit } from './lib/rateLimit.js';
import { pingDatabase } from './lib/db.js';
import { jsonResponse } from './lib/utils.js';

function resolveAllowedOrigin(request, env, requestUrl) {
  const requestOrigin = (request.headers.get('Origin') || '').replace(/\/+$/, '');
  const selfOrigin = requestUrl.origin.replace(/\/+$/, '');

  // Same-origin requests are always allowed in the merged Worker deployment
  if (requestOrigin && requestOrigin === selfOrigin) {
    return selfOrigin;
  }

  const rawOrigins = env?.FRONTEND_URL || '';
  const allowlist = rawOrigins
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);

  if (requestOrigin && allowlist.includes(requestOrigin)) {
    return requestOrigin;
  }

  return allowlist[0] || selfOrigin;
}

function logError(requestId, method, path, err) {
  console.error(JSON.stringify({
    level: 'error',
    requestId,
    method,
    path,
    message: err instanceof Error ? err.message : String(err),
  }));
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method.toUpperCase();
    const requestId = request.headers.get('cf-ray') || crypto.randomUUID();

    // 1. Force HTTPS outside local/dev environments
    const isDev = env?.NODE_ENV === 'development';
    if (
      !isDev &&
      url.protocol === 'http:' &&
      url.hostname !== 'localhost' &&
      url.hostname !== '127.0.0.1'
    ) {
      url.protocol = 'https:';
      return Response.redirect(url.toString(), 301);
    }

    // 2. Delegate non-API routes to Static Assets (SPA fallback handled by wrangler.toml)
    if (!path.startsWith('/api/')) {
      if (env?.ASSETS && typeof env.ASSETS.fetch === 'function') {
        return env.ASSETS.fetch(request);
      }
      if (path === '/' && method === 'GET') {
        return jsonResponse({
          name: 'Free Pi API',
          status: 'ok',
          health: '/api/healthz',
        });
      }
      return jsonResponse({ error: 'Not found' }, 404);
    }

    // 3. CORS preflight for /api/*
    if (method === 'OPTIONS') {
      return applySecurityHeaders(new Response(null, { status: 204 }), request, env, url, path, requestId);
    }

    // 4. Tiered rate limiting (native Cloudflare binding when configured + bounded memory limiter)
    const rl = await checkRateLimit(request, env, path, method);
    if (!rl.allowed) {
      const res = jsonResponse({ error: 'Too many requests. Please slow down.' }, 429);
      res.headers.set('Retry-After', String(rl.retryAfter));
      return applySecurityHeaders(res, request, env, url, path, requestId);
    }

    try {
      let response;

      if (path === '/api/healthz' && method === 'GET') {
        const dbOk = env?.DB ? await pingDatabase(env.DB).catch(() => false) : false;
        response = jsonResponse(
          { status: dbOk ? 'ok' : 'degraded', db: dbOk ? 'ok' : 'unavailable' },
          dbOk ? 200 : 503
        );
      } else if (path.startsWith('/api/auth/')) {
        response = await handleAuth(request, env, path, method);
      } else if (path.startsWith('/api/payments')) {
        response = await handlePayments(request, env, path, method);
      } else if (path.startsWith('/api/merchant/')) {
        response = await handleMerchant(request, env, path, method);
      } else if (path.startsWith('/api/public/')) {
        response = await handlePublic(request, env, path, method);
      } else if (path === '/api/check-status' && method === 'POST') {
        response = await handleStatusChecker(request, env);
      } else {
        response = jsonResponse({ error: 'Not found' }, 404);
      }

      return applySecurityHeaders(response, request, env, url, path, requestId);
    } catch (err) {
      logError(requestId, method, path, err);
      return applySecurityHeaders(
        jsonResponse({ error: 'Internal server error', requestId }, 500),
        request,
        env,
        url,
        path,
        requestId
      );
    }
  },
};

function applySecurityHeaders(response, request, env, requestUrl, path, requestId) {
  const headers = new Headers(response.headers);

  const allowedOrigin = resolveAllowedOrigin(request, env, requestUrl);
  if (allowedOrigin) {
    headers.set('Access-Control-Allow-Origin', allowedOrigin);
    headers.set('Vary', 'Origin');
  }
  headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS, PATCH');
  headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-API-Key, Idempotency-Key');
  headers.set('Access-Control-Max-Age', '86400');
  headers.set('X-Request-Id', requestId);

  if (path !== '/api/healthz' && !headers.has('Cache-Control')) {
    headers.set('Cache-Control', 'no-store');
  }

  headers.set('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none';");
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Referrer-Policy', 'no-referrer');
  headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
