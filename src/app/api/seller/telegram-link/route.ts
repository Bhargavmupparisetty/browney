import { NextResponse } from "next/server";
import { SAFEGUARD_LIMITS } from "@/config/constants";
import { enforceRateLimit } from "@/lib/cache/ratelimit";
import { AppError, toErrorResponse } from "@/lib/errors";
import { requireSellerSession } from "@/lib/firebase/session";
import {
  generateTelegramConnectLink,
  getSellerById,
} from "@/modules/sellers/seller.service";

export async function POST(request: Request) {
  try {
    const session = await requireSellerSession();
    await enforceRateLimit(request, SAFEGUARD_LIMITS.SELLER_MUTATION, session.uid);

    const profile = await getSellerById(session.uid, true);
    if (!profile) {
      throw new AppError(
        "VALIDATION_ERROR",
        "Save your Business Name and URL Slug first before connecting Telegram.",
        400
      );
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
