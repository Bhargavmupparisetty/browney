"use client";

import { useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowTrendUp,
  faChartColumn,
  faRepeat,
  faUsers,
} from "@fortawesome/free-solid-svg-icons";
import { buildCustomerCrmAndTrends } from "@/lib/crm/customer-crm";
import { formatCompactInr, formatInr } from "@/lib/time";
import type {
  CrmCustomerRecord,
  DailyAnalyticsPoint,
  Order,
  SellerAnalyticsSummary,
} from "@/types/domain";

export interface CrmChartsSectionProps {
  orders: Order[];
  analytics: SellerAnalyticsSummary;
  crmCustomers: CrmCustomerRecord[];
  repeatCustomersCount: number;
  totalCustomersCount: number;
  repeatRatePercent: number;
}

type ChartMetric = "revenue" | "orders" | "repeat";
type ChartRangeDays = 7 | 14 | 30;

function computeNiceAxisMax(rawMax: number, isCurrency: boolean): number {
  if (rawMax <= 0) return isCurrency ? 1000 : 4;
  if (!isCurrency && rawMax <= 4) return 4;
  const magnitude = 10 ** Math.floor(Math.log10(rawMax));
  const norm = rawMax / magnitude;
  const niceNorm =
    norm <= 1.2 ? 1.2 : norm <= 1.5 ? 1.5 : norm <= 2 ? 2 : norm <= 3 ? 3 : norm <= 5 ? 5 : norm <= 8 ? 8 : 10;
  return Math.max(isCurrency ? 100 : 4, Math.ceil(niceNorm * magnitude));
}

function buildSmoothCurvePaths(points: Array<{ x: number; y: number }>, baselineY: number) {
  if (points.length === 0) return { linePath: "", areaPath: "" };
  if (points.length === 1) {
    const p = points[0]!;
    return {
      linePath: `M ${p.x.toFixed(1)} ${p.y.toFixed(1)}`,
      areaPath: `M ${p.x.toFixed(1)} ${baselineY.toFixed(1)} L ${p.x.toFixed(1)} ${p.y.toFixed(1)} L ${p.x.toFixed(1)} ${baselineY.toFixed(1)} Z`,
    };
  }

  let linePath = `M ${points[0]!.x.toFixed(1)} ${points[0]!.y.toFixed(1)}`;
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)]!;
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p3 = points[Math.min(points.length - 1, i + 2)]!;

    // Catmull-Rom to cubic Bezier with Y clamped cleanly between neighboring bounds + baseline
    const tension = 0.22;
    const cp1x = p1.x + (p2.x - p0.x) * tension;
    const cp2x = p2.x - (p3.x - p1.x) * tension;
    const minY = Math.min(p1.y, p2.y);
    const maxY = Math.max(p1.y, p2.y);
    const cp1y = Math.min(baselineY, Math.max(minY, Math.min(maxY, p1.y + (p2.y - p0.y) * tension)));
    const cp2y = Math.min(baselineY, Math.max(minY, Math.min(maxY, p2.y - (p3.y - p1.y) * tension)));

    linePath += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
  }

  const first = points[0]!;
  const last = points[points.length - 1]!;
  const areaPath = `${linePath} L ${last.x.toFixed(1)} ${baselineY.toFixed(1)} L ${first.x.toFixed(1)} ${baselineY.toFixed(1)} Z`;

  return { linePath, areaPath };
}

export function CrmChartsSection({
  orders,
  analytics,
  crmCustomers,
  repeatCustomersCount,
  totalCustomersCount,
  repeatRatePercent,
}: CrmChartsSectionProps) {
  const [chartMetric, setChartMetric] = useState<ChartMetric>("revenue");
  const [rangeDays, setRangeDays] = useState<ChartRangeDays>(14);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const areaGradId = `crm-trend-area-${chartMetric}`;

  const rangeCrm = buildCustomerCrmAndTrends(orders, new Date(), rangeDays);
  const series: DailyAnalyticsPoint[] = rangeCrm.dailyTrends;

  const totalRangeRevenue = series.reduce((s, d) => s + d.revenueInr, 0);
  const totalRangeOrders = series.reduce((s, d) => s + d.orders, 0);
  const totalRangeRepeat = series.reduce((s, d) => s + d.repeatOrders, 0);
  const totalRangeFirstTime = Math.max(0, totalRangeOrders - totalRangeRepeat);
  const avgDailyRevenue = Math.round(totalRangeRevenue / rangeDays);
  const avgDailyOrders = (totalRangeOrders / rangeDays).toFixed(1);

  const rawMax = Math.max(
    ...series.map((d) => (chartMetric === "revenue" ? d.revenueInr : d.orders)),
    0
  );
  const axisMax = computeNiceAxisMax(rawMax, chartMetric === "revenue");

  // SVG chart coordinate system
  const svgWidth = 680;
  const svgHeight = 232;
  const padLeft = 52;
  const padRight = 14;
  const padTop = 16;
  const padBottom = 28;
  const plotWidth = svgWidth - padLeft - padRight;
  const plotHeight = svgHeight - padTop - padBottom;
  const baselineY = padTop + plotHeight;

  const yTicks = [0, 1, 2, 3].map((step) => {
    const ratio = step / 3;
    const value = Math.round(axisMax * ratio);
    const y = baselineY - ratio * plotHeight;
    return { value, y };
  });

  const stepX = series.length > 1 ? plotWidth / (series.length - 1) : plotWidth / 2;
  const barSlotW = plotWidth / Math.max(1, series.length);
  const barWidth = Math.min(24, Math.max(6, barSlotW * 0.58));

  const plottedPoints = series.map((pt, idx) => {
    const val = chartMetric === "revenue" ? pt.revenueInr : pt.orders;
    const x =
      chartMetric === "repeat"
        ? padLeft + idx * barSlotW + barSlotW / 2
        : series.length === 1
          ? padLeft + plotWidth / 2
          : padLeft + idx * stepX;
    const y = baselineY - (val / axisMax) * plotHeight;
    return { x, y, val, pt, idx };
  });

  const { linePath, areaPath } = buildSmoothCurvePaths(plottedPoints, baselineY);
  const strokeHex = chartMetric === "orders" ? "#1E8E3E" : "#1A73E8";
  const hoveredPoint = hoveredIdx !== null ? plottedPoints[hoveredIdx] ?? null : null;

  // Cohort LTV & revenue share calculations
  const repeatSpendInr = crmCustomers
    .filter((c) => c.isRepeat)
    .reduce((s, c) => s + c.totalSpentInr, 0);
  const firstTimeCount = Math.max(0, totalCustomersCount - repeatCustomersCount);
  const firstTimeSpendInr = Math.max(0, analytics.lifetimeRevenueInr - repeatSpendInr);
  const avgRepeatLtv =
    repeatCustomersCount > 0 ? Math.round(repeatSpendInr / repeatCustomersCount) : 0;
  const avgFirstTimeLtv =
    firstTimeCount > 0 ? Math.round(firstTimeSpendInr / firstTimeCount) : 0;
  const repeatRevShare =
    analytics.lifetimeRevenueInr > 0
      ? Math.round((repeatSpendInr / analytics.lifetimeRevenueInr) * 100)
      : 0;

  const donutRadius = 38;
  const donutCircumference = 2 * Math.PI * donutRadius;
  const repeatStrokeLen =
    totalCustomersCount > 0
      ? (repeatCustomersCount / totalCustomersCount) * donutCircumference
      : 0;
  const newStrokeLen =
    totalCustomersCount > 0
      ? Math.max(0, donutCircumference - repeatStrokeLen)
      : 0;

  const labelStep = rangeDays === 7 ? 1 : rangeDays === 14 ? 2 : 5;

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      {/* Left 8 Cols: Stripe/Shopify-style SVG Trend Chart */}
      <section className="flex min-w-0 flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_10px_30px_-24px_rgba(15,23,42,0.16)] sm:p-6 lg:col-span-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div>
            <div className="flex items-center gap-2">
              <FontAwesomeIcon
                icon={faArrowTrendUp}
                className="h-3.5 w-3.5 text-[#1A73E8]"
              />
              <h2 className="font-display-brief text-sm font-bold uppercase tracking-wider text-[#64748B]">
                {chartMetric === "revenue"
                  ? "Revenue Trend"
                  : chartMetric === "orders"
                    ? "Confirmed Orders"
                    : "Repeat vs First-Time Orders"}
              </h2>
            </div>

            <div className="mt-1.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <p className="font-mono-tabular text-2xl font-bold tracking-tight text-[#0F172A] sm:text-[28px]">
                {chartMetric === "revenue"
                  ? formatInr(totalRangeRevenue)
                  : `${totalRangeOrders} orders`}
              </p>
              <span className="text-xs font-medium text-[#64748B]">
                {chartMetric === "revenue"
                  ? `Avg ${formatCompactInr(avgDailyRevenue)}/day · ${totalRangeOrders} confirmed`
                  : chartMetric === "orders"
                    ? `Avg ${avgDailyOrders}/day · ${formatCompactInr(totalRangeRevenue)}`
                    : `${totalRangeRepeat} repeat · ${totalRangeFirstTime} first-time`}
              </span>
            </div>
          </div>

          {/* Clean grouped controls: Timeframe + Metric */}
          <div className="flex flex-wrap items-center gap-2 self-start">
            <div
              role="group"
              aria-label="Chart range"
              className="inline-flex rounded-xl bg-slate-100/90 p-0.5"
            >
              {([7, 14, 30] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => {
                    setRangeDays(days);
                    setHoveredIdx(null);
                  }}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-all ${
                    rangeDays === days
                      ? "bg-white text-[#0F172A] shadow-2xs"
                      : "text-[#64748B] hover:text-[#0F172A]"
                  }`}
                >
                  {days}D
                </button>
              ))}
            </div>

            <div
              role="group"
              aria-label="Chart metric"
              className="inline-flex rounded-xl bg-slate-100/90 p-0.5"
            >
              {(
                [
                  { id: "revenue" as const, label: "Revenue" },
                  { id: "orders" as const, label: "Orders" },
                  { id: "repeat" as const, label: "Loyalty" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setChartMetric(opt.id);
                    setHoveredIdx(null);
                  }}
                  className={`rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-all ${
                    chartMetric === opt.id
                      ? "bg-white text-[#1A73E8] shadow-2xs"
                      : "text-[#64748B] hover:text-[#0F172A]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {chartMetric === "repeat" && totalRangeOrders > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-4 text-[11px] font-medium text-[#475569]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#9334E6]" />
              Repeat Buyer Orders ({totalRangeRepeat})
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-[#1A73E8]" />
              First-Time Orders ({totalRangeFirstTime})
            </span>
          </div>
        )}

        {totalRangeOrders === 0 ? (
          <div className="mt-5 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200/90 bg-[#F8FAFC] px-6 py-12 text-center">
            <FontAwesomeIcon
              icon={faChartColumn}
              className="h-7 w-7 text-[#1A73E8]/40"
            />
            <p className="mt-3 text-sm font-semibold text-[#0F172A]">
              No confirmed sales in the last {rangeDays} days
            </p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#64748B]">
              Smooth revenue curves, purchase velocity, and repeat buyer trends
              populate live when orders are confirmed.
            </p>
          </div>
        ) : (
          <div
            className="relative mt-5 select-none"
            onMouseLeave={() => setHoveredIdx(null)}
          >
            {/* Floating Stripe-style Tooltip */}
            {hoveredPoint && (
              <div
                className="pointer-events-none absolute top-0 z-20 rounded-xl bg-[#0F172A] px-3 py-2 text-[11px] text-white shadow-lg transition-all duration-100"
                style={{
                  left: `${Math.min(78, Math.max(8, (hoveredPoint.x / svgWidth) * 100))}%`,
                  transform: "translateX(-35%)",
                }}
              >
                <p className="font-semibold text-slate-300">
                  {hoveredPoint.pt.label}
                </p>
                <p className="font-mono-tabular mt-0.5 text-xs font-bold text-white">
                  {formatInr(hoveredPoint.pt.revenueInr)}
                </p>
                <p className="font-mono-tabular text-[10px] text-slate-300">
                  {hoveredPoint.pt.orders}{" "}
                  {hoveredPoint.pt.orders === 1 ? "order" : "orders"}
                  {hoveredPoint.pt.repeatOrders > 0
                    ? ` · ${hoveredPoint.pt.repeatOrders} repeat`
                    : ""}
                </p>
              </div>
            )}

            <svg
              viewBox={`0 0 ${svgWidth} ${svgHeight}`}
              className="h-52 w-full overflow-visible sm:h-60"
              role="img"
              aria-label={`Last ${rangeDays} days sales and loyalty trend chart`}
            >
              <defs>
                <linearGradient
                  id={areaGradId}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop offset="0%" stopColor={strokeHex} stopOpacity="0.22" />
                  <stop offset="100%" stopColor={strokeHex} stopOpacity="0.01" />
                </linearGradient>
              </defs>

              {/* Horizontal Gridlines & Left Y-Axis Labels */}
              {yTicks.map((t, i) => (
                <g key={i}>
                  <line
                    x1={padLeft}
                    x2={svgWidth - padRight}
                    y1={t.y}
                    y2={t.y}
                    stroke={i === 0 ? "#CBD5E1" : "#E2E8F0"}
                    strokeDasharray={i === 0 ? undefined : "3 4"}
                    strokeWidth="1"
                  />
                  <text
                    x={padLeft - 8}
                    y={t.y + 3.5}
                    textAnchor="end"
                    className="fill-[#64748B] font-mono text-[10px]"
                  >
                    {chartMetric === "revenue"
                      ? t.value === 0
                        ? "₹0"
                        : formatCompactInr(t.value)
                      : t.value}
                  </text>
                </g>
              ))}

              {chartMetric === "repeat" ? (
                /* Stacked Rounded SVG Bars for Repeat vs First-Time */
                plottedPoints.map((item) => {
                  const totalH = (item.pt.orders / axisMax) * plotHeight;
                  const newH =
                    item.pt.orders > 0
                      ? (item.pt.newOrders / item.pt.orders) * totalH
                      : 0;
                  const repeatH = Math.max(0, totalH - newH);
                  const isActive = hoveredIdx === item.idx;
                  const barX = item.x - barWidth / 2;

                  return (
                    <g key={item.pt.dateKey}>
                      {isActive && (
                        <rect
                          x={item.x - barSlotW / 2}
                          y={padTop}
                          width={barSlotW}
                          height={plotHeight}
                          rx="4"
                          fill="#F1F5F9"
                        />
                      )}
                      {item.pt.newOrders > 0 && (
                        <rect
                          x={barX}
                          y={baselineY - newH}
                          width={barWidth}
                          height={Math.max(2, newH)}
                          rx={item.pt.repeatOrders > 0 ? "0" : "4"}
                          fill="#1A73E8"
                          opacity={hoveredIdx === null || isActive ? 0.92 : 0.45}
                        />
                      )}
                      {item.pt.repeatOrders > 0 && (
                        <rect
                          x={barX}
                          y={baselineY - totalH}
                          width={barWidth}
                          height={Math.max(2, repeatH)}
                          rx="4"
                          fill="#9334E6"
                          opacity={hoveredIdx === null || isActive ? 0.95 : 0.45}
                        />
                      )}
                    </g>
                  );
                })
              ) : (
                /* Smooth SVG Area + Stroke Curve */
                <>
                  <path d={areaPath} fill={`url(#${areaGradId})`} />
                  <path
                    d={linePath}
                    fill="none"
                    stroke={strokeHex}
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {/* Vertical Hover Crosshair & Active Point */}
                  {hoveredPoint && (
                    <g>
                      <line
                        x1={hoveredPoint.x}
                        x2={hoveredPoint.x}
                        y1={padTop}
                        y2={baselineY}
                        stroke="#94A3B8"
                        strokeDasharray="3 3"
                        strokeWidth="1"
                      />
                      <circle
                        cx={hoveredPoint.x}
                        cy={hoveredPoint.y}
                        r="6"
                        fill={strokeHex}
                        fillOpacity="0.18"
                      />
                      <circle
                        cx={hoveredPoint.x}
                        cy={hoveredPoint.y}
                        r="4"
                        fill={strokeHex}
                        stroke="#FFFFFF"
                        strokeWidth="2"
                      />
                    </g>
                  )}

                  {/* Subtle dots on non-zero days when 14D or 7D */}
                  {rangeDays <= 14 &&
                    plottedPoints.map(
                      (item) =>
                        item.val > 0 &&
                        hoveredIdx !== item.idx && (
                          <circle
                            key={item.pt.dateKey}
                            cx={item.x}
                            cy={item.y}
                            r="2.5"
                            fill="#FFFFFF"
                            stroke={strokeHex}
                            strokeWidth="1.75"
                          />
                        )
                    )}
                </>
              )}

              {/* X-Axis Date Labels + Invisible Hover Hit Zones */}
              {plottedPoints.map((item) => {
                const showLabel =
                  item.idx === 0 ||
                  item.idx === series.length - 1 ||
                  item.idx % labelStep === 0;
                const hitW =
                  chartMetric === "repeat"
                    ? barSlotW
                    : Math.max(12, plotWidth / Math.max(1, series.length - 1));
                return (
                  <g key={item.pt.dateKey}>
                    {(showLabel || hoveredIdx === item.idx) && (
                      <text
                        x={item.x}
                        y={svgHeight - 8}
                        textAnchor="middle"
                        className={`font-mono text-[10px] ${
                          hoveredIdx === item.idx
                            ? "fill-[#0F172A] font-semibold"
                            : "fill-[#64748B]"
                        }`}
                      >
                        {item.pt.label}
                      </text>
                    )}
                    <rect
                      x={item.x - hitW / 2}
                      y={padTop}
                      width={hitW}
                      height={plotHeight + padBottom}
                      fill="transparent"
                      className="cursor-crosshair"
                      onMouseEnter={() => setHoveredIdx(item.idx)}
                      onTouchStart={() => setHoveredIdx(item.idx)}
                    />
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </section>

      {/* Right 4 Cols: Customer Loyalty & Cohort Breakdown Card */}
      <section className="flex min-w-0 flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_10px_30px_-24px_rgba(15,23,42,0.16)] sm:p-6 lg:col-span-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="font-display-brief text-sm font-bold uppercase tracking-wider text-[#64748B]">
              Customer Retention
            </h2>
            <p className="mt-1 text-xs text-[#64748B]">
              Repeat vs first-time cohort value
            </p>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-[#F3E8FD] px-2.5 py-1 text-[11px] font-bold text-[#681DA8]">
            <FontAwesomeIcon icon={faRepeat} className="h-2.5 w-2.5" />
            {repeatRatePercent}% repeat
          </span>
        </div>

        {totalCustomersCount === 0 ? (
          <div className="my-5 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200/90 bg-[#F8FAFC] px-5 py-10 text-center">
            <FontAwesomeIcon
              icon={faUsers}
              className="h-6 w-6 text-[#9334E6]/40"
            />
            <p className="mt-2.5 text-sm font-semibold text-[#0F172A]">
              No customer cohorts yet
            </p>
            <p className="mt-1 text-xs text-[#64748B]">
              Retention rate &amp; customer LTV appear after your first confirmed order.
            </p>
          </div>
        ) : (
          <div className="my-4 space-y-4">
            <div className="flex items-center gap-5">
              <div className="relative flex h-28 w-28 shrink-0 items-center justify-center">
                <svg
                  viewBox="0 0 100 100"
                  className="h-full w-full -rotate-90"
                  aria-label={`${repeatRatePercent}% repeat customers`}
                >
                  <circle
                    cx="50"
                    cy="50"
                    r={donutRadius}
                    fill="none"
                    stroke="#F1F5F9"
                    strokeWidth="11"
                  />
                  {newStrokeLen > 0 && (
                    <circle
                      cx="50"
                      cy="50"
                      r={donutRadius}
                      fill="none"
                      stroke="#1A73E8"
                      strokeWidth="11"
                      strokeDasharray={`${newStrokeLen} ${donutCircumference}`}
                      strokeDashoffset={0}
                    />
                  )}
                  {repeatStrokeLen > 0 && (
                    <circle
                      cx="50"
                      cy="50"
                      r={donutRadius}
                      fill="none"
                      stroke="#9334E6"
                      strokeWidth="11"
                      strokeDasharray={`${repeatStrokeLen} ${donutCircumference}`}
                      strokeDashoffset={-newStrokeLen}
                      strokeLinecap="round"
                    />
                  )}
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-mono-tabular text-xl font-bold text-[#0F172A]">
                    {repeatRatePercent}%
                  </span>
                  <span className="text-[10px] font-medium text-[#64748B]">
                    Loyalty
                  </span>
                </div>
              </div>

              <div className="min-w-0 flex-1 space-y-2">
                <div className="rounded-xl bg-[#F3E8FD] px-3 py-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#681DA8]">
                      Repeat ({repeatCustomersCount})
                    </span>
                    <span className="font-mono-tabular font-bold text-[#3E0F66]">
                      {formatCompactInr(repeatSpendInr)}
                    </span>
                  </div>
                  <p className="font-mono-tabular mt-0.5 text-[10px] text-[#681DA8]/80">
                    Avg LTV {formatCompactInr(avgRepeatLtv)}
                  </p>
                </div>

                <div className="rounded-xl bg-[#E8F0FE] px-3 py-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#174EA6]">
                      1st-Time ({firstTimeCount})
                    </span>
                    <span className="font-mono-tabular font-bold text-[#0D2B5C]">
                      {formatCompactInr(firstTimeSpendInr)}
                    </span>
                  </div>
                  <p className="font-mono-tabular mt-0.5 text-[10px] text-[#174EA6]/80">
                    Avg LTV {formatCompactInr(avgFirstTimeLtv)}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3 text-[11px]">
          <div>
            <p className="text-[#64748B]">Repeat revenue share</p>
            <p className="font-mono-tabular mt-0.5 text-sm font-bold text-[#681DA8]">
              {repeatRevShare}%
            </p>
          </div>
          <div className="text-right">
            <p className="text-[#64748B]">Avg orders / buyer</p>
            <p className="font-mono-tabular mt-0.5 text-sm font-bold text-[#0F172A]">
              {totalCustomersCount > 0
                ? (analytics.lifetimeConfirmedCount / totalCustomersCount).toFixed(1)
                : "0.0"}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
