import { NextResponse } from "next/server";
import { SAFEGUARD_LIMITS } from "@/config/constants";
import { capabilities, env } from "@/config/env";
import { enforceRateLimit } from "@/lib/cache/ratelimit";
import { AppError, toErrorResponse } from "@/lib/errors";
import { requireSellerSession } from "@/lib/firebase/session";
import {
  ensureTelegramWebhookSynced,
  escapeTelegramHtml,
  sendTelegramMessage,
} from "@/lib/notifications/telegram";
import {
  disconnectSellerTelegram,
  generateTelegramConnectLink,
  getSellerById,
  getSellerSecrets,
  updateSellerTelegramPrefs,
} from "@/modules/sellers/seller.service";
import {
  getLinkedTelegramChats,
  normalizeTelegramPrefs,
} from "@/types/domain";

export async function GET() {
  try {
    void ensureTelegramWebhookSynced();
    const session = await requireSellerSession();
    const secrets = await getSellerSecrets(session.uid);
    const chats = getLinkedTelegramChats(secrets);

    return NextResponse.json({
      ok: true,
      data: {
        connected: chats.length > 0,
        username: chats[0]?.username ?? null,
        chats,
        botUsername: env.telegram.botUsername,
        botConfigured: capabilities.hasTelegram(),
        prefs: normalizeTelegramPrefs(secrets?.telegramPrefs),
      },
    });
  } catch (err) {
    return toErrorResponse(err, "API_TELEGRAM_STATUS");
  }
}

export async function POST(request: Request) {
  try {
    void ensureTelegramWebhookSynced();
    const session = await requireSellerSession();
    await enforceRateLimit(request, SAFEGUARD_LIMITS.SELLER_MUTATION, session.uid);

    if (!capabilities.hasTelegram()) {
      throw new AppError(
        "TELEGRAM_NOT_CONFIGURED",
        "Telegram bot is not configured yet. Set TELEGRAM_BOT_TOKEN and NEXT_PUBLIC_TELEGRAM_BOT_USERNAME in .env.local.",
        503
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      action?: string;
    };

    const profile = await getSellerById(session.uid, true);
    if (!profile) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Save your Business Name and URL Slug first before connecting Telegram.",
        400
      );
    }

    if (body.action === "test") {
      const secrets = await getSellerSecrets(session.uid);
      const chats = getLinkedTelegramChats(secrets);
      if (chats.length === 0) {
        throw new AppError(
          "VALIDATION_ERROR",
          "Connect your Telegram account first before sending a test alert.",
          400
        );
      }

      const html = [
        `✅ <b>Telegram Connected</b> · ${escapeTelegramHtml(profile.businessName)}`,
        ``,
        `Send <code>/start</code> anytime to open your interactive Studio Console, and <code>/exit</code> when done.`,
      ].join("\n");

      const results = await Promise.all(
        chats.map((recipient) =>
          sendTelegramMessage({
            chatId: recipient.chatId,
            html,
          })
        )
      );

      const delivered = results.filter((r) => r.ok).length;
      if (delivered === 0) {
        throw new AppError(
          "INTERNAL_ERROR",
          results[0]?.error || "Could not send test alert to Telegram.",
          502
        );
      }

      return NextResponse.json({
        ok: true,
        data: { sent: true, delivered, total: chats.length },
      });
    }

    const linkData = await generateTelegramConnectLink(
      session.uid,
      session.email
    );

    return NextResponse.json({
      ok: true,
      data: linkData,
    });
  } catch (err) {
    return toErrorResponse(err, "API_TELEGRAM_LINK");
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requireSellerSession();
    await enforceRateLimit(request, SAFEGUARD_LIMITS.SELLER_MUTATION, session.uid);

    const body = await request.json();
    const prefs = await updateSellerTelegramPrefs(
      session.uid,
      session.email,
      body
    );

    return NextResponse.json({ ok: true, data: { prefs } });
  } catch (err) {
    return toErrorResponse(err, "API_TELEGRAM_PREFS");
  }
}

export async function DELETE(request: Request) {
  try {
    const session = await requireSellerSession();
    await enforceRateLimit(request, SAFEGUARD_LIMITS.SELLER_MUTATION, session.uid);

    const { searchParams } = new URL(request.url);
    const chatId = searchParams.get("chatId")?.trim() || undefined;
    const remaining = await disconnectSellerTelegram(session.uid, chatId);

    return NextResponse.json({
      ok: true,
      data: {
        connected: remaining.length > 0,
        chats: remaining,
      },
    });
  } catch (err) {
    return toErrorResponse(err, "API_TELEGRAM_DISCONNECT");
  }
}
