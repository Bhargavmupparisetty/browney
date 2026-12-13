"use client";

import type React from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faCircleCheck,
  faCircleNotch,
  faFloppyDisk,
  faPhone,
  faUser,
} from "@fortawesome/free-solid-svg-icons";
import { INDIAN_PHONE_REGEX } from "@/config/constants";
import type { UserProfile } from "@/types/domain";

export interface UserProfileSectionProps {
  sellerEmail: string;
  sellerPicture?: string | null;
  userProfile: UserProfile;
  profileName: string;
  setProfileName: (v: string) => void;
  profilePhone: string;
  setProfilePhone: (v: string) => void;
  userProfileFeedback: { tone: "ok" | "err"; text: string } | null;
  savingUserProfile: boolean;
  handleSaveUserProfile: (e: React.FormEvent) => Promise<void>;
  onboardingMode: boolean;
  onboardingStep: 1 | 2 | 3 | 4 | 5;
  setOnboardingStep: (step: 1 | 2 | 3 | 4 | 5) => void;
}

export function UserProfileSection({
  sellerEmail,
  sellerPicture,
  userProfile,
  profileName,
  setProfileName,
  profilePhone,
  setProfilePhone,
  userProfileFeedback,
  savingUserProfile,
  handleSaveUserProfile,
  onboardingMode,
  onboardingStep,
  setOnboardingStep,
}: UserProfileSectionProps) {
  return (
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
              <span className="truncate text-xs text-[#475569]">
                {userProfile.primaryEmail || sellerEmail}
              </span>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-medium text-emerald-700">
                <FontAwesomeIcon icon={faCircleCheck} className="h-2.5 w-2.5" />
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
              <span className="font-mono-tabular text-[11px] text-[#475569]">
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
              <span className="tabular-nums flex h-full shrink-0 items-center gap-1.5 border-r border-slate-200 bg-[#F1F5F9] px-2.5 text-xs font-medium text-[#334155]">
                <FontAwesomeIcon icon={faPhone} className="h-3 w-3 shrink-0 text-[#475569]" />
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
            <p className="mt-1.5 text-[11px] text-[#475569]">
              Account owner details stay private and separate from your public
              storefront settings.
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
  );
}
