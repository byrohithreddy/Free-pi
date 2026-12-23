// ============================================================
// Status Checker Route — /api/check-status
// Cached 3s per order_id, invalidated on payment status updates.
// ============================================================

import { jsonResponse, parseJsonBody } from '../lib/utils.js';
import { findTransactionByOrderId } from '../lib/db.js';
import { cacheGet, cacheSet, cacheKeys } from '../lib/cache.js';
import { cleanString, isValidOrderId } from '../lib/validate.js';

export async function handleStatusChecker(request, env) {
  const body = await parseJsonBody(request);
  const orderId = cleanString(body?.order_id, 100);

  if (!orderId) {
    return jsonResponse({ error: 'order_id is required.' }, 400);
  }

  if (!isValidOrderId(orderId)) {
    return jsonResponse({ error: 'Invalid order_id format.' }, 400);
  }

  const key = cacheKeys.orderStatus(orderId);
  const cached = await cacheGet(env, key);
  if (cached) return jsonResponse(cached);

  const transaction = await findTransactionByOrderId(env.DB, orderId);
  if (!transaction) {
    return jsonResponse({ error: 'Order not found' }, 404);
  }

  const payload = {
    status: transaction.status,
    created_at: transaction.created_at,
  };

  await cacheSet(env, key, payload, 3);
  return jsonResponse(payload);
}
