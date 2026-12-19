import type { Order } from "@/types";

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function generateOrderId(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const bytes = new Uint32Array(1);
  globalThis.crypto.getRandomValues(bytes);
  const rand = 1000 + (bytes[0]! % 9000);
  return `KNL-${y}${m}${d}-${rand}`;
}

export function formatTimestamp(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function formatTimeOnly(iso: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      hour12: false,
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function truncateToken(token: string): string {
  if (token.length <= 18) return token;
  return `${token.slice(0, 10)}…${token.slice(-6)}`;
}

export async function createOrderReceiptPdf(order: Order): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 18;
  const burgundy: [number, number, number] = [78, 15, 29];
  const ink: [number, number, number] = [33, 27, 28];
  const muted: [number, number, number] = [119, 108, 110];
  const rule: [number, number, number] = [220, 214, 209];
  const gold: [number, number, number] = [190, 157, 105];
  let y = 0;

  const drawHeader = (continued = false) => {
    const height = continued ? 29 : 48;
    pdf.setFillColor(...burgundy);
    pdf.rect(0, 0, pageWidth, height, "F");
    pdf.setDrawColor(248, 243, 237);
    pdf.setLineWidth(0.35);
    const cx = margin + 7;
    const cy = continued ? 14.5 : 24;
    const radius = continued ? 6.5 : 10;
    pdf.line(cx, cy - radius, cx + radius, cy);
    pdf.line(cx + radius, cy, cx, cy + radius);
    pdf.line(cx, cy + radius, cx - radius, cy);
    pdf.line(cx - radius, cy, cx, cy - radius);
    pdf.setDrawColor(...gold);
    pdf.setLineWidth(0.25);
    pdf.line(cx, cy - radius * 0.52, cx + radius * 0.52, cy);
    pdf.line(cx + radius * 0.52, cy, cx, cy + radius * 0.52);
    pdf.line(cx, cy + radius * 0.52, cx - radius * 0.52, cy);
    pdf.line(cx - radius * 0.52, cy, cx, cy - radius * 0.52);

    pdf.setTextColor(250, 249, 247);
    pdf.setFont("times", "normal");
    pdf.setFontSize(continued ? 15 : 19);
    pdf.text("MAISON KNURL", margin + 23, continued ? 16.5 : 22);
    pdf.setTextColor(225, 209, 211);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    pdf.text(
      continued ? "PURCHASE RECORD · CONTINUED" : "PRECISION HARDWARE & WORKSPACE GEAR",
      margin + 23,
      continued ? 22 : 29
    );
    if (!continued) {
      pdf.setTextColor(250, 249, 247);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.text("PURCHASE", pageWidth - margin, 21, { align: "right" });
      pdf.setFont("times", "italic");
      pdf.setFontSize(18);
      pdf.text("record", pageWidth - margin, 30, { align: "right" });
    }
  };

  const drawTableHeader = () => {
    pdf.setFillColor(243, 239, 234);
    pdf.rect(margin, y - 5, pageWidth - margin * 2, 10, "F");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(7);
    pdf.setTextColor(...muted);
    pdf.text("OBJECT", margin + 3, y + 1);
    pdf.text("QTY", pageWidth - 79, y + 1, { align: "right" });
    pdf.text("UNIT", pageWidth - 47, y + 1, { align: "right" });
    pdf.text("TOTAL", pageWidth - margin - 3, y + 1, { align: "right" });
    y += 11;
  };

  const startContinuationPage = () => {
    pdf.addPage();
    drawHeader(true);
    y = 40;
    drawTableHeader();
  };

  drawHeader();
  pdf.setTextColor(...muted);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7);
  pdf.text("ORDER REFERENCE", margin, 60);
  pdf.text("DATE RECORDED", pageWidth / 2 + 5, 60);
  pdf.text("STATUS", pageWidth - margin, 60, { align: "right" });
  pdf.setTextColor(...ink);
  pdf.setFont("courier", "normal");
  pdf.setFontSize(10);
  pdf.text(order.orderId, margin, 67);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  pdf.text(new Date(order.createdAt).toLocaleDateString("en-US"), pageWidth / 2 + 5, 67);
  pdf.setTextColor(...burgundy);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8);
  pdf.text(order.status.toUpperCase(), pageWidth - margin, 67, { align: "right" });

  pdf.setDrawColor(...rule);
  pdf.line(margin, 74, pageWidth - margin, 74);
  pdf.setTextColor(...muted);
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(7);
  pdf.text("DISPATCH TO", margin, 83);
  pdf.setTextColor(...ink);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(9);
  const customerLines = pdf.splitTextToSize(
    [
      order.customer.name,
      order.customer.address,
      `${order.customer.city} ${order.customer.postalCode}`,
      order.customer.email,
      order.customer.phone,
    ].filter(Boolean).join("\n"),
    pageWidth - margin * 2
  );
  pdf.text(customerLines, margin, 90, { lineHeightFactor: 1.35 });

  y = 90 + customerLines.length * 4.2 + 10;
  pdf.setTextColor(...ink);
  pdf.setFont("times", "normal");
  pdf.setFontSize(15);
  pdf.text("Order contents", margin, y);
  y += 9;
  drawTableHeader();

  for (const item of order.items) {
    const nameLines = pdf.splitTextToSize(`${item.name}  ·  ${item.sku}`, 91);
    const rowHeight = Math.max(12, nameLines.length * 4.2 + 5);
    if (y + rowHeight > pageHeight - 37) {
      startContinuationPage();
    }
    pdf.setTextColor(...ink);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.5);
    pdf.text(nameLines, margin + 3, y, { lineHeightFactor: 1.3 });
    pdf.setFont("courier", "normal");
    pdf.setFontSize(8);
    pdf.text(String(item.quantity), pageWidth - 79, y, { align: "right" });
    pdf.text(formatCurrency(item.price), pageWidth - 47, y, { align: "right" });
    pdf.text(formatCurrency(item.quantity * item.price), pageWidth - margin - 3, y, {
      align: "right",
    });
    y += rowHeight;
    pdf.setDrawColor(...rule);
    pdf.line(margin, y - 2, pageWidth - margin, y - 2);
  }

  if (y + 47 > pageHeight - 20) {
    startContinuationPage();
  }
  y += 5;
  const totalX = pageWidth - margin - 3;
  for (const [label, value] of [
    ["Subtotal", formatCurrency(order.subtotal)],
    ["Tax", formatCurrency(order.tax)],
  ]) {
    pdf.setTextColor(...muted);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.5);
    pdf.text(label, pageWidth - 75, y);
    pdf.setTextColor(...ink);
    pdf.setFont("courier", "normal");
    pdf.text(value, totalX, y, { align: "right" });
    y += 7;
  }

  pdf.setDrawColor(...burgundy);
  pdf.setLineWidth(0.5);
  pdf.line(pageWidth - 78, y - 2, pageWidth - margin, y - 2);
  pdf.setTextColor(...burgundy);
  pdf.setFont("times", "normal");
  pdf.setFontSize(16);
  pdf.text("Order total", pageWidth - 75, y + 7);
  pdf.setFont("courier", "normal");
  pdf.setFontSize(13);
  pdf.text(formatCurrency(order.total), totalX, y + 7, { align: "right" });
  pdf.setTextColor(...muted);
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7.5);
  pdf.text("Demo order · No payment collected", margin, y + 7);

  const pageCount = pdf.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    pdf.setPage(page);
    pdf.setDrawColor(...rule);
    pdf.setLineWidth(0.25);
    pdf.line(margin, pageHeight - 15, pageWidth - margin, pageHeight - 15);
    pdf.setTextColor(...muted);
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(7);
    pdf.text("MAISON KNURL  ·  ORDER RECORD", margin, pageHeight - 9);
    pdf.text(`${page} / ${pageCount}`, pageWidth - margin, pageHeight - 9, {
      align: "right",
    });
  }

  pdf.setProperties({
    title: `Maison Knurl receipt ${order.orderId}`,
    subject: "Order receipt",
    creator: "Maison Knurl",
  });
  return pdf.output("blob");
}

export function ordersToCsv(orders: Order[]): string {
  const header = [
    "Order ID",
    "Date",
    "Status",
    "Customer",
    "Email",
    "Items",
    "Subtotal",
    "Tax",
    "Total",
  ];
  const esc = (v: string | number) => `"${String(v).replaceAll('"', '""')}"`;
  const rows = orders.map((o) =>
    [
      o.orderId,
      o.createdAt,
      o.status,
      o.customer.name,
      o.customer.email,
      o.items.map((i) => `${i.name} x${i.quantity}`).join("; "),
      o.subtotal.toFixed(2),
      o.tax.toFixed(2),
      o.total.toFixed(2),
    ]
      .map(esc)
      .join(",")
  );
  return [header.map(esc).join(","), ...rows].join("\n");
}

export function triggerDownload(filename: string, content: string, mime: string) {
  triggerBlobDownload(filename, new Blob([content], { type: mime }));
}

export function triggerBlobDownload(filename: string, blob: Blob) {
  if (typeof document === "undefined") {
    throw new Error("Downloads are only available in a browser.");
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
