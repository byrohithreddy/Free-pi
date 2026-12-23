// ============================================================
// Shared input validators — single source of truth across routes
// ============================================================

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UPI_ID_REGEX = /^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$/;
const ORDER_ID_REGEX = /^[a-zA-Z0-9_\-.]{1,100}$/;
const TRANSACTION_ID_REGEX = /^[a-zA-Z0-9_\-]{4,64}$/;
const UTR_REGEX = /^[a-zA-Z0-9]{6,22}$/;
const CUSTOMER_NAME_REGEX = /^[A-Za-z ]{2,100}$/;
const IDEMPOTENCY_KEY_REGEX = /^[a-zA-Z0-9_\-:.]{1,128}$/;

export function cleanString(value, maxLen = 256) {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

export function isValidEmail(email) {
  return typeof email === 'string' && email.length <= 254 && EMAIL_REGEX.test(email);
}

export function isValidUpiId(upiId) {
  return typeof upiId === 'string' && upiId.length >= 3 && upiId.length <= 100 && UPI_ID_REGEX.test(upiId);
}

export function isValidOrderId(orderId) {
  return typeof orderId === 'string' && ORDER_ID_REGEX.test(orderId);
}

export function isValidTransactionId(transactionId) {
  return typeof transactionId === 'string' && TRANSACTION_ID_REGEX.test(transactionId);
}

export function isValidUtr(utr) {
  return typeof utr === 'string' && UTR_REGEX.test(utr);
}

export function isValidCustomerName(name) {
  return typeof name === 'string' && CUSTOMER_NAME_REGEX.test(name);
}

export function isValidIdempotencyKey(key) {
  return typeof key === 'string' && IDEMPOTENCY_KEY_REGEX.test(key);
}

export function isValidRotationMode(mode) {
  return mode === 'RANDOM' || mode === 'ROUND_ROBIN';
}
