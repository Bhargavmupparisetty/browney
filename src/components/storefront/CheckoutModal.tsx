"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  MapPin,
  ShieldCheck,
  Upload,
  X,
} from "lucide-react";
import {
  INDIAN_PHONE_REGEX,
  INDIAN_PINCODE_REGEX,
  UTR_REGEX,
} from "@/config/constants";
import {
  clearCheckoutDraft,
  loadBuyerProfileOnDevice,
  loadCheckoutDraft,
  saveBuyerProfileOnDevice,
  saveCheckoutDraft,
  saveRecentOrderOnDevice,
} from "@/lib/cache/device-cache";
import {
  isFirebaseClientConfigured,
  signInWithGooglePopup,
} from "@/lib/firebase/client";
import { uploadImageToR2 } from "@/lib/storage/image-webp";
import { extractUtrFromScreenshot } from "@/lib/storage/screenshot-ocr";
import { describeSellerPresence, formatInr } from "@/lib/time";
import { GoogleColorLogo } from "@/components/ui/BrandIcons";
import type { Product, SellerProfile, ShippingAddress } from "@/types/domain";

interface CheckoutModalProps {
  seller: SellerProfile;
  product: Product;
  onClose: () => void;
}

export function CheckoutModal({
  seller,
  product,
  onClose,
}: CheckoutModalProps) {
  const router = useRouter();
  const allowsChoice = product.productType === "BOTH";
  const [fulfillmentMode, setFulfillmentMode] = useState<"PHYSICAL" | "PICKUP" | "DIGITAL">(
    product.productType === "BOTH" ? "PHYSICAL" : product.productType
  );
  const isPhysical = fulfillmentMode === "PHYSICAL";
  const isPickup = fulfillmentMode === "PICKUP";

  const productVariants = (product.variants || []).map((v) => v.trim()).filter(Boolean);
  const [selectedVariant, setSelectedVariant] = useState<string>(
    productVariants[0] || ""
  );
  const maxQuantity =
    product.stockCount !== null ? Math.max(1, Math.min(20, product.stockCount)) : 20;
  const [quantity, setQuantity] = useState<number>(1);
  const totalAmountInr = product.priceInr * quantity;

  const [step, setStep] = useState<1 | 2>(1);
  const [draftRestored, setDraftRestored] = useState(false);
  const [intentId, setIntentId] = useState<string | null>(null);

  // Step 1 fields
  const [buyerName, setBuyerName] = useState("");
  const [buyerEmail, setBuyerEmail] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [address, setAddress] = useState<ShippingAddress>({
    line1: "",
    city: "",
    state: "",
    pincode: "",
  });

  // Step 2 fields
  const [utrNumber, setUtrNumber] = useState("");
  const [screenshotFile, setScreenshotFile] = useState<File | null>(null);
  const [screenshotPreview, setScreenshotPreview] = useState<string | null>(null);
  const [copiedUpi, setCopiedUpi] = useState(false);
  const [generatedUpiQrDataUrl, setGeneratedUpiQrDataUrl] = useState<string>("");
  const [scanningOcr, setScanningOcr] = useState(false);
  const [ocrStatus, setOcrStatus] = useState<{
    tone: "ok" | "warn";
    text: string;
  } | null>(null);
  const ocrJobRef = useRef(0);

  // Loading & error states
  const [advancingStep, setAdvancingStep] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [googleFilling, setGoogleFilling] = useState(false);
  const [lookingUpPin, setLookingUpPin] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    const saved = loadCheckoutDraft(seller.slug, product.id);
    if (saved) {
      setBuyerName(saved.buyerName);
      setBuyerEmail(saved.buyerEmail);
      setBuyerPhone(saved.buyerPhone);
      setAddress(saved.shippingAddress);
      setUtrNumber(saved.utrNumber || "");
      setIntentId(saved.intentId);
      setStep(saved.step);
      setDraftRestored(true);
      return;
    }
    const repeatBuyer = loadBuyerProfileOnDevice();
    if (repeatBuyer) {
      if (repeatBuyer.buyerName) setBuyerName(repeatBuyer.buyerName);
      if (repeatBuyer.buyerEmail) setBuyerEmail(repeatBuyer.buyerEmail);
      if (repeatBuyer.buyerPhone) setBuyerPhone(repeatBuyer.buyerPhone);
      if (repeatBuyer.shippingAddress?.line1) {
        setAddress(repeatBuyer.shippingAddress);
      }
    }
  }, [seller.slug, product.id]);

  // Auto-fill City & State from 6-digit Indian PIN code (India Post public API)
  useEffect(() => {
    if (!isPhysical || !INDIAN_PINCODE_REGEX.test(address.pincode)) return;
    let cancelled = false;
    setLookingUpPin(true);

    fetch(`https://api.postalpincode.in/pincode/${address.pincode}`, {
      signal: AbortSignal.timeout(4500),
    })
      .then((res) => res.json())
      .then((json: Array<{ Status?: string; PostOffice?: Array<{ District?: string; State?: string }> }>) => {
        if (cancelled) return;
        const first = json?.[0];
        const po = first?.PostOffice?.[0];
        if (first?.Status === "Success" && po) {
          setAddress((prev) => ({
            ...prev,
            city: po.District || prev.city,
            state: po.State || prev.state,
          }));
        }
      })
      .catch(() => {
        // Silent fallback — buyer can always type manually
      })
      .finally(() => {
        if (!cancelled) setLookingUpPin(false);
      });

    return () => {
      cancelled = true;
    };
  }, [address.pincode, isPhysical]);

  async function handleGoogleAutoFill() {
    setErrorMessage(null);
    setGoogleFilling(true);
    try {
      const result = await signInWithGooglePopup();
      if (result.displayName) setBuyerName(result.displayName);
      if (result.email) setBuyerEmail(result.email);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("popup-closed-by-user")) return;
      setErrorMessage(
        "Google auto-fill is unavailable in this browser. You can continue below as a guest."
      );
    } finally {
      setGoogleFilling(false);
    }
  }

  useEffect(() => {
    if (!buyerName && !buyerEmail && !buyerPhone) return;
    saveCheckoutDraft(seller.slug, product.id, {
      step,
      intentId,
      buyerName,
      buyerEmail,
      buyerPhone,
      shippingAddress: address,
      utrNumber,
    });
  }, [
    seller.slug,
    product.id,
    step,
    intentId,
    buyerName,
    buyerEmail,
    buyerPhone,
    address,
    utrNumber,
  ]);

  const presence = describeSellerPresence(
    seller.lastActiveAt,
    seller.avgConfirmationMinutes
  );

  async function handleStep1Continue(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    const cleanPhone = buyerPhone.replace(/\D/g, "").slice(-10);
    if (buyerName.trim().length < 2) {
      setErrorMessage("Please enter your full name.");
      return;
    }
    if (!buyerEmail.includes("@")) {
      setErrorMessage("Please enter a valid email address for your receipt.");
      return;
    }
    if (!INDIAN_PHONE_REGEX.test(cleanPhone)) {
      setErrorMessage("Please enter a valid 10-digit Indian mobile number.");
      return;
    }
    if (isPhysical) {
      if (
        address.line1.trim().length < 5 ||
        address.city.trim().length < 2 ||
        address.state.trim().length < 2
      ) {
        setErrorMessage(
          "Please enter your complete street address, city, and state."
        );
        return;
      }
      if (!INDIAN_PINCODE_REGEX.test(address.pincode.trim())) {
        setErrorMessage("Please enter a valid 6-digit Indian PIN code.");
        return;
      }
    }

    setBuyerPhone(cleanPhone);
    setAdvancingStep(true);

    try {
      if (!intentId) {
        const res = await fetch("/api/checkout/intent", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            sellerId: seller.id,
            productId: product.id,
            fulfillmentMode,
            quantity,
            selectedVariant: selectedVariant || null,
            buyerName: buyerName.trim(),
            buyerEmail: buyerEmail.trim(),
            buyerPhone: cleanPhone,
            shippingAddress: isPhysical ? address : null,
          }),
        });
        const json = await res.json().catch(() => null);
        if (res.status === 409 && json?.error?.code === "OUT_OF_STOCK") {
          setErrorMessage(json.error.message);
          setAdvancingStep(false);
          return;
        }
        if (json?.ok && json?.data?.intentId) {
          setIntentId(json.data.intentId);
        }
      }
      setStep(2);
    } catch {
      setStep(2);
    } finally {
      setAdvancingStep(false);
    }
  }

  async function handleScreenshotChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setScreenshotFile(file);
    setErrorMessage(null);
    setOcrStatus(null);
    const url = URL.createObjectURL(file);
    setScreenshotPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return url;
    });

    const jobId = ++ocrJobRef.current;
    setScanningOcr(true);
    try {
      const { utr } = await extractUtrFromScreenshot(file);
      if (ocrJobRef.current !== jobId) return;
      if (utr) {
        setUtrNumber(utr);
        setOcrStatus({
          tone: "ok",
          text: `Auto-filled UTR ${utr} from screenshot — please verify.`,
        });
      } else {
        setOcrStatus({
          tone: "warn",
          text: "Couldn't read UTR automatically — enter the 12 digits manually.",
        });
      }
    } catch {
      if (ocrJobRef.current === jobId) {
        setOcrStatus({
          tone: "warn",
          text: "Couldn't scan screenshot — enter the 12-digit UTR manually.",
        });
      }
    } finally {
      if (ocrJobRef.current === jobId) {
        setScanningOcr(false);
      }
    }
  }

  async function handleCopyUpi() {
    try {
      await navigator.clipboard.writeText(seller.upiId);
      setCopiedUpi(true);
      setTimeout(() => setCopiedUpi(false), 2200);
    } catch {
      // Fallback ignored
    }
  }

  async function handleStep2Submit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMessage(null);

    const cleanUtr = utrNumber.replace(/\D/g, "");
    if (!UTR_REGEX.test(cleanUtr)) {
      setErrorMessage(
        "Enter the exact 12-digit UPI Reference / UTR number from your payment app."
      );
      return;
    }
    if (!screenshotFile) {
      setErrorMessage(
        "Please attach your payment screenshot for seller verification."
      );
      return;
    }

    setSubmittingOrder(true);
    try {
      const { objectKey } = await uploadImageToR2({
        file: screenshotFile,
        scope: "buyer_screenshot",
        sellerId: seller.id,
      });

      const res = await fetch("/api/orders/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sellerId: seller.id,
          productId: product.id,
          intentId,
          fulfillmentMode,
          quantity,
          selectedVariant: selectedVariant || null,
          buyerName: buyerName.trim(),
          buyerEmail: buyerEmail.trim(),
          buyerPhone: buyerPhone.replace(/\D/g, "").slice(-10),
          shippingAddress: isPhysical ? address : null,
          utrNumber: cleanUtr,
          screenshotKey: objectKey,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message || "Unable to submit order.");
      }

      saveRecentOrderOnDevice({
        orderToken: json.data.orderToken,
        orderId: json.data.orderId,
        slug: seller.slug,
        businessName: seller.businessName,
        productTitle: product.title,
        amountInr: totalAmountInr,
        createdAt: json.data.createdAt,
      });
      saveBuyerProfileOnDevice({
        buyerName: buyerName.trim(),
        buyerEmail: buyerEmail.trim(),
        buyerPhone: buyerPhone.replace(/\D/g, "").slice(-10),
        shippingAddress: address,
      });
      clearCheckoutDraft(seller.slug, product.id);

      router.push(`/order/${json.data.orderToken}`);
    } catch (err) {
      setErrorMessage(
        err instanceof Error ? err.message : "Something went wrong. Please retry."
      );
      setSubmittingOrder(false);
    }
  }

  const hasUpiId = Boolean(seller.upiId?.trim());
  const hasUpiQr = Boolean(seller.upiQrUrl?.trim());
  const upiDeepLink = hasUpiId
    ? `upi://pay?pa=${encodeURIComponent(seller.upiId)}&pn=${encodeURIComponent(seller.upiPayeeName || seller.businessName)}&am=${totalAmountInr}&cu=INR`
    : null;

  useEffect(() => {
    if (!upiDeepLink) {
      setGeneratedUpiQrDataUrl("");
      return;
    }
    let cancelled = false;
    QRCode.toDataURL(upiDeepLink, {
      width: 240,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#0F172A", light: "#FFFFFF" },
    })
      .then((url) => {
        if (!cancelled) setGeneratedUpiQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setGeneratedUpiQrDataUrl("");
      });
    return () => {
      cancelled = true;
    };
  }, [upiDeepLink]);

  const displayedQrSrc = generatedUpiQrDataUrl || seller.upiQrUrl;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-slate-200/80 bg-white text-[#0F172A] shadow-2xl shadow-slate-900/15 sm:rounded-2xl">
        {/* Modal Header */}
        <div className="border-b border-slate-200/80 px-6 py-4 sm:py-5">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#64748B]">
                Step {step} of 2 · Direct UPI Checkout
              </p>
              <h3 className="font-display-brief mt-0.5 truncate text-xl font-bold text-[#0F172A]">
                {product.title}
              </h3>
              <p className="font-mono-tabular mt-0.5 text-sm font-semibold text-[#0F172A]">
                {formatInr(totalAmountInr)}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="shrink-0 rounded-xl bg-[#F5F5F7] p-2 text-[#475569] transition-colors hover:bg-[#E8E8ED] hover:text-[#0F172A]"
              aria-label="Close checkout"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-1.5">
            <div className="h-1 rounded-full bg-[#0F172A]" />
            <div
              className={`h-1 rounded-full transition-colors ${
                step === 2 ? "bg-[#0F172A]" : "bg-slate-200"
              }`}
            />
          </div>
        </div>

        {/* Live Seller Presence Bar */}
        <div className="flex items-center gap-2.5 border-b border-slate-200/70 bg-[#FAFAFC] px-6 py-2.5 text-xs">
          <span
            className={`inline-block h-2 w-2 rounded-full ${
              presence.statusTone === "live"
                ? "bg-emerald-600"
                : presence.statusTone === "quiet"
                  ? "bg-amber-500"
                  : "bg-slate-400"
            }`}
          />
          <span className="font-medium text-[#0F172A]">{presence.headline}</span>
          <span className="text-[#475569]">· {presence.subline}</span>
        </div>

        {draftRestored && (
          <div className="border-b border-slate-100 bg-slate-50 px-6 py-2 text-[11px] text-[#475569]">
            Restored your saved checkout details from this device.
          </div>
        )}

        <div className="p-6">
          {errorMessage && (
            <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800">
              {errorMessage}
            </div>
          )}

          {step === 1 ? (
            <form onSubmit={handleStep1Continue} className="space-y-4">
              {/* Fulfillment choice, Variant picker & Quantity Stepper */}
              <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-[#FAFAFC] p-3.5">
                {allowsChoice && (
                  <div>
                    <p className="mb-1.5 text-[11px] font-medium text-[#52525B]">
                      How would you like to receive this?
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {(
                        [
                          { id: "PHYSICAL", label: "Courier Delivery" },
                          { id: "PICKUP", label: "Store Pickup" },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setFulfillmentMode(opt.id)}
                          className={`rounded-xl px-3 py-2 text-xs font-medium transition ${
                            fulfillmentMode === opt.id
                              ? "bg-[#111111] text-white"
                              : "border border-slate-200 bg-white text-[#52525B] hover:border-[#111111]"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {productVariants.length > 0 && (
                  <div>
                    <p className="mb-1.5 text-[11px] font-medium text-[#52525B]">
                      Select Size / Variant
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {productVariants.map((variant) => (
                        <button
                          key={variant}
                          type="button"
                          onClick={() => setSelectedVariant(variant)}
                          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                            selectedVariant === variant
                              ? "bg-[#111111] text-white"
                              : "border border-slate-200 bg-white text-[#111111] hover:border-[#111111]"
                          }`}
                        >
                          {variant}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-[#111111]">Quantity</p>
                    {product.stockCount !== null && (
                      <p className="text-[11px] text-[#52525B]">
                        {product.stockCount} available
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      disabled={quantity <= 1}
                      aria-label="Decrease quantity"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-sm font-semibold text-[#111111] hover:bg-slate-50 disabled:opacity-40"
                    >
                      −
                    </button>
                    <span className="font-mono-tabular w-7 text-center text-sm font-semibold text-[#111111]">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.min(maxQuantity, q + 1))}
                      disabled={quantity >= maxQuantity}
                      aria-label="Increase quantity"
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-sm font-semibold text-[#111111] hover:bg-slate-50 disabled:opacity-40"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              {isFirebaseClientConfigured() && (
                <button
                  type="button"
                  disabled={googleFilling}
                  onClick={handleGoogleAutoFill}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-slate-200 bg-[#FAFAFC] px-4 text-xs font-medium text-[#0F172A] transition-colors hover:bg-slate-100 disabled:opacity-60"
                >
                  {googleFilling ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <GoogleColorLogo className="h-3.5 w-3.5 shrink-0" />
                  )}
                  Continue with Google (Optional Auto-fill)
                </button>
              )}

              <div>
                <label className="block text-xs font-medium text-[#334155]">
                  Full Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  autoComplete="name"
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/10"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#334155]">
                    Email (For Receipt) <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={buyerEmail}
                    onChange={(e) => setBuyerEmail(e.target.value)}
                    className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/10"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#334155]">
                    Mobile Number <span className="text-red-500">*</span>
                  </label>
                  <div className="mt-1.5 flex h-10 items-center overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors focus-within:border-[#0F172A] focus-within:ring-2 focus-within:ring-[#0F172A]/10">
                    <span className="font-mono-tabular flex h-full shrink-0 items-center border-r border-slate-200/80 bg-[#F5F5F7] px-2.5 text-xs font-medium text-[#64748B]">
                      +91
                    </span>
                    <input
                      type="tel"
                      required
                      autoComplete="tel"
                      inputMode="numeric"
                      maxLength={14}
                      value={buyerPhone}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, "");
                        setBuyerPhone(
                          digits.length > 10 ? digits.slice(-10) : digits
                        );
                      }}
                      className="font-mono-tabular min-w-0 flex-1 bg-transparent px-3 text-sm text-[#0F172A] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              {isPhysical && (
                <div className="space-y-3 border-t border-slate-200/80 pt-4">
                  <p className="text-xs font-semibold text-[#0F172A]">
                    Delivery Address
                  </p>
                  <div>
                    <label className="block text-xs text-[#334155]">
                      Flat / House No., Building &amp; Street{" "}
                      <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      autoComplete="street-address"
                      value={address.line1}
                      onChange={(e) =>
                        setAddress({ ...address, line1: e.target.value })
                      }
                      className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-[#0F172A] transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/10"
                    />
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="block text-xs text-[#334155]">
                        City <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        autoComplete="address-level2"
                        value={address.city}
                        onChange={(e) =>
                          setAddress({ ...address, city: e.target.value })
                        }
                        className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/10"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#334155]">
                        State <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        required
                        autoComplete="address-level1"
                        value={address.state}
                        onChange={(e) =>
                          setAddress({ ...address, state: e.target.value })
                        }
                        className="mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/10"
                      />
                    </div>
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <label className="block text-xs text-[#334155]">
                          PIN Code <span className="text-red-500">*</span>
                        </label>
                        {lookingUpPin && (
                          <Loader2 className="h-3 w-3 animate-spin text-[#64748B]" />
                        )}
                      </div>
                      <input
                        type="text"
                        required
                        autoComplete="postal-code"
                        inputMode="numeric"
                        maxLength={6}
                        value={address.pincode}
                        onChange={(e) =>
                          setAddress({
                            ...address,
                            pincode: e.target.value.replace(/\D/g, "").slice(0, 6),
                          })
                        }
                        className="font-mono-tabular mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/10"
                      />
                    </div>
                  </div>
                </div>
              )}

              {isPickup && (
                <div className="space-y-2 rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3.5 text-xs">
                  <div className="flex items-center gap-1.5 font-semibold text-[#0F172A]">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span>Come to Store · No Delivery Address Needed</span>
                  </div>
                  <p className="text-[#475569]">
                    {seller.shopLocation
                      ? seller.shopLocation
                      : `Pick up directly from ${seller.businessName}.`}
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-0.5">
                    {seller.shopMapUrl && (
                      <a
                        href={seller.shopMapUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-[#0F172A] underline"
                      >
                        Open Store Location on Maps
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                    {seller.contactPhone && seller.showPhonePublicly !== false && (
                      <a
                        href={`tel:+91${seller.contactPhone}`}
                        className="font-mono-tabular font-medium text-[#475569] underline"
                      >
                        Call +91 {seller.contactPhone}
                      </a>
                    )}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={advancingStep}
                className="mt-2 flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-5 text-sm font-medium text-white transition-all hover:bg-[#1E293B] active:scale-[0.99] disabled:opacity-60"
              >
                {advancingStep ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Preparing Seller QR...
                  </>
                ) : (
                  <>
                    Continue to UPI Payment
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleStep2Submit} className="space-y-5">
              {/* Direct Seller UPI QR Card */}
              <div className="rounded-2xl border border-slate-200/80 bg-[#FAFAFC] p-5 text-center">
                <p className="text-xs font-medium text-[#475569]">
                  Scan &amp; pay directly to {seller.businessName}
                </p>
                <p className="font-mono-tabular mt-1 text-2xl font-bold text-[#0F172A]">
                  {formatInr(totalAmountInr)}
                </p>
                {generatedUpiQrDataUrl && (
                  <p className="mt-0.5 text-[11px] font-medium text-emerald-700">
                    Exact amount pre-filled automatically in QR
                  </p>
                )}

                {displayedQrSrc && (
                  <div className="mx-auto my-3 flex h-44 w-44 max-w-full items-center justify-center rounded-2xl border border-slate-200/80 bg-white p-2.5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={displayedQrSrc}
                      alt={`${seller.businessName} UPI QR`}
                      className="max-h-full max-w-full object-contain"
                    />
                  </div>
                )}
                {seller.upiPayeeName && (
                  <p className="mb-3 text-xs text-[#52525B]">
                    Account holder:{" "}
                    <span className="font-semibold text-[#111111]">
                      {seller.upiPayeeName}
                    </span>
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-center gap-2">
                  {upiDeepLink && (
                    <a
                      href={upiDeepLink}
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#0F172A] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#1E293B] sm:hidden"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Pay {formatInr(totalAmountInr)} in UPI App
                    </a>
                  )}
                  {displayedQrSrc && (
                    <a
                      href={displayedQrSrc}
                      download={`${seller.slug}-upi-qr`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white px-3.5 text-xs font-medium text-[#0F172A] ring-1 ring-slate-200 transition-colors hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download QR
                    </a>
                  )}
                  {hasUpiId && (
                    <button
                      type="button"
                      onClick={handleCopyUpi}
                      className="font-mono-tabular inline-flex h-9 items-center gap-1.5 rounded-xl bg-white px-3.5 text-xs text-[#0F172A] ring-1 ring-slate-200 transition-colors hover:bg-slate-50"
                    >
                      {copiedUpi ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-600" />
                          Copied {seller.upiId}
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5 text-[#475569]" />
                          {seller.upiId}
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>

              {isPickup && (seller.shopLocation || seller.shopMapUrl) && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/50 px-3.5 py-2.5 text-xs text-[#334155]">
                  <span className="flex min-w-0 items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                    <span className="truncate">
                      Pickup: {seller.shopLocation || seller.businessName}
                    </span>
                  </span>
                  {seller.shopMapUrl && (
                    <a
                      href={seller.shopMapUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="shrink-0 font-medium text-[#0F172A] underline"
                    >
                      Map →
                    </a>
                  )}
                </div>
              )}

              {/* Clear 2-Step Mobile Payment Guidance */}
              <div className="rounded-xl border border-slate-200/80 bg-[#FAFAFC] px-3.5 py-2.5 text-xs text-[#475569]">
                <strong className="font-semibold text-[#0F172A]">1.</strong> Pay{" "}
                <strong className="font-mono-tabular text-[#0F172A]">
                  {formatInr(totalAmountInr)}
                </strong>{" "}
                in your UPI app.{" "}
                <strong className="font-semibold text-[#0F172A]">2.</strong>{" "}
                Paste the 12-digit UTR &amp; attach your screenshot below.
              </div>

              {/* Payment Screenshot (Auto-OCR) + UTR */}
              <div className="space-y-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <label className="block text-xs font-medium text-[#475569]">
                      Payment Screenshot
                    </label>
                    {scanningOcr && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#52525B]">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        Reading UTR...
                      </span>
                    )}
                  </div>
                  <label className="mt-1.5 flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-dashed border-slate-300 bg-[#FAFAFC] px-4 py-3 text-xs transition-colors hover:border-[#0F172A]">
                    <span className="flex min-w-0 items-center gap-2 font-medium text-[#0F172A]">
                      <Upload className="h-4 w-4 shrink-0 text-[#475569]" />
                      <span className="truncate">
                        {screenshotFile
                          ? screenshotFile.name
                          : "Upload GPay / PhonePe / Paytm screenshot"}
                      </span>
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleScreenshotChange}
                      className="hidden"
                    />
                  </label>
                  {ocrStatus && !scanningOcr && (
                    <p
                      className={`mt-1.5 text-[11px] ${
                        ocrStatus.tone === "ok"
                          ? "font-medium text-emerald-700"
                          : "text-[#52525B]"
                      }`}
                    >
                      {ocrStatus.text}
                    </p>
                  )}
                  {screenshotPreview && (
                    <div className="mt-2.5 rounded-xl border border-slate-200 bg-[#FAFAFC] p-2">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={screenshotPreview}
                        alt="Payment screenshot preview"
                        className="mx-auto max-h-36 rounded-lg object-contain"
                      />
                    </div>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <label className="block text-xs font-medium text-[#475569]">
                      12-Digit UPI Reference / UTR
                    </label>
                    <span className="font-mono-tabular text-[11px] text-[#64748B]">
                      {utrNumber.length}/12 digits
                    </span>
                  </div>
                  <input
                    type="text"
                    required
                    inputMode="numeric"
                    maxLength={12}
                    value={utrNumber}
                    onChange={(e) =>
                      setUtrNumber(e.target.value.replace(/\D/g, "").slice(0, 12))
                    }
                    className="font-mono-tabular mt-1.5 h-10 w-full rounded-xl border border-slate-200 bg-white px-3.5 text-sm tracking-wider transition-colors focus:border-[#0F172A] focus:outline-none focus:ring-2 focus:ring-[#0F172A]/10"
                  />
                </div>
              </div>

              <div className="flex items-start gap-2 border-t border-slate-200/80 pt-3.5 text-[11px] leading-relaxed text-[#64748B]">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <span>
                  Direct UPI payment to {seller.businessName}; Gloombook does not hold
                  funds or issue refunds. View{" "}
                  <Link href="/terms" target="_blank" className="underline hover:text-[#0F172A]">
                    Terms
                  </Link>{" "}
                  &amp;{" "}
                  <Link href="/privacy" target="_blank" className="underline hover:text-[#0F172A]">
                    Privacy
                  </Link>
                  .
                </span>
              </div>

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  disabled={submittingOrder}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-[#F5F5F7] px-4 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#E8E8ED]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back
                </button>
                <button
                  type="submit"
                  disabled={submittingOrder}
                  className="flex h-10 flex-1 items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-5 text-sm font-medium text-white transition-all hover:bg-[#1E293B] active:scale-[0.99] disabled:opacity-60"
                >
                  {submittingOrder ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Submitting Order...
                    </>
                  ) : (
                    "I've Paid — Submit Order"
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
