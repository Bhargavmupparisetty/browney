import { NextResponse } from "next/server";
import { SAFEGUARD_LIMITS } from "@/config/constants";
import { enforceRateLimit } from "@/lib/cache/ratelimit";
import { AppError, toErrorResponse } from "@/lib/errors";
import { requireSellerSession } from "@/lib/firebase/session";
import {
  getOrCreateUserProfile,
  removeMergedUserEmail,
  updateSellerUserProfile,
} from "@/modules/sellers/seller.service";

export async function GET() {
  try {
    const session = await requireSellerSession();
    const userProfile = await getOrCreateUserProfile({
      uid: session.uid,
      email: session.email,
      emailVerified: session.emailVerified,
      name: session.name,
      picture: session.picture,
    });

    return NextResponse.json({ ok: true, data: { userProfile } });
  } catch (err) {
    return toErrorResponse(err, "API_USER_PROFILE_GET");
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requireSellerSession();
    await enforceRateLimit(request, SAFEGUARD_LIMITS.SELLER_MUTATION, session.uid);

    const body = await request.json();
    const userProfile = await updateSellerUserProfile({
      uid: session.uid,
      email: session.email,
      emailVerified: session.emailVerified,
      name: session.name,
      picture: session.picture,
      rawInput: body,
    });

    return NextResponse.json({ ok: true, data: { userProfile } });
  } catch (err) {
    return toErrorResponse(err, "API_USER_PROFILE_UPDATE");
  }
}

export async function DELETE(request: Request) {
  try {
    const session = await requireSellerSession();
    await enforceRateLimit(request, SAFEGUARD_LIMITS.SELLER_MUTATION, session.uid);

    const { searchParams } = new URL(request.url);
    const email = searchParams.get("email")?.trim() || "";
    if (!email) {
      throw new AppError("VALIDATION_ERROR", "Missing email to remove.", 400);
    }

    const result = await removeMergedUserEmail({
      uid: session.uid,
      primaryEmail: session.email,
      emailToRemove: email,
    });

    return NextResponse.json({ ok: true, data: result });
  } catch (err) {
    return toErrorResponse(err, "API_USER_PROFILE_REMOVE_EMAIL");
  }
}
