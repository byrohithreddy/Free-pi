# Fresh Cloudflare Deployment Guide — Unified Worker with Static Assets

Free Pi deploys as **one Cloudflare Worker** using [Workers Static Assets](https://developers.cloudflare.com/workers/static-assets/):
- `frontend/dist` is served directly from Cloudflare's edge CDN (zero Worker invocation for pages and static files).
- `/api/*` routes run inside the same Worker on the **same origin** — no `VITE_API_URL` or cross-origin CORS setup required.
- Code stays neatly organized in `frontend/` and `worker/src/` so future features remain easy to add.

## 1. Install dependencies & create D1
From the project root:
```bash
npm install
npx wrangler d1 create upi-payments
```
Copy the returned `database_id` into the root `wrangler.toml`, then initialize the schema:
```bash
npm run db:init
npm run db:verify
```

## 2. Set Worker secrets
Never commit secret values to git or `wrangler.toml`. Run from the project root:
```bash
npx wrangler secret put JWT_SECRET
npx wrangler secret put TRANSACTION_SECRET
npx wrangler secret put ADMIN_GROWTH_USERNAME
npx wrangler secret put ADMIN_GROWTH_PASSWORD
```
*(Optional)* For local testing with Wrangler instead of `npm run dev`, copy `.dev.vars.example` to `.dev.vars` and run `npm run cf:dev`.

## 3. Deploy everything in one command
```bash
npm run cf:deploy
```
This builds `frontend/dist` and deploys both the API Worker and static frontend together.

*(If you attach a custom domain in Cloudflare, same-origin requests and payment links work automatically. Only set `FRONTEND_URL` in `wrangler.toml` if external origins need CORS access.)*

## 4. Edge protection for ~1,500+ traffic
1. **Cloudflare WAF Rate Limiting rule** (Security → WAF → Rate limiting rules):
   - Auth endpoints: `URI Path` is `/api/auth/login` or `/api/auth/register` → `25` requests per `1 minute` per IP → Block / Managed Challenge.
   - General API: `URI Path` starts with `/api/` → `180` requests per `1 minute` per IP → Block (`429`).
2. **Optional Worker bindings** (uncomment in root `wrangler.toml` when ready):
   - `CACHE` KV namespace for cross-isolate hot-read caching (`>=60s` TTL).
   - `RATE_LIMITER` binding for edge-coordinated rate limiting inside the Worker.
3. **Scaling far beyond ~1,500 active traffic**:
   - Enable D1 read replication for read-heavy routes (`/api/public/payment/:id`, `/api/merchant/stats`).
   - Move hot payment state to **Cloudflare Durable Objects** or **PostgreSQL via Hyperdrive** without changing any API routes.
