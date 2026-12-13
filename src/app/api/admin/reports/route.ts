import { NextResponse } from "next/server";
import { z } from "zod";
import { env } from "@/config/env";
import { cacheDel, cacheKeys } from "@/lib/cache/upstash";
import { AppError, toErrorResponse } from "@/lib/errors";
import { getAdminDb } from "@/lib/firebase/admin";
import { requireSellerSession } from "@/lib/firebase/session";
import type { SellerProfile } from "@/types/domain";

export interface StoreReportRecord {
  id: string;
  sellerId: string;
  sellerSlug: string;
  businessName: string;
  reason: string;
  reporterEmail?: string;
  orderRef?: string;
  details: string;
  status: "OPEN" | "RESOLVED" | "DISMISSED";
  createdAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
  sellerSuspended?: boolean;
  sellerSuspensionReason?: string | null;
  sellerAppealMessage?: string | null;
  sellerAppealSubmittedAt?: string | null;
}

function assertAdminEmail(session: { email?: string; emailVerified?: boolean }) {
  const clean = (session.email || "").trim().toLowerCase();
  if (
    !session.emailVerified ||
    env.admin.emails.length === 0 ||
    !clean ||
    !env.admin.emails.includes(clean)
  ) {
    throw new AppError(
      "FORBIDDEN",
      "Admin access required. Configure ADMIN_EMAILS to allow your account.",
      403
    );
  }
  return clean;
}

const patchReportSchema = z.object({
  reportId: z.string().uuid(),
  action: z.enum(["RESOLVE", "DISMISS", "SUSPEND_STORE", "RESTORE_STORE"]),
  suspensionReason: z.string().trim().max(300).optional(),
});

export async function GET() {
  try {
    const session = await requireSellerSession();
    assertAdminEmail(session);

    const db = getAdminDb();
    const snap = await db
      .collection("store_reports")
      .orderBy("createdAt", "desc")
      .limit(200)
      .get();

    const rawReports = snap.docs.map((d) => d.data() as StoreReportRecord);
    const uniqueSellerIds = Array.from(new Set(rawReports.map((r) => r.sellerId)));

    const sellerMetaMap = new Map<
      string,
      {
        suspended: boolean;
        suspensionReason: string | null;
        appealMessage: string | null;
        appealSubmittedAt: string | null;
      }
    >();
    await Promise.all(
      uniqueSellerIds.map(async (sellerId) => {
        const sSnap = await db.collection("sellers").doc(sellerId).get();
        if (sSnap.exists) {
          const s = sSnap.data() as SellerProfile;
          sellerMetaMap.set(sellerId, {
            suspended: Boolean(s.suspended),
            suspensionReason: s.suspensionReason ?? null,
            appealMessage: s.appealMessage ?? null,
            appealSubmittedAt: s.appealSubmittedAt ?? null,
          });
        }
      })
    );

    const reports = rawReports.map((r) => {
      const meta = sellerMetaMap.get(r.sellerId);
      return {
        ...r,
        sellerSuspended: meta?.suspended ?? false,
        sellerSuspensionReason: meta?.suspensionReason ?? null,
        sellerAppealMessage: meta?.appealMessage ?? null,
        sellerAppealSubmittedAt: meta?.appealSubmittedAt ?? null,
      };
    });

    return NextResponse.json({ ok: true, data: { reports } });
  } catch (err) {
    return toErrorResponse(err, "API_ADMIN_REPORTS_GET");
  }
}

export async function PATCH(request: Request) {
  try {
    const session = await requireSellerSession();
    const adminEmail = assertAdminEmail(session);

    const body = patchReportSchema.parse(await request.json());
    const db = getAdminDb();
    const reportRef = db.collection("store_reports").doc(body.reportId);
    const reportSnap = await reportRef.get();

    if (!reportSnap.exists) {
      throw new AppError("NOT_FOUND", "Report not found.", 404);
    }

    const report = reportSnap.data() as StoreReportRecord;
    const nowIso = new Date().toISOString();

    if (body.action === "RESOLVE" || body.action === "DISMISS") {
      const nextStatus = body.action === "RESOLVE" ? "RESOLVED" : "DISMISSED";
      const [, sellerSnap] = await Promise.all([
        reportRef.update({
          status: nextStatus,
          resolvedAt: nowIso,
          resolvedBy: adminEmail,
        }),
        db.collection("sellers").doc(report.sellerId).get(),
      ]);
      const currentSeller = sellerSnap.exists
        ? (sellerSnap.data() as SellerProfile)
        : null;

      return NextResponse.json({
        ok: true,
        data: {
          reportId: body.reportId,
          status: nextStatus,
          sellerSuspended: Boolean(currentSeller?.suspended),
          sellerSuspensionReason: currentSeller?.suspensionReason ?? null,
        },
      });
    }

    const nextSuspended = body.action === "SUSPEND_STORE";
    const sellerRef = db.collection("sellers").doc(report.sellerId);
    const sellerSnap = await sellerRef.get();
    if (!sellerSnap.exists) {
      throw new AppError("NOT_FOUND", "Storefront not found.", 404);
    }
    const seller = sellerSnap.data() as SellerProfile;

    const nextSuspensionReason = nextSuspended
      ? body.suspensionReason?.trim() || null
      : null;

    await Promise.all([
      sellerRef.update({
        suspended: nextSuspended,
        suspensionReason: nextSuspensionReason,
        ...(nextSuspended
          ? {}
          : { appealMessage: null, appealSubmittedAt: null }),
        updatedAt: nowIso,
      }),
      reportRef.update({
        status: nextSuspended ? "RESOLVED" : report.status,
        resolvedAt: nowIso,
        resolvedBy: adminEmail,
      }),
    ]);

    await cacheDel(
      cacheKeys.sellerProfile(report.sellerId),
      cacheKeys.slugLookup(seller.slug),
      cacheKeys.slugLookup(report.sellerSlug)
    );

    return NextResponse.json({
      ok: true,
      data: {
        reportId: body.reportId,
        status: nextSuspended ? "RESOLVED" : report.status,
        sellerSuspended: nextSuspended,
        sellerSuspensionReason: nextSuspensionReason,
      },
    });
  } catch (err) {
    return toErrorResponse(err, "API_ADMIN_REPORTS_PATCH");
  }
}
