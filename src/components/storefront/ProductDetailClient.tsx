"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  MapPin,
  MessageSquare,
  Play,
  Share2,
  Star,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { AskQuestionModal } from "@/components/storefront/AskQuestionModal";
import { CheckoutModal } from "@/components/storefront/CheckoutModal";
import { PushSubscribeButton } from "@/components/storefront/PushSubscribeButton";
import { resolveEffectiveStorefrontTheme } from "@/config/plans";
import { getStorefrontTemplate } from "@/config/storefront-templates";
import { pingStorefrontVisitOnce } from "@/lib/cache/device-cache";
import { formatInr, formatIstDateTime } from "@/lib/time";
import {
  getProductMediaItems,
  type Product,
  type ProductQnA,
  type SellerProfile,
  type VerifiedReview,
} from "@/types/domain";

interface ProductDetailClientProps {
  seller: SellerProfile;
  product: Product;
  reviews: VerifiedReview[];
  publicQna: ProductQnA[];
}

export function ProductDetailClient({
  seller,
  product,
  reviews,
  publicQna,
}: ProductDetailClientProps) {
  const mediaItems = getProductMediaItems(product);
  const gallery = mediaItems
    .filter((m) => m.kind === "image")
    .map((m) => m.url);

  const [photoIdx, setPhotoIdx] = useState(0);
  const [swipeStartX, setSwipeStartX] = useState<number | null>(null);
  const [videoPlaying, setVideoPlaying] = useState(false);
  const [videoMuted, setVideoMuted] = useState(true);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [zoomed, setZoomed] = useState(false);
  const [showCheckout, setShowCheckout] = useState(false);
  const [showAskQna, setShowAskQna] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [activeInfoTab, setActiveInfoTab] = useState<"reviews" | "qna">(
    reviews.length > 0 ? "reviews" : "qna"
  );
  const [expandedQnaIds, setExpandedQnaIds] = useState<Record<string, boolean>>({});
  const selectedTheme = getStorefrontTemplate(
    resolveEffectiveStorefrontTheme(seller)
  );
  const themeStyles = selectedTheme.styles;
  const isPerformance = selectedTheme.id === "PERFORMANCE_PRO";
  const isStreet =
    selectedTheme.id === "STREET_DROP" || selectedTheme.id === "INDIE_ZINE";
  const isSerif =
    selectedTheme.id === "WARM_EDITORIAL" || selectedTheme.id === "ATELIER_GALLERY";

  const isAvailable =
    product.inStock && (product.stockCount === null || product.stockCount > 0);
  const avgRating =
    reviews.length > 0
      ? (reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length).toFixed(1)
      : null;

  const anyOverlayOpen = lightboxOpen || showCheckout || showAskQna;

  useEffect(() => {
    pingStorefrontVisitOnce(seller.id);
  }, [seller.id]);

  useEffect(() => {
    if (!anyOverlayOpen || typeof window === "undefined") return;
    window.history.pushState({ gloombookOverlay: true }, "");

    function handlePopState() {
      setLightboxOpen(false);
      setZoomed(false);
      setShowCheckout(false);
      setShowAskQna(false);
    }

    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, [anyOverlayOpen]);

  useEffect(() => {
    if (!lightboxOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setLightboxOpen(false);
        setZoomed(false);
      } else if (e.key === "ArrowRight" && gallery.length > 1) {
        setPhotoIdx((i) => (i + 1) % gallery.length);
      } else if (e.key === "ArrowLeft" && gallery.length > 1) {
        setPhotoIdx((i) => (i - 1 + gallery.length) % gallery.length);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [lightboxOpen, gallery.length]);

  async function handleShare() {
    if (typeof window === "undefined") return;
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: `${product.title} — ${seller.businessName}`, url });
        return;
      } catch {
        // User cancelled or share unsupported
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  }

  const deliveryLabel =
    product.productType === "PICKUP"
      ? "Store Pickup Only"
      : product.productType === "BOTH"
        ? "Courier Delivery or Store Pickup"
        : product.productType === "DIGITAL"
          ? "Digital Delivery"
          : "Courier Delivery";

  return (
    <div className={`min-h-screen pb-24 lg:pb-12 ${themeStyles.page}`}>
      {/* Theme-Aware Compact Top Bar — Reactive two-row on narrow mobile */}
      <header className={`sticky top-0 z-20 ${themeStyles.topBar}`}>
        <div className="mx-auto flex max-w-[1440px] flex-col gap-2 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:px-6 sm:py-3 lg:px-8">
          <Link
            href={`/gloombook/${seller.slug}`}
            className={`inline-flex min-w-0 items-center gap-2 text-[clamp(0.875rem,3.8vw,1rem)] font-medium ${themeStyles.topBarText} hover:opacity-80`}
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span className={`truncate ${themeStyles.title} ${themeStyles.topBarText}`}>
              {seller.businessName}
            </span>
          </Link>

          <div className="flex shrink-0 items-center gap-2 self-end sm:self-auto">
            <PushSubscribeButton
              sellerId={seller.id}
              businessName={seller.businessName}
              className={`inline-flex h-8 shrink-0 items-center gap-1.5 px-3.5 text-xs font-semibold transition ${
                isPerformance
                  ? "rounded-full border border-white/20 bg-white/10 text-white hover:bg-white/20"
                  : themeStyles.secondaryBtn
              }`}
            />

            <button
              type="button"
              onClick={handleShare}
              className={`inline-flex h-8 shrink-0 items-center gap-1.5 px-3 text-xs transition ${
                isPerformance
                  ? "rounded-full border border-white/20 bg-white/10 font-medium text-white hover:bg-white/20"
                  : themeStyles.secondaryBtn
              }`}
            >
              {copiedLink ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                  Copied
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5" />
                  Share
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-12">
          {/* Left: Full-Size Zoomable Photo & Video Gallery */}
          <div className="space-y-3 lg:col-span-7">
            <div
              className={`group relative aspect-[4/5] max-h-[680px] w-full overflow-hidden sm:aspect-square ${themeStyles.surface} ${themeStyles.image} ${
                mediaItems[photoIdx]?.kind === "video" ? "" : "cursor-zoom-in"
              }`}
              onClick={() => {
                if (mediaItems[photoIdx]?.kind === "video") return;
                setZoomed(false);
                setLightboxOpen(true);
              }}
              onTouchStart={(e) => {
                if (mediaItems.length > 1) {
                  setSwipeStartX(e.touches[0]?.clientX ?? null);
                }
              }}
              onTouchEnd={(e) => {
                if (mediaItems.length <= 1 || swipeStartX === null) return;
                const endX = e.changedTouches[0]?.clientX ?? swipeStartX;
                const delta = endX - swipeStartX;
                setSwipeStartX(null);
                if (Math.abs(delta) > 40) {
                  e.stopPropagation();
                  setPhotoIdx((i) =>
                    delta < 0
                      ? (i + 1) % mediaItems.length
                      : (i - 1 + mediaItems.length) % mediaItems.length
                  );
                }
              }}
            >
              {mediaItems[photoIdx]?.kind === "video" ? (
                <div
                  className="relative h-full w-full cursor-pointer bg-black"
                  onClick={(e) => {
                    e.stopPropagation();
                    const el = videoRef.current;
                    if (!el) return;
                    if (el.paused) {
                      void el.play().catch(() => undefined);
                    } else {
                      el.pause();
                    }
                  }}
                >
                  <video
                    ref={videoRef}
                    src={mediaItems[photoIdx]!.url}
                    autoPlay
                    loop
                    muted={videoMuted}
                    playsInline
                    disablePictureInPicture
                    onContextMenu={(e) => e.preventDefault()}
                    onPlay={() => setVideoPlaying(true)}
                    onPause={() => setVideoPlaying(false)}
                    className="h-full w-full bg-black object-contain"
                  />
                  {!videoPlaying && (
                    <span className="pointer-events-none absolute top-1/2 left-1/2 flex h-12 w-12 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-xs">
                      <Play className="ml-0.5 h-5 w-5" />
                    </span>
                  )}
                  <button
                    type="button"
                    aria-label={videoMuted ? "Unmute video" : "Mute video"}
                    onClick={(e) => {
                      e.stopPropagation();
                      setVideoMuted((m) => !m);
                    }}
                    className="absolute right-3 bottom-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white backdrop-blur-xs transition hover:bg-black/80"
                  >
                    {videoMuted ? (
                      <VolumeX className="h-3.5 w-3.5" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                </div>
              ) : (
                <>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={mediaItems[photoIdx]?.url || gallery[0]!}
                    alt={product.title}
                    className="h-full w-full object-contain transition-transform duration-300 group-hover:scale-[1.02]"
                  />
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/95 px-2.5 py-1 text-[11px] font-medium text-[#111111] shadow-xs absolute right-3 bottom-3">
                    <ZoomIn className="h-3.5 w-3.5" />
                    Tap to zoom
                  </span>
                </>
              )}

              {mediaItems.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous media"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPhotoIdx((i) => (i - 1 + mediaItems.length) % mediaItems.length);
                    }}
                    className="absolute top-1/2 left-3 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-[#111111] shadow-sm hover:bg-white"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next media"
                    onClick={(e) => {
                      e.stopPropagation();
                      setPhotoIdx((i) => (i + 1) % mediaItems.length);
                    }}
                    className="absolute top-1/2 right-3 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-[#111111] shadow-sm hover:bg-white"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <span className="tabular-nums absolute top-3 left-3 rounded-full bg-black/65 px-2.5 py-0.5 text-[11px] font-medium text-white">
                    {photoIdx + 1} / {mediaItems.length}
                  </span>
                </>
              )}
            </div>

            {mediaItems.length > 1 && (
              <div className="flex gap-2.5 overflow-x-auto pb-1">
                {mediaItems.map((item, idx) => (
                  <button
                    key={`${item.url}-${idx}`}
                    type="button"
                    onClick={() => setPhotoIdx(idx)}
                    className={`h-20 w-20 shrink-0 overflow-hidden border transition ${
                      isStreet ? "rounded-none border-2" : "rounded-xl"
                    } ${themeStyles.image} ${
                      idx === photoIdx
                        ? "border-[#111111] ring-2 ring-[#111111]/20"
                        : "border-slate-200 opacity-75 hover:opacity-100"
                    }`}
                  >
                    {item.kind === "video" ? (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-1 bg-[#111111] text-white">
                        <Play className="h-4 w-4" />
                        <span className="text-[10px] font-medium">Video</span>
                      </div>
                    ) : (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={item.url}
                        alt={`${product.title} view ${idx + 1}`}
                        className="h-full w-full object-cover"
                      />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Right: Details, Variants, Buy CTA, Reviews & Q&A */}
          <div className="space-y-6 lg:col-span-5">
            <div className={`space-y-5 p-5 sm:p-6 ${themeStyles.surface}`}>
            <div>
              <div className={`flex flex-wrap items-center gap-2 text-xs ${themeStyles.muted}`}>
                <span className={`px-2.5 py-0.5 text-[11px] ${themeStyles.badge}`}>
                  {deliveryLabel}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isAvailable ? "bg-emerald-500" : "bg-slate-400"
                    }`}
                  />
                  {isAvailable
                    ? product.stockCount !== null
                      ? `${product.stockCount} left`
                      : "In stock"
                    : "Sold out"}
                </span>
                {avgRating && (
                  <span className={`inline-flex items-center gap-1 font-medium ${themeStyles.ink}`}>
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                    {avgRating} ({reviews.length})
                  </span>
                )}
              </div>

              <h1
                className={`mt-3 text-2xl tracking-tight sm:text-3xl ${themeStyles.ink} ${
                  isSerif
                    ? "font-serif font-medium"
                    : isStreet
                      ? "font-display-brief font-black uppercase"
                      : "font-display-brief font-bold"
                }`}
              >
                {product.title}
              </h1>

              <p className={`font-mono-tabular mt-2 text-2xl font-bold ${themeStyles.ink}`}>
                {formatInr(product.priceInr)}
              </p>
            </div>

            {product.variants && product.variants.length > 0 && (
              <div>
                <p className={`mb-2 text-xs font-semibold ${themeStyles.ink}`}>
                  Available Sizes / Variants
                </p>
                <div className="flex flex-wrap gap-2">
                  {product.variants.map((v) => (
                    <span
                      key={v}
                      className={`px-3 py-1.5 text-xs ${themeStyles.badge}`}
                    >
                      {v}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Primary Buy CTA (desktop inline) */}
            <div className="hidden space-y-2.5 lg:block">
              {isAvailable ? (
                <button
                  type="button"
                  onClick={() => setShowCheckout(true)}
                  className={`flex h-12 w-full items-center justify-center gap-2 px-6 text-sm transition ${themeStyles.primaryCta}`}
                >
                  Buy Now · {formatInr(product.priceInr)}
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <div className="flex h-12 w-full items-center justify-center rounded-xl bg-slate-100 text-sm font-medium text-[#52525B]">
                  Sold Out
                </div>
              )}

              <button
                type="button"
                onClick={() => setShowAskQna(true)}
                className={`flex h-10 w-full items-center justify-center gap-2 px-4 text-xs transition ${themeStyles.secondaryBtn}`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                Ask a Question
              </button>
            </div>

            <div className={`border-t pt-5 ${themeStyles.section}`}>
              <h2 className={`text-xs font-semibold uppercase tracking-wide ${themeStyles.muted}`}>
                Description
              </h2>
              <p className={`mt-2 whitespace-pre-wrap text-sm leading-relaxed ${themeStyles.ink}`}>
                {product.description}
              </p>
            </div>

            {(product.productType === "PICKUP" || product.productType === "BOTH") &&
              (seller.shopLocation || seller.shopMapUrl) && (
                <div className={`flex items-center justify-between gap-3 px-4 py-3 text-xs ${themeStyles.badge}`}>
                  <span className="flex min-w-0 items-center gap-2">
                    <MapPin className="h-4 w-4 shrink-0" />
                    <span className="truncate">
                      {seller.shopLocation || seller.businessName}
                    </span>
                  </span>
                  {seller.shopMapUrl && (
                    <a
                      href={seller.shopMapUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="shrink-0 font-semibold underline"
                    >
                      Map →
                    </a>
                  )}
                </div>
              )}

            {/* Mobile Ask a Question link */}
            <div className="lg:hidden">
              <button
                type="button"
                onClick={() => setShowAskQna(true)}
                className={`flex h-10 w-full items-center justify-center gap-2 px-4 text-xs transition ${themeStyles.secondaryBtn}`}
              >
                <MessageSquare className="h-3.5 w-3.5" />
                Ask a Question
              </button>
            </div>
            </div>
          </div>
        </div>

        {/* Clean Editorial Reviews & Q&A — Down Left, Flat Tabs, Single-Line Dividers (No Bubbles) */}
        {(reviews.length > 0 || publicQna.length > 0) && (
          <section className="mt-12 border-t border-[#E4E4E7] pt-8">
            <div className="mb-3 flex items-center gap-10 border-b border-[#E4E4E7]">
              <button
                type="button"
                onClick={() => setActiveInfoTab("reviews")}
                className={`-mb-px border-b-2 pb-2.5 text-sm font-medium transition ${
                  activeInfoTab === "reviews"
                    ? "border-[#111111] text-[#111111]"
                    : "border-transparent text-[#52525B] hover:text-[#111111]"
                }`}
              >
                Reviews ({reviews.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveInfoTab("qna")}
                className={`-mb-px border-b-2 pb-2.5 text-sm font-medium transition ${
                  activeInfoTab === "qna"
                    ? "border-[#111111] text-[#111111]"
                    : "border-transparent text-[#52525B] hover:text-[#111111]"
                }`}
              >
                Q&amp;A ({publicQna.length})
              </button>
            </div>

            {activeInfoTab === "reviews" ? (
              reviews.length === 0 ? (
                <p className="py-6 text-xs text-[#52525B]">
                  No verified reviews for this item yet.
                </p>
              ) : (
                <div className="divide-y divide-[#E4E4E7]">
                  {reviews.map((rev) => (
                    <article key={rev.id} className="py-4 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-0.5">
                          {Array.from({ length: 5 }).map((_, idx) => (
                            <Star
                              key={idx}
                              className={`h-3.5 w-3.5 ${
                                idx < rev.rating
                                  ? "fill-amber-400 text-amber-400"
                                  : "text-slate-200"
                              }`}
                            />
                          ))}
                        </div>
                        <span className="text-xs text-[#52525B]">
                          {formatIstDateTime(rev.createdAt).split(",")[0]}
                        </span>
                      </div>
                      <p className="mt-2 leading-relaxed text-[#111111]">
                        {rev.comment}
                      </p>
                      <p className="mt-1.5 text-xs text-[#52525B]">
                        {rev.buyerName} · Verified Buyer
                      </p>
                    </article>
                  ))}
                </div>
              )
            ) : publicQna.length === 0 ? (
              <p className="py-6 text-xs text-[#52525B]">
                No answered questions yet.
              </p>
            ) : (
              <div className="divide-y divide-[#E4E4E7]">
                {publicQna.map((faq) => {
                  const isOpen = Boolean(expandedQnaIds[faq.id]);
                  return (
                    <div key={faq.id}>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedQnaIds((prev) => ({
                            ...prev,
                            [faq.id]: !prev[faq.id],
                          }))
                        }
                        aria-expanded={isOpen}
                        className="flex w-full items-center justify-between gap-3 py-3.5 text-left text-sm font-medium text-[#111111] transition hover:opacity-75"
                      >
                        <span>{faq.question}</span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-[#52525B] transition-transform ${
                            isOpen ? "rotate-180" : ""
                          }`}
                        />
                      </button>
                      {isOpen && (
                        <p className="pb-4 text-sm leading-relaxed text-[#52525B]">
                          {faq.answer}
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>

      {/* Sticky Bottom Buy Bar (Mobile) */}
      <div className={`fixed inset-x-0 bottom-0 z-30 border-t px-4 py-3 backdrop-blur lg:hidden ${themeStyles.topBar}`}>
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-3">
          <div>
            <p className={`text-[11px] ${isPerformance ? "text-slate-300" : themeStyles.muted}`}>Price</p>
            <p className={`font-mono-tabular text-base font-bold ${themeStyles.topBarText}`}>
              {formatInr(product.priceInr)}
            </p>
          </div>
          {isAvailable ? (
            <button
              type="button"
              onClick={() => setShowCheckout(true)}
              className={`flex h-11 flex-1 max-w-[220px] items-center justify-center gap-2 px-5 text-sm transition ${themeStyles.primaryCta}`}
            >
              Buy Now
              <ArrowRight className="h-4 w-4" />
            </button>
          ) : (
            <div className="flex h-11 flex-1 max-w-[220px] items-center justify-center rounded-xl bg-slate-100 text-sm font-medium text-[#52525B]">
              Sold Out
            </div>
          )}
        </div>
      </div>

      {/* Fullscreen Zoom Lightbox */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-50 flex flex-col bg-black/95 text-white"
          role="dialog"
          aria-modal="true"
        >
          <div className="flex items-center justify-between px-4 py-3">
            <span className="tabular-nums text-xs text-white/80">
              {photoIdx + 1} / {gallery.length}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setZoomed((z) => !z)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-white/15 px-3.5 text-xs font-medium text-white hover:bg-white/25"
              >
                {zoomed ? (
                  <>
                    <ZoomOut className="h-4 w-4" />
                    Fit
                  </>
                ) : (
                  <>
                    <ZoomIn className="h-4 w-4" />
                    Zoom 2×
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setLightboxOpen(false);
                  setZoomed(false);
                }}
                aria-label="Close image viewer"
                className="p-1.5 text-white/80 transition-colors hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div
            className="relative flex flex-1 items-center justify-center overflow-auto p-4"
            onClick={() => setZoomed((z) => !z)}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={gallery[photoIdx]!}
              alt={product.title}
              className={`transition-transform duration-200 ${
                zoomed
                  ? "max-h-none max-w-none scale-150 cursor-zoom-out sm:scale-200"
                  : "max-h-full max-w-full cursor-zoom-in object-contain"
              }`}
            />

            {gallery.length > 1 && !zoomed && (
              <>
                <button
                  type="button"
                  aria-label="Previous photo"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPhotoIdx((i) => (i - 1 + gallery.length) % gallery.length);
                  }}
                  className="absolute top-1/2 left-4 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  aria-label="Next photo"
                  onClick={(e) => {
                    e.stopPropagation();
                    setPhotoIdx((i) => (i + 1) % gallery.length);
                  }}
                  className="absolute top-1/2 right-4 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {showCheckout && (
        <CheckoutModal
          seller={seller}
          product={product}
          onClose={() => setShowCheckout(false)}
        />
      )}

      {showAskQna && (
        <AskQuestionModal
          seller={seller}
          product={product}
          onClose={() => setShowAskQna(false)}
        />
      )}
    </div>
  );
}
