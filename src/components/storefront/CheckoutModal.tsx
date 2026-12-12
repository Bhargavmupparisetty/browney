"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Download,
  Loader2,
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
  loadCheckoutDraft,
  saveCheckoutDraft,
  saveRecentOrderOnDevice,
} from "@/lib/cache/device-cache";
import { uploadImageToR2 } from "@/lib/storage/image-webp";
import { describeSellerPresence, formatInr } from "@/lib/time";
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
  const isPhysical = product.productType === "PHYSICAL";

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

  // Loading & error states
  const [advancingStep, setAdvancingStep] = useState(false);
  const [submittingOrder, setSubmittingOrder] = useState(false);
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
    }
  }, [seller.slug, product.id]);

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

  function handleScreenshotChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setScreenshotFile(file);
    setErrorMessage(null);
    const url = URL.createObjectURL(file);
    setScreenshotPreview((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return url;
    });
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
        amountInr: product.priceInr,
        createdAt: json.data.createdAt,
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-200/80 bg-white text-[#0F172A] shadow-2xl shadow-slate-900/15">
        {/* Modal Header */}
        <div className="flex items-start justify-between border-b border-slate-200/80 px-6 py-5">
          <div>
            <p className="text-xs font-medium text-[#64748B]">
              Step {step} of 2 · Direct UPI Checkout
            </p>
            <h3 className="font-display-brief mt-0.5 text-xl font-bold text-[#0F172A]">
              {product.title}
            </h3>
            <p className="font-mono-tabular mt-0.5 text-sm font-semibold text-[#0F172A]">
              {formatInr(product.priceInr)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-[#F5F5F7] p-2 text-[#475569] transition-colors hover:bg-[#E8E8ED] hover:text-[#0F172A]"
            aria-label="Close checkout"
          >
            <X className="h-4 w-4" />
          </button>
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
              <div>
                <label className="block text-xs font-medium text-[#475569]">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  placeholder="Ananya Sharma"
                  className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#475569]">
                    Email (For Receipt)
                  </label>
                  <input
                    type="email"
                    required
                    value={buyerEmail}
                    onChange={(e) => setBuyerEmail(e.target.value)}
                    placeholder="ananya@example.com"
                    className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#475569]">
                    10-Digit Mobile
                  </label>
                  <input
                    type="tel"
                    required
                    inputMode="numeric"
                    maxLength={10}
                    value={buyerPhone}
                    onChange={(e) =>
                      setBuyerPhone(e.target.value.replace(/\D/g, "").slice(0, 10))
                    }
                    placeholder="9876543210"
                    className="font-mono-tabular mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                  />
                </div>
              </div>

              {isPhysical && (
                <div className="space-y-3 border-t border-slate-200/80 pt-4">
                  <p className="text-xs font-semibold text-[#0F172A]">
                    Delivery Address
                  </p>
                  <div>
                    <label className="block text-xs text-[#475569]">
                      Flat / House No., Building &amp; Street
                    </label>
                    <input
                      type="text"
                      required
                      value={address.line1}
                      onChange={(e) =>
                        setAddress({ ...address, line1: e.target.value })
                      }
                      placeholder="14B, Sea View Apartments, Hill Road"
                      className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs text-[#475569]">City</label>
                      <input
                        type="text"
                        required
                        value={address.city}
                        onChange={(e) =>
                          setAddress({ ...address, city: e.target.value })
                        }
                        placeholder="Mumbai"
                        className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm focus:border-[#0F172A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#475569]">State</label>
                      <input
                        type="text"
                        required
                        value={address.state}
                        onChange={(e) =>
                          setAddress({ ...address, state: e.target.value })
                        }
                        placeholder="Maharashtra"
                        className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm focus:border-[#0F172A] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs text-[#475569]">PIN Code</label>
                      <input
                        type="text"
                        required
                        inputMode="numeric"
                        maxLength={6}
                        value={address.pincode}
                        onChange={(e) =>
                          setAddress({
                            ...address,
                            pincode: e.target.value.replace(/\D/g, "").slice(0, 6),
                          })
                        }
                        placeholder="400050"
                        className="font-mono-tabular mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm focus:border-[#0F172A] focus:outline-none"
                      />
                    </div>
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
                  {formatInr(product.priceInr)}
                </p>

                <div className="mx-auto my-3.5 flex h-52 w-52 items-center justify-center rounded-2xl border border-slate-200/80 bg-white p-3">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={seller.upiQrUrl}
                    alt={`${seller.businessName} UPI QR`}
                    className="max-h-full max-w-full object-contain"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-center gap-2">
                  <a
                    href={seller.upiQrUrl}
                    download={`${seller.slug}-upi-qr`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-white px-3.5 text-xs font-medium text-[#0F172A] ring-1 ring-slate-200 transition-colors hover:bg-slate-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download QR
                  </a>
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
                </div>
              </div>

              {/* UTR + Payment Screenshot */}
              <div className="space-y-4">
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
                    placeholder="434512987654"
                    className="font-mono-tabular mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm tracking-wider focus:border-[#0F172A] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#475569]">
                    Payment Screenshot
                  </label>
                  <label className="mt-1.5 flex cursor-pointer items-center justify-between rounded-xl border border-dashed border-slate-300 bg-[#FAFAFC] px-4 py-3 text-xs transition-colors hover:border-[#0F172A]">
                    <span className="flex items-center gap-2 font-medium text-[#0F172A]">
                      <Upload className="h-4 w-4 text-[#475569]" />
                      {screenshotFile
                        ? screenshotFile.name
                        : "Upload GPay / PhonePe / Paytm screenshot"}
                    </span>
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleScreenshotChange}
                      className="hidden"
                    />
                  </label>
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
              </div>

              <div className="flex items-start gap-2 border-t border-slate-200/80 pt-3.5 text-[11px] leading-relaxed text-[#64748B]">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
                <span>
                  Direct UPI payment to {seller.businessName}; verified directly by the
                  seller. You&apos;ll get a live status receipt immediately on submission.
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
