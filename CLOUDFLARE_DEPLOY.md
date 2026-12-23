# Fresh Cloudflare Deployment Guide — Separate Pages & Workers

Free Pi is split into two independent Cloudflare deployments:
- **Backend (`backend/`)** → **Cloudflare Workers** + **Cloudflare D1** (`backend/wrangler.toml`)
- **Frontend (`frontend/`)** → **Cloudflare Pages** (`frontend/wrangler.toml`, SPA routing via `frontend/public/_redirects`)

*(Local development in AI Studio / Node.js continues to use root `npm run dev` on port `3000` with Express, Vite, and in-memory `node:sqlite`.)*

---

## 1. Prerequisites & Install

From the repository root:
```bash
npm install
npx wrangler login
```

---

## 2. Create & Initialize the D1 Database

```bash
npx wrangler d1 create upi-payments
```
Copy the returned `database_id` into **`backend/wrangler.toml`** under `[[d1_databases]]`, then initialize the schema and verify:
```bash
npm run db:init
npm run db:verify
```

### Upgrading an existing D1 database (instead of fresh init)
`CREATE TABLE IF NOT EXISTS` does not alter existing tables. If your `upi-payments` D1 database already existed before **Merchant QR Capture** (or **Dynamic UPI Rotation**), run the needed statements once:

**Merchant QR Capture columns:**
```bash
npx wrangler d1 execute upi-payments --remote --config backend/wrangler.toml --command="\
ALTER TABLE merchants ADD COLUMN payee_name TEXT; \
ALTER TABLE merchants ADD COLUMN merchant_category TEXT NOT NULL DEFAULT '0000';"
```

**Dynamic UPI Rotation columns & index (skip if already applied):**
```bash
npx wrangler d1 execute upi-payments --remote --config backend/wrangler.toml --command="\
ALTER TABLE merchants ADD COLUMN rotation_enabled INTEGER NOT NULL DEFAULT 0; \
ALTER TABLE merchants ADD COLUMN rotation_mode TEXT NOT NULL DEFAULT 'RANDOM'; \
ALTER TABLE merchants ADD COLUMN rotation_upi_ids TEXT NOT NULL DEFAULT '[]'; \
ALTER TABLE merchants ADD COLUMN rotation_index INTEGER NOT NULL DEFAULT 0; \
ALTER TABLE transactions ADD COLUMN receiving_upi_id TEXT; \
CREATE INDEX IF NOT EXISTS idx_transactions_merchant_receiving_upi ON transactions(merchant_id, receiving_upi_id);"
```

---

## 3. Configure Backend Secrets & Deploy Cloudflare Worker

Never commit secrets to git or `wrangler.toml`. Set all four Worker secrets against `backend/wrangler.toml`:
```bash
npx wrangler secret put JWT_SECRET --config backend/wrangler.toml
npx wrangler secret put TRANSACTION_SECRET --config backend/wrangler.toml
npx wrangler secret put ADMIN_GROWTH_USERNAME --config backend/wrangler.toml
npx wrangler secret put ADMIN_GROWTH_PASSWORD --config backend/wrangler.toml
```

Before deploying, set `FRONTEND_URL` in **`backend/wrangler.toml`** to your exact Cloudflare Pages origin (comma-separated if you also attach a custom domain — do **not** use `*` or wildcard `*.pages.dev`). If you don't know the Pages URL yet, deploy the Worker first, deploy Pages, then update `FRONTEND_URL` and re-deploy the Worker.

Deploy the backend Worker:
```bash
npm run cf:deploy:backend
```
Note the deployed Worker URL printed by Wrangler, e.g.:
`https://free-pi-api.<your-subdomain>.workers.dev`

Verify health:
```bash
curl https://free-pi-api.<your-subdomain>.workers.dev/api/healthz
```

---

## 4. Deploy Frontend to Cloudflare Pages

### Option A — CLI deploy
Create the Pages project once (first time only):
```bash
npx wrangler pages project create free-pi-frontend --production-branch main
```
Build with `VITE_API_URL` pointing to your backend Worker and deploy `frontend/dist`:
```bash
VITE_API_URL=https://free-pi-api.<your-subdomain>.workers.dev npm run cf:deploy:frontend
```

### Option B — Cloudflare Dashboard (Git integration)
Configure a new **Pages** project connected to your repository with:
- **Root directory:** `frontend`
- **Build command:** `npm run build`
- **Build output directory:** `dist`
- **Environment variable (Production & Preview):**
  - `VITE_API_URL` = `https://free-pi-api.<your-subdomain>.workers.dev`

`frontend/public/_redirects` (`/* /index.html 200`) is automatically copied into `frontend/dist` so direct visits to `/pay/:id`, `/register`, `/settings`, and `/upi-rotation` resolve cleanly.

---

## 5. Lock Down CORS (`FRONTEND_URL`)

After Cloudflare Pages gives you your live origin (e.g., `https://free-pi-frontend.pages.dev` and/or `https://pay.yourdomain.com`):
1. Edit `FRONTEND_URL` in `backend/wrangler.toml`:
   ```toml
   FRONTEND_URL = "https://free-pi-frontend.pages.dev,https://pay.yourdomain.com"
   ```
   *(The first origin is also used as the base URL for generated `paymentUrl` links.)*
2. Re-deploy the backend Worker:
   ```bash
   npm run cf:deploy:backend
   ```

---

## 6. Post-Deploy Smoke Test

1. Visit `https://<your-pages-domain>/register`:
   - Try submitting with a personal UPI QR (no 4-digit `mc`) → must be rejected with the personal-QR message.
   - Submit with a bank/PSP merchant UPI QR (4-digit `mc != 0000`) → account created, `qrVerified: true`.
2. Open **Settings** → verify primary UPI ID is read-only and shows the scanned payee name and MCC.
3. Open **API Playground** → create a payment with your `sk_live_` key and verify `upiIntentUrl` contains the URL-encoded payee name (`pn`) and 4-digit `mc`.
4. *(Optional)* Open **UPI Rotation** → add up to 2 backup UPI IDs and confirm `receivingUpiId` rotates while keeping the primary QR's `pn` and `mc`.

---

## 7. Edge Protection for ~1,500+ Traffic

1. **Cloudflare WAF Rate Limiting rule** (on your backend Worker custom domain):
   - Auth endpoints: `URI Path` is `/api/auth/login` or `/api/auth/register` → `25` requests per `1 minute` per IP → Block / Managed Challenge.
   - General API: `URI Path` starts with `/api/` → `180` requests per `1 minute` per IP → Block (`429`).
2. **Optional Worker bindings** (uncomment in `backend/wrangler.toml` when ready):
   - `CACHE` KV namespace for cross-isolate hot-read caching (`>=60s` TTL).
   - `RATE_LIMITER` binding for edge-coordinated rate limiting inside the Worker.
