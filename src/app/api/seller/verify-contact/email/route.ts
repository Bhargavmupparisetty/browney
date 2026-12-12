import { NextResponse } from "next/server";
import { z } from "zod";
import { SAFEGUARD_LIMITS } from "@/config/constants";
import { capabilities } from "@/config/env";
import { enforceRateLimit } from "@/lib/cache/ratelimit";
import { AppError, toErrorResponse } from "@/lib/errors";
import { requireSellerSession } from "@/lib/firebase/session";
import {
  getOrCreateUserProfile,
  getSellerById,
  sendSellerEmailOtp,
  verifySellerEmailOtp,
} from "@/modules/sellers/seller.service";

const emailOtpRequestSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("send"),
    email: z.string().trim().toLowerCase().email().max(160),
    businessName: z.string().trim().max(80).optional(),
  }),
  z.object({
    action: z.literal("verify"),
    email: z.string().trim().toLowerCase().email().max(160),
    code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code"),
  }),
]);

export async function POST(request: Request) {
  try {
    const session = await requireSellerSession();
    await enforceRateLimit(request, SAFEGUARD_LIMITS.CONTACT_OTP, session.uid);

    const body = emailOtpRequestSchema.parse(await request.json());

    if (body.action === "send") {
      const userProfile = await getOrCreateUserProfile({
        uid: session.uid,
        email: session.email,
        emailVerified: session.emailVerified,
        name: session.name,
        picture: session.picture,
      });

      const alreadyInProfile = userProfile.mergedEmails.some(
        (entry) => entry.email.toLowerCase() === body.email
      );
      if (alreadyInProfile) {
        return NextResponse.json({
          ok: true,
          data: {
            alreadyVerified: true,
            email: body.email,
            mergedEmails: userProfile.mergedEmails,
          },
        });
      }

      if (!capabilities.hasEmail()) {
        throw new AppError(
          "INTERNAL_ERROR",
          "Email OTP is not configured yet. Add BREVO_API_KEY or RESEND_API_KEY in .env.local.",
          503
        );
      }

      const existing = await getSellerById(session.uid, true);
      await sendSellerEmailOtp({
        sellerId: session.uid,
        ownerEmail: session.email,
        contactEmail: body.email,
        businessName:
          body.businessName || existing?.businessName || userProfile.displayName,
      });

      return NextResponse.json({
        ok: true,
        data: { sent: true, email: body.email },
      });
    }

    const result = await verifySellerEmailOtp({
      sellerId: session.uid,
      contactEmail: body.email,
      code: body.code,
      ownerEmail: session.email,
      ownerEmailVerified: session.emailVerified,
      ownerName: session.name,
    });

    return NextResponse.json({
      ok: true,
      data: result,
    });
  } catch (err) {
    return toErrorResponse(err, "API_VERIFY_EMAIL_OTP");
  }
}
