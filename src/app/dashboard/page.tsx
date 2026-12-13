import { redirect } from "next/navigation";
import { isSellerProActive } from "@/config/plans";
import { DashboardClient } from "@/components/dashboard/DashboardClient";
import { getOptionalSellerSession } from "@/lib/firebase/session";
import {
  countPushSubscriptions,
  listStudioSubscribers,
} from "@/lib/notifications/push";
import { ensureTelegramWebhookSynced } from "@/lib/notifications/telegram";
import { computeSellerAnalytics } from "@/modules/analytics/analytics.service";
import { listSellerOrders } from "@/modules/checkout/order.service";
import { listSellerProducts } from "@/modules/products/product.service";
import { listAllSellerQna } from "@/modules/qna/qna.service";
import {
  getOrCreateUserProfile,
  getSellerById,
  getSellerSecrets,
} from "@/modules/sellers/seller.service";
import {
  getLinkedTelegramChats,
  normalizeTelegramPrefs,
} from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function SellerDashboardPage() {
  void ensureTelegramWebhookSynced();

  const session = await getOptionalSellerSession();
  if (!session) {
    redirect("/login");
  }

  const [profile, secrets, userProfile, products, orders, analytics, qna, subscriberCount] =
    await Promise.all([
      getSellerById(session.uid, true),
      getSellerSecrets(session.uid),
      getOrCreateUserProfile({
        uid: session.uid,
        email: session.email,
        emailVerified: session.emailVerified,
        name: session.name,
        picture: session.picture,
      }),
      listSellerProducts(session.uid, { bypassCache: true }),
      listSellerOrders(session.uid),
      computeSellerAnalytics(session.uid),
      listAllSellerQna(session.uid),
      countPushSubscriptions(session.uid).catch(() => 0),
    ]);

  const proActive = isSellerProActive(profile);
  const subscribers = proActive
    ? await listStudioSubscribers(session.uid).catch(() => [])
    : [];

  return (
    <DashboardClient
      sellerEmail={session.email}
      sellerName={userProfile.displayName || session.name}
      sellerPicture={session.picture ?? null}
      initialUserProfile={userProfile}
      initialProfile={profile}
      initialTelegramConnected={getLinkedTelegramChats(secrets).length > 0}
      initialTelegramUsername={getLinkedTelegramChats(secrets)[0]?.username ?? null}
      initialTelegramChats={getLinkedTelegramChats(secrets)}
      initialTelegramPrefs={normalizeTelegramPrefs(secrets?.telegramPrefs)}
      initialVerifiedEmail={secrets?.verifiedEmail ?? null}
      initialProducts={products}
      initialOrders={orders}
      initialAnalytics={analytics}
      initialQna={qna}
      initialSubscriberCount={Math.max(subscriberCount, subscribers.length)}
      initialSubscribers={subscribers}
    />
  );
}
