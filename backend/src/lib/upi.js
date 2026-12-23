// ============================================================
// UPI QR Parser & Spec-Compliant Intent Link Builder
// Pure module — only imports isValidUpiId from validate.js
// ============================================================

import { isValidUpiId } from './validate.js';

export const PERSONAL_QR_MESSAGE =
  'This looks like a personal UPI QR code (missing a 4-digit merchant category code). ' +
  'Please use your bank or PSP-issued merchant/business QR code so customer payments carry ' +
  'your registered payee name and merchant category.';

/**
 * Strip control characters, collapse whitespace, trim, and cap at 99 chars.
 * Used on both ingest and egress so malformed payee names cannot be stored or emitted.
 */
export function normalizePayeeName(raw) {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 99);
}

/**
 * Parse and validate a raw UPI QR payload (full upi://pay?... URI or bare query string).
 * Returns { ok: true, data } or { ok: false, code, error }.
 */
export function parseUpiQrPayload(raw) {
  if (typeof raw !== 'string' || !raw.trim()) {
    return {
      ok: false,
      code: 'EMPTY_PAYLOAD',
      error: 'Paste the text behind your QR code or upload a QR image.',
    };
  }

  const trimmed = raw.trim();

  if (/^https?:\/\//i.test(trimmed)) {
    return {
      ok: false,
      code: 'NOT_UPI_QR',
      error: 'That is a website link, not a UPI payment QR.',
    };
  }

  let queryString = '';
  if (/^upi:\/\/pay\?/i.test(trimmed)) {
    queryString = trimmed.slice(trimmed.indexOf('?') + 1);
  } else if (trimmed.includes('?')) {
    return {
      ok: false,
      code: 'INVALID_PAYLOAD',
      error: 'This does not look like a UPI QR payload. It should start with upi://pay?',
    };
  } else if (trimmed.includes('=')) {
    queryString = trimmed;
  } else {
    return {
      ok: false,
      code: 'INVALID_PAYLOAD',
      error: 'This does not look like a UPI QR payload. It should start with upi://pay?',
    };
  }

  if (!queryString.trim()) {
    return {
      ok: false,
      code: 'INVALID_PAYLOAD',
      error: 'This does not look like a UPI QR payload. It should start with upi://pay?',
    };
  }

  const params = new URLSearchParams(queryString);
  const rawPa = (params.get('pa') || '').trim();

  if (!rawPa) {
    return {
      ok: false,
      code: 'MISSING_VPA',
      error: 'The QR payload has no payee address (pa).',
    };
  }

  if (!isValidUpiId(rawPa)) {
    return {
      ok: false,
      code: 'INVALID_VPA',
      error: `Invalid payee address (pa) in QR code: ${rawPa}`,
    };
  }

  const rawPn = params.get('pn');
  const pn = rawPn ? normalizePayeeName(rawPn) || null : null;

  const rawMc = (params.get('mc') || '').trim();
  const isMerchantQr = /^\d{4}$/.test(rawMc) && rawMc !== '0000';
  const mc = isMerchantQr ? rawMc : null;

  return {
    ok: true,
    data: {
      pa: rawPa,
      pn,
      mc,
      am: (params.get('am') || '').trim() || null,
      cu: (params.get('cu') || 'INR').trim() || 'INR',
      tr: (params.get('tr') || '').trim() || null,
      tn: (params.get('tn') || '').trim() || null,
      isMerchantQr,
    },
  };
}

/**
 * Build a spec-compliant upi://pay?... intent URL preserving the merchant's payee name
 * verbatim (URL-encoded) and real 4-digit merchant category code (MCC).
 */
export function buildUpiIntentUrl({
  vpa,
  payeeName,
  merchantCategory,
  amountPaise,
  orderId,
  txnRef,
}) {
  const encodePa = (value) => encodeURIComponent(String(value || '').trim()).replace(/%40/g, '@');
  const safeName = normalizePayeeName(payeeName || '');
  const amountStr = (Number(amountPaise) / 100).toFixed(2);
  const cleanOrderId = String(orderId || '').replace(/[^a-zA-Z0-9\-]/g, '').slice(0, 31);
  const tn = `Payment for Order ${cleanOrderId}`.slice(0, 50);
  const cleanTxnRef = String(txnRef || '').replace(/[^a-zA-Z0-9]/g, '').slice(0, 35);
  const mc = /^\d{4}$/.test(String(merchantCategory || '').trim())
    ? String(merchantCategory).trim()
    : '0000';

  const params = [
    `pa=${encodePa(vpa)}`,
    `pn=${encodeURIComponent(safeName)}`,
    `am=${amountStr}`,
    `cu=INR`,
    `tn=${encodeURIComponent(tn)}`,
    `tr=${cleanTxnRef}`,
    `mc=${mc}`,
    `mode=00`,
    `purpose=00`,
  ].join('&');

  return `upi://pay?${params}`;
}
