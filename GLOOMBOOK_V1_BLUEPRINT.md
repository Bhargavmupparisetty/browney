# Gloombook V1 — Product Assessment & Complete System Architecture Blueprint

> **Vision:** A zero-commission, editorial broadsheet storefront (`/gloombook/[slug]`) paired with a Telegram-first back-office OS for Indian Instagram sellers, thrift stores, artists, and independent creators.

---

## 1. Product Viability & Market Assessment

### Does This Have Potential? Do People Use Something Like This?
**Yes — there is a very real, underserved wedge in India's Instagram commerce market**, provided you nail trust, mobile friction, and shipping details.

#### Why Indian IG Sellers Will Use It
1. **Zero Commission & Zero Payment-Aggregator KYC Lockout:**
   - Platforms like Shopify (₹1,994/mo), Dukaan, and payment gateways (Razorpay/Cashfree/Instamojo charging 2% + 18% GST and requiring GSTIN/current-account KYC) lock out hundreds of thousands of student sellers, thrift pages, crochet/jewelry makers, home bakers, indie artists, and zine/digital creators.
   - Direct UPI QR / VPA transfer means **0% fee** and **instant T+0 bank settlement** directly into the seller's bank account.
2. **Eliminates "DM for Price / Screenshot Chaos":**
   - Today, IG sellers take orders in Instagram DMs: sending QR images manually, scrolling DMs to verify screenshots, losing track of who paid, answering the same questions repeatedly, and losing impulse buyers when the seller is asleep.
3. **High-Trust Editorial Broadsheet Positioning:**
   - Most link-in-bio tools (Linktree, SuperProfile, generic mini-stores) look cluttered, flashy, or scammy.
   - An **editorial newspaper aesthetic** (`#FAF9F6` warm newsprint, serif headlines, hairline rules, tabular figures, cryptographically single-use **Verified Buyer Reviews**) gives small IG brands immediate legitimacy—closer to a curated boutique catalogue than a dropshipping site.
4. **Telegram-First Ops (Zero Dashboard Fatigue):**
   - Solo creators live on their phones. Confirming a UPI payment, toggling stock, or publishing an FAQ answer with **one tap inside Telegram**—without opening a laptop or logging into a web dashboard—is a genuine superpower.
   - Unlike WhatsApp Business Cloud API (which charges per conversation and requires Meta Business Verification), Telegram Bot API is **100% free, instant, and unrestricted**, while buyers never need Telegram (buyers only use the web storefront + email).

#### 4 Finalized V1 Product Decisions (Trust, Shipping, Live Presence & Inventory)
1. **Courier-Ready Buyer Form (No IG Handle Required):**
   - Collect `buyer_name`, `buyer_email`, `buyer_phone` (10-digit Indian mobile), and `shipping_address` (`jsonb`: line1, city, state, 6-digit `pincode`) whenever `product_type = 'PHYSICAL'` (skipping address when `product_type = 'DIGITAL'`).
2. **Pure Seller QR Display (Zero Payment Handoff) + 2-Stage Live Presence Flow:**
   - Buyers pay the seller's uploaded UPI QR directly (`[ Download QR to Scan ]` + `[ Copy UPI ID ]`)—no payment gateway redirect or third-party handoff.
   - **Live Seller Presence Badge:** Show `last_active_at` + average confirmation speed on checkout (e.g., *"🟢 Active on Telegram 12m ago · Typically confirms in ~18 mins"*).
   - **Step 1 -> Step 2 Wake-Up Ping:** As soon as the buyer completes Step 1 (Delivery Details) and moves to Step 2 (Seller QR screen), Gloombook sends a quiet **"Buyer at QR Screen"** heads-up message to the seller's Telegram (`checkout_intents.telegram_message_id`) so the seller already has their phone ready for the bank SMS.
   - **Step 2 Submit -> Clean Confirmation Replacement:** Once the buyer pays, enters the **12-digit UTR** + uploads the **Payment Screenshot**, Gloombook **deletes the Step 1 heads-up message** in Telegram and replaces it with one clean `sendPhoto` card containing `[ ✅ Confirm Payment ]` and `[ ❌ Not Received ]`, while redirecting the buyer to a live auto-updating receipt page (`/order/[order_token]`) + instant receipt email.
3. **Atomic `stock_count` Inventory Protection:**
   - Add `stock_count` (`integer`, nullable for unlimited) on `products`. Decrement `stock_count - 1` atomically (`WHERE stock_count > 0`) when the `PENDING` order is submitted in Step 2, and automatically restore `stock_count + 1` if the seller taps `❌ Not Received`.
4. **No Payment Aggregator Regulatory Trap:**
   - Because Gloombook **never touches, pools, or routes funds** (money goes Buyer Bank -> NPCI -> Seller Bank directly, and the seller manually verifies their own bank credit), Gloombook operates strictly as **software/ledger tooling**, avoiding RBI Payment Aggregator (PA/PG) licensing requirements. Keep copy clear: *"Direct UPI payment to seller; verified directly by seller."*

---

## 2. End-to-End System Flows

### 2.1 High-Level Architecture Overview

```mermaid
flowchart TB
    subgraph Public["Buyer Surfaces (No Auth Required)"]
        SF["/gloombook/[slug]\nEditorial Storefront + Seller Presence"]
        CK["2-Step QR Checkout Modal\n(Step 1 Details -> Step 2 QR + Screenshot)"]
        OR["/order/[order_token]\nLive Auto-Updating Order Receipt"]
        RV["/review/[token]\nSingle-Use Verified Review"]
    end

    subgraph SellerWeb["Seller Web Surfaces (Supabase Auth)"]
        DB["/dashboard\nProfile, Slug, Products, Ledger & Analytics"]
    end

    subgraph EdgeAPI["Next.js App Router (Server & API Routes)"]
        CI["POST /api/checkout/intent\n(Step 1 -> Telegram Wake-Up Ping)"]
        OC["POST /api/orders/create\n(Step 2 -> Replace Ping with Photo Card)"]
        QA["POST /api/qna/create"]
        WH["POST /api/telegram/webhook"]
        CACHE["Tagged Data Cache\n(revalidateTag per tenant)"]
    end

    subgraph DataLayer["Supabase Backend (Isolated per Tenant)"]
        PG[("PostgreSQL + Strict RLS\n+ Composite Tenant FKs")]
        PUB_ST[("Storage: gloombook-public\n(Products & UPI QRs)")]
        PRIV_ST[("Storage: gloombook-private\n(Payment Screenshots)")]
    end

    subgraph External["External Messaging"]
        TG["Telegram Bot API\n(Seller Ops & Commands)"]
        RS["Resend Email API\n(Verified Review Links & Q&A Replies)"]
    end

    SF --> CK
    CK -->|Step 1 Complete: Wake-Up Ping| CI
    CI -->|sendMessage Heads-Up| TG
    CK -->|Step 2a: Signed WebP Upload| PRIV_ST
    CK -->|Step 2b: Submit UTR + Order| OC
    OC -->|Atomic Decrement Stock + Insert PENDING| PG
    OC -->|deleteMessage Heads-Up + sendPhoto Confirm/Reject| TG
    OC -->|Redirect + Email Receipt| OR
    SF -->|Ask Question| QA
    QA --> PG
    QA --> TG
    TG -->|Webhook + Secret Header| WH
    WH -->|Idempotent Confirm/Reject / Stock / Q&A| PG
    WH -->|Bust Seller Cache Tags| CACHE
    WH -->|Send Review Link / Q&A Reply| RS
    RS -->|Unique Token Link| RV
    RV -->|Insert Review + Bust Cache| PG
    DB --> PG
    DB --> PUB_ST
```

---

### 2.2 2-Step Checkout, Wake-Up Ping, Clean Replacement & Live Receipt Sequence

```mermaid
sequenceDiagram
    autonumber
    actor Buyer
    participant Store as /gloombook/[slug]
    participant Intent as POST /api/checkout/intent
    participant Storage as Supabase Private Storage
    participant API as POST /api/orders/create
    participant DB as PostgreSQL (RLS)
    participant TG as Seller Telegram Bot
    participant Webhook as /api/telegram/webhook
    participant Resend as Resend Email

    Buyer->>Store: Clicks "Buy Now" -> Step 1 (Name, Email, Phone, Address + PIN)
    Buyer->>Intent: Completes Step 1 & advances to Step 2 (QR Screen)
    Intent->>DB: Insert checkout_intent (rate-limited)
    Intent->>TG: sendMessage("👀 Buyer at QR screen for Product (₹)...")
    Intent-->>Store: Return intent_id + Show Seller UPI QR & [Download QR]

    Buyer->>Buyer: Scans Seller QR in UPI App & takes Payment Screenshot
    Buyer->>Store: Enters 12-digit UTR + Drops Screenshot (Client WebP < 500 KB)
    Store->>Storage: PUT WebP via one-time signed upload URL
    Store->>API: Submit Order Payload + intent_id + UTR + screenshot_path
    API->>DB: Atomic stock_count - 1 + INSERT order (status='PENDING', amount_inr)
    API->>TG: deleteMessage(intent_msg_id) -> sendPhoto(Screenshot, Details, [✅ Confirm] [❌ Not Received])
    API->>Resend: Email Instant "Order Logged" Receipt Link (/order/{order_token})
    API-->>Buyer: Redirect to Live Receipt (/order/{order_token})

    Note over Buyer,Webhook: Seller already watching phone -> checks bank alert for UTR
    TG->>Webhook: Seller taps [✅ Confirm Payment] (callback_data: confirm:order_id)
    Webhook->>DB: UPDATE orders SET status='CONFIRMED', confirmed_at=now(), sellers.last_active_at=now()
    Webhook->>TG: editMessageCaption("... ✅ CONFIRMED at 14:32 IST")
    Webhook->>Resend: Email "✅ Payment Confirmed" + /review/{review_token}
    DB-->>Buyer: Live Receipt (/order/{order_token}) flips to ✅ Payment Confirmed!
```

---

### 2.3 Buyer Q&A -> Telegram Reply -> Public FAQ Flow

1. Buyer opens a product on `/gloombook/[slug]` and submits `question` + `buyer_email`.
2. Server inserts row into `product_qna` (`is_public = false`, `answer = null`).
3. Server calls Telegram `sendMessage` to `seller.telegram_chat_id`:
   - Text includes `QNA_ID` reference, Product Title, and Question.
   - Prompts seller: *"Reply directly to this message in Telegram to answer the buyer."*
   - Stores returned `message_id` in `product_qna.telegram_message_id`.
4. When seller **swipes/replies** to that message in Telegram:
   - Webhook matches `message.reply_to_message.message_id` + `seller.telegram_chat_id` -> locates the `product_qna` row.
   - Saves `answer`, emails the buyer via Resend immediately, and sends an inline button to the seller: `[ 🌐 Publish Answer to Storefront FAQ ]` (`callback_data: "pubqna:<qna_id>"`).
5. If seller taps `[ 🌐 Publish Answer to Storefront FAQ ]`:
   - Webhook sets `is_public = true` and runs `revalidateTag('qna:' + seller_id)` so the Q&A appears live under that product card immediately.

---

## 3. Appended URLs for New Businesses (`/gloombook/[slug]`)

Every seller gets a clean, human-readable namespace under `/gloombook/<business-slug>` (e.g., `yourdomain.com/gloombook/bombay-thrift-club`).

### 3.1 Slug Formatting & Reserved Namespace Rules
- **Regex Constraint:** `^[a-z0-9]+(?:-[a-z0-9]+)*$` (lowercase alphanumeric and single hyphens only, 3 to 40 characters, enforced both in Zod and PostgreSQL `CHECK` constraint).
- **Reserved System Slugs (Blocked at DB & API level):**
  `api`, `dashboard`, `login`, `signup`, `auth`, `pricing`, `admin`, `review`, `gloombook`, `settings`, `health`, `webhook`, `terms`, `privacy`, `support`, `static`, `_next`.

### 3.2 Zero-Dead-Link Slug Changes (`slug_redirects`)
Instagram sellers periodically rebrand their handles. If a seller changes their slug from `studio-maya` to `maya-ceramics`, old links posted in Instagram Stories, Reels, or Pinterest must **never 404**.

#### Atomic Slug Rename Logic (PostgreSQL Function)
When seller `S` updates `slug` from `old_slug` to `new_slug`:
1. Verify `new_slug` is not in the reserved list and not currently owned by another row in `sellers`.
2. Verify `new_slug` is not owned by *another* seller in `slug_redirects` (if `new_slug` exists in `slug_redirects` belonging to the *same* seller `S`—i.e., switching back to an older name—delete that redirect entry to prevent a redirect loop!).
3. Insert `(old_slug, S)` into `slug_redirects` (`ON CONFLICT (old_slug) DO UPDATE SET seller_id = S`).
4. Update `sellers SET slug = new_slug WHERE id = S`.
5. Bust both cache tags: `revalidateTag('seller:' + old_slug)` and `revalidateTag('seller:' + new_slug)`.

#### Storefront Resolution Algorithm (`/app/gloombook/[slug]/page.tsx`)
```ts
// 1. Normalize incoming URL param
const normalized = slug.toLowerCase();

// 2. Primary lookup (Cached by tag `seller:${normalized}`)
const seller = await getCachedSellerBySlug(normalized);

if (!seller) {
  // 3. Fallback redirect table lookup
  const redirectRow = await getRedirectTargetSlug(normalized);
  if (redirectRow?.current_slug) {
    permanentRedirect(`/gloombook/${redirectRow.current_slug}`); // HTTP 308 Permanent Redirect
  }
  notFound(); // Renders editorial 404 page
}
```

---

## 4. Caching Architecture (Fast Reads + Zero Stale Stock/QRs)

A storefront linked in an Instagram Reel can get sudden bursts of 5,000+ visitors in minutes, so hitting PostgreSQL uncached on every pageview is wasteful. Conversely, **stale cache on a storefront is dangerous**: if a seller updates their UPI QR or marks an item Sold Out, buyers *must* see the update immediately.

### 4.1 Tenant-Scoped Cache Tag Hierarchy (Next.js App Router)

Use Next.js `unstable_cache` (or Next 15+ `use cache` with `cacheTag`) keyed and tagged strictly per tenant:

| Data Slice | Cache Key | Cache Tag | Fallback TTL | Bust Trigger (`revalidateTag`) |
| :--- | :--- | :--- | :--- | :--- |
| **Seller Profile & UPI Info** | `['seller-profile', slug]` | `seller:${slug}` & `seller-id:${sellerId}` | 1 hour | Seller updates profile, UPI ID/QR, or renames slug |
| **Product Catalog & Stock** | `['seller-products', sellerId]` | `products:${sellerId}` | 15 mins | Dashboard product edit/add, Telegram `/stock` toggle, or 1-of-1 stock reservation |
| **Public Product Q&A** | `['seller-qna', sellerId]` | `qna:${sellerId}` | 1 hour | Seller taps `[Publish to FAQ]` in Telegram or unpublishes in Dashboard |
| **Verified Reviews & Rating** | `['seller-reviews', sellerId]` | `reviews:${sellerId}` | 1 hour | Buyer submits `/review/[token]` |

### 4.2 Why Granular Per-Seller Tags Matter
- When **Seller A** toggles stock via Telegram, calling `revalidateTag('products:' + sellerA_id)` invalidates **only Seller A's product list**.
- **Seller B's** storefront cache remains 100% warm at the edge.
- **Dashboard & Orders API (`/dashboard`, `/api/orders/*`, `/api/telegram/webhook`)** are **never cached** (`dynamic = 'force-dynamic'`), ensuring financial figures and pending orders are always real-time transactional reads.

### 4.3 Media & CDN Caching Rules
1. **Public Assets (`gloombook-public` bucket — Product Photos & UPI QRs):**
   - Upload with content-hashed/UUID filenames (`{seller_id}/products/{uuid}.webp`, `{seller_id}/upi/qr-{timestamp}.webp`) rather than overwriting `qr.png` in place.
   - Why? You can set `Cache-Control: public, max-age=31536000, immutable` for instant CDN delivery, and when a seller uploads a new UPI QR, the database URL changes to a fresh filename—**zero risk of a CDN serving an old UPI QR code**.
2. **Private Assets (`gloombook-private` bucket — Payment Screenshots):**
   - `Cache-Control: private, no-store`.
   - Accessed **only** via short-lived Supabase Signed URLs (e.g., 15-minute expiry for Telegram `sendPhoto` and seller dashboard modal preview).

---

## 5. Tracing the Money, Combining Totals & Financial Analytics

Even though UPI transfers happen bank-to-bank outside Gloombook, Gloombook must act as an **audit-grade order ledger** so sellers can trust every rupee reported.

### 5.1 Tracing Every Rupee (Anti-Fraud & Ledger Rules)

1. **Immutable Price Snapshotting (`orders.amount_inr`):**
   - `orders.amount_inr` (stored as integer Rupees—or integer Paise if you ever support decimals; integer `₹` is clean for V1) is copied from `products.price_inr` **at the moment of order creation** on the server (never trusted from the client request body!).
   - If a seller changes a shirt's price from ₹899 to ₹1,199 next week, historical confirmed revenue remains accurate to the exact rupee collected.
2. **Strict UTR Validation & Deduplication:**
   - Standard NPCI UPI Reference / UTR numbers are **12 digits** (`^\d{12}$`). Trim whitespace and validate server-side.
   - Database constraint `UNIQUE (seller_id, utr_number)` guarantees a buyer **cannot reuse an old genuine UTR screenshot** to place a second fraudulent order with the same seller.
3. **Strict Financial State Machine:**
   ```mermaid
   stateDiagram-v2
       [*] --> PENDING : Buyer submits UTR + Screenshot
       PENDING --> CONFIRMED : Seller verifies bank credit (Telegram / Dashboard)
       PENDING --> REJECTED : UTR not found / wrong amount
       CONFIRMED --> [*] : Terminal (Triggers Verified Review Token)
       REJECTED --> [*] : Terminal (Restores reserved stock)
   ```
   - **Idempotency Guard:** Transitions only allow `WHERE id = $1 AND seller_id = $2 AND status = 'PENDING'`. Tapping Confirm twice in Telegram on a slow connection will never send duplicate emails or double-count metrics.
4. **Audit Timestamps & Verification Source:**
   - Record `created_at` (when buyer claimed payment), `confirmed_at` (when seller verified), `rejected_at`, and `verified_via` (`'TELEGRAM'` | `'DASHBOARD'`).

### 5.2 Combining Totals & Analytics (IST Timezone-Safe SQL)

> **Critical India Detail:** PostgreSQL stores `timestamptz` in UTC. If you group by `CURRENT_DATE` in UTC, orders placed between **12:00 AM and 5:30 AM IST** get counted in *yesterday's* or *last month's* revenue! Every analytics query **must** convert timestamps using `AT TIME ZONE 'Asia/Kolkata'`.

#### Three Distinct Buckets of Money (Never Mix Them!)
- **Confirmed Revenue (`status = 'CONFIRMED'`):** Real, bank-verified money earned. Used for `/today`, `/month`, `/top`, and headline revenue cards.
- **Unverified Pipeline (`status = 'PENDING'`):** Claimed payments awaiting seller check. Displayed separately as *"Pending Verification: ₹X (N orders)"*.
- **Rejected Volume (`status = 'REJECTED'`):** Excluded from all revenue sums; tracked only for fraud/drop-off visibility.

#### Single-Pass PostgreSQL RPC for Seller Analytics (`get_seller_metrics`)
Instead of fetching thousands of order rows into Node.js and summing in JavaScript, compute totals inside PostgreSQL with conditional aggregation scoped to `seller_id`:

```sql
CREATE OR REPLACE FUNCTION get_seller_analytics(p_seller_id uuid)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  WITH ist_bounds AS (
    SELECT
      date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') AS today_start_ist,
      date_trunc('month', now() AT TIME ZONE 'Asia/Kolkata') AS month_start_ist,
      date_trunc('month', (now() AT TIME ZONE 'Asia/Kolkata') - interval '1 month') AS prev_month_start_ist
  ),
  agg AS (
    SELECT
      -- Today (Confirmed based on confirmed_at in IST)
      COALESCE(SUM(o.amount_inr) FILTER (
        WHERE o.status = 'CONFIRMED'
          AND (o.confirmed_at AT TIME ZONE 'Asia/Kolkata') >= b.today_start_ist
      ), 0) AS today_revenue_inr,
      COUNT(*) FILTER (
        WHERE o.status = 'CONFIRMED'
          AND (o.confirmed_at AT TIME ZONE 'Asia/Kolkata') >= b.today_start_ist
      ) AS today_orders_count,

      -- Current Month (Confirmed)
      COALESCE(SUM(o.amount_inr) FILTER (
        WHERE o.status = 'CONFIRMED'
          AND (o.confirmed_at AT TIME ZONE 'Asia/Kolkata') >= b.month_start_ist
      ), 0) AS month_revenue_inr,
      COUNT(*) FILTER (
        WHERE o.status = 'CONFIRMED'
          AND (o.confirmed_at AT TIME ZONE 'Asia/Kolkata') >= b.month_start_ist
      ) AS month_orders_count,

      -- Previous Month (For MoM Growth %)
      COALESCE(SUM(o.amount_inr) FILTER (
        WHERE o.status = 'CONFIRMED'
          AND (o.confirmed_at AT TIME ZONE 'Asia/Kolkata') >= b.prev_month_start_ist
          AND (o.confirmed_at AT TIME ZONE 'Asia/Kolkata') < b.month_start_ist
      ), 0) AS prev_month_revenue_inr,

      -- All-Time Confirmed Total
      COALESCE(SUM(o.amount_inr) FILTER (WHERE o.status = 'CONFIRMED'), 0) AS lifetime_revenue_inr,
      COUNT(*) FILTER (WHERE o.status = 'CONFIRMED') AS lifetime_confirmed_count,

      -- Pending Verification Queue
      COALESCE(SUM(o.amount_inr) FILTER (WHERE o.status = 'PENDING'), 0) AS pending_amount_inr,
      COUNT(*) FILTER (WHERE o.status = 'PENDING') AS pending_orders_count
    FROM orders o
    CROSS JOIN ist_bounds b
    WHERE o.seller_id = p_seller_id
  )
  SELECT to_jsonb(agg.*) FROM agg;
$$;
```

#### Top-Selling Products Breakdown (`/top` & Dashboard Table)
```sql
SELECT
  p.id,
  p.title,
  COUNT(o.id) AS units_sold,
  COALESCE(SUM(o.amount_inr), 0) AS confirmed_revenue_inr
FROM products p
LEFT JOIN orders o
  ON o.product_id = p.id
  AND o.seller_id = p.seller_id
  AND o.status = 'CONFIRMED'
WHERE p.seller_id = $1
GROUP BY p.id, p.title
HAVING COUNT(o.id) > 0
ORDER BY confirmed_revenue_inr DESC, units_sold DESC
LIMIT 5;
```

#### CSV Ledger Export (Recommended Addition for Sellers)
Provide a 1-click **"Export Monthly CSV"** on `/dashboard` outputting `Order ID, Confirmed Date (IST), Buyer Name, IG Handle, Product, Amount (INR), 12-Digit UTR` so sellers can reconcile directly against their bank statement PDF or share with a CA.

---

## 6. Total Multi-Tenant Isolation Between Every Seller

Even though all sellers share one Next.js deployment and one Supabase project, **each seller must be hermetically isolated** so Seller A can never read, mutate, spoof, or bust the cache of Seller B, and anonymous visitors can never scrape private seller tokens or buyer PII.

```mermaid
flowchart LR
    subgraph Layer1["Layer 1: Auth & Session"]
        A1["Server derives seller_id ONLY\nfrom supabase.auth.getUser()"]
        A2["Telegram Webhook binds\nchat.id -> single seller_id"]
    end

    subgraph Layer2["Layer 2: Database & RLS"]
        B1["RLS: seller_id = auth.uid()\non every table"]
        B2["Composite FKs:\n(product_id, seller_id)"]
        B3["Separate seller_private\ntable for Telegram tokens"]
    end

    subgraph Layer3["Layer 3: Storage Buckets"]
        C1["gloombook-public:\nwrite only to {auth.uid()}/*"]
        C2["gloombook-private:\nno public URLs; tenant-scoped paths"]
    end

    subgraph Layer4["Layer 4: Cache & Namespace"]
        D1["Cache keys & tags prefixed\nwith seller_id / slug"]
    end

    Layer1 --> Layer2 --> Layer3 --> Layer4
```

### 6.1 Crucial Security Fix on Your Draft `sellers` Table!
In your draft plan, `sellers` has **public `SELECT` enabled** AND stores `telegram_chat_id` and `telegram_link_token` in the same table.
- **Why that leaks data:** In Supabase/PostgreSQL, row-level `SELECT` grants access to *every column* of matching rows. Anyone querying the Supabase REST API with the public `NEXT_PUBLIC_SUPABASE_ANON_KEY` could read every seller's `telegram_chat_id` and hijack active `telegram_link_token`s!
- **The Clean Fix — Split `sellers` (Public Profile) from `seller_integrations` (Private Secrets):**
  - `sellers` (Publicly readable): `id`, `slug`, `business_name`, `bio`, `goals`, `social_links`, `upi_id`, `upi_qr_url`, `created_at`.
  - `seller_integrations` (RLS: `id = auth.uid()` ONLY — **zero public SELECT**): `seller_id` (PK FK -> `sellers.id`), `telegram_chat_id` (unique), `telegram_link_token`, `telegram_link_expires_at`.

### 6.2 Preventing Cross-Tenant Foreign Key Spoofing (Composite FKs)
Suppose malicious Buyer X sends `POST /api/orders/create` with:
- `seller_id`: Seller A's UUID
- `product_id`: Seller B's ₹100 product UUID (or vice versa)

If `orders` only has separate single-column foreign keys (`seller_id -> sellers.id` and `product_id -> products.id`), PostgreSQL would allow an order connecting Seller A to Seller B's product!

**Enforce Tenant Integrity at the Schema Level:**
```sql
-- In products: expose a unique composite constraint
ALTER TABLE products ADD CONSTRAINT products_id_seller_unique UNIQUE (id, seller_id);

-- In orders, product_qna, and verified_reviews: reference BOTH (product_id, seller_id)
ALTER TABLE orders
  ADD CONSTRAINT orders_product_tenant_fk
  FOREIGN KEY (product_id, seller_id)
  REFERENCES products (id, seller_id)
  ON DELETE RESTRICT;
```
Now it is **mathematically impossible** in PostgreSQL for an order, Q&A, or review to ever cross seller boundaries.

### 6.3 Row-Level Security (RLS) Policy Matrix

| Table | Public (`anon`) | Authenticated Seller (`authenticated`) | Server Admin (`service_role`) |
| :--- | :--- | :--- | :--- |
| `sellers` | `SELECT` all | `INSERT / UPDATE` own (`id = auth.uid()`) | Full access |
| `seller_integrations` | **NONE** | `SELECT / UPDATE` own (`seller_id = auth.uid()`) | Full access (Telegram webhook) |
| `slug_redirects` | `SELECT` all | Managed automatically via trigger | Full access |
| `products` | `SELECT` all | `ALL` where `seller_id = auth.uid()` | Full access |
| `orders` | **NONE** (No public reads; inserts go via validated API route) | `SELECT / UPDATE` where `seller_id = auth.uid()` | Full access (Order creation, Webhook, Review validation) |
| `product_qna` | `SELECT` where `is_public = true` | `SELECT / UPDATE / DELETE` where `seller_id = auth.uid()` | Full access |
| `verified_reviews` | `SELECT` all | `SELECT` own (Sellers **cannot** edit/delete reviews — keeps badge high-trust!) | `INSERT` via `/review/[token]` server route |

> **High-Trust Detail:** Notice that sellers **cannot mutate or fake `verified_reviews`** even from their own authenticated client—reviews can *only* be inserted server-side using a valid `CONFIRMED` order's single-use `review_token`. That makes the *Verified Buyer* badge genuinely trustworthy.

### 6.4 Storage Isolation (Two Buckets Instead of One)
Split `gloombook-media` into two buckets for zero accidental PII exposure:
1. **`gloombook-public` (`public = true`):**
   - Stores `{seller_id}/products/{uuid}.webp` and `{seller_id}/upi/{uuid}.webp`.
   - RLS: Public `SELECT`; Authenticated `INSERT / UPDATE / DELETE` restricted strictly to `(storage.foldername(name))[1] = auth.uid()::text`.
2. **`gloombook-private` (`public = false`):**
   - Stores `{seller_id}/orders/{order_id}.webp` (UPI payment screenshots often display buyer bank account suffixes, phone numbers, or full legal names).
   - RLS: **Zero public access**. Sellers can `SELECT` only objects where `(storage.foldername(name))[1] = auth.uid()::text`.
   - Buyer uploads work via a **one-time server-generated `createSignedUploadUrl`** scoped exclusively to `{seller_id}/orders/{generated_uuid}.webp` (max 500 KB, `image/webp` MIME check).

### 6.5 Telegram Webhook Tenant Verification
Inside `/api/telegram/webhook`:
1. Verify `request.headers.get('x-telegram-bot-api-secret-token') === process.env.TELEGRAM_WEBHOOK_SECRET` using constant-time comparison (`crypto.timingSafeEqual`).
2. Extract `chatId = String(chat.id)` from the incoming Telegram update.
3. Resolve `seller` from `seller_integrations WHERE telegram_chat_id = chatId`.
4. **Every subsequent SQL query** in that webhook handler (`confirm:<order_id>`, `reject:<order_id>`, `stock:<product_id>`, `pubqna:<qna_id>`, `/today`, `/month`, `/pending`, `/top`) MUST include `AND seller_id = resolvedSeller.id`.
   - Even if Seller A somehow forged a callback payload with Seller B's `order_id`, the `AND seller_id = resolvedSeller.id` clause affects `0 rows` and rejects the action.

---

## 7. Editorial Newspaper Visual System Specification

To achieve the broadsheet aesthetic consistently across `/gloombook/[slug]` and `/review/[token]`:

| Token | Hex / Value | Usage |
| :--- | :--- | :--- |
| `--bg-paper` | `#FAF9F6` | Main broadsheet background |
| `--bg-surface` | `#F3F1EC` | Subtle inset masthead / Q&A quote blocks / modal backdrop card |
| `--ink-primary` | `#141413` | Masthead, product titles, primary copy |
| `--ink-muted` | `#57534E` | Captions, timestamps, secondary metadata |
| `--rule-hairline` | `#E5E2DC` | `1px solid` column dividers, masthead double-rules (`border-double border-y-4`) |
| `--accent-editorial` | `#1B4332` (Forest) or `#1E3A5F` (Slate) | Primary CTA buttons (`Buy Now`), *Verified Buyer* stamp |
| `--font-display` | `Newsreader` or `Playfair Display` | Seller Masthead, Department headers (*I. Featured Goods*, *II. Buyer Dispatch / Reviews*, *III. Inquiries*) |
| `--font-sans` | `Plus Jakarta Sans` or `Inter` | Product descriptions, checkout inputs, Q&A answers (`line-height: 1.6`) |
| `--font-mono` | `JetBrains Mono` (`tabular-nums`) | `₹1,450`, 12-digit UTR inputs, stock counts, dashboard ledger figures |

---

## 8. Recommended Implementation Sequence

When you are ready to build the codebase, execute in this order:
1. **Foundation & Schema (`supabase/migrations/001_init.sql`):** Tables (`sellers` with `last_active_at`, `seller_integrations`, `slug_redirects`, `products` with `product_type` & `stock_count`, `checkout_intents`, `orders` with `order_token`, `buyer_phone` & `shipping_address`, `product_qna`, `verified_reviews`), composite tenant FKs, atomic stock decrement/restore + slug-rename triggers, IST analytics RPC, RLS policies, and Storage bucket policies.
2. **Next.js App Router + Editorial Design Tokens:** Configure Google Fonts (`Newsreader`, `Plus Jakarta Sans`, `JetBrains Mono`), Tailwind newspaper theme variables, and Supabase SSR/Admin clients.
3. **Seller Auth & Dashboard (`/login`, `/dashboard`):** Onboarding, reserved slug check, UPI QR upload, Telegram 1-click deep-link (`?start=<token>`), Product Manager (`stock_count` + `PHYSICAL`/`DIGITAL`), and Ledger/Analytics view with CSV export.
4. **Public Editorial Storefront (`/gloombook/[slug]`) & Live Receipt (`/order/[token]`):** Tagged cache queries, 308 `slug_redirects`, Live Seller Presence badge, Q&A drawer, 2-Step QR Checkout Modal (Step 1 Wake-Up Ping -> Step 2 Seller QR + WebP Screenshot + UTR -> Clean Telegram Photo Card replacement), and auto-updating buyer receipt page.
5. **Telegram Bot OS (`/api/telegram/webhook`) & Email Loop (`/review/[token]`):** Secret header auth, `/start` linking, 1-tap Confirm/Reject (`editMessageCaption` + automatic stock restore on reject), Resend receipt & Verified Review emails, reply-to-answer Q&A publishing, and `/today`, `/pending`, `/top`, `/month`, `/stock` commands.
