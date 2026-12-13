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
  isSellerProActive,
  resolveEffectiveStorefrontTheme,
} from "@/config/plans";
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

function buildLocationEmbedUrl(
  shopLocation?: string,
  shopMapUrl?: string
): string | null {
  const rawUrl = (shopMapUrl || "").trim();
  if (rawUrl) {
    // Match ?q=lat,lng or /@lat,lng or ll=lat,lng
    const coordMatch = rawUrl.match(
      /(?:[?&](?:q|ll)=|@)(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/
    );
    if (coordMatch?.[1] && coordMatch?.[2]) {
      return `https://maps.google.com/maps?q=${encodeURIComponent(
        `${coordMatch[1]},${coordMatch[2]}`
      )}&z=15&output=embed`;
    }
    try {
      const parsed = new URL(rawUrl);
      const qParam = parsed.searchParams.get("q") || parsed.searchParams.get("query");
      if (qParam && qParam.trim()) {
        return `https://maps.google.com/maps?q=${encodeURIComponent(qParam.trim())}&z=15&output=embed`;
      }
    } catch {
      // Fall through to shopLocation text
    }
  }

  const cleanAddress = (shopLocation || "").trim();
  if (cleanAddress) {
    return `https://maps.google.com/maps?q=${encodeURIComponent(cleanAddress)}&z=15&output=embed`;
  }
  return null;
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
  const isProStore = isSellerProActive(seller);
  const selectedTemplate = getStorefrontTemplate(
    resolveEffectiveStorefrontTheme(seller)
  );
  const themeId = selectedTemplate.id;
  const templateStyles = STOREFRONT_TEMPLATE_STYLES[themeId];
  const isPerformanceSidebar = themeId === "PERFORMANCE_PRO";
  const isAtelierFloating = themeId === "ATELIER_GALLERY";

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

  const headerSearchStyle =
    themeId === "STREET_DROP"
      ? "rounded-none border-2 border-[#111111] bg-white text-[#111111] placeholder:text-[#52525B]"
      : themeId === "INDIE_ZINE"
        ? "rounded-full border-2 border-[#111111] bg-white text-[#111111] placeholder:text-[#52525B]"
        : themeId === "PASTEL_CURIO"
          ? "rounded-full border border-slate-200/90 bg-[#F5F8F5] text-[#18221D] placeholder:text-[#6B7C73]"
          : themeId === "ATELIER_GALLERY"
            ? "rounded-full border border-[#D8CBB8] bg-white/95 text-[#1F1A14] placeholder:text-[#8A7E6E]"
            : themeId === "WARM_EDITORIAL"
              ? "rounded-full border border-[#E2D9CE] bg-[#FBF9F6] text-[#241E18] placeholder:text-[#8B8074]"
              : themeId === "PHYGITAL_LAB"
                ? "rounded-full border border-indigo-200/80 bg-white/90 text-[#111827] placeholder:text-[#64748B]"
                : "rounded-full border border-slate-200/90 bg-[#F8FAFC] text-[#0F172A] placeholder:text-[#64748B]";

  const headerNode = (
    <header
      className={`${isAtelierFloating ? "" : "mb-5"} flex flex-col gap-2.5 md:flex-row md:items-center md:justify-between md:gap-3 ${
        themeId === "PASTEL_CURIO"
          ? "rounded-2xl border border-slate-200/80 bg-white px-4 py-3 shadow-[0_10px_28px_-18px_rgba(15,23,42,0.2)] md:rounded-full md:py-2.5 sm:px-5"
          : templateStyles.header
      }`}
    >
      <div className="flex min-w-0 items-center">
        <h1
          className={`min-w-0 flex-1 truncate text-[clamp(1.05rem,4.4vw,1.25rem)] font-bold leading-tight ${templateStyles.title}`}
        >
          {seller.businessName}
        </h1>
      </div>

      {/* Persistent Web Search Bar across all templates */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
        }}
        className={`hidden h-9 min-w-[200px] max-w-sm flex-1 items-center gap-2 px-3.5 transition-colors focus-within:ring-2 focus-within:ring-slate-900/10 md:flex ${headerSearchStyle}`}
      >
        <FontAwesomeIcon
          icon={faMagnifyingGlass}
          className="h-3.5 w-3.5 shrink-0 opacity-55"
        />
        <input
          type="search"
          aria-label={`Search ${seller.businessName}`}
          value={catalogQuery}
          onChange={(e) => setCatalogQuery(e.target.value)}
          placeholder={`Search ${seller.businessName}...`}
          className="min-w-0 flex-1 bg-transparent text-xs focus:outline-none"
        />
        {catalogQuery && (
          <button
            type="button"
            onClick={() => setCatalogQuery("")}
            aria-label="Clear search"
            className="shrink-0 p-0.5 opacity-60 transition-opacity hover:opacity-100"
          >
            <FontAwesomeIcon icon={faXmark} className="h-3 w-3" />
          </button>
        )}
      </form>

      <div className="flex w-full shrink-0 items-center justify-end gap-1.5 sm:gap-2 md:w-auto">
        <button
          type="button"
          onClick={() => setShowShareQr(true)}
          aria-label="Store QR"
          title="Store QR"
          className={`inline-flex h-8 w-8 items-center justify-center rounded-full border shadow-2xs transition-colors ${
            isPerformanceSidebar
              ? "border-white/20 bg-white/10 text-white hover:bg-white/20"
              : "border-slate-200/90 bg-white text-[#0F172A] hover:bg-slate-50"
          }`}
        >
          <FontAwesomeIcon icon={faQrcode} className="h-3.5 w-3.5" />
        </button>

        <PushSubscribeButton
          sellerId={seller.id}
          businessName={seller.businessName}
          buyerUser={buyerUser}
          className={
            themeId === "STREET_DROP"
              ? "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-none border-2 border-[#111111] bg-white px-3.5 text-xs font-bold text-[#111111] transition hover:bg-[#B6F500]"
              : themeId === "INDIE_ZINE"
                ? "inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-full border-2 border-[#111111] bg-[#FFE135] px-3.5 text-xs font-black text-[#111111] transition hover:brightness-95"
                : undefined
          }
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
              <div className="pb-1">
                <PushSubscribeButton
                  sellerId={seller.id}
                  businessName={seller.businessName}
                  buyerUser={buyerUser}
                  className="flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/18"
                />
              </div>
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
                className={`inline-flex h-8 items-center rounded-full border px-3 text-xs font-medium shadow-2xs transition-colors disabled:opacity-60 ${
                  themeId === "PASTEL_CURIO"
                    ? "border-[#B8D2C2] bg-[#C8DFD0] text-[#18221D] hover:bg-[#B8D5C3]"
                    : themeId === "STREET_DROP"
                      ? "rounded-none border-2 border-[#111111] bg-[#B6F500] font-bold text-[#111111]"
                      : themeId === "ATELIER_GALLERY"
                        ? "border-[#B58E4C] bg-[#B58E4C] text-white hover:bg-[#9E7A3E]"
                        : "border-slate-200/90 bg-white text-[#0F172A] hover:bg-slate-50"
                }`}
              >
                {signingInBuyer ? "..." : "Sign In"}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );

  const catalogFilterOptions = [
    { id: "ALL", label: themeId === "STREET_DROP" ? "All Drops" : "All" },
    { id: "IN_STOCK", label: "In Stock" },
    { id: "DELIVERABLE", label: "Deliverable" },
    { id: "PICKUP", label: "Store Pickup" },
  ] as const;

  const catalogHeading =
    themeId === "ATELIER_GALLERY"
      ? "Selected Gallery Works"
      : themeId === "TECH_MODULAR"
        ? "Featured Modular Systems"
        : themeId === "PERFORMANCE_PRO"
          ? "Featured Performance Gear"
          : themeId === "MINIMAL_STUDIO"
            ? "Curated For Living"
            : themeId === "STREET_DROP"
              ? "Live Drops"
              : themeId === "PHYGITAL_LAB"
                ? "Live Drops // Available Now"
                : themeId === "INDIE_ZINE"
                  ? "★ Live Drops // The Drops Are Ticking ★"
                  : "Products";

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

      <div className={isPerformanceSidebar ? "flex min-h-screen flex-col lg:flex-row" : ""}>
        {/* PERFORMANCE_PRO (Image 7 — Apex Gear): Dedicated Dark Navy Left Sidebar on Desktop */}
        {isPerformanceSidebar && (
          <aside className="hidden w-60 shrink-0 flex-col justify-between bg-[#0F172A] px-4 py-6 text-white lg:flex">
            <div>
              <div className="px-2">
                <span className="block truncate text-base font-extrabold tracking-wider uppercase">
                  {seller.businessName}
                </span>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
                }}
                className="mt-5 flex h-9 items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3 text-white transition-colors focus-within:border-white/35 focus-within:bg-white/15"
              >
                <FontAwesomeIcon
                  icon={faMagnifyingGlass}
                  className="h-3.5 w-3.5 shrink-0 text-slate-400"
                />
                <input
                  type="search"
                  aria-label={`Search ${seller.businessName}`}
                  value={catalogQuery}
                  onChange={(e) => setCatalogQuery(e.target.value)}
                  placeholder="Search items..."
                  className="min-w-0 flex-1 bg-transparent text-xs text-white placeholder:text-slate-400 focus:outline-none"
                />
                {catalogQuery && (
                  <button
                    type="button"
                    onClick={() => setCatalogQuery("")}
                    aria-label="Clear search"
                    className="shrink-0 p-0.5 text-slate-300 hover:text-white"
                  >
                    <FontAwesomeIcon icon={faXmark} className="h-3 w-3" />
                  </button>
                )}
              </form>

              <nav className="mt-5 space-y-1">
                {catalogFilterOptions.map((tab) => {
                  const active = catalogFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setCatalogFilter(tab.id)}
                      className={`flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-xs font-semibold transition-colors ${
                        active
                          ? "bg-white/12 text-white ring-1 ring-white/10"
                          : "text-slate-400 hover:bg-white/5 hover:text-white"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            active ? "bg-[#E11D48]" : "bg-slate-600"
                          }`}
                        />
                        {tab.label}
                      </span>
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="space-y-1.5 border-t border-white/10 pt-4">
              <div className="pb-1">
                <PushSubscribeButton
                  sellerId={seller.id}
                  businessName={seller.businessName}
                  buyerUser={buyerUser}
                  className="flex h-9 w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white transition hover:bg-white/18"
                />
              </div>
              <button
                type="button"
                onClick={() => setShowOrdersDrawer(true)}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-white/8 hover:text-white"
              >
                <FontAwesomeIcon icon={faReceipt} className="h-3.5 w-3.5 text-slate-400" />
                My Orders
              </button>
              <button
                type="button"
                onClick={() => setShowShareQr(true)}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-white/8 hover:text-white"
              >
                <FontAwesomeIcon icon={faQrcode} className="h-3.5 w-3.5 text-slate-400" />
                Storefront QR
              </button>
              <button
                type="button"
                disabled={signingInBuyer}
                onClick={buyerUser ? () => setShowOrdersDrawer(true) : handleBuyerSignIn}
                className="mt-1 flex w-full items-center justify-center gap-2 rounded-xl bg-[#E11D48] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#BE123C]"
              >
                {buyerUser ? buyerUser.name.split(" ")[0] : "Sign In"}
              </button>
            </div>
          </aside>
        )}

      <div
        className={`mx-auto w-full ${
          isPerformanceSidebar ? "max-w-[1320px] flex-1" : "max-w-[1440px]"
        } px-4 py-4 sm:px-6 sm:py-6 lg:px-8`}
      >
        {/* Header: hidden on lg when PERFORMANCE_PRO sidebar is active; floated inside hero for ATELIER_GALLERY */}
        {!isAtelierFloating && (
          <div className={isPerformanceSidebar ? "lg:hidden" : ""}>{headerNode}</div>
        )}

        <StorefrontHero
          themeId={themeId}
          seller={seller}
          products={products}
          floatingHeader={isAtelierFloating ? headerNode : undefined}
        />

        {/* =====================================================================
            SECTION 1: PRODUCTS
            ===================================================================== */}
        <section id="catalog" className={`border-b py-6 sm:py-9 ${templateStyles.section}`}>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3 sm:mb-6">
            <div>
              {themeId === "ATELIER_GALLERY" && (
                <p className="text-[10px] font-medium tracking-[0.18em] text-[#7A7064] uppercase">
                  Curated Editions
                </p>
              )}
              <h2 className={`text-xl font-bold sm:text-2xl ${templateStyles.sectionTitle}`}>
                {catalogHeading}
              </h2>
            </div>
            {products.length > 0 && (
              <span className="font-mono-tabular rounded-full bg-black/[0.05] px-3 py-1 text-xs font-medium text-[#475569]">
                {visibleProducts.length} {visibleProducts.length === 1 ? "item" : "items"}
              </span>
            )}
          </div>

            {products.length >= 1 && (
            <div className="mb-6 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className={`flex w-full overflow-x-auto sm:inline-flex sm:w-auto ${templateStyles.filterTrack}`}>
                {catalogFilterOptions.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCatalogFilter(tab.id)}
                    className={`shrink-0 whitespace-nowrap px-3.5 py-1.5 text-xs font-medium transition-all ${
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
                  buyerUser={buyerUser}
                />
              )}
            </div>
          ) : (
            <>
              <div className={templateStyles.grid}>
                {visibleProducts.slice(0, visibleCatalogCount).map((product, prodIdx) => {
                const isAvailable =
                  product.inStock &&
                  (product.stockCount === null || product.stockCount > 0);
                const gallery =
                  product.imageUrls && product.imageUrls.length > 0
                    ? product.imageUrls.filter(Boolean).slice(0, 5)
                    : product.imageUrl
                      ? [product.imageUrl]
                      : [];
                const fallbackVideoUrl =
                  product.videoUrls?.[0] || product.videoUrl || "";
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
                const wellBgClass =
                  templateStyles.wellPalette && templateStyles.wellPalette.length > 0
                    ? templateStyles.wellPalette[prodIdx % templateStyles.wellPalette.length]!
                    : templateStyles.image;
                const pastelCtaTones = [
                  "bg-[#FAD4C8] text-[#3A221C]",
                  "bg-[#D2E7DC] text-[#183124]",
                  "bg-[#FCECA8] text-[#3A3012]",
                ];
                const curioCtaClass = pastelCtaTones[prodIdx % pastelCtaTones.length]!;
                const zineThemes = [
                  {
                    cardBg: "bg-white",
                    wellBg: "bg-white",
                    footerBg: "bg-white text-[#111111]",
                    badgeBg: "bg-[#FFE135] text-[#111111]",
                    badgeText: "LIMITED",
                  },
                  {
                    cardBg: "bg-[#D8B4FE]",
                    wellBg: "bg-[#E9D5FF]",
                    footerBg: "bg-[#D8B4FE] text-[#111111]",
                    badgeBg: "bg-[#F472B6] text-[#111111]",
                    badgeText: "EXCLUSIVE",
                  },
                  {
                    cardBg: "bg-[#141A16]",
                    wellBg: "bg-[#141A16]",
                    footerBg: "bg-[#A3FF12] text-[#111111]",
                    badgeBg: "bg-[#A3FF12] text-[#111111]",
                    badgeText: "GLOW DROP",
                  },
                  {
                    cardBg: "bg-[#FF6B4A]",
                    wellBg: "bg-[#FF785A]",
                    footerBg: "bg-[#FF6B4A] text-[#111111]",
                    badgeBg: "bg-white text-[#111111]",
                    badgeText: "HOT DROP",
                  },
                ];
                const zineStyle = zineThemes[prodIdx % zineThemes.length]!;
                const specChips = [
                  deliveryLabel,
                  ...(product.variants?.slice(0, 2) || []),
                ].slice(0, 3);

                return (
                  <Link
                    key={product.id}
                    href={`/gloombook/${seller.slug}/${product.id}`}
                    prefetch
                    className={`group flex overflow-hidden border transition-all ${
                      isPerformanceSidebar ? "flex-col sm:flex-row" : "flex-col"
                    } ${templateStyles.card} ${themeId === "INDIE_ZINE" ? zineStyle.cardBg : ""}`}
                  >
                    <div
                      className={`relative overflow-hidden ${
                        isPerformanceSidebar
                          ? "aspect-[4/3] w-full shrink-0 p-3 sm:aspect-auto sm:w-[44%]"
                          : themeId === "ATELIER_GALLERY" || themeId === "WARM_EDITORIAL"
                            ? "aspect-[4/4.2] w-full p-2.5 sm:p-3"
                            : "aspect-square w-full p-2.5 sm:p-3.5"
                      } ${
                        themeId === "PASTEL_CURIO"
                          ? `rounded-[18px] ${wellBgClass}`
                          : themeId === "PHYGITAL_LAB"
                            ? `rounded-xl ${wellBgClass}`
                            : themeId === "INDIE_ZINE"
                              ? zineStyle.wellBg
                              : themeId === "STREET_DROP"
                                ? wellBgClass
                                : templateStyles.image
                      }`}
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
                      {themeId === "STREET_DROP" && (
                        <span className="absolute top-2.5 right-2.5 z-10 border-2 border-[#111111] bg-white px-2 py-0.5 text-[10px] font-extrabold uppercase text-[#111111]">
                          {product.variants?.[0] || deliveryLabel}
                        </span>
                      )}
                      {themeId === "PHYGITAL_LAB" && (
                        <span className="absolute top-2.5 right-2.5 z-10 rounded-full border border-sky-200 bg-sky-50/95 px-2.5 py-0.5 text-[9px] font-bold uppercase text-sky-900">
                          {product.variants?.[0] || "Exclusive Drop"}
                        </span>
                      )}
                      {themeId === "INDIE_ZINE" && (
                        <span
                          className={`absolute top-2.5 right-2.5 z-10 rounded-full border-2 border-[#111111] px-2.5 py-0.5 text-[9px] font-black uppercase ${zineStyle.badgeBg}`}
                        >
                          {zineStyle.badgeText}
                        </span>
                      )}
                      {gallery[photoIdx] ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          src={gallery[photoIdx]!}
                          alt={product.title}
                          className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.03]"
                        />
                      ) : fallbackVideoUrl ? (
                        <video
                          src={fallbackVideoUrl}
                          muted
                          loop
                          autoPlay
                          playsInline
                          preload="metadata"
                          className="h-full w-full object-cover"
                        />
                      ) : null}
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

                    <div
                      className={`flex flex-1 flex-col gap-1.5 border-t ${templateStyles.details} ${
                        themeId === "INDIE_ZINE" ? zineStyle.footerBg : ""
                      }`}
                    >
                      {/* MINIMAL_STUDIO metadata + subtle rating line above title */}
                      {themeId === "MINIMAL_STUDIO" && (
                        <div className="flex items-center justify-between gap-2 text-[10px] text-[#71717A]">
                          <span className="truncate">{deliveryLabel}</span>
                          {itemAvgRating && (
                            <span className="inline-flex shrink-0 items-center gap-0.5">
                              <FontAwesomeIcon icon={faStar} className="h-2.5 w-2.5 text-[#71717A]" />
                              {itemAvgRating}
                            </span>
                          )}
                        </div>
                      )}

                      {themeId === "INDIE_ZINE" ? (
                        <>
                          <h3 className="line-clamp-2 text-xs font-black tracking-tight uppercase text-[#111111]">
                            {product.title}
                          </h3>
                          <div className="mt-auto flex items-center justify-between gap-2 pt-2">
                            <p className="font-mono-tabular text-sm font-black text-[#111111]">
                              {formatInr(product.priceInr)}
                            </p>
                            <span
                              className={`inline-flex h-7 items-center text-[10px] transition-colors ${templateStyles.actionButton}`}
                            >
                              {isAvailable ? "Claim Drop" : "Sold Out"}
                            </span>
                          </div>
                        </>
                      ) : themeId === "PHYGITAL_LAB" ? (
                        <>
                          <h3 className="line-clamp-2 text-xs font-extrabold tracking-tight uppercase text-[#111827]">
                            {product.title}
                          </h3>
                          <div className="mt-auto flex items-center justify-between gap-2 pt-2">
                            <p className="font-mono-tabular text-sm font-bold text-[#111827]">
                              {formatInr(product.priceInr)}
                            </p>
                            <span
                              className={`inline-flex h-7 items-center transition-colors ${templateStyles.actionButton}`}
                            >
                              {isAvailable ? "Quick Drop" : "Sold Out"}
                            </span>
                          </div>
                        </>
                      ) : themeId === "STREET_DROP" ? (
                        <>
                          <div className="flex items-baseline justify-between gap-2">
                            <h3 className="line-clamp-1 text-sm font-black tracking-tight uppercase text-[#111111]">
                              {product.title}
                            </h3>
                            <p className="font-mono-tabular shrink-0 text-sm font-black text-[#111111]">
                              {formatInr(product.priceInr)}
                            </p>
                          </div>
                          <span
                            className={`mt-2 flex h-9 w-full items-center justify-center text-xs transition-colors ${templateStyles.actionButton}`}
                          >
                            {isAvailable ? "View Drop" : "Sold Out"}
                          </span>
                        </>
                      ) : themeId === "PERFORMANCE_PRO" ? (
                        <>
                          <h3 className="line-clamp-2 text-base font-bold leading-snug text-[#0F172A]">
                            {product.title}
                          </h3>
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {specChips.map((chip) => (
                              <span
                                key={chip}
                                className="rounded-full border border-slate-200 bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-medium text-[#475569]"
                              >
                                {chip}
                              </span>
                            ))}
                          </div>
                          {itemAvgRating && (
                            <div className="flex items-center gap-1 text-[11px] text-[#475569]">
                              <FontAwesomeIcon icon={faStar} className="h-3 w-3 text-amber-400" />
                              <span className="font-semibold text-[#0F172A]">{itemAvgRating}</span>
                              <span>({itemReviews.length})</span>
                            </div>
                          )}
                          <p className="font-mono-tabular mt-1 text-lg font-extrabold text-[#0F172A]">
                            {formatInr(product.priceInr)}
                          </p>
                          <span
                            className={`mt-auto flex h-9 w-full items-center justify-center text-xs transition-colors ${templateStyles.actionButton}`}
                          >
                            {isAvailable ? "View & Buy" : "Sold Out"}
                          </span>
                        </>
                      ) : themeId === "TECH_MODULAR" ? (
                        <>
                          <h3 className="line-clamp-1 text-sm font-bold text-[#0F172A]">
                            {product.title}
                          </h3>
                          <div className="flex flex-wrap gap-1">
                            {specChips.map((chip) => (
                              <span
                                key={chip}
                                className="rounded-full border border-slate-200 bg-[#F8FAFC] px-2 py-0.5 text-[10px] font-medium text-[#475569]"
                              >
                                {chip}
                              </span>
                            ))}
                          </div>
                          <div className="mt-auto flex items-center justify-between gap-2 pt-2">
                            <p className="font-mono-tabular text-base font-bold text-[#0F172A]">
                              {formatInr(product.priceInr)}
                            </p>
                            <span
                              className={`inline-flex h-8 items-center text-xs transition-colors ${templateStyles.actionButton}`}
                            >
                              {isAvailable ? "Buy" : "Sold out"}
                            </span>
                          </div>
                        </>
                      ) : themeId === "ATELIER_GALLERY" ? (
                        <>
                          <h3 className="font-serif line-clamp-2 text-base font-normal leading-snug text-[#26211B]">
                            {product.title}
                          </h3>
                          <p className="font-mono-tabular text-xs font-medium text-[#7A7064]">
                            {formatInr(product.priceInr)}
                          </p>
                          <div className="mt-auto flex items-center justify-between gap-2 pt-2">
                            <span className="flex items-center gap-1.5">
                              <span className="h-3 w-3 rounded-full bg-[#B58E4C] ring-1 ring-black/10" />
                              <span className="h-3 w-3 rounded-full bg-[#3A3128] ring-1 ring-black/10" />
                            </span>
                            <span
                              className={`inline-flex h-7 items-center text-[11px] font-medium transition-colors ${templateStyles.actionButton}`}
                            >
                              {isAvailable ? "Quick View" : "Sold out"}
                            </span>
                          </div>
                        </>
                      ) : themeId === "WARM_EDITORIAL" ? (
                        <>
                          <h3 className="font-serif line-clamp-1 text-base font-medium text-[#241E18]">
                            {product.title}
                          </h3>
                          <p className="truncate text-xs text-[#786D61]">
                            {product.variants?.slice(0, 2).join(" / ") || deliveryLabel}
                          </p>
                          <div className="mt-auto flex items-center justify-between gap-2 pt-2">
                            <p className="font-mono-tabular text-sm font-semibold text-[#241E18]">
                              {formatInr(product.priceInr)}
                            </p>
                            <span
                              className={`inline-flex items-center pb-0.5 text-xs transition-opacity ${templateStyles.actionButton}`}
                            >
                              {isAvailable ? "Add to Bag" : "Sold out"}
                            </span>
                          </div>
                        </>
                      ) : themeId === "PASTEL_CURIO" ? (
                        <>
                          <h3 className="line-clamp-1 text-sm font-bold text-[#18221D]">
                            {product.title}
                          </h3>
                          {itemAvgRating && (
                            <div className="flex items-center gap-1 text-[11px] text-[#5C6B63]">
                              <FontAwesomeIcon icon={faStar} className="h-2.5 w-2.5 text-amber-400" />
                              <span className="font-semibold text-[#18221D]">{itemAvgRating}</span>
                              <span>({itemReviews.length})</span>
                            </div>
                          )}
                          <div className="mt-auto flex items-center justify-between gap-2 pt-1.5">
                            <p className="font-mono-tabular text-base font-extrabold text-[#18221D]">
                              {formatInr(product.priceInr)}
                            </p>
                            <span
                              className={`inline-flex h-8 items-center rounded-full px-3.5 text-xs font-semibold transition-opacity group-hover:opacity-90 ${curioCtaClass}`}
                            >
                              {isAvailable ? "Add" : "Sold out"}
                            </span>
                          </div>
                        </>
                      ) : (
                        <>
                          <h3 className="line-clamp-2 text-xs font-medium leading-snug text-[#111111] sm:text-sm">
                            {product.title}
                          </h3>
                          <div className="mt-auto flex items-center justify-between gap-2 pt-1.5">
                            <p className="font-mono-tabular text-sm font-semibold text-[#111111]">
                              {formatInr(product.priceInr)}
                            </p>
                            <span
                              className={`inline-flex h-7 w-7 items-center justify-center text-sm font-medium transition-colors ${templateStyles.actionButton}`}
                            >
                              {isAvailable ? "+" : "×"}
                            </span>
                          </div>
                        </>
                      )}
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

        {/* Studio Location & Interactive Map Tile (Pro stores get embedded map tile; Free stores show address in footer) */}
        {isProStore && (seller.shopLocation?.trim() || seller.shopMapUrl?.trim()) && (() => {
          const embedMapUrl = buildLocationEmbedUrl(
            seller.shopLocation,
            seller.shopMapUrl
          );
          const directionsUrl =
            seller.shopMapUrl?.trim() ||
            `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
              seller.shopLocation?.trim() || seller.businessName
            )}`;

          return (
            <section
              aria-label="Store Location"
              className="mt-8"
            >
              <div className={`overflow-hidden ${templateStyles.surface}`}>
                <div className="flex flex-col">
                  <div className="flex flex-col gap-3 p-5 sm:p-6">
                    <div>
                      <p
                        className={`inline-flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.16em] uppercase ${templateStyles.muted}`}
                      >
                        <FontAwesomeIcon
                          icon={faLocationDot}
                          className="h-3 w-3"
                        />
                        Visit Studio
                      </p>
                      <h2
                        className={`mt-1.5 text-lg font-bold sm:text-xl ${templateStyles.sectionTitle}`}
                      >
                        {seller.businessName}
                      </h2>
                      {seller.shopLocation?.trim() && (
                        <p
                          className={`mt-1.5 text-xs leading-relaxed sm:text-sm ${templateStyles.ink}`}
                        >
                          {seller.shopLocation.trim()}
                        </p>
                      )}
                      {seller.goals?.trim() && (
                        <p className={`mt-1.5 text-xs ${templateStyles.muted}`}>
                          {seller.goals.trim()}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <a
                        href={directionsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className={`inline-flex h-9 items-center gap-2 px-4 text-xs transition ${templateStyles.primaryCta}`}
                      >
                        <FontAwesomeIcon
                          icon={faLocationDot}
                          className="h-3.5 w-3.5"
                        />
                        Get Directions
                        <FontAwesomeIcon
                          icon={faArrowRight}
                          className="h-3 w-3"
                        />
                      </a>

                      {seller.contactPhone && seller.showPhonePublicly !== false && (
                        <a
                          href={`tel:+91${seller.contactPhone}`}
                          className={`inline-flex h-9 items-center gap-1.5 px-3.5 text-xs transition ${templateStyles.secondaryBtn}`}
                        >
                          <FontAwesomeIcon
                            icon={faPhone}
                            className="h-3 w-3"
                          />
                          +91 {seller.contactPhone}
                        </a>
                      )}
                    </div>
                  </div>

                  <div
                    className={`relative min-h-[240px] border-t sm:min-h-[280px] ${templateStyles.section} bg-slate-100`}
                  >
                    {embedMapUrl ? (
                      <iframe
                        title={`${seller.businessName} location map`}
                        src={embedMapUrl}
                        loading="lazy"
                        referrerPolicy="no-referrer-when-downgrade"
                        className="h-full min-h-[240px] w-full border-0 sm:min-h-[280px]"
                      />
                    ) : (
                      <a
                        href={directionsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex h-full min-h-[220px] w-full flex-col items-center justify-center gap-2 bg-gradient-to-br from-slate-100 to-slate-200/70 p-6 text-center transition hover:from-slate-200/70"
                      >
                        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#0F172A] shadow-sm">
                          <FontAwesomeIcon
                            icon={faLocationDot}
                            className="h-5 w-5"
                          />
                        </span>
                        <span className="text-xs font-semibold text-[#0F172A]">
                          Open location on Google Maps →
                        </span>
                      </a>
                    )}
                  </div>
                </div>
              </div>
            </section>
          );
        })()}

        {/* Quiet Store Info & Legal Footer — Vertically Stacked Contact Details */}
        <footer className={`mt-10 space-y-4 border-t pt-6 text-xs ${templateStyles.footer}`}>
          {seller.bio && (
            <p className="max-w-xl leading-relaxed text-[#475569]">{seller.bio}</p>
          )}
          <div className="flex flex-col items-start gap-2">
            <span
              suppressHydrationWarning
              className="inline-flex items-center gap-2 text-[#475569]"
            >
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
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
                className="font-mono-tabular inline-flex items-center gap-2 hover:text-[#0F172A] hover:underline"
              >
                <FontAwesomeIcon icon={faPhone} className="h-3 w-3 shrink-0 opacity-60" />
                +91 {seller.contactPhone}
              </a>
            )}
            {seller.contactEmail && (
              <a
                href={`mailto:${seller.contactEmail}`}
                className="inline-flex items-center gap-2 hover:text-[#0F172A] hover:underline"
              >
                {seller.contactEmail}
              </a>
            )}
            {seller.shopLocation && (
              <div className="flex flex-wrap items-center gap-1.5">
                <FontAwesomeIcon icon={faLocationDot} className="h-3 w-3 shrink-0 opacity-60" />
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
              </div>
            )}
            {socialEntries.length > 0 && (
              <div className="flex flex-wrap items-center gap-3 pt-0.5">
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
            )}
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
      </div>

      {showOrdersDrawer && (
        <BuyerOrdersDrawer
          template={seller.template}
          onClose={() => setShowOrdersDrawer(false)}
        />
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
