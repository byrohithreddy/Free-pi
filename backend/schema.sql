-- ============================================================
-- UPI Orchestrator — Cloudflare D1 (SQLite) Schema
-- ============================================================

-- Merchants table
CREATE TABLE IF NOT EXISTS merchants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  business_name TEXT NOT NULL,
  upi_id TEXT NOT NULL,
  payee_name TEXT,
  merchant_category TEXT NOT NULL DEFAULT '0000',
  phone TEXT,
  api_key_public TEXT NOT NULL UNIQUE,
  api_key_secret_hash TEXT NOT NULL UNIQUE,
  rotation_enabled INTEGER NOT NULL DEFAULT 0,
  rotation_mode TEXT NOT NULL DEFAULT 'RANDOM',
  rotation_upi_ids TEXT NOT NULL DEFAULT '[]',
  rotation_index INTEGER NOT NULL DEFAULT 0,
  total_transactions INTEGER NOT NULL DEFAULT 0,
  total_collected INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Transactions table
CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  transaction_id TEXT NOT NULL UNIQUE,
  merchant_id INTEGER NOT NULL REFERENCES merchants(id),
  amount INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'INR',
  order_id TEXT NOT NULL,
  description TEXT,
  customer_name TEXT,
  customer_email TEXT,
  customer_phone TEXT,
  upi_intent_url TEXT NOT NULL,
  qr_code_data_url TEXT NOT NULL,
  receiving_upi_id TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING',
  transaction_hash TEXT NOT NULL,
  merchant_notes TEXT,
  utr_number TEXT,
  idempotency_key TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  confirmed_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Indexes for fast O(1)/O(log N) lookups under high traffic
CREATE UNIQUE INDEX IF NOT EXISTS idx_merchants_api_key_secret_hash
  ON merchants(api_key_secret_hash);

CREATE INDEX IF NOT EXISTS idx_transactions_merchant_status_created
  ON transactions(merchant_id, status, created_at);

CREATE INDEX IF NOT EXISTS idx_transactions_merchant_confirmed_at
  ON transactions(merchant_id, status, confirmed_at);

CREATE INDEX IF NOT EXISTS idx_transactions_merchant_utr_status
  ON transactions(merchant_id, status, utr_number);

CREATE INDEX IF NOT EXISTS idx_transactions_status_created
  ON transactions(status, created_at);

CREATE INDEX IF NOT EXISTS idx_transactions_transaction_id
  ON transactions(transaction_id);

CREATE INDEX IF NOT EXISTS idx_transactions_order_id
  ON transactions(order_id);

CREATE INDEX IF NOT EXISTS idx_transactions_utr_number
  ON transactions(utr_number);

CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_merchant_idempotency
  ON transactions(merchant_id, idempotency_key)
  WHERE idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_transactions_merchant_receiving_upi
  ON transactions(merchant_id, receiving_upi_id);
