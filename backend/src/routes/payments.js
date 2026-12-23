// ============================================================
// Payment Routes — /api/payments*
// Supports optional Idempotency-Key header on POST /api/payments
// and atomic pending->final state transitions with cache invalidation.
// ============================================================

import { jsonResponse, parseJsonBody, formatTransaction, getActiveUpiPool } from '../lib/utils.js';
import {
  generateTransactionId,
  generateTransactionHash,
} from '../lib/auth.js';
import { buildUpiIntentUrl } from '../lib/upi.js';
import {
  createTransaction,
  findTransactionByIdempotencyKey,
  findTransactionByTxnIdAndMerchant,
  findPendingTransactionByUtr,
  updateTransaction,
  listTransactions,
  incrementMerchantTransactions,
  addMerchantCollected,
  claimNextRotationIndex,
} from '../lib/db.js';
import { cacheDelete, cacheKeys } from '../lib/cache.js';
import {
  cleanString,
  isValidOrderId,
  isValidTransactionId,
  isValidIdempotencyKey,
} from '../lib/validate.js';
import { authenticate, apiKeyOrJwtAuth } from '../middleware/auth.js';

export async function handlePayments(request, env, path, method) {
  if (path === '/api/payments' && method === 'POST') {
    return handleCreatePayment(request, env);
  }

  if (path === '/api/payments' && method === 'GET') {
    return handleListPayments(request, env);
  }

  if (path === '/api/payments/confirm-by-utr' && method === 'POST') {
    return handleConfirmByUtr(request, env);
  }

  const confirmMatch = path.match(/^\/api\/payments\/([^/]+)\/confirm$/);
  if (confirmMatch && method === 'POST') {
    return handleConfirmPayment(request, env, confirmMatch[1]);
  }

  const rejectMatch = path.match(/^\/api\/payments\/([^/]+)\/reject$/);
  if (rejectMatch && method === 'POST') {
    return handleRejectPayment(request, env, rejectMatch[1]);
  }

  const getMatch = path.match(/^\/api\/payments\/([^/]+)$/);
  if (getMatch && method === 'GET') {
    return handleGetPayment(request, env, getMatch[1]);
  }

  return jsonResponse({ error: 'Not found' }, 404);
}

function buildCreatePaymentResponse(transaction, env, request) {
  const configured = (env.FRONTEND_URL || '').split(',')[0].trim().replace(/\/+$/, '');
  const baseUrl = configured || new URL(request.url).origin;
  const paymentUrl = `${baseUrl}/pay/${transaction.transaction_id}`;
  return {
    transactionId: transaction.transaction_id,
    paymentUrl,
    redirectUrl: paymentUrl,
    amount: transaction.amount,
    orderId: transaction.order_id,
    description: transaction.description,
    qrCodeDataUrl: transaction.qr_code_data_url,
    upiIntentUrl: transaction.upi_intent_url,
    receivingUpiId: transaction.receiving_upi_id || null,
    status: transaction.status,
  };
}

async function selectReceivingUpiId(merchant, env) {
  const pool = getActiveUpiPool(merchant);
  if (pool.length <= 1) {
    return merchant.upi_id;
  }

  if (merchant.rotation_mode === 'ROUND_ROBIN') {
    const nextIndex = await claimNextRotationIndex(env.DB, merchant.id);
    return pool[nextIndex % pool.length];
  }

  const rand = new Uint32Array(1);
  crypto.getRandomValues(rand);
  const idx = Math.floor((rand[0] / 0x100000000) * pool.length);
  return pool[idx];
}

async function invalidateTransactionCaches(env, merchantId, transaction) {
  await cacheDelete(
    env,
    cacheKeys.merchantStats(merchantId),
    transaction?.transaction_id ? cacheKeys.publicPayment(transaction.transaction_id) : null,
    transaction?.order_id ? cacheKeys.orderStatus(transaction.order_id) : null
  );
}

// ---------------------------------------------------------------------------
// POST /api/payments — Create payment request (idempotent when key supplied)
// ---------------------------------------------------------------------------
async function handleCreatePayment(request, env) {
  const auth = await apiKeyOrJwtAuth(request, env);
  if (auth.error) return auth.error;
  const merchant = auth.merchant;

  const transactionSecret = env?.TRANSACTION_SECRET || env?.JWT_SECRET;
  if (!transactionSecret) {
    return jsonResponse(
      { error: 'Server transaction signing secret is not configured', code: 'SERVER_MISCONFIGURED' },
      500
    );
  }

  const rawIdempotencyKey = request.headers.get('Idempotency-Key');
  let idempotencyKey = null;
  if (rawIdempotencyKey) {
    const trimmedKey = rawIdempotencyKey.trim();
    if (!isValidIdempotencyKey(trimmedKey)) {
      return jsonResponse({ error: 'Invalid Idempotency-Key header format', code: 'VALIDATION_ERROR' }, 400);
    }
    idempotencyKey = trimmedKey;

    const existing = await findTransactionByIdempotencyKey(env.DB, merchant.id, idempotencyKey);
    if (existing) {
      return jsonResponse(buildCreatePaymentResponse(existing, env, request), 200);
    }
  }

  const body = await parseJsonBody(request);
  if (!body) return jsonResponse({ error: 'Invalid JSON body', code: 'VALIDATION_ERROR' }, 400);

  const { amount, orderId, description } = body;

  if (amount === undefined || amount === null || !orderId || typeof orderId !== 'string') {
    return jsonResponse({ error: 'Missing required fields: amount, orderId', code: 'VALIDATION_ERROR' }, 400);
  }

  const cleanOrderId = cleanString(orderId, 100);
  if (!isValidOrderId(cleanOrderId)) {
    return jsonResponse(
      { error: 'orderId must be 1-100 characters (letters, numbers, _, -, .)', code: 'VALIDATION_ERROR' },
      400
    );
  }

  if (typeof amount !== 'number' || !Number.isInteger(amount) || amount < 100 || amount > 10000000) {
    return jsonResponse({ error: 'Amount must be an integer between 100 and 10000000 paise', code: 'VALIDATION_ERROR' }, 400);
  }

  if (!merchant.upi_id || !merchant.business_name) {
    return jsonResponse({
      error: 'Merchant profile is missing business name or UPI ID',
      code: 'MERCHANT_PROFILE_INCOMPLETE',
    }, 400);
  }

  const cleanDescription = cleanString(description, 250) || null;
  const transactionId = generateTransactionId();
  const timestamp = Date.now();
  let transaction;

  try {
    const transactionHash = await generateTransactionHash(
      merchant.id, amount, cleanOrderId, transactionId, timestamp, transactionSecret
    );

    const receivingUpiId = await selectReceivingUpiId(merchant, env);

    const upiIntentUrl = buildUpiIntentUrl({
      vpa: receivingUpiId,
      payeeName: merchant.payee_name || merchant.business_name,
      merchantCategory: merchant.merchant_category || '0000',
      amountPaise: amount,
      orderId: cleanOrderId,
      txnRef: transactionId,
    });
    const qrCodeDataUrl = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(upiIntentUrl)}`;

    transaction = await createTransaction(env.DB, {
      transactionId,
      merchantId: merchant.id,
      amount,
      currency: 'INR',
      orderId: cleanOrderId,
      description: cleanDescription,
      upiIntentUrl,
      qrCodeDataUrl,
      receivingUpiId,
      status: 'PENDING',
      transactionHash,
      idempotencyKey,
    });

    await incrementMerchantTransactions(env.DB, merchant.id);
    await invalidateTransactionCaches(env, merchant.id, transaction);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);

    // Handle concurrent duplicate Idempotency-Key safely
    if (idempotencyKey && /UNIQUE constraint failed/i.test(message)) {
      const existing = await findTransactionByIdempotencyKey(env.DB, merchant.id, idempotencyKey);
      if (existing) {
        return jsonResponse(buildCreatePaymentResponse(existing, env, request), 200);
      }
    }

    console.error('[payments] create failed:', message);
    const isSchemaError = /no such table|no such column|SQLITE_ERROR|D1_ERROR/i.test(message);

    return jsonResponse({
      error: isSchemaError
        ? 'Payment database is not initialized. Run npm run db:init from the project root.'
        : 'Unable to create payment',
      code: isSchemaError ? 'DATABASE_SETUP_ERROR' : 'PAYMENT_CREATE_FAILED',
    }, 500);
  }

  return jsonResponse(buildCreatePaymentResponse(transaction, env, request), 201);
}

// ---------------------------------------------------------------------------
// GET /api/payments — List payments (bounded pagination)
// ---------------------------------------------------------------------------
async function handleListPayments(request, env) {
  const auth = await authenticate(request, env);
  if (auth.error) return auth.error;
  const merchant = auth.merchant;

  const url = new URL(request.url);
  const rawStatus = url.searchParams.get('status') || undefined;
  const status = rawStatus && ['PENDING', 'CONFIRMED', 'REJECTED'].includes(rawStatus)
    ? rawStatus
    : undefined;

  const rawPage = parseInt(url.searchParams.get('page') || '1', 10);
  const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;

  const rawLimit = parseInt(url.searchParams.get('limit') || '50', 10);
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(rawLimit, 1), 500) : 50;

  const search = cleanString(url.searchParams.get('search') || '', 100) || undefined;

  const { transactions, total } = await listTransactions(env.DB, merchant.id, {
    status,
    search,
    page,
    limit,
  });

  return jsonResponse({
    transactions: transactions.map(formatTransaction),
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  });
}

// ---------------------------------------------------------------------------
// GET /api/payments/:transactionId — Get single payment
// ---------------------------------------------------------------------------
async function handleGetPayment(request, env, transactionId) {
  if (!isValidTransactionId(transactionId)) {
    return jsonResponse({ error: 'Invalid transaction ID', code: 'VALIDATION_ERROR' }, 400);
  }

  const auth = await authenticate(request, env);
  if (auth.error) return auth.error;
  const merchant = auth.merchant;

  const transaction = await findTransactionByTxnIdAndMerchant(env.DB, transactionId, merchant.id);
  if (!transaction) {
    return jsonResponse({ error: 'Transaction not found', code: 'NOT_FOUND' }, 404);
  }

  return jsonResponse(formatTransaction(transaction));
}

// ---------------------------------------------------------------------------
// POST /api/payments/:transactionId/confirm — Atomic confirm
// ---------------------------------------------------------------------------
async function handleConfirmPayment(request, env, transactionId) {
  if (!isValidTransactionId(transactionId)) {
    return jsonResponse({ error: 'Invalid transaction ID', code: 'VALIDATION_ERROR' }, 400);
  }

  const auth = await authenticate(request, env);
  if (auth.error) return auth.error;
  const merchant = auth.merchant;

  const body = await parseJsonBody(request);
  if (body === null) return jsonResponse({ error: 'Invalid JSON body', code: 'VALIDATION_ERROR' }, 400);

  const transaction = await findTransactionByTxnIdAndMerchant(env.DB, transactionId, merchant.id);
  if (!transaction) {
    return jsonResponse({ error: 'Transaction not found', code: 'NOT_FOUND' }, 404);
  }

  if (transaction.status !== 'PENDING') {
    return jsonResponse({ error: `Transaction is already ${transaction.status}`, code: 'ALREADY_PROCESSED' }, 400);
  }

  const merchantUtr = cleanString(body?.utrNumber, 22) || undefined;
  const customerUtr = transaction.utr_number;

  if (merchantUtr && customerUtr && merchantUtr !== customerUtr) {
    return jsonResponse({
      error: 'UTR mismatch. The UTR provided by the customer does not match your entry.',
      code: 'UTR_MISMATCH',
    }, 400);
  }

  const updated = await updateTransaction(
    env.DB,
    transaction.id,
    {
      status: 'CONFIRMED',
      confirmedAt: new Date().toISOString(),
      merchantNotes: cleanString(body?.notes, 500) || null,
      utrNumber: merchantUtr || customerUtr || null,
    },
    true
  );

  if (!updated) {
    return jsonResponse({ error: 'Transaction has already been processed', code: 'ALREADY_PROCESSED' }, 409);
  }

  await addMerchantCollected(env.DB, merchant.id, transaction.amount);
  await invalidateTransactionCaches(env, merchant.id, updated);

  return jsonResponse(formatTransaction(updated));
}

// ---------------------------------------------------------------------------
// POST /api/payments/confirm-by-utr — Atomic confirm by UTR match
// ---------------------------------------------------------------------------
async function handleConfirmByUtr(request, env) {
  const auth = await authenticate(request, env);
  if (auth.error) return auth.error;
  const merchant = auth.merchant;

  const body = await parseJsonBody(request);
  const utrNumber = cleanString(body?.utrNumber, 22);

  if (!utrNumber) {
    return jsonResponse({ error: 'UTR number is required' }, 400);
  }

  const transaction = await findPendingTransactionByUtr(env.DB, merchant.id, utrNumber);
  if (!transaction) {
    return jsonResponse({
      error: 'No pending transaction found with this UTR number. Please verify if the customer has submitted the proof.',
      code: 'UTR_NOT_FOUND',
    }, 404);
  }

  const updated = await updateTransaction(
    env.DB,
    transaction.id,
    {
      status: 'CONFIRMED',
      confirmedAt: new Date().toISOString(),
      merchantNotes: 'Automatically confirmed via UTR match',
    },
    true
  );

  if (!updated) {
    return jsonResponse({ error: 'Transaction has already been processed', code: 'ALREADY_PROCESSED' }, 409);
  }

  await addMerchantCollected(env.DB, merchant.id, transaction.amount);
  await invalidateTransactionCaches(env, merchant.id, updated);

  return jsonResponse({
    message: 'Payment automatically confirmed via UTR match!',
    transaction: formatTransaction(updated),
  });
}

// ---------------------------------------------------------------------------
// POST /api/payments/:transactionId/reject — Atomic reject
// ---------------------------------------------------------------------------
async function handleRejectPayment(request, env, transactionId) {
  if (!isValidTransactionId(transactionId)) {
    return jsonResponse({ error: 'Invalid transaction ID', code: 'VALIDATION_ERROR' }, 400);
  }

  const auth = await authenticate(request, env);
  if (auth.error) return auth.error;
  const merchant = auth.merchant;

  const body = await parseJsonBody(request);
  if (body === null) return jsonResponse({ error: 'Invalid JSON body', code: 'VALIDATION_ERROR' }, 400);

  const transaction = await findTransactionByTxnIdAndMerchant(env.DB, transactionId, merchant.id);
  if (!transaction) {
    return jsonResponse({ error: 'Transaction not found', code: 'NOT_FOUND' }, 404);
  }

  if (transaction.status !== 'PENDING') {
    return jsonResponse({ error: `Transaction is already ${transaction.status}`, code: 'ALREADY_PROCESSED' }, 400);
  }

  const updated = await updateTransaction(
    env.DB,
    transaction.id,
    {
      status: 'REJECTED',
      merchantNotes: cleanString(body?.notes, 500) || null,
    },
    true
  );

  if (!updated) {
    return jsonResponse({ error: 'Transaction has already been processed', code: 'ALREADY_PROCESSED' }, 409);
  }

  await invalidateTransactionCaches(env, merchant.id, updated);

  return jsonResponse(formatTransaction(updated));
}
