"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowLeft,
  faCircleNotch,
  faLock,
  faQrcode,
  faStore,
} from "@fortawesome/free-solid-svg-icons";
import { faTelegram } from "@fortawesome/free-brands-svg-icons";
import {
  GoogleColorLogo,
  TopAmbientAurora,
} from "@/components/ui/BrandIcons";
import {
  isFirebaseClientConfigured,
  signInWithGooglePopup,
} from "@/lib/firebase/client";

export function GoogleLoginClient() {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const configured = isFirebaseClientConfigured();

  async function handleGoogleLogin() {
    setError(null);
    setLoading(true);

    try {
      const { idToken } = await signInWithGooglePopup();

      const res = await fetch("/api/auth/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ idToken }),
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

      <div className="animate-fade-up w-full max-w-md overflow-hidden rounded-2xl border border-slate-200/90 bg-white/95 shadow-xl shadow-slate-900/[0.05] backdrop-blur-sm">
        <div className="group border-b border-slate-200/80 bg-[#FAFAFC]/80 px-7 py-6">
          <FontAwesomeIcon
            icon={faStore}
            className="mb-3 h-5 w-5 origin-left text-[#0F172A] transition-transform duration-300 group-hover:scale-125"
          />
          <h1 className="font-display-brief text-3xl font-bold text-[#0F172A]">
            Sign in to Gloombook
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#475569]">
            Launch your zero-commission storefront and link your Telegram back-office
            in under two minutes.
          </p>
        </div>

        <div className="space-y-5 p-7">
          {!configured && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs leading-relaxed text-amber-950">
              <strong>Firebase Client Keys Needed:</strong> Add{" "}
              <code>NEXT_PUBLIC_FIREBASE_API_KEY</code>,{" "}
              <code>NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN</code>, and{" "}
              <code>NEXT_PUBLIC_FIREBASE_PROJECT_ID</code> to <code>.env.local</code>.
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
              {error}
            </div>
          )}

          {/* Standard Slim Google Sign-In Button with Official 4-Color Google Emblem */}
          <button
            type="button"
            onClick={handleGoogleLogin}
            disabled={loading || !configured}
            className="group flex h-10 w-full items-center justify-center gap-2.5 rounded-lg border border-slate-300/90 bg-white px-5 text-sm font-medium text-[#0F172A] shadow-xs transition-all hover:border-slate-400 hover:bg-[#F8FAFC] hover:shadow-sm active:scale-[0.99] disabled:opacity-50"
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

          {/* Clear Workspace Properties Included (Open Scaling Icons) */}
          <div className="grid grid-cols-3 gap-2 pt-1 text-center text-[11px] font-medium text-[#475569]">
            <div className="group rounded-xl bg-[#F8FAFC] px-2 py-2.5 ring-1 ring-slate-200/70 transition-colors hover:bg-white">
              <FontAwesomeIcon
                icon={faQrcode}
                className="mx-auto mb-1 block h-4 w-4 text-emerald-600 transition-transform duration-300 group-hover:scale-125"
              />
              0% UPI QR
            </div>
            <div className="group rounded-xl bg-[#F8FAFC] px-2 py-2.5 ring-1 ring-slate-200/70 transition-colors hover:bg-white">
              <FontAwesomeIcon
                icon={faTelegram}
                className="mx-auto mb-1 block h-4 w-4 text-[#229ED9] transition-transform duration-300 group-hover:scale-125"
              />
              Telegram OS
            </div>
            <div className="group rounded-xl bg-[#F8FAFC] px-2 py-2.5 ring-1 ring-slate-200/70 transition-colors hover:bg-white">
              <FontAwesomeIcon
                icon={faLock}
                className="mx-auto mb-1 block h-4 w-4 text-indigo-600 transition-transform duration-300 group-hover:scale-125"
              />
              Isolated Data
            </div>
          </div>

          <div className="border-t border-slate-200/80 pt-4">
            <Link
              href="/"
              className="group inline-flex h-9 items-center gap-2 rounded-lg bg-[#F5F5F7] px-3.5 text-xs font-medium text-[#0F172A] transition-colors hover:bg-[#E8E8ED]"
            >
              <FontAwesomeIcon
                icon={faArrowLeft}
                className="h-3 w-3 transition-transform duration-200 group-hover:-translate-x-0.5"
              />
              <span>Back to Home</span>
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
