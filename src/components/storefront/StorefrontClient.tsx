"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { onAuthStateChanged } from "firebase/auth";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowRight,
  faBolt,
  faBoxOpen,
  faChevronLeft,
  faChevronRight,
  faCircleCheck,
  faCircleQuestion,
  faComments,
  faEnvelope,
  faGlobe,
  faLayerGroup,
  faLocationDot,
  faMagnifyingGlass,
  faPhone,
  faQrcode,
  faReceipt,
  faRightFromBracket,
  faShieldHalved,
  faStar,
  faStore,
  faTruckFast,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import {
  faInstagram,
  faXTwitter,
  faYoutube,
} from "@fortawesome/free-brands-svg-icons";
import type { IconDefinition } from "@fortawesome/fontawesome-svg-core";
import { AskQuestionModal } from "@/components/storefront/AskQuestionModal";
import { BuyerOrdersDrawer } from "@/components/storefront/BuyerOrdersDrawer";
import { PushSubscribeButton } from "@/components/storefront/PushSubscribeButton";
import { ReportStoreModal } from "@/components/storefront/ReportStoreModal";
import { StorefrontHero } from "@/components/storefront/StorefrontHero";
import { StorefrontQrCard } from "@/components/storefront/StorefrontQrCard";
import { TopAmbientAurora } from "@/components/ui/BrandIcons";
import {
  getStorefrontTemplate,
  STOREFRONT_TEMPLATE_STYLES,
} from "@/config/storefront-templates";
import {
  getRecentOrdersForStore,
  pingStorefrontVisitOnce,
  saveDeviceStorefrontSnapshot,
  type DeviceRecentOrder,
} from "@/lib/cache/device-cache";
import {
  getClientAuth,
  isFirebaseClientConfigured,
  signInWithGooglePopup,
  signOutFirebaseClient,
} from "@/lib/firebase/client";
import { describeSellerPresence, formatInr, formatIstDateTime } from "@/lib/time";
import type {
  Product,
  ProductQnA,
  SellerProfile,
  VerifiedReview,
} from "@/types/domain";

interface StorefrontClientProps {
  seller: SellerProfile;
  products: Product[];
  publicQna: ProductQnA[];
  reviews: VerifiedReview[];
}

function socialIconForPlatform(platform: string): {
  icon: IconDefinition;
  accentClass: string;
} {
  switch (platform.toLowerCase()) {
    case "instagram":
      return { icon: faInstagram, accentClass: "text-pink-600" };
    case "youtube":
      return { icon: faYoutube, accentClass: "text-red-600" };
    case "twitter":
      return { icon: faXTwitter, accentClass: "text-slate-900" };
    default:
      return { icon: faGlobe, accentClass: "text-sky-600" };
  }
}

export function StorefrontClient({
  seller,
  products,
  publicQna,
  reviews,
}: StorefrontClientProps) {
  const router = useRouter();
  const [selectedProductForQna, setSelectedProductForQna] =
    useState<Product | null>(null);
  const [recentOrders, setRecentOrders] = useState<DeviceRecentOrder[]>([]);
  const [showShareQr, setShowShareQr] = useState(false);
  const [showReportStore, setShowReportStore] = useState(false);
  const [showOrdersDrawer, setShowOrdersDrawer] = useState(false);
  const [buyerUser, setBuyerUser] = useState<{
    name: string;
    email: string;
    photoURL: string | null;
  } | null>(null);
  const [buyerMenuOpen, setBuyerMenuOpen] = useState(false);
  const [signingInBuyer, setSigningInBuyer] = useState(false);
  const [visibleCatalogCount, setVisibleCatalogCount] = useState(24);

  useEffect(() => {
    if (!isFirebaseClientConfigured()) return;
    try {
      const auth = getClientAuth();
      return onAuthStateChanged(auth, (user) => {
        if (user) {
          setBuyerUser({
            name: user.displayName || user.email?.split("@")[0] || "Account",
            email: user.email || "",
            photoURL: user.photoURL,
          });
        } else {
          setBuyerUser(null);
        }
      });
    } catch {
      // Non-fatal if client auth cannot initialize
    }
  }, []);

  async function handleBuyerSignIn() {
    setSigningInBuyer(true);
    try {
      await signInWithGooglePopup();
    } catch {
      // Popup closed or blocked in in-app WebView
    } finally {
      setSigningInBuyer(false);
    }
  }
  const [catalogFilter, setCatalogFilter] = useState<
    "ALL" | "IN_STOCK" | "DELIVERABLE" | "PICKUP"
  >("ALL");
  const [catalogSort, setCatalogSort] = useState<
    "NEWEST" | "PRICE_ASC" | "PRICE_DESC"
  >("NEWEST");
  const [catalogQuery, setCatalogQuery] = useState("");
  const [expandedDescIds, setExpandedDescIds] = useState<Record<string, boolean>>({});
  const [activePhotoIdxByProd, setActivePhotoIdxByProd] = useState<
    Record<string, number>
  >({});
  const [swipeStartX, setSwipeStartX] = useState<number | null>(null);

  useEffect(() => {
    pingStorefrontVisitOnce(seller.id);
    saveDeviceStorefrontSnapshot(seller.slug, {
      seller,
      products,
      publicQna,
      reviews,
    });
    setRecentOrders(getRecentOrdersForStore(seller.slug));
  }, [seller, products, publicQna, reviews]);

  const presence = describeSellerPresence(
    seller.lastActiveAt,
    seller.avgConfirmationMinutes
  );

  const socialEntries = Object.entries(seller.socialLinks || {}).filter(
    ([, val]) => Boolean(val && val.trim())
  );
  const selectedTemplate = getStorefrontTemplate(seller.template);
  const templateStyles = STOREFRONT_TEMPLATE_STYLES[selectedTemplate.id];

  const normalizedQuery = catalogQuery.trim().toLowerCase();
  const visibleProducts = products
    .filter((p) => {
      const avail = p.inStock && (p.stockCount === null || p.stockCount > 0);
      if (catalogFilter === "IN_STOCK" && !avail) return false;
      if (
        catalogFilter === "DELIVERABLE" &&
        p.productType !== "PHYSICAL" &&
        p.productType !== "BOTH"
      )
        return false;
      if (
        catalogFilter === "PICKUP" &&
        p.productType !== "PICKUP" &&
        p.productType !== "BOTH"
      )
        return false;
      if (normalizedQuery) {
        return (
          p.title.toLowerCase().includes(normalizedQuery) ||
          p.description.toLowerCase().includes(normalizedQuery)
        );
      }
      return true;
    })
    .slice()
    .sort((a, b) => {
      if (catalogSort === "PRICE_ASC") return a.priceInr - b.priceInr;
      if (catalogSort === "PRICE_DESC") return b.priceInr - a.priceInr;
      return 0;
    });

  return (
    <div className={`relative isolate min-h-screen overflow-hidden ${templateStyles.page}`}>
      {/* Animated Top Ambient Glow */}
      <TopAmbientAurora />

      {/* Recent Order Recovery Bar */}
      {recentOrders.length > 0 && (
        <div className="border-b border-slate-200/80 bg-white/80 backdrop-blur-md">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-2 px-6 py-2.5 text-xs sm:px-8">
            <span className="flex items-center gap-2 font-medium text-[#0F172A]">
              <FontAwesomeIcon
                icon={faReceipt}
                className="h-3.5 w-3.5 text-emerald-600"
              />
              Your recent order: <strong>{recentOrders[0]!.productTitle}</strong> (
              <span className="font-mono-tabular">
                {formatInr(recentOrders[0]!.amountInr)}
              </span>
              )
            </span>
            <Link
              href={`/order/${recentOrders[0]!.orderToken}`}
              className="group inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] px-3 py-1 font-medium text-white transition-all hover:bg-[#1E293B]"
            >
              <span>View Live Status</span>
              <FontAwesomeIcon
                icon={faArrowRight}
                className="h-2.5 w-2.5 transition-transform duration-200 group-hover:translate-x-0.5"
              />
            </Link>
          </div>
        </div>
      )}

      <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 sm:py-6 lg:px-8">
        {/* Theme-Aware Store Header + Hero Section */}
        <header
          className={`mb-5 flex items-center justify-between gap-3 ${
            selectedTemplate.id === "WARM_EDITORIAL"
              ? "sm:grid sm:grid-cols-3"
              : ""
          } ${templateStyles.header}`}
        >
          {selectedTemplate.id === "WARM_EDITORIAL" && (
            <div className="hidden items-center gap-3 text-xs font-medium text-[#70655A] sm:flex">
              <a href="#catalog" className="hover:text-[#241E18]">
                Collection
              </a>
              <button
                type="button"
                onClick={() => setShowOrdersDrawer(true)}
                className="hover:text-[#241E18]"
              >
                Orders
              </button>
            </div>
          )}

          <div
            className={`flex min-w-0 items-center gap-2.5 ${
              selectedTemplate.id === "WARM_EDITORIAL"
                ? "sm:justify-center"
                : ""
            }`}
          >
            {seller.logoUrl ? (
              <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-slate-200/90 bg-white sm:h-9 sm:w-9">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={seller.logoUrl}
                  alt={`${seller.businessName} logo`}
                  className="h-full w-full object-cover"
                />
              </div>
            ) : (
              <div className={`font-display-brief flex h-8 w-8 shrink-0 items-center justify-center text-sm font-bold sm:h-9 sm:w-9 ${templateStyles.brandMark}`}>
                {seller.businessName.charAt(0).toUpperCase()}
              </div>
            )}
            <h1 className={`min-w-0 truncate text-base font-bold sm:text-lg ${templateStyles.title}`}>
              {seller.businessName}
            </h1>
          </div>

          <div
            className={`flex shrink-0 items-center gap-1.5 sm:gap-2 ${
              selectedTemplate.id === "WARM_EDITORIAL" ? "sm:justify-end" : ""
            }`}
          >
            <button
              type="button"
              onClick={() => setShowShareQr(true)}
              aria-label="Store QR"
              title="Store QR"
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200/90 bg-white text-[#0F172A] shadow-2xs transition-colors hover:bg-slate-50"
            >
              <FontAwesomeIcon icon={faQrcode} className="h-3.5 w-3.5" />
            </button>

            <PushSubscribeButton
              sellerId={seller.id}
              businessName={seller.businessName}
              iconOnly
            />

            <div className="relative">
              {buyerUser ? (
                <>
                  <button
                    type="button"
                    onClick={() => setBuyerMenuOpen((prev) => !prev)}
                    aria-label="Buyer menu"
                    className="inline-flex h-8 items-center gap-1.5 rounded-full border border-slate-200/90 bg-white p-0.5 pr-2.5 text-xs font-medium text-[#0F172A] shadow-2xs transition-colors hover:bg-slate-50"
                  >
                    {buyerUser.photoURL ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={buyerUser.photoURL}
                        alt={buyerUser.name}
                        referrerPolicy="no-referrer"
                        className="h-6 w-6 rounded-full object-cover"
                      />
                    ) : (
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0F172A] text-[10px] font-semibold text-white">
                        {buyerUser.name.charAt(0).toUpperCase()}
                      </span>
                    )}
                    <span className="hidden max-w-[80px] truncate sm:inline">
                      {buyerUser.name.split(" ")[0]}
                    </span>
                  </button>
                  {buyerMenuOpen && (
                    <div className="absolute right-0 z-40 mt-2 w-56 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-lg shadow-slate-900/10">
                      <div className="rounded-xl bg-[#FAFAFC] px-3 py-2">
                        <p className="truncate text-xs font-semibold text-[#0F172A]">
                          {buyerUser.name}
                        </p>
                        <p className="truncate text-[11px] text-[#64748B]">
                          {buyerUser.email}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setBuyerMenuOpen(false);
                          setShowOrdersDrawer(true);
                        }}
                        className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#0F172A] hover:bg-slate-50"
                      >
                        <FontAwesomeIcon
                          icon={faReceipt}
                          className="h-3.5 w-3.5 text-[#52525B]"
                        />
                        My Orders
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          setBuyerMenuOpen(false);
                          await signOutFirebaseClient();
                          setBuyerUser(null);
                        }}
                        className="mt-0.5 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-red-600 hover:bg-red-50"
                      >
                        <FontAwesomeIcon
                          icon={faRightFromBracket}
                          className="h-3.5 w-3.5"
                        />
                        Sign Out
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setShowOrdersDrawer(true)}
                    aria-label="My Orders"
                    title="My Orders"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-200/90 bg-white text-[#0F172A] shadow-2xs transition-colors hover:bg-slate-50"
                  >
                    <FontAwesomeIcon icon={faReceipt} className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={signingInBuyer}
                    onClick={handleBuyerSignIn}
                    className="inline-flex h-8 items-center rounded-full border border-slate-200/90 bg-white px-3 text-xs font-medium text-[#0F172A] shadow-2xs transition-colors hover:bg-slate-50 disabled:opacity-60"
                  >
                    {signingInBuyer ? "..." : "Sign In"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <StorefrontHero
          themeId={selectedTemplate.id}
          seller={seller}
          products={products}
        />

        {/* =====================================================================
            SECTION 1: PRODUCTS
            ===================================================================== */}
        <section id="catalog" className={`border-b py-6 sm:py-9 ${templateStyles.section}`}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 sm:mb-6">
            <h2 className={`text-xl font-bold sm:text-2xl ${templateStyles.sectionTitle}`}>
              Products
            </h2>
            {products.length > 0 && (
              <span className="font-mono-tabular rounded-full bg-[#F5F5F7] px-3 py-1 text-xs font-medium text-[#475569]">
                {visibleProducts.length} {visibleProducts.length === 1 ? "item" : "items"}
              </span>
            )}
          </div>

            {products.length >= 2 && (
            <div className="mb-6 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className={`flex w-full gap-1 overflow-x-auto sm:inline-flex sm:w-auto ${templateStyles.filterTrack}`}>
                {(
                  [
                    { id: "ALL", label: "All" },
                    { id: "IN_STOCK", label: "In Stock" },
                    { id: "DELIVERABLE", label: "Deliverable" },
                    { id: "PICKUP", label: "Store Pickup" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCatalogFilter(tab.id)}
                    className={`shrink-0 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
                      catalogFilter === tab.id
                        ? templateStyles.filterActive
                        : templateStyles.filterIdle
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <div className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 transition-colors focus-within:border-[#0F172A] focus-within:ring-2 focus-within:ring-[#0F172A]/10 sm:w-52 sm:flex-initial">
                  <FontAwesomeIcon
                    icon={faMagnifyingGlass}
                    className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]"
                  />
                  <input
                    type="search"
                    aria-label="Search products"
                    value={catalogQuery}
                    onChange={(e) => setCatalogQuery(e.target.value)}
                    placeholder="Search items..."
                    className="min-w-0 flex-1 bg-transparent text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
                  />
                  {catalogQuery && (
                    <button
                      type="button"
                      onClick={() => setCatalogQuery("")}
                      aria-label="Clear product search"
                      className="text-[#64748B] hover:text-[#0F172A]"
                    >
                      <FontAwesomeIcon icon={faXmark} className="h-3 w-3" />
                    </button>
                  )}
                </div>

                <select
                  aria-label="Sort products"
                  value={catalogSort}
                  onChange={(e) =>
                    setCatalogSort(
                      e.target.value as "NEWEST" | "PRICE_ASC" | "PRICE_DESC"
                    )
                  }
                  className="h-9 shrink-0 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                >
                  <option value="NEWEST">Sort: Newest</option>
                  <option value="PRICE_ASC">Price: Low to High</option>
                  <option value="PRICE_DESC">Price: High to Low</option>
                </select>
              </div>
            </div>
          )}

          {visibleProducts.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-200 bg-[#FAFAFC] px-6 py-12 text-center">
              <FontAwesomeIcon
                icon={faBoxOpen}
                className="h-6 w-6 text-[#94A3B8]"
              />
              <div className="space-y-1">
                <p className="text-sm font-medium text-[#0F172A]">
                  {products.length === 0
                    ? "No products listed yet"
                    : "No products match your filter"}
                </p>
                <p className="text-xs text-[#64748B]">
                  {products.length === 0
                    ? "Get notified when new drops are added."
                    : "Try clearing the search or choosing All."}
                </p>
              </div>
              {products.length === 0 && (
                <PushSubscribeButton
                  sellerId={seller.id}
                  businessName={seller.businessName}
                />
              )}
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 lg:gap-5">
                {visibleProducts.slice(0, visibleCatalogCount).map((product) => {
                const isAvailable =
                  product.inStock &&
                  (product.stockCount === null || product.stockCount > 0);
                const gallery =
                  product.imageUrls && product.imageUrls.length > 0
                    ? product.imageUrls.slice(0, 3)
                    : [product.imageUrl];
                const rawIdx = activePhotoIdxByProd[product.id] ?? 0;
                const photoIdx =
                  rawIdx >= 0 && rawIdx < gallery.length ? rawIdx : 0;
                const itemReviews = reviews.filter((r) => r.productId === product.id);
                const itemAvgRating =
                  itemReviews.length > 0
                    ? (
                        itemReviews.reduce((sum, r) => sum + r.rating, 0) /
                        itemReviews.length
                      ).toFixed(1)
                    : null;
                const deliveryLabel =
                  product.productType === "PICKUP"
                    ? "Store Pickup"
                    : product.productType === "BOTH"
                      ? "Delivery / Pickup"
                      : product.productType === "DIGITAL"
                        ? "Digital"
                        : "Deliverable";

                return (
                  <Link
                    key={product.id}
                    href={`/gloombook/${seller.slug}/${product.id}`}
                    prefetch
                    className={`group flex flex-col overflow-hidden border transition-all ${templateStyles.card}`}
                  >
                    <div
                      className={`relative aspect-square w-full overflow-hidden p-2 sm:p-3 ${templateStyles.image}`}
                      onTouchStart={(e) => {
                        if (gallery.length > 1) {
                          setSwipeStartX(e.touches[0]?.clientX ?? null);
                        }
                      }}
                      onTouchEnd={(e) => {
                        if (gallery.length <= 1 || swipeStartX === null) return;
                        const endX = e.changedTouches[0]?.clientX ?? swipeStartX;
                        const delta = endX - swipeStartX;
                        setSwipeStartX(null);
                        if (Math.abs(delta) > 40) {
                          e.preventDefault();
                          e.stopPropagation();
                          setActivePhotoIdxByProd((prev) => ({
                            ...prev,
                            [product.id]:
                              delta < 0
                                ? (photoIdx + 1) % gallery.length
                                : (photoIdx - 1 + gallery.length) % gallery.length,
                          }));
                        }
                      }}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={gallery[photoIdx]!}
                        alt={product.title}
                        className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.03]"
                      />
                      {gallery.length > 1 && (
                        <>
                          <button
                            type="button"
                            aria-label="Previous product photo"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setActivePhotoIdxByProd((prev) => ({
                                ...prev,
                                [product.id]:
                                  (photoIdx - 1 + gallery.length) %
                                  gallery.length,
                              }));
                            }}
                            className="absolute top-1/2 left-1.5 hidden h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-[#111111] shadow-xs sm:group-hover:flex"
                          >
                            <FontAwesomeIcon
                              icon={faChevronLeft}
                              className="h-2.5 w-2.5"
                            />
                          </button>
                          <button
                            type="button"
                            aria-label="Next product photo"
                            onClick={(e) => {
                              e.preventDefault();
                              e.stopPropagation();
                              setActivePhotoIdxByProd((prev) => ({
                                ...prev,
                                [product.id]: (photoIdx + 1) % gallery.length,
                              }));
                            }}
                            className="absolute top-1/2 right-1.5 hidden h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-[#111111] shadow-xs sm:group-hover:flex"
                          >
                            <FontAwesomeIcon
                              icon={faChevronRight}
                              className="h-2.5 w-2.5"
                            />
                          </button>
                          <div className="absolute bottom-2 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-black/40 px-1.5 py-0.5">
                            {gallery.map((_, idx) => (
                              <span
                                key={idx}
                                className={`h-1 rounded-full transition-all ${
                                  idx === photoIdx
                                    ? "w-2.5 bg-white"
                                    : "w-1 bg-white/60"
                                }`}
                              />
                            ))}
                          </div>
                        </>
                      )}
                    </div>

                    <div className={`flex flex-1 flex-col gap-1 border-t p-3 ${templateStyles.details}`}>
                      <h3 className={`line-clamp-2 text-xs font-medium leading-snug sm:text-sm ${templateStyles.ink}`}>
                        {product.title}
                      </h3>

                      {itemAvgRating && (
                        <div className={`flex items-center gap-1 text-[11px] ${templateStyles.muted}`}>
                          <FontAwesomeIcon
                            icon={faStar}
                            className="h-2.5 w-2.5 text-amber-400"
                          />
                          <span className={`font-medium ${templateStyles.ink}`}>
                            {itemAvgRating}
                          </span>
                          <span>({itemReviews.length})</span>
                        </div>
                      )}

                      <div className="mt-auto flex items-center justify-between gap-2 pt-1">
                        <p className={`font-mono-tabular text-sm font-bold sm:text-base ${templateStyles.ink}`}>
                          {formatInr(product.priceInr)}
                        </p>
                        <span
                          className={`inline-flex h-7 items-center px-2.5 text-[11px] font-medium transition-colors ${templateStyles.actionButton}`}
                        >
                          {isAvailable ? "View" : "Sold out"}
                        </span>
                      </div>

                      <p className={`truncate text-[11px] ${templateStyles.muted}`}>
                        {deliveryLabel} ·{" "}
                        {isAvailable
                          ? product.stockCount === 1
                            ? "1 left"
                            : "In stock"
                          : "Out of stock"}
                      </p>
                    </div>
                  </Link>
                );
              })}
              </div>
              {visibleProducts.length > visibleCatalogCount && (
                <div className="mt-6 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setVisibleCatalogCount((c) => c + 24)}
                    className="h-9 rounded-full border border-slate-200 bg-white px-5 text-xs font-medium text-[#111111] transition hover:bg-slate-50"
                  >
                    Show more ({visibleProducts.length - visibleCatalogCount} more)
                  </button>
                </div>
              )}
            </>
          )}
        </section>

        {/* Quiet Store Info & Legal Footer */}
        <footer className={`mt-10 space-y-3 border-t pt-6 text-xs ${templateStyles.footer}`}>
          {seller.bio && (
            <p className="max-w-xl text-[#475569]">{seller.bio}</p>
          )}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            <span
              suppressHydrationWarning
              className="inline-flex items-center gap-1.5 text-[#475569]"
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  presence.statusTone === "live"
                    ? "bg-emerald-500"
                    : presence.statusTone === "quiet"
                      ? "bg-amber-500"
                      : "bg-slate-400"
                }`}
              />
              {presence.headline}
            </span>
            {seller.contactPhone && seller.showPhonePublicly !== false && (
              <a
                href={`tel:+91${seller.contactPhone}`}
                className="font-mono-tabular hover:text-[#0F172A] hover:underline"
              >
                +91 {seller.contactPhone}
              </a>
            )}
            {seller.contactEmail && (
              <a
                href={`mailto:${seller.contactEmail}`}
                className="hover:text-[#0F172A] hover:underline"
              >
                {seller.contactEmail}
              </a>
            )}
            {seller.shopLocation && (
              <span className="inline-flex items-center gap-1">
                <span>{seller.shopLocation}</span>
                {seller.shopMapUrl && (
                  <a
                    href={seller.shopMapUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="font-medium text-[#0F172A] underline"
                  >
                    Map
                  </a>
                )}
              </span>
            )}
            {socialEntries.map(([platform, rawUrl]) => {
              const href = rawUrl.startsWith("http")
                ? rawUrl
                : `https://${rawUrl.replace(/^@/, "instagram.com/")}`;
              return (
                <a
                  key={platform}
                  href={href}
                  target="_blank"
                  rel="noreferrer"
                  className="capitalize hover:text-[#0F172A] hover:underline"
                >
                  {platform}
                </a>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <span>Powered by Gloombook</span>
            <div className="flex flex-wrap items-center gap-4">
              <Link href="/terms" className="hover:text-[#0F172A]">
                Terms
              </Link>
              <Link href="/privacy" className="hover:text-[#0F172A]">
                Privacy
              </Link>
              <button
                type="button"
                onClick={() => setShowReportStore(true)}
                className="hover:text-red-600"
              >
                Report Store
              </button>
              <Link href="/" className="font-medium text-[#0F172A] hover:underline">
                Create Your Storefront →
              </Link>
            </div>
          </div>
        </footer>
      </div>

      {showOrdersDrawer && (
        <BuyerOrdersDrawer onClose={() => setShowOrdersDrawer(false)} />
      )}

      {showReportStore && (
        <ReportStoreModal
          seller={seller}
          onClose={() => setShowReportStore(false)}
        />
      )}

      {selectedProductForQna && (
        <AskQuestionModal
          seller={seller}
          product={selectedProductForQna}
          onClose={() => setSelectedProductForQna(null)}
        />
      )}

      {showShareQr && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="w-full max-w-full overflow-hidden rounded-t-2xl border border-slate-200 bg-white p-5 shadow-xl sm:max-w-sm sm:rounded-2xl">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-[#64748B]">
                  Share Storefront
                </p>
                <h2 className="font-display-brief truncate text-base font-bold text-[#0F172A]">
                  {seller.businessName}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowShareQr(false)}
                className="shrink-0 rounded-lg px-2.5 py-1 text-xs font-medium text-[#475569] hover:bg-slate-100 hover:text-[#0F172A]"
              >
                Close
              </button>
            </div>
            <StorefrontQrCard
              slug={seller.slug}
              businessName={seller.businessName}
              logoUrl={seller.logoUrl}
              compact
            />
          </div>
        </div>
      )}
    </div>
  );
}
