"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faAlignLeft,
  faArrowLeft,
  faArrowUpRightFromSquare,
  faBell,
  faBoxesStacked,
  faBriefcase,
  faChartLine,
  faCheck,
  faChevronDown,
  faCircleCheck,
  faCircleNotch,
  faCircleXmark,
  faCloudArrowUp,
  faComments,
  faCopy,
  faDownload,
  faEnvelope,
  faFloppyDisk,
  faGlobe,
  faIndianRupeeSign,
  faLayerGroup,
  faLeaf,
  faLink,
  faLocationDot,
  faPaperPlane,
  faPenToSquare,
  faPhone,
  faPlus,
  faQrcode,
  faRightFromBracket,
  faRotate,
  faMagnifyingGlass,
  faSliders,
  faTag,
  faTrashCan,
  faTruckFast,
  faUser,
  faWallet,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { faInstagram, faTelegram } from "@fortawesome/free-brands-svg-icons";
import { TopAmbientAurora } from "@/components/ui/BrandIcons";
import { StorefrontQrCard } from "@/components/storefront/StorefrontQrCard";
import { INDIAN_PHONE_REGEX, MAX_TELEGRAM_CHATS_PER_SELLER, RESERVED_SLUGS, SLUG_REGEX } from "@/config/constants";
import { signOutFirebaseClient } from "@/lib/firebase/client";
import { formatByteSize, uploadImageToR2 } from "@/lib/storage/image-webp";
import { detectUpiQrFromFile } from "@/lib/storage/qr-validate";
import {
  isValidGoogleMapsUrl,
  isValidHttpUrl,
  isValidInstagramInput,
  isValidUpiId,
} from "@/lib/validation";
import { formatInr, formatIstDateTime } from "@/lib/time";
import {
  DEFAULT_TELEGRAM_PREFS,
  type Order,
  type Product,
  type ProductQnA,
  type ProductType,
  type SellerAnalyticsSummary,
  type SellerProfile,
  type SellerTelegramPrefs,
  type SellerTelegramRecipient,
  type UserProfile,
} from "@/types/domain";

type OrderWithSignedUrl = Order & { signedScreenshotUrl: string | null };

function toTelegramAppLink(deepLink: string): string {
  try {
    const parsed = new URL(deepLink);
    const domain = parsed.pathname.replace(/^\/+/, "");
    const start = parsed.searchParams.get("start") || "";
    if (domain && start) {
      return `tg://resolve?domain=${encodeURIComponent(domain)}&start=${encodeURIComponent(start)}`;
    }
    return deepLink;
  } catch {
    return deepLink;
  }
}

interface DashboardClientProps {
  sellerEmail: string;
  sellerName: string;
  sellerPicture?: string | null;
  initialUserProfile?: UserProfile;
  initialProfile: SellerProfile | null;
  initialTelegramConnected: boolean;
  initialTelegramUsername: string | null;
  initialTelegramChats?: SellerTelegramRecipient[];
  initialTelegramPrefs?: SellerTelegramPrefs;
  initialVerifiedEmail?: string | null;
  initialProducts: Product[];
  initialOrders: OrderWithSignedUrl[];
  initialAnalytics: SellerAnalyticsSummary;
  initialQna: ProductQnA[];
  initialSubscriberCount?: number;
}

export function DashboardClient({
  sellerEmail,
  sellerName,
  sellerPicture = null,
  initialUserProfile,
  initialProfile,
  initialTelegramConnected,
  initialTelegramUsername,
  initialTelegramChats,
  initialTelegramPrefs = DEFAULT_TELEGRAM_PREFS,
  initialVerifiedEmail = null,
  initialProducts,
  initialOrders,
  initialAnalytics,
  initialQna,
  initialSubscriberCount = 0,
}: DashboardClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<
    "orders" | "products" | "qna" | "profile" | "settings"
  >(initialProfile ? "orders" : "settings");
  const [onboardingMode, setOnboardingMode] = useState(!initialProfile);
  const [onboardingStep, setOnboardingStep] = useState<1 | 2 | 3 | 4>(1);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);

  const [userProfile, setUserProfile] = useState<UserProfile>(() => {
    if (initialUserProfile) return initialUserProfile;
    const normalizedPrimary = sellerEmail.trim().toLowerCase();
    return {
      uid: "",
      displayName: sellerName || "Store Owner",
      primaryEmail: normalizedPrimary,
      photoURL: sellerPicture || undefined,
      ownerPhone: initialProfile?.contactPhone || undefined,
      mergedEmails: normalizedPrimary
        ? [{ email: normalizedPrimary, source: "GOOGLE", verifiedAt: "" }]
        : [],
      createdAt: "",
      updatedAt: "",
    };
  });
  const [profileName, setProfileName] = useState(
    initialUserProfile?.displayName || sellerName || ""
  );
  const [profilePhone, setProfilePhone] = useState(
    initialUserProfile?.ownerPhone || ""
  );
  const [savingUserProfile, setSavingUserProfile] = useState(false);
  const [userProfileFeedback, setUserProfileFeedback] = useState<{
    tone: "ok" | "err";
    text: string;
  } | null>(null);
  const [showAlternateEmail, setShowAlternateEmail] = useState(
    Boolean(
      initialProfile?.contactEmail &&
        sellerEmail &&
        initialProfile.contactEmail.toLowerCase() !==
          sellerEmail.trim().toLowerCase()
    )
  );

  const [profile, setProfile] = useState<SellerProfile | null>(initialProfile);
  const [telegramChats, setTelegramChats] = useState<SellerTelegramRecipient[]>(
    () =>
      initialTelegramChats && initialTelegramChats.length > 0
        ? initialTelegramChats
        : initialTelegramConnected
          ? [
              {
                chatId: "primary",
                username: initialTelegramUsername,
                linkedAt: "",
              },
            ]
          : []
  );
  const telegramConnected = telegramChats.length > 0;
  const [telegramPrefs, setTelegramPrefs] = useState<SellerTelegramPrefs>(
    initialTelegramPrefs
  );
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [orders, setOrders] = useState<OrderWithSignedUrl[]>(initialOrders);
  const [analytics, setAnalytics] =
    useState<SellerAnalyticsSummary>(initialAnalytics);
  const [qnaList, setQnaList] = useState<ProductQnA[]>(initialQna);

  const [bannerMsg, setBannerMsg] = useState<{
    tone: "ok" | "err";
    text: string;
    scope?: "settings" | "products";
  } | null>(null);

  useEffect(() => {
    if (!bannerMsg || bannerMsg.tone !== "ok") return;
    const timer = setTimeout(() => setBannerMsg(null), 4000);
    return () => clearTimeout(timer);
  }, [bannerMsg]);

  useEffect(() => {
    setBannerMsg(null);
  }, [activeTab]);

  // --- Profile Settings Form State ---
  const [businessName, setBusinessName] = useState(
    initialProfile?.businessName || ""
  );
  const [slug, setSlug] = useState(initialProfile?.slug || "");
  const [slugTouched, setSlugTouched] = useState(Boolean(initialProfile?.slug));
  const [contactEmail, setContactEmail] = useState(
    initialProfile?.contactEmail || sellerEmail || ""
  );
  const [contactPhone, setContactPhone] = useState(
    initialProfile?.contactPhone || ""
  );
  const [showPhonePublicly, setShowPhonePublicly] = useState(
    initialProfile?.showPhonePublicly !== false
  );
  const [bio, setBio] = useState(initialProfile?.bio || "");
  const [goals, setGoals] = useState(initialProfile?.goals || "");
  const [shopLocation, setShopLocation] = useState(
    initialProfile?.shopLocation || ""
  );
  const [shopMapUrl, setShopMapUrl] = useState(
    initialProfile?.shopMapUrl || ""
  );
  const [locatingShop, setLocatingShop] = useState(false);
  const [instagram, setInstagram] = useState(
    initialProfile?.socialLinks?.instagram || ""
  );
  const [website, setWebsite] = useState(
    initialProfile?.socialLinks?.website || ""
  );
  const [upiId, setUpiId] = useState(initialProfile?.upiId || "");
  const [upiQrUrl, setUpiQrUrl] = useState(initialProfile?.upiQrUrl || "");
  const [defaultDeliveryType, setDefaultDeliveryType] = useState<
    "PHYSICAL" | "PICKUP" | "BOTH"
  >(initialProfile?.defaultDeliveryType || "PHYSICAL");
  const [qrVerifiedUpi, setQrVerifiedUpi] = useState<string | null>(null);
  const [slugCheck, setSlugCheck] = useState<{
    state: "idle" | "checking" | "available" | "taken";
    message?: string;
  }>({ state: "idle" });
  const [logoUrl, setLogoUrl] = useState(initialProfile?.logoUrl || "");
  const [uploadingQr, setUploadingQr] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [showOptionalSettings, setShowOptionalSettings] = useState(
    Boolean(
      initialProfile?.bio ||
        initialProfile?.goals ||
        initialProfile?.shopLocation ||
        initialProfile?.shopMapUrl ||
        initialProfile?.logoUrl ||
        initialProfile?.socialLinks?.instagram ||
        initialProfile?.socialLinks?.website
    )
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [complianceAccepted, setComplianceAccepted] = useState(
    Boolean(initialProfile)
  );
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(
    initialVerifiedEmail ??
      (initialProfile?.emailVerified
        ? initialProfile.contactEmail || null
        : null)
  );
  const [emailOtpOpen, setEmailOtpOpen] = useState(false);
  const [emailOtpCode, setEmailOtpCode] = useState("");
  const [sendingEmailOtp, setSendingEmailOtp] = useState(false);
  const [verifyingEmailOtp, setVerifyingEmailOtp] = useState(false);
  const [emailOtpFeedback, setEmailOtpFeedback] = useState<{
    tone: "ok" | "err";
    text: string;
  } | null>(null);

  const normalizedLoginEmail = (userProfile.primaryEmail || sellerEmail)
    .trim()
    .toLowerCase();
  const normalizedContactEmail = contactEmail.trim().toLowerCase();
  const isLoginEmailMatch =
    Boolean(normalizedLoginEmail) &&
    normalizedContactEmail === normalizedLoginEmail;
  const isContactEmailAuthenticated = Boolean(
    isLoginEmailMatch ||
      (verifiedEmail && normalizedContactEmail === verifiedEmail) ||
      userProfile.mergedEmails.some(
        (entry) => entry.email.toLowerCase() === normalizedContactEmail
      )
  );

  const [connectingTg, setConnectingTg] = useState(false);
  const [generatedTgLink, setGeneratedTgLink] = useState<string | null>(null);
  const [tgPollBaselineCount, setTgPollBaselineCount] = useState(0);
  const [tgQrDataUrl, setTgQrDataUrl] = useState<string>("");
  const [copiedTgLink, setCopiedTgLink] = useState(false);
  const [copiedShopLink, setCopiedShopLink] = useState(false);
  const [checkingTgStatus, setCheckingTgStatus] = useState(false);
  const [testingTg, setTestingTg] = useState(false);
  const [removingTgChatId, setRemovingTgChatId] = useState<string | null>(null);
  const [savingTgPrefs, setSavingTgPrefs] = useState(false);
  const [showTgSettings, setShowTgSettings] = useState(
    initialTelegramConnected
  );
  const [tgFeedback, setTgFeedback] = useState<{
    tone: "ok" | "err";
    text: string;
  } | null>(null);

  // --- Product Form State ---
  const [prodTitle, setProdTitle] = useState("");
  const [prodDesc, setProdDesc] = useState("");
  const [prodPrice, setProdPrice] = useState("");
  const [prodType, setProdType] = useState<ProductType>(
    initialProfile?.defaultDeliveryType === "PICKUP"
      ? "PICKUP"
      : initialProfile?.defaultDeliveryType === "BOTH"
        ? "BOTH"
        : "PHYSICAL"
  );
  const [prodVariants, setProdVariants] = useState("");
  const [prodStockCount, setProdStockCount] = useState("");
  const [prodImageUrls, setProdImageUrls] = useState<string[]>([]);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [confirmDeleteProdId, setConfirmDeleteProdId] = useState<string | null>(null);
  const [deletingProdId, setDeletingProdId] = useState<string | null>(null);
  const [uploadingProdImg, setUploadingProdImg] = useState(false);
  const [savingProduct, setSavingProduct] = useState(false);
  const [productView, setProductView] = useState<"list" | "form">("list");
  const [productSearch, setProductSearch] = useState("");

  // --- Order Filter, Search & Processing State ---
  const [orderFilter, setOrderFilter] = useState<
    "ALL" | "PENDING" | "CONFIRMED" | "SHIPPED" | "REJECTED"
  >("ALL");
  const [orderMonthFilter, setOrderMonthFilter] = useState<string>("ALL");
  const [orderSearch, setOrderSearch] = useState("");
  const [processingOrderId, setProcessingOrderId] = useState<string | null>(
    null
  );
  const [shippingOrderId, setShippingOrderId] = useState<string | null>(null);
  const [trackingNumberDraft, setTrackingNumberDraft] = useState("");
  const [trackingUrlDraft, setTrackingUrlDraft] = useState("");
  const [appealDraft, setAppealDraft] = useState("");
  const [submittingAppeal, setSubmittingAppeal] = useState(false);

  // --- Q&A Reply State ---
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [savingQnaId, setSavingQnaId] = useState<string | null>(null);
  const [editingQnaId, setEditingQnaId] = useState<string | null>(null);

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
    setQrVerifiedUpi(null);

    try {
      const scan = await detectUpiQrFromFile(file);
      if (!scan.detected || !scan.isUpi || !scan.upiId) {
        throw new Error(
          scan.errorMessage ||
            "No valid UPI QR code found in this image. Upload a clear GPay/PhonePe/Paytm QR."
        );
      }

      const { publicUrl, originalBytes, compressedBytes } = await uploadImageToR2({
        file,
        scope: "seller_upi",
      });
      if (publicUrl) {
        setUpiQrUrl(publicUrl);
        setQrVerifiedUpi(scan.upiId);
        if (!upiId.trim() || !isValidUpiId(upiId)) {
          setUpiId(scan.upiId);
        }
        setBannerMsg({
          tone: "ok",
          text: `Valid UPI QR detected (${scan.upiId}) & uploaded (${formatByteSize(originalBytes)} → ${formatByteSize(compressedBytes)}). Click Save Storefront Settings.`,
          scope: "settings",
        });
      }
    } catch (err) {
      setBannerMsg({
        tone: "err",
        text: err instanceof Error ? err.message : "QR upload failed.",
        scope: "settings",
      });
    } finally {
      setUploadingQr(false);
    }
  }

  async function handleLogoFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingLogo(true);
    setBannerMsg(null);

    try {
      const { publicUrl, originalBytes, compressedBytes } = await uploadImageToR2({
        file,
        scope: "seller_logo",
      });
      if (publicUrl) {
        setLogoUrl(publicUrl);
        setBannerMsg({
          tone: "ok",
          text: `Brand logo uploaded (${formatByteSize(originalBytes)} → ${formatByteSize(compressedBytes)}). Click Save Storefront Settings to publish.`,
          scope: "settings",
        });
      }
    } catch (err) {
      setBannerMsg({
        tone: "err",
        text: err instanceof Error ? err.message : "Brand logo upload failed.",
        scope: "settings",
      });
    } finally {
      setUploadingLogo(false);
    }
  }

  useEffect(() => {
    const clean = slug
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "");

    if (!clean || clean.length < 3) {
      setSlugCheck({ state: "idle" });
      return;
    }
    if (!SLUG_REGEX.test(clean)) {
      setSlugCheck({
        state: "taken",
        message: "Use lowercase letters, numbers, and single hyphens only.",
      });
      return;
    }
    if (RESERVED_SLUGS.has(clean)) {
      setSlugCheck({
        state: "taken",
        message: `/${clean} is a reserved system URL.`,
      });
      return;
    }
    if (profile && profile.slug === clean) {
      setSlugCheck({ state: "available", message: "Your current live URL" });
      return;
    }

    let cancelled = false;
    setSlugCheck({ state: "checking" });
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/seller/slug-check?slug=${encodeURIComponent(clean)}`
        );
        const json = await res.json();
        if (cancelled) return;
        if (res.ok && json.ok) {
          if (json.data.available) {
            setSlugCheck({ state: "available", message: "Available" });
          } else {
            setSlugCheck({
              state: "taken",
              message: json.data.reason || "Already taken by another store.",
            });
          }
        }
      } catch {
        if (!cancelled) setSlugCheck({ state: "idle" });
      }
    }, 350);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [slug, profile]);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = businessName.trim();
    const normalizedSlug = slug
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "");
    if (normalizedSlug !== slug) {
      setSlug(normalizedSlug);
    }

    if (cleanName.length < 2 || cleanName.length > 80) {
      setBannerMsg({
        tone: "err",
        text: "Business name must be between 2 and 80 characters.",
        scope: "settings",
      });
      return;
    }
    if (
      normalizedSlug.length < 3 ||
      normalizedSlug.length > 40 ||
      !SLUG_REGEX.test(normalizedSlug)
    ) {
      setBannerMsg({
        tone: "err",
        text: "Storefront URL must be 3–40 lowercase letters, numbers, or single hyphens.",
        scope: "settings",
      });
      return;
    }
    if (RESERVED_SLUGS.has(normalizedSlug)) {
      setBannerMsg({
        tone: "err",
        text: `"/gloombook/${normalizedSlug}" is a reserved URL. Choose another store slug.`,
        scope: "settings",
      });
      return;
    }
    if (slugCheck.state === "taken") {
      setBannerMsg({
        tone: "err",
        text: slugCheck.message || "That Storefront URL is already taken.",
        scope: "settings",
      });
      return;
    }
    const cleanEmail = contactEmail.trim().toLowerCase();
    const cleanPhone = contactPhone.trim();
    if (
      !cleanEmail ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) ||
      cleanEmail.length > 160
    ) {
      setBannerMsg({
        tone: "err",
        text: "Please enter a valid contact email address.",
        scope: "settings",
      });
      return;
    }
    if (!isContactEmailAuthenticated) {
      setBannerMsg({
        tone: "err",
        text: "Verify this alternate contact email with an OTP code before saving it to your store (or use your Google login email).",
        scope: "settings",
      });
      return;
    }
    if (!INDIAN_PHONE_REGEX.test(cleanPhone)) {
      setBannerMsg({
        tone: "err",
        text: "Enter a valid 10-digit Indian mobile number (starting with 6–9).",
        scope: "settings",
      });
      return;
    }
    const cleanUpiId = upiId.trim();
    if (cleanUpiId && !isValidUpiId(cleanUpiId)) {
      setBannerMsg({
        tone: "err",
        text: "Enter a valid UPI ID like yourstore@okaxis (no spaces).",
        scope: "settings",
      });
      return;
    }
    if (!cleanUpiId && !upiQrUrl) {
      setBannerMsg({
        tone: "err",
        text: "Enter a UPI ID, upload a UPI QR image, or both before saving Storefront Settings.",
        scope: "settings",
      });
      return;
    }
    if (bio.trim().length > 500) {
      setBannerMsg({
        tone: "err",
        text: "Store bio must be 500 characters or fewer.",
        scope: "settings",
      });
      return;
    }
    if (goals.trim().length > 300) {
      setBannerMsg({
        tone: "err",
        text: "Shipping / dispatch note must be 300 characters or fewer.",
        scope: "settings",
      });
      return;
    }
    if (shopLocation.trim().length > 220) {
      setBannerMsg({
        tone: "err",
        text: "Shop / stall location must be 220 characters or fewer.",
        scope: "settings",
      });
      return;
    }
    if (shopMapUrl.trim() && !isValidGoogleMapsUrl(shopMapUrl)) {
      setShowOptionalSettings(true);
      setBannerMsg({
        tone: "err",
        text: "Google Maps link must be a valid Google Maps URL (e.g. https://maps.app.goo.gl/... or https://maps.google.com/...).",
        scope: "settings",
      });
      return;
    }
    if (instagram.trim() && !isValidInstagramInput(instagram)) {
      setShowOptionalSettings(true);
      setBannerMsg({
        tone: "err",
        text: "Instagram must be a valid @handle or https://instagram.com/... URL.",
        scope: "settings",
      });
      return;
    }
    if (website.trim() && !isValidHttpUrl(website)) {
      setShowOptionalSettings(true);
      setBannerMsg({
        tone: "err",
        text: "Website URL must start with https:// or http://.",
        scope: "settings",
      });
      return;
    }
    if (onboardingMode && !complianceAccepted) {
      setBannerMsg({
        tone: "err",
        text: "Please confirm the seller terms & compliance checkbox before publishing your store.",
        scope: "settings",
      });
      return;
    }

    setSavingProfile(true);
    setBannerMsg(null);

    try {
      const res = await fetch("/api/seller/profile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessName,
          slug: normalizedSlug,
          contactEmail: cleanEmail,
          contactPhone: cleanPhone,
          showPhonePublicly,
          bio,
          goals,
          shopLocation,
          shopMapUrl,
          socialLinks: { instagram, website },
          upiId: cleanUpiId,
          upiQrUrl,
          logoUrl,
          defaultDeliveryType,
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
        scope: "settings",
      });
      if (onboardingMode && onboardingStep === 2) {
        setOnboardingStep(3);
      }
    } catch (err) {
      setBannerMsg({
        tone: "err",
        text: err instanceof Error ? err.message : "Failed to save settings.",
        scope: "settings",
      });
    } finally {
      setSavingProfile(false);
    }
  }

  useEffect(() => {
    if (!generatedTgLink) {
      setTgQrDataUrl("");
      return;
    }
    const qrTarget = toTelegramAppLink(generatedTgLink);
    let cancelled = false;
    QRCode.toDataURL(qrTarget, {
      width: 240,
      margin: 1,
      errorCorrectionLevel: "M",
      color: { dark: "#0F172A", light: "#FFFFFF" },
    })
      .then((url) => {
        if (!cancelled) setTgQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setTgQrDataUrl("");
      });
    return () => {
      cancelled = true;
    };
  }, [generatedTgLink]);

  useEffect(() => {
    if (!generatedTgLink) return;
    let cancelled = false;
    const timer = setInterval(async () => {
      try {
        const res = await fetch("/api/seller/telegram-link", {
          cache: "no-store",
        });
        const json = await res.json();
        if (cancelled || !res.ok || !json.ok) return;
        const nextChats: SellerTelegramRecipient[] = json.data.chats || [];
        if (nextChats.length > tgPollBaselineCount) {
          setTelegramChats(nextChats);
          if (json.data.prefs) setTelegramPrefs(json.data.prefs);
          setGeneratedTgLink(null);
          setShowTgSettings(true);
          const newest = nextChats[nextChats.length - 1];
          setTgFeedback({
            tone: "ok",
            text: newest?.username
              ? `Linked @${newest.username} (${nextChats.length} connected).`
              : `Telegram account linked (${nextChats.length} connected).`,
          });
        }
      } catch {
        // Retry silently on next tick
      }
    }, 3000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [generatedTgLink, tgPollBaselineCount]);

  async function handleSaveUserProfile(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = profileName.trim();
    const cleanPhone = profilePhone.trim();
    if (cleanName.length < 2 || cleanName.length > 80) {
      setUserProfileFeedback({
        tone: "err",
        text: "Display name must be between 2 and 80 characters.",
      });
      return;
    }
    if (cleanPhone && !INDIAN_PHONE_REGEX.test(cleanPhone)) {
      setUserProfileFeedback({
        tone: "err",
        text: "Enter a valid 10-digit Indian mobile number (starting with 6–9) or leave blank.",
      });
      return;
    }

    setSavingUserProfile(true);
    setUserProfileFeedback(null);
    try {
      const res = await fetch("/api/seller/user-profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          displayName: cleanName,
          ownerPhone: cleanPhone,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message || "Failed to update User Profile.");
      }
      setUserProfile(json.data.userProfile);
      setProfileName(json.data.userProfile.displayName);
      setProfilePhone(json.data.userProfile.ownerPhone || "");
      if (!profile && json.data.userProfile.ownerPhone && !contactPhone) {
        setContactPhone(json.data.userProfile.ownerPhone);
      }
      setUserProfileFeedback({
        tone: "ok",
        text: "User profile saved.",
      });
      if (onboardingMode && onboardingStep === 1) {
        setOnboardingStep(2);
      }
    } catch (err) {
      setUserProfileFeedback({
        tone: "err",
        text: err instanceof Error ? err.message : "Could not save profile.",
      });
    } finally {
      setSavingUserProfile(false);
    }
  }

  async function handleSendEmailOtp() {
    const cleanEmail = contactEmail.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setEmailOtpFeedback({ tone: "err", text: "Enter a valid email first." });
      return;
    }

    setSendingEmailOtp(true);
    setEmailOtpFeedback(null);
    try {
      const res = await fetch("/api/seller/verify-contact/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "send",
          email: cleanEmail,
          businessName: businessName.trim() || userProfile.displayName,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message || "Could not send Email OTP.");
      }
      if (json.data?.alreadyVerified) {
        setVerifiedEmail(json.data.email);
        setEmailOtpOpen(false);
        setEmailOtpFeedback({
          tone: "ok",
          text: "Verified via your account.",
        });
        return;
      }
      setEmailOtpOpen(true);
      setEmailOtpCode("");
      setEmailOtpFeedback({
        tone: "ok",
        text: `6-digit code sent to ${cleanEmail}.`,
      });
    } catch (err) {
      setEmailOtpFeedback({
        tone: "err",
        text: err instanceof Error ? err.message : "Failed to send Email OTP.",
      });
    } finally {
      setSendingEmailOtp(false);
    }
  }

  async function handleVerifyEmailOtp() {
    const cleanEmail = contactEmail.trim().toLowerCase();
    const cleanCode = emailOtpCode.replace(/\D/g, "").slice(0, 6);
    if (cleanCode.length !== 6) {
      setEmailOtpFeedback({ tone: "err", text: "Enter the 6-digit email OTP." });
      return;
    }

    setVerifyingEmailOtp(true);
    setEmailOtpFeedback(null);
    try {
      const res = await fetch("/api/seller/verify-contact/email", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "verify",
          email: cleanEmail,
          code: cleanCode,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(
          json?.error?.message || "Invalid email verification code."
        );
      }
      setVerifiedEmail(json.data.verifiedEmail);
      setEmailOtpOpen(false);
      setEmailOtpCode("");
      setEmailOtpFeedback({ tone: "ok", text: "Email verified!" });
      if (profile && profile.contactEmail === json.data.verifiedEmail) {
        setProfile({ ...profile, emailVerified: true });
      }
    } catch (err) {
      setEmailOtpFeedback({
        tone: "err",
        text: err instanceof Error ? err.message : "Verification failed.",
      });
    } finally {
      setVerifyingEmailOtp(false);
    }
  }

  async function handleConnectTelegram() {
    setConnectingTg(true);
    setTgFeedback(null);
    setTgPollBaselineCount(telegramChats.length);

    try {
      const res = await fetch("/api/seller/telegram-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message || "Could not create Telegram link.");
      }

      setGeneratedTgLink(json.data.deepLink);
      const appUrl =
        json.data.appDeepLink || toTelegramAppLink(json.data.deepLink);
      window.location.href = appUrl;
    } catch (err) {
      setTgFeedback({
        tone: "err",
        text: err instanceof Error ? err.message : "Telegram link error.",
      });
    } finally {
      setConnectingTg(false);
    }
  }

  async function handleRefreshTelegramStatus() {
    setCheckingTgStatus(true);
    setTgFeedback(null);
    try {
      const res = await fetch("/api/seller/telegram-link", {
        cache: "no-store",
      });
      const json = await res.json();
      if (res.ok && json.ok) {
        const nextChats: SellerTelegramRecipient[] = json.data.chats || [];
        setTelegramChats(nextChats);
        if (json.data.prefs) setTelegramPrefs(json.data.prefs);
        if (nextChats.length > tgPollBaselineCount) {
          setGeneratedTgLink(null);
          setShowTgSettings(true);
          setTgFeedback({
            tone: "ok",
            text: `Telegram updated (${nextChats.length} connected).`,
          });
        } else {
          setTgFeedback({
            tone: "err",
            text: "Not linked yet — tap Start inside Telegram after opening the link.",
          });
        }
      }
    } catch {
      setTgFeedback({
        tone: "err",
        text: "Could not check Telegram status.",
      });
    } finally {
      setCheckingTgStatus(false);
    }
  }

  async function handleCopyTelegramLink() {
    if (!generatedTgLink) return;
    try {
      await navigator.clipboard.writeText(generatedTgLink);
      setCopiedTgLink(true);
      setTimeout(() => setCopiedTgLink(false), 2000);
    } catch {
      // Ignore clipboard permissions
    }
  }

  async function handleSendTelegramTest() {
    setTestingTg(true);
    setTgFeedback(null);
    try {
      const res = await fetch("/api/seller/telegram-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test" }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message || "Failed to send test alert.");
      }
      const count = json.data?.delivered ?? 1;
      setTgFeedback({
        tone: "ok",
        text:
          count > 1
            ? `Test alert sent to all ${count} linked Telegram chats!`
            : "Test alert sent! Check your Telegram chat.",
      });
    } catch (err) {
      setTgFeedback({
        tone: "err",
        text: err instanceof Error ? err.message : "Test alert failed.",
      });
    } finally {
      setTestingTg(false);
    }
  }

  async function handleToggleTelegramPref(key: keyof SellerTelegramPrefs) {
    const previous = telegramPrefs;
    const nextPrefs: SellerTelegramPrefs = {
      ...telegramPrefs,
      [key]: !telegramPrefs[key],
    };
    setTelegramPrefs(nextPrefs);
    setSavingTgPrefs(true);
    setTgFeedback(null);

    try {
      const res = await fetch("/api/seller/telegram-link", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(nextPrefs),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message || "Could not update alert setting.");
      }
      if (json.data?.prefs) setTelegramPrefs(json.data.prefs);
      setTgFeedback({ tone: "ok", text: "Alert settings saved." });
    } catch (err) {
      setTelegramPrefs(previous);
      setTgFeedback({
        tone: "err",
        text: err instanceof Error ? err.message : "Failed to save preference.",
      });
    } finally {
      setSavingTgPrefs(false);
    }
  }

  async function handleDisconnectTelegram(chatId?: string) {
    setRemovingTgChatId(chatId || "ALL");
    setTgFeedback(null);
    try {
      const query = chatId ? `?chatId=${encodeURIComponent(chatId)}` : "";
      const res = await fetch(`/api/seller/telegram-link${query}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message || "Could not remove Telegram.");
      }
      const remaining: SellerTelegramRecipient[] = json.data?.chats || [];
      setTelegramChats(remaining);
      if (remaining.length === 0) {
        setGeneratedTgLink(null);
        setShowTgSettings(false);
      }
      setTgFeedback({
        tone: "ok",
        text: chatId
          ? "Telegram account unlinked."
          : "All Telegram accounts disconnected.",
      });
    } catch (err) {
      setTgFeedback({
        tone: "err",
        text: err instanceof Error ? err.message : "Failed to disconnect.",
      });
    } finally {
      setRemovingTgChatId(null);
    }
  }

  async function handleProductImgUpload(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    const remainingSlots = Math.max(0, 3 - prodImageUrls.length);
    if (remainingSlots === 0) {
      setBannerMsg({
        tone: "err",
        text: "Maximum 3 photos per product. Remove one to upload another.",
        scope: "products",
      });
      e.target.value = "";
      return;
    }

    const filesToUpload = Array.from(fileList).slice(0, remainingSlots);
    const skippedCount = fileList.length - filesToUpload.length;

    setUploadingProdImg(true);
    setBannerMsg(null);

    try {
      const uploaded: string[] = [];
      let totalOrig = 0;
      let totalComp = 0;

      for (const file of filesToUpload) {
        const { publicUrl, originalBytes, compressedBytes } =
          await uploadImageToR2({
            file,
            scope: "seller_product",
          });
        if (publicUrl) {
          uploaded.push(publicUrl);
          totalOrig += originalBytes;
          totalComp += compressedBytes;
        }
      }

      if (uploaded.length > 0) {
        setProdImageUrls((prev) => [...prev, ...uploaded].slice(0, 3));
        setBannerMsg({
          tone: "ok",
          text:
            skippedCount > 0
              ? `Uploaded ${uploaded.length} photo${uploaded.length > 1 ? "s" : ""} (limit 3 max; skipped ${skippedCount}).`
              : `${uploaded.length} product photo${uploaded.length > 1 ? "s" : ""} uploaded (${formatByteSize(totalOrig)} → ${formatByteSize(totalComp)}).`,
          scope: "products",
        });
      }
    } catch (err) {
      setBannerMsg({
        tone: "err",
        text: err instanceof Error ? err.message : "Product photo upload failed.",
        scope: "products",
      });
    } finally {
      e.target.value = "";
      setUploadingProdImg(false);
    }
  }

  function startEditProduct(prod: Product) {
    setEditingProductId(prod.id);
    setProdTitle(prod.title);
    setProdDesc(prod.description);
    setProdPrice(String(prod.priceInr));
    setProdType(prod.productType);
    setProdVariants((prod.variants || []).join(", "));
    setProdStockCount(prod.stockCount === null ? "" : String(prod.stockCount));
    setProdImageUrls(
      prod.imageUrls && prod.imageUrls.length > 0
        ? prod.imageUrls.slice(0, 3)
        : [prod.imageUrl]
    );
    setConfirmDeleteProdId(null);
    setBannerMsg(null);
    setProductView("form");
  }

  function resetProductForm() {
    setEditingProductId(null);
    setProdTitle("");
    setProdDesc("");
    setProdPrice("");
    const preferred = profile?.defaultDeliveryType || defaultDeliveryType;
    setProdType(
      preferred === "PICKUP" ? "PICKUP" : preferred === "BOTH" ? "BOTH" : "PHYSICAL"
    );
    setProdVariants("");
    setProdStockCount("");
    setProdImageUrls([]);
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    setSavingProduct(true);
    setBannerMsg(null);

    try {
      if (prodImageUrls.length === 0) {
        throw new Error("Please upload at least 1 product photo.");
      }

      const trimmedStock = prodStockCount.trim();
      const parsedStock =
        trimmedStock === "" ? null : Number.parseInt(trimmedStock, 10);
      if (
        parsedStock !== null &&
        (!Number.isFinite(parsedStock) || parsedStock < 0 || parsedStock > 100000)
      ) {
        throw new Error(
          "Stock quantity must be a whole number (0–100,000), or leave blank."
        );
      }

      const parsedVariants = Array.from(
        new Set(
          prodVariants
            .split(",")
            .map((v) => v.trim())
            .filter(Boolean)
        )
      ).slice(0, 20);

      const payload = {
        title: prodTitle,
        description: prodDesc,
        priceInr: Number(prodPrice),
        imageUrl: prodImageUrls[0],
        imageUrls: prodImageUrls.slice(0, 3),
        productType: prodType,
        variants: parsedVariants,
        ...(editingProductId ? {} : { inStock: true }),
        stockCount: parsedStock,
      };

      const url = editingProductId
        ? `/api/seller/products/${editingProductId}`
        : "/api/seller/products";
      const res = await fetch(url, {
        method: editingProductId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(
          json?.error?.message ||
            (editingProductId ? "Failed to update product." : "Failed to add product.")
        );
      }

      if (editingProductId) {
        setProducts((prev) =>
          prev.map((p) => (p.id === editingProductId ? json.data.product : p))
        );
        setBannerMsg({
          tone: "ok",
          text: `"${json.data.product.title}" updated.`,
          scope: "products",
        });
      } else {
        setProducts([json.data.product, ...products]);
        setBannerMsg({
          tone: "ok",
          text: `"${json.data.product.title}" published to your storefront.`,
          scope: "products",
        });
      }
      resetProductForm();
      setProductView("list");
    } catch (err) {
      setBannerMsg({
        tone: "err",
        text: err instanceof Error ? err.message : "Could not save product.",
        scope: "products",
      });
    } finally {
      setSavingProduct(false);
    }
  }

  async function handleDeleteProduct(productId: string) {
    setDeletingProdId(productId);
    setBannerMsg(null);
    try {
      const res = await fetch(`/api/seller/products/${productId}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message || "Could not delete product.");
      }
      setProducts((prev) => prev.filter((p) => p.id !== productId));
      if (editingProductId === productId) {
        resetProductForm();
      }
      setConfirmDeleteProdId(null);
      setBannerMsg({
        tone: "ok",
        text: "Product removed from catalog.",
      });
    } catch (err) {
      setBannerMsg({
        tone: "err",
        text: err instanceof Error ? err.message : "Failed to delete product.",
      });
    } finally {
      setDeletingProdId(null);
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
    nextStatus: "CONFIRMED" | "SHIPPED" | "REJECTED",
    shippingMeta?: { trackingNumber?: string; trackingUrl?: string }
  ) {
    setProcessingOrderId(orderId);
    setBannerMsg(null);

    try {
      const res = await fetch("/api/seller/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId,
          nextStatus,
          ...(nextStatus === "SHIPPED"
            ? {
                trackingNumber: shippingMeta?.trackingNumber?.trim() || null,
                trackingUrl: shippingMeta?.trackingUrl?.trim() || null,
              }
            : {}),
        }),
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

      if (nextStatus === "SHIPPED") {
        setShippingOrderId(null);
        setTrackingNumberDraft("");
        setTrackingUrlDraft("");
      }

      setBannerMsg({
        tone: "ok",
        text:
          nextStatus === "CONFIRMED"
            ? "Payment confirmed & Verified Review email sent to buyer."
            : nextStatus === "SHIPPED"
              ? "Order marked as Shipped. Tracking details are now live on the buyer's receipt."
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

  const toIstDateKey = (iso: string) =>
    new Date(iso).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" }); // YYYY-MM-DD

  const toIstMonthKey = (iso: string) => toIstDateKey(iso).slice(0, 7); // YYYY-MM

  const formatIstMonthLabel = (monthKey: string) => {
    const [y, m] = monthKey.split("-").map(Number);
    if (!y || !m) return monthKey;
    return new Date(Date.UTC(y, m - 1, 15)).toLocaleDateString("en-IN", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    });
  };

  const todayIstKey = toIstDateKey(new Date().toISOString());
  const yesterdayIstKey = toIstDateKey(
    new Date(Date.now() - 86400000).toISOString()
  );

  const formatIstDayHeader = (dateKey: string) => {
    const [y, m, d] = dateKey.split("-").map(Number);
    if (!y || !m || !d) return dateKey;
    const formatted = new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(
      "en-IN",
      { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }
    );
    if (dateKey === todayIstKey) return `Today · ${formatted}`;
    if (dateKey === yesterdayIstKey) return `Yesterday · ${formatted}`;
    return formatted;
  };

  const availableOrderMonths = Array.from(
    new Set(orders.map((o) => toIstMonthKey(o.createdAt)))
  ).sort((a, b) => b.localeCompare(a));

  const normalizedQuery = orderSearch.trim().toLowerCase();
  const filteredOrders = orders.filter((o) => {
    if (orderFilter !== "ALL" && o.status !== orderFilter) return false;
    if (
      orderMonthFilter !== "ALL" &&
      toIstMonthKey(o.createdAt) !== orderMonthFilter
    ) {
      return false;
    }
    if (!normalizedQuery) return true;
    return (
      o.utrNumber.toLowerCase().includes(normalizedQuery) ||
      o.buyerName.toLowerCase().includes(normalizedQuery) ||
      o.buyerPhone.includes(normalizedQuery) ||
      o.productTitle.toLowerCase().includes(normalizedQuery)
    );
  });

  const groupedOrdersByDate = Array.from(
    filteredOrders.reduce((map, order) => {
      const key = toIstDateKey(order.createdAt);
      const list = map.get(key) || [];
      list.push(order);
      map.set(key, list);
      return map;
    }, new Map<string, typeof filteredOrders>())
  ).sort((a, b) => b[0].localeCompare(a[0]));

  const filteredConfirmedTotal = filteredOrders
    .filter((o) => o.status === "CONFIRMED" || o.status === "SHIPPED")
    .reduce((sum, o) => sum + o.amountInr, 0);

  useEffect(() => {
    if (!profileMenuOpen) return;
    function handleOutsideClick(e: MouseEvent) {
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(e.target as Node)
      ) {
        setProfileMenuOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setProfileMenuOpen(false);
    }
    document.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [profileMenuOpen]);

  function openAccountSection(tab: "profile" | "settings") {
    setProfileMenuOpen(false);
    if (onboardingMode) {
      setOnboardingStep(tab === "profile" ? 1 : 2);
      return;
    }
    setOnboardingMode(false);
    setActiveTab(tab);
  }

  return (
    <div className="relative isolate min-h-screen overflow-x-clip bg-white text-[#0F172A]">
      <TopAmbientAurora />

      <div className="mx-auto max-w-6xl px-4 py-5 sm:px-8 sm:py-10">
        {/* Clean Modern Header — No Email Text Clutter, Top-Right Profile Settings Menu */}
        <header className="flex items-center justify-between gap-3 border-b border-slate-200/80 pb-4 sm:gap-4 sm:pb-6">
          <div className="min-w-0">
            <p className="text-xs font-medium text-[#64748B]">
              Gloombook Seller Studio
            </p>
            <h1 className="font-display-brief mt-0.5 truncate text-xl font-bold text-[#0F172A] sm:mt-1 sm:text-4xl">
              {profile?.businessName || "Set Up Your Store"}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {profile && (
              <Link
                href={`/gloombook/${profile.slug}`}
                target="_blank"
                className="group hidden h-9 items-center gap-2 rounded-xl border border-slate-200/90 bg-white px-3.5 text-xs font-medium text-[#0F172A] shadow-2xs transition-all hover:border-slate-300 hover:bg-slate-50 sm:inline-flex"
              >
                <span>/gloombook/{profile.slug}</span>
                <FontAwesomeIcon
                  icon={faArrowUpRightFromSquare}
                  className="h-3 w-3 text-[#475569] transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                />
              </Link>
            )}

            {/* Profile & Settings Dropdown */}
            <div ref={profileMenuRef} className="relative">
              <button
                type="button"
                aria-expanded={profileMenuOpen}
                aria-haspopup="menu"
                onClick={() => setProfileMenuOpen((prev) => !prev)}
                className="inline-flex h-9 items-center gap-2 rounded-full border border-slate-200/90 bg-white pr-3 pl-1.5 text-xs font-medium text-[#0F172A] shadow-2xs transition-all hover:border-slate-300 hover:bg-slate-50"
              >
                {sellerPicture ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={sellerPicture}
                    alt={userProfile.displayName || sellerName || "Account"}
                    referrerPolicy="no-referrer"
                    className="h-6 w-6 shrink-0 rounded-full border border-slate-200 object-cover"
                  />
                ) : (
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0F172A] text-[11px] font-semibold text-white">
                    {(userProfile.displayName || sellerName || sellerEmail || "S")
                      .charAt(0)
                      .toUpperCase()}
                  </span>
                )}
                <span className="max-w-[96px] truncate">
                  {(userProfile.displayName || sellerName)?.split(" ")[0] ||
                    "Account"}
                </span>
                {(!profile || !telegramConnected) && (
                  <span
                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500"
                    title="Setup items available"
                  />
                )}
                <FontAwesomeIcon
                  icon={faChevronDown}
                  className={`h-2.5 w-2.5 text-[#64748B] transition-transform duration-150 ${
                    profileMenuOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              {profileMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 z-50 mt-2 w-64 origin-top-right overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-1.5 shadow-xl shadow-slate-900/10"
                >
                  <div className="flex items-center gap-2.5 rounded-xl bg-[#FAFAFC] px-3 py-2.5">
                    {sellerPicture ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={sellerPicture}
                        alt=""
                        referrerPolicy="no-referrer"
                        className="h-8 w-8 shrink-0 rounded-full border border-slate-200 object-cover"
                      />
                    ) : (
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#0F172A] text-xs font-semibold text-white">
                        {(sellerName || sellerEmail || "S")
                          .charAt(0)
                          .toUpperCase()}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-semibold text-[#0F172A]">
                        {userProfile.displayName || sellerName || "Store Owner"}
                      </p>
                      <p className="truncate text-[11px] text-[#64748B]">
                        {userProfile.primaryEmail || sellerEmail}
                      </p>
                    </div>
                  </div>

                  <div className="my-1 border-t border-slate-100" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => openAccountSection("profile")}
                    className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#0F172A] transition-colors hover:bg-slate-50"
                  >
                    <span className="flex items-center gap-2.5">
                      <FontAwesomeIcon
                        icon={faUser}
                        className="h-3.5 w-3.5 text-[#475569]"
                      />
                      User Profile
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => openAccountSection("settings")}
                    className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#0F172A] transition-colors hover:bg-slate-50"
                  >
                    <span className="flex items-center gap-2.5">
                      <FontAwesomeIcon
                        icon={faSliders}
                        className="h-3.5 w-3.5 text-[#475569]"
                      />
                      Store Settings &amp; UPI
                    </span>
                    {!profile && (
                      <span className="rounded-full bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                        Setup
                      </span>
                    )}
                  </button>

                  {profile && (
                    <Link
                      href={`/gloombook/${profile.slug}`}
                      target="_blank"
                      onClick={() => setProfileMenuOpen(false)}
                      className="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-medium text-[#0F172A] transition-colors hover:bg-slate-50"
                    >
                      <span className="flex items-center gap-2.5">
                        <FontAwesomeIcon
                          icon={faArrowUpRightFromSquare}
                          className="h-3.5 w-3.5 text-[#475569]"
                        />
                        View Storefront
                      </span>
                      <span className="truncate text-[10px] text-[#64748B]">
                        /{profile.slug}
                      </span>
                    </Link>
                  )}

                  <div className="my-1 border-t border-slate-100" />

                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleSignOut}
                    className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-red-600 transition-colors hover:bg-red-50"
                  >
                    <FontAwesomeIcon
                      icon={faRightFromBracket}
                      className="h-3.5 w-3.5"
                    />
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Workspace Navigation: Daily Studio Tabs vs Single Back Button on Account/Settings */}
        {!onboardingMode && (
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 sm:mt-6">
            {activeTab === "profile" || activeTab === "settings" ? (
              <button
                type="button"
                onClick={() => {
                  if (!profile) {
                    setOnboardingMode(true);
                    setOnboardingStep(activeTab === "settings" ? 2 : 1);
                  } else {
                    setActiveTab("orders");
                  }
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-[#0F172A] transition-colors hover:bg-slate-50"
              >
                <FontAwesomeIcon icon={faArrowLeft} className="h-3 w-3" />
                {profile ? "Back to Studio" : "Back to Guided Setup"}
              </button>
            ) : (
              <nav className="grid w-full grid-cols-3 gap-1 rounded-2xl bg-[#F5F5F7] p-1 sm:inline-flex sm:w-auto sm:p-1.5">
                {[
                  {
                    id: "orders" as const,
                    icon: faChartLine,
                    mobileLabel: "Orders",
                    badge: analytics.pendingOrdersCount,
                    label: `Orders (${analytics.pendingOrdersCount} Pending)`,
                  },
                  {
                    id: "products" as const,
                    icon: faBoxesStacked,
                    mobileLabel: "Products",
                    badge: products.length,
                    label: `Products (${products.length})`,
                  },
                  {
                    id: "qna" as const,
                    icon: faComments,
                    mobileLabel: "Q&A",
                    badge: qnaList.filter((q) => !q.answeredAt).length,
                    label: (() => {
                      const pendingCount = qnaList.filter((q) => !q.answeredAt).length;
                      return pendingCount > 0 ? `Questions (${pendingCount})` : "Questions";
                    })(),
                  },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex min-w-0 flex-col items-center justify-center gap-1 rounded-xl px-2 py-2 text-[11px] font-medium transition-all sm:flex-row sm:gap-2 sm:whitespace-nowrap sm:px-4 sm:text-xs ${
                      activeTab === tab.id
                        ? "bg-white text-[#0F172A] shadow-xs"
                        : "text-[#475569] hover:text-[#0F172A]"
                    }`}
                  >
                    <span className="relative inline-flex items-center justify-center">
                      <FontAwesomeIcon
                        icon={tab.icon}
                        className="h-3.5 w-3.5 shrink-0"
                      />
                      {tab.badge !== null && tab.badge > 0 && (
                        <span className="font-mono-tabular -top-1.5 -right-2.5 absolute inline-flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-[#0F172A] px-1 text-[9px] font-bold text-white sm:hidden">
                          {tab.badge}
                        </span>
                      )}
                    </span>
                    <span className="sm:hidden">{tab.mobileLabel}</span>
                    <span className="hidden sm:inline">{tab.label}</span>
                  </button>
                ))}
              </nav>
            )}
          </div>
        )}

        {bannerMsg && !bannerMsg.scope && (
          <div
            className={`mt-5 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
              bannerMsg.tone === "ok"
                ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                : "border-red-200 bg-red-50 text-red-900"
            }`}
          >
            <span>{bannerMsg.text}</span>
            <button
              type="button"
              onClick={() => setBannerMsg(null)}
              aria-label="Dismiss notification"
              className="shrink-0 rounded p-0.5 opacity-70 hover:opacity-100"
            >
              <FontAwesomeIcon icon={faXmark} className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {profile?.suspended && (
          <div className="mt-5 rounded-2xl border border-red-200 bg-red-50/80 p-4 sm:p-5">
            <p className="text-sm font-semibold text-red-900">
              Your storefront is temporarily suspended
            </p>
            <p className="mt-1 text-xs leading-relaxed text-red-800">
              Buyers currently cannot view{" "}
              <span className="font-mono-tabular">/gloombook/{profile.slug}</span>.
              {profile.suspensionReason
                ? ` Reason: ${profile.suspensionReason}`
                : " Submit an appeal below or contact support to resolve this."}
            </p>

            {profile.appealMessage ? (
              <div className="mt-3 rounded-xl border border-red-200/80 bg-white px-3.5 py-2.5 text-xs text-[#334155]">
                <p className="font-semibold text-[#0F172A]">Appeal submitted</p>
                <p className="mt-1 whitespace-pre-wrap">{profile.appealMessage}</p>
                {profile.appealSubmittedAt && (
                  <p className="mt-1 text-[11px] text-[#64748B]">
                    Sent {formatIstDateTime(profile.appealSubmittedAt)} IST · Support:
                    gloombook0@gmail.com
                  </p>
                )}
              </div>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setSubmittingAppeal(true);
                  setBannerMsg(null);
                  try {
                    const res = await fetch("/api/seller/appeal", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ message: appealDraft }),
                    });
                    const json = await res.json();
                    if (!res.ok || !json.ok) {
                      throw new Error(
                        json?.error?.message || "Could not submit appeal."
                      );
                    }
                    setProfile((prev) =>
                      prev
                        ? {
                            ...prev,
                            appealMessage: json.data.appealMessage,
                            appealSubmittedAt: json.data.appealSubmittedAt,
                          }
                        : prev
                    );
                    setAppealDraft("");
                    setBannerMsg({
                      tone: "ok",
                      text: "Appeal submitted. Our admin team will review it shortly.",
                    });
                  } catch (err) {
                    setBannerMsg({
                      tone: "err",
                      text:
                        err instanceof Error
                          ? err.message
                          : "Could not submit appeal.",
                    });
                  } finally {
                    setSubmittingAppeal(false);
                  }
                }}
                className="mt-3 space-y-2"
              >
                <textarea
                  required
                  minLength={10}
                  maxLength={1000}
                  rows={2}
                  value={appealDraft}
                  onChange={(e) => setAppealDraft(e.target.value)}
                  placeholder="Explain the issue or share proof to get your store restored..."
                  className="w-full rounded-xl border border-red-200 bg-white px-3 py-2 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-red-400 focus:outline-none"
                />
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="submit"
                    disabled={submittingAppeal || appealDraft.trim().length < 10}
                    className="h-9 rounded-lg bg-[#111111] px-4 text-xs font-medium text-white hover:bg-[#27272A] disabled:opacity-50"
                  >
                    {submittingAppeal ? "Sending..." : "Submit Appeal"}
                  </button>
                  <a
                    href="mailto:gloombook0@gmail.com?subject=Store%20Suspension%20Appeal"
                    className="text-xs font-medium text-red-900 underline"
                  >
                    Email gloombook0@gmail.com
                  </a>
                </div>
              </form>
            )}
          </div>
        )}

        {/* ===================================================================
            TAB 1: ORDERS, MONEY TRACING & IST ANALYTICS
            =================================================================== */}
        {!onboardingMode && activeTab === "orders" && (
          <div className="space-y-6 py-8">
            {/* Unified Ledger Metric Strip — 2x2 Compact on Phone, 4x1 on Desktop */}
            <div className="grid grid-cols-2 overflow-hidden rounded-2xl border border-slate-200/90 bg-white lg:grid-cols-4">
              <div className="min-w-0 border-r border-b border-slate-200/80 p-4 sm:p-5 lg:border-b-0">
                <p className="text-[11px] font-medium text-[#64748B] sm:text-xs">
                  Today · IST
                </p>
                <p className="font-mono-tabular mt-1 text-xl font-bold tracking-tight text-[#0F172A] sm:mt-1.5 sm:text-2xl">
                  {formatInr(analytics.todayRevenueInr)}
                </p>
                <p className="mt-1 text-[11px] text-[#64748B] sm:text-xs">
                  {analytics.todayConfirmedCount} verified{" "}
                  {analytics.todayConfirmedCount === 1 ? "order" : "orders"}
                </p>
              </div>

              <div className="min-w-0 border-b border-slate-200/80 p-4 sm:p-5 lg:border-r lg:border-b-0">
                <div className="flex items-center justify-between gap-1.5">
                  <p className="text-[11px] font-medium text-[#64748B] sm:text-xs">
                    This Month
                  </p>
                  {analytics.momGrowthPercent !== null && (
                    <span
                      className={`font-mono-tabular text-[10px] font-semibold sm:text-[11px] ${
                        analytics.momGrowthPercent >= 0
                          ? "text-emerald-700"
                          : "text-red-700"
                      }`}
                    >
                      {analytics.momGrowthPercent >= 0 ? "+" : ""}
                      {analytics.momGrowthPercent}%
                    </span>
                  )}
                </div>
                <p className="font-mono-tabular mt-1 text-xl font-bold tracking-tight text-[#0F172A] sm:mt-1.5 sm:text-2xl">
                  {formatInr(analytics.monthRevenueInr)}
                </p>
                <p className="mt-1 text-[11px] text-[#64748B] sm:text-xs">
                  {analytics.monthConfirmedCount} confirmed
                </p>
              </div>

              <div className="min-w-0 border-r border-slate-200/80 p-4 sm:p-5">
                <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#64748B] sm:text-xs">
                  {analytics.pendingOrdersCount > 0 && (
                    <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-500" />
                  )}
                  Pending Check
                </p>
                <p
                  className={`font-mono-tabular mt-1 text-xl font-bold tracking-tight sm:mt-1.5 sm:text-2xl ${
                    analytics.pendingOrdersCount > 0
                      ? "text-amber-700"
                      : "text-[#0F172A]"
                  }`}
                >
                  {formatInr(analytics.pendingPipelineInr)}
                </p>
                <p className="mt-1 text-[11px] text-[#64748B] sm:text-xs">
                  {analytics.pendingOrdersCount} awaiting UTR
                </p>
              </div>

              <div className="min-w-0 p-4 sm:p-5">
                <p className="text-[11px] font-medium text-[#64748B] sm:text-xs">
                  Lifetime
                </p>
                <p className="font-mono-tabular mt-1 text-xl font-bold tracking-tight text-[#0F172A] sm:mt-1.5 sm:text-2xl">
                  {formatInr(analytics.lifetimeRevenueInr)}
                </p>
                <p className="mt-1 text-[11px] text-[#64748B] sm:text-xs">
                  Avg {formatInr(analytics.averageOrderValueInr)} ·{" "}
                  {analytics.lifetimeConfirmedCount} total
                </p>
              </div>
            </div>

            {/* Clean Breakdown + Top Products */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="min-w-0 rounded-2xl border border-slate-200/90 bg-white p-5 lg:col-span-5">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="font-display-brief text-base font-bold text-[#0F172A]">
                    Order Funnel
                  </h2>
                  <span className="font-mono-tabular text-xs text-[#64748B]">
                    {orders.length} total
                  </span>
                </div>

                {orders.length > 0 && (
                  <div className="mt-3 flex h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="bg-emerald-600"
                      style={{
                        width: `${(analytics.lifetimeConfirmedCount / orders.length) * 100}%`,
                      }}
                    />
                    <div
                      className="bg-amber-400"
                      style={{
                        width: `${(analytics.pendingOrdersCount / orders.length) * 100}%`,
                      }}
                    />
                    <div
                      className="bg-red-400"
                      style={{
                        width: `${(analytics.rejectedOrdersCount / orders.length) * 100}%`,
                      }}
                    />
                  </div>
                )}

                <div className="mt-4 divide-y divide-slate-100 text-xs">
                  <div className="flex items-center justify-between py-2">
                    <span className="flex items-center gap-2 text-[#475569]">
                      <span className="h-2 w-2 rounded-full bg-emerald-600" />
                      Confirmed
                    </span>
                    <span className="font-mono-tabular font-medium text-[#0F172A]">
                      {analytics.lifetimeConfirmedCount} ·{" "}
                      {formatInr(analytics.lifetimeRevenueInr)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <span className="flex items-center gap-2 text-[#475569]">
                      <span className="h-2 w-2 rounded-full bg-amber-400" />
                      Pending
                    </span>
                    <span className="font-mono-tabular font-medium text-[#0F172A]">
                      {analytics.pendingOrdersCount} ·{" "}
                      {formatInr(analytics.pendingPipelineInr)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between py-2">
                    <span className="flex items-center gap-2 text-[#475569]">
                      <span className="h-2 w-2 rounded-full bg-red-400" />
                      Not Received
                    </span>
                    <span className="font-mono-tabular font-medium text-[#0F172A]">
                      {analytics.rejectedOrdersCount}
                    </span>
                  </div>
                </div>
              </div>

              <div className="min-w-0 rounded-2xl border border-slate-200/90 bg-white p-5 lg:col-span-7">
                <div className="flex items-baseline justify-between gap-2">
                  <h2 className="font-display-brief text-base font-bold text-[#0F172A]">
                    Top Products
                  </h2>
                  <span className="text-xs text-[#64748B]">
                    By confirmed revenue
                  </span>
                </div>

                {analytics.topProducts.length === 0 ? (
                  <p className="mt-4 text-xs text-[#64748B]">
                    No confirmed orders yet.
                  </p>
                ) : (
                  <div className="mt-3 divide-y divide-slate-100 text-sm">
                    {analytics.topProducts.map((tp, idx) => (
                      <div
                        key={tp.productId}
                        className="flex items-center justify-between gap-3 py-2.5"
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <span className="font-mono-tabular w-5 shrink-0 text-xs text-[#64748B]">
                            {idx + 1}.
                          </span>
                          <span className="truncate font-medium text-[#0F172A]">
                            {tp.title}
                          </span>
                        </span>
                        <span className="font-mono-tabular shrink-0 text-xs text-[#64748B]">
                          <strong className="font-semibold text-[#0F172A]">
                            {formatInr(tp.revenueInr)}
                          </strong>{" "}
                          · {tp.unitsSold} sold
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Order Filter, Search & CSV Export */}
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <div className="flex w-full gap-1 overflow-x-auto rounded-xl bg-[#F5F5F7] p-1 sm:inline-flex sm:w-auto">
                {(["ALL", "PENDING", "CONFIRMED", "SHIPPED", "REJECTED"] as const).map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setOrderFilter(st)}
                      className={`shrink-0 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-medium transition-all ${
                        orderFilter === st
                          ? "bg-white text-[#0F172A] shadow-2xs"
                          : "text-[#475569] hover:text-[#0F172A]"
                      }`}
                    >
                      {st === "PENDING" && analytics.pendingOrdersCount > 0
                        ? `Pending (${analytics.pendingOrdersCount})`
                        : st.charAt(0) + st.slice(1).toLowerCase()}
                    </button>
                  )
                )}
              </div>

              <div className="flex flex-1 flex-wrap items-center justify-end gap-2.5">
                <select
                  aria-label="Filter orders by month"
                  value={orderMonthFilter}
                  onChange={(e) => setOrderMonthFilter(e.target.value)}
                  className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                >
                  <option value="ALL">All Months</option>
                  {(availableOrderMonths.length > 0
                    ? availableOrderMonths
                    : [todayIstKey.slice(0, 7)]
                  ).map((mk) => (
                    <option key={mk} value={mk}>
                      {formatIstMonthLabel(mk)}
                    </option>
                  ))}
                </select>

                <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-1.5 sm:max-w-xs">
                  <FontAwesomeIcon
                    icon={faMagnifyingGlass}
                    className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]"
                  />
                  <input
                    type="search"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Search UTR, name, phone..."
                    className="min-w-0 flex-1 bg-transparent text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
                  />
                </div>

                <a
                  href="/api/seller/orders?format=csv"
                  className="inline-flex h-9 shrink-0 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-[#0F172A] shadow-2xs transition-colors hover:bg-slate-50"
                >
                  <FontAwesomeIcon icon={faDownload} className="h-3.5 w-3.5" />
                  <span>Export CSV</span>
                </a>
              </div>
            </div>

            {orderMonthFilter !== "ALL" && filteredOrders.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-[#FAFAFC] px-4 py-2 text-xs text-[#475569]">
                <span>
                  Showing <strong className="text-[#0F172A]">{filteredOrders.length}</strong>{" "}
                  {filteredOrders.length === 1 ? "order" : "orders"} in{" "}
                  <strong className="text-[#0F172A]">
                    {formatIstMonthLabel(orderMonthFilter)}
                  </strong>
                </span>
                <span className="font-mono-tabular font-semibold text-[#0F172A]">
                  Confirmed: {formatInr(filteredConfirmedTotal)}
                </span>
              </div>
            )}

            {filteredOrders.length === 0 ? (
              <div className="rounded-2xl border border-slate-200/80 bg-[#FAFAFC] p-10 text-center text-sm text-[#475569]">
                No orders matching this filter yet.
              </div>
            ) : (
              <div className="space-y-4">
                {groupedOrdersByDate.map(([dateKey, dayOrders]) => {
                  const dayConfirmed = dayOrders
                    .filter((o) => o.status === "CONFIRMED" || o.status === "SHIPPED")
                    .reduce((sum, o) => sum + o.amountInr, 0);
                  return (
                    <section key={dateKey} className="space-y-2">
                      <div className="flex items-center justify-between gap-2 px-1 text-xs">
                        <h3 className="font-semibold text-[#0F172A]">
                          {formatIstDayHeader(dateKey)}
                        </h3>
                        <span className="font-mono-tabular text-[#64748B]">
                          {dayOrders.length} {dayOrders.length === 1 ? "order" : "orders"}
                          {dayConfirmed > 0 ? ` · ${formatInr(dayConfirmed)}` : ""}
                        </span>
                      </div>
                      <div className="divide-y divide-slate-200/80 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-xs">
                        {dayOrders.map((order) => (
                  <div
                    key={order.id}
                    className="flex flex-col justify-between gap-4 p-5 transition-colors hover:bg-[#FAFAFC] lg:flex-row lg:items-center"
                  >
                    <div className="min-w-0 space-y-1 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-tabular text-xs font-medium text-[#64748B]">
                          #{order.id.slice(0, 8).toUpperCase()}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                            order.status === "CONFIRMED"
                              ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20"
                              : order.status === "SHIPPED"
                                ? "bg-slate-900 text-white"
                                : order.status === "PENDING"
                                  ? "bg-amber-50 text-amber-800 ring-1 ring-amber-600/20"
                                  : "bg-red-50 text-red-700 ring-1 ring-red-600/20"
                          }`}
                        >
                          {order.status}
                        </span>
                        <span className="font-semibold text-[#0F172A]">
                          {order.quantity && order.quantity > 1
                            ? `${order.quantity}× `
                            : ""}
                          {order.productTitle}
                          {order.selectedVariant ? (
                            <span className="ml-1.5 rounded bg-[#F4F4F5] px-1.5 py-0.5 text-[11px] font-medium text-[#52525B]">
                              {order.selectedVariant}
                            </span>
                          ) : null}
                        </span>
                        <span className="font-mono-tabular font-bold text-[#0F172A]">
                          {formatInr(order.amountInr)}
                        </span>
                      </div>

                      <p className="break-words text-xs text-[#475569]">
                        UTR:{" "}
                        <code className="font-mono-tabular font-semibold text-[#0F172A]">
                          {order.utrNumber}
                        </code>{" "}
                        · Buyer: <strong>{order.buyerName}</strong> (
                        {order.buyerPhone}, {order.buyerEmail})
                      </p>

                      {order.shippingAddress && (
                        <p className="break-words text-xs text-[#475569]">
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
                        {order.shippedAt &&
                          ` · Shipped: ${formatIstDateTime(order.shippedAt)} IST`}
                      </p>

                      {order.status === "SHIPPED" &&
                        (order.trackingNumber || order.trackingUrl) && (
                          <p className="text-xs text-[#334155]">
                            {order.trackingNumber && (
                              <>
                                Tracking:{" "}
                                <span className="font-mono-tabular font-semibold text-[#0F172A]">
                                  {order.trackingNumber}
                                </span>
                              </>
                            )}
                            {order.trackingUrl && (
                              <a
                                href={order.trackingUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="ml-2 font-medium text-[#0F172A] underline"
                              >
                                Track ↗
                              </a>
                            )}
                          </p>
                        )}

                      {shippingOrderId === order.id && (
                        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-[#FAFAFC] p-2.5">
                          <input
                            type="text"
                            value={trackingNumberDraft}
                            onChange={(e) => setTrackingNumberDraft(e.target.value)}
                            placeholder="AWB / Tracking number"
                            className="h-8 min-w-[140px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-[#0F172A]"
                          />
                          <input
                            type="url"
                            value={trackingUrlDraft}
                            onChange={(e) => setTrackingUrlDraft(e.target.value)}
                            placeholder="Tracking link (https://...)"
                            className="h-8 min-w-[180px] flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-[#0F172A]"
                          />
                          <button
                            type="button"
                            disabled={processingOrderId === order.id}
                            onClick={() =>
                              handleVerifyOrder(order.id, "SHIPPED", {
                                trackingNumber: trackingNumberDraft,
                                trackingUrl: trackingUrlDraft,
                              })
                            }
                            className="h-8 rounded-lg bg-[#111111] px-3 text-xs font-medium text-white hover:bg-[#27272A] disabled:opacity-50"
                          >
                            Save Shipped
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setShippingOrderId(null);
                              setTrackingNumberDraft("");
                              setTrackingUrlDraft("");
                            }}
                            className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-[#52525B] hover:bg-slate-50"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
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
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#1E1B5E] px-3.5 text-xs font-medium text-white transition-all hover:bg-[#161448] disabled:opacity-50"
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

                      {order.status === "CONFIRMED" &&
                        (order.fulfillmentMode || order.productType) !== "PICKUP" &&
                        shippingOrderId !== order.id && (
                          <button
                            type="button"
                            disabled={processingOrderId === order.id}
                            onClick={() => {
                              setShippingOrderId(order.id);
                              setTrackingNumberDraft(order.trackingNumber || "");
                              setTrackingUrlDraft(order.trackingUrl || "");
                            }}
                            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#111111] px-3.5 text-xs font-medium text-white transition-colors hover:bg-[#27272A] disabled:opacity-50"
                          >
                            Mark Shipped
                          </button>
                        )}
                    </div>
                  </div>
                        ))}
                      </div>
                    </section>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* ===================================================================
            TAB 2: PRODUCT CATALOG & INVENTORY
            =================================================================== */}
        {!onboardingMode && activeTab === "products" && (
          <div className="py-8">
            {productView === "form" ? (
              <div className="mx-auto max-w-2xl space-y-4">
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
                  <div className="mt-2 flex items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-[#F8FAFC] px-3 py-2 text-[11px] text-[#475569]">
                    {shopLocation.trim() || shopMapUrl.trim() ? (
                      <span className="flex min-w-0 items-center gap-1.5 truncate">
                        <FontAwesomeIcon
                          icon={faLocationDot}
                          className="h-3 w-3 shrink-0 text-emerald-600"
                        />
                        <span className="truncate">
                          Pickup spot:{" "}
                          <strong className="text-[#0F172A]">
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
                        setShowOptionalSettings(true);
                        setActiveTab("settings");
                      }}
                      className="shrink-0 font-medium text-[#0F172A] underline"
                    >
                      {shopLocation.trim() || shopMapUrl.trim() ? "Edit" : "Set Location"}
                    </button>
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
                disabled={savingProduct || uploadingProdImg || prodImageUrls.length === 0}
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
            <div className="min-w-0 space-y-3">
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
              ) : (() => {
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
                return visibleProducts.map((prod) => (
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
                        <FontAwesomeIcon icon={faPenToSquare} className="h-3.5 w-3.5" />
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
                          <FontAwesomeIcon icon={faTrashCan} className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ));
              })()}
              </div>
            )}
          </div>
        )}

        {/* ===================================================================
            TAB 3: BUYER Q&A DESK
            =================================================================== */}
        {!onboardingMode && activeTab === "qna" && (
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

                  {item.answeredAt && editingQnaId !== item.id ? (
                    <div className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200/80 bg-[#FAFAFC] px-4 py-3 sm:flex-row sm:items-center">
                      <div className="min-w-0 space-y-1">
                        <p className="text-sm text-[#0F172A]">
                          <strong className="font-semibold">A:</strong> {item.answer}
                        </p>
                        <p className="text-[11px] text-[#64748B]">
                          Answered {formatIstDateTime(item.answeredAt)} IST
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingQnaId(item.id);
                          setReplyDrafts((prev) => ({
                            ...prev,
                            [item.id]: item.answer ?? "",
                          }));
                        }}
                        className="h-8 shrink-0 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-[#334155] hover:bg-slate-50 hover:text-[#0F172A]"
                      >
                        Edit Answer
                      </button>
                    </div>
                  ) : (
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
                        placeholder="Type your answer..."
                        className="flex-1 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:border-[#0F172A] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={savingQnaId === item.id}
                        onClick={async () => {
                          await handleSaveQnaAnswer(item.id, true);
                          setEditingQnaId(null);
                        }}
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-[#0F172A] px-4 text-xs font-medium text-white transition-all hover:bg-[#1E293B]"
                      >
                        <FontAwesomeIcon icon={faPaperPlane} className="h-3.5 w-3.5" />
                        {item.answeredAt ? "Update Answer" : "Email & Publish to FAQ"}
                      </button>
                      {item.answeredAt && (
                        <button
                          type="button"
                          onClick={() => setEditingQnaId(null)}
                          className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-[#475569] hover:bg-slate-50"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        )}

        {/* ===================================================================
            GUIDED FIRST-TIME ONBOARDING STEPPER (1. Profile -> 2. Store -> 3. Telegram)
            =================================================================== */}
        {onboardingMode && onboardingStep <= 3 && (
          <div className="mx-auto max-w-sm pt-6">
            <div className="flex items-start justify-between">
              {[
                { step: 1 as const, label: "Profile", enabled: true },
                { step: 2 as const, label: "Store", enabled: true },
                { step: 3 as const, label: "Telegram", enabled: Boolean(profile) },
              ].map((s, idx, arr) => {
                const isDone = onboardingStep > s.step;
                const isActive = onboardingStep === s.step;
                return (
                  <div
                    key={s.step}
                    className={`flex items-start ${idx < arr.length - 1 ? "flex-1" : ""}`}
                  >
                    <button
                      type="button"
                      disabled={!s.enabled}
                      onClick={() => s.enabled && setOnboardingStep(s.step)}
                      className={`group flex flex-col items-center gap-1.5 ${
                        s.enabled ? "cursor-pointer" : "cursor-not-allowed"
                      }`}
                    >
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-semibold transition-all ${
                          isActive
                            ? "bg-[#0F172A] text-white ring-4 ring-[#0F172A]/10"
                            : isDone
                              ? "bg-emerald-600 text-white group-hover:bg-emerald-700"
                              : s.enabled
                                ? "border border-slate-300 bg-white text-[#475569] group-hover:border-[#0F172A] group-hover:text-[#0F172A]"
                                : "border border-slate-200 bg-white text-[#94A3B8]"
                        }`}
                      >
                        {isDone ? (
                          <FontAwesomeIcon icon={faCheck} className="h-3 w-3" />
                        ) : (
                          s.step
                        )}
                      </span>
                      <span
                        className={`whitespace-nowrap text-[11px] font-medium transition-colors ${
                          isActive
                            ? "text-[#0F172A]"
                            : isDone
                              ? "text-emerald-700"
                              : s.enabled
                                ? "text-[#475569]"
                                : "text-[#94A3B8]"
                        }`}
                      >
                        {s.label}
                      </span>
                    </button>
                    {idx < arr.length - 1 && (
                      <div
                        className={`mx-2 mt-4 h-0.5 flex-1 rounded-full transition-colors ${
                          onboardingStep > s.step ? "bg-emerald-500" : "bg-slate-200"
                        }`}
                      />
                    )}
                  </div>
                );
              })}
            </div>
            <p className="mt-2.5 text-center text-[11px] text-[#64748B]">
              Step {onboardingStep} of 3
            </p>
          </div>
        )}

        {/* ===================================================================
            DEDICATED TAB 1 / STEP 1: USER PROFILE
            =================================================================== */}
        {((onboardingMode && onboardingStep === 1) ||
          (!onboardingMode && activeTab === "profile")) && (
          <div className="mx-auto max-w-lg space-y-4 py-8">
            <form
              onSubmit={handleSaveUserProfile}
              className="min-w-0 space-y-5 rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6"
            >
              <div className="flex items-center gap-3.5 border-b border-slate-200/70 pb-4">
                {sellerPicture ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={sellerPicture}
                    alt={userProfile.displayName || "Account"}
                    referrerPolicy="no-referrer"
                    className="h-12 w-12 shrink-0 rounded-full border border-slate-200 object-cover"
                  />
                ) : (
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#0F172A] text-base font-semibold text-white">
                    {(userProfile.displayName || sellerEmail || "S")
                      .charAt(0)
                      .toUpperCase()}
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <h2 className="font-display-brief truncate text-lg font-bold text-[#0F172A]">
                    User Profile
                  </h2>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-xs text-[#64748B]">
                      {userProfile.primaryEmail || sellerEmail}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                      <FontAwesomeIcon
                        icon={faCircleCheck}
                        className="h-2.5 w-2.5"
                      />
                      Google Account
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div className="min-w-0">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label className="text-xs font-medium text-[#334155]">
                      Full Name <span className="text-red-500">*</span>
                    </label>
                    <span className="font-mono-tabular text-[11px] text-[#94A3B8]">
                      {profileName.length}/80
                    </span>
                  </div>
                  <div className="flex h-10 items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 transition-colors focus-within:border-[#0F172A] focus-within:ring-2 focus-within:ring-[#0F172A]/10">
                    <FontAwesomeIcon
                      icon={faUser}
                      className="h-3.5 w-3.5 shrink-0 text-[#64748B]"
                    />
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={80}
                      value={profileName}
                      onChange={(e) => setProfileName(e.target.value)}
                      className="min-w-0 flex-1 bg-transparent text-sm text-[#0F172A] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="min-w-0">
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <label className="text-xs font-medium text-[#334155]">
                      Personal / Owner Mobile (Optional)
                    </label>
                    {profilePhone.length > 0 &&
                      !INDIAN_PHONE_REGEX.test(profilePhone) && (
                        <span className="text-[11px] font-medium text-amber-700">
                          10 digits
                        </span>
                      )}
                  </div>
                  <div className="flex h-10 items-center overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors focus-within:border-[#0F172A] focus-within:ring-2 focus-within:ring-[#0F172A]/10">
                    <span className="tabular-nums flex h-full shrink-0 items-center gap-1.5 border-r border-slate-200/80 bg-[#F5F5F7] px-2.5 text-xs font-medium text-[#64748B]">
                      <FontAwesomeIcon
                        icon={faPhone}
                        className="h-3 w-3 shrink-0"
                      />
                      +91
                    </span>
                    <input
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      value={profilePhone}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, "");
                        setProfilePhone(
                          digits.length > 10 ? digits.slice(-10) : digits
                        );
                      }}
                      className="tabular-nums min-w-0 flex-1 bg-transparent px-3 text-sm text-[#0F172A] focus:outline-none"
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-[#64748B]">
                    Account owner details stay private and separate from your public storefront settings.
                  </p>
                </div>
              </div>

              {userProfileFeedback && (
                <div
                  className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                    userProfileFeedback.tone === "ok"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                      : "border-red-200 bg-red-50 text-red-900"
                  }`}
                >
                  {userProfileFeedback.text}
                </div>
              )}

              <button
                type="submit"
                disabled={savingUserProfile}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-5 text-sm font-medium text-white shadow-xs transition-all hover:bg-[#1E293B] active:scale-[0.99] disabled:opacity-50"
              >
                {savingUserProfile ? (
                  <FontAwesomeIcon
                    icon={faCircleNotch}
                    className="h-4 w-4 animate-spin"
                  />
                ) : (
                  <FontAwesomeIcon icon={faFloppyDisk} className="h-4 w-4" />
                )}
                {onboardingMode
                  ? "Save & Next: Store Setup →"
                  : "Save User Profile"}
              </button>
            </form>

            {onboardingMode && onboardingStep === 1 && (
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setOnboardingStep(2)}
                  className="text-xs font-medium text-[#64748B] hover:text-[#0F172A] hover:underline"
                >
                  Skip to Store Setup →
                </button>
              </div>
            )}
          </div>
        )}

        {/* ===================================================================
            STOREFRONT SETTINGS, DIRECT UPI & TELEGRAM BOT (Combined after setup; Step 2 & Step 3 in onboarding)
            =================================================================== */}
        {((onboardingMode && (onboardingStep === 2 || onboardingStep === 3)) ||
          (!onboardingMode && activeTab === "settings")) && (
          <div
            className={
              onboardingMode
                ? onboardingStep === 3
                  ? "mx-auto max-w-lg space-y-5 py-8"
                  : "mx-auto max-w-lg py-6"
                : "grid grid-cols-1 gap-6 py-8 lg:grid-cols-12 lg:gap-8"
            }
          >
            {(!onboardingMode || onboardingStep === 2) && (
            <form
              onSubmit={handleSaveProfile}
              className={`min-w-0 space-y-5 rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 ${
                onboardingMode ? "" : "lg:col-span-7"
              }`}
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-200/70 pb-3.5">
                <div>
                  <h2 className="font-display-brief text-lg font-bold text-[#0F172A] sm:text-xl">
                    {onboardingMode
                      ? "Create Your Store & UPI"
                      : "Storefront & Direct UPI Settings"}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    Required to publish your store. Add optional details anytime.
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-[#F5F5F7] px-2.5 py-1 text-[11px] font-medium text-[#475569]">
                  {isLoginEmailMatch && !showAlternateEmail ? "5 required" : "6 required"}
                </span>
              </div>

              {/* Section 1: Required to Go Live */}
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <label className="mb-1.5 block text-xs font-medium text-[#334155]">
                      Business Name <span className="text-red-500">*</span>
                    </label>
                    <div className="flex h-10 items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 transition-colors focus-within:border-[#0F172A] focus-within:ring-2 focus-within:ring-[#0F172A]/10">
                      <FontAwesomeIcon
                        icon={faBriefcase}
                        className="h-3.5 w-3.5 shrink-0 text-[#64748B]"
                      />
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={80}
                        value={businessName}
                        onChange={(e) => {
                          const nextName = e.target.value;
                          setBusinessName(nextName);
                          if (!slugTouched) {
                            setSlug(
                              nextName
                                .toLowerCase()
                                .replace(/[^a-z0-9]+/g, "-")
                                .replace(/^-+|-+$/g, "")
                                .slice(0, 40)
                            );
                          }
                        }}
                        className="min-w-0 flex-1 bg-transparent text-sm text-[#0F172A] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="min-w-0">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label className="text-xs font-medium text-[#334155]">
                        Storefront URL <span className="text-red-500">*</span>
                      </label>
                      {slugCheck.state === "checking" && (
                        <span className="text-[11px] text-[#64748B]">
                          Checking...
                        </span>
                      )}
                      {slugCheck.state === "available" && (
                        <span className="text-[11px] font-medium text-emerald-700">
                          ✓ {slugCheck.message || "Available"}
                        </span>
                      )}
                      {slugCheck.state === "taken" && (
                        <span className="text-[11px] font-medium text-red-600">
                          Unavailable
                        </span>
                      )}
                    </div>
                    <div
                      className={`flex h-10 items-center overflow-hidden rounded-xl border bg-white transition-colors focus-within:ring-2 ${
                        slugCheck.state === "taken"
                          ? "border-red-300 focus-within:border-red-500 focus-within:ring-red-500/15"
                          : "border-slate-200 focus-within:border-[#0F172A] focus-within:ring-[#0F172A]/10"
                      }`}
                    >
                      <span className="flex h-full shrink-0 items-center border-r border-slate-200/80 bg-[#F5F5F7] px-2.5 text-xs font-medium text-[#64748B]">
                        /gloombook/
                      </span>
                      <input
                        type="text"
                        required
                        minLength={3}
                        maxLength={40}
                        value={slug}
                        onChange={(e) => {
                          setSlugTouched(true);
                          setSlug(
                            e.target.value
                              .toLowerCase()
                              .replace(/[^a-z0-9-]+/g, "-")
                          );
                        }}
                        onBlur={() =>
                          setSlug((prev) => prev.replace(/^-+|-+$/g, ""))
                        }
                        className="min-w-0 flex-1 bg-transparent px-3 text-sm text-[#0F172A] focus:outline-none"
                      />
                    </div>
                    {slugCheck.state === "taken" && slugCheck.message && (
                      <p className="mt-1 truncate text-[11px] text-red-600">
                        {slugCheck.message}
                      </p>
                    )}
                  </div>
                </div>

                <div
                  className={`grid grid-cols-1 gap-4 ${
                    isLoginEmailMatch && !showAlternateEmail
                      ? ""
                      : "sm:grid-cols-2"
                  }`}
                >
                  {!(isLoginEmailMatch && !showAlternateEmail) && (
                    <div className="min-w-0">
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <label className="text-xs font-medium text-[#334155]">
                          Contact Email <span className="text-red-500">*</span>
                        </label>
                        {isLoginEmailMatch ? (
                          <button
                            type="button"
                            onClick={() => setShowAlternateEmail(false)}
                            className="text-[11px] text-[#64748B] hover:text-[#0F172A] hover:underline"
                          >
                            Keep default
                          </button>
                        ) : isContactEmailAuthenticated ? (
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-medium text-emerald-700">
                              ✓ Verified
                            </span>
                            {normalizedLoginEmail && (
                              <button
                                type="button"
                                onClick={() => {
                                  setContactEmail(normalizedLoginEmail);
                                  setShowAlternateEmail(false);
                                  setEmailOtpOpen(false);
                                  setEmailOtpFeedback(null);
                                }}
                                className="text-[11px] text-[#64748B] hover:text-[#0F172A] hover:underline"
                              >
                                Use Google
                              </button>
                            )}
                          </div>
                        ) : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
                            contactEmail.trim()
                          ) ? (
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={handleSendEmailOtp}
                              disabled={sendingEmailOtp}
                              className="text-[11px] font-medium text-[#0F172A] underline hover:opacity-75 disabled:opacity-50"
                            >
                              {sendingEmailOtp ? "Sending..." : "Verify OTP"}
                            </button>
                            {normalizedLoginEmail && (
                              <button
                                type="button"
                                onClick={() => {
                                  setContactEmail(normalizedLoginEmail);
                                  setShowAlternateEmail(false);
                                  setEmailOtpOpen(false);
                                  setEmailOtpFeedback(null);
                                }}
                                className="text-[11px] text-[#64748B] hover:text-[#0F172A] hover:underline"
                              >
                                Cancel
                              </button>
                            )}
                          </div>
                        ) : null}
                      </div>
                      <div className="flex h-10 items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 transition-colors focus-within:border-[#0F172A] focus-within:ring-2 focus-within:ring-[#0F172A]/10">
                        <FontAwesomeIcon
                          icon={faEnvelope}
                          className="h-3.5 w-3.5 shrink-0 text-[#64748B]"
                        />
                        <input
                          type="email"
                          required
                          maxLength={160}
                          value={contactEmail}
                          onChange={(e) => {
                            setContactEmail(e.target.value);
                            setEmailOtpOpen(false);
                            setEmailOtpFeedback(null);
                          }}
                          className="min-w-0 flex-1 bg-transparent text-sm text-[#0F172A] focus:outline-none"
                        />
                      </div>
                      {emailOtpOpen && (
                        <div className="mt-2 flex items-center gap-1.5">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={6}
                            value={emailOtpCode}
                            onChange={(e) =>
                              setEmailOtpCode(
                                e.target.value.replace(/\D/g, "").slice(0, 6)
                              )
                            }
                            placeholder="6-digit OTP"
                            className="tabular-nums h-8 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-[#0F172A] focus:border-[#0F172A] focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={handleVerifyEmailOtp}
                            disabled={verifyingEmailOtp}
                            className="h-8 shrink-0 rounded-lg bg-[#0F172A] px-2.5 text-xs font-medium text-white hover:bg-[#1E293B] disabled:opacity-50"
                          >
                            {verifyingEmailOtp ? "..." : "Confirm"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEmailOtpOpen(false)}
                            className="h-8 shrink-0 rounded-lg border border-slate-200 bg-white px-2 text-xs text-[#64748B] hover:text-[#0F172A]"
                          >
                            ✕
                          </button>
                        </div>
                      )}
                      {emailOtpFeedback && (
                        <p
                          className={`mt-1 text-[11px] ${
                            emailOtpFeedback.tone === "ok"
                              ? "text-emerald-700"
                              : "text-red-600"
                          }`}
                        >
                          {emailOtpFeedback.text}
                        </p>
                      )}
                    </div>
                  )}

                  <div className="min-w-0">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label className="text-xs font-medium text-[#334155]">
                        Phone Number <span className="text-red-500">*</span>
                      </label>
                      {contactPhone.length > 0 &&
                      !INDIAN_PHONE_REGEX.test(contactPhone) ? (
                        <span className="text-[11px] font-medium text-amber-700">
                          10 digits
                        </span>
                      ) : isLoginEmailMatch && !showAlternateEmail ? (
                        <button
                          type="button"
                          onClick={() => setShowAlternateEmail(true)}
                          className="text-[11px] text-[#64748B] hover:text-[#0F172A] hover:underline"
                        >
                          Use different store email
                        </button>
                      ) : null}
                    </div>
                    <div className="flex h-10 items-center overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors focus-within:border-[#0F172A] focus-within:ring-2 focus-within:ring-[#0F172A]/10">
                      <span className="tabular-nums flex h-full shrink-0 items-center gap-1.5 border-r border-slate-200/80 bg-[#F5F5F7] px-2.5 text-xs font-medium text-[#64748B]">
                        <FontAwesomeIcon
                          icon={faPhone}
                          className="h-3 w-3 shrink-0"
                        />
                        +91
                      </span>
                      <input
                        type="tel"
                        inputMode="numeric"
                        required
                        maxLength={10}
                        value={contactPhone}
                        onChange={(e) => {
                          const digits = e.target.value.replace(/\D/g, "");
                          setContactPhone(
                            digits.length > 10 ? digits.slice(-10) : digits
                          );
                        }}
                        className="tabular-nums min-w-0 flex-1 bg-transparent px-3 text-sm text-[#0F172A] focus:outline-none"
                      />
                    </div>
                    <label className="mt-1.5 flex cursor-pointer items-center gap-2 text-[11px] text-[#64748B]">
                      <input
                        type="checkbox"
                        checked={showPhonePublicly}
                        onChange={(e) => setShowPhonePublicly(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-slate-300 accent-[#0F172A]"
                      />
                      <span>
                        Show phone number to customers{" "}
                        <span className="text-[#94A3B8]">
                          (email stays visible)
                        </span>
                      </span>
                    </label>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-[11px] text-[#64748B]">
                    Payment — provide a <strong className="font-medium text-[#334155]">UPI ID</strong>, a <strong className="font-medium text-[#334155]">UPI QR image</strong>, or both.
                  </p>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="min-w-0">
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <label className="text-xs font-medium text-[#334155]">
                          Direct UPI ID <span className="text-[#94A3B8]">(or QR)</span>
                        </label>
                        {upiId.trim().length > 0 && (
                          <span
                            className={`text-[11px] font-medium ${
                              isValidUpiId(upiId)
                                ? "text-emerald-700"
                                : "text-amber-700"
                            }`}
                          >
                            {isValidUpiId(upiId) ? "✓ Valid" : "Needs name@bank"}
                          </span>
                        )}
                      </div>
                      <div className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 transition-colors focus-within:border-[#0F172A] focus-within:ring-2 focus-within:ring-[#0F172A]/10">
                        <FontAwesomeIcon
                          icon={faWallet}
                          className="h-3.5 w-3.5 shrink-0 text-[#64748B]"
                        />
                        <input
                          type="text"
                          value={upiId}
                          onChange={(e) => setUpiId(e.target.value)}
                          placeholder="name@paytm / @okaxis"
                          className="min-w-0 flex-1 bg-transparent text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
                        />
                        {upiId.trim().length > 0 && !upiId.includes("@") && (
                          <div className="flex shrink-0 items-center gap-1">
                            {(["@paytm", "@okaxis"] as const).map((handle) => (
                              <button
                                key={handle}
                                type="button"
                                onClick={() => setUpiId(`${upiId.trim()}${handle}`)}
                                className="rounded-md bg-[#F5F5F7] px-1.5 py-0.5 text-[11px] font-medium text-[#334155] transition-colors hover:bg-[#0F172A] hover:text-white"
                              >
                                {handle}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="min-w-0">
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <label className="text-xs font-medium text-[#334155]">
                          UPI QR Image <span className="text-[#94A3B8]">(or ID)</span>
                        </label>
                      {qrVerifiedUpi && (
                        <span className="truncate text-[11px] font-medium text-emerald-700">
                          ✓ QR verified
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2.5">
                      {upiQrUrl && (
                        <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-[#FAFAFC] p-0.5">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={upiQrUrl}
                            alt="Seller UPI QR"
                            className="h-full w-full rounded-lg object-contain"
                          />
                        </div>
                      )}
                      <label className="flex h-10 min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-[#FAFAFC] px-3 text-[13px] font-medium text-[#0F172A] transition-colors hover:border-[#0F172A]">
                        <FontAwesomeIcon
                          icon={faQrcode}
                          className="h-3.5 w-3.5 shrink-0 text-[#475569]"
                        />
                        <span className="truncate">
                          {uploadingQr
                            ? "Verifying QR..."
                            : upiQrUrl
                              ? "QR Uploaded ✓ (Replace)"
                              : "Upload GPay / PhonePe QR"}
                        </span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleQrFileChange}
                          className="hidden"
                        />
                      </label>
                    </div>
                  </div>
                </div>
                </div>
              </div>

              {/* Section 2: Optional Storefront Details (Collapsible) */}
              <div className="rounded-xl border border-slate-200/80 bg-[#FAFAFC]">
                <button
                  type="button"
                  onClick={() => setShowOptionalSettings((prev) => !prev)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-100/60"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#0F172A]">
                      Optional Storefront Details
                    </p>
                    <p className="truncate text-[11px] text-[#64748B]">
                      Brand logo, bio, shipping note, stall location, and social links
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-mono-tabular rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-[#475569]">
                      {[
                        logoUrl,
                        bio,
                        goals,
                        shopLocation,
                        shopMapUrl,
                        instagram,
                        website,
                      ].filter((v) => Boolean(v && v.trim())).length}
                      /7
                    </span>
                    <FontAwesomeIcon
                      icon={faChevronDown}
                      className={`h-3 w-3 text-[#475569] transition-transform duration-200 ${
                        showOptionalSettings ? "rotate-180" : ""
                      }`}
                    />
                  </div>
                </button>

                {showOptionalSettings && (
                  <div className="space-y-4 border-t border-slate-200/80 bg-white p-4">
                    <div>
                      <label className="mb-1.5 block text-xs font-medium text-[#334155]">
                        Store Brand Logo
                      </label>
                      <div className="flex flex-wrap items-center gap-2.5">
                        {logoUrl && (
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-white p-1 shadow-2xs">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              src={logoUrl}
                              alt="Seller Brand Logo"
                              className="h-full w-full object-contain"
                            />
                          </div>
                        )}
                        <label className="flex h-10 min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-[#FAFAFC] px-3 text-[13px] font-medium text-[#0F172A] transition-colors hover:border-[#0F172A]">
                          <FontAwesomeIcon
                            icon={faCloudArrowUp}
                            className="h-3.5 w-3.5 shrink-0 text-[#475569]"
                          />
                          <span className="truncate">
                            {uploadingLogo
                              ? "Uploading..."
                              : logoUrl
                                ? "Logo Uploaded ✓ (Replace)"
                                : "Upload square brand logo"}
                          </span>
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            onChange={handleLogoFileChange}
                            className="hidden"
                          />
                        </label>
                        {logoUrl && (
                          <button
                            type="button"
                            onClick={() => setLogoUrl("")}
                            className="h-10 shrink-0 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-[#475569] hover:bg-slate-50 hover:text-[#0F172A]"
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </div>

                    <div>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <label className="text-xs font-medium text-[#334155]">
                          Bio
                        </label>
                        <span className="font-mono-tabular text-[11px] text-[#94A3B8]">
                          {bio.length}/500
                        </span>
                      </div>
                      <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2 transition-colors focus-within:border-[#0F172A] focus-within:ring-2 focus-within:ring-[#0F172A]/10">
                        <FontAwesomeIcon
                          icon={faLeaf}
                          className="mt-1 h-3.5 w-3.5 shrink-0 text-[#64748B]"
                        />
                        <textarea
                          rows={2}
                          maxLength={500}
                          value={bio}
                          onChange={(e) => setBio(e.target.value)}
                          className="min-w-0 flex-1 resize-none bg-transparent text-sm text-[#0F172A] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <label className="text-xs font-medium text-[#334155]">
                          Shipping / Dispatch Note
                        </label>
                        <span className="font-mono-tabular text-[11px] text-[#94A3B8]">
                          {goals.length}/300
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2 transition-colors focus-within:border-[#0F172A] focus-within:ring-2 focus-within:ring-[#0F172A]/10">
                        <FontAwesomeIcon
                          icon={faTruckFast}
                          className="h-3.5 w-3.5 shrink-0 text-[#64748B]"
                        />
                        <input
                          type="text"
                          maxLength={300}
                          value={goals}
                          onChange={(e) => setGoals(e.target.value)}
                          className="min-w-0 flex-1 bg-transparent text-sm text-[#0F172A] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[#334155]">
                          Store / Stall Location
                        </span>
                        <button
                          type="button"
                          disabled={locatingShop}
                          onClick={() => {
                            if (typeof navigator === "undefined" || !navigator.geolocation) {
                              setBannerMsg({
                                tone: "err",
                                text: "Location is not supported by this browser.",
                                scope: "settings",
                              });
                              return;
                            }
                            setLocatingShop(true);
                            navigator.geolocation.getCurrentPosition(
                              async (pos) => {
                                const lat = Number(pos.coords.latitude.toFixed(6));
                                const lng = Number(pos.coords.longitude.toFixed(6));
                                setShopMapUrl(`https://www.google.com/maps?q=${lat},${lng}`);
                                try {
                                  const res = await fetch(
                                    `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`,
                                    { headers: { Accept: "application/json" } }
                                  );
                                  const data = await res.json().catch(() => null);
                                  if (data?.display_name) {
                                    setShopLocation(String(data.display_name).slice(0, 220));
                                  } else if (!shopLocation.trim()) {
                                    setShopLocation(`${lat}, ${lng}`);
                                  }
                                } catch {
                                  if (!shopLocation.trim()) {
                                    setShopLocation(`${lat}, ${lng}`);
                                  }
                                } finally {
                                  setLocatingShop(false);
                                }
                              },
                              () => {
                                setLocatingShop(false);
                                setBannerMsg({
                                  tone: "err",
                                  text: "Location permission denied. You can paste your address or Maps link manually.",
                                  scope: "settings",
                                });
                              },
                              { enableHighAccuracy: true, timeout: 10000 }
                            );
                          }}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-[#0F172A] transition-colors hover:bg-slate-50 disabled:opacity-50"
                        >
                          <FontAwesomeIcon
                            icon={faLocationDot}
                            className="h-3 w-3 text-[#0F172A]"
                          />
                          {locatingShop ? "Locating..." : "Use My Location"}
                        </button>
                      </div>

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="min-w-0">
                          <div className="mb-1.5 flex items-center justify-between gap-2">
                            <label className="text-xs font-medium text-[#334155]">
                              Shop / Stall Address
                            </label>
                            <span className="font-mono-tabular text-[11px] text-[#94A3B8]">
                              {shopLocation.length}/220
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2 transition-colors focus-within:border-[#0F172A] focus-within:ring-2 focus-within:ring-[#0F172A]/10">
                            <FontAwesomeIcon
                              icon={faLocationDot}
                              className="h-3.5 w-3.5 shrink-0 text-[#64748B]"
                            />
                            <input
                              type="text"
                              maxLength={220}
                              value={shopLocation}
                              onChange={(e) => setShopLocation(e.target.value)}
                              className="min-w-0 flex-1 bg-transparent text-sm text-[#0F172A] focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="min-w-0">
                          <div className="mb-1.5 flex items-center justify-between gap-2">
                            <label className="text-xs font-medium text-[#334155]">
                              Google Maps Link
                            </label>
                            {shopMapUrl.trim() && (
                              <span
                                className={`text-[11px] font-medium ${
                                  isValidGoogleMapsUrl(shopMapUrl)
                                    ? "text-emerald-700"
                                    : "text-red-600"
                                }`}
                              >
                                {isValidGoogleMapsUrl(shopMapUrl)
                                  ? "✓ Valid Maps URL"
                                  : "Use Google Maps link"}
                              </span>
                            )}
                          </div>
                          <div
                            className={`flex items-center gap-2.5 rounded-xl border bg-white px-3 py-2 transition-colors focus-within:ring-2 ${
                              shopMapUrl.trim() && !isValidGoogleMapsUrl(shopMapUrl)
                                ? "border-red-300 focus-within:border-red-500 focus-within:ring-red-500/15"
                                : "border-slate-200 focus-within:border-[#0F172A] focus-within:ring-[#0F172A]/10"
                            }`}
                          >
                            <FontAwesomeIcon
                              icon={faLink}
                              className="h-3.5 w-3.5 shrink-0 text-[#64748B]"
                            />
                            <input
                              type="url"
                              maxLength={300}
                              value={shopMapUrl}
                              onChange={(e) => setShopMapUrl(e.target.value)}
                              placeholder="https://maps.app.goo.gl/..."
                              className="min-w-0 flex-1 bg-transparent text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="min-w-0">
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <label className="text-xs font-medium text-[#334155]">
                            Instagram URL / Handle
                          </label>
                          {instagram.trim() && !isValidInstagramInput(instagram) && (
                            <span className="text-[11px] font-medium text-red-600">
                              Invalid handle/URL
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2 transition-colors focus-within:border-[#0F172A] focus-within:ring-2 focus-within:ring-[#0F172A]/10">
                          <FontAwesomeIcon
                            icon={faInstagram}
                            className="h-3.5 w-3.5 shrink-0 text-[#64748B]"
                          />
                          <input
                            type="text"
                            maxLength={160}
                            value={instagram}
                            onChange={(e) => setInstagram(e.target.value)}
                            placeholder="@yourstore or instagram.com/..."
                            className="min-w-0 flex-1 bg-transparent text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="min-w-0">
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <label className="text-xs font-medium text-[#334155]">
                            Website / Portfolio
                          </label>
                          {website.trim() && !isValidHttpUrl(website) && (
                            <span className="text-[11px] font-medium text-red-600">
                              Start with https://
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2 transition-colors focus-within:border-[#0F172A] focus-within:ring-2 focus-within:ring-[#0F172A]/10">
                          <FontAwesomeIcon
                            icon={faGlobe}
                            className="h-3.5 w-3.5 shrink-0 text-[#64748B]"
                          />
                          <input
                            type="url"
                            maxLength={200}
                            value={website}
                            onChange={(e) => setWebsite(e.target.value)}
                            placeholder="https://..."
                            className="min-w-0 flex-1 bg-transparent text-sm text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

                {/* Default Delivery Type Toggle */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-medium text-[#334155]">
                      Default Delivery Type
                    </label>
                    <span className="text-[11px] text-[#64748B]">
                      Pre-selected for new products
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 rounded-xl bg-[#F5F5F7] p-1">
                    {[
                      {
                        value: "PHYSICAL" as const,
                        label: "Deliverable",
                      },
                      {
                        value: "PICKUP" as const,
                        label: "Store Pickup",
                      },
                      {
                        value: "BOTH" as const,
                        label: "Both",
                      },
                    ].map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setDefaultDeliveryType(opt.value);
                          if (!editingProductId) {
                            setProdType(
                              opt.value === "PICKUP"
                                ? "PICKUP"
                                : opt.value === "BOTH"
                                  ? "BOTH"
                                  : "PHYSICAL"
                            );
                          }
                        }}
                        className={`h-9 rounded-lg px-2 text-xs font-medium transition-all ${
                          defaultDeliveryType === opt.value
                            ? "bg-white text-[#0F172A] shadow-xs"
                            : "text-[#64748B] hover:text-[#0F172A]"
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

              {onboardingMode && (
                <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200/80 bg-[#FAFAFC] p-3 text-xs leading-relaxed text-[#475569]">
                  <input
                    type="checkbox"
                    checked={complianceAccepted}
                    onChange={(e) => setComplianceAccepted(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-[#0F172A]"
                  />
                  <span>
                    I confirm my items are legal to sell (with valid permits such
                    as FSSAI/GST if applicable), I am solely responsible for
                    fulfillment &amp; refunds, and I agree to the{" "}
                    <Link
                      href="/terms"
                      target="_blank"
                      className="font-medium text-[#0F172A] underline"
                    >
                      Terms
                    </Link>{" "}
                    &amp;{" "}
                    <Link
                      href="/privacy"
                      target="_blank"
                      className="font-medium text-[#0F172A] underline"
                    >
                      Privacy Policy
                    </Link>
                    .{" "}
                    <span className="text-[#64748B]">
                      (Tip: use a Business UPI QR for regular sales.)
                    </span>
                  </span>
                </label>
              )}

              {bannerMsg?.scope === "settings" && (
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

              {onboardingMode ? (
                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <button
                    type="button"
                    onClick={() => setOnboardingStep(1)}
                    className="flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 text-xs font-medium text-[#0F172A] transition-colors hover:bg-slate-50"
                  >
                    <FontAwesomeIcon icon={faArrowLeft} className="h-3 w-3" />
                    Back to Profile
                  </button>
                  <button
                    type="submit"
                    disabled={savingProfile || uploadingQr || uploadingLogo}
                    className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-5 text-sm font-medium text-white shadow-xs transition-all hover:bg-[#1E293B] active:scale-[0.99] disabled:opacity-50"
                  >
                    {savingProfile ? (
                      <FontAwesomeIcon
                        icon={faCircleNotch}
                        className="h-4 w-4 animate-spin"
                      />
                    ) : (
                      <FontAwesomeIcon
                        icon={faFloppyDisk}
                        className="h-4 w-4"
                      />
                    )}
                    Publish &amp; Next: Telegram →
                  </button>
                </div>
              ) : (
                <button
                  type="submit"
                  disabled={savingProfile || uploadingQr || uploadingLogo}
                  className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-5 text-sm font-medium text-white shadow-xs transition-all hover:bg-[#1E293B] active:scale-[0.99] disabled:opacity-50"
                >
                  {savingProfile ? (
                    <FontAwesomeIcon
                      icon={faCircleNotch}
                      className="h-4 w-4 animate-spin"
                    />
                  ) : (
                    <FontAwesomeIcon
                      icon={faFloppyDisk}
                      className="h-4 w-4"
                    />
                  )}
                  Save Storefront Settings
                </button>
              )}
            </form>
            )}

            {/* Right Column (Store Settings) / Onboarding Step 3: Storefront QR & Telegram Bot */}
            {((onboardingMode && onboardingStep === 3) || !onboardingMode) && (
              <div
                className={`min-w-0 space-y-5 ${
                  onboardingMode ? "" : "lg:col-span-5"
                }`}
              >
                {!onboardingMode && slug.trim().length >= 3 && (
                  <StorefrontQrCard
                    slug={slug}
                    businessName={businessName}
                    logoUrl={logoUrl || undefined}
                  />
                )}

                {onboardingMode && onboardingStep === 3 && profile && (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 px-4 py-3.5">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                        Store Published
                      </p>
                      <p className="truncate text-sm font-bold text-[#0F172A]">
                        {profile.businessName} · /gloombook/{profile.slug}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={async () => {
                          const url = `${window.location.origin}/gloombook/${profile.slug}`;
                          await navigator.clipboard?.writeText(url);
                          setCopiedShopLink(true);
                          setTimeout(() => setCopiedShopLink(false), 2000);
                        }}
                        className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-2.5 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-50"
                        title="Copy store link"
                      >
                        <FontAwesomeIcon
                          icon={copiedShopLink ? faCheck : faCopy}
                          className="h-3 w-3"
                        />
                        {copiedShopLink ? "Copied" : "Copy"}
                      </button>
                      <Link
                        href={`/gloombook/${profile.slug}`}
                        target="_blank"
                        className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-50"
                      >
                        Open Shop
                        <FontAwesomeIcon
                          icon={faArrowUpRightFromSquare}
                          className="h-3 w-3"
                        />
                      </Link>
                    </div>
                  </div>
                )}

                <div
                  id="telegram-setup"
                  className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white"
                >
                <div className="relative flex flex-col items-center justify-center px-4 pt-5 pb-3 text-center">
                  {telegramConnected && (
                    <span className="absolute right-3 top-3 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-medium text-emerald-700 ring-1 ring-emerald-600/20">
                      {telegramChats.length === 1
                        ? "Linked"
                        : `${telegramChats.length} linked`}
                    </span>
                  )}
                  <FontAwesomeIcon
                    icon={faTelegram}
                    style={{ width: "4rem", height: "4rem" }}
                    className="text-[#229ED9]"
                  />
                  <h2 className="font-display-brief mt-3 text-base font-bold text-[#0F172A]">
                    {telegramConnected ? "Telegram Connected" : "Connect Telegram Bot"}
                  </h2>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    {telegramConnected
                      ? `Order alerts, /stock & reports (${telegramChats.length}/${MAX_TELEGRAM_CHATS_PER_SELLER})`
                      : "1-tap order alerts, /stock & monthly income"}
                  </p>
                </div>

                <div className="space-y-2.5 p-3.5 pt-1">
                  {!telegramConnected && !generatedTgLink && (
                    <ol className="space-y-2 rounded-xl border border-slate-200/80 bg-[#FAFAFC] p-3 text-left text-xs text-[#475569]">
                      {[
                        {
                          num: "1",
                          title: "Tap Connect",
                          text: "Generates your private link & QR code.",
                        },
                        {
                          num: "2",
                          title: "Open Telegram & press Start",
                          text: "Tap Open Bot or scan the QR on your phone.",
                        },
                        {
                          num: "3",
                          title: "Auto-linked in seconds",
                          text: "Receive order alerts, UTR checks & /stock.",
                        },
                      ].map((item) => (
                        <li key={item.num} className="flex items-start gap-2.5">
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#229ED9]/15 text-[10px] font-bold text-[#0284C7]">
                            {item.num}
                          </span>
                          <span className="min-w-0 leading-snug">
                            <strong className="font-semibold text-[#0F172A]">
                              {item.title}
                            </strong>
                            {" — "}
                            {item.text}
                          </span>
                        </li>
                      ))}
                    </ol>
                  )}

                  {tgFeedback && (
                    <div
                      className={`rounded-xl border px-3 py-2 text-center text-xs ${
                        tgFeedback.tone === "ok"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                          : "border-red-200 bg-red-50 text-red-900"
                      }`}
                    >
                      {tgFeedback.text}
                    </div>
                  )}

                  {telegramConnected && telegramChats[0] && (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-emerald-50/60 px-3 py-2 text-xs text-emerald-900">
                      <span className="flex min-w-0 items-center gap-1.5 truncate font-medium">
                        <FontAwesomeIcon
                          icon={faTelegram}
                          className="h-3.5 w-3.5 shrink-0 text-[#229ED9]"
                        />
                        <span className="truncate">
                          {telegramChats[0].username
                            ? `@${telegramChats[0].username}`
                            : `Connected`}
                        </span>
                      </span>
                      <span className="text-[11px] font-medium text-emerald-700">
                        Active
                      </span>
                    </div>
                  )}

                  {!telegramConnected && (
                    <button
                      type="button"
                      onClick={handleConnectTelegram}
                      disabled={connectingTg || !profile}
                      className={`flex h-10 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-medium transition-all active:scale-[0.99] ${
                        !profile
                          ? "cursor-not-allowed bg-[#F5F5F7] text-[#64748B]"
                          : "bg-[#229ED9] text-white shadow-xs hover:bg-[#1D8EC4]"
                      }`}
                    >
                      {connectingTg ? (
                        <FontAwesomeIcon
                          icon={faCircleNotch}
                          className="h-4 w-4 animate-spin"
                        />
                      ) : (
                        <FontAwesomeIcon icon={faTelegram} className="h-4 w-4" />
                      )}
                      <span>
                        {!profile
                          ? "Save Storefront Settings First"
                          : generatedTgLink
                            ? "Open Telegram Again"
                            : "Connect with Telegram"}
                      </span>
                    </button>
                  )}

                  {generatedTgLink && (
                    <div className="space-y-2.5 rounded-xl border border-slate-200 bg-[#FAFAFC] p-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[#0F172A]">
                          Tap <strong>Start</strong> in Telegram (auto-detects)
                        </span>
                        <button
                          type="button"
                          onClick={handleRefreshTelegramStatus}
                          disabled={checkingTgStatus}
                          className="inline-flex items-center gap-1 font-medium text-[#229ED9] hover:underline disabled:opacity-50"
                        >
                          <FontAwesomeIcon
                            icon={faRotate}
                            className={`h-3 w-3 ${
                              checkingTgStatus ? "animate-spin" : ""
                            }`}
                          />
                          Check
                        </button>
                      </div>

                      {tgQrDataUrl && (
                        <div className="mx-auto flex w-fit flex-col items-center gap-1 rounded-xl border border-slate-200/80 bg-white p-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={tgQrDataUrl}
                            alt="Scan to open Telegram bot"
                            className="h-28 w-28 object-contain"
                          />
                          <span className="text-[10px] text-[#64748B]">
                            Scan on phone to link
                          </span>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-2">
                        <a
                          href={toTelegramAppLink(generatedTgLink)}
                          className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-[#229ED9] px-2.5 text-xs font-medium text-white hover:bg-[#1D8EC4]"
                        >
                          Open App →
                        </a>
                        <button
                          type="button"
                          onClick={handleCopyTelegramLink}
                          className="inline-flex h-8 items-center justify-center gap-1.5 rounded-lg bg-white px-2.5 text-xs font-medium text-[#0F172A] ring-1 ring-slate-200 hover:bg-slate-50"
                        >
                          <FontAwesomeIcon
                            icon={copiedTgLink ? faCheck : faCopy}
                            className={`h-3 w-3 ${
                              copiedTgLink ? "text-emerald-600" : "text-[#475569]"
                            }`}
                          />
                          {copiedTgLink ? "Copied" : "Copy Link"}
                        </button>
                      </div>
                      <p className="text-[11px] text-[#64748B]">
                        If <code>t.me</code> is blocked by your mobile network, tap{" "}
                        <strong>Open App</strong> or scan the QR directly.
                      </p>
                    </div>
                  )}

                  {telegramConnected && (
                    <>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={handleSendTelegramTest}
                          disabled={testingTg}
                          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-[#0F172A] transition-colors hover:bg-slate-50 disabled:opacity-50"
                        >
                          {testingTg ? (
                            <FontAwesomeIcon
                              icon={faCircleNotch}
                              className="h-3.5 w-3.5 animate-spin"
                            />
                          ) : (
                            <FontAwesomeIcon
                              icon={faBell}
                              className="h-3.5 w-3.5 text-[#229ED9]"
                            />
                          )}
                          Send Test Alert
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDisconnectTelegram()}
                          disabled={removingTgChatId !== null}
                          className="inline-flex h-9 items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-[#475569] transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:opacity-50"
                        >
                          <FontAwesomeIcon
                            icon={faXmark}
                            className="h-3.5 w-3.5"
                          />
                          {removingTgChatId === "ALL"
                            ? "Unlinking..."
                            : "Disconnect"}
                        </button>
                      </div>

                      <div className="rounded-xl border border-slate-200/80 bg-[#FAFAFC]">
                        <button
                          type="button"
                          onClick={() => setShowTgSettings((prev) => !prev)}
                          className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-xs font-semibold text-[#0F172A] hover:bg-slate-100/60"
                        >
                          <span>Configure Alerts &amp; Commands</span>
                          <FontAwesomeIcon
                            icon={faChevronDown}
                            className={`h-3 w-3 text-[#475569] transition-transform duration-200 ${
                              showTgSettings ? "rotate-180" : ""
                            }`}
                          />
                        </button>

                        {showTgSettings && (
                          <div className="space-y-2 border-t border-slate-200/80 bg-white p-3 text-xs">
                            {(
                              [
                                {
                                  key: "orderAlerts",
                                  label: "New order & UPI screenshot alerts",
                                },
                                {
                                  key: "liveBuyerPings",
                                  label: "Live buyer at QR screen pings",
                                },
                                {
                                  key: "qnaAlerts",
                                  label: "Buyer Q&A notifications",
                                },
                                {
                                  key: "monthlyDigest",
                                  label: "Month-end income summary DM",
                                },
                              ] as const
                            ).map((item) => {
                              const enabled = telegramPrefs[item.key];
                              return (
                                <button
                                  key={item.key}
                                  type="button"
                                  disabled={savingTgPrefs}
                                  onClick={() =>
                                    handleToggleTelegramPref(item.key)
                                  }
                                  className="flex w-full items-center justify-between gap-3 rounded-lg px-1 py-1 text-left transition-colors hover:bg-slate-50"
                                >
                                  <span className="text-[#334155]">
                                    {item.label}
                                  </span>
                                  <span
                                    className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                                      enabled ? "bg-[#229ED9]" : "bg-slate-200"
                                    }`}
                                  >
                                    <span
                                      className={`h-4 w-4 rounded-full bg-white shadow-2xs transition-transform ${
                                        enabled
                                          ? "translate-x-4"
                                          : "translate-x-0"
                                      }`}
                                    />
                                  </span>
                                </button>
                              );
                            })}

                            <div className="border-t border-slate-100 pt-2 text-[11px] text-[#64748B]">
                              Commands in Telegram:{" "}
                              <code className="text-[#0F172A]">/pending</code> ·{" "}
                              <code className="text-[#0F172A]">/stock</code> ·{" "}
                              <code className="text-[#0F172A]">/today</code> ·{" "}
                              <code className="text-[#0F172A]">/analytics</code>
                            </div>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>

              {onboardingMode && onboardingStep === 3 && (
                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => setOnboardingStep(4)}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-5 text-sm font-medium text-white shadow-xs transition-all hover:bg-[#1E293B] active:scale-[0.99]"
                  >
                    {telegramConnected
                      ? "Finish Setup →"
                      : "Skip Telegram & Finish →"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOnboardingStep(2)}
                    className="w-full py-1.5 text-center text-xs font-medium text-[#64748B] hover:text-[#0F172A] hover:underline"
                  >
                    ← Back to Store Settings
                  </button>
                </div>
              )}
              </div>
            )}
          </div>
        )}

        {/* ===================================================================
            STEP 4: SETUP COMPLETE CELEBRATION VIEW
            =================================================================== */}
        {onboardingMode && onboardingStep === 4 && profile && (
          <div className="mx-auto max-w-lg py-10">
            <div className="animate-fade-up overflow-hidden rounded-3xl border border-emerald-200/90 bg-white p-6 text-center shadow-lg shadow-emerald-900/[0.04] sm:p-8">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 ring-8 ring-emerald-50/70">
                <FontAwesomeIcon
                  icon={faCircleCheck}
                  className="h-8 w-8 text-emerald-600"
                />
              </div>

              <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                Setup Complete
              </span>
              <h2 className="font-display-brief mt-2 text-2xl font-bold text-[#0F172A] sm:text-3xl">
                {profile.businessName} is ready to sell
              </h2>
              <p className="mt-1.5 text-sm text-[#475569]">
                Your storefront is live with 0% direct UPI checkout. Share your link
                or add your first product below.
              </p>

              <div className="mt-6 space-y-2 rounded-2xl border border-slate-200/80 bg-[#FAFAFC] p-4 text-left text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 font-medium text-[#0F172A]">
                    <FontAwesomeIcon
                      icon={faCircleCheck}
                      className="h-3.5 w-3.5 text-emerald-600"
                    />
                    User Profile
                  </span>
                  <span className="truncate text-[#64748B]">
                    {userProfile.displayName}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 font-medium text-[#0F172A]">
                    <FontAwesomeIcon
                      icon={faCircleCheck}
                      className="h-3.5 w-3.5 text-emerald-600"
                    />
                    Storefront Published
                  </span>
                  <Link
                    href={`/gloombook/${profile.slug}`}
                    target="_blank"
                    className="truncate font-medium text-[#0F172A] underline"
                  >
                    /gloombook/{profile.slug}
                  </Link>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 font-medium text-[#0F172A]">
                    <FontAwesomeIcon
                      icon={faCircleCheck}
                      className={`h-3.5 w-3.5 ${
                        telegramConnected ? "text-emerald-600" : "text-slate-300"
                      }`}
                    />
                    Telegram Alerts
                  </span>
                  <span className="text-[#64748B]">
                    {telegramConnected
                      ? `${telegramChats.length} linked`
                      : "Can connect anytime"}
                  </span>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => {
                    setOnboardingMode(false);
                    setActiveTab("products");
                  }}
                  className="flex h-10 items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-4 text-sm font-medium text-white shadow-xs transition-all hover:bg-[#1E293B]"
                >
                  <FontAwesomeIcon icon={faPlus} className="h-3.5 w-3.5" />
                  Add First Product
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setOnboardingMode(false);
                    setActiveTab("orders");
                  }}
                  className="flex h-10 items-center justify-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-medium text-[#0F172A] transition-colors hover:bg-slate-50"
                >
                  Open Seller Studio →
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
