import { Resend } from "resend";
import { capabilities, env } from "@/config/env";
import { logger } from "@/lib/logger";
import { formatInr } from "@/lib/time";

let resendClient: Resend | null = null;

function getResend(): Resend | null {
  if (!capabilities.hasResend()) return null;
  if (!resendClient) {
    resendClient = new Resend(env.resend.apiKey);
  }
  return resendClient;
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function renderModernBriefEmailLayout(title: string, bodyHtml: string): string {
  return `
  <div style="background-color:#FFFFFF;color:#0F172A;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Inter,Roboto,sans-serif;padding:36px 20px;">
    <div style="max-width:560px;margin:0 auto;border:1px solid #E2E8F0;border-radius:16px;background:#FFFFFF;padding:32px;">
      <div style="border-bottom:1px solid #E2E8F0;padding-bottom:16px;margin-bottom:24px;">
        <p style="margin:0;font-size:12px;font-weight:500;color:#64748B;">
          Gloombook · Order Update
        </p>
        <h1 style="margin:6px 0 0;font-size:24px;font-weight:700;letter-spacing:-0.02em;color:#0F172A;">${escapeHtml(title)}</h1>
      </div>
      <div style="font-size:15px;line-height:1.65;color:#475569;">
        ${bodyHtml}
      </div>
      <div style="border-top:1px solid #E2E8F0;margin-top:28px;padding-top:14px;font-size:12px;color:#64748B;">
        Zero-commission direct UPI commerce powered by Gloombook.
      </div>
    </div>
  </div>`;
}

const BREVO_TIMEOUT_MS = 6500;

async function sendViaBrevo(params: {
  to: string;
  subject: string;
  html: string;
}): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        "api-key": env.brevo.apiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        sender: {
          name: env.brevo.fromName,
          email: env.brevo.fromEmail,
        },
        to: [{ email: params.to }],
        subject: params.subject,
        htmlContent: params.html,
      }),
      signal: AbortSignal.timeout(BREVO_TIMEOUT_MS),
    });

    if (!res.ok) {
      const errBody = await res.json().catch(() => null);
      const message =
        errBody?.message || `Brevo API error (HTTP ${res.status})`;
      logger.warn("EMAIL_BREVO", "Brevo API returned error", { message });
      return { ok: false, error: message };
    }

    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.warn("EMAIL_BREVO", "Brevo send exception", { reason: message });
    return { ok: false, error: message };
  }
}

async function sendEmailWithProvider(params: {
  to: string;
  subject: string;
  html: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (capabilities.hasBrevo()) {
    return sendViaBrevo(params);
  }

  const client = getResend();
  if (!client) {
    return {
      ok: false,
      error:
        "Email sending is not configured yet (set BREVO_API_KEY or RESEND_API_KEY in .env.local).",
    };
  }

  try {
    const res = await client.emails.send({
      from: env.resend.fromEmail,
      to: params.to,
      subject: params.subject,
      html: params.html,
    });
    if (res.error) {
      logger.warn("EMAIL_RESEND", "Resend API returned error — degraded gracefully", {
        error: res.error.message,
      });
      return { ok: false, error: res.error.message };
    }
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.warn("EMAIL_RESEND", "Resend send exception — degraded gracefully", {
      reason: message,
    });
    return { ok: false, error: message };
  }
}

async function safeSendEmail(params: {
  to: string;
  subject: string;
  html: string;
}): Promise<boolean> {
  if (!capabilities.hasEmail()) {
    logger.warn("EMAIL", "Skipped email send — neither BREVO_API_KEY nor RESEND_API_KEY configured", {
      subject: params.subject,
    });
    return false;
  }

  const res = await sendEmailWithProvider(params);
  return res.ok;
}

export async function sendOrderLoggedEmail(params: {
  to: string;
  buyerName: string;
  businessName: string;
  productTitle: string;
  amountInr: number;
  utrNumber: string;
  orderToken: string;
}): Promise<boolean> {
  const receiptUrl = `${env.appUrl}/order/${params.orderToken}`;
  const html = renderModernBriefEmailLayout(
    `Order Received — ${params.businessName}`,
    `<p style="color:#0F172A;">Hi ${escapeHtml(params.buyerName)},</p>
     <p>Your payment reference for <strong style="color:#0F172A;">${escapeHtml(params.productTitle)}</strong> (${formatInr(params.amountInr)}) has been sent directly to <strong style="color:#0F172A;">${escapeHtml(params.businessName)}</strong> for bank verification.</p>
     <div style="border:1px solid #E2E8F0;border-radius:12px;padding:16px;margin:18px 0;background:#F8FAFC;font-family:monospace;font-size:13px;color:#0F172A;">
       <div>Amount: <strong>${formatInr(params.amountInr)}</strong></div>
       <div>UPI UTR: <strong>${escapeHtml(params.utrNumber)}</strong></div>
       <div>Status: <strong>Pending Seller Verification</strong></div>
     </div>
     <p><a href="${receiptUrl}" style="display:inline-block;background:#0F172A;color:#FFFFFF;text-decoration:none;padding:12px 24px;border-radius:12px;font-weight:500;font-size:14px;">View Live Order Status →</a></p>`
  );

  return safeSendEmail({
    to: params.to,
    subject: `Order Receipt (${params.productTitle}) — Pending Verification`,
    html,
  });
}

export async function sendOrderConfirmedReviewEmail(params: {
  to: string;
  buyerName: string;
  businessName: string;
  productTitle: string;
  amountInr: number;
  utrNumber: string;
  orderToken: string;
  reviewToken: string;
}): Promise<boolean> {
  const receiptUrl = `${env.appUrl}/order/${params.orderToken}`;
  const reviewUrl = `${env.appUrl}/review/${params.reviewToken}`;

  const html = renderModernBriefEmailLayout(
    `Payment Confirmed — ${params.businessName}`,
    `<p style="color:#0F172A;">Hi ${escapeHtml(params.buyerName)},</p>
     <p><strong style="color:#0F172A;">${escapeHtml(params.businessName)}</strong> has confirmed your UPI transfer of <strong style="color:#0F172A;">${formatInr(params.amountInr)}</strong> (UTR: <code>${escapeHtml(params.utrNumber)}</code>) for <strong style="color:#0F172A;">${escapeHtml(params.productTitle)}</strong>.</p>
     <p><a href="${receiptUrl}" style="display:inline-block;background:#F5F5F7;color:#0F172A;text-decoration:none;padding:12px 22px;border-radius:12px;font-weight:500;font-size:14px;">View Confirmed Receipt</a></p>
     <hr style="border:0;border-top:1px solid #E2E8F0;margin:22px 0;" />
     <p style="margin-bottom:12px;">Once you receive your order, you can share a single-use <strong style="color:#0F172A;">Verified Buyer Review</strong> using your personal link below:</p>
     <p><a href="${reviewUrl}" style="display:inline-block;background:#0F172A;color:#FFFFFF;text-decoration:none;padding:12px 24px;border-radius:12px;font-weight:500;font-size:14px;">Write Verified Review →</a></p>`
  );

  return safeSendEmail({
    to: params.to,
    subject: `Payment Confirmed: ${params.productTitle} (${params.businessName})`,
    html,
  });
}

export async function sendOrderShippedEmail(params: {
  to: string;
  buyerName: string;
  businessName: string;
  productTitle: string;
  quantity?: number;
  selectedVariant?: string | null;
  trackingNumber?: string | null;
  trackingUrl?: string | null;
  orderToken: string;
  reviewToken?: string | null;
}): Promise<boolean> {
  const receiptUrl = `${env.appUrl}/order/${params.orderToken}`;
  const qtyLabel =
    params.quantity && params.quantity > 1 ? `${params.quantity}× ` : "";
  const variantLabel = params.selectedVariant
    ? ` (${escapeHtml(params.selectedVariant)})`
    : "";
  const safeTrackingUrl =
    params.trackingUrl && /^https?:\/\/.+/i.test(params.trackingUrl)
      ? escapeHtml(params.trackingUrl)
      : null;

  const trackingBlock =
    params.trackingNumber || safeTrackingUrl
      ? `<div style="border:1px solid #E2E8F0;border-radius:12px;padding:16px;margin:18px 0;background:#F8FAFC;font-size:13px;color:#0F172A;">
           ${params.trackingNumber ? `<div style="font-family:monospace;">Tracking Number: <strong>${escapeHtml(params.trackingNumber)}</strong></div>` : ""}
           ${safeTrackingUrl ? `<div style="margin-top:10px;"><a href="${safeTrackingUrl}" style="display:inline-block;background:#0F172A;color:#FFFFFF;text-decoration:none;padding:10px 18px;border-radius:10px;font-weight:500;font-size:13px;">Track Shipment →</a></div>` : ""}
         </div>`
      : "";

  const reviewBlock = params.reviewToken
    ? `<hr style="border:0;border-top:1px solid #E2E8F0;margin:22px 0;" />
       <p style="margin-bottom:10px;font-size:14px;">Once your package arrives, share a single-use <strong style="color:#0F172A;">Verified Buyer Review</strong>:</p>
       <p><a href="${env.appUrl}/review/${params.reviewToken}" style="display:inline-block;background:#F5F5F7;color:#0F172A;text-decoration:none;padding:10px 18px;border-radius:10px;font-weight:500;font-size:13px;">Write Verified Review →</a></p>`
    : "";

  const html = renderModernBriefEmailLayout(
    `Order Shipped — ${params.businessName}`,
    `<p style="color:#0F172A;">Hi ${escapeHtml(params.buyerName)},</p>
     <p><strong style="color:#0F172A;">${escapeHtml(params.businessName)}</strong> has dispatched your order for <strong style="color:#0F172A;">${qtyLabel}${escapeHtml(params.productTitle)}${variantLabel}</strong>.</p>
     ${trackingBlock}
     <p><a href="${receiptUrl}" style="display:inline-block;background:#0F172A;color:#FFFFFF;text-decoration:none;padding:10px 20px;border-radius:10px;font-weight:500;font-size:14px;">View Live Order Receipt →</a></p>
     ${reviewBlock}`
  );

  return safeSendEmail({
    to: params.to,
    subject: `Order Shipped: ${params.productTitle} (${params.businessName})`,
    html,
  });
}

export async function sendOrderRejectedEmail(params: {
  to: string;
  buyerName: string;
  businessName: string;
  productTitle: string;
  amountInr: number;
  utrNumber: string;
  orderToken: string;
}): Promise<boolean> {
  const receiptUrl = `${env.appUrl}/order/${params.orderToken}`;
  const html = renderModernBriefEmailLayout(
    `Payment Could Not Be Verified — ${params.businessName}`,
    `<p style="color:#0F172A;">Hi ${escapeHtml(params.buyerName)},</p>
     <p><strong style="color:#0F172A;">${escapeHtml(params.businessName)}</strong> could not locate a matching bank credit for UTR <code>${escapeHtml(params.utrNumber)}</code> (${formatInr(params.amountInr)}) on <strong style="color:#0F172A;">${escapeHtml(params.productTitle)}</strong>.</p>
     <p>If money was debited from your bank account, please check your UPI app statement and reach out to the seller directly with your bank reference.</p>
     <p><a href="${receiptUrl}" style="display:inline-block;background:#F5F5F7;color:#0F172A;text-decoration:none;padding:12px 22px;border-radius:12px;font-weight:500;font-size:14px;">View Order Record →</a></p>`
  );

  return safeSendEmail({
    to: params.to,
    subject: `Update on your order with ${params.businessName}`,
    html,
  });
}

export async function sendQnaAnswerEmail(params: {
  to: string;
  businessName: string;
  slug: string;
  productTitle: string;
  question: string;
  answer: string;
}): Promise<boolean> {
  const storeUrl = `${env.appUrl}/gloombook/${params.slug}`;
  const html = renderModernBriefEmailLayout(
    `Reply from ${params.businessName}`,
    `<p>Your question regarding <strong style="color:#0F172A;">${escapeHtml(params.productTitle)}</strong> has been answered:</p>
     <div style="border-radius:12px;background:#F8FAFC;padding:14px;margin:14px 0;color:#475569;">
       <strong style="color:#0F172A;">Q:</strong> ${escapeHtml(params.question)}
     </div>
     <div style="border-radius:12px;border:1px solid #E2E8F0;padding:14px;margin:14px 0;color:#0F172A;">
       <strong>A:</strong> ${escapeHtml(params.answer)}
     </div>
     <p><a href="${storeUrl}" style="display:inline-block;background:#0F172A;color:#FFFFFF;text-decoration:none;padding:12px 24px;border-radius:12px;font-weight:500;font-size:14px;">Back to ${escapeHtml(params.businessName)} →</a></p>`
  );

  return safeSendEmail({
    to: params.to,
    subject: `${params.businessName} answered your question on ${params.productTitle}`,
    html,
  });
}

export async function sendSellerEmailOtpEmail(params: {
  to: string;
  businessName: string;
  code: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (!capabilities.hasEmail()) {
    return {
      ok: false,
      error:
        "Email OTP sending is not configured yet (set BREVO_API_KEY or RESEND_API_KEY in .env.local).",
    };
  }

  const label = params.businessName.trim() || "your Gloombook storefront";
  const html = renderModernBriefEmailLayout(
    `Verify Your Contact Email`,
    `<p style="color:#0F172A;">Use this 6-digit verification code to verify <strong style="color:#0F172A;">${escapeHtml(params.to)}</strong> for <strong style="color:#0F172A;">${escapeHtml(label)}</strong>:</p>
     <div style="margin:20px 0;padding:18px;border:1px solid #E2E8F0;border-radius:12px;background:#F8FAFC;text-align:center;font-family:monospace;font-size:28px;font-weight:700;letter-spacing:0.35em;color:#0F172A;">
       ${escapeHtml(params.code)}
     </div>
     <p style="font-size:13px;color:#64748B;">This code expires in 10 minutes. If you did not request it, you can ignore this email.</p>`
  );

  return sendEmailWithProvider({
    to: params.to,
    subject: `${params.code} is your Gloombook verification code`,
    html,
  });
}
