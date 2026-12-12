"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowUpRightFromSquare,
  faBoxesStacked,
  faCalendarDay,
  faChartLine,
  faCircleCheck,
  faCircleNotch,
  faCircleXmark,
  faClock,
  faCloudArrowUp,
  faComments,
  faDownload,
  faIndianRupeeSign,
  faPaperPlane,
  faPlus,
  faRightFromBracket,
  faSliders,
} from "@fortawesome/free-solid-svg-icons";
import { faTelegram } from "@fortawesome/free-brands-svg-icons";
import { TopAmbientAurora } from "@/components/ui/BrandIcons";
import { signOutFirebaseClient } from "@/lib/firebase/client";
import { uploadImageToR2 } from "@/lib/storage/image-webp";
import { formatInr, formatIstDateTime } from "@/lib/time";
import type {
  Order,
  Product,
  ProductQnA,
  SellerAnalyticsSummary,
  SellerProfile,
} from "@/types/domain";

type OrderWithSignedUrl = Order & { signedScreenshotUrl: string | null };

interface DashboardClientProps {
  sellerEmail: string;
  sellerName: string;
  initialProfile: SellerProfile | null;
  initialTelegramConnected: boolean;
  initialTelegramUsername: string | null;
  initialProducts: Product[];
  initialOrders: OrderWithSignedUrl[];
  initialAnalytics: SellerAnalyticsSummary;
  initialQna: ProductQnA[];
}

export function DashboardClient({
  sellerEmail,
  sellerName,
  initialProfile,
  initialTelegramConnected,
  initialTelegramUsername,
  initialProducts,
  initialOrders,
  initialAnalytics,
  initialQna,
}: DashboardClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<
    "settings" | "products" | "orders" | "qna"
  >(initialProfile ? "orders" : "settings");

  const [profile, setProfile] = useState<SellerProfile | null>(initialProfile);
  const [telegramConnected] = useState(initialTelegramConnected);
  const [telegramUsername] = useState(initialTelegramUsername);
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [orders, setOrders] = useState<OrderWithSignedUrl[]>(initialOrders);
  const [analytics, setAnalytics] =
    useState<SellerAnalyticsSummary>(initialAnalytics);
  const [qnaList, setQnaList] = useState<ProductQnA[]>(initialQna);

  const [bannerMsg, setBannerMsg] = useState<{
    tone: "ok" | "err";
    text: string;
  } | null>(null);

  // --- Profile Settings Form State ---
  const [businessName, setBusinessName] = useState(
    initialProfile?.businessName || sellerName || ""
  );
  const [slug, setSlug] = useState(initialProfile?.slug || "");
  const [bio, setBio] = useState(initialProfile?.bio || "");
  const [goals, setGoals] = useState(initialProfile?.goals || "");
  const [instagram, setInstagram] = useState(
    initialProfile?.socialLinks?.instagram || ""
  );
  const [website, setWebsite] = useState(
    initialProfile?.socialLinks?.website || ""
  );
  const [upiId, setUpiId] = useState(initialProfile?.upiId || "");
  const [upiQrUrl, setUpiQrUrl] = useState(initialProfile?.upiQrUrl || "");
  const [uploadingQr, setUploadingQr] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [connectingTg, setConnectingTg] = useState(false);
  const [generatedTgLink, setGeneratedTgLink] = useState<string | null>(null);

  // --- Product Form State ---
  const [prodTitle, setProdTitle] = useState("");
  const [prodDesc, setProdDesc] = useState("");
  const [prodPrice, setProdPrice] = useState("");
  const [prodType, setProdType] = useState<"PHYSICAL" | "DIGITAL">("PHYSICAL");
  const [prodStockMode, setProdStockMode] = useState<"FINITE" | "UNLIMITED">(
    "FINITE"
  );
  const [prodStockCount, setProdStockCount] = useState("1");
  const [prodImageUrl, setProdImageUrl] = useState("");
  const [uploadingProdImg, setUploadingProdImg] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);

  // --- Order Filter & Processing State ---
  const [orderFilter, setOrderFilter] = useState<
    "ALL" | "PENDING" | "CONFIRMED" | "REJECTED"
  >("ALL");
  const [processingOrderId, setProcessingOrderId] = useState<string | null>(
    null
  );

  // --- Q&A Reply State ---
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [savingQnaId, setSavingQnaId] = useState<string | null>(null);

  async function handleSignOut() {
    await signOutFirebaseClient();
    await fetch("/api/auth/session", { method: "DELETE" });
    router.push("/login");
    router.refresh();
  }

  async function handleQrFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingQr(true);
    setBannerMsg(null);

    try {
      const { publicUrl } = await uploadImageToR2({
        file,
        scope: "seller_upi",
      });
      if (publicUrl) {
        setUpiQrUrl(publicUrl);
        setBannerMsg({
          tone: "ok",
          text: "UPI QR uploaded to Cloudflare R2. Click Save Settings to publish.",
        });
      }
    } catch (err) {
      setBannerMsg({
        tone: "err",
        text: err instanceof Error ? err.message : "QR upload failed.",
      });
    } finally {
      setUploadingQr(false);
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    setBannerMsg(null);

    try {
      const res = await fetch("/api/seller/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName,
          slug: slug.toLowerCase().trim(),
          bio,
          goals,
          socialLinks: { instagram, website },
          upiId,
          upiQrUrl,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message || "Failed to save profile.");
      }

      setProfile(json.data.profile);
      setSlug(json.data.profile.slug);
      setBannerMsg({
        tone: "ok",
        text: `Storefront published at /gloombook/${json.data.profile.slug}`,
      });
    } catch (err) {
      setBannerMsg({
        tone: "err",
        text: err instanceof Error ? err.message : "Failed to save settings.",
      });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleConnectTelegram() {
    setConnectingTg(true);
    setBannerMsg(null);

    try {
      const res = await fetch("/api/seller/telegram-link", { method: "POST" });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message || "Could not create Telegram link.");
      }

      setGeneratedTgLink(json.data.deepLink);
      window.open(json.data.deepLink, "_blank", "noopener,noreferrer");
    } catch (err) {
      setBannerMsg({
        tone: "err",
        text: err instanceof Error ? err.message : "Telegram link error.",
      });
    } finally {
      setConnectingTg(false);
    }
  }

  async function handleProductImgUpload(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingProdImg(true);
    setBannerMsg(null);

    try {
      const { publicUrl } = await uploadImageToR2({
        file,
        scope: "seller_product",
      });
      if (publicUrl) {
        setProdImageUrl(publicUrl);
      }
    } catch (err) {
      setBannerMsg({
        tone: "err",
        text: err instanceof Error ? err.message : "Product photo upload failed.",
      });
    } finally {
      setUploadingProdImg(false);
    }
  }

  async function handleCreateProduct(e: React.FormEvent) {
    e.preventDefault();
    setSavingProduct(true);
    setBannerMsg(null);

    try {
      const res = await fetch("/api/seller/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: prodTitle,
          description: prodDesc,
          priceInr: Number(prodPrice),
          imageUrl: prodImageUrl,
          productType: prodType,
          inStock: true,
          stockCount:
            prodStockMode === "UNLIMITED" ? null : Number(prodStockCount),
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message || "Failed to add product.");
      }

      setProducts([json.data.product, ...products]);
      setProdTitle("");
      setProdDesc("");
      setProdPrice("");
      setProdImageUrl("");
      setProdStockCount("1");
      setBannerMsg({
        tone: "ok",
        text: `"${json.data.product.title}" published to your storefront.`,
      });
    } catch (err) {
      setBannerMsg({
        tone: "err",
        text: err instanceof Error ? err.message : "Could not create product.",
      });
    } finally {
      setSavingProduct(false);
    }
  }

  async function handleToggleProductStock(productId: string) {
    try {
      const res = await fetch(`/api/seller/products/${productId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "toggle_stock" }),
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        setProducts((prev) =>
          prev.map((p) => (p.id === productId ? json.data.product : p))
        );
      }
    } catch {
      // Non-fatal UI error
    }
  }

  async function handleVerifyOrder(
    orderId: string,
    nextStatus: "CONFIRMED" | "REJECTED"
  ) {
    setProcessingOrderId(orderId);
    setBannerMsg(null);

    try {
      const res = await fetch("/api/seller/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, nextStatus }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message || "Could not update order.");
      }

      const refreshRes = await fetch("/api/seller/orders");
      const refreshJson = await refreshRes.json();
      if (refreshRes.ok && refreshJson.ok) {
        setOrders(refreshJson.data.orders);
        setAnalytics(refreshJson.data.analytics);
      }

      setBannerMsg({
        tone: "ok",
        text:
          nextStatus === "CONFIRMED"
            ? "Payment confirmed & Verified Review email sent to buyer."
            : "Order marked Not Received & reserved inventory restored.",
      });
    } catch (err) {
      setBannerMsg({
        tone: "err",
        text: err instanceof Error ? err.message : "Failed to update order.",
      });
    } finally {
      setProcessingOrderId(null);
    }
  }

  async function handleSaveQnaAnswer(qnaId: string, publishNow: boolean) {
    const answerText = replyDrafts[qnaId];
    setSavingQnaId(qnaId);
    setBannerMsg(null);

    try {
      const res = await fetch("/api/seller/qna", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          qnaId,
          ...(answerText ? { answer: answerText } : {}),
          isPublic: publishNow,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message || "Could not update Q&A.");
      }
      setQnaList((prev) =>
        prev.map((q) => (q.id === qnaId ? json.data.qna : q))
      );
      setBannerMsg({
        tone: "ok",
        text: publishNow
          ? "Answer emailed & published to your storefront FAQ."
          : "Q&A updated.",
      });
    } catch (err) {
      setBannerMsg({
        tone: "err",
        text: err instanceof Error ? err.message : "Q&A update failed.",
      });
    } finally {
      setSavingQnaId(null);
    }
  }

  const filteredOrders =
    orderFilter === "ALL"
      ? orders
      : orders.filter((o) => o.status === orderFilter);

  return (
    <div className="relative isolate min-h-screen overflow-hidden bg-white text-[#0F172A]">
      <TopAmbientAurora />

      <div className="mx-auto max-w-6xl px-6 py-8 sm:px-8 sm:py-12">
        {/* Clean Modern Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200/80 pb-6">
          <div>
            <p className="text-xs font-medium text-[#64748B]">
              Gloombook Seller Studio
            </p>
            <h1 className="font-display-brief mt-1 text-3xl font-bold text-[#0F172A] sm:text-4xl">
              {profile?.businessName || "Configure Your Storefront"}
            </h1>
            <p className="mt-1 text-xs text-[#475569]">
              Signed in as <strong>{sellerEmail}</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {profile && (
              <Link
                href={`/gloombook/${profile.slug}`}
                target="_blank"
                className="group inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200/90 bg-white px-3.5 text-xs font-medium text-[#0F172A] shadow-2xs transition-all hover:border-slate-300 hover:bg-slate-50"
              >
                <span>/gloombook/{profile.slug}</span>
                <FontAwesomeIcon
                  icon={faArrowUpRightFromSquare}
                  className="h-3 w-3 text-[#475569] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                />
              </Link>
            )}
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-[#475569] transition-colors hover:bg-slate-50 hover:text-[#0F172A]"
            >
              <FontAwesomeIcon icon={faRightFromBracket} className="h-3.5 w-3.5" />
              Sign Out
            </button>
          </div>
        </header>

        {/* Apple-Style Soft Segmented Navigation with FontAwesome Icons */}
        <nav className="mt-6 inline-flex flex-wrap gap-1 rounded-2xl bg-[#F5F5F7] p-1.5">
          {[
            {
              id: "orders" as const,
              icon: faChartLine,
              label: `Orders & Analytics (${analytics.pendingOrdersCount} Pending)`,
            },
            {
              id: "products" as const,
              icon: faBoxesStacked,
              label: `Products (${products.length})`,
            },
            {
              id: "qna" as const,
              icon: faComments,
              label: `Questions (${qnaList.length})`,
            },
            {
              id: "settings" as const,
              icon: faSliders,
              label: "Settings & Telegram",
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-medium transition-all ${
                activeTab === tab.id
                  ? "bg-white text-[#0F172A] shadow-xs"
                  : "text-[#475569] hover:text-[#0F172A]"
              }`}
            >
              <FontAwesomeIcon icon={tab.icon} className="h-3.5 w-3.5" />
              <span>{tab.label}</span>
            </button>
          ))}
        </nav>

        {bannerMsg && (
          <div
            className={`mt-5 rounded-xl border px-4 py-3 text-xs ${
              bannerMsg.tone === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-red-200 bg-red-50 text-red-900"
            }`}
          >
            {bannerMsg.text}
          </div>
        )}

        {/* ===================================================================
            TAB 1: ORDERS, MONEY TRACING & IST ANALYTICS
            =================================================================== */}
        {activeTab === "orders" && (
          <div className="space-y-8 py-8">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div className="group rounded-2xl border border-slate-200/80 bg-[#FAFAFC] p-5 transition-all duration-300 hover:-translate-y-0.5 hover:bg-white hover:shadow-md">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-[#64748B]">
                    Today Confirmed (IST)
                  </p>
                  <FontAwesomeIcon
                    icon={faCalendarDay}
                    className="h-4 w-4 text-sky-600 transition-transform duration-300 group-hover:scale-125"
                  />
                </div>
                <p className="font-mono-tabular mt-2 text-2xl font-bold text-[#0F172A]">
                  {formatInr(analytics.todayRevenueInr)}
                </p>
                <p className="mt-1 text-xs text-[#475569]">
                  {analytics.todayConfirmedCount} verified orders today
                </p>
              </div>

              <div className="group rounded-2xl border border-slate-200/80 bg-[#FAFAFC] p-5 transition-all duration-300 hover:-translate-y-0.5 hover:bg-white hover:shadow-md">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-[#64748B]">
                    This Month (IST)
                  </p>
                  <FontAwesomeIcon
                    icon={faChartLine}
                    className="h-4 w-4 text-emerald-600 transition-transform duration-300 group-hover:scale-125"
                  />
                </div>
                <p className="font-mono-tabular mt-2 text-2xl font-bold text-emerald-700">
                  {formatInr(analytics.monthRevenueInr)}
                </p>
                <p className="mt-1 text-xs text-[#475569]">
                  {analytics.monthConfirmedCount} orders
                  {analytics.momGrowthPercent !== null &&
                    ` · ${analytics.momGrowthPercent >= 0 ? "+" : ""}${analytics.momGrowthPercent}% MoM`}
                </p>
              </div>

              <div className="group rounded-2xl border border-amber-200/70 bg-amber-50/40 p-5 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-amber-900/80">
                    Pending Verification
                  </p>
                  <FontAwesomeIcon
                    icon={faClock}
                    className="h-4 w-4 text-amber-600 transition-transform duration-300 group-hover:scale-125"
                  />
                </div>
                <p className="font-mono-tabular mt-2 text-2xl font-bold text-amber-900">
                  {formatInr(analytics.pendingPipelineInr)}
                </p>
                <p className="mt-1 text-xs text-amber-900/70">
                  {analytics.pendingOrdersCount} awaiting your bank UTR check
                </p>
              </div>

              <div className="group rounded-2xl border border-slate-200/80 bg-[#FAFAFC] p-5 transition-all duration-300 hover:-translate-y-0.5 hover:bg-white hover:shadow-md">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium text-[#64748B]">
                    Lifetime Confirmed
                  </p>
                  <FontAwesomeIcon
                    icon={faIndianRupeeSign}
                    className="h-4 w-4 text-indigo-600 transition-transform duration-300 group-hover:scale-125"
                  />
                </div>
                <p className="font-mono-tabular mt-2 text-2xl font-bold text-[#0F172A]">
                  {formatInr(analytics.lifetimeRevenueInr)}
                </p>
                <p className="mt-1 text-xs text-[#475569]">
                  AOV {formatInr(analytics.averageOrderValueInr)} ·{" "}
                  {analytics.lifetimeConfirmedCount} confirmed
                </p>
              </div>
            </div>

            {analytics.topProducts.length > 0 && (
              <div className="rounded-2xl border border-slate-200/80 bg-white p-6">
                <h2 className="font-display-brief text-lg font-bold text-[#0F172A]">
                  Top Products by Confirmed Revenue
                </h2>
                <div className="mt-3 divide-y divide-slate-100 text-sm">
                  {analytics.topProducts.map((tp, idx) => (
                    <div
                      key={tp.productId}
                      className="flex items-center justify-between py-2.5"
                    >
                      <span>
                        <span className="font-mono-tabular mr-2 text-xs text-[#64748B]">
                          #{idx + 1}
                        </span>
                        <strong className="font-medium text-[#0F172A]">
                          {tp.title}
                        </strong>
                      </span>
                      <span className="font-mono-tabular text-xs text-[#475569]">
                        <strong className="text-[#0F172A]">
                          {formatInr(tp.revenueInr)}
                        </strong>{" "}
                        ({tp.unitsSold} sold)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Order Filter + CSV Export */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex flex-wrap gap-1 rounded-xl bg-[#F5F5F7] p-1">
                {(["ALL", "PENDING", "CONFIRMED", "REJECTED"] as const).map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setOrderFilter(st)}
                      className={`rounded-lg px-3.5 py-1.5 text-xs font-medium transition-all ${
                        orderFilter === st
                          ? "bg-white text-[#0F172A] shadow-2xs"
                          : "text-[#475569] hover:text-[#0F172A]"
                      }`}
                    >
                      {st.charAt(0) + st.slice(1).toLowerCase()}
                    </button>
                  )
                )}
              </div>

              <a
                href="/api/seller/orders?format=csv"
                className="inline-flex h-9 items-center gap-2 rounded-lg bg-[#F5F5F7] px-3.5 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#E8E8ED]"
              >
                <FontAwesomeIcon icon={faDownload} className="h-3.5 w-3.5" />
                Export CSV Ledger
              </a>
            </div>

            {filteredOrders.length === 0 ? (
              <div className="rounded-2xl border border-slate-200/80 bg-[#FAFAFC] p-10 text-center text-sm text-[#475569]">
                No orders matching this filter yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-200/80 overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
                {filteredOrders.map((order) => (
                  <div
                    key={order.id}
                    className="flex flex-col justify-between gap-4 p-5 transition-colors hover:bg-[#FAFAFC] lg:flex-row lg:items-center"
                  >
                    <div className="space-y-1 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-tabular text-xs font-medium text-[#64748B]">
                          #{order.id.slice(0, 8).toUpperCase()}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                            order.status === "CONFIRMED"
                              ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20"
                              : order.status === "PENDING"
                                ? "bg-amber-50 text-amber-800 ring-1 ring-amber-600/20"
                                : "bg-red-50 text-red-700 ring-1 ring-red-600/20"
                          }`}
                        >
                          {order.status}
                        </span>
                        <span className="font-semibold text-[#0F172A]">
                          {order.productTitle}
                        </span>
                        <span className="font-mono-tabular font-bold text-[#0F172A]">
                          {formatInr(order.amountInr)}
                        </span>
                      </div>

                      <p className="text-xs text-[#475569]">
                        UTR:{" "}
                        <code className="font-mono-tabular font-semibold text-[#0F172A]">
                          {order.utrNumber}
                        </code>{" "}
                        · Buyer: <strong>{order.buyerName}</strong> (
                        {order.buyerPhone}, {order.buyerEmail})
                      </p>

                      {order.shippingAddress && (
                        <p className="text-xs text-[#475569]">
                          Deliver to: {order.shippingAddress.line1},{" "}
                          {order.shippingAddress.city},{" "}
                          {order.shippingAddress.state} -{" "}
                          <span className="font-mono-tabular font-medium text-[#0F172A]">
                            {order.shippingAddress.pincode}
                          </span>
                        </p>
                      )}

                      <p className="font-mono-tabular text-[11px] text-[#64748B]">
                        Submitted: {formatIstDateTime(order.createdAt)} IST
                        {order.confirmedAt &&
                          ` · Confirmed: ${formatIstDateTime(order.confirmedAt)} IST`}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {order.signedScreenshotUrl && (
                        <a
                          href={order.signedScreenshotUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#F5F5F7] px-3 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#E8E8ED]"
                        >
                          Screenshot
                          <FontAwesomeIcon
                            icon={faArrowUpRightFromSquare}
                            className="h-3 w-3"
                          />
                        </a>
                      )}

                      {order.status === "PENDING" && (
                        <>
                          <button
                            type="button"
                            disabled={processingOrderId === order.id}
                            onClick={() =>
                              handleVerifyOrder(order.id, "CONFIRMED")
                            }
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F172A] px-3.5 text-xs font-medium text-white transition-all hover:bg-[#1E293B] disabled:opacity-50"
                          >
                            <FontAwesomeIcon
                              icon={faCircleCheck}
                              className="h-3.5 w-3.5 text-emerald-400"
                            />
                            Confirm Payment
                          </button>
                          <button
                            type="button"
                            disabled={processingOrderId === order.id}
                            onClick={() =>
                              handleVerifyOrder(order.id, "REJECTED")
                            }
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-3 text-xs font-medium text-red-800 transition-colors hover:bg-red-100 disabled:opacity-50"
                          >
                            <FontAwesomeIcon
                              icon={faCircleXmark}
                              className="h-3.5 w-3.5"
                            />
                            Not Received
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* ===================================================================
            TAB 2: PRODUCT CATALOG & INVENTORY
            =================================================================== */}
        {activeTab === "products" && (
          <div className="grid grid-cols-1 gap-8 py-8 lg:grid-cols-12">
            <form
              onSubmit={handleCreateProduct}
              className="space-y-4 rounded-2xl border border-slate-200/80 bg-[#FAFAFC] p-6 lg:col-span-5"
            >
              <h2 className="font-display-brief text-xl font-bold text-[#0F172A]">
                Add New Product
              </h2>

              <div>
                <label className="block text-xs font-medium text-[#475569]">
                  Title
                </label>
                <input
                  type="text"
                  required
                  value={prodTitle}
                  onChange={(e) => setProdTitle(e.target.value)}
                  placeholder="Handloom Indigo Overshirt"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#0F172A] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569]">
                  Description
                </label>
                <textarea
                  rows={3}
                  required
                  value={prodDesc}
                  onChange={(e) => setProdDesc(e.target.value)}
                  placeholder="Chest 42 in, natural dye, 100% cotton..."
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#0F172A] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#475569]">
                    Price (₹ INR)
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={prodPrice}
                    onChange={(e) => setProdPrice(e.target.value)}
                    placeholder="1450"
                    className="font-mono-tabular mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm focus:border-[#0F172A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569]">
                    Delivery Type
                  </label>
                  <select
                    value={prodType}
                    onChange={(e) =>
                      setProdType(e.target.value as "PHYSICAL" | "DIGITAL")
                    }
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm focus:border-[#0F172A] focus:outline-none"
                  >
                    <option value="PHYSICAL">Physical (Courier)</option>
                    <option value="DIGITAL">Digital (No Address)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#475569]">
                    Inventory Mode
                  </label>
                  <select
                    value={prodStockMode}
                    onChange={(e) =>
                      setProdStockMode(e.target.value as "FINITE" | "UNLIMITED")
                    }
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm"
                  >
                    <option value="FINITE">Tracked Count (1-of-1 / Batch)</option>
                    <option value="UNLIMITED">Unlimited</option>
                  </select>
                </div>
                {prodStockMode === "FINITE" && (
                  <div>
                    <label className="block text-xs font-medium text-[#475569]">
                      Units Available
                    </label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={prodStockCount}
                      onChange={(e) => setProdStockCount(e.target.value)}
                      className="font-mono-tabular mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm"
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569]">
                  Product Photo (Cloudflare R2)
                </label>
                <label className="mt-1.5 flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-slate-300 bg-white px-4 py-3 text-xs transition-colors hover:border-[#0F172A]">
                  <span className="flex items-center gap-2 font-medium text-[#0F172A]">
                    <FontAwesomeIcon
                      icon={faCloudArrowUp}
                      className="h-4 w-4 text-[#475569]"
                    />
                    {uploadingProdImg
                      ? "Compressing & uploading..."
                      : prodImageUrl
                        ? "Photo uploaded ✓ (Tap to replace)"
                        : "Upload product image"}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleProductImgUpload}
                    className="hidden"
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={savingProduct || !prodImageUrl}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-5 text-sm font-medium text-white transition-all hover:bg-[#1E293B] active:scale-[0.99] disabled:opacity-50"
              >
                {savingProduct ? (
                  <FontAwesomeIcon
                    icon={faCircleNotch}
                    className="h-4 w-4 animate-spin"
                  />
                ) : (
                  <FontAwesomeIcon icon={faPlus} className="h-3.5 w-3.5" />
                )}
                Publish Product
              </button>
            </form>

            <div className="space-y-3 lg:col-span-7">
              {products.length === 0 ? (
                <div className="rounded-2xl border border-slate-200/80 bg-[#FAFAFC] p-10 text-center text-sm text-[#475569]">
                  No products published yet.
                </div>
              ) : (
                products.map((prod) => (
                  <div
                    key={prod.id}
                    className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-4 transition-shadow hover:shadow-sm"
                  >
                    <div className="flex items-center gap-3.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={prod.imageUrl}
                        alt={prod.title}
                        className="h-14 w-14 rounded-xl border border-slate-200/80 object-cover"
                      />
                      <div>
                        <h3 className="font-display-brief text-base font-bold text-[#0F172A]">
                          {prod.title}
                        </h3>
                        <p className="font-mono-tabular text-xs text-[#64748B]">
                          {formatInr(prod.priceInr)} · {prod.productType} ·{" "}
                          {prod.stockCount !== null
                            ? `${prod.stockCount} left`
                            : "Unlimited"}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleToggleProductStock(prod.id)}
                      className={`h-9 rounded-lg px-3.5 text-xs font-medium transition-colors ${
                        prod.inStock
                          ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-600/20 hover:bg-emerald-100"
                          : "bg-[#F5F5F7] text-[#475569] hover:bg-[#E8E8ED]"
                      }`}
                    >
                      {prod.inStock ? "In Stock (Toggle)" : "Sold Out (Restock)"}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ===================================================================
            TAB 3: BUYER Q&A DESK
            =================================================================== */}
        {activeTab === "qna" && (
          <div className="space-y-4 py-8">
            {qnaList.length === 0 ? (
              <div className="rounded-2xl border border-slate-200/80 bg-[#FAFAFC] p-10 text-center text-sm text-[#475569]">
                No buyer questions yet. Questions appear here and inside your Telegram Bot.
              </div>
            ) : (
              qnaList.map((item) => (
                <div
                  key={item.id}
                  className="space-y-3 rounded-2xl border border-slate-200/80 bg-white p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#64748B]">
                    <span>
                      Product:{" "}
                      <strong className="text-[#0F172A]">
                        {item.productTitle}
                      </strong>{" "}
                      · Buyer: {item.buyerEmail}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                        item.isPublic
                          ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20"
                          : "bg-[#F5F5F7] text-[#475569]"
                      }`}
                    >
                      {item.isPublic ? "Public on Storefront" : "Private"}
                    </span>
                  </div>

                  <p className="font-display-brief text-lg font-bold text-[#0F172A]">
                    Q: {item.question}
                  </p>

                  <div className="flex flex-col gap-2.5 sm:flex-row">
                    <input
                      type="text"
                      value={replyDrafts[item.id] ?? item.answer ?? ""}
                      onChange={(e) =>
                        setReplyDrafts({
                          ...replyDrafts,
                          [item.id]: e.target.value,
                        })
                      }
                      placeholder="Write or update your answer..."
                      className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#0F172A] focus:outline-none"
                    />
                    <button
                      type="button"
                      disabled={savingQnaId === item.id}
                      onClick={() => handleSaveQnaAnswer(item.id, true)}
                      className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-4 text-xs font-medium text-white transition-all hover:bg-[#1E293B]"
                    >
                      <FontAwesomeIcon icon={faPaperPlane} className="h-3.5 w-3.5" />
                      Email &amp; Publish to FAQ
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        )}

        {/* ===================================================================
            TAB 4: STOREFRONT SETTINGS, UPI QR & TELEGRAM CONNECT
            =================================================================== */}
        {activeTab === "settings" && (
          <div className="grid grid-cols-1 gap-8 py-8 lg:grid-cols-12">
            <form
              onSubmit={handleSaveProfile}
              className="space-y-4 rounded-2xl border border-slate-200/80 bg-white p-6 lg:col-span-7"
            >
              <h2 className="font-display-brief text-xl font-bold text-[#0F172A]">
                Storefront &amp; Direct UPI Settings
              </h2>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#475569]">
                    Business Name
                  </label>
                  <input
                    type="text"
                    required
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="Bombay Archive Studio"
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#0F172A] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#475569]">
                    Storefront URL Slug
                  </label>
                  <div className="mt-1.5 flex items-center overflow-hidden rounded-xl border border-slate-200">
                    <span className="bg-[#F5F5F7] px-3 py-2.5 text-xs text-[#64748B]">
                      /gloombook/
                    </span>
                    <input
                      type="text"
                      required
                      value={slug}
                      onChange={(e) =>
                        setSlug(
                          e.target.value
                            .toLowerCase()
                            .replace(/[^a-z0-9-]/g, "-")
                        )
                      }
                      placeholder="bombay-archive"
                      className="font-mono-tabular w-full px-3 py-2.5 text-sm focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569]">
                  Bio
                </label>
                <textarea
                  rows={2}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder="Curated 90s workwear & small-batch silver..."
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#0F172A] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569]">
                  Shipping / Store Note
                </label>
                <input
                  type="text"
                  value={goals}
                  onChange={(e) => setGoals(e.target.value)}
                  placeholder="Dispatched every Tuesday & Friday via Delhivery."
                  className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#0F172A] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#475569]">
                    Instagram URL / Handle
                  </label>
                  <input
                    type="text"
                    value={instagram}
                    onChange={(e) => setInstagram(e.target.value)}
                    placeholder="https://instagram.com/yourstore"
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569]">
                    Website / Portfolio
                  </label>
                  <input
                    type="text"
                    value={website}
                    onChange={(e) => setWebsite(e.target.value)}
                    placeholder="https://..."
                    className="mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div className="border-t border-slate-200/80 pt-4">
                <label className="block text-xs font-medium text-[#475569]">
                  Your Direct UPI ID
                </label>
                <input
                  type="text"
                  required
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="yourstore@okaxis"
                  className="font-mono-tabular mt-1.5 w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#475569]">
                  Your UPI QR Code Image (Cloudflare R2)
                </label>
                <label className="mt-1.5 flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-slate-300 bg-[#FAFAFC] px-4 py-3 text-xs transition-colors hover:border-[#0F172A]">
                  <span className="flex items-center gap-2 font-medium text-[#0F172A]">
                    <FontAwesomeIcon
                      icon={faCloudArrowUp}
                      className="h-4 w-4 text-[#475569]"
                    />
                    {uploadingQr
                      ? "Uploading UPI QR..."
                      : upiQrUrl
                        ? "UPI QR Uploaded ✓ (Tap to replace)"
                        : "Upload your GPay / PhonePe / Bank UPI QR"}
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleQrFileChange}
                    className="hidden"
                  />
                </label>
                {upiQrUrl && (
                  <div className="mt-2.5 inline-block rounded-2xl border border-slate-200 bg-[#FAFAFC] p-2.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={upiQrUrl}
                      alt="Seller UPI QR"
                      className="h-28 w-28 rounded-lg object-contain"
                    />
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={savingProfile || uploadingQr}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-5 text-sm font-medium text-white transition-all hover:bg-[#1E293B] active:scale-[0.99] disabled:opacity-50"
              >
                {savingProfile && (
                  <FontAwesomeIcon
                    icon={faCircleNotch}
                    className="h-4 w-4 animate-spin"
                  />
                )}
                Save Storefront Settings
              </button>
            </form>

            {/* Telegram Bot Back-Office Connection Card with Open Scaling Telegram Emblem */}
            <div className="group space-y-4 rounded-2xl border border-slate-200/80 bg-[#FAFAFC] p-6 transition-all duration-300 hover:bg-white hover:shadow-md lg:col-span-5">
              <FontAwesomeIcon
                icon={faTelegram}
                className="h-7 w-7 origin-left text-[#229ED9] transition-transform duration-300 group-hover:scale-125"
              />

              <div>
                <p className="text-xs font-medium text-[#64748B]">
                  Telegram Back-Office OS
                </p>
                <h2 className="font-display-brief mt-0.5 text-2xl font-bold text-[#0F172A]">
                  {telegramConnected
                    ? "Telegram Connected"
                    : "Connect Your Telegram"}
                </h2>
              </div>

              <p className="text-sm leading-relaxed text-[#475569]">
                Confirm payments in 1 tap, adjust exact product stock counts (
                <code>−1 / +1 / +5 / exact count</code>) via <code>/stock</code>, browse
                live analytics via <code>/analytics</code>, and receive your automatic{" "}
                <strong>Month-End Total Income Statement</strong> directly in your
                Telegram DM on the last day of every month.
              </p>

              {telegramConnected && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
                  ✓ Linked{telegramUsername ? ` as @${telegramUsername}` : ""}
                </div>
              )}

              <button
                type="button"
                onClick={handleConnectTelegram}
                disabled={connectingTg || !profile}
                className="group/tg flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#229ED9] px-5 text-sm font-medium text-white shadow-xs transition-all hover:bg-[#1D8EC4] active:scale-[0.99] disabled:opacity-50"
              >
                {connectingTg ? (
                  <FontAwesomeIcon
                    icon={faCircleNotch}
                    className="h-4 w-4 animate-spin"
                  />
                ) : (
                  <FontAwesomeIcon
                    icon={faTelegram}
                    className="h-4 w-4 transition-transform duration-300 group-hover/tg:scale-115"
                  />
                )}
                <span>
                  {telegramConnected
                    ? "Re-Link Telegram Account"
                    : "Connect with Telegram"}
                </span>
              </button>

              {!profile && (
                <p className="text-xs text-[#64748B]">
                  Save your Storefront Settings on the left first to enable Telegram
                  linking.
                </p>
              )}

              {generatedTgLink && (
                <div className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs">
                  <p className="font-medium text-[#0F172A]">
                    One-time deep-link (valid 30m):
                  </p>
                  <a
                    href={generatedTgLink}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 block break-all text-[#229ED9] underline"
                  >
                    {generatedTgLink}
                  </a>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
