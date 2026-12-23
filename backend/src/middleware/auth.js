// ============================================================
// Middleware — JWT Authentication & Cached O(1) API Key Authentication
// ============================================================

import { verifyToken, hashApiKey, timingSafeEqual } from '../lib/auth.js';
import { findMerchantById, findMerchantByApiKeyHash } from '../lib/db.js';
import { cacheGet, cacheSet, cacheKeys } from '../lib/cache.js';
import { jsonResponse } from '../lib/utils.js';

export async function authenticate(request, env) {
  if (!env?.JWT_SECRET) {
    return { error: jsonResponse({ error: 'Server authentication secret is not configured', code: 'SERVER_MISCONFIGURED' }, 500) };
  }

  const authHeader = request.headers.get('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return { error: jsonResponse({ error: 'Missing or invalid authorization header' }, 401) };
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return { error: jsonResponse({ error: 'Missing or invalid authorization header' }, 401) };
  }

  try {
    const decoded = await verifyToken(token, env.JWT_SECRET);
    const merchant = await findMerchantById(env.DB, decoded.merchantId);

    if (!merchant) {
      return { error: jsonResponse({ error: 'Merchant not found' }, 401) };
    }

    return { merchant };
  } catch {
    return { error: jsonResponse({ error: 'Invalid or expired token' }, 401) };
  }
}

export async function apiKeyOrJwtAuth(request, env) {
  const apiKey = request.headers.get('X-API-Key');

  if (apiKey) {
    if (!apiKey.startsWith('sk_live_') || apiKey.length < 32) {
      return { error: jsonResponse({ error: 'Missing or invalid API key. Use sk_live_ secret key.' }, 401) };
    }

    const keyHash = await hashApiKey(apiKey);
    const cacheKey = cacheKeys.apiKeyMerchant(keyHash);

    let merchant = await cacheGet(env, cacheKey);
    if (!merchant) {
      merchant = await findMerchantByApiKeyHash(env.DB, keyHash);
      if (merchant) {
        // Cache only non-secret merchant fields needed for payment creation
        const cachedMerchant = {
          id: merchant.id,
          business_name: merchant.business_name,
          upi_id: merchant.upi_id,
          payee_name: merchant.payee_name || null,
          merchant_category: merchant.merchant_category || '0000',
          api_key_secret_hash: merchant.api_key_secret_hash,
          rotation_enabled: merchant.rotation_enabled,
          rotation_mode: merchant.rotation_mode,
          rotation_upi_ids: merchant.rotation_upi_ids,
        };
        await cacheSet(env, cacheKey, cachedMerchant, 30);
        merchant = cachedMerchant;
      }
    }

    if (!merchant || !timingSafeEqual(keyHash, merchant.api_key_secret_hash)) {
      return { error: jsonResponse({ error: 'Invalid API key' }, 401) };
    }

    return { merchant };
  }

  // Fall back to JWT
  return authenticate(request, env);
}
