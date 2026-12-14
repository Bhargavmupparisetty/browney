"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faArrowUpRightFromSquare,
  faCheck,
  faChevronDown,
  faChevronLeft,
  faChevronRight,
  faCopy,
  faDownload,
  faEnvelope,
  faFileExcel,
  faLocationDot,
  faMagnifyingGlass,
  faPhone,
  faRepeat,
  faUsers,
  faXmark,
} from "@fortawesome/free-solid-svg-icons";
import { getCustomerIdentityKey } from "@/lib/crm/customer-crm";
import {
  buildCustomersTsvForSheets,
  exportSellerReport,
  type ReportFormat,
  type ReportSellerMeta,
} from "@/lib/export/seller-reports";
import { formatInr, formatIstDateTime } from "@/lib/time";
import type { CrmCustomerRecord, Order } from "@/types/domain";

export interface CustomersCrmTableProps {
  orders: Order[];
  crmCustomers: CrmCustomerRecord[];
  repeatCustomersCount: number;
  sellerMeta: ReportSellerMeta;
}

type CrmSegment = "ALL" | "REPEAT" | "NEW";
type CrmSortBy = "SPENT_DESC" | "ORDERS_DESC" | "RECENT_DESC";

function getPageNumbers(currentPage: number, totalPages: number): Array<number | "ellipsis"> {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages: Array<number | "ellipsis"> = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);
  if (start > 2) pages.push("ellipsis");
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < totalPages - 1) pages.push("ellipsis");
  pages.push(totalPages);
  return pages;
}

export function CustomersCrmTable({
  orders,
  crmCustomers,
  repeatCustomersCount,
  sellerMeta,
}: CustomersCrmTableProps) {
  const [segment, setSegment] = useState<CrmSegment>("ALL");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<CrmSortBy>("SPENT_DESC");
  const [pageSize, setPageSize] = useState<number>(10);
  const [page, setPage] = useState<number>(1);
  const [exportOpen, setExportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [copiedSheets, setCopiedSheets] = useState(false);
  const [selectedCustomer, setSelectedCustomer] = useState<CrmCustomerRecord | null>(null);
  const exportRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!exportOpen) return;
    function onDocClick(e: MouseEvent) {
      if (exportRef.current && !exportRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    }
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [exportOpen]);

  const totalCount = crmCustomers.length;
  const firstTimeCount = Math.max(0, totalCount - repeatCustomersCount);
  const normalizedQuery = search.trim().toLowerCase();

  const filteredCustomers = useMemo(() => {
    const filtered = crmCustomers.filter((c) => {
      if (segment === "REPEAT" && !c.isRepeat) return false;
      if (segment === "NEW" && c.isRepeat) return false;
      if (!normalizedQuery) return true;
      return (
        c.name.toLowerCase().includes(normalizedQuery) ||
        c.email.toLowerCase().includes(normalizedQuery) ||
        c.phone.includes(normalizedQuery) ||
        (c.city || "").toLowerCase().includes(normalizedQuery) ||
        c.products.some((p) => p.title.toLowerCase().includes(normalizedQuery))
      );
    });

    return [...filtered].sort((a, b) => {
      if (sortBy === "ORDERS_DESC") {
        return (
          b.ordersCount - a.ordersCount ||
          b.totalSpentInr - a.totalSpentInr ||
          b.lastOrderAt.localeCompare(a.lastOrderAt)
        );
      }
      if (sortBy === "RECENT_DESC") {
        return (
          b.lastOrderAt.localeCompare(a.lastOrderAt) ||
          b.totalSpentInr - a.totalSpentInr
        );
      }
      return (
        b.totalSpentInr - a.totalSpentInr ||
        b.ordersCount - a.ordersCount ||
        b.lastOrderAt.localeCompare(a.lastOrderAt)
      );
    });
  }, [crmCustomers, segment, normalizedQuery, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredCustomers.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pagedCustomers = filteredCustomers.slice(startIdx, startIdx + pageSize);
  const endDisplay = Math.min(startIdx + pageSize, filteredCustomers.length);

  // Scope spreadsheet exports to the active CRM filter/search using shared identity keys
  const scopedConfirmedOrders = useMemo(() => {
    const matchingKeys = new Set(filteredCustomers.map((c) => c.key));
    return orders.filter((o) => {
      if (o.status !== "CONFIRMED" && o.status !== "SHIPPED") return false;
      if (segment === "ALL" && !normalizedQuery) return true;
      return matchingKeys.has(getCustomerIdentityKey(o));
    });
  }, [orders, filteredCustomers, segment, normalizedQuery]);

  async function runExport(format: ReportFormat) {
    setExportOpen(false);
    setExporting(true);
    try {
      await exportSellerReport({
        scope: "customers",
        format,
        orders: scopedConfirmedOrders,
        seller: sellerMeta,
        periodLabel:
          segment === "REPEAT"
            ? "Repeat Customers"
            : segment === "NEW"
              ? "First-Time Customers"
              : "All CRM Customers",
        periodSlug:
          segment === "REPEAT"
            ? "repeat-crm"
            : segment === "NEW"
              ? "first-time-crm"
              : "all-crm",
        statusLabel: "Confirmed",
      });
    } finally {
      setExporting(false);
    }
  }

  async function handleCopySheets() {
    const tsv = buildCustomersTsvForSheets(scopedConfirmedOrders);
    if (!tsv) return;
    await navigator.clipboard?.writeText(tsv);
    setCopiedSheets(true);
    setTimeout(() => setCopiedSheets(false), 2600);
  }

  const selectedCustomerOrders = useMemo(() => {
    if (!selectedCustomer) return [];
    return orders
      .filter((o) => getCustomerIdentityKey(o) === selectedCustomer.key)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [orders, selectedCustomer]);

  return (
    <>
      <section className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_10px_30px_-24px_rgba(15,23,42,0.16)]">
        {/* Clean Grouped CRM Header + Toolbar */}
        <div className="space-y-3.5 border-b border-slate-200/80 px-5 py-4 sm:px-6 sm:py-5">
          <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <FontAwesomeIcon
                  icon={faUsers}
                  className="h-3.5 w-3.5 text-[#1A73E8]"
                />
                <h2 className="font-display-brief text-base font-bold text-[#0F172A]">
                  Customers Directory
                </h2>
                <span className="font-mono-tabular rounded-full bg-[#E8F0FE] px-2.5 py-0.5 text-[11px] font-bold text-[#174EA6]">
                  {totalCount}
                </span>
              </div>
              <p className="mt-0.5 text-xs text-[#64748B]">
                Click any customer row to inspect complete purchase history,
                contact actions, and order ledger.
              </p>
            </div>

            {/* Unified Segmented Segment Switcher */}
            <div
              role="tablist"
              aria-label="Customer segments"
              className="inline-flex self-start rounded-xl bg-slate-100/90 p-1"
            >
              {(
                [
                  { id: "ALL" as const, label: `All (${totalCount})` },
                  {
                    id: "REPEAT" as const,
                    label: `Repeat (${repeatCustomersCount})`,
                  },
                  {
                    id: "NEW" as const,
                    label: `First-Time (${firstTimeCount})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={segment === tab.id}
                  onClick={() => {
                    setSegment(tab.id);
                    setPage(1);
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
                    segment === tab.id
                      ? tab.id === "REPEAT"
                        ? "bg-[#9334E6] text-white shadow-2xs"
                        : "bg-white text-[#0F172A] shadow-2xs"
                      : "text-[#64748B] hover:text-[#0F172A]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Search + Sort + Consolidated Spreadsheet/Sheets Export Menu */}
          {totalCount > 0 && (
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex h-9 w-full items-center gap-2 rounded-xl border border-slate-200 bg-[#FAFAFC] px-3 transition-colors focus-within:border-[#1A73E8] focus-within:bg-white sm:max-w-xs">
                <FontAwesomeIcon
                  icon={faMagnifyingGlass}
                  className="h-3.5 w-3.5 shrink-0 text-[#94A3B8]"
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search name, phone, city, product..."
                  aria-label="Search CRM customers"
                  className="min-w-0 flex-1 bg-transparent text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Sort customers"
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value as CrmSortBy);
                    setPage(1);
                  }}
                  className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs font-medium text-[#0F172A] focus:border-[#1A73E8] focus:outline-none"
                >
                  <option value="SPENT_DESC">Sort: Highest Spend</option>
                  <option value="ORDERS_DESC">Sort: Most Orders</option>
                  <option value="RECENT_DESC">Sort: Most Recent</option>
                </select>

                {/* Single Grouped Export / Google Sheets Popover */}
                <div ref={exportRef} className="relative">
                  <button
                    type="button"
                    disabled={exporting || filteredCustomers.length === 0}
                    onClick={() => setExportOpen((p) => !p)}
                    className="inline-flex h-9 items-center gap-2 rounded-xl bg-[#E6F4EA] px-3.5 text-xs font-semibold text-[#0D652D] transition-colors hover:bg-[#CEEAD6] disabled:opacity-50"
                  >
                    <FontAwesomeIcon
                      icon={copiedSheets ? faCheck : faFileExcel}
                      className="h-3.5 w-3.5 shrink-0"
                    />
                    <span>
                      {copiedSheets
                        ? "Copied for Sheets!"
                        : exporting
                          ? "Exporting..."
                          : "Export & Sheets"}
                    </span>
                    <FontAwesomeIcon
                      icon={faChevronDown}
                      className="h-2.5 w-2.5 shrink-0"
                    />
                  </button>

                  {exportOpen && (
                    <div className="absolute right-0 top-full z-30 mt-2 w-64 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl">
                      <p className="border-b border-slate-100 px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                        {filteredCustomers.length}{" "}
                        {filteredCustomers.length === 1 ? "customer" : "customers"} in view
                      </p>
                      <button
                        type="button"
                        onClick={() => runExport("excel")}
                        className="mt-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#0F172A] hover:bg-[#E6F4EA]/60"
                      >
                        <FontAwesomeIcon
                          icon={faFileExcel}
                          className="h-3.5 w-3.5 text-[#1E8E3E]"
                        />
                        <div>
                          <p className="font-semibold">Excel Workbook (.xlsx)</p>
                          <p className="text-[10px] text-[#64748B]">
                            Repeat status, spend &amp; items
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => runExport("csv")}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#0F172A] hover:bg-[#E8F0FE]/60"
                      >
                        <FontAwesomeIcon
                          icon={faDownload}
                          className="h-3.5 w-3.5 text-[#1A73E8]"
                        />
                        <div>
                          <p className="font-semibold">CSV Spreadsheet (.csv)</p>
                          <p className="text-[10px] text-[#64748B]">
                            UTF-8 compatible with all tools
                          </p>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={handleCopySheets}
                        className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-medium text-[#0F172A] hover:bg-[#F3E8FD]/60"
                      >
                        <FontAwesomeIcon
                          icon={copiedSheets ? faCheck : faCopy}
                          className="h-3.5 w-3.5 text-[#9334E6]"
                        />
                        <div>
                          <p className="font-semibold">
                            {copiedSheets ? "Copied! Paste in Sheets" : "Copy for Google Sheets"}
                          </p>
                          <p className="text-[10px] text-[#64748B]">
                            Clean columns ready for Ctrl+V
                          </p>
                        </div>
                      </button>

                      <a
                        href="https://sheets.new"
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => setExportOpen(false)}
                        className="mt-1 flex w-full items-center justify-between border-t border-slate-100 px-3 py-2 text-xs font-semibold text-[#1A73E8] hover:bg-slate-50"
                      >
                        <span>Open Blank Google Sheet</span>
                        <FontAwesomeIcon
                          icon={faArrowUpRightFromSquare}
                          className="h-3 w-3"
                        />
                      </a>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Body: Empty State OR Structured Horizontal-Overflow CRM Table */}
        {totalCount === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <FontAwesomeIcon
              icon={faUsers}
              className="h-7 w-7 text-[#1A73E8]/35"
            />
            <p className="mt-3 text-sm font-semibold text-[#0F172A]">
              No customer records yet
            </p>
            <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#64748B]">
              As soon as you confirm an order, each customer&apos;s lifetime
              spend, repeat status, and purchased items appear in this CRM.
            </p>
          </div>
        ) : filteredCustomers.length === 0 ? (
          <div className="px-6 py-12 text-center text-xs text-[#64748B]">
            No customers match your current segment or search filter.
          </div>
        ) : (
          <>
            <div className="max-h-[540px] w-full overflow-x-auto overflow-y-auto">
              <table className="w-full min-w-[780px] border-collapse text-left">
                <thead className="sticky top-0 z-10 border-b border-slate-200/80 bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  <tr>
                    <th className="py-3 pl-5 pr-3 sm:pl-6">Customer</th>
                    <th className="px-3 py-3">Contact</th>
                    <th className="px-3 py-3">Products Purchased</th>
                    <th className="px-3 py-3 text-right">Orders</th>
                    <th className="px-3 py-3 text-right">Lifetime Spend</th>
                    <th className="py-3 pl-3 pr-5 text-right sm:pr-6">
                      Last Purchase
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {pagedCustomers.map((cust) => {
                    const topProduct = cust.products[0];
                    const extraProductsCount = Math.max(0, cust.products.length - 1);
                    const avgOrderInr =
                      cust.ordersCount > 0
                        ? Math.round(cust.totalSpentInr / cust.ordersCount)
                        : 0;

                    return (
                      <tr
                        key={cust.key}
                        onClick={() => setSelectedCustomer(cust)}
                        className="group cursor-pointer transition-colors hover:bg-[#F8FAFC]"
                      >
                        {/* 1. Customer & Segment */}
                        <td className="py-3.5 pl-5 pr-3 sm:pl-6">
                          <div className="flex items-center gap-3">
                            <span
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                                cust.isRepeat
                                  ? "bg-[#F3E8FD] text-[#681DA8]"
                                  : "bg-[#E8F0FE] text-[#174EA6]"
                              }`}
                            >
                              {(cust.name || "C").charAt(0).toUpperCase()}
                            </span>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="max-w-[160px] truncate text-sm font-semibold text-[#0F172A] group-hover:text-[#1A73E8]">
                                  {cust.name}
                                </span>
                                {cust.isRepeat ? (
                                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#F3E8FD] px-2 py-0.5 text-[10px] font-semibold text-[#681DA8]">
                                    <FontAwesomeIcon
                                      icon={faRepeat}
                                      className="h-2.5 w-2.5"
                                    />
                                    {cust.ordersCount}x
                                  </span>
                                ) : (
                                  <span className="shrink-0 rounded-full bg-[#E8F0FE] px-2 py-0.5 text-[10px] font-semibold text-[#174EA6]">
                                    1st
                                  </span>
                                )}
                              </div>
                              {cust.city && (
                                <p className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-[#64748B]">
                                  <FontAwesomeIcon
                                    icon={faLocationDot}
                                    className="h-2.5 w-2.5 shrink-0 text-[#94A3B8]"
                                  />
                                  {cust.city}
                                  {cust.state ? `, ${cust.state}` : ""}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* 2. Contact (click-safe links) */}
                        <td
                          className="px-3 py-3.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="space-y-0.5">
                            {cust.phone && (
                              <a
                                href={`tel:+91${cust.phone}`}
                                className="font-mono-tabular block text-xs font-medium text-[#0F172A] hover:text-[#1A73E8] hover:underline"
                              >
                                +91 {cust.phone}
                              </a>
                            )}
                            {cust.email && (
                              <a
                                href={`mailto:${cust.email}`}
                                title={cust.email}
                                className="block max-w-[180px] truncate text-[11px] text-[#64748B] hover:text-[#1A73E8] hover:underline"
                              >
                                {cust.email}
                              </a>
                            )}
                          </div>
                        </td>

                        {/* 3. Compact Overflow-Safe Purchased Products */}
                        <td className="px-3 py-3.5">
                          <div className="flex items-center gap-1.5">
                            {topProduct && (
                              <span className="inline-flex max-w-[190px] items-center gap-1 rounded-lg bg-slate-100 px-2 py-1 text-[11px] text-[#0F172A]">
                                <span className="truncate font-medium">
                                  {topProduct.title}
                                </span>
                                <span className="font-mono-tabular shrink-0 text-[#64748B]">
                                  ×{topProduct.quantity}
                                </span>
                              </span>
                            )}
                            {extraProductsCount > 0 && (
                              <span className="shrink-0 rounded-lg bg-[#E8F0FE] px-2 py-1 text-[11px] font-semibold text-[#174EA6]">
                                +{extraProductsCount} more
                              </span>
                            )}
                          </div>
                        </td>

                        {/* 4. Orders & Units */}
                        <td className="whitespace-nowrap px-3 py-3.5 text-right">
                          <p className="font-mono-tabular font-semibold text-[#0F172A]">
                            {cust.ordersCount}{" "}
                            {cust.ordersCount === 1 ? "order" : "orders"}
                          </p>
                          <p className="font-mono-tabular text-[11px] text-[#64748B]">
                            {cust.unitsCount}{" "}
                            {cust.unitsCount === 1 ? "unit" : "units"}
                          </p>
                        </td>

                        {/* 5. Lifetime Spend */}
                        <td className="whitespace-nowrap px-3 py-3.5 text-right">
                          <p className="font-mono-tabular text-sm font-bold text-[#0F172A]">
                            {formatInr(cust.totalSpentInr)}
                          </p>
                          <p className="font-mono-tabular text-[11px] text-[#64748B]">
                            Avg {formatInr(avgOrderInr)}
                          </p>
                        </td>

                        {/* 6. Last Purchase & Drawer Indicator */}
                        <td className="whitespace-nowrap py-3.5 pl-3 pr-5 text-right sm:pr-6">
                          <div className="inline-flex items-center gap-2">
                            <span className="font-mono-tabular text-[11px] text-[#475569]">
                              {formatIstDateTime(cust.lastOrderAt)}
                            </span>
                            <FontAwesomeIcon
                              icon={faChevronRight}
                              className="h-3 w-3 text-[#94A3B8] transition-transform group-hover:translate-x-0.5 group-hover:text-[#1A73E8]"
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Enterprise Pagination & Rows-Per-Page Bar */}
            <div className="flex flex-col justify-between gap-3 border-t border-slate-200/80 bg-[#FAFAFC] px-5 py-3 text-xs sm:flex-row sm:items-center sm:px-6">
              <div className="flex flex-wrap items-center gap-3 text-[#64748B]">
                <span className="font-mono-tabular">
                  Showing{" "}
                  <strong className="text-[#0F172A]">
                    {startIdx + 1}–{endDisplay}
                  </strong>{" "}
                  of{" "}
                  <strong className="text-[#0F172A]">
                    {filteredCustomers.length}
                  </strong>{" "}
                  {filteredCustomers.length === 1 ? "customer" : "customers"}
                </span>

                <label className="inline-flex items-center gap-1.5">
                  <span>Rows:</span>
                  <select
                    aria-label="Rows per page"
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setPage(1);
                    }}
                    className="h-7 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-[#0F172A] focus:border-[#1A73E8] focus:outline-none"
                  >
                    {[10, 25, 50, 100].map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {totalPages > 1 && (
                <div className="flex items-center gap-1 self-end sm:self-auto">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    aria-label="Previous page"
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-[#334155] transition hover:bg-slate-50 disabled:opacity-40"
                  >
                    <FontAwesomeIcon icon={faChevronLeft} className="h-3 w-3" />
                    <span className="hidden sm:inline">Prev</span>
                  </button>

                  {getPageNumbers(safePage, totalPages).map((item, idx) =>
                    item === "ellipsis" ? (
                      <span
                        key={`ellipsis-${idx}`}
                        className="px-1.5 text-[#94A3B8]"
                      >
                        …
                      </span>
                    ) : (
                      <button
                        key={item}
                        type="button"
                        onClick={() => setPage(item)}
                        className={`font-mono-tabular h-8 min-w-[32px] rounded-lg px-2 text-xs font-semibold transition ${
                          item === safePage
                            ? "bg-[#1A73E8] text-white shadow-2xs"
                            : "bg-white text-[#475569] ring-1 ring-slate-200/80 hover:bg-slate-50"
                        }`}
                      >
                        {item}
                      </button>
                    )
                  )}

                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    aria-label="Next page"
                    className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-[#334155] transition hover:bg-slate-50 disabled:opacity-40"
                  >
                    <span className="hidden sm:inline">Next</span>
                    <FontAwesomeIcon icon={faChevronRight} className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </section>

      {/* Customer 360° Quick Drawer (HubSpot / Attio style) */}
      {selectedCustomer && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-slate-900/35 backdrop-blur-[1px]"
          onClick={() => setSelectedCustomer(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${selectedCustomer.name} CRM Profile`}
            className="flex h-full w-full max-w-md flex-col overflow-hidden bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 bg-[#F8FAFC] px-6 py-5">
              <div className="flex min-w-0 items-center gap-3.5">
                <span
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                    selectedCustomer.isRepeat
                      ? "bg-[#F3E8FD] text-[#681DA8]"
                      : "bg-[#E8F0FE] text-[#174EA6]"
                  }`}
                >
                  {(selectedCustomer.name || "C").charAt(0).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="truncate text-base font-bold text-[#0F172A]">
                      {selectedCustomer.name}
                    </h3>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        selectedCustomer.isRepeat
                          ? "bg-[#F3E8FD] text-[#681DA8]"
                          : "bg-[#E8F0FE] text-[#174EA6]"
                      }`}
                    >
                      {selectedCustomer.isRepeat
                        ? `Repeat · ${selectedCustomer.ordersCount}x`
                        : "First-Time Buyer"}
                    </span>
                  </div>
                  {selectedCustomer.city && (
                    <p className="mt-0.5 text-xs text-[#64748B]">
                      {selectedCustomer.city}
                      {selectedCustomer.state ? `, ${selectedCustomer.state}` : ""}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                aria-label="Close customer profile"
                onClick={() => setSelectedCustomer(null)}
                className="p-1 text-[#64748B] transition hover:text-[#0F172A]"
              >
                <FontAwesomeIcon icon={faXmark} className="h-4 w-4" />
              </button>
            </div>

            {/* Drawer Scrollable Content */}
            <div className="flex-1 space-y-5 overflow-y-auto p-6">
              {/* Contact Actions */}
              <div className="flex flex-wrap gap-2">
                {selectedCustomer.phone && (
                  <a
                    href={`tel:+91${selectedCustomer.phone}`}
                    className="inline-flex h-9 items-center gap-2 rounded-xl bg-[#E6F4EA] px-3.5 text-xs font-semibold text-[#0D652D] hover:bg-[#CEEAD6]"
                  >
                    <FontAwesomeIcon icon={faPhone} className="h-3 w-3" />
                    +91 {selectedCustomer.phone}
                  </a>
                )}
                {selectedCustomer.email && (
                  <a
                    href={`mailto:${selectedCustomer.email}`}
                    className="inline-flex h-9 max-w-full items-center gap-2 truncate rounded-xl bg-[#E8F0FE] px-3.5 text-xs font-semibold text-[#174EA6] hover:bg-[#D2E3FC]"
                  >
                    <FontAwesomeIcon icon={faEnvelope} className="h-3 w-3 shrink-0" />
                    <span className="truncate">{selectedCustomer.email}</span>
                  </a>
                )}
              </div>

              {/* Cohort Metrics */}
              <div className="grid grid-cols-3 gap-2.5">
                <div className="rounded-xl bg-[#E8F0FE] p-3">
                  <p className="text-[10px] font-semibold uppercase text-[#174EA6]">
                    Total Spend
                  </p>
                  <p className="font-mono-tabular mt-1 text-base font-bold text-[#0D2B5C]">
                    {formatInr(selectedCustomer.totalSpentInr)}
                  </p>
                </div>
                <div className="rounded-xl bg-[#F3E8FD] p-3">
                  <p className="text-[10px] font-semibold uppercase text-[#681DA8]">
                    Orders
                  </p>
                  <p className="font-mono-tabular mt-1 text-base font-bold text-[#3E0F66]">
                    {selectedCustomer.ordersCount}
                  </p>
                </div>
                <div className="rounded-xl bg-[#E6F4EA] p-3">
                  <p className="text-[10px] font-semibold uppercase text-[#0D652D]">
                    Units
                  </p>
                  <p className="font-mono-tabular mt-1 text-base font-bold text-[#063B1A]">
                    {selectedCustomer.unitsCount}
                  </p>
                </div>
              </div>

              {/* Purchased Products Breakdown */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                  Products Purchased ({selectedCustomer.products.length})
                </h4>
                <div className="mt-2.5 divide-y divide-slate-100 rounded-xl border border-slate-200/80">
                  {selectedCustomer.products.map((prod) => (
                    <div
                      key={prod.productId}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-[#0F172A]">
                          {prod.title}
                        </p>
                        <p className="font-mono-tabular text-[11px] text-[#64748B]">
                          {prod.quantity} {prod.quantity === 1 ? "unit" : "units"}
                        </p>
                      </div>
                      <span className="font-mono-tabular shrink-0 font-bold text-[#0F172A]">
                        {formatInr(prod.spentInr)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Order History Timeline */}
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-[#64748B]">
                  Order History ({selectedCustomerOrders.length})
                </h4>
                <div className="mt-2.5 space-y-2">
                  {selectedCustomerOrders.map((o) => (
                    <div
                      key={o.id}
                      className="rounded-xl border border-slate-200/80 bg-[#FAFAFC] px-3.5 py-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="truncate font-semibold text-[#0F172A]">
                          {o.productTitle}
                          {o.selectedVariant ? ` (${o.selectedVariant})` : ""}
                        </span>
                        <span className="font-mono-tabular shrink-0 font-bold text-[#0F172A]">
                          {formatInr(o.amountInr)}
                        </span>
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-[#64748B]">
                        <span className="font-mono-tabular">
                          UTR {o.utrNumber} · {formatIstDateTime(o.createdAt)} IST
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            o.status === "CONFIRMED" || o.status === "SHIPPED"
                              ? "bg-[#E6F4EA] text-[#0D652D]"
                              : o.status === "REJECTED"
                                ? "bg-[#FCE8E6] text-[#A50E0E]"
                                : "bg-[#FEF7E0] text-[#8F4D00]"
                          }`}
                        >
                          {o.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
