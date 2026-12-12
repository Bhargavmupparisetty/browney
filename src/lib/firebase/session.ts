import { cookies } from "next/headers";
import { SESSION_COOKIE_NAME } from "@/config/constants";
import { capabilities } from "@/config/env";
import { AppError } from "@/lib/errors";
import { getAdminAuth } from "@/lib/firebase/admin";
import { logger } from "@/lib/logger";

export interface AuthenticatedSeller {
  uid: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture?: string;
}

/**
 * Verifies the HttpOnly Firebase session cookie and returns the authenticated seller identity.
 * Never trusts client-provided `sellerId` in payloads — tenant identity always comes from here.
 */
export async function getOptionalSellerSession(): Promise<AuthenticatedSeller | null> {
  if (!capabilities.hasFirebaseAdmin()) {
    return null;
  }

  try {
    const cookieStore = await cookies();
    const rawCookie = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    if (!rawCookie) return null;

    const adminAuth = getAdminAuth();
    const decoded = await adminAuth.verifySessionCookie(rawCookie, true);

    return {
      uid: decoded.uid,
      email: decoded.email || "",
      emailVerified: Boolean(decoded.email_verified),
      name: decoded.name || decoded.email?.split("@")[0] || "Seller",
      picture: decoded.picture,
    };
  } catch (err) {
    logger.warn("AUTH_SESSION", "Invalid or expired seller session cookie", {
      reason: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

export async function requireSellerSession(): Promise<AuthenticatedSeller> {
  const seller = await getOptionalSellerSession();
  if (!seller) {
    throw new AppError(
      "UNAUTHORIZED",
      "Please sign in with Google to access your Gloombook Seller Studio.",
      401
    );
  }
  return seller;
}
