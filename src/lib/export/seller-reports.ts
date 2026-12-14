"use client";

import { formatIstDateTime } from "@/lib/time";
import type { Order, StudioSubscriber } from "@/types/domain";

export interface ReportSellerMeta {
  businessName: string;
  slug: string;
  contactEmail?: string;
  contactPhone?: string;
}

export type ReportScope = "full" | "orders" | "customers";
export type ReportFormat = "pdf" | "excel" | "csv";

export interface CustomerDirectoryRow {
  key: string;
  name: string;
  phone: string;
  email: string;
  city: string;
  state: string;
  pincode: string;
  totalOrders: number;
  confirmedOrders: number;
  unitsBought: number;
  totalSpentInr: number;
  productsBought: string;
  lastProduct: string;
  firstOrderAt: string;
  lastOrderAt: string;
}

/**
 * Neutralizes CSV / Excel formula injection (cells starting with =, +, -, @, tab, or CR).
 */
export function sanitizeSpreadsheetText(raw: string): string {
  if (/^[=+\-@\t\r]/.test(raw)) {
    return `'${raw}`;
  }
  return raw;
}

export function csvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const str =
    typeof value === "number" ? String(value) : sanitizeSpreadsheetText(String(value));
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function sanitizeFilePart(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, "-")
      .replace(/^-+|-+$/g, "") || "store"
  );
}

function triggerBlobDownload(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function formatPdfInr(amount: number): string {
  return `Rs. ${amount.toLocaleString("en-IN")}`;
}

export function buildCustomerDirectory(orders: Order[]): CustomerDirectoryRow[] {
  const map = new Map<
    string,
    CustomerDirectoryRow & { productMap: Map<string, number> }
  >();
  const sorted = [...orders].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );

  for (const o of sorted) {
    const cleanPhone = o.buyerPhone.replace(/\D/g, "").slice(-10);
    const cleanEmail = o.buyerEmail.trim().toLowerCase();
    const key = cleanPhone || cleanEmail || o.id;
    const isConfirmed = o.status === "CONFIRMED" || o.status === "SHIPPED";
    const qty = Math.max(1, o.quantity ?? 1);
    const itemLabel = o.selectedVariant
      ? `${o.productTitle} (${o.selectedVariant})`
      : o.productTitle;

    const existing = map.get(key);
    if (!existing) {
      const productMap = new Map<string, number>([[itemLabel, qty]]);
      map.set(key, {
        key,
        name: o.buyerName.trim(),
        phone: o.buyerPhone.trim(),
        email: o.buyerEmail.trim(),
        city: o.shippingAddress?.city || "",
        state: o.shippingAddress?.state || "",
        pincode: o.shippingAddress?.pincode || "",
        totalOrders: 1,
        confirmedOrders: isConfirmed ? 1 : 0,
        unitsBought: qty,
        totalSpentInr: isConfirmed ? o.amountInr : 0,
        productsBought: "",
        lastProduct: itemLabel,
        firstOrderAt: o.createdAt,
        lastOrderAt: o.createdAt,
        productMap,
      });
    } else {
      existing.totalOrders += 1;
      existing.unitsBought += qty;
      existing.productMap.set(
        itemLabel,
        (existing.productMap.get(itemLabel) ?? 0) + qty
      );
      if (new Date(o.createdAt).getTime() < new Date(existing.firstOrderAt).getTime()) {
        existing.firstOrderAt = o.createdAt;
      }
      if (isConfirmed) {
        existing.confirmedOrders += 1;
        existing.totalSpentInr += o.amountInr;
      }
      if (!existing.city && o.shippingAddress?.city) {
        existing.city = o.shippingAddress.city;
        existing.state = o.shippingAddress.state;
        existing.pincode = o.shippingAddress.pincode;
      }
    }
  }

  return Array.from(map.values())
    .map(({ productMap, ...row }) => ({
      ...row,
      productsBought: Array.from(productMap.entries())
        .map(([label, q]) => `${label} x${q}`)
        .join(", "),
    }))
    .sort(
      (a, b) =>
        b.totalSpentInr - a.totalSpentInr ||
        b.totalOrders - a.totalOrders ||
        new Date(b.lastOrderAt).getTime() - new Date(a.lastOrderAt).getTime()
    );
}

function buildReportSummary(orders: Order[]) {
  const customers = buildCustomerDirectory(orders);
  const confirmedOrders = orders.filter(
    (o) => o.status === "CONFIRMED" || o.status === "SHIPPED"
  );
  const pendingOrders = orders.filter((o) => o.status === "PENDING");
  const rejectedOrders = orders.filter((o) => o.status === "REJECTED");

  const confirmedRev = confirmedOrders.reduce((s, o) => s + o.amountInr, 0);
  const pendingRev = pendingOrders.reduce((s, o) => s + o.amountInr, 0);
  const avgOrder =
    confirmedOrders.length > 0
      ? Math.round(confirmedRev / confirmedOrders.length)
      : 0;

  const productMap = new Map<
    string,
    { title: string; units: number; revenue: number }
  >();
  for (const o of confirmedOrders) {
    const qty = Math.max(1, o.quantity ?? 1);
    const prev = productMap.get(o.productId);
    if (prev) {
      prev.units += qty;
      prev.revenue += o.amountInr;
    } else {
      productMap.set(o.productId, {
        title: o.productTitle,
        units: qty,
        revenue: o.amountInr,
      });
    }
  }
  const topProducts = Array.from(productMap.values()).sort(
    (a, b) => b.revenue - a.revenue || b.units - a.units
  );

  return {
    customers,
    confirmedOrders,
    pendingOrders,
    rejectedOrders,
    confirmedRev,
    pendingRev,
    avgOrder,
    topProducts,
  };
}

const ORDER_HEADERS = [
  "Order ID",
  "Status",
  "Created (IST)",
  "Confirmed (IST)",
  "Shipped (IST)",
  "Product",
  "Variant",
  "Quantity",
  "Type",
  "Fulfillment",
  "Amount (INR)",
  "12-Digit UTR",
  "Buyer Name",
  "Buyer Email",
  "Buyer Phone",
  "Address",
  "City",
  "State",
  "PIN Code",
  "Tracking Number",
  "Tracking URL",
  "Verified Via",
] as const;

function buildOrderRowValues(o: Order): Array<string | number> {
  const effectiveFulfillment =
    o.fulfillmentMode ||
    (o.productType === "BOTH"
      ? o.shippingAddress
        ? "PHYSICAL"
        : "PICKUP"
      : o.productType);

  return [
    o.id,
    o.status,
    formatIstDateTime(o.createdAt),
    o.confirmedAt ? formatIstDateTime(o.confirmedAt) : "",
    o.shippedAt ? formatIstDateTime(o.shippedAt) : "",
    o.productTitle,
    o.selectedVariant || "",
    Math.max(1, o.quantity ?? 1),
    o.productType,
    effectiveFulfillment,
    o.amountInr,
    o.utrNumber,
    o.buyerName,
    o.buyerEmail,
    o.buyerPhone,
    o.shippingAddress?.line1 || "",
    o.shippingAddress?.city || "",
    o.shippingAddress?.state || "",
    o.shippingAddress?.pincode || "",
    o.trackingNumber || "",
    o.trackingUrl || "",
    o.verifiedVia || "",
  ];
}

const CUSTOMER_HEADERS = [
  "Customer Name",
  "Customer Type",
  "Phone",
  "Email",
  "City",
  "State",
  "PIN Code",
  "Total Orders",
  "Confirmed Orders",
  "Units Purchased",
  "Total Spent (INR)",
  "Products Purchased",
  "Last Product Bought",
  "First Order (IST)",
  "Last Order (IST)",
] as const;

function buildCustomerRowValues(c: CustomerDirectoryRow): Array<string | number> {
  const isRepeat = c.confirmedOrders > 1 || c.totalOrders > 1;
  return [
    c.name,
    isRepeat ? `Repeat (${c.totalOrders} orders)` : "1st Order",
    c.phone,
    c.email,
    c.city,
    c.state,
    c.pincode,
    c.totalOrders,
    c.confirmedOrders,
    c.unitsBought,
    c.totalSpentInr,
    c.productsBought || c.lastProduct,
    c.lastProduct,
    formatIstDateTime(c.firstOrderAt),
    formatIstDateTime(c.lastOrderAt),
  ];
}

function tsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const raw =
    typeof value === "number" ? String(value) : sanitizeSpreadsheetText(String(value));
  return raw.replace(/[\t\r\n]+/g, " ");
}

function toTsvLine(values: readonly (string | number | null | undefined)[]): string {
  return values.map(tsvCell).join("\t");
}

/**
 * Formats the seller's customer CRM directory as tab-separated values (TSV)
 * so pasting into Google Sheets or Microsoft Excel populates columns cleanly.
 */
export function buildCustomersTsvForSheets(orders: Order[]): string {
  const customers = buildCustomerDirectory(orders);
  const lines: string[] = [toTsvLine(CUSTOMER_HEADERS)];
  for (const c of customers) {
    lines.push(toTsvLine(buildCustomerRowValues(c)));
  }
  return lines.join("\n");
}

const SUBSCRIBER_HEADERS = [
  "Subscriber Name",
  "Email",
  "Phone",
  "Push Alerts",
  "Subscribed (IST)",
] as const;

function buildSubscriberRowValues(s: StudioSubscriber): Array<string | number> {
  return [
    s.name,
    s.email,
    s.phone ? `+91 ${s.phone}` : "",
    s.pushEnabled ? "Active" : "Email / Contact",
    formatIstDateTime(s.createdAt),
  ];
}

export async function exportSubscribersReport(params: {
  format: "excel" | "csv" | "tsv";
  subscribers: StudioSubscriber[];
  seller: ReportSellerMeta;
}): Promise<string | void> {
  if (params.format === "tsv") {
    const lines = [
      toTsvLine(SUBSCRIBER_HEADERS),
      ...params.subscribers.map((s) => toTsvLine(buildSubscriberRowValues(s))),
    ];
    return lines.join("\n");
  }

  const slugPart = sanitizeFilePart(params.seller.slug);

  if (params.format === "csv") {
    const lines = [
      toCsvLine(SUBSCRIBER_HEADERS),
      ...params.subscribers.map((s) => toCsvLine(buildSubscriberRowValues(s))),
    ];
    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    triggerBlobDownload(`${slugPart}-subscribers.csv`, blob);
    return;
  }

  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const sheet = {
    sheet: "Subscribers",
    data: [
      SUBSCRIBER_HEADERS.map((h) => ({ value: h, fontWeight: "bold" as const })),
      ...params.subscribers.map((s) =>
        buildSubscriberRowValues(s).map((v) =>
          typeof v === "number"
            ? { value: v, type: Number }
            : { value: sanitizeSpreadsheetText(v) }
        )
      ),
    ],
  };
  await writeXlsxFile([sheet]).toFile(`${slugPart}-subscribers.xlsx`);
}

function toCsvLine(values: readonly (string | number | null | undefined)[]): string {
  return values.map(csvCell).join(",");
}

export async function exportSellerReport(params: {
  scope: ReportScope;
  format: ReportFormat;
  orders: Order[];
  seller: ReportSellerMeta;
  periodLabel: string;
  periodSlug: string;
  statusLabel: string;
}) {
  const slugPart = sanitizeFilePart(params.seller.slug);
  const periodPart = sanitizeFilePart(params.periodSlug);
  const scopePart =
    params.scope === "full"
      ? "full-report"
      : params.scope === "customers"
        ? "customers"
        : "orders";

  if (params.format === "csv") {
    const lines: string[] = [];
    if (params.scope === "orders") {
      lines.push(toCsvLine(ORDER_HEADERS));
      for (const o of params.orders) {
        lines.push(toCsvLine(buildOrderRowValues(o)));
      }
    } else if (params.scope === "customers") {
      const customers = buildCustomerDirectory(params.orders);
      lines.push(toCsvLine(CUSTOMER_HEADERS));
      for (const c of customers) {
        lines.push(toCsvLine(buildCustomerRowValues(c)));
      }
    } else {
      const summary = buildReportSummary(params.orders);
      lines.push(toCsvLine(["Store", params.seller.businessName]));
      lines.push(toCsvLine(["Period", params.periodLabel]));
      lines.push(toCsvLine(["Status Filter", params.statusLabel]));
      lines.push(toCsvLine(["Confirmed Revenue (INR)", summary.confirmedRev]));
      lines.push(toCsvLine(["Confirmed Orders", summary.confirmedOrders.length]));
      lines.push(toCsvLine(["Pending Pipeline (INR)", summary.pendingRev]));
      lines.push(toCsvLine(["Pending Orders", summary.pendingOrders.length]));
      lines.push(toCsvLine(["Rejected Orders", summary.rejectedOrders.length]));
      lines.push(toCsvLine(["Average Order Value (INR)", summary.avgOrder]));
      lines.push(toCsvLine(["Unique Customers", summary.customers.length]));
      lines.push("");
      lines.push(toCsvLine(["TOP PRODUCTS"]));
      lines.push(toCsvLine(["Product", "Units Sold", "Confirmed Revenue (INR)"]));
      for (const p of summary.topProducts) {
        lines.push(toCsvLine([p.title, p.units, p.revenue]));
      }
      lines.push("");
      lines.push(toCsvLine(["ORDERS"]));
      lines.push(toCsvLine(ORDER_HEADERS));
      for (const o of params.orders) {
        lines.push(toCsvLine(buildOrderRowValues(o)));
      }
      lines.push("");
      lines.push(toCsvLine(["CUSTOMERS"]));
      lines.push(toCsvLine(CUSTOMER_HEADERS));
      for (const c of summary.customers) {
        lines.push(toCsvLine(buildCustomerRowValues(c)));
      }
    }

    const blob = new Blob(["\uFEFF" + lines.join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    });
    triggerBlobDownload(`${slugPart}-${scopePart}-${periodPart}.csv`, blob);
    return;
  }

  if (params.format === "excel") {
    const { default: writeXlsxFile } = await import("write-excel-file/browser");
    const toHeaderRow = (headers: readonly string[]) =>
      headers.map((h) => ({ value: h, fontWeight: "bold" as const }));
    const toDataRow = (values: Array<string | number>) =>
      values.map((v) =>
        typeof v === "number"
          ? { value: v, type: Number }
          : { value: sanitizeSpreadsheetText(v) }
      );

    const summary = buildReportSummary(params.orders);

    const ordersSheet = {
      sheet: "Orders",
      data: [
        toHeaderRow(ORDER_HEADERS),
        ...params.orders.map((o) => toDataRow(buildOrderRowValues(o))),
      ],
    };

    const customersSheet = {
      sheet: "Customers",
      data: [
        toHeaderRow(CUSTOMER_HEADERS),
        ...summary.customers.map((c) => toDataRow(buildCustomerRowValues(c))),
      ],
    };

    const summarySheet = {
      sheet: "Summary & Products",
      data: [
        toHeaderRow(["Metric", "Value"]),
        toDataRow(["Store", params.seller.businessName]),
        toDataRow(["Period", params.periodLabel]),
        toDataRow(["Status Filter", params.statusLabel]),
        toDataRow(["Confirmed Revenue (INR)", summary.confirmedRev]),
        toDataRow(["Confirmed Orders", summary.confirmedOrders.length]),
        toDataRow(["Pending Pipeline (INR)", summary.pendingRev]),
        toDataRow(["Pending Orders", summary.pendingOrders.length]),
        toDataRow(["Rejected Orders", summary.rejectedOrders.length]),
        toDataRow(["Average Order Value (INR)", summary.avgOrder]),
        toDataRow(["Unique Customers", summary.customers.length]),
        [],
        toHeaderRow(["Top Products", "Units Sold", "Confirmed Revenue (INR)"]),
        ...summary.topProducts.map((p) =>
          toDataRow([p.title, p.units, p.revenue])
        ),
      ],
    };

    const sheets =
      params.scope === "full"
        ? [summarySheet, ordersSheet, customersSheet]
        : params.scope === "customers"
          ? [customersSheet]
          : [ordersSheet];

    await writeXlsxFile(sheets).toFile(
      `${slugPart}-${scopePart}-${periodPart}.xlsx`
    );
    return;
  }

  // PDF format
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
  ]);

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const summary = buildReportSummary(params.orders);

  const reportTitle =
    params.scope === "full"
      ? "Sales & Customer Report"
      : params.scope === "customers"
        ? "Customer Directory Report"
        : "Orders Ledger Report";

  // Header
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(17, 17, 17);
  doc.text(params.seller.businessName || "Gloombook Studio", 14, 18);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.setTextColor(82, 82, 91);
  const contactLine = [
    params.seller.slug ? `gloombook.app/gloombook/${params.seller.slug}` : "",
    params.seller.contactPhone ? `+91 ${params.seller.contactPhone}` : "",
    params.seller.contactEmail || "",
  ]
    .filter(Boolean)
    .join("  |  ");
  if (contactLine) {
    doc.text(contactLine, 14, 24);
  }

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(17, 17, 17);
  doc.text(
    `${reportTitle} — ${params.periodLabel}${params.statusLabel !== "All" ? ` (${params.statusLabel})` : ""}`,
    14,
    31
  );

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(113, 113, 122);
  doc.text(
    `Generated ${formatIstDateTime(new Date().toISOString())} IST`,
    pageWidth - 14,
    18,
    { align: "right" }
  );

  type PdfWithTable = typeof doc & { lastAutoTable?: { finalY: number } };
  const getLastY = () => (doc as PdfWithTable).lastAutoTable?.finalY ?? 34;

  let nextStartY = 35;

  if (params.scope === "full") {
    autoTable(doc, {
      startY: nextStartY,
      head: [
        [
          "Confirmed Revenue",
          "Confirmed Orders",
          "Pending Pipeline",
          "Rejected",
          "Avg Order Value",
          "Unique Customers",
        ],
      ],
      body: [
        [
          formatPdfInr(summary.confirmedRev),
          String(summary.confirmedOrders.length),
          `${formatPdfInr(summary.pendingRev)} (${summary.pendingOrders.length})`,
          String(summary.rejectedOrders.length),
          formatPdfInr(summary.avgOrder),
          String(summary.customers.length),
        ],
      ],
      styles: { fontSize: 8.5, cellPadding: 2.5, textColor: [17, 17, 17] },
      headStyles: { fillColor: [17, 17, 17], textColor: [255, 255, 255] },
      theme: "grid",
    });

    if (summary.topProducts.length > 0) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.setTextColor(17, 17, 17);
      doc.text("Product Performance (Confirmed)", 14, getLastY() + 8);

      autoTable(doc, {
        startY: getLastY() + 11,
        head: [["Product", "Units Sold", "Revenue"]],
        body: summary.topProducts.map((p) => [
          p.title,
          String(p.units),
          formatPdfInr(p.revenue),
        ]),
        styles: { fontSize: 8, cellPadding: 2.2, textColor: [17, 17, 17] },
        headStyles: { fillColor: [244, 244, 245], textColor: [17, 17, 17] },
        theme: "striped",
      });
    }
    nextStartY = getLastY() + 9;
  }

  if (params.scope === "full" || params.scope === "orders") {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(17, 17, 17);
    doc.text(`Order Details (${params.orders.length})`, 14, nextStartY);

    autoTable(doc, {
      startY: nextStartY + 3,
      head: [
        [
          "Order #",
          "Date (IST)",
          "Status",
          "Product",
          "Qty",
          "Amount",
          "UTR",
          "Customer",
          "City / PIN",
        ],
      ],
      body:
        params.orders.length > 0
          ? params.orders.map((o) => [
              o.id.slice(0, 8).toUpperCase(),
              formatIstDateTime(o.createdAt),
              o.status,
              o.selectedVariant
                ? `${o.productTitle} (${o.selectedVariant})`
                : o.productTitle,
              String(Math.max(1, o.quantity ?? 1)),
              formatPdfInr(o.amountInr),
              o.utrNumber,
              `${o.buyerName}\n${o.buyerPhone}`,
              o.shippingAddress
                ? `${o.shippingAddress.city} ${o.shippingAddress.pincode}`
                : "Store Pickup / Digital",
            ])
          : [["—", "No orders in selected period", "", "", "", "", "", "", ""]],
      styles: {
        fontSize: 7.5,
        cellPadding: 2,
        textColor: [17, 17, 17],
        overflow: "linebreak",
      },
      headStyles: { fillColor: [17, 17, 17], textColor: [255, 255, 255] },
      theme: "striped",
    });
    nextStartY = getLastY() + 9;
  }

  if (params.scope === "full" || params.scope === "customers") {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(17, 17, 17);
    doc.text(`Customer Directory (${summary.customers.length})`, 14, nextStartY);

    autoTable(doc, {
      startY: nextStartY + 3,
      head: [
        [
          "Customer",
          "Type",
          "Phone",
          "Email",
          "Location",
          "Products Purchased",
          "Orders",
          "Total Spent",
        ],
      ],
      body:
        summary.customers.length > 0
          ? summary.customers.map((c) => [
              c.name,
              c.confirmedOrders > 1 || c.totalOrders > 1 ? "Repeat" : "1st Order",
              c.phone,
              c.email,
              c.city ? `${c.city}${c.pincode ? ` (${c.pincode})` : ""}` : "—",
              c.productsBought || c.lastProduct,
              `${c.confirmedOrders}/${c.totalOrders}`,
              formatPdfInr(c.totalSpentInr),
            ])
          : [["—", "No customers in selected period", "", "", "", "", "", ""]],
      styles: {
        fontSize: 7.5,
        cellPadding: 2,
        textColor: [17, 17, 17],
        overflow: "linebreak",
      },
      headStyles: { fillColor: [244, 244, 245], textColor: [17, 17, 17] },
      theme: "striped",
    });
  }

  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(113, 113, 122);
    doc.text(
      `Gloombook Report  |  Page ${i} of ${totalPages}`,
      pageWidth / 2,
      doc.internal.pageSize.getHeight() - 8,
      { align: "center" }
    );
  }

  doc.save(`${slugPart}-${scopePart}-${periodPart}.pdf`);
}
