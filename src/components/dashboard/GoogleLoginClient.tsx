"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowLeft,
  faCircleNotch,
  faStore,
} from "@fortawesome/free-solid-svg-icons";
import {
  GoogleColorLogo,
  TopAmbientAurora,
} from "@/components/ui/BrandIcons";
import { HeroWatercolorDiffusion } from "@/components/ui/HeroWatercolorDiffusion";
import {
  isFirebaseClientConfigured,
  signInWithGooglePopup,
} from "@/lib/firebase/client";

const CURRENT_CONSENT_POLICY_VERSION = "2026-12-v1";

export function GoogleLoginClient() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [consentAccepted, setConsentAccepted] = useState(false);
  const configured = isFirebaseClientConfigured();

  async function handleGoogleLogin() {
    if (!consentAccepted) {
      setError(
        "Please agree to the Privacy Policy and Terms of Service before continuing."
      );
      return;
    }

    setError(null);
    setLoading(true);

    try {
      const { idToken } = await signInWithGooglePopup();

      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          idToken,
          consentAccepted,
          consentPolicyVersion: CURRENT_CONSENT_POLICY_VERSION,
        }),
      });

      const json = await res.json();
      if (!res.ok || !json.ok) {
        throw new Error(
          json?.error?.message || "Failed to establish seller session."
        );
      }

      router.push("/dashboard");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Google Sign-In was cancelled or failed."
      );
      setLoading(false);
    }
  }

  return (
    <main className="relative isolate flex min-h-screen items-center justify-center overflow-hidden bg-white px-5 py-12 text-[#0F172A]">
      <TopAmbientAurora />
      <HeroWatercolorDiffusion />

      <div className="animate-fade-up relative z-10 w-full max-w-md overflow-hidden rounded-2xl border border-slate-200/90 bg-white/92 shadow-xl shadow-slate-900/[0.06] backdrop-blur-md">
        <div className="group border-b border-slate-200/80 bg-[#FAFAFC]/75 px-7 py-6">
          <div className="mb-4 flex items-center justify-between">
            <Link
              href="/"
              aria-label="Back to home"
              className="-ml-1 inline-flex p-1 text-[#475569] transition-colors hover:text-[#0F172A]"
            >
              <FontAwesomeIcon icon={faArrowLeft} className="h-4 w-4" />
            </Link>
            <FontAwesomeIcon
              icon={faStore}
              className="h-4 w-4 text-[#0F172A] transition-transform duration-300 group-hover:scale-110"
            />
          </div>

          <h1 className="font-display-brief text-2xl font-bold text-[#0F172A] sm:text-3xl">
            Sign in to Gloombook
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#475569]">
            Launch your zero-commission storefront and link your Telegram
            back-office in under two minutes.
          </p>
        </div>

        <div className="space-y-5 p-7">
          {!configured && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-950">
              <strong>Firebase Client Keys Needed:</strong> Add{" "}
              <code>NEXT_PUBLIC_FIREBASE_API_KEY</code>,{" "}
              <code>NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN</code>, and{" "}
              <code>NEXT_PUBLIC_FIREBASE_PROJECT_ID</code> to{" "}
              <code>.env.local</code>.
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
              {error}
            </div>
          )}

          {/* Explicit Privacy Policy & Terms Consent (recorded in Firestore on sign-in) */}
          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200/80 bg-[#FAFAFC] p-3 text-xs leading-relaxed text-[#475569] transition-colors hover:border-slate-300">
            <input
              type="checkbox"
              checked={consentAccepted}
              onChange={(e) => {
                setConsentAccepted(e.target.checked);
                if (e.target.checked) setError(null);
              }}
              className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-[#0F172A]"
            />
            <span>
              I agree to the Gloombook{" "}
              <Link
                href="/terms"
                target="_blank"
                className="font-semibold text-[#0F172A] underline underline-offset-2 hover:opacity-80"
              >
                Terms of Service
              </Link>{" "}
              and{" "}
              <Link
                href="/privacy"
                target="_blank"
                className="font-semibold text-[#0F172A] underline underline-offset-2 hover:opacity-80"
              >
                Privacy Policy
              </Link>
              .
            </span>
          </label>

          {/* Standard Slim Google Sign-In Button with Official 4-Color Google Emblem */}
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={loading || !configured}
            className="group flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-slate-300/90 bg-white px-5 text-sm font-medium text-[#0F172A] shadow-xs transition-all hover:border-slate-400 hover:bg-[#F8FAFC] hover:shadow-sm active:scale-[0.99] disabled:opacity-50"
          >
            {loading ? (
              <>
                <FontAwesomeIcon
                  icon={faCircleNotch}
                  className="h-4 w-4 animate-spin text-[#0F172A]"
                />
                <span>Verifying Google Account...</span>
              </>
            ) : (
              <>
                <GoogleColorLogo className="h-4 w-4 transition-transform duration-300 group-hover:scale-110" />
                <span>Continue with Google</span>
              </>
            )}
          </button>
        </div>
      </div>
    </main>
  );
}
