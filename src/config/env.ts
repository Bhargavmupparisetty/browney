/**
 * Validated Runtime Environment Configuration.
 * Exposes boolean capability flags (`isFirebaseConfigured`, `isRedisConfigured`, `isR2Configured`, etc.)
 * so individual subsystems can report health and degrade gracefully instead of crashing the process.
 */

export const env = {
  appUrl: (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").trim().replace(/\/$/, ""),
  nodeEnv: process.env.NODE_ENV || "development",

  firebaseClient: {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || "",
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || "",
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "",
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || "",
  },

  firebaseAdmin: {
    projectId: process.env.FIREBASE_PROJECT_ID || process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || "",
    clientEmail: process.env.FIREBASE_CLIENT_EMAIL || "",
    privateKey: (process.env.FIREBASE_PRIVATE_KEY || "").replace(/\\n/g, "\n"),
  },

  r2: {
    accountId: process.env.R2_ACCOUNT_ID || "",
    accessKeyId: process.env.R2_ACCESS_KEY_ID || "",
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY || "",
    publicBucket: process.env.R2_PUBLIC_BUCKET_NAME || "gloombook-public",
    publicUrl: (process.env.NEXT_PUBLIC_R2_PUBLIC_URL || "").replace(/\/$/, ""),
    privateBucket: process.env.R2_PRIVATE_BUCKET_NAME || "gloombook-private",
  },

  upstash: {
    url: process.env.UPSTASH_REDIS_REST_URL || "",
    token: process.env.UPSTASH_REDIS_REST_TOKEN || "",
  },

  telegram: {
    botToken: (process.env.TELEGRAM_BOT_TOKEN || "").trim(),
    botUsername: (process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME || "GloombookBot").trim(),
    webhookSecret: (process.env.TELEGRAM_WEBHOOK_SECRET || "").trim(),
  },

  resend: {
    apiKey: process.env.RESEND_API_KEY || "",
    fromEmail: process.env.RESEND_FROM_EMAIL || "Gloombook Dispatch <onboarding@resend.dev>",
  },

  brevo: {
    apiKey: process.env.BREVO_API_KEY || "",
    fromEmail: process.env.BREVO_FROM_EMAIL || "orders@gloombook.com",
    fromName: process.env.BREVO_FROM_NAME || "Gloombook",
  },

  cron: {
    secret: process.env.CRON_SECRET || "",
  },

  webPush: {
    publicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "",
    privateKey: process.env.VAPID_PRIVATE_KEY || "",
    subject: process.env.VAPID_SUBJECT || "mailto:dispatch@gloombook.com",
  },

  admin: {
    emails: (process.env.ADMIN_EMAILS || "")
      .split(",")
      .map((e) => e.trim().toLowerCase())
      .filter(Boolean),
  },

  platformBilling: {
    razorpayQrUrl: process.env.NEXT_PUBLIC_PLATFORM_RAZORPAY_QR_URL || "",
    upiId: process.env.NEXT_PUBLIC_PLATFORM_UPI_ID || "",
    payeeName: process.env.NEXT_PUBLIC_PLATFORM_PAYEE_NAME || "Gloombook Studio",
  },
};

export const capabilities = {
  hasFirebaseAdmin: () =>
    Boolean(
      env.firebaseAdmin.projectId &&
        env.firebaseAdmin.clientEmail &&
        env.firebaseAdmin.privateKey
    ),
  hasFirebaseClient: () =>
    Boolean(env.firebaseClient.apiKey && env.firebaseClient.projectId),
  hasUpstash: () => Boolean(env.upstash.url && env.upstash.token),
  hasR2: () =>
    Boolean(env.r2.accountId && env.r2.accessKeyId && env.r2.secretAccessKey),
  hasTelegram: () => Boolean(env.telegram.botToken),
  hasResend: () => Boolean(env.resend.apiKey),
  hasBrevo: () => Boolean(env.brevo.apiKey),
  hasEmail: () => Boolean(env.brevo.apiKey || env.resend.apiKey),
  hasWebPush: () =>
    Boolean(env.webPush.publicKey && env.webPush.privateKey && env.webPush.subject),
};
