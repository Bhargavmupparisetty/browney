import { NextResponse } from "next/server";
import { z } from "zod";
import { SAFEGUARD_LIMITS } from "@/config/constants";
import { enforceRateLimit } from "@/lib/cache/ratelimit";
import { cacheDel, cacheKeys } from "@/lib/cache/upstash";
import { AppError, toErrorResponse } from "@/lib/errors";
import { getAdminDb } from "@/lib/firebase/admin";
import { requireSellerSession } from "@/lib/firebase/session";
import type { SellerProfile } from "@/types/domain";

const appealSchema = z.object({
  message: z
    .string()
    .trim()
    .min(10, "Please explain your situation in at least 10 characters.")
    .max(1000, "Keep your appeal under 1,000 characters."),
});

export async function POST(request: Request) {
  try {
    const session = await requireSellerSession();
    await enforceRateLimit(request, SAFEGUARD_LIMITS.SELLER_MUTATION, session.uid);

    const body = appealSchema.parse(await request.json());
    const db = getAdminDb();
    const sellerRef = db.collection("sellers").doc(session.uid);
    const snap = await sellerRef.get();

    if (!snap.exists) {
      throw new AppError("NOT_FOUND", "Storefront not found.", 404);
    }

    const seller = snap.data() as SellerProfile;
    if (!seller.suspended) {
      throw new AppError(
        "INVALID_STATE_TRANSITION",
        "Your store is not currently suspended.",
        409
      );
    }

    const nowIso = new Date().toISOString();
    await sellerRef.update({
      appealMessage: body.message,
      appealSubmittedAt: nowIso,
      updatedAt: nowIso,
    });

    await cacheDel(cacheKeys.sellerProfile(session.uid));

    return NextResponse.json({
      ok: true,
      data: {
        appealMessage: body.message,
        appealSubmittedAt: nowIso,
      },
    });
  } catch (err) {
    return toErrorResponse(err, "API_SELLER_APPEAL_POST");
  }
}
