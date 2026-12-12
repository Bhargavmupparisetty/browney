"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowRight,
  faBolt,
  faBoxOpen,
  faCircleCheck,
  faCircleQuestion,
  faComments,
  faGlobe,
  faLayerGroup,
  faQrcode,
  faReceipt,
  faShieldHalved,
  faStar,
  faTruckFast,
} from "@fortawesome/free-solid-svg-icons";
import {
  faInstagram,
  faXTwitter,
  faYoutube,
} from "@fortawesome/free-brands-svg-icons";
import type { IconDefinition } from "@fortawesome/fontawesome-svg-core";
import { AskQuestionModal } from "@/components/storefront/AskQuestionModal";
import { CheckoutModal } from "@/components/storefront/CheckoutModal";
import { TopAmbientAurora } from "@/components/ui/BrandIcons";
import {
  getRecentOrdersForStore,
  saveDeviceStorefrontSnapshot,
  type DeviceRecentOrder,
} from "@/lib/cache/device-cache";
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
  const [selectedProductForBuy, setSelectedProductForBuy] =
    useState<Product | null>(null);
  const [selectedProductForQna, setSelectedProductForQna] =
    useState<Product | null>(null);
  const [recentOrders, setRecentOrders] = useState<DeviceRecentOrder[]>([]);

  useEffect(() => {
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

  return (
    <div className="relative isolate min-h-screen overflow-hidden bg-white text-[#0F172A]">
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

      <div className="mx-auto max-w-5xl px-6 py-10 sm:px-8 sm:py-14">
        {/* Clean White Header with Morning Brief Typography & Animated Live Presence */}
        <header className="animate-fade-up border-b border-slate-200/80 pb-10">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div className="max-w-2xl">
              {/* Live Seller Presence Pill with Animated Radar Ping */}
              <div className="mb-4 inline-flex items-center gap-2.5 rounded-full border border-slate-200/80 bg-white/90 px-3.5 py-1.5 text-xs shadow-2xs backdrop-blur-xs">
                <span className="relative flex h-2.5 w-2.5">
                  {presence.statusTone === "live" && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                  )}
                  <span
                    className={`relative inline-flex h-2.5 w-2.5 rounded-full ${
                      presence.statusTone === "live"
                        ? "bg-emerald-600"
                        : presence.statusTone === "quiet"
                          ? "bg-amber-500"
                          : "bg-slate-400"
                    }`}
                  />
                </span>
                <span className="font-medium text-[#0F172A]">
                  {presence.headline}
                </span>
                <span className="hidden text-[#475569] sm:inline">
                  · {presence.subline}
                </span>
              </div>

              <h1 className="font-display-brief text-4xl font-bold text-[#0F172A] sm:text-5xl">
                {seller.businessName}
              </h1>

              {seller.bio && (
                <p className="mt-3.5 text-base leading-relaxed text-[#475569] sm:text-lg">
                  {seller.bio}
                </p>
              )}

              {seller.goals && (
                <div className="mt-4 inline-flex items-center gap-2 rounded-xl border border-slate-200/80 bg-[#F8FAFC] px-4 py-2.5 text-sm text-[#475569]">
                  <FontAwesomeIcon
                    icon={faTruckFast}
                    className="h-3.5 w-3.5 shrink-0 text-[#0F172A]"
                  />
                  <span>{seller.goals}</span>
                </div>
              )}
            </div>

            {/* Trust Properties & Brand Social Links */}
            <div className="shrink-0 space-y-3">
              <div className="flex flex-wrap gap-2">
                {seller.reviewCount > 0 ? (
                  <div className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2 text-sm font-medium text-[#0F172A] shadow-2xs">
                    <FontAwesomeIcon
                      icon={faStar}
                      className="h-3.5 w-3.5 text-amber-400"
                    />
                    <span className="font-mono-tabular font-semibold">
                      {seller.ratingAvg.toFixed(1)}
                    </span>
                    <span className="text-xs text-[#475569]">
                      ({seller.reviewCount} verified)
                    </span>
                  </div>
                ) : (
                  <div className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3.5 py-2 text-xs font-medium text-emerald-800">
                    <FontAwesomeIcon
                      icon={faShieldHalved}
                      className="h-3.5 w-3.5 text-emerald-600"
                    />
                    <span>Direct UPI · UTR Verified</span>
                  </div>
                )}
              </div>

              {socialEntries.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {socialEntries.map(([platform, rawUrl]) => {
                    const href = rawUrl.startsWith("http")
                      ? rawUrl
                      : `https://${rawUrl.replace(/^@/, "instagram.com/")}`;
                    const { icon, accentClass } = socialIconForPlatform(platform);
                    return (
                      <a
                        key={platform}
                        href={href}
                        target="_blank"
                        rel="noreferrer"
                        className="group inline-flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2 text-xs font-medium capitalize text-[#0F172A] shadow-2xs transition-all hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-xs"
                      >
                        <FontAwesomeIcon
                          icon={icon}
                          className={`h-3.5 w-3.5 transition-transform duration-300 group-hover:scale-115 ${accentClass}`}
                        />
                        <span>{platform}</span>
                      </a>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </header>

        {/* =====================================================================
            SECTION 1: PRODUCTS (With Clear Property Chips & Micro-Animations)
            ===================================================================== */}
        <section className="py-12">
          <div className="mb-7 flex items-baseline justify-between">
            <div className="group flex items-center gap-2.5">
              <FontAwesomeIcon
                icon={faBoxOpen}
                className="h-5 w-5 text-[#0F172A] transition-transform duration-300 group-hover:scale-125"
              />
              <h2 className="font-display-brief text-2xl font-bold text-[#0F172A] sm:text-3xl">
                Products
              </h2>
            </div>
            <span className="font-mono-tabular rounded-full bg-[#F5F5F7] px-3 py-1 text-xs font-medium text-[#475569]">
              {products.length} {products.length === 1 ? "item" : "items"}
            </span>
          </div>

          {products.length === 0 ? (
            <div className="rounded-2xl border border-slate-200/80 bg-[#FAFAFC] p-12 text-center text-sm text-[#475569]">
              New items are being added soon. Check back shortly.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-7 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((product) => {
                const isAvailable =
                  product.inStock &&
                  (product.stockCount === null || product.stockCount > 0);
                const itemFaqs = publicQna.filter(
                  (q) => q.productId === product.id && q.answer
                );

                return (
                  <article
                    key={product.id}
                    className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/80 bg-white transition-all duration-300 hover:-translate-y-1 hover:border-slate-300 hover:shadow-xl hover:shadow-slate-900/[0.06]"
                  >
                    <div>
                      <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#F5F5F7]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={product.imageUrl}
                          alt={product.title}
                          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
                        />
                        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                          <span className="inline-flex items-center gap-1 rounded-lg bg-white/95 px-2.5 py-1 text-[11px] font-medium text-[#0F172A] shadow-xs backdrop-blur-xs">
                            <FontAwesomeIcon
                              icon={
                                product.productType === "DIGITAL"
                                  ? faBolt
                                  : faTruckFast
                              }
                              className={`h-3 w-3 ${
                                product.productType === "DIGITAL"
                                  ? "text-amber-500"
                                  : "text-sky-600"
                              }`}
                            />
                            {product.productType === "DIGITAL"
                              ? "Instant Digital"
                              : "Courier Delivery"}
                          </span>

                          {product.stockCount === 1 && isAvailable && (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A]/90 px-2.5 py-1 text-[11px] font-medium text-white shadow-xs backdrop-blur-xs">
                              <FontAwesomeIcon
                                icon={faLayerGroup}
                                className="h-2.5 w-2.5 text-emerald-400"
                              />
                              1 of 1 Exclusive
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="p-5">
                        <div className="flex items-start justify-between gap-3">
                          <h3 className="font-display-brief text-lg font-bold text-[#0F172A]">
                            {product.title}
                          </h3>
                          <span className="font-mono-tabular shrink-0 rounded-lg bg-[#F5F5F7] px-2.5 py-1 text-base font-bold text-[#0F172A]">
                            {formatInr(product.priceInr)}
                          </span>
                        </div>

                        <p className="mt-2.5 text-sm leading-relaxed text-[#475569]">
                          {product.description}
                        </p>

                        {/* Explicit Scannable Card Property Chips */}
                        <div className="mt-4 flex flex-wrap gap-1.5 border-t border-slate-100 pt-3.5 text-[11px] font-medium text-[#475569]">
                          <span className="inline-flex items-center gap-1 rounded-lg bg-[#F8FAFC] px-2.5 py-1 ring-1 ring-slate-200/70">
                            <FontAwesomeIcon
                              icon={faQrcode}
                              className="h-2.5 w-2.5 text-emerald-600"
                            />
                            0% Fee UPI
                          </span>

                          <span className="inline-flex items-center gap-1 rounded-lg bg-[#F8FAFC] px-2.5 py-1 ring-1 ring-slate-200/70">
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                isAvailable ? "bg-emerald-500" : "bg-slate-400"
                              }`}
                            />
                            {isAvailable
                              ? product.stockCount !== null
                                ? `${product.stockCount} in stock`
                                : "In stock"
                              : "Sold out"}
                          </span>

                          <span className="inline-flex items-center gap-1 rounded-lg bg-[#F8FAFC] px-2.5 py-1 ring-1 ring-slate-200/70">
                            <FontAwesomeIcon
                              icon={faShieldHalved}
                              className="h-2.5 w-2.5 text-indigo-600"
                            />
                            UTR Receipt
                          </span>
                        </div>

                        {itemFaqs.length > 0 && (
                          <div className="mt-3.5 space-y-2 rounded-xl bg-[#F8FAFC] p-3 text-xs leading-relaxed">
                            {itemFaqs.slice(0, 2).map((faq) => (
                              <div key={faq.id}>
                                <p className="font-medium text-[#0F172A]">
                                  Q: {faq.question}
                                </p>
                                <p className="text-[#475569]">A: {faq.answer}</p>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Slim Apple-Style Rectangular Rounded Action Buttons */}
                    <div className="space-y-2 px-5 pb-5">
                      {isAvailable ? (
                        <button
                          type="button"
                          onClick={() => setSelectedProductForBuy(product)}
                          className="group/btn flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-4 text-xs font-medium text-white shadow-2xs transition-all hover:bg-[#1E293B] active:scale-[0.99] sm:text-sm"
                        >
                          <span>Buy Now · {formatInr(product.priceInr)}</span>
                          <FontAwesomeIcon
                            icon={faArrowRight}
                            className="h-3 w-3 transition-transform duration-300 group-hover/btn:translate-x-1"
                          />
                        </button>
                      ) : (
                        <div className="flex h-9 w-full items-center justify-center rounded-lg bg-[#F5F5F7] px-4 text-xs font-medium text-[#64748B] sm:text-sm">
                          Sold Out
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => setSelectedProductForQna(product)}
                        className="group/qna flex h-8.5 w-full items-center justify-center gap-2 rounded-lg bg-[#F5F5F7] px-4 text-xs font-medium text-[#0F172A] transition-all hover:bg-[#E8E8ED] active:scale-[0.99]"
                      >
                        <FontAwesomeIcon
                          icon={faComments}
                          className="h-3.5 w-3.5 text-[#475569] transition-transform duration-300 group-hover/qna:scale-120"
                        />
                        <span>Ask a Question</span>
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* =====================================================================
            SECTION 2: VERIFIED REVIEWS
            ===================================================================== */}
        <section className="border-t border-slate-200/80 py-12">
          <div className="mb-7 flex flex-wrap items-baseline justify-between gap-2">
            <div className="group flex items-start gap-2.5">
              <FontAwesomeIcon
                icon={faCircleCheck}
                className="mt-1.5 h-5 w-5 text-emerald-600 transition-transform duration-300 group-hover:scale-125"
              />
              <div>
                <h2 className="font-display-brief text-2xl font-bold text-[#0F172A] sm:text-3xl">
                  Verified Reviews
                </h2>
                <p className="mt-0.5 text-sm text-[#475569]">
                  Submitted exclusively by buyers with confirmed UPI purchases.
                </p>
              </div>
            </div>
            <span className="font-mono-tabular rounded-full bg-[#F5F5F7] px-3 py-1 text-xs font-medium text-[#475569]">
              {reviews.length} {reviews.length === 1 ? "review" : "reviews"}
            </span>
          </div>

          {reviews.length === 0 ? (
            <p className="text-sm text-[#64748B]">No verified buyer reviews yet.</p>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
              {reviews.map((rev) => (
                <article
                  key={rev.id}
                  className="group rounded-2xl border border-slate-200/80 bg-[#FAFAFC] p-6 transition-all duration-300 hover:-translate-y-0.5 hover:bg-white hover:shadow-lg hover:shadow-slate-900/[0.04]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      {Array.from({ length: 5 }).map((_, idx) => (
                        <FontAwesomeIcon
                          key={idx}
                          icon={faStar}
                          className={`h-3.5 w-3.5 ${
                            idx < rev.rating ? "text-amber-400" : "text-slate-200"
                          }`}
                        />
                      ))}
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-600/20">
                      <FontAwesomeIcon
                        icon={faCircleCheck}
                        className="h-3 w-3 transition-transform duration-300 group-hover:scale-110"
                      />
                      Verified Buyer
                    </span>
                  </div>

                  <p className="mt-3.5 text-sm leading-relaxed text-[#0F172A]">
                    &ldquo;{rev.comment}&rdquo;
                  </p>

                  <div className="mt-4 flex items-center justify-between border-t border-slate-200/70 pt-3 text-xs text-[#475569]">
                    <span>
                      <strong className="font-medium text-[#0F172A]">
                        {rev.buyerName}
                      </strong>{" "}
                      · {rev.productTitle}
                    </span>
                    <span className="font-mono-tabular text-[11px] text-[#64748B]">
                      {formatIstDateTime(rev.createdAt).split(",")[0]}
                    </span>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        {/* =====================================================================
            SECTION 3: BUYER Q&A
            ===================================================================== */}
        <section className="border-t border-slate-200/80 py-12">
          <div className="group mb-7 flex items-start gap-2.5">
            <FontAwesomeIcon
              icon={faCircleQuestion}
              className="mt-1.5 h-5 w-5 text-sky-600 transition-transform duration-300 group-hover:scale-125"
            />
            <div>
              <h2 className="font-display-brief text-2xl font-bold text-[#0F172A] sm:text-3xl">
                Questions &amp; Answers
              </h2>
              <p className="mt-0.5 text-sm text-[#475569]">
                Helpful answers published by {seller.businessName}.
              </p>
            </div>
          </div>

          {publicQna.length === 0 ? (
            <p className="text-sm text-[#64748B]">
              Have a question about sizing, delivery, or details? Tap &ldquo;Ask a
              Question&rdquo; on any product above.
            </p>
          ) : (
            <div className="divide-y divide-slate-200/80 overflow-hidden rounded-2xl border border-slate-200/80 bg-white">
              {publicQna.map((item) => (
                <div
                  key={item.id}
                  className="p-6 transition-colors hover:bg-[#FAFAFC]"
                >
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#F5F5F7] px-2.5 py-0.5 text-[11px] font-medium text-[#475569]">
                    <FontAwesomeIcon icon={faBoxOpen} className="h-2.5 w-2.5" />
                    {item.productTitle}
                  </span>
                  <p className="font-display-brief mt-2 text-base font-bold text-[#0F172A]">
                    {item.question}
                  </p>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#475569]">
                    {item.answer}
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        <footer className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-6 text-xs text-[#64748B]">
          <span>Powered by Gloombook · Zero-Commission Storefront</span>
          <Link href="/" className="font-medium text-[#0F172A] hover:underline">
            Create Your Storefront →
          </Link>
        </footer>
      </div>

      {selectedProductForBuy && (
        <CheckoutModal
          seller={seller}
          product={selectedProductForBuy}
          onClose={() => setSelectedProductForBuy(null)}
        />
      )}

      {selectedProductForQna && (
        <AskQuestionModal
          seller={seller}
          product={selectedProductForQna}
          onClose={() => setSelectedProductForQna(null)}
        />
      )}
    </div>
  );
}
