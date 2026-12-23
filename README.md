# Free Pi — UPI Payment Collection & Merchant Operations

<div align="center">

![Free Pi Banner](https://img.shields.io/badge/FREE%20PI-UPI%20Payment%20Operations-09090b?style=for-the-badge&logo=upi)

**Developer-First UPI Payment Requests, Hosted Checkout & Merchant Verification Workflow**

[![Platform](https://img.shields.io/badge/Platform-Cloudflare%20Workers%20%2B%20Static%20Assets-f38020?style=flat-square&logo=cloudflare)](https://developers.cloudflare.com/workers/static-assets/)
[![Frontend](https://img.shields.io/badge/Frontend-React%20%2B%20TypeScript-3178c6?style=flat-square&logo=react)](https://react.dev/)
[![Build](https://img.shields.io/badge/Build-Vite-646cff?style=flat-square&logo=vite)](https://vite.dev/)
[![Database](https://img.shields.io/badge/Database-Cloudflare%20D1-faad3f?style=flat-square&logo=cloudflare)](https://developers.cloudflare.com/d1/)
[![License](https://img.shields.io/badge/License-Proprietary%20%2F%20All%20Rights%20Reserved-crimson?style=flat-square)](#-license--intellectual-property)

[Overview](#-overview) • [Architecture](#-system-architecture) • [Quick Start](#-quick-start) • [Features](#-key-capabilities) • [API Surface](#-api-surface) • [Security](#-security--operational-boundaries) • [Deployment](CLOUDFLARE_DEPLOY.md) • [License](#-license--intellectual-property)

</div>

---

## 📌 Overview

**Free Pi** is a developer-oriented UPI payment-request and merchant operations platform. It combines a merchant dashboard, a live **API Playground**, a hosted customer payment page, and a JSON API so applications can create payment requests without implementing the entire customer-facing workflow themselves.

Free Pi generates UPI intent instructions and QR-code URLs, captures customer details and customer-submitted UTR references, and gives merchants a place to review, confirm, or reject requests. The dashboard also provides transaction search, status filtering, analytics, profile management, and API credential controls.

The application deploys as a **single unified Cloudflare Worker with Static Assets**, serving the React/Vite frontend directly from Cloudflare's edge CDN and running `/api/*` routes in the same Worker backed by **Cloudflare D1**.

> **Important payment boundary:** Free Pi is a payment-request and tracking tool, not a bank or payment processor. The current workflow does not independently verify bank settlement or query a UPI provider. A customer-submitted UTR is not proof that funds have reached the merchant. Merchants must independently verify the transfer before fulfilling an order.

---

## 🏛️ System Architecture

Free Pi uses a unified Cloudflare Worker deployment (`wrangler.toml` at the project root) with code neatly organized into `frontend/` and `worker/`.

```text
                    ┌──────────────────────────────────────────┐
                    │       Cloudflare Edge (Single Origin)    │
                    │                                          │
                    │  /* (pages & assets)                     │
                    │   └──► Static Assets (frontend/dist)     │
                    │         React + TypeScript + Vite SPA    │
                    │                                          │
                    │  /api/* (run_worker_first)               │
                    │   └──► Cloudflare Worker (worker/src/)   │
                    │         Rate Limit · Auth · Cache · API  │
                    └────────────────────┬─────────────────────┘
                                         │
                        ┌────────────────┴────────────────┐
                        ▼                                 ▼
              ┌──────────────────┐              ┌──────────────────┐
              │  Cloudflare D1   │              │  Optional KV /   │
              │  SQLite Schema   │              │  Rate Limiter    │
              └──────────────────┘              └──────────────────┘

        Hosted customer payment page (/pay/:transactionId)
                     │
                     ├── UPI intent URL ──► Customer's UPI application
                     │
                     └── QR-code URL ─────► External QR rendering service
```

### 1. Unified Edge Frontend & API
- **Static Assets (`frontend/dist`)** are served directly from Cloudflare's CDN with SPA routing (`not_found_handling = "single-page-application"`). Page loads and static files do not invoke the Worker.
- **API routes (`/api/*`)** run inside the same Worker on the **same origin**, eliminating cross-origin CORS complexity and removing the need for a separate `VITE_API_URL` configuration.

### 2. Local Development Runtime (`server.js`)
For local preview and development, `server.js` runs an Express server on port `3000` that mounts Vite dev middleware alongside the exact same `worker/src/index.js` handler backed by Node.js 22's built-in in-memory `node:sqlite` wrapped in a D1-compatible adapter (with idempotent startup column checks). Data resets on restart locally; Cloudflare D1 persists data in production.

### 3. Modular Worker Layer (`worker/src/`)
Dedicated modules keep the backend clean and easy to extend:
- `routes/` — `auth.js`, `payments.js`, `merchant.js`, `public.js`, `statusChecker.js`
- `middleware/auth.js` — JWT verification and cached O(1) API-key lookup
- `lib/auth.js` — Web Crypto JWT, PBKDF2-SHA256 passwords, SHA-256 API keys, constant-time comparisons
- `lib/cache.js` — Bounded in-memory L1 cache with optional Cloudflare KV (`env.CACHE`) support
- `lib/rateLimit.js` — Tiered per-route rate limiter with optional native `RATE_LIMITER` binding
- `lib/validate.js` — Shared input validation helpers
- `lib/db.js` — Parameterized D1 SQL queries and single-pass aggregations

### 4. Persistence Layer
Cloudflare D1 stores merchant profiles and payment transactions with composite indexes tuned for concurrent traffic, unique API-key lookup, UTR matching, and idempotent payment creation.

---

## 🚀 Quick Start

### Prerequisites
- Node.js 22+
- npm
- A Cloudflare account (for deployment with `wrangler`)

### Run Locally
```bash
npm install
npm run dev
```
The app and API both run at `http://localhost:3000`.

*(Optional)* To test with Wrangler's local Workers + D1 runtime:
```bash
cp .dev.vars.example .dev.vars   # fill in local secret values
npm run cf:dev
```

### Build & Lint
```bash
npm run build   # builds frontend/dist
npm run lint    # syntax-checks server.js and all worker/src modules
```

### Fresh Cloudflare Deployment
See [CLOUDFLARE_DEPLOY.md](CLOUDFLARE_DEPLOY.md) for the complete guide. In short:
```bash
npx wrangler d1 create upi-payments
# Paste database_id into root wrangler.toml
npm run db:init
npm run db:verify

npx wrangler secret put JWT_SECRET
npx wrangler secret put TRANSACTION_SECRET
npx wrangler secret put ADMIN_GROWTH_USERNAME
npx wrangler secret put ADMIN_GROWTH_PASSWORD

npm run cf:deploy
```

### Upgrading an Existing D1 Database (Dynamic UPI Rotation)
If your remote `upi-payments` D1 database already existed before Dynamic UPI Rotation was added, run these statements once (`CREATE TABLE IF NOT EXISTS` in `npm run db:init` will not alter existing tables):
```bash
npx wrangler d1 execute upi-payments --remote --command="ALTER TABLE merchants ADD COLUMN rotation_enabled INTEGER NOT NULL DEFAULT 0; ALTER TABLE merchants ADD COLUMN rotation_mode TEXT NOT NULL DEFAULT 'RANDOM'; ALTER TABLE merchants ADD COLUMN rotation_upi_ids TEXT NOT NULL DEFAULT '[]'; ALTER TABLE merchants ADD COLUMN rotation_index INTEGER NOT NULL DEFAULT 0; ALTER TABLE transactions ADD COLUMN receiving_upi_id TEXT; CREATE INDEX IF NOT EXISTS idx_transactions_merchant_receiving_upi ON transactions(merchant_id, receiving_upi_id);"
```
*(Fresh D1 databases initialized via `npm run db:init` already include these columns and index.)*

---

## 🔐 Security & Authentication Architecture

Free Pi implements practical authentication, validation, and operational safeguards. These controls should not be interpreted as a completed independent security audit or a guarantee of production readiness.

- **JWT sessions:** HMAC-SHA-256 signed JWTs with a seven-day expiry.
- **Password hashing:** Salted PBKDF2-SHA256 (100,000 iterations) verified with constant-time comparison.
- **API credentials:** Cryptographically generated `pk_live_` public and `sk_live_` secret keys. Secret keys are stored as indexed SHA-256 digests (`sha256:<hex>`) for fast O(1) authentication (safe for 256-bit random keys) and compared in constant time.
- **Credential rotation:** Regenerating API keys immediately invalidates the previous secret key in both D1 and the edge cache.
- **No hardcoded secrets:** `JWT_SECRET`, `TRANSACTION_SECRET`, `ADMIN_GROWTH_USERNAME`, and `ADMIN_GROWTH_PASSWORD` are read exclusively from server environment variables/secrets; protected endpoints fail closed (`500`/`503`) if unconfigured.
- **Atomic state transitions:** Confirm, reject, customer detail, and UTR updates enforce `WHERE status = 'PENDING'` atomically to prevent double-counted revenue or late overwrites under concurrent traffic.
- **Idempotency:** Optional `Idempotency-Key` header on `POST /api/payments` prevents duplicate payment creation on network retries.
- **Parameterized SQL:** All D1 queries use bound parameters.
- **Input validation:** Centralized validators in `worker/src/lib/validate.js` enforce strict formats, integer paise bounds, and bounded pagination (`limit` capped at `500`).
- **Transport, CORS & tracing headers:** Non-local HTTP requests redirect to HTTPS, CORS allows same-origin requests plus any comma-separated allowlist in `FRONTEND_URL` (with `Vary: Origin`), API responses set `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, HSTS, and `X-Request-Id`.

### Authentication Model

| Operation | Authentication |
|---|---|
| Merchant registration and login | Public endpoint |
| Current merchant profile | JWT |
| Dashboard payment listing and details | JWT |
| Confirm or reject a payment | JWT |
| Merchant statistics and profile updates | JWT |
| Dynamic UPI rotation settings and usage stats | JWT |
| API credential regeneration | JWT |
| System growth analytics (`/Admingrowth`) | HTTP Basic Auth (env secrets required) |
| Create a payment request | JWT or `X-API-Key` |
| Hosted payment page data | Public transaction endpoint |
| Customer details and UTR submission | Public transaction endpoint |
| Order-status lookup | Public endpoint |
| Health & DB readiness check | Public endpoint |

---

## 🔁 Payment Request & Verification Workflow

```text
  [ Merchant Dashboard / API Playground / Integrating Server ]
                              │
                              ▼
                  [ Create Payment Request ]
                    (optional Idempotency-Key)
                              │
                              ▼
             [ Transaction + UPI Intent + QR URL ]
                              │
                              ▼
               [ Hosted Customer Payment Page ]
                     (/pay/:transactionId)
                              │
                ┌─────────────┴─────────────┐
                ▼                           ▼
       [ Customer Details ]        [ UPI App / QR Payment ]
                                            │
                                            ▼
                                  [ Customer Submits UTR ]
                                            │
                                            ▼
                              [ Merchant Reviews Records ]
                                            │
                                  ┌─────────┴─────────┐
                                  ▼                   ▼
                             [ CONFIRMED ]        [ REJECTED ]
```

1. **Request creation:** The merchant creates a payment request from the dashboard, the live **API Playground**, or through the API.
2. **Payment instructions:** Free Pi returns a transaction ID, same-origin hosted payment URL, UPI intent URL, and QR-code URL.
3. **Customer interaction:** The customer opens `/pay/:transactionId`, enters their details, and pays through their UPI app.
4. **UTR submission:** The customer submits the UTR reference associated with the attempted transfer.
5. **Merchant review:** The merchant verifies the credit in their own bank or UPI app.
6. **Status update:** The merchant confirms or rejects the pending transaction atomically in Free Pi (or confirms by matching UTR).
7. **Status lookup:** Integrating applications query `POST /api/check-status` with the `order_id`.

**Verification limitation:** UTR matching is a workflow convenience, not bank verification. The application does not currently confirm transactions through a bank API, UPI provider webhook, or settlement reconciliation service.

---

## ✨ Key Capabilities

### 1. Merchant Operations Dashboard (`/dashboard`)
- Real-time merchant KPIs and recent transaction activity (pauses polling in background tabs).
- Transaction detail modal, payment request creation, and UPI ID quick copy.
- Single-pass SQL aggregations with accurate `successRate` (confirmed ÷ total).

### 2. Live API Playground (`/playground`)
- Interactive tester where users enter their `sk_live_` secret key, amount in rupees (auto-converted to paise), order ID, optional description, and optional `Idempotency-Key`.
- Clicking **Pay Now** calls the real `POST /api/payments` endpoint and redirects straight to `/pay/:transactionId`.
- Optional toggle to stay on the page and inspect the live masked `cURL` snippet, HTTP status, response latency (`ms`), `X-Request-Id`, and formatted JSON response.
- Entered secret keys stay strictly in React component memory and are never written to browser storage.

### 3. Dynamic UPI Rotation (`/upi-rotation`) *(Optional)*
- Disabled by default so single-VPA merchants stay unchanged; opt in anytime from the sidebar.
- Rotate payment intent URLs and QR codes across your primary UPI ID plus up to **2 backup UPI IDs** (**3 total**, with optional labels).
- Choose between **Random** (`crypto.getRandomValues`) and **Round-robin** (atomic persistent database cursor across Worker isolates).
- Tracks per-UPI payment counts, confirmed/pending counts, traffic share percentage, and confirmed rupee totals.
- Validation prevents duplicate handles (case-insensitive against primary and sibling slots) and invalid UPI formats; updating rotation immediately clears the cached API-key merchant entry.

### 4. Transaction Management (`/transactions`)
- Bounded paginated listings (`limit` up to `500`).
- **Receiving UPI** column displays the exact UPI ID used for each transaction (with a copy button in the transaction detail dialog and automatic `pa=` extraction fallback from `upi_intent_url` for legacy rows).
- Search across transaction ID, order ID, customer name, email, receiving UPI ID, and UTR fields.
- Status filtering (`PENDING`, `CONFIRMED`, `REJECTED`) with atomic confirm/reject actions.

### 5. Interactive API Documentation (`/#api`, `/api-keys`)
- Step-by-step integration guide embedded on both the **Landing page** and **API Keys** page covering `pk_live_` vs. `sk_live_` keys, copyable cURL/Node.js/Python/PHP snippets, rupees-to-paise conversions, full endpoint reference, error codes, rate limits, and security practices.

### 6. Hosted UPI Payment Experience (`/pay/:transactionId`)
- Hosted checkout page per transaction with UPI intent links and QR-code rendering.
- Customer detail collection and UTR reference submission (guarded against late updates on finalized transactions).
- Adaptive polling (`6s` while pending, paused when tab is hidden, stops once confirmed or rejected).

### 7. Analytics & Admin Views (`/analytics`, `/Admingrowth`)
- Merchant analytics with 7/15/30-day charts and status breakdown.
- Protected system-wide growth view requiring `ADMIN_GROWTH_USERNAME` and `ADMIN_GROWTH_PASSWORD` environment secrets.

### 8. Built for ~1,500+ Active Traffic
- Indexed O(1) SHA-256 API-key authentication (no full-table scan or PBKDF2 loop per API call).
- Short-TTL L1 in-memory cache (plus optional Cloudflare KV) for checkout reads (`3s`), order status (`3s`), merchant stats (`5s`), and API-key lookups (`30s`) with instant write invalidation.
- Tiered rate limiting (`25/min` auth, `30/min` public writes, `120/min` API writes, `180/min` general) with `Retry-After` headers and optional native Cloudflare `RATE_LIMITER` binding.
- Reduced React Query bursts (`staleTime`, `refetchOnWindowFocus: false`, background polling paused).

---

## ⚙️ Transaction Rules & Business Logic

| Area | Current Application Behavior |
|---|---|
| Transaction identity | Each transaction receives a generated `TXN_YYYYMMDD_XXXXXXXX` ID tied to a merchant. |
| Amount representation | API amounts are integer paise (`100` to `10,000,000`, i.e., ₹1.00 to ₹1,00,000.00). |
| Idempotency | Optional `Idempotency-Key` header returns the existing transaction (`200`) on retries. |
| Initial state | New payment requests start in `PENDING`. |
| Confirmation / rejection | Atomic `PENDING`-only updates prevent duplicate revenue increments or race overwrites. |
| UTR matching | Locates a pending transaction for a merchant using a submitted UTR (`confirm-by-utr`). |
| Merchant isolation | Merchant-scoped queries protect all transaction listing and mutation endpoints. |
| Integrity metadata | Stores an HMAC-SHA256 transaction hash derived from transaction fields and server secret. |
| QR generation | QR images are delivered through an external QR-code service. |

---

## 🗄️ Database Schema & Data Model

Free Pi uses Cloudflare D1 (SQLite-compatible). Schema lives in `worker/schema.sql`.

### Core Tables

#### `merchants`
| Field | Purpose |
|---|---|
| `id` | Primary key |
| `email` | Unique merchant login identifier |
| `password_hash` | Salted PBKDF2-SHA256 password hash |
| `business_name` | Merchant or business display name |
| `upi_id` | Merchant UPI ID / VPA |
| `phone` | Optional contact number |
| `api_key_public` | Unique public API key (`pk_live_...`) |
| `api_key_secret_hash` | Unique indexed SHA-256 digest of the secret API key |
| `rotation_enabled` | Optional Dynamic UPI Rotation toggle (`0` off by default, `1` active) |
| `rotation_mode` | Rotation strategy: `RANDOM` (default) or `ROUND_ROBIN` |
| `rotation_upi_ids` | JSON array of up to 2 backup `{ upiId, label }` entries (default `'[]'`) |
| `rotation_index` | Atomic integer cursor used by `ROUND_ROBIN` selection |
| `total_transactions` | Stored transaction counter |
| `total_collected` | Stored confirmed collection counter (paise) |
| `created_at`, `updated_at` | Record timestamps |

#### `transactions`
| Field | Purpose |
|---|---|
| `id` | Primary key |
| `transaction_id` | Unique application transaction identifier |
| `merchant_id` | Foreign key to `merchants(id)` |
| `amount`, `currency` | Integer amount in paise and currency (`INR`) |
| `order_id` | Merchant's order reference |
| `description` | Optional payment description |
| `customer_name`, `customer_email`, `customer_phone` | Customer details where supplied |
| `upi_intent_url` | Generated UPI payment instruction |
| `qr_code_data_url` | QR-code URL used by the checkout page |
| `receiving_upi_id` | Snapshot of the UPI ID selected for this payment (falls back to `pa=` in `upi_intent_url` for legacy rows) |
| `status` | `PENDING`, `CONFIRMED`, or `REJECTED` |
| `transaction_hash` | HMAC-SHA256 integrity hash |
| `merchant_notes` | Optional merchant review notes |
| `utr_number` | Submitted UTR reference |
| `idempotency_key` | Optional per-merchant idempotency key |
| `created_at`, `confirmed_at`, `updated_at` | Lifecycle timestamps |

### Indexes
- `idx_merchants_api_key_secret_hash` (unique — O(1) API-key lookup)
- `idx_transactions_merchant_status_created`
- `idx_transactions_merchant_confirmed_at`
- `idx_transactions_merchant_utr_status`
- `idx_transactions_status_created`
- `idx_transactions_transaction_id`
- `idx_transactions_order_id`
- `idx_transactions_utr_number`
- `idx_transactions_merchant_idempotency` (unique partial index where `idempotency_key IS NOT NULL`)
- `idx_transactions_merchant_receiving_upi` (per-UPI usage aggregation and search)

---

## 🧰 Technology Stack Matrix

| Layer | Technology | Purpose |
|---|---|---|
| Frontend framework | React, TypeScript | Merchant dashboard, API Playground & checkout UI |
| Build tooling | Vite | Development server and production build (`frontend/dist`) |
| Client routing | Wouter | Single-page application routes |
| Server state | TanStack Query | API fetching, polling, and client caching |
| UI system | Tailwind CSS, Radix UI primitives | Layout and accessible UI components |
| Charts | Recharts | Dashboard and analytics visualizations |
| Icons | Lucide React, React Icons | Interface iconography |
| Edge runtime | Cloudflare Workers + Static Assets | Single-origin CDN assets and HTTP API |
| Database | Cloudflare D1 (local dev: `node:sqlite`) | Merchant and transaction persistence |
| Optional cache | Cloudflare KV (`env.CACHE`) | Cross-isolate hot-read caching (`>=60s` TTL) |
| Authentication | HMAC-SHA-256 JWT & SHA-256 API keys | Merchant sessions and O(1) server-to-server auth |
| Password hashing | Web Crypto PBKDF2-SHA256 | Salted password hashing |
| QR rendering | External QR Server API | QR-code image generation |

---

## 📡 API Surface

All API endpoints use JSON request and response bodies. Protected routes require a bearer JWT; payment creation accepts either a JWT or an `X-API-Key` header (and supports an optional `Idempotency-Key` header).

| Method | Endpoint | Access | Purpose |
|---|---|---|---|
| GET | `/api/healthz` | Public | Health and D1 database readiness check (`200` / `503`) |
| POST | `/api/auth/register` | Public | Register a merchant |
| POST | `/api/auth/login` | Public | Authenticate a merchant |
| GET | `/api/auth/me` | JWT | Get current merchant profile |
| POST | `/api/payments` | JWT / API key | Create a payment request (supports `Idempotency-Key`; returns selected `receivingUpiId`) |
| GET | `/api/payments` | JWT | List transactions (bounded pagination, `limit` max `500`, searchable by `receivingUpiId`) |
| GET | `/api/payments/:transactionId` | JWT | Get transaction details |
| POST | `/api/payments/:transactionId/confirm` | JWT | Atomically confirm a pending transaction |
| POST | `/api/payments/:transactionId/reject` | JWT | Atomically reject a pending transaction |
| POST | `/api/payments/confirm-by-utr` | JWT | Atomically confirm a pending transaction by UTR |
| GET | `/api/merchant/stats` | JWT | Get merchant dashboard statistics (cached `5s`) |
| GET | `/api/merchant/admin-growth` | Basic Auth | System-wide growth analytics (env secrets required) |
| PUT | `/api/merchant/profile` | JWT | Update merchant profile / password |
| GET | `/api/merchant/rotation` | JWT | Read Dynamic UPI Rotation settings, active pool, and per-UPI usage stats |
| PUT | `/api/merchant/rotation` | JWT | Update rotation toggle, mode (`RANDOM` \| `ROUND_ROBIN`), and up to 2 backup UPI IDs |
| POST | `/api/merchant/api-keys/regenerate` | JWT | Rotate API credentials and revoke cached key |
| GET | `/api/public/payment/:transactionId` | Public | Get hosted payment page data (cached `3s`) |
| POST | `/api/public/payment/:transactionId/customer` | Public | Save customer details (pending only) |
| POST | `/api/public/payment/:transactionId/utr` | Public | Submit UTR reference (pending only) |
| POST | `/api/check-status` | Public | Look up order status by `order_id` (cached `3s`) |

### Transaction Statuses

- `PENDING` — payment request is awaiting merchant review.
- `CONFIRMED` — transaction has been marked confirmed by the merchant workflow.
- `REJECTED` — transaction has been rejected by the merchant workflow.

### Example: Create a Payment Request

```bash
curl -X POST "https://your-domain.com/api/payments" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: YOUR_SECRET_API_KEY" \
  -H "Idempotency-Key: order-1001-attempt-1" \
  -d '{
    "amount": 5000,
    "orderId": "ORDER-1001",
    "description": "Example order"
  }'
```

The amount is expressed in integer paise (`5000` = ₹50.00).

**Never embed a secret API key in production browser code.** Call this endpoint from a trusted server and keep keys in environment variables or a secret manager.

---

## 🔒 Security & Operational Boundaries

- **Rate limiting:** Built-in tiered limiter runs in memory per isolate (with optional native `RATE_LIMITER` binding). Pair with Cloudflare WAF Rate Limiting rules for global protection across edge PoPs.
- **CORS configuration:** Same-origin requests work automatically. Configure comma-separated origins in `FRONTEND_URL` only if external web origins need API access.
- **Secrets management:** Never commit `.env` or `.dev.vars` files. Set production secrets with `npx wrangler secret put`.
- **Payment verification:** Relies on merchant review and UTR matching; does not independently verify bank settlement.
- **External QR service:** QR-code rendering relies on a third-party service (`api.qrserver.com`). Evaluate availability and privacy requirements before relying on it for sensitive traffic.
- **Observability:** Workers Observability is enabled in `wrangler.toml`, and every API response includes an `X-Request-Id` header matching structured server error logs.

---

## 📁 Repository Structure

```text
Free-pi/
├── frontend/
│   ├── public/
│   │   ├── favicon.svg
│   │   └── opengraph.png
│   ├── src/
│   │   ├── api-client-react/
│   │   │   ├── generated/          # Typed API schemas and React Query hooks
│   │   │   ├── custom-fetch.ts     # Shared fetch wrapper
│   │   │   └── rotation.ts         # UPI Rotation React Query hooks
│   │   ├── components/
│   │   │   ├── layout/             # AppLayout & sidebar navigation
│   │   │   ├── modals/             # Payment creation & transaction detail modals
│   │   │   ├── ui/                 # Active Radix/Tailwind UI primitives
│   │   │   └── ApiDocsSection.tsx  # Interactive API documentation component
│   │   ├── hooks/                  # Shared React hooks
│   │   ├── lib/
│   │   │   ├── auth.tsx            # Merchant authentication context
│   │   │   └── utils.ts            # Classname & currency helpers
│   │   ├── pages/                  # Landing, dashboard, transactions, analytics,
│   │   │                           # upi-rotation, api-keys, playground, settings,
│   │   │                           # login, register, pay, donate, Admingrowth
│   │   ├── App.tsx                 # Routes and providers
│   │   ├── index.css               # Theme tokens & Tailwind styles
│   │   └── main.tsx                # Frontend entry point
│   ├── components.json
│   ├── index.html
│   ├── package.json
│   └── vite.config.ts
├── worker/
│   ├── src/
│   │   ├── lib/
│   │   │   ├── auth.js             # JWT, PBKDF2, SHA-256 API keys, HMAC hash
│   │   │   ├── cache.js            # Bounded L1 cache + optional KV layer
│   │   │   ├── db.js               # Parameterized D1 SQL queries
│   │   │   ├── rateLimit.js        # Tiered limiter + optional CF binding
│   │   │   ├── utils.js            # Response helpers & formatters
│   │   │   └── validate.js         # Shared input validators
│   │   ├── middleware/
│   │   │   └── auth.js             # JWT and cached O(1) API-key auth
│   │   ├── routes/
│   │   │   ├── auth.js             # Registration, login, current merchant
│   │   │   ├── payments.js         # Payment lifecycle & idempotency
│   │   │   ├── merchant.js         # Profile, stats, UPI rotation, key rotation, admin growth
│   │   │   ├── public.js           # Hosted payment page & customer/UTR routes
│   │   │   └── statusChecker.js    # Public order-status lookup
│   │   └── index.js                # Unified Worker entry point (API + Assets)
│   └── schema.sql                  # D1 tables, constraints & composite indexes
├── server.js                       # Local Express + Vite + node:sqlite runtime
├── wrangler.toml                   # Unified Cloudflare Worker + Static Assets config
├── package.json                    # Root workspace & deploy/db scripts
├── .env.example                    # Local Node environment variable template
├── .dev.vars.example               # Local Wrangler secret variable template
├── CLOUDFLARE_DEPLOY.md            # Fresh Cloudflare deployment & scaling guide
└── README.md
```

---

## 🔒 License & Intellectual Property

**Copyright © 2026 Mushke Rohith Reddy. All Rights Reserved.**

### PROPRIETARY AND CONFIDENTIAL

Free Pi, including its source code, documentation, architecture, interface designs, database schema, business logic, and associated intellectual property, is proprietary to **Mushke Rohith Reddy**, except for third-party components governed by their respective licenses.

#### Terms & Usage Restrictions

1. **No Unauthorized Use:** You may not copy, modify, distribute, reproduce, sublicense, publish, sell, host, mirror, or commercially exploit this software or any portion of it without explicit prior written permission from the copyright holder.
2. **No Public Redistribution:** This project is not offered under the MIT, Apache, GPL, or another open-source license. Public repository visibility does not grant permission to reuse, deploy, fork, or redistribute the proprietary application.
3. **No Unauthorized Deployment:** Operating a production or commercial instance requires explicit written authorization from the copyright holder.
4. **No Repurposing of Proprietary Logic:** You may not extract or repurpose the project's proprietary application logic, workflows, or designs without authorization.
5. **Third-Party Components:** Dependencies and third-party services remain subject to their own licenses and terms. This notice does not override those separate rights.

For licensing inquiries, authorized deployments, institutional use, or commercial partnerships, contact:

**Email:** rohith2005hyd@gmail.com

---

<div align="center">

<sub>Designed & Architected by <b>Mushke Rohith Reddy</b></sub>

<sub>Free Pi — UPI Payment Request & Merchant Operations Platform</sub>

</div>
