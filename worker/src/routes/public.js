// ============================================================
// Public Routes — /api/public/*
// No authentication required; hot checkout GET is cached for 3s
// and invalidated immediately on every write.
// ============================================================

import { jsonResponse, parseJsonBody } from '../lib/utils.js';
import {
  findTransactionByTxnId,
  updateTransaction,
  findMerchantById,
} from '../lib/db.js';
import { cacheGet, cacheSet, cacheDelete, cacheKeys } from '../lib/cache.js';
import {
  cleanString,
  isValidCustomerName,
  isValidEmail,
  isValidTransactionId,
  isValidUtr,
} from '../lib/validate.js';

export async function handlePublic(request, env, path, method) {
  const customerMatch = path.match(/^\/api\/public\/payment\/([^/]+)\/customer$/);
  if (customerMatch && method === 'POST') {
    return handleSaveCustomerDetails(request, env, customerMatch[1]);
  }

  const utrMatch = path.match(/^\/api\/public\/payment\/([^/]+)\/utr$/);
  if (utrMatch && method === 'POST') {
    return handleSubmitUtr(request, env, utrMatch[1]);
  }

  const getMatch = path.match(/^\/api\/public\/payment\/([^/]+)$/);
  if (getMatch && method === 'GET') {
    return handleGetPublicPayment(request, env, getMatch[1]);
  }

  return jsonResponse({ error: 'Not found' }, 404);
}

function validateCustomerDetails(body) {
  const customerName = cleanString(body?.customerName, 100);
  const customerEmail = cleanString(body?.customerEmail, 254);

  if (!customerName) {
    return { error: 'Customer name is required.' };
  }
  if (!isValidCustomerName(customerName)) {
    return { error: 'Invalid customer name. Use 2-100 letters and spaces only.' };
  }
  if (!customerEmail) {
    return { error: 'Customer email is required.' };
  }
  if (!isValidEmail(customerEmail)) {
    return { error: 'Invalid customer email address.' };
  }

  return { customerName, customerEmail };
}

async function findPendingPublicTransaction(db, transactionId) {
  const transaction = await findTransactionByTxnId(db, transactionId);
  if (!transaction) {
    return { error: jsonResponse({ error: 'Transaction not found', code: 'NOT_FOUND' }, 404) };
  }

  if (transaction.status !== 'PENDING') {
    return { error: jsonResponse({ error: 'This payment has already been processed.', code: 'ALREADY_PROCESSED' }, 400) };
  }

  return { transaction };
}

// ---------------------------------------------------------------------------
// POST /api/public/payment/:transactionId/customer — Save customer details
// ---------------------------------------------------------------------------
async function handleSaveCustomerDetails(request, env, transactionId) {
  if (!isValidTransactionId(transactionId)) {
    return jsonResponse({ error: 'Invalid transaction ID' }, 400);
  }

  const body = await parseJsonBody(request);
  if (!body) return jsonResponse({ error: 'Invalid JSON body', code: 'VALIDATION_ERROR' }, 400);

  const validated = validateCustomerDetails(body);
  if (validated.error) return jsonResponse({ error: validated.error }, 400);

  const lookup = await findPendingPublicTransaction(env.DB, transactionId);
  if (lookup.error) return lookup.error;

  const updated = await updateTransaction(
    env.DB,
    lookup.transaction.id,
    {
      customerName: validated.customerName,
      customerEmail: validated.customerEmail,
    },
    true
  );

  if (!updated) {
    return jsonResponse({ error: 'This payment has already been processed.', code: 'ALREADY_PROCESSED' }, 409);
  }

  await cacheDelete(
    env,
    cacheKeys.publicPayment(transactionId),
    cacheKeys.merchantStats(lookup.transaction.merchant_id)
  );

  return jsonResponse({
    message: 'Customer details saved successfully.',
    customerName: validated.customerName,
    customerEmail: validated.customerEmail,
  });
}

// ---------------------------------------------------------------------------
// POST /api/public/payment/:transactionId/utr — Submit UTR proof
// ---------------------------------------------------------------------------
async function handleSubmitUtr(request, env, transactionId) {
  if (!isValidTransactionId(transactionId)) {
    return jsonResponse({ error: 'Invalid transaction ID' }, 400);
  }

  const body = await parseJsonBody(request);
  if (!body) return jsonResponse({ error: 'Invalid JSON body', code: 'VALIDATION_ERROR' }, 400);

  const utrNumber = cleanString(body?.utrNumber, 22);
  const validated = validateCustomerDetails(body);

  if (!isValidUtr(utrNumber)) {
    return jsonResponse({ error: 'Invalid UTR number. Must be 6-22 alphanumeric characters.' }, 400);
  }

  if (validated.error) return jsonResponse({ error: validated.error }, 400);

  const lookup = await findPendingPublicTransaction(env.DB, transactionId);
  if (lookup.error) return lookup.error;

  const updated = await updateTransaction(
    env.DB,
    lookup.transaction.id,
    {
      utrNumber,
      customerName: validated.customerName,
      customerEmail: validated.customerEmail,
    },
    true
  );

  if (!updated) {
    return jsonResponse({ error: 'This payment has already been processed.', code: 'ALREADY_PROCESSED' }, 409);
  }

  await cacheDelete(
    env,
    cacheKeys.publicPayment(transactionId),
    cacheKeys.merchantStats(lookup.transaction.merchant_id)
  );

  return jsonResponse({ message: 'Payment proof submitted successfully. The merchant will verify and confirm shortly.' });
}

// ---------------------------------------------------------------------------
// GET /api/public/payment/:transactionId — Cached 3s to absorb polling spikes
// ---------------------------------------------------------------------------
async function handleGetPublicPayment(request, env, transactionId) {
  if (!isValidTransactionId(transactionId)) {
    return jsonResponse({ error: 'Invalid transaction ID', code: 'VALIDATION_ERROR' }, 400);
  }

  const key = cacheKeys.publicPayment(transactionId);
  const cached = await cacheGet(env, key);
  if (cached) return jsonResponse(cached);

  const transaction = await findTransactionByTxnId(env.DB, transactionId);
  if (!transaction) {
    return jsonResponse({ error: 'Transaction not found', code: 'NOT_FOUND' }, 404);
  }

  const merchant = await findMerchantById(env.DB, transaction.merchant_id);

  const payload = {
    transactionId: transaction.transaction_id,
    amount: Number(transaction.amount),
    currency: transaction.currency,
    merchantName: merchant?.business_name || 'Merchant',
    orderId: transaction.order_id,
    description: transaction.description,
    status: transaction.status,
    qrCodeDataUrl: transaction.qr_code_data_url,
    upiIntentUrl: transaction.upi_intent_url,
    receivingUpiId: transaction.receiving_upi_id || merchant?.upi_id || null,
    utrNumber: transaction.utr_number,
    customerName: transaction.customer_name,
    customerEmail: transaction.customer_email,
    createdAt: transaction.created_at,
    updatedAt: transaction.updated_at,
  };

  await cacheSet(env, key, payload, 3);
  return jsonResponse(payload);
}
