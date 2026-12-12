# Gloombook V1 — Formal System Architecture, Wireframes & Safeguards Documentation

---

## 1. Modular Architecture & Troubleshooting Directory Map

Gloombook V1 is strictly partitioned into **four decoupled layers** so you can locate, test, or troubleshoot any behavior in seconds without wading through framework boilerplate:

```text
src/
├── config/
│   ├── constants.ts      # All rate-limit thresholds (e.g. 3/min), TTLs, regexes, reserved slugs
│   └── env.ts            # Runtime env parser + capability flags (hasUpstash, hasR2, etc.)
├── types/
│   └── domain.ts         # Single source of truth: TypeScript domain models & Zod schemas
├── lib/                  # Fault-Tolerant Infrastructure Adapters (Zero business logic)
│   ├── errors.ts         # Typed AppError codes -> deterministic HTTP JSON responses
│   ├── logger.ts         # Structured JSON logs tagged by [MODULE] for fast log filtering
│   ├── time.ts           # Asia/Kolkata (IST) boundary math & seller live presence formatter
│   ├── firebase/         # Admin Firestore/Auth singletons, Google popup client, HttpOnly session guard
│   ├── cache/
│   │   ├── upstash.ts    # Upstash Redis with 450ms circuit-breaker -> automatic Firestore fallback
│   │   ├── ratelimit.ts  # Distributed Upstash limiter -> automatic bounded in-memory fallback
│   │   └── device-cache.ts # Browser localStorage + memory fallback (draft recovery & receipts)
│   ├── storage/
│   │   ├── r2.ts         # Cloudflare R2 presigned PUT/GET with tenant prefix assertion
│   │   └── image-webp.ts # HTML5 Canvas WebP compressor (<500 KB) -> raw file fallback
│   └── notifications/
│       ├── telegram.ts   # Native fetch Telegram Bot client (6.5s timeout, sendPhoto -> sendMessage fallback)
│       └── email.ts      # Resend editorial HTML emails (non-blocking fault-tolerant send)
├── modules/              # Pure Domain Services (Framework-agnostic business invariants)
│   ├── sellers/          # Onboarding, atomic slug rename + 308 redirects, Telegram linking, presence
│   ├── products/         # Catalog CRUD, finite stockCount & 1-tap stock toggle
│   ├── checkout/         # Step 1 intent wake-up ping, Step 2 atomic UTR/stock tx, idempotent Confirm/Reject
│   ├── qna/              # Buyer inquiry -> Telegram reply -> Email buyer -> Public FAQ publish
│   ├── reviews/          # Cryptographic single-use reviewToken redemption & rating rollup
│   └── analytics/        # IST (Asia/Kolkata) financial ledger totals, MoM growth & CSV export
└── app/                  # Thin Next.js App Router Pages & API Controllers
```

---

## 2. End-to-End System Flow Diagrams

### 2.1 Complete System & Fault-Tolerant Data Flow

```mermaid
flowchart TB
    subgraph ClientDevice["Buyer / Seller Device"]
        UI["Next.js Editorial UI"]
        DC["Device Cache\n(localStorage + Memory Fallback:\nCheckout Drafts, Snapshots, Receipts)"]
        WEBP["Canvas WebP Compressor\n(<500 KB -> Raw Fallback)"]
    end

    subgraph NextServer["Next.js Modular Server"]
        RL["Safeguard Rate Limiter\n(Upstash -> In-Memory Fallback)"]
        DOM["Domain Modules\n(sellers / products / checkout / qna / reviews / analytics)"]
        CB["Upstash Cache Adapter\n(450ms Circuit Breaker)"]
    end

    subgraph CloudInfra["Backend Infrastructure"]
        AUTH["Firebase Google Auth\n(HttpOnly 7d Session Cookie)"]
        FS[("Cloud Firestore\nHierarchical Tenant Subtrees:\nsellers/{sellerId}/...")]
        REDIS[("Upstash Redis\nEdge Cache + Rate Counters")]
        R2PUB[("Cloudflare R2 Public\npublic/{sellerId}/*")]
        R2PRIV[("Cloudflare R2 Private\nprivate/{sellerId}/orders/*")]
    end

    subgraph OpsComms["Notifications & Seller OS"]
        TG["Telegram Bot API\n(Wake-Up Ping -> Photo Card)"]
        RS["Resend Email API\n(Receipts & Review Tokens)"]
    end

    UI <--> DC
    UI --> WEBP
    WEBP -->|Direct Presigned PUT| R2PUB
    WEBP -->|Direct Presigned PUT| R2PRIV
    UI --> RL --> DOM
    DOM --> AUTH
    DOM --> CB
    CB -->|Fast Path| REDIS
    CB -.->|Fallback on Miss / Timeout| FS
    DOM -->|Atomic Transactions| FS
    DOM --> TG
    DOM --> RS
```

---

### 2.2 Two-Stage Live Presence Checkout, Clean Telegram Replacement & Verified Review Flow

```mermaid
sequenceDiagram
    autonumber
    actor Buyer
    participant Modal as 2-Step Checkout Modal
    participant Device as Device Cache (localStorage)
    participant API as Next.js API (+ Rate Guards)
    participant R2 as Cloudflare R2 (Private)
    participant FS as Cloud Firestore (Tx)
    participant TG as Seller Telegram Bot
    participant Email as Resend Email

    Buyer->>Modal: Enters Name, Email, 10-digit Phone, Address & 6-digit PIN
    Modal->>Device: Auto-save Step 1 draft (survives mobile tab reload)
    Modal->>API: POST /api/checkout/intent (Guarded: 3 calls/min)
    API->>FS: Save checkout_intent
    API->>TG: sendMessage("👀 Live Buyer at QR Screen for Item (₹)...")
    API-->>Modal: Return intentId & advance to Step 2 (Seller UPI QR)

    Note over Buyer,TG: Seller already alerted while buyer opens GPay/PhonePe & enters PIN
    Buyer->>Modal: Enters 12-digit UTR + attaches Payment Screenshot
    Modal->>Modal: Compress screenshot to WebP (< 500 KB)
    Modal->>API: POST /api/storage/presign (scope: buyer_screenshot)
    Modal->>R2: PUT private/{sellerId}/orders/{uuid}.webp
    Modal->>API: POST /api/orders/create (Guarded: 5 calls/10m)
    API->>FS: Transaction: Check utr_locks/{utr} + stockCount - 1 + Create PENDING Order
    API->>TG: deleteMessage(wakeUpMsgId) -> sendPhoto(Screenshot + [✅ Confirm] [❌ Not Received])
    API->>Email: Send immediate Receipt Email (/order/{orderToken})
    API-->>Modal: 201 Created { orderToken }
    Modal->>Device: Save orderToken to recent_orders & clear draft
    Modal->>Buyer: Redirect to Live Receipt (/order/{orderToken})

    TG->>API: Seller taps [✅ Confirm ₹] (X-Telegram-Bot-Api-Secret-Token verified)
    API->>FS: Idempotent Tx: PENDING -> CONFIRMED, update avgConfirmationMinutes & lastActiveAt
    API->>TG: editMessageCaption("... ✅ CONFIRMED at HH:MM IST")
    API->>Email: Send Confirmed Email + Single-Use /review/{reviewToken}
    FS-->>Buyer: Live Receipt auto-flips to "✅ Payment Confirmed!" + Review CTA
```

---

### 2.3 Multi-Tier Caching & Fault-Tolerant Fallback Flow

```mermaid
flowchart LR
    REQ["GET /gloombook/[slug]"] --> L1{"Upstash Redis\n(< 450ms?)"}
    L1 -->|HIT| SERVE["Render Editorial Broadsheet"]
    L1 -->|MISS| FS["Read Cloud Firestore"]
    L1 -->|TIMEOUT / DOWN| LOG["Log [UPSTASH_CACHE] Warn\n(Zero Error Thrown)"] --> FS
    FS --> SET["Async Populate Upstash\n(Non-blocking)"] --> SERVE
    SERVE --> DEV["Hydrate Browser Device Cache\n(TTL 5m + Offline Snapshot)"]
```

**Exact Cache Invalidation Matrix:**
| Mutation Event | Upstash Keys Invalidated Immediately |
| :--- | :--- |
| Seller updates profile or renames `old-slug` → `new-slug` | `gb:v1:seller:{id}:profile`, `gb:v1:slug:{old}`, `gb:v1:slug:{new}` |
| Seller adds/edits product, toggles `/stock`, or order reserves/restores finite `stockCount` | `gb:v1:seller:{id}:products` |
| Seller publishes Q&A answer via Telegram `[Publish to FAQ]` or Dashboard | `gb:v1:seller:{id}:qna` |
| Buyer redeems single-use `/review/[token]` | `gb:v1:seller:{id}:reviews`, `gb:v1:seller:{id}:profile` |

---

## 3. UI & Telegram Wireframe Diagrams

### 3.1 Public Storefront (`/gloombook/[slug]`) — Pure White Canvas, Morning-Brief Typography & Apple-Style Rounded Buttons

- **Typography & Palette:** Pure `#FFFFFF` canvas, `Space Grotesk` bold tight headings (`#0F172A`), `Inter` slate body copy (`#475569`), `JetBrains Mono` tabular numerals, and long softly-rounded Apple-style rectangular buttons (`rounded-xl`, `12px` radius).

```text
+----------------------------------------------------------------------------------+
| [Receipt Icon] Your recent order: Indigo Shirt (₹1,450)   ( View Live Status → ) |
+----------------------------------------------------------------------------------+
|                                                                                  |
|  ( ● Seller active 8m ago · Typically verifies payments in ~15 mins )            |
|                                                                                  |
|  Bombay Archive Studio                                    ( ★ 4.9 · 18 verified )|
|  Curated 90s workwear & small-batch handloom pieces.      ( Instagram ↗ )        |
|  [ Dispatched Tue & Fri via Delhivery. ]                  ( Website ↗ )          |
|  ------------------------------------------------------------------------------  |
|                                                                                  |
|  Products                                                               3 items  |
|  ╭────────────────────────╮ ╭────────────────────────╮ ╭───────────────────────╮ |
|  │ (Physical) (1 of 1)    │ │ (Physical)             │ │ (Digital)             │ |
|  │      Product Photo     │ │      Product Photo     │ │     Product Photo     │ |
|  ├────────────────────────┤ ├────────────────────────┤ ├───────────────────────┤ |
|  │ Indigo Overshirt ₹1,450│ │ Silver Signet    ₹2,200│ │ Film Lookbook    ₹399 │ |
|  │ Natural dye, chest 42" │ │ 925 sterling silver    │ │ Instant email PDF     │ |
|  │ 1 in stock             │ │ 6 in stock             │ │                       │ |
|  │                        │ │                        │ │                       │ |
|  │ (  Buy Now · ₹1,450  ) │ │ (  Buy Now · ₹2,200  ) │ │ (   Buy Now · ₹399  ) │ |
|  │ (   Ask a Question   ) │ │ (   Ask a Question   ) │ │ (   Ask a Question  ) │ |
|  ╰────────────────────────╯ ╰────────────────────────╯ ╰───────────────────────╯ |
|                                                                                  |
|  Verified Reviews                                                    18 reviews  |
|  ╭──────────────────────────────────────╮ ╭────────────────────────────────────╮ |
|  │ ★★★★★             (✓ Verified Buyer) │ │ ★★★★★           (✓ Verified Buyer) │ |
|  │ "Crisp stitching & fast dispatch."   │ │ "Exact fit as answered in Q&A."    │ |
|  │ Ananya · Indigo Overshirt   10 Dec   │ │ Rohan · Silver Signet     08 Dec   │ |
|  ╰──────────────────────────────────────╯ ╰────────────────────────────────────╯ |
|                                                                                  |
|  Questions & Answers                                                             |
|  ╭─────────────────────────────────────────────────────────────────────────────╮ |
|  │ Indigo Overshirt — Do you ship to Bengaluru?  Yes, 2-3 day courier.         │ |
|  ╰─────────────────────────────────────────────────────────────────────────────╯ |
+----------------------------------------------------------------------------------+
```

### 3.2 Distraction-Free 2-Step Checkout Modal & Telegram Replacement Cards

```text
STEP 1: DELIVERY DISPATCH                      STEP 2: DIRECT SELLER QR & PROOF
+------------------------------------------+   +------------------------------------------+
| DIRECT ZERO-FEE DISPATCH · STEP 1 OF 2  X|   | DIRECT ZERO-FEE DISPATCH · STEP 2 OF 2  X|
| Indigo Overshirt — ₹1,450                |   | Indigo Overshirt — ₹1,450                |
+------------------------------------------+   +------------------------------------------+
| ● Seller active 8m ago · ~15m verify     |   | ● Seller active 8m ago · ~15m verify     |
+------------------------------------------+   +------------------------------------------+
| Full Name: [ Ananya Sharma             ] |   |   SCAN & PAY DIRECTLY TO SELLER: ₹1,450  |
| Email:     [ ananya@mail.com ]           |   |            +----------------+            |
| Mobile:    [ 9876543210      ]           |   |            |   SELLER UPI   |            |
| --- Courier Delivery Address ----------- |   |            |    QR IMAGE    |            |
| Street:    [ 14B Hill Road, Bandra W   ] |   |            +----------------+            |
| City [Mumbai] State [MH] PIN [ 400050  ] |   |  [Download QR]   [Copy store@okaxis]     |
|                                          |   |                                          |
| [   Continue to Seller UPI QR  →       ] |   |  12-Digit UTR (12/12): [ 434512987654  ] |
+------------------------------------------+   |  Screenshot: [ GPay_Receipt.webp  ✓    ] |
                    │                          |                                          |
   (Fires quiet Wake-Up Ping to Telegram)      |  [← Back]  [ I've Paid — Submit Order ]  |
                    ▼                          +------------------------------------------+
+------------------------------------------+                       │
| TELEGRAM MSG #101 (Ephemeral Heads-Up)   |      (Deletes #101 & sends clean #102 Card)
| 👀 Live Buyer at QR Screen               |                       ▼
| Ananya Sharma · Mumbai (400050)          |   +------------------------------------------+
| Item: Indigo Overshirt (₹1,450)          |   | TELEGRAM PHOTO CARD #102                 |
+------------------------------------------+   | [ Private Presigned Payment Screenshot ] |
                                               | 🧾 Order #8F3A19C2 — Verification        |
                                               | Item: Indigo Overshirt · Amount: ₹1,450  |
                                               | 12-Digit UTR: 434512987654               |
                                               | Buyer: Ananya Sharma (9876543210)        |
                                               | Deliver: 14B Hill Rd, Mumbai - 400050    |
                                               | [ ✅ Confirm ₹1,450 ] [ ❌ Not Received ]|
                                               +------------------------------------------+
```

### 3.3 Live Auto-Updating Order Receipt (`/order/[orderToken]`) & Seller Studio (`/dashboard`)

```text
LIVE BUYER RECEIPT (/order/[token])            SELLER STUDIO (/dashboard)
+------------------------------------------+   +----------------------------------------------------+
| GLOOMBOOK OFFICIAL RECEIPT    REF #8F3A19|   | BOMBAY ARCHIVE STUDIO    [/gloombook/bombay ↗] [Out]|
| Bombay Archive Studio                    |   +----------------------------------------------------+
+------------------------------------------+   | [Orders & IST Ledger] [Catalog] [Q&A] [Settings]   |
| +--------------------------------------+ |   +----------------------------------------------------+
| | ⏳ Pending Seller Verification       | |   | +-----------+ +------------+ +---------+ +-------+ |
| | Live watching (checked every 5s)...  | |   | |Today (IST)| |Month (IST) | |Pending  | |Total  | |
| |   --- auto-flips live on confirm --- | |   | | ₹4,350    | | ₹68,200    | | ₹1,450  | |₹2.4L  | |
| | ✅ Payment Confirmed by Seller!      | |   | | 3 orders  | | +18.4% MoM | | 1 order | |AOV 1.6k| |
| +--------------------------------------+ |   | +-----------+ +------------+ +---------+ +-------+ |
| Buyer ................. Ananya           |   | [ALL] [PENDING] [CONFIRMED]   [Export CSV Ledger]  |
| Item .................. Indigo Overshirt |   | -------------------------------------------------- |
| Amount ................ ₹1,450           |   | #8F3A19 [PENDING] Indigo Overshirt ₹1,450          |
| 12-Digit UPI UTR ...... 434512987654     |   | UTR: 434512987654 · Ananya (400050)                |
| [← Back to Store] [★ Write Review]       |   | [Screenshot ↗] [Confirm Payment] [Not Received]    |
+------------------------------------------+   +----------------------------------------------------+
```

---

## 4. Complete Safeguards, Rate Limits & Fault-Tolerance Reference

### 4.1 Explicit Rate-Limit Safeguards (`src/config/constants.ts`)

Every public and authenticated endpoint is guarded by `enforceRateLimit()`, backed by **Upstash Redis** in normal operation and **automatically switching to an in-process bounded sliding-window limiter (`5,000` bucket cap)** if Redis times out (`>450ms`) or goes offline—so safeguards **never fail open**:

| Endpoint | Safeguard Limit | Window | Key Scope | Threat Prevented |
| :--- | :--- | :--- | :--- | :--- |
| `POST /api/checkout/intent` | **3 calls / min** | `60s` | Client IP | Blocks malicious actors from spamming a seller's Telegram with fake "Buyer at QR" wake-up pings |
| `POST /api/orders/create` | **5 calls / 10 min** | `600s` | Client IP | Prevents inventory exhaustion attacks & fake order flooding |
| `POST /api/storage/presign` | **10 calls / min** | `60s` | Client IP | Prevents Cloudflare R2 presigned URL abuse |
| `POST /api/qna/create` | **3 calls / 10 min** | `600s` | Client IP | Prevents Q&A inbox & Telegram inquiry spam |
| `POST /api/reviews/create` | **5 calls / 15 min** | `900s` | Client IP | Prevents review token brute-forcing |
| `GET /api/orders/status/[token]` | **30 calls / min** | `60s` | Client IP | Permits 5-second live receipt polling while blocking scraping |
| `POST /api/auth/session` | **10 calls / min** | `60s` | Client IP | Throttles repeated session cookie exchange attempts |
| `POST / PATCH /api/seller/*` | **30 calls / min** | `60s` | Seller UID | Protects Firestore & cache churn per authenticated seller |
| `GET / POST /api/cron/monthly-digest` | **Constant-Time `CRON_SECRET`** | Monthly | Bearer Header + `monthly_digests/{YYYY-MM}` lock | Ensures automated Month-End Telegram Total Income DM runs strictly once per seller per month in IST |

### 4.1b Telegram Back-Office Analytics & Live Inventory Count Controls
- **Live Analytics & Automated Month-End Closing Statement DM:**
  - On-demand `/analytics` (plus `/month`, `/today`, `/top`) renders an interactive inline tabbed ledger right inside Telegram (`[📊 Full Analytics]`, `[☀️ Today]`, `[🏆 Top 5]`, `[📬 Preview Month-End Closing DM]`).
  - On the final day of every calendar month in `Asia/Kolkata` (`11:00 PM IST`), `/api/cron/monthly-digest` automatically DMs every connected seller their total confirmed monthly income, order count, MoM growth %, AOV, and top-selling products.
- **Direct Telegram Inventory Count Updates (`/stock`):**
  - Sellers adjust exact product unit counts directly inside Telegram via `[➖1]`, `[➕1]`, `[➕5]` inline stepper buttons (`stkdelta`), `[🔴 Mark Sold Out / 🟢 Restock]`, or `[✏️ Set Exact Count]` (`#SETSTOCK_<productId>` reply prompt accepting any exact integer `0..100000` or `unlimited`), immediately invalidating Upstash Redis product cache.

### 4.2 Data, Financial & Security Safeguards

1. **Per-Seller 12-Digit UTR Uniqueness Lock (`utr_locks/{utrNumber}`):**
   - Validated against `^\d{12}$` and locked atomically inside `db.runTransaction()`. A buyer can **never** replay an older genuine UTR screenshot to claim a second order. If an order is `REJECTED` (e.g., typo), the lock is released cleanly.
2. **Server-Side Price Snapshotting (`orders.amountInr`):**
   - `POST /api/orders/create` ignores any client price and copies `product.priceInr` inside the Firestore transaction so historical revenue figures remain immutable even when product prices change later.
3. **Atomic `1-of-1` & Finite Inventory Protection:**
   - `stockCount` is decremented inside the same Firestore transaction that creates the `PENDING` order (`if stockCount <= 0 -> throw OUT_OF_STOCK`), eliminating race conditions on single-piece items, and automatically increments `+1` if the seller marks the order `REJECTED`.
4. **Idempotent Order Verification:**
   - `transitionOrderStatus` only transitions `WHERE status === 'PENDING'`. Double-tapping `[✅ Confirm]` on a slow mobile network will never double-count analytics or send duplicate emails.
5. **Constant-Time Telegram Webhook Authentication:**
   - `/api/telegram/webhook` verifies `X-Telegram-Bot-Api-Secret-Token` using `crypto.timingSafeEqual` before parsing any update.
6. **Upload Size & MIME Enforcement:**
   - Client compresses images to WebP `< 500 KB`; server rejects any presign request outside `image/webp`, `image/jpeg`, `image/png` or larger than `5 MB`.

### 4.3 Multi-Subsystem Fault Tolerance ("Zero Single Point of Failure")

| Failure Scenario | Automatic System Behavior |
| :--- | :--- |
| **Upstash Redis Down / Latency > 450ms** | Circuit breaker trips at `450ms`; storefront reads fall back seamlessly to Cloud Firestore; rate limits switch to in-memory sliding-window buckets. |
| **Browser Blocks `localStorage` (Private Safari / Strict WebView)** | `device-cache.ts` catches storage exceptions and switches transparently to an in-memory Map—zero UI crashes. |
| **Mobile OS Kills Browser Tab While Buyer Opens GPay** | `CheckoutModal` restores Step 1 address, active `intentId`, and Step 2 state from `device-cache.ts` on reopen; completed `orderToken` appears in the storefront top recovery strip. |
| **Telegram API Timeout / Down During Order Creation** | Firestore order transaction commits **first**; Telegram `sendPhoto` uses a `6.5s` `AbortSignal.timeout` (and falls back from `sendPhoto` to `sendMessage` if image fetch fails). Seller can still verify the order in `/dashboard`. |
| **Resend Email Outage** | Caught and logged under `[EMAIL_RESEND]`; buyer still receives their live `/order/[orderToken]` receipt immediately in the browser (and review CTA directly on `/order/[orderToken]` once confirmed!). |
| **Older Mobile Browser Lacks Canvas WebP Encoding** | `compressImageToWebp` falls back cleanly to uploading the original JPEG/PNG file. |

---

## 5. Total Multi-Tenant Isolation Across All 4 Layers

1. **Identity Layer:** Seller identity (`sellerId`) is derived exclusively from `verifySessionCookie()` on the HttpOnly `gloombook_session` cookie (for web) or `telegram_chats/{chatId}` (for Telegram webhook)—never from request JSON bodies.
2. **Database Hierarchy Layer (Cloud Firestore):**
   - Every seller's operational records (`products`, `orders`, `utr_locks`, `checkout_intents`, `qna`, `reviews`) live inside their own physical document subtree `sellers/{sellerId}/...`.
   - Sensitive integration credentials (`telegramChatId`, `telegramLinkToken`, `ownerEmail`) are isolated inside `seller_secrets/{sellerId}` with **zero public read access**, while `sellers/{sellerId}` holds only safe storefront profile fields.
   - Sellers have **zero write privileges** on `reviews`, making *Verified Buyer* badges tamper-proof.
3. **Cloudflare R2 Storage Layer:**
   - Split into two separate buckets: `gloombook-public` (`public/{sellerId}/...`) and `gloombook-private` (`private/{sellerId}/orders/...`).
   - `assertTenantScreenshotKey(key, sellerId)` enforces `key.startsWith("private/" + sellerId + "/orders/")` and blocks `..` traversal before minting any 15-minute presigned read URL.
4. **Cache & URL Namespace Layer:**
   - Every Upstash key (`gb:v1:seller:{sellerId}:*`) and device cache key (`gb:device:v1:draft:{slug}:{productId}`) is strictly tenant-prefixed.
   - Appended business URLs (`/gloombook/[slug]`) enforce global uniqueness and loop-free 308 permanent redirects via `slug_registry/{slug}` inside atomic Firestore transactions.

---

## 6. Operational Troubleshooting Runbook

- **Check All Subsystems at Once:** Visit `GET /api/health` — inspects Firestore connectivity, Upstash Redis latency & fallback mode, Cloudflare R2 configuration, Telegram bot config, and Resend config in one JSON payload.
- **Filter Logs by Subsystem:** Search structured server logs by `"module"`:
  - `"UPSTASH_CACHE"` / `"RATELIMIT"` — Redis latency or fallback engagement
  - `"TELEGRAM"` / `"TELEGRAM_WEBHOOK"` — Bot delivery or webhook callback execution
  - `"EMAIL_RESEND"` — Transactional email status
  - `"AUTH_SESSION"` — Session cookie verification issues
- **Seller Not Receiving Telegram Alerts:** Check `/dashboard → Storefront, UPI & Telegram` to confirm `✓ Linked`, and verify `setWebhook` was called with the exact `TELEGRAM_WEBHOOK_SECRET` matching `.env.local`.
