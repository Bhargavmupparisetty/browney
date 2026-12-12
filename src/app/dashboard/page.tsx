import { redirect } from "next/navigation";
import { DashboardClient } from "@/components/dashboard/DashboardClient";
import { getOptionalSellerSession } from "@/lib/firebase/session";
import { computeSellerAnalytics } from "@/modules/analytics/analytics.service";
import { listSellerOrders } from "@/modules/checkout/order.service";
import { listSellerProducts } from "@/modules/products/product.service";
import { listAllSellerQna } from "@/modules/qna/qna.service";
import {
  getSellerById,
  getSellerSecrets,
} from "@/modules/sellers/seller.service";

export const dynamic = "force-dynamic";

export default async function SellerDashboardPage() {
  const session = await getOptionalSellerSession();
  if (!session) {
    redirect("/login");
  }

  const [profile, secrets, products, orders, analytics, qna] = await Promise.all([
    getSellerById(session.uid, true),
    getSellerSecrets(session.uid),
    listSellerProducts(session.uid, { bypassCache: true }),
    listSellerOrders(session.uid),
    computeSellerAnalytics(session.uid),
    listAllSellerQna(session.uid),
  ]);

  return (
    <DashboardClient
      sellerEmail={session.email}
      sellerName={session.name}
      initialProfile={profile}
      initialTelegramConnected={Boolean(secrets?.telegramChatId)}
      initialTelegramUsername={secrets?.telegramUsername ?? null}
      initialProducts={products}
      initialOrders={orders}
      initialAnalytics={analytics}
      initialQna={qna}
    />
  );
}
