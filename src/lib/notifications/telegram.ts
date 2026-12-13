import { timingSafeEqual } from "crypto";
import { capabilities, env } from "@/config/env";
import { logger } from "@/lib/logger";

export interface TelegramInlineButton {
  text: string;
  callback_data?: string;
  url?: string;
}

export interface TelegramCallResult {
  ok: boolean;
  messageId?: number;
  error?: string;
}

const TELEGRAM_TIMEOUT_MS = 6500;
let lastWebhookCheckAt = 0;
let lastSyncedWebhookUrl = "";
let commandsMenuSynced = false;

/**
 * Automatically ensures Telegram's `setWebhook` matches the active public HTTPS endpoint:
 * - In local development (`NODE_ENV !== "production"`), inspects active local `ngrok` (`127.0.0.1:4040/api/tunnels`)
 *   so restarting ngrok onto a new `*.ngrok-free.dev` subdomain heals the Telegram webhook automatically.
 * - In production, uses `env.appUrl` when it starts with `https://`.
 * Throttled in-memory to at most once every 60s so it adds zero overhead.
 */
export async function ensureTelegramWebhookSynced(): Promise<void> {
  if (!capabilities.hasTelegram() || !env.telegram.webhookSecret) return;
  const now = Date.now();
  if (now - lastWebhookCheckAt < 60_000) return;
  lastWebhookCheckAt = now;

  try {
    if (!commandsMenuSynced) {
      commandsMenuSynced = true;
      void fetch(
        `https://api.telegram.org/bot${env.telegram.botToken}/setMyCommands`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            commands: [
              { command: "start", description: "Open Studio Console" },
              { command: "exit", description: "Close Studio Console" },
            ],
          }),
          signal: AbortSignal.timeout(3500),
        }
      ).catch(() => undefined);
    }

    let baseHttpsUrl = "";

    if (env.nodeEnv !== "production") {
      try {
        const tunnelRes = await fetch("http://127.0.0.1:4040/api/tunnels", {
          signal: AbortSignal.timeout(800),
          cache: "no-store",
        });
        if (tunnelRes.ok) {
          const tunnelJson = (await tunnelRes.json()) as {
            tunnels?: Array<{ public_url?: string; proto?: string }>;
          };
          const httpsTunnel = tunnelJson.tunnels?.find(
            (t) => typeof t.public_url === "string" && t.public_url.startsWith("https://")
          );
          if (httpsTunnel?.public_url) {
            baseHttpsUrl = httpsTunnel.public_url.replace(/\/$/, "");
          }
        }
      } catch {
        // No local ngrok API running
      }
    }

    if (!baseHttpsUrl && env.appUrl.startsWith("https://")) {
      baseHttpsUrl = env.appUrl;
    }

    if (!baseHttpsUrl) return;
    const targetWebhookUrl = `${baseHttpsUrl}/api/telegram/webhook`;
    if (targetWebhookUrl === lastSyncedWebhookUrl) return;

    const infoRes = await fetch(
      `https://api.telegram.org/bot${env.telegram.botToken}/getWebhookInfo`,
      { signal: AbortSignal.timeout(3500), cache: "no-store" }
    );
    const infoJson = (await infoRes.json().catch(() => null)) as {
      ok?: boolean;
      result?: { url?: string; last_error_message?: string };
    } | null;

    if (
      infoJson?.ok &&
      infoJson.result?.url === targetWebhookUrl &&
      !infoJson.result?.last_error_message
    ) {
      lastSyncedWebhookUrl = targetWebhookUrl;
      return;
    }

    const setRes = await fetch(
      `https://api.telegram.org/bot${env.telegram.botToken}/setWebhook`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url: targetWebhookUrl,
          secret_token: env.telegram.webhookSecret,
          allowed_updates: ["message", "callback_query"],
        }),
        signal: AbortSignal.timeout(4500),
      }
    );
    const setJson = (await setRes.json().catch(() => null)) as { ok?: boolean } | null;
    if (setJson?.ok) {
      lastSyncedWebhookUrl = targetWebhookUrl;
      logger.info("TELEGRAM", "Auto-synced Telegram webhook URL", {
        url: targetWebhookUrl,
      });
    }
  } catch {
    // Non-fatal background sync
  }
}

/**
 * Constant-time verification of `X-Telegram-Bot-Api-Secret-Token` on webhook requests.
 */
export function verifyTelegramSecretHeader(headerValue: string | null): boolean {
  const expected = env.telegram.webhookSecret;
  if (!expected || !headerValue) return false;

  const a = Buffer.from(headerValue, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function escapeTelegramHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

async function callTelegramApi(
  method: string,
  payload: Record<string, unknown>
): Promise<TelegramCallResult> {
  if (!capabilities.hasTelegram()) {
    logger.warn("TELEGRAM", `Skipped ${method} — TELEGRAM_BOT_TOKEN not configured`);
    return { ok: false, error: "TELEGRAM_NOT_CONFIGURED" };
  }

  const url = `https://api.telegram.org/bot${env.telegram.botToken}/${method}`;

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(TELEGRAM_TIMEOUT_MS),
    });

    const json = (await res.json()) as {
      ok?: boolean;
      description?: string;
      result?: { message_id?: number };
    };

    if (!res.ok || !json.ok) {
      // Pressing an already-active inline tab button returns "message is not modified" — treat as benign success
      if (
        json.description &&
        json.description.toLowerCase().includes("message is not modified")
      ) {
        return { ok: true };
      }
      logger.warn("TELEGRAM", `Telegram API ${method} returned non-OK`, {
        status: res.status,
        description: json.description,
      });
      return { ok: false, error: json.description || `HTTP_${res.status}` };
    }

    return {
      ok: true,
      messageId: json.result?.message_id,
    };
  } catch (err) {
    logger.warn("TELEGRAM", `Telegram API ${method} network/timeout error — degraded gracefully`, {
      reason: err instanceof Error ? err.message : String(err),
    });
    return {
      ok: false,
      error: err instanceof Error ? err.message : "NETWORK_ERROR",
    };
  }
}

export async function sendTelegramMessage(params: {
  chatId: string;
  html: string;
  inlineKeyboard?: TelegramInlineButton[][];
  forceReply?: boolean;
  requestContactButtonText?: string;
  removeReplyKeyboard?: boolean;
}): Promise<TelegramCallResult> {
  const reply_markup = params.inlineKeyboard
    ? { inline_keyboard: params.inlineKeyboard }
    : params.requestContactButtonText
      ? {
          keyboard: [[{ text: params.requestContactButtonText, request_contact: true }]],
          resize_keyboard: true,
          one_time_keyboard: true,
        }
      : params.removeReplyKeyboard
        ? { remove_keyboard: true }
        : params.forceReply
          ? { force_reply: true, selective: true }
          : undefined;

  return callTelegramApi("sendMessage", {
    chat_id: params.chatId,
    text: params.html,
    parse_mode: "HTML",
    disable_web_page_preview: true,
    ...(reply_markup ? { reply_markup } : {}),
  });
}

/**
 * Deletes an ephemeral message (such as the Step 1 -> Step 2 Wake-Up Heads-Up ping)
 * right before replacing it with the clean Step 2 Payment Confirmation Photo Card.
 */
export async function deleteTelegramMessage(params: {
  chatId: string;
  messageId: number;
}): Promise<TelegramCallResult> {
  return callTelegramApi("deleteMessage", {
    chat_id: params.chatId,
    message_id: params.messageId,
  });
}

export async function sendTelegramPhoto(params: {
  chatId: string;
  photoUrl: string;
  captionHtml: string;
  inlineKeyboard?: TelegramInlineButton[][];
}): Promise<TelegramCallResult> {
  const res = await callTelegramApi("sendPhoto", {
    chat_id: params.chatId,
    photo: params.photoUrl,
    caption: params.captionHtml,
    parse_mode: "HTML",
    ...(params.inlineKeyboard
      ? { reply_markup: { inline_keyboard: params.inlineKeyboard } }
      : {}),
  });

  // Fault-tolerant fallback: if Telegram cannot fetch the presigned R2 image URL
  // (e.g., localhost dev URL), fall back to `sendMessage` with all details + Confirm/Reject buttons!
  if (!res.ok) {
    return sendTelegramMessage({
      chatId: params.chatId,
      html: `${params.captionHtml}\n\n<a href="${escapeTelegramHtml(params.photoUrl)}">View Payment Screenshot</a>`,
      inlineKeyboard: params.inlineKeyboard,
    });
  }

  return res;
}

export async function editTelegramMessageCaption(params: {
  chatId: string;
  messageId: number;
  captionHtml: string;
  inlineKeyboard?: TelegramInlineButton[][];
}): Promise<TelegramCallResult> {
  const res = await callTelegramApi("editMessageCaption", {
    chat_id: params.chatId,
    message_id: params.messageId,
    caption: params.captionHtml,
    parse_mode: "HTML",
    reply_markup: {
      inline_keyboard: params.inlineKeyboard ?? [],
    },
  });

  if (!res.ok) {
    // Fallback if original message was text rather than photo
    return editTelegramMessageText({
      chatId: params.chatId,
      messageId: params.messageId,
      html: params.captionHtml,
      inlineKeyboard: params.inlineKeyboard,
    });
  }

  return res;
}

export async function editTelegramMessageText(params: {
  chatId: string;
  messageId: number;
  html: string;
  inlineKeyboard?: TelegramInlineButton[][];
}): Promise<TelegramCallResult> {
  return callTelegramApi("editMessageText", {
    chat_id: params.chatId,
    message_id: params.messageId,
    text: params.html,
    parse_mode: "HTML",
    disable_web_page_preview: true,
    reply_markup: {
      inline_keyboard: params.inlineKeyboard ?? [],
    },
  });
}

export async function answerTelegramCallbackQuery(params: {
  callbackQueryId: string;
  text: string;
  showAlert?: boolean;
}): Promise<TelegramCallResult> {
  return callTelegramApi("answerCallbackQuery", {
    callback_query_id: params.callbackQueryId,
    text: params.text,
    show_alert: Boolean(params.showAlert),
  });
}
