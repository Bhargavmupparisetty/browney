import React from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ShieldAlert } from "lucide-react";
import { env } from "@/config/env";
import { getAdminDb } from "@/lib/firebase/admin";
import { getOptionalSellerSession } from "@/lib/firebase/session";
import type { SellerProfile } from "@/types/domain";
import type { StoreReportRecord } from "@/app/api/admin/reports/route";
import { AdminReportsClient } from "@/components/admin/AdminReportsClient";
import {
  getPlatformBillingConfig,
  listAdminSubscriptionPayments,
} from "@/modules/billing/subscription.service";

export const dynamic = "force-dynamic";

export default async function AdminReportsPage() {
  const session = await getOptionalSellerSession();
  if (!session) {
    redirect("/dashboard");
  }

  const cleanEmail = (session.email || "").trim().toLowerCase();
  const isAdmin =
    session.emailVerified &&
    env.admin.emails.length > 0 &&
    Boolean(cleanEmail) &&
    env.admin.emails.includes(cleanEmail);

  if (!isAdmin) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#FFFFFF] px-4 text-[#111111]">
        <div className="w-full max-w-md rounded-2xl border border-[#E4E4E7] bg-white p-6 text-center">
          <ShieldAlert className="mx-auto mb-3 h-7 w-7 text-[#111111]" />
          <h1 className="text-lg font-semibold tracking-tight">Admin access required</h1>
          <p className="mt-2 text-sm text-[#52525B]">
            Your account ({cleanEmail || "signed-in user"}) is not listed in{" "}
            <code className="rounded bg-[#F4F4F5] px-1.5 py-0.5 text-xs">
              ADMIN_EMAILS
            </code>
            .
          </p>
          <Link
            href="/dashboard"
            className="mt-5 inline-flex items-center justify-center rounded-lg bg-[#111111] px-4 py-2 text-sm font-medium text-white hover:bg-[#27272A]"
          >
            Back to Dashboard
          </Link>
        </div>
      </main>
    );
  }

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

  const initialReports = rawReports.map((r) => {
    const meta = sellerMetaMap.get(r.sellerId);
    return {
      ...r,
      sellerSuspended: meta?.suspended ?? false,
      sellerSuspensionReason: meta?.suspensionReason ?? null,
      sellerAppealMessage: meta?.appealMessage ?? null,
      sellerAppealSubmittedAt: meta?.appealSubmittedAt ?? null,
    };
  });

  const [billingConfig, subscriptionPayments] = await Promise.all([
    getPlatformBillingConfig(),
    listAdminSubscriptionPayments(),
  ]);

  return (
    <AdminReportsClient
      initialReports={initialReports}
      initialBillingConfig={billingConfig}
      initialPayments={subscriptionPayments}
      adminEmail={cleanEmail}
    />
  );
}
