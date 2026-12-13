"use client";

import type React from "react";
import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faAlignLeft,
  faCircleNotch,
  faCloudArrowUp,
  faComments,
  faFloppyDisk,
  faIndianRupeeSign,
  faLayerGroup,
  faLocationDot,
  faMagnifyingGlass,
  faPenToSquare,
  faPlus,
  faTag,
  faTrashCan,
  faVideo,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { formatInr } from "@/lib/time";
import { isValidGoogleMapsUrl } from "@/lib/validation";
import type { Product, ProductQnA, ProductType } from "@/types/domain";

export interface ProductsCatalogTabProps {
  products: Product[];
  initialSubscriberCount: number;
  productView: "list" | "form";
  setProductView: (view: "list" | "form") => void;
  editingProductId: string | null;
  resetProductForm: () => void;
  handleSaveProduct: (e: React.FormEvent) => Promise<void>;
  prodTitle: string;
  setProdTitle: (v: string) => void;
  prodPrice: string;
  setProdPrice: (v: string) => void;
  prodDesc: string;
  setProdDesc: (v: string) => void;
  prodType: ProductType;
  setProdType: (v: ProductType) => void;
  shopLocation: string;
  shopMapUrl: string;
  onSaveInlineLocation: (location: string, mapUrl: string) => Promise<void>;
  qnaList: ProductQnA[];
  onOpenQnaTab: () => void;
  prodVariants: string;
  setProdVariants: (v: string) => void;
  prodStockCount: string;
  setProdStockCount: (v: string) => void;
  prodImageUrls: string[];
  setProdImageUrls: React.Dispatch<React.SetStateAction<string[]>>;
  uploadingProdImg: boolean;
  handleProductImgUpload: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  prodVideoUrl: string;
  setProdVideoUrl: React.Dispatch<React.SetStateAction<string>>;
  uploadingProdVideo: boolean;
  handleProductVideoUpload: (e: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  bannerMsg: { tone: "ok" | "err"; text: string; scope?: string } | null;
  savingProduct: boolean;
  productSearch: string;
  setProductSearch: (v: string) => void;
  handleToggleProductStock: (productId: string) => Promise<void>;
  startEditProduct: (prod: Product) => void;
  confirmDeleteProdId: string | null;
  setConfirmDeleteProdId: (id: string | null) => void;
  deletingProdId: string | null;
  handleDeleteProduct: (productId: string) => Promise<void>;
}

export function ProductsCatalogTab({
  products,
  initialSubscriberCount,
  productView,
  setProductView,
  editingProductId,
  resetProductForm,
  handleSaveProduct,
  prodTitle,
  setProdTitle,
  prodPrice,
  setProdPrice,
  prodDesc,
  setProdDesc,
  prodType,
  setProdType,
  shopLocation,
  shopMapUrl,
  onSaveInlineLocation,
  qnaList,
  onOpenQnaTab,
  prodVariants,
  setProdVariants,
  prodStockCount,
  setProdStockCount,
  prodImageUrls,
  setProdImageUrls,
  uploadingProdImg,
  handleProductImgUpload,
  prodVideoUrl,
  setProdVideoUrl,
  uploadingProdVideo,
  handleProductVideoUpload,
  bannerMsg,
  savingProduct,
  productSearch,
  setProductSearch,
  handleToggleProductStock,
  startEditProduct,
  confirmDeleteProdId,
  setConfirmDeleteProdId,
  deletingProdId,
  handleDeleteProduct,
}: ProductsCatalogTabProps) {
  const [inlineLocOpen, setInlineLocOpen] = useState(false);
  const [locDraft, setLocDraft] = useState(shopLocation);
  const [mapDraft, setMapDraft] = useState(shopMapUrl);
  const [savingLoc, setSavingLoc] = useState(false);
  const [locErr, setLocErr] = useState<string | null>(null);
  const [visibleProductCount, setVisibleProductCount] = useState(25);

  const previewVariants = prodVariants
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean)
    .slice(0, 4);
  const previewPrice = Number(prodPrice);

  return (
    <div className="py-8">
      {productView === "form" ? (
        <div className="animate-fade-in mx-auto max-w-2xl space-y-4">
          <button
            type="button"
            onClick={() => {
              resetProductForm();
              setProductView("list");
            }}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-[#475569] transition-colors hover:bg-slate-50 hover:text-[#0F172A]"
          >
            ← Back to Products
          </button>
          <form
            onSubmit={handleSaveProduct}
            className="min-w-0 space-y-4 rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200/70 pb-3">
              <div>
                <h2 className="font-display-brief text-lg font-bold text-[#0F172A]">
                  {editingProductId ? "Edit Product" : "Add New Product"}
                </h2>
                <p className="mt-0.5 text-xs text-[#64748B]">
                  {editingProductId
                    ? "Update details, price, or stock and save changes."
                    : "Title, price, and photo are all you need to publish."}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
              <div className="min-w-0 sm:col-span-2">
                <label className="mb-1.5 block text-xs font-medium text-[#334155]">
                  Product Title <span className="text-red-500">*</span>
                </label>
                <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2 transition-colors focus-within:border-[#0F172A] focus-within:ring-2 focus-within:ring-[#0F172A]/10">
                  <FontAwesomeIcon
                    icon={faTag}
                    className="h-3.5 w-3.5 shrink-0 text-[#64748B]"
                  />
                  <input
                    type="text"
                    required
                    value={prodTitle}
                    onChange={(e) => setProdTitle(e.target.value)}
                    className="min-w-0 flex-1 bg-transparent text-sm text-[#0F172A] focus:outline-none"
                  />
                </div>
              </div>

              <div className="min-w-0">
                <label className="mb-1.5 block text-xs font-medium text-[#334155]">
                  Price (₹) <span className="text-red-500">*</span>
                </label>
                <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 transition-colors focus-within:border-[#0F172A] focus-within:ring-2 focus-within:ring-[#0F172A]/10">
                  <FontAwesomeIcon
                    icon={faIndianRupeeSign}
                    className="h-3.5 w-3.5 shrink-0 text-[#64748B]"
                  />
                  <input
                    type="number"
                    required
                    min={1}
                    value={prodPrice}
                    onChange={(e) => setProdPrice(e.target.value)}
                    className="font-mono-tabular min-w-0 flex-1 bg-transparent text-sm text-[#0F172A] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#334155]">
                Description <span className="text-red-500">*</span>
              </label>
              <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2 transition-colors focus-within:border-[#0F172A] focus-within:ring-2 focus-within:ring-[#0F172A]/10">
                <FontAwesomeIcon
                  icon={faAlignLeft}
                  className="mt-1 h-3.5 w-3.5 shrink-0 text-[#64748B]"
                />
                <textarea
                  rows={2}
                  required
                  value={prodDesc}
                  onChange={(e) => setProdDesc(e.target.value)}
                  className="min-w-0 flex-1 resize-none bg-transparent text-sm text-[#0F172A] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#334155]">
                Delivery Option
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: "PHYSICAL", label: "Deliverable" },
                    { id: "PICKUP", label: "Store Pickup" },
                    { id: "BOTH", label: "Both" },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setProdType(opt.id)}
                    className={`h-10 rounded-xl border px-3 text-xs font-medium transition-all ${
                      prodType === opt.id
                        ? "border-[#0F172A] bg-[#0F172A] text-white"
                        : "border-slate-200 bg-[#FAFAFC] text-[#475569] hover:border-slate-300 hover:text-[#0F172A]"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {(prodType === "PICKUP" || prodType === "BOTH") && (
                <div className="mt-2 space-y-2 rounded-xl border border-slate-200/80 bg-[#F8FAFC] px-3 py-2.5 text-[11px] text-[#475569]">
                  <div className="flex items-center justify-between gap-2">
                    {shopLocation.trim() || shopMapUrl.trim() ? (
                      <span className="flex min-w-0 items-center gap-1.5 truncate">
                        <FontAwesomeIcon
                          icon={faLocationDot}
                          className="h-3 w-3 shrink-0 text-emerald-600"
                        />
                        <span className="truncate">
                          Pickup spot:{" "}
                          <strong className="text-[#111111]">
                            {shopLocation.trim() || "Google Maps link set"}
                          </strong>
                        </span>
                      </span>
                    ) : (
                      <span>
                        Add your shop location so pickup buyers know where to come.
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setLocDraft(shopLocation);
                        setMapDraft(shopMapUrl);
                        setLocErr(null);
                        setInlineLocOpen((prev) => !prev);
                      }}
                      className="shrink-0 font-medium text-[#111111] underline"
                    >
                      {inlineLocOpen
                        ? "Close"
                        : shopLocation.trim() || shopMapUrl.trim()
                          ? "Edit"
                          : "Set Location"}
                    </button>
                  </div>

                  {inlineLocOpen && (
                    <div className="space-y-2 border-t border-slate-200/80 pt-2.5">
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          maxLength={220}
                          value={locDraft}
                          onChange={(e) => setLocDraft(e.target.value)}
                          placeholder="Shop / Stall Address (e.g. Indiranagar, Bengaluru)"
                          className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-[#111111] placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
                        />
                        <input
                          type="url"
                          maxLength={300}
                          value={mapDraft}
                          onChange={(e) => setMapDraft(e.target.value)}
                          placeholder="Google Maps link (optional)"
                          className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-[#111111] placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
                        />
                      </div>
                      {locErr && (
                        <p className="text-[11px] font-medium text-red-600">
                          {locErr}
                        </p>
                      )}
                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setInlineLocOpen(false)}
                          className="h-8 rounded-lg border border-slate-200 bg-white px-3 text-[11px] font-medium text-[#52525B] hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={savingLoc}
                          onClick={async () => {
                            if (mapDraft.trim() && !isValidGoogleMapsUrl(mapDraft)) {
                              setLocErr("Enter a valid Google Maps URL.");
                              return;
                            }
                            setLocErr(null);
                            setSavingLoc(true);
                            try {
                              await onSaveInlineLocation(locDraft, mapDraft);
                              setInlineLocOpen(false);
                            } catch (err) {
                              setLocErr(
                                err instanceof Error
                                  ? err.message
                                  : "Could not save location."
                              );
                            } finally {
                              setSavingLoc(false);
                            }
                          }}
                          className="h-8 rounded-lg bg-[#111111] px-3 text-[11px] font-medium text-white hover:bg-black disabled:opacity-50"
                        >
                          {savingLoc ? "Saving..." : "Save Location"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#334155]">
                Sizes / Variants{" "}
                <span className="font-normal text-[#94A3B8]">(optional)</span>
              </label>
              <input
                type="text"
                value={prodVariants}
                onChange={(e) => setProdVariants(e.target.value)}
                placeholder="S, M, L, XL"
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] placeholder:text-[#94A3B8] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/10"
              />
              <p className="mt-1 text-[11px] text-[#64748B]">
                Comma-separated options buyers can pick at checkout.
              </p>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[#334155]">
                Stock Quantity{" "}
                <span className="font-normal text-[#94A3B8]">(optional)</span>
              </label>
              <div className="flex h-10 items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 transition-colors focus-within:border-[#0F172A] focus-within:ring-2 focus-within:ring-[#0F172A]/10">
                <FontAwesomeIcon
                  icon={faLayerGroup}
                  className="h-3.5 w-3.5 shrink-0 text-[#64748B]"
                />
                <input
                  type="number"
                  min={0}
                  max={100000}
                  step={1}
                  aria-label="Stock quantity (optional)"
                  value={prodStockCount}
                  onChange={(e) => setProdStockCount(e.target.value)}
                  placeholder="Leave blank if unlimited"
                  className="tabular-nums min-w-0 flex-1 bg-transparent text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-[#334155]">
                  Product Photos <span className="text-red-500">*</span>
                </label>
                <span className="tabular-nums text-[11px] font-medium text-[#64748B]">
                  {prodImageUrls.length}/3
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                {prodImageUrls.map((imgUrl, idx) => (
                  <div
                    key={`${imgUrl}-${idx}`}
                    className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={imgUrl}
                      alt={`Product photo ${idx + 1}`}
                      className="h-full w-full object-cover"
                    />
                    {idx === 0 && (
                      <span className="absolute bottom-1 left-1 rounded bg-[#0F172A]/85 px-1 py-0.5 text-[9px] font-medium text-white">
                        Cover
                      </span>
                    )}
                    <button
                      type="button"
                      aria-label={`Remove photo ${idx + 1}`}
                      onClick={() =>
                        setProdImageUrls((prev) =>
                          prev.filter((_, i) => i !== idx)
                        )
                      }
                      className="absolute top-1 right-1 flex h-4.5 w-4.5 items-center justify-center rounded-full bg-white/95 text-[#0F172A] shadow-xs transition-colors hover:bg-red-50 hover:text-red-600"
                    >
                      <FontAwesomeIcon icon={faXmark} className="h-2.5 w-2.5" />
                    </button>
                  </div>
                ))}

                {prodImageUrls.length < 3 && (
                  <label
                    className={`flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-[#FAFAFC] px-4 text-xs font-medium text-[#0F172A] transition-colors hover:border-[#0F172A] ${
                      prodImageUrls.length === 0
                        ? "h-11 w-full"
                        : "h-16 min-w-[120px] flex-1"
                    }`}
                  >
                    <FontAwesomeIcon
                      icon={faCloudArrowUp}
                      className="h-4 w-4 shrink-0 text-[#475569]"
                    />
                    <span className="truncate">
                      {uploadingProdImg
                        ? "Uploading..."
                        : prodImageUrls.length === 0
                          ? "Upload up to 3 photos"
                          : `Add photo (${3 - prodImageUrls.length} left)`}
                    </span>
                    <input
                      type="file"
                      multiple
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleProductImgUpload}
                      className="hidden"
                    />
                  </label>
                )}
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-[#334155]">
                  Product Video{" "}
                  <span className="font-normal text-[#64748B]">(Optional)</span>
                </label>
                <span className="font-mono-tabular text-[11px] text-[#475569]">
                  {prodVideoUrl ? "1/1" : "0/1"} · MP4, WebM, MOV (max 25 MB)
                </span>
              </div>
              {prodVideoUrl ? (
                <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-[#FAFAFC] p-2.5">
                  <video
                    src={prodVideoUrl}
                    autoPlay
                    loop
                    playsInline
                    muted
                    disablePictureInPicture
                    onContextMenu={(e) => e.preventDefault()}
                    className="h-20 w-28 shrink-0 rounded-lg bg-black object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-[#111111]">
                      Product video attached
                    </p>
                    <div className="mt-1.5 flex items-center gap-2">
                      <label className="cursor-pointer rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-[#111111] hover:bg-slate-50">
                        {uploadingProdVideo ? "Uploading..." : "Replace"}
                        <input
                          type="file"
                          accept="video/mp4,video/webm,video/quicktime"
                          onChange={handleProductVideoUpload}
                          className="hidden"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => setProdVideoUrl("")}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-[#52525B] hover:text-red-600"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <label className="flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-[#FAFAFC] px-4 text-xs font-medium text-[#111111] transition-colors hover:border-[#111111]">
                  <FontAwesomeIcon
                    icon={faVideo}
                    className="h-3.5 w-3.5 shrink-0 text-[#475569]"
                  />
                  <span>
                    {uploadingProdVideo
                      ? "Uploading video..."
                      : "Upload 1 product video (optional)"}
                  </span>
                  <input
                    type="file"
                    accept="video/mp4,video/webm,video/quicktime"
                    onChange={handleProductVideoUpload}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            {/* Live Buyer Preview Before Publish */}
            <div className="rounded-xl border border-slate-200/90 bg-[#FAFAFA] p-3.5">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <p className="text-[11px] font-semibold tracking-wide text-[#52525B] uppercase">
                  Buyer Preview
                </p>
                <span className="text-[11px] text-[#52525B]">
                  How buyers see this item
                </span>
              </div>
              <div className="flex items-start gap-3 rounded-xl border border-slate-200 bg-white p-3">
                <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-[#F4F4F5]">
                  {prodImageUrls[0] ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={prodImageUrls[0]}
                      alt="Product preview"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-[10px] text-[#52525B]">
                      No photo
                    </div>
                  )}
                  {prodVideoUrl && (
                    <span className="absolute right-1 bottom-1 rounded bg-black/75 px-1 py-0.5 text-[9px] font-medium text-white">
                      Video
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="truncate text-sm font-semibold text-[#111111]">
                      {prodTitle.trim() || "Product title"}
                    </p>
                    <span className="font-mono-tabular shrink-0 text-sm font-bold text-[#111111]">
                      {Number.isFinite(previewPrice) && previewPrice > 0
                        ? formatInr(previewPrice)
                        : "₹0"}
                    </span>
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-xs text-[#52525B]">
                    {prodDesc.trim() || "Your short product description will appear here."}
                  </p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-[#F4F4F5] px-2 py-0.5 text-[10px] font-medium text-[#111111]">
                      {prodType === "PICKUP"
                        ? "Store Pickup"
                        : prodType === "BOTH"
                          ? "Delivery or Pickup"
                          : prodType === "DIGITAL"
                            ? "Digital"
                            : "Deliverable"}
                    </span>
                    {previewVariants.map((v) => (
                      <span
                        key={v}
                        className="rounded-full border border-slate-200 px-2 py-0.5 text-[10px] text-[#52525B]"
                      >
                        {v}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {bannerMsg?.scope === "products" && (
              <div
                className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                  bannerMsg.tone === "ok"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                    : "border-red-200 bg-red-50 text-red-900"
                }`}
              >
                {bannerMsg.text}
              </div>
            )}

            <button
              type="submit"
              disabled={
                savingProduct ||
                uploadingProdImg ||
                uploadingProdVideo ||
                prodImageUrls.length === 0
              }
              className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-5 text-sm font-medium text-white transition-all hover:bg-[#1E293B] active:scale-[0.99] disabled:opacity-50"
            >
              {savingProduct ? (
                <FontAwesomeIcon
                  icon={faCircleNotch}
                  className="h-4 w-4 animate-spin"
                />
              ) : (
                <FontAwesomeIcon
                  icon={editingProductId ? faFloppyDisk : faPlus}
                  className="h-3.5 w-3.5"
                />
              )}
              {editingProductId ? "Save Product Changes" : "Publish Product"}
            </button>
          </form>
        </div>
      ) : (
        <div className="animate-fade-in min-w-0 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-[#FAFAFC] px-5 py-3.5">
            <div>
              <h2 className="font-display-brief text-base font-bold text-[#0F172A]">
                Product Catalog
              </h2>
              <p className="text-xs text-[#64748B]">
                {products.length} {products.length === 1 ? "item" : "items"} ·{" "}
                {initialSubscriberCount}{" "}
                {initialSubscriberCount === 1 ? "subscriber" : "subscribers"}
              </p>
            </div>
            <div className="flex flex-1 flex-wrap items-center justify-end gap-2 sm:flex-none">
              <div className="flex h-9 min-w-[180px] flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 sm:w-56 sm:flex-none">
                <FontAwesomeIcon
                  icon={faMagnifyingGlass}
                  className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]"
                />
                <input
                  type="search"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="Search products..."
                  aria-label="Search products"
                  className="min-w-0 flex-1 bg-transparent text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => {
                  resetProductForm();
                  setProductView("form");
                }}
                className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-[#111111] px-4 text-xs font-medium text-white transition-colors hover:bg-[#27272A]"
              >
                <FontAwesomeIcon icon={faPlus} className="h-3 w-3" />
                Add Product
              </button>
            </div>
          </div>

          {products.length === 0 ? (
            <div className="rounded-2xl border border-slate-200/80 bg-[#FAFAFC] p-10 text-center text-sm text-[#475569]">
              No products published yet.
            </div>
          ) : (
            (() => {
              const q = productSearch.trim().toLowerCase();
              const visibleProducts = q
                ? products.filter(
                    (p) =>
                      p.title.toLowerCase().includes(q) ||
                      p.description.toLowerCase().includes(q) ||
                      String(p.priceInr).includes(q) ||
                      (p.variants || []).some((v) => v.toLowerCase().includes(q))
                  )
                : products;
              if (visibleProducts.length === 0) {
                return (
                  <div className="rounded-2xl border border-slate-200/80 bg-[#FAFAFC] p-8 text-center text-xs text-[#475569]">
                    No products matching &ldquo;{productSearch.trim()}&rdquo;.
                  </div>
                );
              }
              const visibleItems = visibleProducts.slice(0, visibleProductCount);
              const hasMoreProducts = visibleProducts.length > visibleProductCount;
              return (
                <>
                  {visibleItems.map((prod) => {
                const prodQna = qnaList.filter((item) => item.productId === prod.id);
                const pendingQna = prodQna.filter((item) => !item.answeredAt).length;
                return (
                <div
                  key={prod.id}
                  className="flex flex-col justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs transition-shadow hover:shadow-md sm:flex-row sm:items-center"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <div className="relative h-14 w-14 shrink-0">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={prod.imageUrl}
                        alt={prod.title}
                        className="h-full w-full rounded-xl border border-slate-200/80 object-cover"
                      />
                      {prod.imageUrls && prod.imageUrls.length > 1 && (
                        <span className="tabular-nums absolute right-1 bottom-1 rounded bg-[#0F172A]/85 px-1 py-0.5 text-[9px] font-semibold text-white">
                          {prod.imageUrls.length}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display-brief truncate text-base font-bold text-[#0F172A]">
                        {prod.title}
                      </h3>
                      <p className="font-mono-tabular mt-0.5 text-xs text-[#64748B]">
                        <strong className="text-[#0F172A]">
                          {formatInr(prod.priceInr)}
                        </strong>{" "}
                        ·{" "}
                        {prod.productType === "PICKUP"
                          ? "Store Pickup"
                          : prod.productType === "BOTH"
                            ? "Delivery or Pickup"
                            : prod.productType === "DIGITAL"
                              ? "Digital"
                              : "Deliverable"}{" "}
                        ·{" "}
                        {prod.stockCount !== null
                          ? `${prod.stockCount} left`
                          : "Unlimited"}
                      </p>
                      {(prod.videoUrl || prodQna.length > 0) && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {prod.videoUrl && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[#F4F4F5] px-2 py-0.5 text-[10px] font-medium text-[#111111]">
                              <FontAwesomeIcon icon={faVideo} className="h-2.5 w-2.5" />
                              Video
                            </span>
                          )}
                          {prodQna.length > 0 && (
                            <button
                              type="button"
                              onClick={onOpenQnaTab}
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium transition ${
                                pendingQna > 0
                                  ? "bg-amber-50 text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100"
                                  : "bg-[#F4F4F5] text-[#52525B] hover:text-[#111111]"
                              }`}
                            >
                              <FontAwesomeIcon icon={faComments} className="h-2.5 w-2.5" />
                              {prodQna.length} Q&amp;A
                              {pendingQna > 0 ? ` (${pendingQna} new)` : ""}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleToggleProductStock(prod.id)}
                      className={`h-9 shrink-0 rounded-xl px-3 text-xs font-medium transition-colors ${
                        prod.inStock
                          ? "bg-emerald-50 text-emerald-800 ring-1 ring-emerald-600/20 hover:bg-emerald-100"
                          : "bg-[#F5F5F7] text-[#475569] hover:bg-[#E8E8ED]"
                      }`}
                    >
                      {prod.inStock ? "In Stock" : "Sold Out"}
                    </button>

                    <button
                      type="button"
                      onClick={() => startEditProduct(prod)}
                      aria-label={`Edit ${prod.title}`}
                      title="Edit product"
                      className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#475569] transition-colors hover:bg-slate-50 hover:text-[#0F172A]"
                    >
                      <FontAwesomeIcon
                        icon={faPenToSquare}
                        className="h-3.5 w-3.5"
                      />
                    </button>

                    {confirmDeleteProdId === prod.id ? (
                      <button
                        type="button"
                        disabled={deletingProdId === prod.id}
                        onClick={() => handleDeleteProduct(prod.id)}
                        className="h-9 shrink-0 rounded-xl border border-red-200 bg-red-50 px-3 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-50"
                      >
                        {deletingProdId === prod.id ? "Deleting..." : "Confirm?"}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteProdId(prod.id)}
                        aria-label={`Delete ${prod.title}`}
                        title="Delete product"
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-[#475569] transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700"
                      >
                        <FontAwesomeIcon
                          icon={faTrashCan}
                          className="h-3.5 w-3.5"
                        />
                      </button>
                    )}
                  </div>
                </div>
              );
                  })}
                  {hasMoreProducts && (
                    <div className="flex justify-center pt-2">
                      <button
                        type="button"
                        onClick={() => setVisibleProductCount((c) => c + 25)}
                        className="h-9 rounded-xl border border-slate-200 bg-white px-4 text-xs font-medium text-[#111111] transition hover:bg-slate-50"
                      >
                        Show 25 more ({visibleProducts.length - visibleProductCount}{" "}
                        remaining)
                      </button>
                    </div>
                  )}
                </>
              );
            })()
          )}
        </div>
      )}
    </div>
  );
}
