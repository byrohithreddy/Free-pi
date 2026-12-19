// ============================================================
// Merchant Routes — /api/merchant/*
// ============================================================

import { jsonResponse, parseJsonBody, formatTransaction } from '../lib/utils.js';
import {
  generateApiKeys,
  hashApiKey,
  hashPassword,
  comparePassword,
  timingSafeEqual,
} from '../lib/auth.js';
import {
  updateMerchant,
  getMerchantStats,
  getSystemGrowthStats,
} from '../lib/db.js';
import { cacheGet, cacheSet, cacheDelete, cacheKeys } from '../lib/cache.js';
import { cleanString, isValidUpiId } from '../lib/validate.js';
import { authenticate } from '../middleware/auth.js';

export async function handleMerchant(request, env, path, method) {
  if (path === '/api/merchant/stats' && method === 'GET') {
    return handleStats(request, env);
  }

  if (path === '/api/merchant/admin-growth' && method === 'GET') {
    return handleAdminGrowth(request, env);
  }

  if (path === '/api/merchant/profile' && method === 'PUT') {
    return handleUpdateProfile(request, env);
  }

  if (path === '/api/merchant/api-keys/regenerate' && method === 'POST') {
    return handleRegenerateKeys(request, env);
  }

  return jsonResponse({ error: 'Not found' }, 404);
}

// ---------------------------------------------------------------------------
// GET /api/merchant/admin-growth
// ---------------------------------------------------------------------------
async function handleAdminGrowth(request, env) {
  if (!env?.ADMIN_GROWTH_USERNAME || !env?.ADMIN_GROWTH_PASSWORD) {
    return jsonResponse(
      { error: 'Admin analytics credentials are not configured on the server.', code: 'ADMIN_NOT_CONFIGURED' },
      503
    );
  }

  if (!isAdminGrowthAuthorized(request, env)) {
    return jsonResponse({ error: 'Invalid admin credentials', code: 'ADMIN_UNAUTHORIZED' }, 401);
  }

  const stats = await getSystemGrowthStats(env.DB);
  return jsonResponse(stats);
}

function isAdminGrowthAuthorized(request, env) {
  const header = request.headers.get('Authorization') || '';
  if (!header.startsWith('Basic ')) return false;

  try {
    const decoded = atob(header.slice(6));
    const separatorIndex = decoded.indexOf(':');
    if (separatorIndex === -1) return false;

    const username = decoded.slice(0, separatorIndex);
    const password = decoded.slice(separatorIndex + 1);

    const userMatch = timingSafeEqual(username, env.ADMIN_GROWTH_USERNAME);
    const passMatch = timingSafeEqual(password, env.ADMIN_GROWTH_PASSWORD);
    return userMatch && passMatch;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// GET /api/merchant/stats (cached 5s, invalidated on payment mutations)
// ---------------------------------------------------------------------------
async function handleStats(request, env) {
  const auth = await authenticate(request, env);
  if (auth.error) return auth.error;
  const merchant = auth.merchant;

  const key = cacheKeys.merchantStats(merchant.id);
  const cached = await cacheGet(env, key);
  if (cached) return jsonResponse(cached);

  const stats = await getMerchantStats(env.DB, merchant.id);
  const totalTransactions = stats.totalTransactions;
  const successRate = totalTransactions > 0 ? (stats.confirmedCount / totalTransactions) * 100 : 0;

  const payload = {
    totalCollected: stats.totalCollected,
    pendingCount: stats.pendingCount,
    confirmedToday: stats.confirmedToday,
    rejectedCount: stats.rejectedCount,
    successRate: Math.round(successRate * 10) / 10,
    totalTransactions,
    recentTransactions: stats.recentTransactions.map(formatTransaction),
  };

  await cacheSet(env, key, payload, 5);
  return jsonResponse(payload);
}

// ---------------------------------------------------------------------------
// PUT /api/merchant/profile
// ---------------------------------------------------------------------------
async function handleUpdateProfile(request, env) {
  const auth = await authenticate(request, env);
  if (auth.error) return auth.error;
  const merchant = auth.merchant;

  const body = await parseJsonBody(request);
  if (!body) return jsonResponse({ error: 'Invalid JSON body', code: 'VALIDATION_ERROR' }, 400);

  const updates = {};
  const businessName = cleanString(body.businessName, 100);
  if (businessName) {
    if (businessName.length < 2) {
      return jsonResponse({ error: 'Business name must be 2-100 characters', code: 'VALIDATION_ERROR' }, 400);
    }
    updates.businessName = businessName;
  }

  if (body.upiId !== undefined && body.upiId !== null && String(body.upiId).trim() !== '') {
    const cleanUpi = cleanString(body.upiId, 100);
    if (!isValidUpiId(cleanUpi)) {
      return jsonResponse({ error: 'Invalid UPI ID format', code: 'INVALID_UPI_ID' }, 400);
    }
    updates.upiId = cleanUpi;
  }

  if (body.newPassword) {
    if (!body.currentPassword || typeof body.currentPassword !== 'string') {
      return jsonResponse({ error: 'Current password required to change password', code: 'CURRENT_PASSWORD_REQUIRED' }, 400);
    }
    const valid = await comparePassword(body.currentPassword, merchant.password_hash);
    if (!valid) {
      return jsonResponse({ error: 'Current password is incorrect', code: 'WRONG_PASSWORD' }, 400);
    }
    if (typeof body.newPassword !== 'string' || body.newPassword.length < 8) {
      return jsonResponse({ error: 'New password must be at least 8 characters', code: 'PASSWORD_TOO_SHORT' }, 400);
    }
    updates.passwordHash = await hashPassword(body.newPassword);
  }

  if (Object.keys(updates).length === 0) {
    return jsonResponse({
      id: String(merchant.id),
      email: merchant.email,
      businessName: merchant.business_name,
      upiId: merchant.upi_id,
      phone: merchant.phone,
      apiKeyPublic: merchant.api_key_public,
      createdAt: merchant.created_at,
    });
  }

  const updated = await updateMerchant(env.DB, merchant.id, updates);

  // Invalidate cached API-key merchant entry so updated UPI ID / business name apply immediately
  if (updates.businessName !== undefined || updates.upiId !== undefined) {
    await cacheDelete(env, cacheKeys.apiKeyMerchant(merchant.api_key_secret_hash));
  }

  return jsonResponse({
    id: String(updated.id),
    email: updated.email,
    businessName: updated.business_name,
    upiId: updated.upi_id,
    phone: updated.phone,
    apiKeyPublic: updated.api_key_public,
    createdAt: updated.created_at,
  });
}

// ---------------------------------------------------------------------------
// POST /api/merchant/api-keys/regenerate
// ---------------------------------------------------------------------------
async function handleRegenerateKeys(request, env) {
  const auth = await authenticate(request, env);
  if (auth.error) return auth.error;
  const merchant = auth.merchant;

  const oldSecretHash = merchant.api_key_secret_hash;
  const { publicKey, secretKey } = generateApiKeys();
  const secretHash = await hashApiKey(secretKey);

  await updateMerchant(env.DB, merchant.id, {
    apiKeyPublic: publicKey,
    apiKeySecretHash: secretHash,
  });

  // Immediately revoke the cached old API key entry
  await cacheDelete(env, cacheKeys.apiKeyMerchant(oldSecretHash));

  return jsonResponse({
    apiKeyPublic: publicKey,
    apiKeySecret: secretKey,
  });
}
