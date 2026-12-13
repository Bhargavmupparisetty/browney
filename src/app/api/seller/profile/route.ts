import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { SAFEGUARD_LIMITS } from "@/config/constants";
import { enforceRateLimit } from "@/lib/cache/ratelimit";
import { toErrorResponse } from "@/lib/errors";
import { requireSellerSession } from "@/lib/firebase/session";
import {
  getSellerById,
  getSellerSecrets,
  updateSellerLogo,
  upsertSellerProfile,
} from "@/modules/sellers/seller.service";

export async function GET() {
  try {
    const session = await requireSellerSession();
    const [profile, secrets] = await Promise.all([
      getSellerById(session.uid, true),
      getSellerSecrets(session.uid),
    ]);

    return NextResponse.json({
      ok: true,
      data: {
        profile,
        telegramConnected: Boolean(secrets?.telegramChatId),
        telegramUsername: secrets?.telegramUsername ?? null,
      },
    });
  } catch (err) {
    return toErrorResponse(err, "API_SELLER_PROFILE_GET");
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireSellerSession();
    await enforceRateLimit(request, SAFEGUARD_LIMITS.SELLER_MUTATION, session.uid);

    const payload = await request.json();
    const profile = await upsertSellerProfile(
      session.uid,
      session.email,
      payload,
      session.emailVerified
    );

    revalidatePath("/");
    revalidatePath(`/gloombook/${profile.slug}`);

    return NextResponse.json({
      ok: true,
      data: { profile },
    });
  } catch (err) {
    return toErrorResponse(err, "API_SELLER_PROFILE_UPSERT");
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requireSellerSession();
    await enforceRateLimit(request, SAFEGUARD_LIMITS.SELLER_MUTATION, session.uid);

    const payload = (await request.json()) as { logoUrl?: string | null };
    const profile = await updateSellerLogo(session.uid, payload?.logoUrl ?? "");

    revalidatePath("/");
    if (profile?.slug) {
      revalidatePath(`/gloombook/${profile.slug}`);
    }

    return NextResponse.json({
      ok: true,
      data: { profile },
    });
  } catch (err) {
    return toErrorResponse(err, "API_SELLER_PROFILE_LOGO_PATCH");
  }
}
