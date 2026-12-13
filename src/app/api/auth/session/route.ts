import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import {
  SAFEGUARD_LIMITS,
  SESSION_COOKIE_NAME,
  SESSION_MAX_AGE_SECONDS,
} from "@/config/constants";
import { enforceRateLimit } from "@/lib/cache/ratelimit";
import { toErrorResponse } from "@/lib/errors";
import { getAdminAuth, getAdminDb } from "@/lib/firebase/admin";

const sessionBodySchema = z.object({
  idToken: z.string().min(20, "Invalid Google authentication token"),
  consentAccepted: z.boolean().optional(),
  consentPolicyVersion: z.string().trim().max(40).optional(),
});

export async function POST(request: Request) {
  try {
    await enforceRateLimit(request, SAFEGUARD_LIMITS.AUTH_SESSION);
    const body = sessionBodySchema.parse(await request.json());

    const adminAuth = getAdminAuth();
    // Verify ID token & mint a 7-day HttpOnly Firebase session cookie
    const decoded = await adminAuth.verifyIdToken(body.idToken, true);
    const sessionCookie = await adminAuth.createSessionCookie(body.idToken, {
      expiresIn: SESSION_MAX_AGE_SECONDS * 1000,
    });

    // Persist explicit Privacy Policy & Terms consent (yes/no + timestamp + version) in Firestore
    if (typeof body.consentAccepted === "boolean") {
      try {
        const db = getAdminDb();
        const nowIso = new Date().toISOString();
        const userRef = db.collection("user_profiles").doc(decoded.uid);
        await userRef.set(
          {
            uid: decoded.uid,
            primaryEmail: (decoded.email || "").trim().toLowerCase(),
            ...(decoded.name ? { displayName: decoded.name } : {}),
            consentAccepted: body.consentAccepted,
            consentAcceptedAt: body.consentAccepted ? nowIso : null,
            consentPolicyVersion: body.consentPolicyVersion || "2026-12-v1",
            updatedAt: nowIso,
          },
          { merge: true }
        );
      } catch {
        // Non-fatal if Firestore is temporarily unreachable during session creation
      }
    }

    const cookieStore = await cookies();
    cookieStore.set(SESSION_COOKIE_NAME, sessionCookie, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_MAX_AGE_SECONDS,
    });

    return NextResponse.json({
      ok: true,
      data: {
        uid: decoded.uid,
        email: decoded.email || "",
        name: decoded.name || "",
        consentAccepted: body.consentAccepted ?? null,
      },
    });
  } catch (err) {
    return toErrorResponse(err, "API_AUTH_SESSION");
  }
}

export async function DELETE() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
  return NextResponse.json({ ok: true });
}
