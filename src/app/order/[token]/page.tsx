import { notFound } from "next/navigation";
import { LiveOrderReceiptClient } from "@/components/storefront/LiveOrderReceiptClient";
import { capabilities } from "@/config/env";
import { getPublicOrderReceiptByToken } from "@/modules/checkout/order.service";

export const dynamic = "force-dynamic";

export default async function OrderReceiptPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  if (!capabilities.hasFirebaseAdmin()) {
    notFound();
  }

  const receipt = await getPublicOrderReceiptByToken(token);
  if (!receipt) {
    notFound();
  }

  return (
    <LiveOrderReceiptClient orderToken={token} initialReceipt={receipt} />
  );
}
