import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { SAFEGUARD_LIMITS } from "@/config/constants";
import { enforceRateLimit } from "@/lib/cache/ratelimit";
import { AppError, toErrorResponse } from "@/lib/errors";
import { getAdminDb } from "@/lib/firebase/admin";
import { logger } from "@/lib/logger";
import { getSellerById } from "@/modules/sellers/seller.service";
import { reportStoreInputSchema } from "@/types/domain";

export async function POST(request: Request) {
  try {
    await enforceRateLimit(request, SAFEGUARD_LIMITS.REPORT_CREATE);

    const body = await request.json();
    const input = reportStoreInputSchema.parse(body);

    const seller = await getSellerById(input.sellerId);
    if (!seller) {
      throw new AppError("NOT_FOUND", "Storefront not found.", 404);
    }

    const reportId = randomUUID();
    const nowIso = new Date().toISOString();
    const db = getAdminDb();

    await db.collection("store_reports").doc(reportId).set({
      id: reportId,
      sellerId: seller.id,
      sellerSlug: seller.slug,
      businessName: seller.businessName,
      reason: input.reason,
      ...(input.reporterEmail ? { reporterEmail: input.reporterEmail } : {}),
      ...(input.orderRef ? { orderRef: input.orderRef } : {}),
      details: input.details,
      status: "OPEN",
      createdAt: nowIso,
    });

    logger.warn("STORE_REPORT", "Storefront abuse report submitted", {
      reportId,
      sellerId: seller.id,
      sellerSlug: seller.slug,
      reason: input.reason,
    });

    return NextResponse.json(
      { ok: true, data: { reportId } },
      { status: 201 }
    );
  } catch (err) {
    return toErrorResponse(err, "API_REPORT_STORE");
  }
}
