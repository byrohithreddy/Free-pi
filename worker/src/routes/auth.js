// ============================================================
// Auth Routes — /api/auth/*
// ============================================================

import { jsonResponse, parseJsonBody } from '../lib/utils.js';
import {
  hashPassword,
  comparePassword,
  signToken,
  generateApiKeys,
  hashApiKey,
} from '../lib/auth.js';
import {
  findMerchantByEmail,
  createMerchant,
} from '../lib/db.js';
import { cleanString, isValidEmail, isValidUpiId } from '../lib/validate.js';
import { authenticate } from '../middleware/auth.js';

export async function handleAuth(request, env, path, method) {
  if (path === '/api/auth/register' && method === 'POST') {
    return handleRegister(request, env);
  }

  if (path === '/api/auth/login' && method === 'POST') {
    return handleLogin(request, env);
  }

  if (path === '/api/auth/me' && method === 'GET') {
    return handleMe(request, env);
  }

  return jsonResponse({ error: 'Not found' }, 404);
}

function formatMerchantProfile(merchant) {
  return {
    id: String(merchant.id),
    email: merchant.email,
    businessName: merchant.business_name,
    upiId: merchant.upi_id,
    phone: merchant.phone || undefined,
    apiKeyPublic: merchant.api_key_public,
    createdAt: merchant.created_at,
  };
}

async function handleRegister(request, env) {
  if (!env?.JWT_SECRET) {
    return jsonResponse({ error: 'Server authentication secret is not configured', code: 'SERVER_MISCONFIGURED' }, 500);
  }

  const body = await parseJsonBody(request);
  if (!body) return jsonResponse({ error: 'Invalid JSON body', code: 'VALIDATION_ERROR' }, 400);

  const email = cleanString(body.email, 254).toLowerCase();
  const password = body.password;
  const businessName = cleanString(body.businessName, 100);
  const upiId = cleanString(body.upiId, 100);
  const phone = cleanString(body.phone, 32) || null;

  if (!email || !password || !businessName || !upiId) {
    return jsonResponse({ error: 'Missing required fields: email, password, businessName, upiId', code: 'VALIDATION_ERROR' }, 400);
  }

  if (!isValidEmail(email)) {
    return jsonResponse({ error: 'Invalid email address', code: 'VALIDATION_ERROR' }, 400);
  }

  if (businessName.length < 2) {
    return jsonResponse({ error: 'Business name must be 2-100 characters', code: 'VALIDATION_ERROR' }, 400);
  }

  if (typeof password !== 'string' || password.length < 8) {
    return jsonResponse({ error: 'Password must be at least 8 characters', code: 'VALIDATION_ERROR' }, 400);
  }

  if (!isValidUpiId(upiId)) {
    return jsonResponse({ error: 'Invalid UPI ID format. Expected: username@bank', code: 'INVALID_UPI_ID' }, 400);
  }

  const existing = await findMerchantByEmail(env.DB, email);
  if (existing) {
    return jsonResponse({ error: 'Email already registered', code: 'EMAIL_EXISTS' }, 409);
  }

  const passwordHash = await hashPassword(password);
  const { publicKey, secretKey } = generateApiKeys();
  const secretHash = await hashApiKey(secretKey);

  const merchant = await createMerchant(env.DB, {
    email,
    passwordHash,
    businessName,
    upiId,
    phone,
    apiKeyPublic: publicKey,
    apiKeySecretHash: secretHash,
  });

  const token = await signToken({ merchantId: merchant.id, email: merchant.email }, env.JWT_SECRET);

  return jsonResponse({
    token,
    merchant: formatMerchantProfile(merchant),
    apiKeyPublic: publicKey,
    apiKeySecret: secretKey,
  }, 201);
}

async function handleLogin(request, env) {
  if (!env?.JWT_SECRET) {
    return jsonResponse({ error: 'Server authentication secret is not configured', code: 'SERVER_MISCONFIGURED' }, 500);
  }

  const body = await parseJsonBody(request);
  if (!body) return jsonResponse({ error: 'Invalid JSON body', code: 'VALIDATION_ERROR' }, 400);

  const email = cleanString(body.email, 254).toLowerCase();
  const password = body.password;
  if (!email || typeof password !== 'string' || !password) {
    return jsonResponse({ error: 'Missing required fields: email, password', code: 'VALIDATION_ERROR' }, 400);
  }

  const merchant = await findMerchantByEmail(env.DB, email);
  if (!merchant) {
    return jsonResponse({ error: 'Invalid email or password', code: 'INVALID_CREDENTIALS' }, 401);
  }

  const valid = await comparePassword(password, merchant.password_hash);
  if (!valid) {
    return jsonResponse({ error: 'Invalid email or password', code: 'INVALID_CREDENTIALS' }, 401);
  }

  const token = await signToken({ merchantId: merchant.id, email: merchant.email }, env.JWT_SECRET);

  return jsonResponse({
    token,
    merchant: formatMerchantProfile(merchant),
  });
}

async function handleMe(request, env) {
  const auth = await authenticate(request, env);
  if (auth.error) return auth.error;
  return jsonResponse(formatMerchantProfile(auth.merchant));
}
