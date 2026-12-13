/**
 * Asia/Kolkata (IST, UTC+05:30) Timezone Utilities & Live Seller Presence Formatter.
 * Ensures orders placed between 12:00 AM and 5:30 AM IST are never misbucketed into UTC yesterday/last month.
 */

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

export interface IstPeriodBounds {
  todayStartIso: string;
  monthStartIso: string;
  prevMonthStartIso: string;
  currentHourIst: number;
  yearMonthKeyIst: string;
  monthLabelIst: string;
  prevYearMonthKeyIst: string;
  prevMonthLabelIst: string;
  isLastDayOfMonthIst: boolean;
}

/**
 * Computes exact UTC ISO boundaries corresponding to 00:00:00 IST today,
 * 1st of current month IST, 1st of previous month IST, and whether today is
 * the final calendar day of the month in `Asia/Kolkata` (works for 28/29/30/31-day months).
 */
export function getIstPeriodBounds(now: Date = new Date()): IstPeriodBounds {
  const istShifted = new Date(now.getTime() + IST_OFFSET_MS);
  const year = istShifted.getUTCFullYear();
  const month = istShifted.getUTCMonth();
  const date = istShifted.getUTCDate();
  const currentHourIst = istShifted.getUTCHours();

  // Check tomorrow's calendar date in IST: if tomorrow is the 1st, today is the last day of the month!
  const tomorrowIst = new Date(Date.UTC(year, month, date + 1));
  const isLastDayOfMonthIst = tomorrowIst.getUTCDate() === 1;

  const yearMonthKeyIst = `${year}-${String(month + 1).padStart(2, "0")}`;
  const monthLabelIst = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    month: "long",
    year: "numeric",
  }).format(now);

  const prevMonthDateUtc = new Date(Date.UTC(year, month - 1, 15, 0, 0, 0));
  const prevYear = prevMonthDateUtc.getUTCFullYear();
  const prevMonthIdx = prevMonthDateUtc.getUTCMonth();
  const prevYearMonthKeyIst = `${prevYear}-${String(prevMonthIdx + 1).padStart(2, "0")}`;
  const prevMonthLabelIst = new Intl.DateTimeFormat("en-IN", {
    timeZone: "UTC",
    month: "long",
    year: "numeric",
  }).format(prevMonthDateUtc);

  const todayStartUtcMs = Date.UTC(year, month, date, 0, 0, 0, 0) - IST_OFFSET_MS;
  const monthStartUtcMs = Date.UTC(year, month, 1, 0, 0, 0, 0) - IST_OFFSET_MS;
  const prevMonthStartUtcMs = Date.UTC(year, month - 1, 1, 0, 0, 0, 0) - IST_OFFSET_MS;

  return {
    todayStartIso: new Date(todayStartUtcMs).toISOString(),
    monthStartIso: new Date(monthStartUtcMs).toISOString(),
    prevMonthStartIso: new Date(prevMonthStartUtcMs).toISOString(),
    currentHourIst,
    yearMonthKeyIst,
    monthLabelIst,
    prevYearMonthKeyIst,
    prevMonthLabelIst,
    isLastDayOfMonthIst,
  };
}

export function formatIstDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("en-IN", {
      timeZone: "Asia/Kolkata",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatInr(amountInr: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amountInr);
}

function trimCompactUnit(num: number): string {
  return num.toFixed(2).replace(/\.?0+$/, "");
}

/**
 * Formats INR amounts compactly using Indian Lakhs (`L`) and Crores (`Cr`) once `>= ₹1,00,000`,
 * keeping amounts under 1 Lakh exact (`₹45,200`) so KPI cards never wrap or overflow on mobile.
 */
export function formatCompactInr(amountInr: number): string {
  const abs = Math.abs(amountInr);
  const sign = amountInr < 0 ? "-" : "";
  if (abs >= 1_00_00_000) {
    return `${sign}₹${trimCompactUnit(abs / 1_00_00_000)}Cr`;
  }
  if (abs >= 1_00_000) {
    return `${sign}₹${trimCompactUnit(abs / 1_00_000)}L`;
  }
  return formatInr(amountInr);
}

export function formatCompactCount(count: number): string {
  if (count >= 1_00_000) {
    return `${trimCompactUnit(count / 1_00_000)}L`;
  }
  if (count >= 1_000) {
    return `${trimCompactUnit(count / 1_000)}K`;
  }
  return String(count);
}

/**
 * Computes human-readable seller presence + average confirmation speed for buyer confidence.
 */
export function describeSellerPresence(
  lastActiveAtIso: string | null | undefined,
  avgConfirmationMinutes: number | null | undefined,
  now: Date = new Date()
): {
  statusTone: "live" | "recent" | "quiet";
  headline: string;
  subline: string;
} {
  const { currentHourIst } = getIstPeriodBounds(now);
  const isQuietHoursIst = currentHourIst >= 0 && currentHourIst < 7;

  const avgText =
    avgConfirmationMinutes && avgConfirmationMinutes > 0
      ? `Typically verifies payments in ~${Math.max(5, Math.round(avgConfirmationMinutes))} mins`
      : "Direct seller bank verification (usually within 1–3 hours)";

  if (isQuietHoursIst) {
    return {
      statusTone: "quiet",
      headline: "Quiet hours in India (IST)",
      subline: "Your item is reserved immediately on submission & confirmed first thing in the morning.",
    };
  }

  if (!lastActiveAtIso) {
    return {
      statusTone: "recent",
      headline: "Verified Gloombook Storefront",
      subline: avgText,
    };
  }

  const diffMinutes = Math.max(
    0,
    Math.floor((now.getTime() - new Date(lastActiveAtIso).getTime()) / 60000)
  );

  if (diffMinutes <= 15) {
    return {
      statusTone: "live",
      headline: diffMinutes <= 2 ? "Seller active right now" : `Seller active ${diffMinutes}m ago`,
      subline: avgText,
    };
  }

  if (diffMinutes < 60) {
    return {
      statusTone: "live",
      headline: `Seller active ${diffMinutes} mins ago`,
      subline: avgText,
    };
  }

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return {
      statusTone: "recent",
      headline: `Seller active ${diffHours}h ago`,
      subline: avgText,
    };
  }

  return {
    statusTone: "recent",
    headline: "Active Storefront",
    subline: avgText,
  };
}
