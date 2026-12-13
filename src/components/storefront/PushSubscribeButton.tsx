"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Loader2, X } from "lucide-react";

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

interface StoredLocalSub {
  name: string;
  email: string;
  phone?: string;
}

export function PushSubscribeButton({
  sellerId,
  businessName,
  buyerUser = null,
  className,
  fullWidth = false,
}: {
  sellerId: string;
  businessName: string;
  buyerUser?: { name: string; email: string } | null;
  className?: string;
  fullWidth?: boolean;
}) {
  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "";
  const storageKey = `gb:studio_sub:v1:${sellerId}`;

  const [mounted, setMounted] = useState(false);
  const [pushSupported, setPushSupported] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [savedSub, setSavedSub] = useState<StoredLocalSub | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
    const canPush =
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window &&
      Boolean(vapidPublicKey);
    setPushSupported(canPush);

    try {
      const raw = window.localStorage.getItem(storageKey);
      if (raw) {
        const parsed = JSON.parse(raw) as StoredLocalSub;
        if (parsed?.email) {
          setSavedSub(parsed);
          setSubscribed(true);
        }
      }
    } catch {
      // Ignore localStorage errors
    }

    if (!canPush) return;
    let cancelled = false;
    navigator.serviceWorker
      .getRegistration("/sw.js")
      .then((reg) => reg?.pushManager.getSubscription())
      .then((sub) => {
        if (!cancelled && sub) {
          setSubscribed(true);
        }
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [vapidPublicKey, storageKey]);

  function openSubscribeModal() {
    setErrMsg(null);
    setName(savedSub?.name || buyerUser?.name || "");
    setEmail(savedSub?.email || buyerUser?.email || "");
    setPhone(savedSub?.phone || "");
    setModalOpen(true);
  }

  async function handleSubmitSubscribe(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.replace(/\D/g, "").slice(-10);

    if (cleanName.length < 2) {
      setErrMsg("Please enter your name.");
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrMsg("Please enter a valid email address.");
      return;
    }
    if (phone.trim() && !/^[6-9]\d{9}$/.test(cleanPhone)) {
      setErrMsg("Enter a valid 10-digit Indian mobile number or leave blank.");
      return;
    }

    setBusy(true);
    setErrMsg(null);

    try {
      let pushPayload:
        | {
            endpoint: string;
            keys: { p256dh: string; auth: string };
          }
        | undefined;

      if (pushSupported) {
        try {
          const permission =
            Notification.permission === "granted"
              ? "granted"
              : Notification.permission === "default"
                ? await Notification.requestPermission()
                : "denied";

          if (permission === "granted") {
            const reg = await navigator.serviceWorker.register("/sw.js");
            await navigator.serviceWorker.ready;
            let subscription = await reg.pushManager.getSubscription();
            if (!subscription) {
              subscription = await reg.pushManager.subscribe({
                userVisibleOnly: true,
                applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
              });
            }
            const jsonSub = subscription.toJSON();
            if (jsonSub.endpoint && jsonSub.keys?.p256dh && jsonSub.keys?.auth) {
              pushPayload = {
                endpoint: jsonSub.endpoint,
                keys: {
                  p256dh: jsonSub.keys.p256dh,
                  auth: jsonSub.keys.auth,
                },
              };
            }
          }
        } catch {
          // Non-fatal: still subscribe via Name & Email even if browser push is declined/unavailable
        }
      }

      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sellerId,
          name: cleanName,
          email: cleanEmail,
          phone: cleanPhone || "",
          ...(pushPayload ? { subscription: pushPayload } : {}),
        }),
      });
      const resJson = await res.json();
      if (!res.ok || !resJson.ok) {
        throw new Error(resJson?.error?.message || "Could not subscribe.");
      }

      const nextSaved: StoredLocalSub = {
        name: cleanName,
        email: cleanEmail,
        ...(cleanPhone ? { phone: cleanPhone } : {}),
      };
      setSavedSub(nextSaved);
      setSubscribed(true);
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(nextSaved));
      } catch {
        // Ignore storage restrictions
      }
      setModalOpen(false);
    } catch (err) {
      setErrMsg(err instanceof Error ? err.message : "Could not subscribe.");
    } finally {
      setBusy(false);
    }
  }

  async function handleUnsubscribe() {
    setBusy(true);
    setErrMsg(null);
    try {
      let endpoint: string | undefined;
      if (pushSupported) {
        const reg = await navigator.serviceWorker.getRegistration("/sw.js");
        const existing = await reg?.pushManager.getSubscription();
        if (existing) {
          endpoint = existing.endpoint;
          await existing.unsubscribe().catch(() => undefined);
        }
      }

      await fetch("/api/push/subscribe", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sellerId,
          ...(savedSub?.email ? { email: savedSub.email } : {}),
          ...(endpoint ? { endpoint } : {}),
        }),
      });

      setSubscribed(false);
      setSavedSub(null);
      try {
        window.localStorage.removeItem(storageKey);
      } catch {
        // Ignore
      }
      setModalOpen(false);
    } catch {
      setErrMsg("Could not unsubscribe right now.");
    } finally {
      setBusy(false);
    }
  }

  const defaultButtonClass = subscribed
    ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
    : "border-slate-200/90 bg-white text-[#0F172A] hover:bg-slate-50";

  return (
    <>
      <button
        type="button"
        onClick={openSubscribeModal}
        className={
          className ||
          `inline-flex h-8 ${
            fullWidth ? "w-full" : ""
          } shrink-0 items-center justify-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold shadow-2xs transition-colors ${defaultButtonClass}`
        }
      >
        {subscribed ? (
          <>
            <Check className="h-3.5 w-3.5 text-emerald-600" />
            <span>Subscribed</span>
          </>
        ) : (
          <span>Subscribe</span>
        )}
      </button>

      {mounted &&
        modalOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/45 p-0 backdrop-blur-xs sm:items-center sm:p-4"
            onClick={() => !busy && setModalOpen(false)}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label={`Subscribe to ${businessName}`}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md overflow-hidden rounded-t-2xl border border-slate-200/90 bg-white text-[#0F172A] shadow-2xl sm:rounded-2xl"
            >
              <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 px-6 py-4">
                <div>
                  <p className="text-[11px] font-semibold tracking-wider text-emerald-700 uppercase">
                    Studio Updates
                  </p>
                  <h3 className="font-display-brief mt-0.5 text-lg font-bold text-[#0F172A]">
                    {subscribed
                      ? `Subscribed to ${businessName}`
                      : `Subscribe to ${businessName}`}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#64748B]">
                    Be the first to hear about new drops, restocks, and studio releases.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setModalOpen(false)}
                  aria-label="Close subscribe dialog"
                  className="shrink-0 p-1 text-[#64748B] transition-colors hover:text-[#0F172A]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSubmitSubscribe} className="space-y-4 p-6">
                {errMsg && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
                    {errMsg}
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334155]">
                    Your Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Aarav Sharma"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#0F172A] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334155]">
                    Email Address <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    maxLength={160}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#0F172A] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#334155]">
                    Phone / WhatsApp{" "}
                    <span className="font-normal text-[#64748B]">(Optional)</span>
                  </label>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={phone}
                    onChange={(e) =>
                      setPhone(e.target.value.replace(/\D/g, "").slice(0, 10))
                    }
                    placeholder="10-digit mobile number"
                    className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-[#0F172A] placeholder:text-slate-400 focus:border-[#0F172A] focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-2.5 pt-1">
                  {subscribed && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleUnsubscribe}
                      className="h-10 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-red-600 transition hover:bg-red-50 disabled:opacity-50"
                    >
                      Unsubscribe
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={busy}
                    className="flex h-10 flex-1 items-center justify-center gap-2 rounded-xl bg-[#0F172A] px-5 text-xs font-semibold text-white transition hover:bg-[#1E293B] disabled:opacity-60"
                  >
                    {busy ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Saving...</span>
                      </>
                    ) : subscribed ? (
                      <span>Update Details</span>
                    ) : (
                      <span>Subscribe to Studio</span>
                    )}
                  </button>
                </div>
              </form>
            </div>
          </div>,
          document.body
        )}
    </>
  );
}
