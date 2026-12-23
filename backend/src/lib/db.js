// ============================================================
// D1 Database helper — parameterized SQLite/D1 queries
// ============================================================

// ---------------------------------------------------------------------------
// Merchants
// ---------------------------------------------------------------------------

export async function pingDatabase(db) {
  const row = await db.prepare('SELECT 1 as ok').first();
  return row?.ok === 1;
}

export async function findMerchantByEmail(db, email) {
  const result = await db.prepare('SELECT * FROM merchants WHERE email = ?').bind(email).first();
  return result || null;
}

export async function findMerchantById(db, id) {
  const result = await db.prepare('SELECT * FROM merchants WHERE id = ?').bind(id).first();
  return result || null;
}

export async function findMerchantByApiKeyHash(db, apiKeySecretHash) {
  const result = await db
    .prepare('SELECT * FROM merchants WHERE api_key_secret_hash = ?')
    .bind(apiKeySecretHash)
    .first();
  return result || null;
}

export async function createMerchant(db, data) {
  const result = await db.prepare(`
    INSERT INTO merchants (
      email, password_hash, business_name, upi_id, payee_name, merchant_category,
      phone, api_key_public, api_key_secret_hash
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    RETURNING *
  `).bind(
    data.email,
    data.passwordHash,
    data.businessName,
    data.upiId,
    data.payeeName || null,
    data.merchantCategory || '0000',
    data.phone || null,
    data.apiKeyPublic,
    data.apiKeySecretHash,
  ).first();
  return result;
}

export async function updateMerchant(db, id, updates) {
  const sets = [];
  const values = [];

  if (updates.businessName !== undefined) { sets.push('business_name = ?'); values.push(updates.businessName); }
  if (updates.upiId !== undefined) { sets.push('upi_id = ?'); values.push(updates.upiId); }
  if (updates.payeeName !== undefined) { sets.push('payee_name = ?'); values.push(updates.payeeName); }
  if (updates.merchantCategory !== undefined) { sets.push('merchant_category = ?'); values.push(updates.merchantCategory); }
  if (updates.passwordHash !== undefined) { sets.push('password_hash = ?'); values.push(updates.passwordHash); }
  if (updates.apiKeyPublic !== undefined) { sets.push('api_key_public = ?'); values.push(updates.apiKeyPublic); }
  if (updates.apiKeySecretHash !== undefined) { sets.push('api_key_secret_hash = ?'); values.push(updates.apiKeySecretHash); }
  if (updates.rotationEnabled !== undefined) { sets.push('rotation_enabled = ?'); values.push(updates.rotationEnabled ? 1 : 0); }
  if (updates.rotationMode !== undefined) { sets.push('rotation_mode = ?'); values.push(updates.rotationMode); }
  if (updates.rotationUpiIds !== undefined) { sets.push('rotation_upi_ids = ?'); values.push(updates.rotationUpiIds); }
  if (updates.rotationIndex !== undefined) { sets.push('rotation_index = ?'); values.push(updates.rotationIndex); }

  sets.push("updated_at = datetime('now')");
  values.push(id);

  const sql = `UPDATE merchants SET ${sets.join(', ')} WHERE id = ? RETURNING *`;
  return db.prepare(sql).bind(...values).first();
}

export async function claimNextRotationIndex(db, id) {
  const row = await db.prepare(`
    UPDATE merchants
    SET rotation_index = rotation_index + 1, updated_at = datetime('now')
    WHERE id = ?
    RETURNING rotation_index
  `).bind(id).first();
  if (!row || typeof row.rotation_index !== 'number') return 0;
  return Math.max(0, row.rotation_index - 1);
}

export async function incrementMerchantTransactions(db, id) {
  await db.prepare(`
    UPDATE merchants SET total_transactions = total_transactions + 1, updated_at = datetime('now') WHERE id = ?
  `).bind(id).run();
}

export async function addMerchantCollected(db, id, amount) {
  await db.prepare(`
    UPDATE merchants SET total_collected = total_collected + ?, updated_at = datetime('now') WHERE id = ?
  `).bind(amount, id).run();
}

// ---------------------------------------------------------------------------
// Transactions
// ---------------------------------------------------------------------------

export async function findTransactionByIdempotencyKey(db, merchantId, idempotencyKey) {
  const result = await db
    .prepare('SELECT * FROM transactions WHERE merchant_id = ? AND idempotency_key = ? LIMIT 1')
    .bind(merchantId, idempotencyKey)
    .first();
  return result || null;
}

export async function createTransaction(db, data) {
  return db.prepare(`
    INSERT INTO transactions (
      transaction_id, merchant_id, amount, currency, order_id, description,
      customer_name, customer_email, upi_intent_url,
      qr_code_data_url, receiving_upi_id, status, transaction_hash, idempotency_key
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    RETURNING *
  `).bind(
    data.transactionId,
    data.merchantId,
    data.amount,
    data.currency || 'INR',
    data.orderId,
    data.description || null,
    data.customerName || null,
    data.customerEmail || null,
    data.upiIntentUrl,
    data.qrCodeDataUrl,
    data.receivingUpiId || null,
    data.status || 'PENDING',
    data.transactionHash,
    data.idempotencyKey || null,
  ).first();
}

export async function findTransactionByTxnId(db, transactionId) {
  const result = await db.prepare('SELECT * FROM transactions WHERE transaction_id = ?').bind(transactionId).first();
  return result || null;
}

export async function findTransactionByTxnIdAndMerchant(db, transactionId, merchantId) {
  const result = await db.prepare(
    'SELECT * FROM transactions WHERE transaction_id = ? AND merchant_id = ?'
  ).bind(transactionId, merchantId).first();
  return result || null;
}

export async function findPendingTransactionByUtr(db, merchantId, utrNumber) {
  const result = await db.prepare(
    "SELECT * FROM transactions WHERE merchant_id = ? AND status = 'PENDING' AND utr_number = ?"
  ).bind(merchantId, utrNumber).first();
  return result || null;
}

export async function updateTransaction(db, id, updates, requirePending = false) {
  const sets = [];
  const values = [];

  if (updates.status !== undefined) { sets.push('status = ?'); values.push(updates.status); }
  if (updates.confirmedAt !== undefined) { sets.push('confirmed_at = ?'); values.push(updates.confirmedAt); }
  if (updates.merchantNotes !== undefined) { sets.push('merchant_notes = ?'); values.push(updates.merchantNotes); }
  if (updates.utrNumber !== undefined) { sets.push('utr_number = ?'); values.push(updates.utrNumber); }
  if (updates.customerName !== undefined) { sets.push('customer_name = ?'); values.push(updates.customerName); }
  if (updates.customerEmail !== undefined) { sets.push('customer_email = ?'); values.push(updates.customerEmail); }

  sets.push("updated_at = datetime('now')");
  values.push(id);

  const guard = requirePending ? " AND status = 'PENDING'" : '';
  const sql = `UPDATE transactions SET ${sets.join(', ')} WHERE id = ?${guard} RETURNING *`;
  const result = await db.prepare(sql).bind(...values).first();
  return result || null;
}

export async function listTransactions(db, merchantId, { status, search, page = 1, limit = 50 }) {
  const whereClauses = ['merchant_id = ?'];
  const params = [merchantId];

  if (status) {
    whereClauses.push('status = ?');
    params.push(status);
  }

  if (search) {
    const searchPattern = `%${search}%`;
    whereClauses.push('(transaction_id LIKE ? OR customer_name LIKE ? OR customer_email LIKE ? OR order_id LIKE ? OR utr_number LIKE ? OR receiving_upi_id LIKE ?)');
    params.push(searchPattern, searchPattern, searchPattern, searchPattern, searchPattern, searchPattern);
  }

  const whereStr = whereClauses.join(' AND ');
  const countParams = [...params];
  const offset = (page - 1) * limit;
  const queryParams = [...params, limit, offset];

  const [transactions, countResult] = await Promise.all([
    db.prepare(`SELECT * FROM transactions WHERE ${whereStr} ORDER BY created_at DESC LIMIT ? OFFSET ?`)
      .bind(...queryParams).all(),
    db.prepare(`SELECT COUNT(*) as total FROM transactions WHERE ${whereStr}`)
      .bind(...countParams).first(),
  ]);

  return {
    transactions: transactions.results || [],
    total: countResult?.total || 0,
  };
}

export async function findTransactionByOrderId(db, orderId) {
  const result = await db.prepare(
    'SELECT status, created_at FROM transactions WHERE order_id = ? LIMIT 1'
  ).bind(orderId).first();
  return result || null;
}

// ---------------------------------------------------------------------------
// Merchant Stats queries (single-pass conditional aggregation for D1 efficiency)
// ---------------------------------------------------------------------------

export async function getMerchantStats(db, merchantId) {
  const now = new Date();
  const startOfToday = new Date(now);
  startOfToday.setUTCHours(0, 0, 0, 0);
  const todayStr = startOfToday.toISOString();

  const [summary, recentTxns] = await Promise.all([
    db.prepare(`
      SELECT
        COUNT(*) as total_transactions,
        COALESCE(SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END), 0) as pending_count,
        COALESCE(SUM(CASE WHEN status = 'CONFIRMED' THEN 1 ELSE 0 END), 0) as confirmed_count,
        COALESCE(SUM(CASE WHEN status = 'REJECTED' THEN 1 ELSE 0 END), 0) as rejected_count,
        COALESCE(SUM(CASE WHEN status = 'CONFIRMED' AND confirmed_at >= ? THEN 1 ELSE 0 END), 0) as confirmed_today,
        COALESCE(SUM(CASE WHEN status = 'CONFIRMED' THEN amount ELSE 0 END), 0) as total_collected
      FROM transactions
      WHERE merchant_id = ?
    `).bind(todayStr, merchantId).first(),
    db.prepare('SELECT * FROM transactions WHERE merchant_id = ? ORDER BY created_at DESC LIMIT 5')
      .bind(merchantId).all(),
  ]);

  return {
    pendingCount: summary?.pending_count || 0,
    confirmedCount: summary?.confirmed_count || 0,
    confirmedToday: summary?.confirmed_today || 0,
    rejectedCount: summary?.rejected_count || 0,
    totalCollected: summary?.total_collected || 0,
    totalTransactions: summary?.total_transactions || 0,
    recentTransactions: recentTxns?.results || [],
  };
}

export async function getUpiRotationStats(db, merchantId) {
  const result = await db.prepare(`
    SELECT
      receiving_upi_id,
      COUNT(*) as total_count,
      COALESCE(SUM(CASE WHEN status = 'CONFIRMED' THEN 1 ELSE 0 END), 0) as confirmed_count,
      COALESCE(SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END), 0) as pending_count,
      COALESCE(SUM(CASE WHEN status = 'REJECTED' THEN 1 ELSE 0 END), 0) as rejected_count,
      COALESCE(SUM(CASE WHEN status = 'CONFIRMED' THEN amount ELSE 0 END), 0) as confirmed_amount
    FROM transactions
    WHERE merchant_id = ? AND receiving_upi_id IS NOT NULL AND receiving_upi_id != ''
    GROUP BY receiving_upi_id
    ORDER BY total_count DESC
  `).bind(merchantId).all();

  return (result?.results || []).map((row) => ({
    upiId: row.receiving_upi_id,
    totalCount: Number(row.total_count) || 0,
    confirmedCount: Number(row.confirmed_count) || 0,
    pendingCount: Number(row.pending_count) || 0,
    rejectedCount: Number(row.rejected_count) || 0,
    confirmedAmount: Number(row.confirmed_amount) || 0,
  }));
}

export async function getSystemGrowthStats(db) {
  const startOfToday = new Date();
  startOfToday.setUTCHours(0, 0, 0, 0);
  const todayStr = startOfToday.toISOString();

  const [
    merchantSummary,
    txnSummary,
    dailyGrowth,
    topMerchants,
    recentTransactions,
  ] = await Promise.all([
    db.prepare(`
      SELECT
        COUNT(*) as total_merchants,
        COALESCE(SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END), 0) as today_merchants
      FROM merchants
    `).bind(todayStr).first(),
    db.prepare(`
      SELECT
        COUNT(*) as total_transactions,
        COALESCE(SUM(amount), 0) as total_amount,
        COALESCE(SUM(CASE WHEN status = 'CONFIRMED' THEN amount ELSE 0 END), 0) as confirmed_amount,
        COALESCE(SUM(CASE WHEN status = 'PENDING' THEN 1 ELSE 0 END), 0) as pending_count,
        COALESCE(SUM(CASE WHEN status = 'CONFIRMED' THEN 1 ELSE 0 END), 0) as confirmed_count,
        COALESCE(SUM(CASE WHEN status = 'REJECTED' THEN 1 ELSE 0 END), 0) as rejected_count,
        COALESCE(SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END), 0) as today_transactions,
        COALESCE(SUM(CASE WHEN created_at >= ? THEN amount ELSE 0 END), 0) as today_amount
      FROM transactions
    `).bind(todayStr, todayStr).first(),
    db.prepare(`
      SELECT
        date(created_at) as date,
        COUNT(*) as transaction_count,
        COALESCE(SUM(amount), 0) as total_amount,
        COALESCE(SUM(CASE WHEN status = 'CONFIRMED' THEN amount ELSE 0 END), 0) as confirmed_amount
      FROM transactions
      WHERE created_at >= datetime('now', '-13 days')
      GROUP BY date(created_at)
      ORDER BY date(created_at)
    `).all(),
    db.prepare(`
      SELECT
        m.id,
        m.business_name,
        m.email,
        COUNT(t.id) as transaction_count,
        COALESCE(SUM(t.amount), 0) as total_amount,
        COALESCE(SUM(CASE WHEN t.status = 'CONFIRMED' THEN t.amount ELSE 0 END), 0) as confirmed_amount
      FROM merchants m
      LEFT JOIN transactions t ON t.merchant_id = m.id
      GROUP BY m.id
      ORDER BY total_amount DESC, transaction_count DESC
      LIMIT 5
    `).all(),
    db.prepare(`
      SELECT
        t.*,
        m.business_name as merchant_business_name,
        m.email as merchant_email
      FROM transactions t
      LEFT JOIN merchants m ON m.id = t.merchant_id
      ORDER BY t.created_at DESC
      LIMIT 8
    `).all(),
  ]);

  const totalTransactions = txnSummary?.total_transactions || 0;
  const totalAmount = txnSummary?.total_amount || 0;
  const confirmedTransactions = txnSummary?.confirmed_count || 0;

  return {
    totalMerchants: merchantSummary?.total_merchants || 0,
    totalTransactions,
    totalAmount,
    confirmedAmount: txnSummary?.confirmed_amount || 0,
    pendingTransactions: txnSummary?.pending_count || 0,
    confirmedTransactions,
    rejectedTransactions: txnSummary?.rejected_count || 0,
    todayTransactions: txnSummary?.today_transactions || 0,
    todayAmount: txnSummary?.today_amount || 0,
    todayMerchants: merchantSummary?.today_merchants || 0,
    averageTransactionAmount: totalTransactions > 0 ? Math.round(totalAmount / totalTransactions) : 0,
    successRate: totalTransactions > 0 ? Math.round((confirmedTransactions / totalTransactions) * 1000) / 10 : 0,
    dailyGrowth: (dailyGrowth?.results || []).map((day) => ({
      date: day.date,
      transactionCount: day.transaction_count || 0,
      totalAmount: day.total_amount || 0,
      confirmedAmount: day.confirmed_amount || 0,
    })),
    topMerchants: (topMerchants?.results || []).map((merchant) => ({
      id: String(merchant.id),
      businessName: merchant.business_name,
      email: merchant.email,
      transactionCount: merchant.transaction_count || 0,
      totalAmount: merchant.total_amount || 0,
      confirmedAmount: merchant.confirmed_amount || 0,
    })),
    recentTransactions: (recentTransactions?.results || []).map((transaction) => ({
      id: String(transaction.id),
      transactionId: transaction.transaction_id,
      merchantId: String(transaction.merchant_id),
      merchantName: transaction.merchant_business_name || 'Merchant',
      merchantEmail: transaction.merchant_email || null,
      orderId: transaction.order_id,
      amount: Number(transaction.amount),
      status: transaction.status,
      customerName: transaction.customer_name || null,
      customerEmail: transaction.customer_email || null,
      createdAt: transaction.created_at,
    })),
  };
}
