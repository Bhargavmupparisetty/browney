"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faAddressBook,
  faArrowLeft,
  faArrowUpRightFromSquare,
  faBell,
  faBoxesStacked,
  faBriefcase,
  faCamera,
  faChartLine,
  faCheck,
  faChevronDown,
  faChevronLeft,
  faChevronRight,
  faCircleCheck,
  faCircleNotch,
  faCloudArrowUp,
  faComments,
  faCopy,
  faEnvelope,
  faFloppyDisk,
  faGlobe,
  faLeaf,
  faLink,
  faLocationDot,
  faLock,
  faPhone,
  faPlus,
  faQrcode,
  faRightFromBracket,
  faRotate,
  faSliders,
  faTruckFast,
  faUser,
  faUsers,
  faWallet,
  faWandMagicSparkles,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { faInstagram, faTelegram } from "@fortawesome/free-brands-svg-icons";
import { TopAmbientAurora } from "@/components/ui/BrandIcons";
import { LogoCropModal } from "@/components/dashboard/LogoCropModal";
import { StudioProUpgradeModal } from "@/components/dashboard/StudioProUpgradeModal";
import { StorefrontQrCard } from "@/components/storefront/StorefrontQrCard";
import {
  INDIAN_PHONE_REGEX,
  MAX_TELEGRAM_CHATS_PER_SELLER,
  RESERVED_SLUGS,
  SLUG_REGEX,
} from "@/config/constants";
import {
  getSellerPlanStatus,
  isFreeStorefrontTheme,
  PLAN_LIMITS,
} from "@/config/plans";
import {
  normalizeStorefrontTemplate,
  STOREFRONT_TEMPLATE_OPTIONS,
  type StorefrontTemplate,
} from "@/config/storefront-templates";
import { buildCustomerCrmAndTrends } from "@/lib/crm/customer-crm";
import { signOutFirebaseClient } from "@/lib/firebase/client";
import { formatByteSize, uploadImageToR2, uploadVideoToR2 } from "@/lib/storage/image-webp";
import { detectUpiQrFromFile } from "@/lib/storage/qr-validate";
import {
  isPlainLocationText,
  isValidGoogleMapsUrl,
  isValidHttpUrl,
  isValidInstagramInput,
  isValidUpiId,
  normalizeGoogleMapsInput,
} from "@/lib/validation";
import { formatIstDateTime } from "@/lib/time";

const OrdersAnalyticsTab = dynamic(() =>
  import("@/components/dashboard/tabs/OrdersAnalyticsTab").then(
    (m) => m.OrdersAnalyticsTab
  )
);
const CustomersCrmTable = dynamic(() =>
  import("@/components/dashboard/tabs/CustomersCrmTable").then(
    (m) => m.CustomersCrmTable
  )
);
const ProductsCatalogTab = dynamic(() =>
  import("@/components/dashboard/tabs/ProductsCatalogTab").then(
    (m) => m.ProductsCatalogTab
  )
);
const BuyerQnaTab = dynamic(() =>
  import("@/components/dashboard/tabs/BuyerQnaTab").then((m) => m.BuyerQnaTab)
);
const SubscribersTab = dynamic(() =>
  import("@/components/dashboard/tabs/SubscribersTab").then(
    (m) => m.SubscribersTab
  )
);
const UserProfileSection = dynamic(() =>
  import("@/components/dashboard/tabs/UserProfileSection").then(
    (m) => m.UserProfileSection
  )
);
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
  type StudioSubscriber,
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
  initialSubscribers?: StudioSubscriber[];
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
  initialSubscribers = [],
}: DashboardClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<
    "orders" | "customers" | "products" | "qna" | "subscribers" | "profile" | "settings"
  >(initialProfile ? "orders" : "settings");
  const [onboardingMode, setOnboardingMode] = useState(!initialProfile);
  const [onboardingStep, setOnboardingStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const profileMenuRef = useRef<HTMLDivElement | null>(null);
  const themeScrollerRef = useRef<HTMLDivElement | null>(null);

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

  useEffect(() => {
    if (!onboardingMode || onboardingStep !== 5) return;
    const timer = window.setTimeout(() => {
      setOnboardingMode(false);
      setActiveTab("orders");
    }, 2800);
    return () => window.clearTimeout(timer);
  }, [onboardingMode, onboardingStep]);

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
  const [locationNotice, setLocationNotice] = useState<{
    tone: "ok" | "err";
    text: string;
  } | null>(null);
  const [settingsSubTab, setSettingsSubTab] = useState<"studio" | "payments">(
    "studio"
  );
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
  const [upiPayeeName, setUpiPayeeName] = useState(
    initialProfile?.upiPayeeName || ""
  );
  const [slugCheck, setSlugCheck] = useState<{
    state: "idle" | "checking" | "available" | "taken";
    message?: string;
  }>({ state: "idle" });
  const [logoUrl, setLogoUrl] = useState(initialProfile?.logoUrl || "");
  const [storefrontTemplate, setStorefrontTemplate] = useState<StorefrontTemplate>(
    normalizeStorefrontTemplate(initialProfile?.template)
  );
  const [uploadingQr, setUploadingQr] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [pendingLogoFile, setPendingLogoFile] = useState<File | null>(null);
  const [showOptionalSettings, setShowOptionalSettings] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [justSavedSettings, setJustSavedSettings] = useState(false);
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

  const onboardingDraftKey = `gloombook_onboarding_draft_${userProfile.uid}`;
  const draftHydratedRef = useRef(false);

  useEffect(() => {
    if (!onboardingMode || initialProfile) {
      draftHydratedRef.current = true;
      return;
    }
    try {
      const raw = window.localStorage.getItem(onboardingDraftKey);
      if (raw) {
        const draft = JSON.parse(raw) as Record<string, unknown>;
        if (typeof draft.businessName === "string") setBusinessName(draft.businessName);
        if (typeof draft.slug === "string") setSlug(draft.slug);
        if (typeof draft.slugTouched === "boolean") setSlugTouched(draft.slugTouched);
        if (typeof draft.logoUrl === "string") setLogoUrl(draft.logoUrl);
        if (typeof draft.contactEmail === "string") setContactEmail(draft.contactEmail);
        if (typeof draft.contactPhone === "string") setContactPhone(draft.contactPhone);
        if (typeof draft.showPhonePublicly === "boolean") {
          setShowPhonePublicly(draft.showPhonePublicly);
        }
        if (typeof draft.upiId === "string") setUpiId(draft.upiId);
        if (typeof draft.upiQrUrl === "string") setUpiQrUrl(draft.upiQrUrl);
        if (typeof draft.upiPayeeName === "string") setUpiPayeeName(draft.upiPayeeName);
        if (
          draft.defaultDeliveryType === "PHYSICAL" ||
          draft.defaultDeliveryType === "PICKUP" ||
          draft.defaultDeliveryType === "BOTH"
        ) {
          setDefaultDeliveryType(draft.defaultDeliveryType);
        }
        if (typeof draft.bio === "string") setBio(draft.bio);
        if (typeof draft.goals === "string") setGoals(draft.goals);
        if (typeof draft.shopLocation === "string") setShopLocation(draft.shopLocation);
        if (typeof draft.shopMapUrl === "string") setShopMapUrl(draft.shopMapUrl);
        if (typeof draft.instagram === "string") setInstagram(draft.instagram);
        if (typeof draft.website === "string") setWebsite(draft.website);
        if (
          draft.onboardingStep === 1 ||
          draft.onboardingStep === 2 ||
          draft.onboardingStep === 3
        ) {
          setOnboardingStep(draft.onboardingStep);
        }
      }
    } catch {
      // Ignore malformed local draft
    } finally {
      draftHydratedRef.current = true;
    }
  }, [onboardingDraftKey, onboardingMode, initialProfile]);

  useEffect(() => {
    if (!draftHydratedRef.current || !onboardingMode || profile) return;
    try {
      window.localStorage.setItem(
        onboardingDraftKey,
        JSON.stringify({
          onboardingStep,
          businessName,
          slug,
          slugTouched,
          logoUrl,
          contactEmail,
          contactPhone,
          showPhonePublicly,
          upiId,
          upiQrUrl,
          upiPayeeName,
          defaultDeliveryType,
          bio,
          goals,
          shopLocation,
          shopMapUrl,
          instagram,
          website,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [
    onboardingDraftKey,
    onboardingMode,
    profile,
    onboardingStep,
    businessName,
    slug,
    slugTouched,
    logoUrl,
    contactEmail,
    contactPhone,
    showPhonePublicly,
    upiId,
    upiQrUrl,
    upiPayeeName,
    defaultDeliveryType,
    bio,
    goals,
    shopLocation,
    shopMapUrl,
    instagram,
    website,
  ]);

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
  const [prodVideoUrls, setProdVideoUrls] = useState<string[]>([]);
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [upgradeReasonHint, setUpgradeReasonHint] = useState<string | null>(null);

  const planStatus = getSellerPlanStatus(profile);
  const isPro = planStatus.isPro;

  function openProUpgradeModal(reason?: string) {
    setUpgradeReasonHint(reason || null);
    setUpgradeModalOpen(true);
  }

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("upgrade") === "pro" || params.get("billing") === "renew") {
      setUpgradeModalOpen(true);
    }
  }, []);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [confirmDeleteProdId, setConfirmDeleteProdId] = useState<string | null>(null);
  const [deletingProdId, setDeletingProdId] = useState<string | null>(null);
  const [uploadingProdImg, setUploadingProdImg] = useState(false);
  const [uploadingProdVideo, setUploadingProdVideo] = useState(false);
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
        setUpiPayeeName(scan.payeeName || "");
        if (!upiId.trim() || !isValidUpiId(upiId)) {
          setUpiId(scan.upiId);
        }
        setBannerMsg({
          tone: "ok",
          text: `Valid UPI QR detected (${scan.upiId}${scan.payeeName ? ` · Payee: ${scan.payeeName}` : ""}) & uploaded (${formatByteSize(originalBytes)} → ${formatByteSize(compressedBytes)}). Click Save Storefront Settings.`,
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

  function handleLogoFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setBannerMsg(null);
    setPendingLogoFile(file);
  }

  async function handleUploadCroppedLogo(file: File) {
    setUploadingLogo(true);
    setBannerMsg(null);

    try {
      const { publicUrl, originalBytes, compressedBytes } = await uploadImageToR2({
        file,
        scope: "seller_logo",
      });
      if (publicUrl) {
        setLogoUrl(publicUrl);
        setPendingLogoFile(null);

        let persistedImmediately = false;
        if (profile && !onboardingMode) {
          try {
            const patchRes = await fetch("/api/seller/profile", {
              method: "PATCH",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ logoUrl: publicUrl }),
            });
            const patchJson = await patchRes.json().catch(() => null);
            if (patchRes.ok && patchJson?.ok && patchJson.data?.profile) {
              setProfile(patchJson.data.profile);
              persistedImmediately = true;
            }
          } catch {
            // Will still save on form submit if immediate PATCH fails
          }
        }

        setBannerMsg({
          tone: "ok",
          text: persistedImmediately
            ? `Brand logo updated live (${formatByteSize(originalBytes)} → ${formatByteSize(compressedBytes)}).`
            : `Brand logo uploaded (${formatByteSize(originalBytes)} → ${formatByteSize(compressedBytes)}). Click Save Storefront Settings to publish.`,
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
    let resolvedShopLocation = shopLocation.trim();
    const rawMapInput = shopMapUrl.trim();
    if (!resolvedShopLocation && isPlainLocationText(rawMapInput)) {
      resolvedShopLocation = rawMapInput.slice(0, 220);
      setShopLocation(resolvedShopLocation);
    }
    const normalizedShopMapUrl = rawMapInput
      ? normalizeGoogleMapsInput(rawMapInput)
      : "";
    if (normalizedShopMapUrl !== shopMapUrl && rawMapInput) {
      setShopMapUrl(normalizedShopMapUrl);
    }

    if (resolvedShopLocation.length > 220) {
      setBannerMsg({
        tone: "err",
        text: "Shop / stall location must be 220 characters or fewer.",
        scope: "settings",
      });
      return;
    }
    if (normalizedShopMapUrl && !isValidGoogleMapsUrl(normalizedShopMapUrl)) {
      setShowOptionalSettings(true);
      setBannerMsg({
        tone: "err",
        text: "Enter your city/address or a valid Google Maps link (non-Google links are not allowed).",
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

    const isInitialPublish = !profile;
    setSavingProfile(true);
    setJustSavedSettings(false);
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
          shopLocation: resolvedShopLocation,
          shopMapUrl: normalizedShopMapUrl,
          socialLinks: { instagram, website },
          upiId: cleanUpiId,
          upiQrUrl,
          upiPayeeName: upiPayeeName.trim(),
          logoUrl,
          defaultDeliveryType,
          template: storefrontTemplate,
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(json?.error?.message || "Failed to save profile.");
      }

      setProfile(json.data.profile);
      setSlug(json.data.profile.slug);
      try {
        window.localStorage.removeItem(onboardingDraftKey);
      } catch {
        // Ignore storage errors
      }
      setJustSavedSettings(true);
      setTimeout(() => setJustSavedSettings(false), 2500);
      setBannerMsg({
        tone: "ok",
        text: isInitialPublish
          ? `Storefront published at /gloombook/${json.data.profile.slug}`
          : "Settings saved cleanly.",
        scope: "settings",
      });
      if (onboardingMode && onboardingStep === 3) {
        setOnboardingStep(4);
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

  function handleAdvanceFromStudioSetup() {
    const cleanName = businessName.trim();
    const cleanSlug = slug.trim().toLowerCase();

    if (cleanName.length < 2) {
      setBannerMsg({ tone: "err", text: "Add your business name before continuing.", scope: "settings" });
      return;
    }
    if (!SLUG_REGEX.test(cleanSlug) || cleanSlug.length < 3) {
      setBannerMsg({ tone: "err", text: "Choose a valid storefront URL before continuing.", scope: "settings" });
      return;
    }
    if (slugCheck.state === "taken") {
      setBannerMsg({ tone: "err", text: "Choose an available storefront URL before continuing.", scope: "settings" });
      return;
    }
    if (!contactEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail.trim())) {
      setBannerMsg({ tone: "err", text: "Add a valid store contact email before continuing.", scope: "settings" });
      return;
    }
    if (!INDIAN_PHONE_REGEX.test(contactPhone.trim())) {
      setBannerMsg({ tone: "err", text: "Add a valid 10-digit store contact number before continuing.", scope: "settings" });
      return;
    }

    setBannerMsg(null);
    setShowOptionalSettings(true);
    setOnboardingStep(3);
  }

  function handleLaunchStudio() {
    try {
      const audioContext = new window.AudioContext();
      const now = audioContext.currentTime;
      [523.25, 659.25, 783.99].forEach((frequency, index) => {
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        oscillator.type = "sine";
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, now + index * 0.09);
        gain.gain.exponentialRampToValueAtTime(0.12, now + index * 0.09 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + index * 0.09 + 0.42);
        oscillator.connect(gain);
        gain.connect(audioContext.destination);
        oscillator.start(now + index * 0.09);
        oscillator.stop(now + index * 0.09 + 0.45);
      });
      window.setTimeout(() => void audioContext.close(), 800);
    } catch {
      // Audio is a small enhancement; launching must still work when it is blocked.
    }
    setOnboardingStep(5);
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

  // Smart focus sync: silently refreshes only the active tab when the seller switches back
  // (e.g. after tapping Confirm/Reject/Undo or /stock in Telegram), throttled by a 15s cooldown.
  const lastFocusSyncRef = useRef(0);
  useEffect(() => {
    if (onboardingMode || !profile) return;
    if (
      activeTab !== "orders" &&
      activeTab !== "customers" &&
      activeTab !== "products" &&
      activeTab !== "qna"
    ) {
      return;
    }

    async function syncActiveTab(force = false) {
      if (
        typeof document !== "undefined" &&
        document.visibilityState !== "visible"
      ) {
        return;
      }
      const now = Date.now();
      if (!force && now - lastFocusSyncRef.current < 15000) return;
      lastFocusSyncRef.current = now;

      try {
        if (activeTab === "orders" || activeTab === "customers") {
          const res = await fetch("/api/seller/orders", { cache: "no-store" });
          const json = await res.json();
          if (res.ok && json?.ok && json.data) {
            setOrders(json.data.orders);
            setAnalytics(json.data.analytics);
          }
        } else if (activeTab === "products") {
          const res = await fetch("/api/seller/products", { cache: "no-store" });
          const json = await res.json();
          if (res.ok && json?.ok && json.data?.products) {
            setProducts(json.data.products);
          }
        } else if (activeTab === "qna") {
          const res = await fetch("/api/seller/qna", { cache: "no-store" });
          const json = await res.json();
          if (res.ok && json?.ok && json.data?.qna) {
            setQnaList(json.data.qna);
          }
        }
      } catch {
        // Silent fallback: keep current client state
      }
    }

    function onFocusOrVisible() {
      void syncActiveTab(false);
    }

    window.addEventListener("focus", onFocusOrVisible);
    document.addEventListener("visibilitychange", onFocusOrVisible);
    return () => {
      window.removeEventListener("focus", onFocusOrVisible);
      document.removeEventListener("visibilitychange", onFocusOrVisible);
    };
  }, [onboardingMode, profile, activeTab]);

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
    if (!INDIAN_PHONE_REGEX.test(cleanPhone)) {
      setUserProfileFeedback({
        tone: "err",
        text: "Enter a valid 10-digit Indian mobile number (starting with 6–9).",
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

    const maxMedia = isPro
      ? PLAN_LIMITS.PRO.maxMediaPerProduct
      : PLAN_LIMITS.FREE.maxMediaPerProduct;
    const remainingSlots = Math.max(
      0,
      maxMedia - (prodImageUrls.length + prodVideoUrls.length)
    );
    if (remainingSlots === 0) {
      setBannerMsg({
        tone: "err",
        text: isPro
          ? "Maximum 5 media items (photos + videos) per product. Remove one to upload another."
          : "Starter plan supports 1 photo per product. Upgrade to Studio Pro for up to 5 photos & videos.",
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
        setProdImageUrls((prev) =>
          [...prev, ...uploaded].slice(
            0,
            Math.max(0, maxMedia - prodVideoUrls.length)
          )
        );
        setBannerMsg({
          tone: "ok",
          text:
            skippedCount > 0
              ? `Uploaded ${uploaded.length} photo${uploaded.length > 1 ? "s" : ""} (limit ${maxMedia} max; skipped ${skippedCount}).`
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

  async function handleProductVideoUpload(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;

    if (!isPro) {
      e.target.value = "";
      openProUpgradeModal(
        "Product videos are included in Studio Pro (up to 5 photos or videos per product, max 25 MB each)."
      );
      return;
    }

    const maxMedia = PLAN_LIMITS.PRO.maxMediaPerProduct;
    const remainingSlots = Math.max(
      0,
      maxMedia - (prodImageUrls.length + prodVideoUrls.length)
    );
    if (remainingSlots === 0) {
      setBannerMsg({
        tone: "err",
        text: "Maximum 5 media items (photos + videos) per product. Remove one to add another.",
        scope: "products",
      });
      e.target.value = "";
      return;
    }

    const filesToUpload = Array.from(fileList).slice(0, remainingSlots);
    setUploadingProdVideo(true);
    setBannerMsg(null);

    try {
      const uploadedUrls: string[] = [];
      let totalSize = 0;

      for (const file of filesToUpload) {
        const { publicUrl, sizeBytes } = await uploadVideoToR2({ file });
        if (publicUrl) {
          uploadedUrls.push(publicUrl);
          totalSize += sizeBytes;
        }
      }

      if (uploadedUrls.length > 0) {
        setProdVideoUrls((prev) =>
          [...prev, ...uploadedUrls].slice(
            0,
            Math.max(0, maxMedia - prodImageUrls.length)
          )
        );
        setBannerMsg({
          tone: "ok",
          text: `${uploadedUrls.length} product video${uploadedUrls.length > 1 ? "s" : ""} uploaded (${formatByteSize(totalSize)}).`,
          scope: "products",
        });
      }
    } catch (err) {
      setBannerMsg({
        tone: "err",
        text: err instanceof Error ? err.message : "Product video upload failed.",
        scope: "products",
      });
    } finally {
      e.target.value = "";
      setUploadingProdVideo(false);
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
    const existingImgs =
      prod.imageUrls && prod.imageUrls.length > 0
        ? prod.imageUrls.filter(Boolean).slice(0, 5)
        : prod.imageUrl
          ? [prod.imageUrl]
          : [];
    const existingVids =
      prod.videoUrls && prod.videoUrls.length > 0
        ? prod.videoUrls.filter(Boolean).slice(0, 5)
        : prod.videoUrl
          ? [prod.videoUrl]
          : [];
    setProdImageUrls(existingImgs);
    setProdVideoUrls(existingVids);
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
    setProdVideoUrls([]);
  }

  async function handleSaveInlineLocation(
    nextLocation: string,
    nextMapUrl: string
  ) {
    const cleanLoc = nextLocation.trim();
    const cleanMap = nextMapUrl.trim();
    setShopLocation(cleanLoc);
    setShopMapUrl(cleanMap);

    if (!profile) return;

    const res = await fetch("/api/seller/profile", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slug: profile.slug,
        businessName: profile.businessName,
        contactEmail: profile.contactEmail || sellerEmail,
        contactPhone: profile.contactPhone || contactPhone,
        showPhonePublicly: profile.showPhonePublicly ?? showPhonePublicly,
        bio: profile.bio || bio,
        goals: profile.goals || goals,
        shopLocation: cleanLoc,
        shopMapUrl: cleanMap,
        socialLinks: profile.socialLinks || { instagram, website },
        upiId: profile.upiId || upiId,
        upiQrUrl: profile.upiQrUrl || upiQrUrl,
        upiPayeeName: profile.upiPayeeName || upiPayeeName,
        logoUrl: profile.logoUrl || logoUrl,
        defaultDeliveryType: profile.defaultDeliveryType || defaultDeliveryType,
        template: profile.template || storefrontTemplate,
      }),
    });
    const json = await res.json();
    if (!res.ok || !json.ok) {
      throw new Error(json?.error?.message || "Could not save location.");
    }
    setProfile(json.data.profile);
  }

  async function handleSaveProduct(e: React.FormEvent) {
    e.preventDefault();
    setSavingProduct(true);
    setBannerMsg(null);

    try {
      if (prodImageUrls.length + prodVideoUrls.length === 0) {
        throw new Error(
          isPro
            ? "Please upload at least 1 product photo or video."
            : "Please upload a product photo."
        );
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

      const maxMedia = isPro
        ? PLAN_LIMITS.PRO.maxMediaPerProduct
        : PLAN_LIMITS.FREE.maxMediaPerProduct;
      const cleanImages = prodImageUrls.slice(0, maxMedia);
      const cleanVideos = isPro
        ? prodVideoUrls.slice(0, Math.max(0, maxMedia - cleanImages.length))
        : [];

      const payload = {
        title: prodTitle,
        description: prodDesc,
        priceInr: Number(prodPrice),
        imageUrl: cleanImages[0] || "",
        imageUrls: cleanImages,
        videoUrl: cleanVideos[0] || "",
        videoUrls: cleanVideos,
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
    nextStatus: "PENDING" | "CONFIRMED" | "SHIPPED" | "REJECTED",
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

      {/* Full-width slim navigation rail (matching Homepage header) */}
      <header className="relative z-30 border-b border-slate-200/80 bg-white/75 backdrop-blur-xl">
        <div className="mx-auto flex w-full max-w-[1440px] items-center justify-between gap-3 px-4 py-3 sm:px-6 sm:py-3.5 lg:px-8">
          <div className="flex min-w-0 items-center gap-2.5">
            <Link
              href="/"
              aria-label="Gloombook Home"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#0F172A] transition-colors hover:bg-slate-100"
            >
              <FontAwesomeIcon icon={faBriefcase} className="h-4 w-4" />
            </Link>
            <div className="flex min-w-0 items-baseline gap-2">
              <h1 className="font-display-brief truncate text-[clamp(1rem,3.6vw,1.25rem)] font-bold leading-none text-[#0F172A]">
                {profile?.businessName || "Set Up Your Store"}
              </h1>
              <span className="hidden text-xs font-medium text-[#64748B] md:inline">
                Seller Studio
              </span>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => openProUpgradeModal()}
              className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition-all active:scale-[0.99] sm:h-9 sm:px-3.5 ${
                isPro
                  ? planStatus.isExpiringSoon
                    ? "border border-amber-300/90 bg-amber-50/80 text-amber-950 hover:bg-amber-100/80"
                    : "border border-slate-200/90 bg-white text-[#0F172A] shadow-2xs hover:border-slate-300 hover:bg-slate-50"
                  : "bg-[#0F172A] pr-3 pl-2 text-white shadow-xs hover:bg-[#1E293B] sm:pr-3.5 sm:pl-2.5"
              }`}
            >
              {isPro ? (
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    planStatus.isExpiringSoon ? "bg-amber-500" : "bg-emerald-500"
                  }`}
                />
              ) : (
                <span className="font-mono-tabular rounded-full bg-white/15 px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-white uppercase">
                  Pro
                </span>
              )}
              <span>
                {isPro
                  ? planStatus.isExpiringSoon && planStatus.daysRemaining !== null
                    ? `Renew (${planStatus.daysRemaining}d)`
                    : "Studio Pro"
                  : planStatus.isExpiredPro
                    ? "Renew"
                    : "Upgrade"}
              </span>
            </button>

            {profile && (
              <Link
                href={`/gloombook/${profile.slug}`}
                target="_blank"
                className="group hidden h-9 items-center gap-2 rounded-xl border border-slate-200/90 bg-white px-3.5 text-xs font-medium text-[#0F172A] shadow-2xs transition-all hover:border-slate-300 hover:bg-slate-50 md:inline-flex"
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
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-slate-200/90 bg-white pr-2.5 pl-1 text-xs font-medium text-[#0F172A] shadow-2xs transition-all hover:border-slate-300 hover:bg-slate-50 sm:h-9 sm:gap-2 sm:pr-3 sm:pl-1.5"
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
                <span className="hidden max-w-[96px] truncate sm:inline">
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
        </div>
      </header>

      <div className="relative mx-auto max-w-[1440px] px-4 pt-4 pb-8 sm:px-6 sm:pt-5 lg:px-8">

        {/* Workspace Navigation: Daily Studio Tabs vs Single Back Button on Account/Settings */}
        {!onboardingMode && (
          <div className="flex flex-wrap items-center justify-between gap-3">
            {activeTab === "profile" || activeTab === "settings" ? (
              <button
                type="button"
                aria-label={profile ? "Back to Studio" : "Back to Guided Setup"}
                onClick={() => {
                  if (!profile) {
                    setOnboardingMode(true);
                    setOnboardingStep(activeTab === "settings" ? 2 : 1);
                  } else {
                    setActiveTab("orders");
                  }
                }}
                className="inline-flex items-center p-1 text-[#475569] transition-colors hover:text-[#0F172A]"
              >
                <FontAwesomeIcon icon={faArrowLeft} className="h-4 w-4" />
              </button>
            ) : (
              <nav
                aria-label="Studio sections"
                className="flex w-full items-center gap-4 overflow-x-auto border-b border-slate-200/80 [scrollbar-width:none] sm:gap-7 [&::-webkit-scrollbar]:hidden"
              >
                {(() => {
                  const crmNavSummary = buildCustomerCrmAndTrends(orders);
                  return [
                    {
                      id: "orders" as const,
                      icon: faChartLine,
                      label: "Orders & Analytics",
                      mobileLabel: "Orders",
                      badge: analytics.pendingOrdersCount,
                      borderActive: "border-[#1A73E8]",
                      iconColor: "text-[#1A73E8]",
                      badgeActive: "bg-[#1A73E8] text-white",
                      badgeIdle: "bg-[#E8F0FE] text-[#174EA6]",
                    },
                    {
                      id: "customers" as const,
                      icon: faAddressBook,
                      label: "Customers",
                      mobileLabel: "Customers",
                      badge: crmNavSummary.totalCustomersCount,
                      borderActive: "border-[#007B83]",
                      iconColor: "text-[#007B83]",
                      badgeActive: "bg-[#007B83] text-white",
                      badgeIdle: "bg-[#E4F7FB] text-[#005766]",
                    },
                    {
                      id: "products" as const,
                      icon: faBoxesStacked,
                      label: "Products",
                      mobileLabel: "Products",
                      badge: products.length,
                      borderActive: "border-[#1E8E3E]",
                      iconColor: "text-[#1E8E3E]",
                      badgeActive: "bg-[#1E8E3E] text-white",
                      badgeIdle: "bg-[#E6F4EA] text-[#0D652D]",
                    },
                    {
                      id: "qna" as const,
                      icon: faComments,
                      label: "Questions",
                      mobileLabel: "Q&A",
                      badge: qnaList.filter((q) => !q.answeredAt).length,
                      borderActive: "border-[#F9AB00]",
                      iconColor: "text-[#B06000]",
                      badgeActive: "bg-[#F9AB00] text-[#0F172A]",
                      badgeIdle: "bg-[#FEF7E0] text-[#8F4D00]",
                    },
                    {
                      id: "subscribers" as const,
                      icon: faUsers,
                      label: "Subscribers",
                      mobileLabel: "Subscribers",
                      badge: Math.max(initialSubscriberCount, initialSubscribers.length),
                      borderActive: "border-[#9334E6]",
                      iconColor: "text-[#9334E6]",
                      badgeActive: "bg-[#9334E6] text-white",
                      badgeIdle: "bg-[#F3E8FD] text-[#681DA8]",
                    },
                  ].map((tab) => {
                    const isActive = activeTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTab(tab.id)}
                        className={`-mb-px inline-flex shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-1 pb-3 pt-1 text-xs font-medium transition-colors sm:px-0.5 sm:text-[13px] ${
                          isActive
                            ? `${tab.borderActive} font-semibold text-[#0F172A]`
                            : "border-transparent text-[#64748B] hover:border-slate-300 hover:text-[#0F172A]"
                        }`}
                      >
                        <FontAwesomeIcon
                          icon={tab.icon}
                          className={`h-3.5 w-3.5 shrink-0 ${
                            isActive ? tab.iconColor : `${tab.iconColor} opacity-65`
                          }`}
                        />
                        <span className="sm:hidden">{tab.mobileLabel}</span>
                        <span className="hidden sm:inline">{tab.label}</span>
                        {tab.badge > 0 && (
                          <span
                            className={`font-mono-tabular inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                              isActive ? tab.badgeActive : tab.badgeIdle
                            }`}
                          >
                            {tab.badge}
                          </span>
                        )}
                      </button>
                    );
                  });
                })()}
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

        {(planStatus.isExpiringSoon || planStatus.isExpiredPro) && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-xs text-amber-950">
            <span>
              {planStatus.isExpiredPro ? (
                <>
                  <strong>Your Studio Pro plan has ended.</strong> All your
                  products and media remain safe — renew via Razorpay QR (₹199/mo
                  or ₹149/mo × 6m) to reactivate Pro themes &amp; 5-media uploads.
                </>
              ) : (
                <>
                  <strong>
                    Studio Pro renews in {planStatus.daysRemaining}{" "}
                    {planStatus.daysRemaining === 1 ? "day" : "days"}.
                  </strong>{" "}
                  Since Razorpay QR does not auto-debit, renew anytime and extra
                  days will be added onto your current expiry.
                </>
              )}
            </span>
            <button
              type="button"
              onClick={() => openProUpgradeModal()}
              className="shrink-0 rounded-xl bg-[#0F172A] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#1E293B]"
            >
              Renew via Razorpay QR →
            </button>
          </div>
        )}

        {!onboardingMode &&
          !isPro &&
          initialSubscriberCount > 0 &&
          activeTab !== "subscribers" && (
            <div className="mt-5 flex flex-col justify-between gap-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/70 px-4 py-3 text-xs text-[#0F172A] sm:flex-row sm:items-center">
              <span className="flex items-center gap-2">
                <FontAwesomeIcon
                  icon={faUsers}
                  className="h-3.5 w-3.5 shrink-0 text-emerald-700"
                />
                <span>
                  <strong>
                    {initialSubscriberCount === 1
                      ? "Someone subscribed to your studio!"
                      : `${initialSubscriberCount} people subscribed to your studio!`}
                  </strong>{" "}
                  Upgrade to Studio Pro to know about them and make them your
                  potential regular customer.
                </span>
              </span>
              <button
                type="button"
                onClick={() => setActiveTab("subscribers")}
                className="shrink-0 self-start rounded-lg bg-[#0F172A] px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-[#1E293B] sm:self-auto"
              >
                View Subscribers →
              </button>
            </div>
          )}

        {!onboardingMode && activeTab === "orders" && (
          <OrdersAnalyticsTab
            orders={orders}
            analytics={analytics}
            sellerMeta={{
              businessName: profile?.businessName || businessName || "Gloombook Studio",
              slug: profile?.slug || slug || "store",
              contactEmail: profile?.contactEmail || contactEmail,
              contactPhone: profile?.contactPhone || contactPhone,
            }}
            orderFilter={orderFilter}
            setOrderFilter={setOrderFilter}
            orderMonthFilter={orderMonthFilter}
            setOrderMonthFilter={setOrderMonthFilter}
            orderSearch={orderSearch}
            setOrderSearch={setOrderSearch}
            processingOrderId={processingOrderId}
            shippingOrderId={shippingOrderId}
            setShippingOrderId={setShippingOrderId}
            trackingNumberDraft={trackingNumberDraft}
            setTrackingNumberDraft={setTrackingNumberDraft}
            trackingUrlDraft={trackingUrlDraft}
            setTrackingUrlDraft={setTrackingUrlDraft}
            onOpenCustomersTab={() => setActiveTab("customers")}
            handleVerifyOrder={handleVerifyOrder}
          />
        )}

        {!onboardingMode && activeTab === "customers" && (() => {
          const crmData = buildCustomerCrmAndTrends(orders);
          return (
            <div className="py-8">
              <CustomersCrmTable
                orders={orders}
                crmCustomers={crmData.customers}
                repeatCustomersCount={crmData.repeatCustomersCount}
                sellerMeta={{
                  businessName: profile?.businessName || businessName || "Gloombook Studio",
                  slug: profile?.slug || slug || "store",
                  contactEmail: profile?.contactEmail || contactEmail,
                  contactPhone: profile?.contactPhone || contactPhone,
                }}
              />
            </div>
          );
        })()}

        {!onboardingMode && activeTab === "products" && (
          <ProductsCatalogTab
            isPro={isPro}
            onRequestProUpgrade={openProUpgradeModal}
            products={products}
            initialSubscriberCount={initialSubscriberCount}
            productView={productView}
            setProductView={setProductView}
            editingProductId={editingProductId}
            resetProductForm={resetProductForm}
            handleSaveProduct={handleSaveProduct}
            prodTitle={prodTitle}
            setProdTitle={setProdTitle}
            prodPrice={prodPrice}
            setProdPrice={setProdPrice}
            prodDesc={prodDesc}
            setProdDesc={setProdDesc}
            prodType={prodType}
            setProdType={setProdType}
            shopLocation={shopLocation}
            shopMapUrl={shopMapUrl}
            onSaveInlineLocation={handleSaveInlineLocation}
            qnaList={qnaList}
            onOpenQnaTab={() => setActiveTab("qna")}
            prodVariants={prodVariants}
            setProdVariants={setProdVariants}
            prodStockCount={prodStockCount}
            setProdStockCount={setProdStockCount}
            prodImageUrls={prodImageUrls}
            setProdImageUrls={setProdImageUrls}
            uploadingProdImg={uploadingProdImg}
            handleProductImgUpload={handleProductImgUpload}
            prodVideoUrls={prodVideoUrls}
            setProdVideoUrls={setProdVideoUrls}
            uploadingProdVideo={uploadingProdVideo}
            handleProductVideoUpload={handleProductVideoUpload}
            bannerMsg={bannerMsg}
            savingProduct={savingProduct}
            productSearch={productSearch}
            setProductSearch={setProductSearch}
            handleToggleProductStock={handleToggleProductStock}
            startEditProduct={startEditProduct}
            confirmDeleteProdId={confirmDeleteProdId}
            setConfirmDeleteProdId={setConfirmDeleteProdId}
            deletingProdId={deletingProdId}
            handleDeleteProduct={handleDeleteProduct}
          />
        )}

        {!onboardingMode && activeTab === "qna" && (
          <BuyerQnaTab
            qnaList={qnaList}
            editingQnaId={editingQnaId}
            setEditingQnaId={setEditingQnaId}
            replyDrafts={replyDrafts}
            setReplyDrafts={setReplyDrafts}
            savingQnaId={savingQnaId}
            handleSaveQnaAnswer={handleSaveQnaAnswer}
          />
        )}

        {!onboardingMode && activeTab === "subscribers" && (
          <SubscribersTab
            isPro={isPro}
            subscribers={initialSubscribers}
            subscriberCount={initialSubscriberCount}
            sellerMeta={{
              businessName: profile?.businessName || businessName || "Gloombook Studio",
              slug: profile?.slug || slug || "store",
              contactEmail: profile?.contactEmail || contactEmail,
              contactPhone: profile?.contactPhone || contactPhone,
            }}
            onRequestProUpgrade={openProUpgradeModal}
          />
        )}

        {/* ===================================================================
            GUIDED FIRST-TIME ONBOARDING CHECKLIST
            =================================================================== */}
        {onboardingMode && onboardingStep <= 5 && (
          <aside className="mx-auto w-full max-w-2xl pt-5 lg:pt-7">
            <div className="px-1 py-2 sm:px-2">
              <div className="mb-3 flex items-center justify-between gap-4">
                <p className="text-[11px] font-semibold tracking-[0.16em] text-[#475569] uppercase">Launch checklist</p>
                <p className="text-xs font-medium text-[#334155]">Step {onboardingStep} <span className="text-[#475569]">of 5</span></p>
              </div>
              <div className="grid grid-cols-5 gap-1 sm:gap-3">
                {[
                  { step: 1 as const, label: "Your profile", detail: "Owner details" },
                  { step: 2 as const, label: "Studio setup", detail: "Logo, name & URL" },
                  { step: 3 as const, label: "Payments", detail: "UPI & storefront details" },
                  { step: 4 as const, label: "Telegram", detail: "Order alerts & controls" },
                  { step: 5 as const, label: "Launch", detail: "Go live" },
                ].map((item) => {
                  const isDone = onboardingStep > item.step;
                  const isActive = onboardingStep === item.step;
                  const isAvailable = item.step <= onboardingStep;
                  return (
                    <button
                      key={item.step}
                      type="button"
                      disabled={!isAvailable}
                      onClick={() => isAvailable && setOnboardingStep(item.step)}
                      className={`group min-w-0 rounded-xl px-1 py-1.5 text-center transition-colors sm:px-2 ${isAvailable ? "cursor-pointer hover:bg-slate-50" : "cursor-default"}`}
                    >
                      <span className="flex items-center">
                        <span className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold transition-colors sm:h-8 sm:w-8 ${
                        isDone ? "bg-emerald-600 text-white" : isActive ? "bg-[#0F172A] text-white ring-4 ring-[#0F172A]/10" : "border border-slate-300 bg-white text-[#475569]"
                      }`}>{isDone ? <FontAwesomeIcon icon={faCheck} className="h-3 w-3" /> : item.step}</span>
                        {item.step < 5 && <span className={`mx-1 h-px flex-1 sm:mx-2 ${isDone ? "bg-emerald-500" : "bg-slate-200"}`} />}
                      </span>
                      <span className={`mt-2 block truncate text-[10px] font-semibold sm:text-[11px] ${isActive ? "text-[#0F172A]" : isDone ? "text-emerald-700" : "text-[#475569]"}`}>{item.label}</span>
                      {isActive && <span className="mt-0.5 hidden truncate text-[10px] text-[#475569] sm:block">{item.detail}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          </aside>
        )}

        {((onboardingMode && onboardingStep === 1) ||
          (!onboardingMode && activeTab === "profile")) && (
          <UserProfileSection
            sellerEmail={sellerEmail}
            sellerPicture={sellerPicture}
            userProfile={userProfile}
            profileName={profileName}
            setProfileName={setProfileName}
            profilePhone={profilePhone}
            setProfilePhone={setProfilePhone}
            userProfileFeedback={userProfileFeedback}
            savingUserProfile={savingUserProfile}
            handleSaveUserProfile={handleSaveUserProfile}
            onboardingMode={onboardingMode}
            onboardingStep={onboardingStep}
            setOnboardingStep={setOnboardingStep}
          />
        )}

        {/* ===================================================================
            STOREFRONT SETTINGS, DIRECT UPI & TELEGRAM BOT (Combined after setup; Step 2 & Step 3 in onboarding)
            =================================================================== */}
        {((onboardingMode && (onboardingStep === 2 || onboardingStep === 3 || onboardingStep === 4)) ||
          (!onboardingMode && activeTab === "settings")) && (
          <div
            className={
              onboardingMode
                ? "mx-auto w-full max-w-2xl space-y-5 py-6 sm:py-8"
                : "grid grid-cols-1 gap-6 py-8 lg:grid-cols-12 lg:gap-8"
            }
          >
            {(!onboardingMode || onboardingStep === 2 || onboardingStep === 3) && (
            <form
              onSubmit={handleSaveProfile}
              className={`min-w-0 space-y-6 ${
                onboardingMode
                  ? ""
                  : "rounded-2xl border border-slate-200/90 bg-white p-5 sm:p-6 lg:col-span-7"
              }`}
            >
              {onboardingMode && onboardingStep === 2 && (
                <div className="-mb-2 flex items-center">
                  <button
                    type="button"
                    aria-label="Back to previous step"
                    onClick={() => setOnboardingStep(1)}
                    className="p-1 text-[#475569] transition-colors hover:text-[#0F172A]"
                  >
                    <FontAwesomeIcon icon={faArrowLeft} className="h-4 w-4" />
                  </button>
                </div>
              )}
              {(!onboardingMode || onboardingStep === 3) && (
              <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 pb-4">
                <div className="flex items-start gap-2.5">
                  {onboardingMode && onboardingStep === 3 && (
                    <button
                      type="button"
                      aria-label="Back to previous step"
                      onClick={() => setOnboardingStep(2)}
                      className="mt-1 shrink-0 p-1 text-[#475569] transition-colors hover:text-[#0F172A]"
                    >
                      <FontAwesomeIcon icon={faArrowLeft} className="h-4 w-4" />
                    </button>
                  )}
                  <div>
                    <h2 className="font-display-brief text-xl font-bold text-[#111111] sm:text-2xl">
                      {onboardingMode
                        ? "Connect Payments & Details"
                        : "Storefront & Direct UPI Settings"}
                    </h2>
                    <p className="mt-1 text-xs text-[#52525B]">
                      {onboardingMode
                        ? "Required to publish your store. Add optional details anytime."
                        : "Manage your public storefront identity, direct UPI checkout, and theme."}
                    </p>
                  </div>
                </div>
                {!onboardingMode && (profile ? (
                  <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    Store Live
                  </span>
                ) : (
                  <span className="shrink-0 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800">
                    Draft
                  </span>
                ))}
              </div>
              )}

              {/* Interactive Sliding Toggle Switch: Studio & Branding vs Payments & UPI */}
              {!onboardingMode && (
                <div
                  role="tablist"
                  aria-label="Settings section"
                  className="relative grid w-full grid-cols-2 rounded-full border border-slate-200/90 bg-slate-100/90 p-1 shadow-inner"
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full bg-[#1A73E8] shadow-[0_2px_10px_-2px_rgba(26,115,232,0.45)] transition-transform duration-200 ease-out ${
                      settingsSubTab === "payments"
                        ? "translate-x-full"
                        : "translate-x-0"
                    }`}
                  />
                  <button
                    type="button"
                    role="tab"
                    aria-selected={settingsSubTab === "studio"}
                    onClick={() => setSettingsSubTab("studio")}
                    className={`relative z-10 flex h-9 items-center justify-center gap-2 rounded-full px-3 text-xs font-semibold transition-colors duration-200 ${
                      settingsSubTab === "studio"
                        ? "text-white"
                        : "text-[#475569] hover:text-[#0F172A]"
                    }`}
                  >
                    <FontAwesomeIcon icon={faSliders} className="h-3.5 w-3.5 shrink-0" />
                    <span>Studio &amp; Branding</span>
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={settingsSubTab === "payments"}
                    onClick={() => setSettingsSubTab("payments")}
                    className={`relative z-10 flex h-9 items-center justify-center gap-2 rounded-full px-3 text-xs font-semibold transition-colors duration-200 ${
                      settingsSubTab === "payments"
                        ? "text-white"
                        : "text-[#475569] hover:text-[#0F172A]"
                    }`}
                  >
                    <FontAwesomeIcon icon={faWallet} className="h-3.5 w-3.5 shrink-0" />
                    <span>Payments &amp; UPI</span>
                  </button>
                </div>
              )}

              {/* Section 1: Studio Identity (Logo at Top + Business Name + URL) */}
              <div className="space-y-4">
                {((onboardingMode && onboardingStep === 2) ||
                  (!onboardingMode && settingsSubTab === "studio")) && (
                <>
                {/* Minimal Instagram-style Store Logo Picker */}
                <div className="flex items-center justify-between gap-4 border-b border-slate-200/80 pb-5">
                  <div className="flex min-w-0 items-center gap-3.5">
                    <label
                      className="group relative shrink-0 cursor-pointer"
                      title="Upload store logo"
                    >
                      <div
                        className={`flex h-16 w-16 items-center justify-center overflow-hidden rounded-full border transition ${
                          logoUrl
                            ? "border-slate-200 bg-white ring-2 ring-slate-900/10 ring-offset-2"
                            : "border-slate-200 bg-[#F4F4F5] group-hover:border-slate-300"
                        }`}
                      >
                        {logoUrl ? (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={logoUrl}
                            alt="Seller Brand Logo"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="text-lg font-semibold text-[#52525B]">
                            {(businessName.trim() || "S").charAt(0).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <span className="absolute right-0 bottom-0 flex h-6 w-6 items-center justify-center rounded-full border border-slate-200 bg-white text-[#111111] shadow-xs transition group-hover:scale-105">
                        <FontAwesomeIcon icon={faCamera} className="h-2.5 w-2.5" />
                      </span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        onChange={handleLogoFileChange}
                        className="hidden"
                      />
                    </label>

                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#111111]">
                        Store Logo{" "}
                        <span className="font-normal text-[#52525B]">
                          (Optional)
                        </span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#52525B]">
                        PNG, JPG, WebP, SVG
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <label className="inline-flex h-9 cursor-pointer items-center justify-center rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-[#111111] transition hover:bg-slate-50">
                      {uploadingLogo
                        ? "Uploading..."
                        : logoUrl
                          ? "Change"
                          : "Upload photo"}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/svg+xml"
                        onChange={handleLogoFileChange}
                        className="hidden"
                      />
                    </label>
                    {logoUrl && (
                      <button
                        type="button"
                        onClick={async () => {
                          setLogoUrl("");
                          if (profile && !onboardingMode) {
                            try {
                              const patchRes = await fetch("/api/seller/profile", {
                                method: "PATCH",
                                headers: { "Content-Type": "application/json" },
                                body: JSON.stringify({ logoUrl: "" }),
                              });
                              const patchJson = await patchRes.json().catch(() => null);
                              if (patchRes.ok && patchJson?.ok && patchJson.data?.profile) {
                                setProfile(patchJson.data.profile);
                              }
                            } catch {
                              // Ignore network errors; form save will still persist removal
                            }
                          }
                        }}
                        className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-[#52525B] transition hover:bg-slate-50 hover:text-red-600"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <label className="mb-1.5 block text-xs font-medium text-[#3F3F46]">
                      Business Name <span className="text-red-500">*</span>
                    </label>
                    <div className="flex h-10 items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 transition-colors focus-within:border-slate-400 focus-within:ring-2 focus-within:ring-slate-900/5">
                      <FontAwesomeIcon
                        icon={faBriefcase}
                        className="h-3.5 w-3.5 shrink-0 text-[#475569]"
                      />
                      <input
                        type="text"
                        required
                        minLength={2}
                        maxLength={80}
                        value={businessName}
                        placeholder="e.g. Kora Clay Studio"
                        onChange={(e) => setBusinessName(e.target.value)}
                        className="min-w-0 flex-1 bg-transparent text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="min-w-0">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label className="text-xs font-medium text-[#3F3F46]">
                        Storefront URL <span className="text-red-500">*</span>
                      </label>
                      {slugCheck.state === "checking" && (
                        <span className="text-[11px] font-medium text-[#475569]">
                          Checking...
                        </span>
                      )}
                      {slugCheck.state === "available" && (
                        <span className="text-[11px] font-semibold text-emerald-700">
                          ✓ {slugCheck.message || "Available"}
                        </span>
                      )}
                      {slugCheck.state === "taken" && (
                        <span className="text-[11px] font-semibold text-red-600">
                          Unavailable
                        </span>
                      )}
                    </div>
                    <div
                      className={`flex h-10 items-center overflow-hidden rounded-xl border bg-white transition-colors focus-within:ring-2 ${
                        slugCheck.state === "taken"
                          ? "border-red-300 focus-within:border-red-500 focus-within:ring-red-500/15"
                          : "border-slate-200 focus-within:border-slate-400 focus-within:ring-slate-900/5"
                      }`}
                    >
                      <span className="flex h-full shrink-0 items-center border-r border-slate-200 bg-[#F4F4F5] px-2.5 text-xs font-medium text-[#52525B]">
                        /gloombook/
                      </span>
                      <input
                        type="text"
                        required
                        minLength={3}
                        maxLength={40}
                        value={slug}
                        placeholder="your-store"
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
                        className="min-w-0 flex-1 bg-transparent px-3 text-sm text-[#111111] placeholder:text-slate-400 focus:outline-none"
                      />
                    </div>
                    {slugCheck.state === "taken" && slugCheck.message ? (
                      <p className="mt-1 truncate text-[11px] font-medium text-red-600">
                        {slugCheck.message}
                      </p>
                    ) : (
                      <p className="mt-1 text-[11px] text-[#52525B]">
                        ⓘ Your public store link (like a username) to share with buyers.
                      </p>
                    )}
                  </div>
                </div>
                </>
                )}

                {((onboardingMode && onboardingStep === 3) ||
                  (!onboardingMode && settingsSubTab === "payments")) && (
                <>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="min-w-0">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label className="text-xs font-medium text-[#3F3F46]">
                        Contact Email <span className="text-red-500">*</span>
                      </label>
                      {isLoginEmailMatch && !showAlternateEmail ? (
                        <button
                          type="button"
                          onClick={() => setShowAlternateEmail(true)}
                          className="text-[11px] font-medium text-[#334155] underline decoration-slate-300 underline-offset-2 hover:text-[#0F172A]"
                        >
                          Change email
                        </button>
                      ) : isLoginEmailMatch ? (
                        <button
                          type="button"
                          onClick={() => setShowAlternateEmail(false)}
                          className="text-[11px] font-medium text-[#334155] hover:text-[#0F172A] hover:underline"
                        >
                          Keep default
                        </button>
                      ) : isContactEmailAuthenticated ? (
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-semibold text-emerald-700">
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
                              className="text-[11px] font-medium text-[#475569] hover:text-[#0F172A] hover:underline"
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
                            className="text-[11px] font-semibold text-[#0F172A] underline hover:opacity-75 disabled:opacity-50"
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
                              className="text-[11px] font-medium text-[#475569] hover:text-[#0F172A] hover:underline"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      ) : null}
                    </div>
                    {isLoginEmailMatch && !showAlternateEmail ? (
                      <div className="flex h-10 items-center justify-between gap-2 rounded-xl border border-slate-200 bg-[#F8FAFC] px-3">
                        <span className="flex min-w-0 items-center gap-2 text-sm text-[#0F172A]">
                          <FontAwesomeIcon
                            icon={faEnvelope}
                            className="h-3.5 w-3.5 shrink-0 text-[#475569]"
                          />
                          <span className="truncate">{contactEmail}</span>
                        </span>
                        <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                          Google
                        </span>
                      </div>
                    ) : (
                      <div className="flex h-10 items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 transition-colors focus-within:border-slate-400 focus-within:ring-2 focus-within:ring-slate-900/5">
                        <FontAwesomeIcon
                          icon={faEnvelope}
                          className="h-3.5 w-3.5 shrink-0 text-[#475569]"
                        />
                        <input
                          type="email"
                          required
                          maxLength={160}
                          value={contactEmail}
                          placeholder="store@example.com"
                          onChange={(e) => {
                            setContactEmail(e.target.value);
                            setEmailOtpOpen(false);
                            setEmailOtpFeedback(null);
                          }}
                          className="min-w-0 flex-1 bg-transparent text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none"
                        />
                      </div>
                    )}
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
                          className="tabular-nums h-8 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-[#0F172A] placeholder:text-slate-400 focus:border-[#0F172A] focus:outline-none"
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
                          className="h-8 shrink-0 rounded-lg border border-slate-200 bg-white px-2 text-xs text-[#475569] hover:text-[#0F172A]"
                        >
                          ✕
                        </button>
                      </div>
                    )}
                    {emailOtpFeedback && (
                      <p
                        className={`mt-1 text-[11px] font-medium ${
                          emailOtpFeedback.tone === "ok"
                            ? "text-emerald-700"
                            : "text-red-600"
                        }`}
                      >
                        {emailOtpFeedback.text}
                      </p>
                    )}
                    <p className="mt-1.5 text-[11px] text-[#475569]">
                      Shown publicly on your storefront for customer support.
                    </p>
                  </div>

                  <div className="min-w-0">
                    <div className="mb-1.5 flex items-center justify-between gap-2">
                      <label className="text-xs font-medium text-[#3F3F46]">
                        Phone Number <span className="text-red-500">*</span>
                      </label>
                      {contactPhone.length > 0 &&
                        !INDIAN_PHONE_REGEX.test(contactPhone) && (
                          <span className="text-[11px] font-semibold text-amber-700">
                            10 digits required
                          </span>
                        )}
                    </div>
                    <div className="flex h-10 items-center overflow-hidden rounded-xl border border-slate-200 bg-white transition-colors focus-within:border-slate-400 focus-within:ring-2 focus-within:ring-slate-900/5">
                      <span className="tabular-nums flex h-full shrink-0 items-center gap-1.5 border-r border-slate-200 bg-[#F1F5F9] px-2.5 text-xs font-medium text-[#334155]">
                        <FontAwesomeIcon
                          icon={faPhone}
                          className="h-3 w-3 shrink-0 text-[#475569]"
                        />
                        +91
                      </span>
                      <input
                        type="tel"
                        inputMode="numeric"
                        required
                        maxLength={10}
                        value={contactPhone}
                        placeholder="9876543210"
                        onChange={(e) => {
                          const digits = e.target.value.replace(/\D/g, "");
                          setContactPhone(
                            digits.length > 10 ? digits.slice(-10) : digits
                          );
                        }}
                        className="tabular-nums min-w-0 flex-1 bg-transparent px-3 text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none"
                      />
                    </div>
                    <label className="mt-1.5 flex cursor-pointer items-center gap-2 text-[11px] text-[#475569]">
                      <input
                        type="checkbox"
                        checked={showPhonePublicly}
                        onChange={(e) => setShowPhonePublicly(e.target.checked)}
                        className="h-3.5 w-3.5 rounded border-slate-300 accent-[#0F172A]"
                      />
                      <span>Show phone number to customers</span>
                    </label>
                  </div>
                </div>

                <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-4">
                  <p className="text-xs text-[#334155]">
                    <strong className="font-semibold text-[#0F172A]">Direct UPI Payment</strong> — provide a UPI ID, a UPI QR image, or both.
                  </p>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div className="min-w-0">
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <label className="text-xs font-medium text-[#3F3F46]">
                          Direct UPI ID <span className="font-normal text-[#475569]">(or QR)</span>
                        </label>
                        {upiId.trim().length > 0 && (
                          <span
                            className={`text-[11px] font-semibold ${
                              isValidUpiId(upiId)
                                ? "text-emerald-700"
                                : "text-amber-700"
                            }`}
                          >
                            {isValidUpiId(upiId) ? "✓ Valid" : "Needs name@bank"}
                          </span>
                        )}
                      </div>
                      <div className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 transition-colors focus-within:border-slate-400 focus-within:ring-2 focus-within:ring-slate-900/5">
                        <FontAwesomeIcon
                          icon={faWallet}
                          className="h-3.5 w-3.5 shrink-0 text-[#475569]"
                        />
                        <input
                          type="text"
                          value={upiId}
                          onChange={(e) => setUpiId(e.target.value)}
                          placeholder="name@paytm / @okaxis"
                          className="min-w-0 flex-1 bg-transparent text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none"
                        />
                        {upiId.trim().length > 0 && !upiId.includes("@") && (
                          <div className="flex shrink-0 items-center gap-1">
                            {(["@paytm", "@okaxis"] as const).map((handle) => (
                              <button
                                key={handle}
                                type="button"
                                onClick={() => setUpiId(`${upiId.trim()}${handle}`)}
                                className="rounded-md bg-[#F1F5F9] px-1.5 py-0.5 text-[11px] font-medium text-[#1E293B] transition-colors hover:bg-[#0F172A] hover:text-white"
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
                        <label className="text-xs font-medium text-[#3F3F46]">
                          UPI QR Image <span className="font-normal text-[#475569]">(or ID)</span>
                        </label>
                      {(qrVerifiedUpi || upiPayeeName) && (
                        <span className="truncate text-[11px] font-semibold text-emerald-700">
                          ✓ QR verified{upiPayeeName ? ` · ${upiPayeeName}` : ""}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2.5">
                      {upiQrUrl && (
                        <div className="h-10 w-10 shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-white p-0.5">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={upiQrUrl}
                            alt="Seller UPI QR"
                            className="h-full w-full rounded-lg object-contain"
                          />
                        </div>
                      )}
                      <label className="flex h-10 min-w-0 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white px-3 text-[13px] font-medium text-[#0F172A] transition-colors hover:border-[#0F172A] hover:bg-slate-50">
                        <FontAwesomeIcon
                          icon={faQrcode}
                          className="h-3.5 w-3.5 shrink-0 text-[#334155]"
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
                </>
                )}
                </div>

              {((onboardingMode && onboardingStep === 2) ||
                (!onboardingMode && settingsSubTab === "studio")) && (
              <>
                {/* Storefront Theme Picker (Horizontally scrollable carousel with hidden scrollbar + arrow controls) */}
                {!onboardingMode && settingsSubTab === "studio" && (
                  <section className="space-y-3 border-t border-slate-200/80 pt-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#111111]">
                          Storefront Theme
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#52525B]">
                          Applies across your storefront, product pages, orders drawer, and receipts.
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="hidden rounded-full bg-[#111111] px-2.5 py-1 text-[10px] font-medium text-white sm:inline-flex">
                          {STOREFRONT_TEMPLATE_OPTIONS.find(
                            (item) => item.id === normalizeStorefrontTemplate(storefrontTemplate)
                          )?.name || "Minimal Studio"}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label="Scroll themes left"
                            onClick={() =>
                              themeScrollerRef.current?.scrollBy({
                                left: -280,
                                behavior: "smooth",
                              })
                            }
                            className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-[#111111] shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 active:scale-95"
                          >
                            <FontAwesomeIcon icon={faChevronLeft} className="h-2.5 w-2.5" />
                          </button>
                          <button
                            type="button"
                            aria-label="Scroll themes right"
                            onClick={() =>
                              themeScrollerRef.current?.scrollBy({
                                left: 280,
                                behavior: "smooth",
                              })
                            }
                            className="flex h-7 w-7 items-center justify-center rounded-full border border-slate-200 bg-white text-[#111111] shadow-2xs transition hover:border-slate-300 hover:bg-slate-50 active:scale-95"
                          >
                            <FontAwesomeIcon icon={faChevronRight} className="h-2.5 w-2.5" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div
                      ref={themeScrollerRef}
                      className="-mx-1 flex snap-x snap-mandatory gap-3 overflow-x-auto px-1 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                    >
                      {[...STOREFRONT_TEMPLATE_OPTIONS]
                        .sort(
                          (a, b) =>
                            Number(isFreeStorefrontTheme(b.id)) -
                            Number(isFreeStorefrontTheme(a.id))
                        )
                        .map((theme) => {
                        const isSelected =
                          normalizeStorefrontTemplate(storefrontTemplate) === theme.id;
                        const lockedForFree =
                          !isPro && !isFreeStorefrontTheme(theme.id);

                        return (
                          <button
                            key={theme.id}
                            type="button"
                            onClick={() => {
                              if (lockedForFree) {
                                openProUpgradeModal(
                                  `"${theme.name}" is part of Studio Pro. Upgrade for ₹199/mo (or ₹149/mo × 6 months) to unlock all 9 storefront themes.`
                                );
                                return;
                              }
                              setStorefrontTemplate(theme.id);
                            }}
                            className={`group flex w-[264px] shrink-0 snap-start flex-col overflow-hidden rounded-xl border p-2.5 text-left transition-all sm:w-[280px] ${
                              isSelected
                                ? "border-[#111111] bg-white shadow-sm ring-2 ring-[#111111]/15"
                                : "border-slate-200 bg-white hover:border-slate-300 hover:shadow-xs"
                            }`}
                          >
                            <div className="relative mb-2.5 aspect-[16/9] w-full overflow-hidden rounded-lg border border-slate-200/80 bg-[#F4F4F5]">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                src={theme.previewImage}
                                alt={`${theme.name} storefront preview`}
                                loading="lazy"
                                className="h-full w-full object-cover object-top transition-transform duration-500 group-hover:scale-[1.03]"
                              />
                              {lockedForFree && (
                                <span className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-full bg-[#0F172A]/90 px-2 py-0.5 text-[9.5px] font-semibold text-amber-300 backdrop-blur-xs">
                                  <FontAwesomeIcon icon={faLock} className="h-2.5 w-2.5" />
                                  Studio Pro
                                </span>
                              )}
                            </div>

                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[#111111]">
                                {theme.name}
                              </span>
                              {isSelected ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-[#111111] px-2 py-0.5 text-[10px] font-medium text-white">
                                  <FontAwesomeIcon
                                    icon={faCheck}
                                    className="h-2.5 w-2.5"
                                  />
                                  Active
                                </span>
                              ) : (
                                <span className="truncate rounded-full bg-[#F4F4F5] px-2 py-0.5 text-[9.5px] font-medium text-[#52525B]">
                                  {theme.layoutBadge}
                                </span>
                              )}
                            </div>
                            <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-[#52525B]">
                              {theme.description}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}

              {/* Default Delivery Type — Radio Group */}
              <fieldset className="space-y-2.5 border-t border-slate-200/80 pt-5">
                <div className="flex items-center justify-between gap-2">
                  <legend className="text-xs font-semibold text-[#111111]">
                    Default Delivery Type
                  </legend>
                  <span className="text-[11px] text-[#52525B]">
                    Pre-selected for new products
                  </span>
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  {[
                    {
                      value: "PHYSICAL" as const,
                      label: "Deliverable",
                      hint: "Ship to buyer",
                    },
                    {
                      value: "PICKUP" as const,
                      label: "Store Pickup",
                      hint: "Collect at stall",
                    },
                    {
                      value: "BOTH" as const,
                      label: "Both",
                      hint: "Buyer chooses",
                    },
                  ].map((opt) => {
                    const checked = defaultDeliveryType === opt.value;
                    return (
                      <label
                        key={opt.value}
                        className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 transition-all ${
                          checked
                            ? "border-[#111111] bg-[#FAFAFA] ring-1 ring-[#111111]/10"
                            : "border-slate-200 bg-white hover:border-slate-300"
                        }`}
                      >
                        <input
                          type="radio"
                          name="defaultDeliveryType"
                          value={opt.value}
                          checked={checked}
                          onChange={() => {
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
                          className="h-4 w-4 shrink-0 accent-[#111111]"
                        />
                        <span className="min-w-0 leading-tight">
                          <span className="block text-xs font-semibold text-[#111111]">
                            {opt.label}
                          </span>
                          <span className="block text-[10.5px] text-[#52525B]">
                            {opt.hint}
                          </span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              {/* Section 3: Optional Storefront Details (Collapsible, open by default) */}
              <div className="border-t border-slate-200/80 pt-5">
                <button
                  type="button"
                  onClick={() => setShowOptionalSettings((prev) => !prev)}
                  className="flex w-full items-center justify-between gap-3 py-1.5 text-left transition-colors hover:opacity-80"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#111111]">
                      Optional Storefront Details
                    </p>
                    <p className="truncate text-[11px] text-[#52525B]">
                      Bio, shipping note, stall location, and social links
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-mono-tabular rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-[#52525B]">
                      {[
                        bio,
                        goals,
                        shopLocation,
                        shopMapUrl,
                        instagram,
                        website,
                      ].filter((v) => Boolean(v && v.trim())).length}
                      /6
                    </span>
                    <FontAwesomeIcon
                      icon={faChevronDown}
                      className={`h-3 w-3 text-[#52525B] transition-transform duration-200 ${
                        showOptionalSettings ? "rotate-180" : ""
                      }`}
                    />
                  </div>
                </button>

                {showOptionalSettings && (
                  <div className="mt-4 space-y-4">

                    <div>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <label className="text-xs font-medium text-[#3F3F46]">
                          Bio
                        </label>
                        <span className="font-mono-tabular text-[11px] text-[#475569]">
                          {bio.length}/500
                        </span>
                      </div>
                      <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 transition-colors focus-within:border-slate-400 focus-within:ring-2 focus-within:ring-slate-900/5">
                        <FontAwesomeIcon
                          icon={faLeaf}
                          className="mt-1 h-3.5 w-3.5 shrink-0 text-[#475569]"
                        />
                        <textarea
                          rows={2}
                          maxLength={500}
                          value={bio}
                          placeholder="Tell buyers what you craft, curate, or sell..."
                          onChange={(e) => setBio(e.target.value)}
                          className="min-w-0 flex-1 resize-none bg-transparent text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <label className="text-xs font-medium text-[#3F3F46]">
                          Shipping / Dispatch Note
                        </label>
                        <span className="font-mono-tabular text-[11px] text-[#475569]">
                          {goals.length}/300
                        </span>
                      </div>
                      <div className="flex h-10 items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 transition-colors focus-within:border-slate-400 focus-within:ring-2 focus-within:ring-slate-900/5">
                        <FontAwesomeIcon
                          icon={faTruckFast}
                          className="h-3.5 w-3.5 shrink-0 text-[#475569]"
                        />
                        <input
                          type="text"
                          maxLength={300}
                          value={goals}
                          placeholder="e.g. Ships within 24–48 hrs across India"
                          onChange={(e) => setGoals(e.target.value)}
                          className="min-w-0 flex-1 bg-transparent text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-medium text-[#3F3F46]">
                          Store / Stall Location
                        </span>
                        <button
                          type="button"
                          disabled={locatingShop}
                          onClick={async () => {
                            setLocationNotice(null);
                            setLocatingShop(true);

                            const applyCoordinates = async (
                              latRaw: number,
                              lngRaw: number,
                              fallbackLabel?: string,
                              approximate = false
                            ) => {
                              const lat = Number(latRaw.toFixed(6));
                              const lng = Number(lngRaw.toFixed(6));
                              setShopMapUrl(`https://www.google.com/maps?q=${lat},${lng}`);
                              let resolvedLabel = fallbackLabel || "";
                              if (!resolvedLabel) {
                                try {
                                  const res = await fetch(
                                    `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`,
                                    {
                                      headers: { Accept: "application/json" },
                                      signal: AbortSignal.timeout(3500),
                                    }
                                  );
                                  const data = await res.json().catch(() => null);
                                  if (data?.display_name) {
                                    resolvedLabel = String(data.display_name).slice(0, 220);
                                  }
                                } catch {
                                  // Ignore reverse-geocode timeout
                                }
                              }
                              if (resolvedLabel) {
                                setShopLocation(resolvedLabel.slice(0, 220));
                              } else if (!shopLocation.trim()) {
                                setShopLocation(`${lat}, ${lng}`);
                              }
                              setLocatingShop(false);
                              setLocationNotice({
                                tone: "ok",
                                text: approximate
                                  ? "Approximate city location filled — refine your street or stall name below if needed."
                                  : "Location detected and Google Maps pin added.",
                              });
                            };

                            const tryServerIpFallback = async () => {
                              try {
                                const res = await fetch("/api/seller/locate", {
                                  cache: "no-store",
                                  signal: AbortSignal.timeout(4500),
                                });
                                const json = await res.json().catch(() => null);
                                if (res.ok && json?.ok && json.data) {
                                  await applyCoordinates(
                                    Number(json.data.lat),
                                    Number(json.data.lng),
                                    String(json.data.label || ""),
                                    true
                                  );
                                  return true;
                                }
                              } catch {
                                // Fall through to friendly manual prompt
                              }
                              return false;
                            };

                            if (
                              typeof window === "undefined" ||
                              !window.isSecureContext ||
                              typeof navigator === "undefined" ||
                              !navigator.geolocation
                            ) {
                              const recovered = await tryServerIpFallback();
                              if (!recovered) {
                                setLocatingShop(false);
                                setLocationNotice({
                                  tone: "err",
                                  text: "Could not detect device location. Simply type your shop address or city below.",
                                });
                              }
                              return;
                            }

                            if (navigator.permissions?.query) {
                              try {
                                const perm = await navigator.permissions.query({
                                  name: "geolocation",
                                });
                                if (perm.state === "denied") {
                                  setLocatingShop(false);
                                  setLocationNotice({
                                    tone: "err",
                                    text: "Browser location permission is blocked. Allow Location in site settings or type your address below.",
                                  });
                                  return;
                                }
                              } catch {
                                // Ignore permissions API quirks
                              }
                            }

                            navigator.geolocation.getCurrentPosition(
                              (pos) => {
                                void applyCoordinates(
                                  pos.coords.latitude,
                                  pos.coords.longitude,
                                  undefined,
                                  false
                                );
                              },
                              async (err) => {
                                if (err.code !== err.PERMISSION_DENIED) {
                                  const recovered = await tryServerIpFallback();
                                  if (recovered) return;
                                }
                                setLocatingShop(false);
                                setLocationNotice({
                                  tone: "err",
                                  text:
                                    err.code === err.PERMISSION_DENIED
                                      ? "Location permission denied. Allow Location in browser site settings or type your address below."
                                      : "Device GPS timed out — simply type your city or shop address below (Maps link is created automatically).",
                                });
                              },
                              {
                                enableHighAccuracy: false,
                                timeout: 4500,
                                maximumAge: 600000,
                              }
                            );
                          }}
                          className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-[11px] font-medium text-[#111111] transition-colors hover:bg-slate-50 disabled:opacity-50"
                        >
                          <FontAwesomeIcon
                            icon={faLocationDot}
                            className="h-3 w-3 text-[#52525B]"
                          />
                          {locatingShop ? "Locating..." : "Use My Location"}
                        </button>
                      </div>
                      {locationNotice && (
                        <p
                          className={`text-[11px] ${
                            locationNotice.tone === "ok"
                              ? "text-emerald-700"
                              : "text-red-600"
                          }`}
                        >
                          {locationNotice.text}
                        </p>
                      )}

                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div className="min-w-0">
                          <div className="mb-1.5 flex items-center justify-between gap-2">
                            <label className="text-xs font-medium text-[#3F3F46]">
                              Shop / Stall Address
                            </label>
                            <span className="font-mono-tabular text-[11px] text-[#475569]">
                              {shopLocation.length}/220
                            </span>
                          </div>
                          <div className="flex h-10 items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 transition-colors focus-within:border-slate-400 focus-within:ring-2 focus-within:ring-slate-900/5">
                            <FontAwesomeIcon
                              icon={faLocationDot}
                              className="h-3.5 w-3.5 shrink-0 text-[#475569]"
                            />
                            <input
                              type="text"
                              maxLength={220}
                              value={shopLocation}
                              placeholder="Indiranagar, Bengaluru"
                              onChange={(e) => setShopLocation(e.target.value)}
                              className="min-w-0 flex-1 bg-transparent text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none"
                            />
                          </div>
                        </div>

                        <div className="min-w-0">
                          {(() => {
                            const normalizedPreview = shopMapUrl.trim()
                              ? normalizeGoogleMapsInput(shopMapUrl)
                              : "";
                            const mapInputValid =
                              !normalizedPreview || isValidGoogleMapsUrl(normalizedPreview);
                            return (
                              <>
                                <div className="mb-1.5 flex items-center justify-between gap-2">
                                  <label className="text-xs font-medium text-[#3F3F46]">
                                    Google Maps Link{" "}
                                    <span className="font-normal text-[#64748B]">
                                      (Optional)
                                    </span>
                                  </label>
                                  {shopMapUrl.trim() && (
                                    <span
                                      className={`text-[11px] font-semibold ${
                                        mapInputValid
                                          ? "text-emerald-700"
                                          : "text-red-600"
                                      }`}
                                    >
                                      {mapInputValid
                                        ? isValidGoogleMapsUrl(shopMapUrl)
                                          ? "✓ Valid Maps URL"
                                          : "✓ Auto-linked to Maps"
                                        : "Use a place name or Google Maps URL"}
                                    </span>
                                  )}
                                </div>
                                <div
                                  className={`flex h-10 items-center gap-2.5 rounded-xl border bg-white px-3 transition-colors focus-within:ring-2 ${
                                    shopMapUrl.trim() && !mapInputValid
                                      ? "border-red-300 focus-within:border-red-500 focus-within:ring-red-500/15"
                                      : "border-slate-200 focus-within:border-[#0F172A] focus-within:ring-[#0F172A]/10"
                                  }`}
                                >
                                  <FontAwesomeIcon
                                    icon={faLink}
                                    className="h-3.5 w-3.5 shrink-0 text-[#475569]"
                                  />
                                  <input
                                    type="text"
                                    maxLength={300}
                                    value={shopMapUrl}
                                    onChange={(e) => setShopMapUrl(e.target.value)}
                                    onBlur={() => {
                                      const raw = shopMapUrl.trim();
                                      if (!raw) return;
                                      if (!shopLocation.trim() && isPlainLocationText(raw)) {
                                        setShopLocation(raw.slice(0, 220));
                                      }
                                      const normalized = normalizeGoogleMapsInput(raw);
                                      if (isValidGoogleMapsUrl(normalized)) {
                                        setShopMapUrl(normalized);
                                      }
                                    }}
                                    placeholder="Paste Maps link or type area name"
                                    className="min-w-0 flex-1 bg-transparent text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none"
                                  />
                                </div>
                              </>
                            );
                          })()}
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div className="min-w-0">
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <label className="text-xs font-medium text-[#3F3F46]">
                            Instagram URL / Handle
                          </label>
                          {instagram.trim() && !isValidInstagramInput(instagram) && (
                            <span className="text-[11px] font-semibold text-red-600">
                              Invalid handle/URL
                            </span>
                          )}
                        </div>
                        <div className="flex h-10 items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 transition-colors focus-within:border-slate-400 focus-within:ring-2 focus-within:ring-slate-900/5">
                          <FontAwesomeIcon
                            icon={faInstagram}
                            className="h-3.5 w-3.5 shrink-0 text-[#475569]"
                          />
                          <input
                            type="text"
                            maxLength={160}
                            value={instagram}
                            onChange={(e) => setInstagram(e.target.value)}
                            placeholder="@yourstore or instagram.com/..."
                            className="min-w-0 flex-1 bg-transparent text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div className="min-w-0">
                        <div className="mb-1.5 flex items-center justify-between gap-2">
                          <label className="text-xs font-medium text-[#3F3F46]">
                            Website / Portfolio
                          </label>
                          {website.trim() && !isValidHttpUrl(website) && (
                            <span className="text-[11px] font-semibold text-red-600">
                              Start with https://
                            </span>
                          )}
                        </div>
                        <div className="flex h-10 items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 transition-colors focus-within:border-slate-400 focus-within:ring-2 focus-within:ring-slate-900/5">
                          <FontAwesomeIcon
                            icon={faGlobe}
                            className="h-3.5 w-3.5 shrink-0 text-[#475569]"
                          />
                          <input
                            type="url"
                            maxLength={200}
                            value={website}
                            onChange={(e) => setWebsite(e.target.value)}
                            placeholder="https://..."
                            className="min-w-0 flex-1 bg-transparent text-sm text-[#0F172A] placeholder:text-slate-400 focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
              </>
              )}

              {onboardingMode && onboardingStep >= 3 && (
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
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
                    bannerMsg.tone === "ok"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-900"
                      : "border-red-200 bg-red-50 text-red-900"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2 font-medium">
                    {bannerMsg.tone === "ok" && (
                      <FontAwesomeIcon
                        icon={faCircleCheck}
                        className="h-3.5 w-3.5 shrink-0 text-emerald-600"
                      />
                    )}
                    <span className="truncate">{bannerMsg.text}</span>
                  </span>
                  {bannerMsg.tone === "ok" && profile?.slug && (
                    <Link
                      href={`/gloombook/${profile.slug}`}
                      target="_blank"
                      className="inline-flex shrink-0 items-center gap-1 font-medium text-emerald-800 underline underline-offset-2 hover:text-emerald-950"
                    >
                      View store
                      <FontAwesomeIcon
                        icon={faArrowUpRightFromSquare}
                        className="h-2.5 w-2.5"
                      />
                    </Link>
                  )}
                </div>
              )}

              {onboardingMode ? (
                <div className="w-full">
                  {onboardingStep === 2 ? (
                    <button
                      type="button"
                      onClick={handleAdvanceFromStudioSetup}
                      className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#111111] px-5 text-sm font-medium text-white transition-all hover:bg-black active:scale-[0.99]"
                    >
                      Continue to Payments →
                    </button>
                  ) : (
                    <button
                      type="submit"
                      disabled={savingProfile || uploadingQr || uploadingLogo}
                      className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#111111] px-5 text-sm font-medium text-white transition-all hover:bg-black active:scale-[0.99] disabled:opacity-50"
                    >
                      {savingProfile ? (
                        <FontAwesomeIcon icon={faCircleNotch} className="h-4 w-4 animate-spin" />
                      ) : (
                        <FontAwesomeIcon icon={faFloppyDisk} className="h-4 w-4" />
                      )}
                      Save Payments &amp; Continue →
                    </button>
                  )}
                </div>
              ) : (
                <button
                  type="submit"
                  disabled={savingProfile || uploadingQr || uploadingLogo}
                  className={`flex h-10 w-full items-center justify-center gap-2 rounded-xl px-5 text-sm font-semibold text-white shadow-xs transition-all active:scale-[0.99] disabled:opacity-50 ${
                    justSavedSettings
                      ? "bg-[#1E8E3E] hover:bg-[#137333]"
                      : "bg-[#1A73E8] hover:bg-[#1557B0]"
                  }`}
                >
                  {savingProfile ? (
                    <FontAwesomeIcon
                      icon={faCircleNotch}
                      className="h-4 w-4 animate-spin"
                    />
                  ) : justSavedSettings ? (
                    <FontAwesomeIcon
                      icon={faCheck}
                      className="h-4 w-4"
                    />
                  ) : (
                    <FontAwesomeIcon
                      icon={faFloppyDisk}
                      className="h-4 w-4"
                    />
                  )}
                  {savingProfile
                    ? "Saving..."
                    : justSavedSettings
                      ? "Saved"
                      : "Save Storefront Settings"}
                </button>
              )}
            </form>
            )}

            {/* Right Column (Store Settings) / Onboarding Step 4: Storefront QR & Telegram Bot */}
            {((onboardingMode && onboardingStep === 4) || !onboardingMode) && (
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

                {onboardingMode && onboardingStep === 4 && profile && (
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
                  className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs"
                >
                <div className="relative flex flex-col items-center justify-center bg-[#E4F7FB]/65 px-5 pt-6 pb-4 text-center">
                  {onboardingMode && onboardingStep === 4 && (
                    <button
                      type="button"
                      aria-label="Back to payments"
                      onClick={() => setOnboardingStep(3)}
                      className="absolute left-4 top-4 p-1 text-[#475569] transition-colors hover:text-[#0F172A]"
                    >
                      <FontAwesomeIcon icon={faArrowLeft} className="h-4 w-4" />
                    </button>
                  )}
                  {telegramConnected && (
                    <span className="absolute right-4 top-4 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-600/20">
                      Linked
                    </span>
                  )}
                  <FontAwesomeIcon
                    icon={faTelegram}
                    className="h-16 w-16 text-[#229ED9] sm:h-20 sm:w-20"
                  />
                  <h2 className="font-display-brief mt-3 text-base font-bold text-[#0F172A]">
                    {telegramConnected ? "Telegram Connected" : "Connect Telegram Bot"}
                  </h2>
                  <p className="mt-1 text-xs text-[#475569]">
                    {telegramConnected
                      ? "Order alerts, /stock & daily analytics"
                      : "1-tap order alerts, /stock & monthly income"}
                  </p>
                </div>

                <div className="space-y-3 px-5 pb-5 pt-1">
                  {!telegramConnected && !generatedTgLink && (
                    <ol className="space-y-2.5 rounded-xl border border-slate-200/80 bg-[#F8FAFC] p-3.5 text-left text-xs text-[#334155]">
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
                          ? "cursor-not-allowed border border-slate-200 bg-slate-100 text-[#475569]"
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

                      <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-[#F8FAFC]">
                        <button
                          type="button"
                          onClick={() => setShowTgSettings((prev) => !prev)}
                          className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-semibold text-[#0F172A] transition-colors hover:bg-slate-100/80"
                        >
                          <span>Configure Alerts &amp; Commands</span>
                          <FontAwesomeIcon
                            icon={faChevronDown}
                            className={`h-3 w-3 text-[#334155] transition-transform duration-200 ${
                              showTgSettings ? "rotate-180" : ""
                            }`}
                          />
                        </button>

                        {showTgSettings && (
                          <div className="space-y-2 border-t border-slate-200/80 bg-white p-3.5 text-xs">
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
                                  className="flex w-full items-center justify-between gap-3 rounded-lg px-1.5 py-1.5 text-left transition-colors hover:bg-slate-50"
                                >
                                  <span className="font-medium text-[#1E293B]">
                                    {item.label}
                                  </span>
                                  <span
                                    className={`inline-flex h-5 w-9 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                                      enabled ? "bg-[#229ED9]" : "bg-slate-300"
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

                            <div className="flex flex-wrap items-center gap-1.5 border-t border-slate-200/80 pt-2.5 text-[11px] text-[#475569]">
                              <span className="font-medium">Console:</span>
                              {(
                                [
                                  { cmd: "/start", hint: "Open interactive menu" },
                                  { cmd: "/exit", hint: "Close session" },
                                ] as const
                              ).map((item) => (
                                <span
                                  key={item.cmd}
                                  className="inline-flex items-center gap-1 rounded-md bg-[#F1F5F9] px-2 py-0.5 text-[10.5px] text-[#334155]"
                                >
                                  <code className="font-mono font-semibold text-[#0F172A]">
                                    {item.cmd}
                                  </code>
                                  <span>· {item.hint}</span>
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    </>
                  )}
                </div>
              </div>

              {onboardingMode && onboardingStep === 4 && (
                <div>
                  <button
                    type="button"
                    onClick={handleLaunchStudio}
                    className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-5 text-sm font-medium text-white shadow-xs transition-all hover:bg-[#1E293B] active:scale-[0.99]"
                  >
                    <span>Launch My Studio</span>
                    <span aria-hidden="true">✦</span>
                  </button>
                </div>
              )}
              </div>
            )}
          </div>
        )}

        {/* ===================================================================
            STEP 5: SETUP COMPLETE CELEBRATION VIEW
            =================================================================== */}
        {onboardingMode && onboardingStep === 5 && profile && (
          <div className="mx-auto max-w-lg py-10">
            <div className="animate-fade-up relative overflow-hidden rounded-3xl border border-emerald-200/90 bg-white p-6 text-center shadow-lg shadow-emerald-900/[0.04] sm:p-8">
              <div className="pointer-events-none absolute inset-x-0 top-8 mx-auto flex max-w-xs justify-between px-8 text-lg" aria-hidden="true">
                <span className="animate-bounce text-amber-400">✦</span>
                <span className="animate-pulse text-emerald-500">✦</span>
                <span className="animate-bounce text-sky-400">✦</span>
              </div>
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-50 ring-8 ring-emerald-50/70">
                <FontAwesomeIcon
                  icon={faCircleCheck}
                  className="h-8 w-8 text-emerald-600"
                />
              </div>

              <span className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                Studio launched
              </span>
              <h2 className="font-display-brief mt-2 text-2xl font-bold text-[#0F172A] sm:text-3xl">
                {profile.businessName} is ready to sell
              </h2>
              <p className="mt-1.5 text-sm text-[#475569]">
                Your storefront is live. Taking you to Seller Studio in a moment.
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
                  className="flex h-10 items-center justify-center gap-2 rounded-xl bg-[#111111] px-4 text-sm font-medium text-white shadow-xs transition-all hover:bg-black"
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
      <LogoCropModal
        file={pendingLogoFile}
        uploading={uploadingLogo}
        onCancel={() => {
          if (!uploadingLogo) setPendingLogoFile(null);
        }}
        onApply={handleUploadCroppedLogo}
      />
      <StudioProUpgradeModal
        open={upgradeModalOpen}
        onClose={() => setUpgradeModalOpen(false)}
        profile={profile}
        reasonHint={upgradeReasonHint}
      />
    </div>
  );
}
