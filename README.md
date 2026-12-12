# Gloombook V1

Zero-commission **Editorial Broadsheet Storefront** (`/gloombook/[slug]`) and **Telegram-First Business OS** for Indian independent sellers, thrift archives, artists, and creators.

- **Formal System Documentation, Flows, Wireframes & Safeguards:** See [DOCS.md](./DOCS.md)
- **Original Product & Market Blueprint:** See [GLOOMBOOK_V1_BLUEPRINT.md](./GLOOMBOOK_V1_BLUEPRINT.md)

---

## Tech Stack

- **Frontend & API:** Next.js 15 (App Router, TypeScript, Tailwind CSS v4, Editorial Broadsheet Design System)
- **Auth & Database:** Firebase Authentication (Google Sign-In + HttpOnly Session Cookies) & Cloud Firestore (`firestore.rules` multi-tenant hierarchy)
- **Media & Screenshot Storage:** Cloudflare R2 (`gloombook-public` for immutable CDN product/QR photos + `gloombook-private` with short-lived presigned URLs for buyer payment screenshots)
- **Server & Device Caching:** Upstash Redis (450ms circuit-breaker fallback + sliding-window safeguards) + Client Device Cache (`localStorage` + memory fallback for mobile tab-kill checkout recovery & recent receipt tracking)
- **Seller Ops & Buyer Emails:** Telegram Bot API (native `fetch`) & Resend

---

## Quick Setup

### 1. Install & Configure Environment
```bash
npm install
cp .env.example .env.local
```
Fill in your credentials in `.env.local` (Firebase Client + Service Account, Cloudflare R2, Upstash Redis, Telegram Bot Token + Secret, and Resend API Key).

### 2. Firebase Setup (Google Auth + Cloud Firestore)
1. In the Firebase Console, enable **Authentication → Sign-in method → Google**.
2. Create a **Cloud Firestore** database in production mode and deploy [`firestore.rules`](./firestore.rules) + [`firestore.indexes.json`](./firestore.indexes.json).
3. Generate a Service Account key under **Project Settings → Service Accounts** and copy `project_id`, `client_email`, and `private_key` into `.env.local`.

### 3. Cloudflare R2 Bucket & CORS Policy
Create two buckets in Cloudflare R2:
1. `gloombook-public` — Enable a Custom Public Domain (or `r2.dev`) and set `NEXT_PUBLIC_R2_PUBLIC_URL`.
2. `gloombook-private` — Keep **strictly private** (no public domain).

Attach the following **CORS Policy** to both buckets so browser presigned `PUT` uploads succeed:
```json
[
  {
    "AllowedOrigins": ["http://localhost:3000", "https://yourdomain.com"],
    "AllowedMethods": ["GET", "PUT", "HEAD"],
    "AllowedHeaders": ["Content-Type"],
    "ExposeHeaders": ["ETag"],
    "MaxAgeSeconds": 3600
  }
]
```

### 4. Register Telegram Bot Webhook (with `secret_token`)
Replace `<TELEGRAM_BOT_TOKEN>`, `<YOUR_HTTPS_APP_URL>`, and `<TELEGRAM_WEBHOOK_SECRET>` (must match `.env.local`):

```bash
curl -X POST "https://api.telegram.org/bot<TELEGRAM_BOT_TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "<YOUR_HTTPS_APP_URL>/api/telegram/webhook",
    "secret_token": "<TELEGRAM_WEBHOOK_SECRET>",
    "allowed_updates": ["message", "callback_query"]
  }'
```

### 5. Automated Month-End Telegram Income Digest (`CRON_SECRET`)
[`vercel.json`](./vercel.json) schedules `/api/cron/monthly-digest` at `30 17 28-31 * *` (`11:00 PM IST`). On the true final calendar day of each month in `Asia/Kolkata`, it automatically sends every linked seller their **Month-End Total Income Statement** directly in Telegram DM (protected by `Authorization: Bearer <CRON_SECRET>` and an idempotent Firestore lock `sellers/{sellerId}/monthly_digests/{YYYY-MM}`).

To test manually:
```bash
curl -X POST "http://localhost:3000/api/cron/monthly-digest?force=true" \
  -H "Authorization: Bearer <CRON_SECRET>"
```

### 6. Run Locally & Verify
```bash
npm run dev
npm run typecheck
npm test
curl http://localhost:3000/api/health
```
