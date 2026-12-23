// ============================================================
// Merchant Routes — /api/merchant/*
// ============================================================

import {
  jsonResponse,
  parseJsonBody,
  formatTransaction,
  formatMerchantProfile,
  parseRotationUpiIds,
  getActiveUpiPool,
} from '../lib/utils.js';
import {
  generateApiKeys,
  hashApiKey,
  hashPassword,
  verifyPassword,
  timingSafeEqual,
} from '../lib/auth.js';
import {
  updateMerchant,
  getMerchantStats,
  getSystemGrowthStats,
  getUpiRotationStats,
} from '../lib/db.js';
import { cacheGet, cacheSet, cacheDelete, cacheKeys } from '../lib/cache.js';
import { cleanString, isValidUpiId, isValidRotationMode } from '../lib/validate.js';
import { parseUpiQrPayload, PERSONAL_QR_MESSAGE } from '../lib/upi.js';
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

  if (path === '/api/merchant/upi-qr' && method === 'PUT') {
    return handleUpdateUpiQr(request, env);
  }

  if (path === '/api/merchant/rotation' && method === 'GET') {
    return handleGetRotation(request, env);
  }

  if (path === '/api/merchant/rotation' && method === 'PUT') {
    return handleUpdateRotation(request, env);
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
    if (cleanUpi.toLowerCase() !== String(merchant.upi_id || '').trim().toLowerCase()) {
      return jsonResponse(
        {
          error: 'To change your primary UPI ID, scan or upload a merchant UPI QR code.',
          code: 'QR_REQUIRED',
        },
        400
      );
    }
  }

  if (body.newPassword) {
    if (!body.currentPassword || typeof body.currentPassword !== 'string') {
      return jsonResponse({ error: 'Current password required to change password', code: 'CURRENT_PASSWORD_REQUIRED' }, 400);
    }
    const valid = await verifyPassword(body.currentPassword, merchant.password_hash);
    if (!valid) {
      return jsonResponse({ error: 'Current password is incorrect', code: 'WRONG_PASSWORD' }, 400);
    }
    if (typeof body.newPassword !== 'string' || body.newPassword.length < 8) {
      return jsonResponse({ error: 'New password must be at least 8 characters', code: 'PASSWORD_TOO_SHORT' }, 400);
    }
    updates.passwordHash = await hashPassword(body.newPassword);
  }

  if (Object.keys(updates).length === 0) {
    return jsonResponse(formatMerchantProfile(merchant));
  }

  const updated = await updateMerchant(env.DB, merchant.id, updates);

  // Invalidate cached API-key merchant entry so updated business name applies immediately
  if (updates.businessName !== undefined) {
    await cacheDelete(env, cacheKeys.apiKeyMerchant(merchant.api_key_secret_hash));
  }

  return jsonResponse(formatMerchantProfile(updated));
}

// ---------------------------------------------------------------------------
// PUT /api/merchant/upi-qr — Update primary UPI identity from a merchant QR
// ---------------------------------------------------------------------------
async function handleUpdateUpiQr(request, env) {
  const auth = await authenticate(request, env);
  if (auth.error) return auth.error;
  const merchant = auth.merchant;

  const body = await parseJsonBody(request);
  if (!body) return jsonResponse({ error: 'Invalid JSON body', code: 'VALIDATION_ERROR' }, 400);

  const rawQrPayload = typeof body.qrPayload === 'string' ? body.qrPayload.trim() : '';
  if (!rawQrPayload) {
    return jsonResponse(
      { error: 'Please paste or upload a merchant UPI QR code.', code: 'EMPTY_PAYLOAD' },
      400
    );
  }

  const parsedQr = parseUpiQrPayload(rawQrPayload);
  if (!parsedQr.ok) {
    return jsonResponse({ error: parsedQr.error, code: parsedQr.code }, 400);
  }

  if (!parsedQr.data.isMerchantQr) {
    return jsonResponse({ error: PERSONAL_QR_MESSAGE, code: 'PERSONAL_QR' }, 400);
  }

  const updated = await updateMerchant(env.DB, merchant.id, {
    upiId: parsedQr.data.pa,
    payeeName: parsedQr.data.pn,
    merchantCategory: parsedQr.data.mc,
  });

  await cacheDelete(
    env,
    cacheKeys.apiKeyMerchant(merchant.api_key_secret_hash),
    cacheKeys.merchantStats(merchant.id)
  );

  return jsonResponse(formatMerchantProfile(updated));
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

// ---------------------------------------------------------------------------
// Helpers & Routes — Dynamic UPI Rotation (/api/merchant/rotation)
// ---------------------------------------------------------------------------
async function buildRotationPayload(env, merchant) {
  const extraUpiIds = parseRotationUpiIds(merchant.rotation_upi_ids);
  const enabled = Boolean(merchant.rotation_enabled);
  const mode = merchant.rotation_mode === 'ROUND_ROBIN' ? 'ROUND_ROBIN' : 'RANDOM';
  const primaryUpiId = merchant.upi_id;
  const activePool = getActiveUpiPool(merchant);
  const rawStats = await getUpiRotationStats(env.DB, merchant.id);

  const statsByKey = new Map();
  let totalRoutedTransactions = 0;
  for (const row of rawStats) {
    statsByKey.set(row.upiId.toLowerCase(), row);
    totalRoutedTransactions += row.totalCount;
  }

  const labelByKey = new Map();
  labelByKey.set(primaryUpiId.toLowerCase(), 'Primary UPI');
  for (const entry of extraUpiIds) {
    const key = entry.upiId.toLowerCase();
    if (!labelByKey.has(key)) {
      labelByKey.set(key, entry.label || 'Backup UPI');
    }
  }

  const orderedEntries = [];
  const addedKeys = new Set();

  const pushEntry = (upiId, isPrimary, isActive) => {
    const key = upiId.toLowerCase();
    if (addedKeys.has(key)) return;
    addedKeys.add(key);
    const stat = statsByKey.get(key);
    const totalCount = stat?.totalCount || 0;
    const sharePercent = totalRoutedTransactions > 0
      ? Math.round((totalCount / totalRoutedTransactions) * 1000) / 10
      : 0;
    orderedEntries.push({
      upiId,
      label: labelByKey.get(key) || (isPrimary ? 'Primary UPI' : 'Previous UPI'),
      isPrimary,
      isActive,
      totalCount,
      confirmedCount: stat?.confirmedCount || 0,
      pendingCount: stat?.pendingCount || 0,
      rejectedCount: stat?.rejectedCount || 0,
      confirmedAmount: stat?.confirmedAmount || 0,
      sharePercent,
    });
  };

  // Primary first
  pushEntry(primaryUpiId, true, true);

  // Configured extra slots
  for (const entry of extraUpiIds) {
    pushEntry(entry.upiId, false, enabled);
  }

  // Historical UPI IDs that received payments before being edited/removed
  for (const row of rawStats) {
    pushEntry(row.upiId, false, false);
  }

  return {
    enabled,
    mode,
    primaryUpiId,
    extraUpiIds,
    maxTotal: 3,
    activeCount: activePool.length,
    totalRoutedTransactions,
    stats: orderedEntries,
  };
}

async function handleGetRotation(request, env) {
  const auth = await authenticate(request, env);
  if (auth.error) return auth.error;

  const payload = await buildRotationPayload(env, auth.merchant);
  return jsonResponse(payload);
}

async function handleUpdateRotation(request, env) {
  const auth = await authenticate(request, env);
  if (auth.error) return auth.error;
  const merchant = auth.merchant;

  const body = await parseJsonBody(request);
  if (!body) return jsonResponse({ error: 'Invalid JSON body', code: 'VALIDATION_ERROR' }, 400);

  if (typeof body.enabled !== 'boolean') {
    return jsonResponse({ error: 'enabled must be a boolean', code: 'VALIDATION_ERROR' }, 400);
  }

  if (!isValidRotationMode(body.mode)) {
    return jsonResponse({ error: 'mode must be RANDOM or ROUND_ROBIN', code: 'VALIDATION_ERROR' }, 400);
  }

  if (!Array.isArray(body.extraUpiIds)) {
    return jsonResponse({ error: 'extraUpiIds must be an array', code: 'VALIDATION_ERROR' }, 400);
  }

  if (body.extraUpiIds.length > 2) {
    return jsonResponse(
      { error: 'You can add up to 2 backup UPI IDs (3 total including your primary UPI ID).', code: 'MAX_UPI_EXCEEDED' },
      400
    );
  }

  const seen = new Set([merchant.upi_id.trim().toLowerCase()]);
  const sanitizedExtras = [];

  for (let i = 0; i < body.extraUpiIds.length; i++) {
    const rawEntry = body.extraUpiIds[i];
    const rawUpi = typeof rawEntry === 'string' ? rawEntry : rawEntry?.upiId;
    const rawLabel = typeof rawEntry === 'object' && rawEntry !== null ? rawEntry.label : '';
    const cleanUpi = cleanString(rawUpi, 100);
    const cleanLabel = cleanString(rawLabel, 40);

    if (!cleanUpi || !isValidUpiId(cleanUpi)) {
      return jsonResponse(
        { error: `Backup UPI ID #${i + 1} has an invalid format (example: merchant@bank).`, code: 'INVALID_UPI_ID' },
        400
      );
    }

    const lower = cleanUpi.toLowerCase();
    if (seen.has(lower)) {
      return jsonResponse(
        { error: `Duplicate UPI ID detected: ${cleanUpi}. Each slot must use a unique UPI ID.`, code: 'DUPLICATE_UPI_ID' },
        400
      );
    }

    seen.add(lower);
    sanitizedExtras.push({ upiId: cleanUpi, label: cleanLabel });
  }

  const updated = await updateMerchant(env.DB, merchant.id, {
    rotationEnabled: body.enabled,
    rotationMode: body.mode,
    rotationUpiIds: JSON.stringify(sanitizedExtras),
  });

  // Ensure API-key payment creation immediately uses the updated rotation settings
  await cacheDelete(env, cacheKeys.apiKeyMerchant(merchant.api_key_secret_hash));

  const payload = await buildRotationPayload(env, updated);
  return jsonResponse(payload);
}
