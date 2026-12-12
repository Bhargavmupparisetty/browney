"use client";

import { useEffect, useState } from "react";
import { Bell, BellRing, Loader2 } from "lucide-react";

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

export function PushSubscribeButton({
  sellerId,
  businessName,
  iconOnly = false,
}: {
  sellerId: string;
  businessName: string;
  iconOnly?: boolean;
}) {
  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "";
  const [supported, setSupported] = useState(false);
  const [subscribed, setSubscribed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  useEffect(() => {
    const canPush =
      typeof window !== "undefined" &&
      "serviceWorker" in navigator &&
      "PushManager" in window &&
      "Notification" in window &&
      Boolean(vapidPublicKey);

    setSupported(canPush);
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
  }, [vapidPublicKey]);

  async function handleToggleSubscribe() {
    if (!supported) {
      setNote("Open in Chrome/Safari to enable drop alerts.");
      return;
    }

    setBusy(true);
    setNote(null);

    try {
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;

      if (subscribed) {
        const existing = await reg.pushManager.getSubscription();
        if (existing) {
          await fetch("/api/push/subscribe", {
            method: "DELETE",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              sellerId,
              endpoint: existing.endpoint,
            }),
          });
          await existing.unsubscribe();
        }
        setSubscribed(false);
        setNote("Drop alerts turned off.");
        return;
      }

      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setNote("Notification permission blocked in browser settings.");
        return;
      }

      let subscription = await reg.pushManager.getSubscription();
      if (!subscription) {
        subscription = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        });
      }

      const jsonSub = subscription.toJSON();
      if (!jsonSub.endpoint || !jsonSub.keys?.p256dh || !jsonSub.keys?.auth) {
        throw new Error("Could not read browser push subscription keys.");
      }

      const res = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sellerId,
          subscription: {
            endpoint: jsonSub.endpoint,
            keys: {
              p256dh: jsonSub.keys.p256dh,
              auth: jsonSub.keys.auth,
            },
          },
        }),
      });
      const resJson = await res.json();
      if (!res.ok || !resJson.ok) {
        throw new Error(resJson?.error?.message || "Could not subscribe.");
      }

      setSubscribed(true);
      setNote(`You'll get alerts when ${businessName} adds new items.`);
    } catch (err) {
      setNote(
        err instanceof Error ? err.message : "Could not enable push alerts."
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        onClick={handleToggleSubscribe}
        disabled={busy}
        title={subscribed ? "Drop Alerts On" : "Notify New Drops"}
        aria-label={subscribed ? "Drop Alerts On" : "Notify New Drops"}
        className={`inline-flex items-center justify-center gap-1.5 border text-xs font-medium shadow-2xs transition-colors ${
          iconOnly ? "h-8 w-8 rounded-full" : "rounded-xl px-3.5 py-2"
        } ${
          subscribed
            ? "border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100"
            : "border-slate-200/80 bg-white text-[#0F172A] hover:bg-slate-50"
        } disabled:opacity-60`}
      >
        {busy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : subscribed ? (
          <BellRing className="h-3.5 w-3.5 text-emerald-600" />
        ) : (
          <Bell className="h-3.5 w-3.5" />
        )}
        {!iconOnly && (
          <span>{subscribed ? "Drop Alerts On" : "Notify New Drops"}</span>
        )}
      </button>
      {note && !iconOnly && <p className="text-[11px] text-[#64748B]">{note}</p>}
    </div>
  );
}
