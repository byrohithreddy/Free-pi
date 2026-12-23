// ============================================================
// Shared utilities — response helpers
// ============================================================

export function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

export async function parseJsonBody(request) {
  try {
    const text = await request.text();
    if (!text || text.trim() === '') return {};
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// Parse stored JSON array of up to 2 extra rotation UPI IDs safely
export function parseRotationUpiIds(raw) {
  if (!raw) return [];
  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(parsed)) return [];
  const result = [];
  for (const item of parsed) {
    if (result.length >= 2) break;
    if (typeof item === 'string' && item.trim()) {
      result.push({ upiId: item.trim(), label: '' });
    } else if (item && typeof item === 'object' && typeof item.upiId === 'string' && item.upiId.trim()) {
      result.push({
        upiId: item.upiId.trim(),
        label: typeof item.label === 'string' ? item.label.trim().slice(0, 40) : '',
      });
    }
  }
  return result;
}

// Build deduplicated active UPI pool: [primary, ...extra] (max 3 total)
export function getActiveUpiPool(merchant) {
  const seen = new Set();
  const pool = [];
  const pushUnique = (upiId) => {
    const clean = typeof upiId === 'string' ? upiId.trim() : '';
    if (!clean) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    pool.push(clean);
  };

  pushUnique(merchant?.upi_id);
  if (merchant?.rotation_enabled) {
    for (const entry of parseRotationUpiIds(merchant.rotation_upi_ids)) {
      if (pool.length >= 3) break;
      pushUnique(entry.upiId);
    }
  }
  return pool;
}

// Extract the payee VPA (pa=) from a stored upi://pay?... intent URL for legacy rows
export function extractUpiIdFromIntent(intentUrl) {
  if (typeof intentUrl !== 'string' || !intentUrl) return null;
  try {
    const queryIdx = intentUrl.indexOf('?');
    if (queryIdx === -1) return null;
    const params = new URLSearchParams(intentUrl.slice(queryIdx + 1));
    const pa = params.get('pa')?.trim();
    return pa || null;
  } catch {
    return null;
  }
}

// Format a raw D1 transaction row to the API response shape
export function formatTransaction(t) {
  return {
    id: String(t.id),
    transactionId: t.transaction_id,
    merchantId: String(t.merchant_id),
    amount: Number(t.amount),
    currency: t.currency,
    orderId: t.order_id,
    description: t.description || null,
    customerName: t.customer_name || null,
    customerEmail: t.customer_email || null,
    customerPhone: t.customer_phone || null,
    upiIntentUrl: t.upi_intent_url,
    qrCodeDataUrl: t.qr_code_data_url,
    receivingUpiId: t.receiving_upi_id || extractUpiIdFromIntent(t.upi_intent_url) || null,
    status: t.status,
    merchantNotes: t.merchant_notes || null,
    utrNumber: t.utr_number || null,
    createdAt: t.created_at,
    confirmedAt: t.confirmed_at || null,
    updatedAt: t.updated_at,
  };
}

// Format a raw D1 merchant row to the API response shape
export function formatMerchantProfile(merchant) {
  const merchantCategory = merchant.merchant_category || '0000';
  const payeeName = merchant.payee_name || null;
  return {
    id: String(merchant.id),
    email: merchant.email,
    businessName: merchant.business_name,
    upiId: merchant.upi_id,
    payeeName,
    merchantCategory,
    qrVerified: Boolean(payeeName || merchantCategory !== '0000'),
    phone: merchant.phone || undefined,
    apiKeyPublic: merchant.api_key_public,
    rotationEnabled: Boolean(merchant.rotation_enabled),
    rotationMode: merchant.rotation_mode === 'ROUND_ROBIN' ? 'ROUND_ROBIN' : 'RANDOM',
    rotationUpiIds: parseRotationUpiIds(merchant.rotation_upi_ids),
    createdAt: merchant.created_at,
  };
}
