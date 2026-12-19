"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Check,
  Download,
  FileJson,
  FileSpreadsheet,
  PackageOpen,
  RefreshCw,
  Search,
  XCircle,
} from "lucide-react";
import type { CustomerAccount, Order, OrderStatus } from "@/types";
import {
  createOrderReceiptPdf,
  formatCurrency,
  formatTimestamp,
  ordersToCsv,
  triggerBlobDownload,
  triggerDownload,
} from "@/lib/format";
import { getEase, gsap, prefersReducedMotion } from "@/lib/motion/gsap";
import { useApp } from "@/components/AppProvider";

const STATUS_PILLS: Array<"all" | OrderStatus> = [
  "all",
  "confirmed",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
];

const STATUS_OPTIONS: OrderStatus[] = [
  "confirmed",
  "processing",
  "shipped",
  "delivered",
  "cancelled",
];

const FULFILLMENT_STEPS: OrderStatus[] = [
  "confirmed",
  "processing",
  "shipped",
  "delivered",
];

const STATUS_LABEL_STYLE: Record<OrderStatus, string> = {
  confirmed: "text-[var(--accent)] border-[var(--accent)]/40",
  processing: "text-[var(--mock)] border-[var(--mock)]/40",
  shipped: "text-[var(--ship)] border-[var(--ship)]/40",
  delivered: "text-[var(--live)] border-[var(--live)]/40",
  cancelled: "text-[var(--danger)] border-[var(--danger)]/40",
};

function OrdersContent() {
  const searchParams = useSearchParams();
  const highlightId = searchParams.get("highlight");
  const returnTo = searchParams.size
    ? `/orders?${searchParams.toString()}`
    : "/orders";

  const { pushToast, notifyOrderStatusUpdate } = useApp();
  const [orders, setOrders] = useState<Order[]>([]);
  const [statusFilter, setStatusFilter] = useState<"all" | OrderStatus>("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [account, setAccount] = useState<CustomerAccount | null>(null);
  const [authRequired, setAuthRequired] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session", { cache: "no-store" })
      .then(async (response) => {
        const data = (await response.json()) as {
          user: CustomerAccount | null;
        };
        if (active && response.ok) setAccount(data.user);
      })
      .catch(() => {
        if (active) setAccount(null);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (loading || orders.length === 0 || !listRef.current) return;
    const cards = listRef.current.querySelectorAll<HTMLElement>("[data-order-card]");
    if (!cards.length) return;
    if (prefersReducedMotion()) {
      gsap.fromTo(cards, { opacity: 0 }, { opacity: 1, duration: 0.2, stagger: 0.03 });
      return;
    }
    const ctx = gsap.context(() => {
      gsap.fromTo(
        cards,
        { opacity: 0, y: 14, clipPath: "inset(8% 0% 0% 0%)" },
        {
          opacity: 1,
          y: 0,
          clipPath: "inset(0% 0% 0% 0%)",
          duration: 0.42,
          stagger: 0.045,
          ease: getEase(),
          clearProps: "clipPath,transform,opacity",
        }
      );
    }, listRef);
    return () => ctx.revert();
  }, [loading, orders]);

  useEffect(() => {
    if (!highlightId || loading || !listRef.current) return;
    const highlightedOrder = Array.from(
      listRef.current.querySelectorAll<HTMLElement>("[data-order-id]")
    ).find((element) => element.dataset.orderId === highlightId);
    highlightedOrder?.scrollIntoView({
      behavior: prefersReducedMotion() ? "auto" : "smooth",
      block: "center",
    });
  }, [highlightId, loading, orders]);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const sp = new URLSearchParams();
      if (statusFilter !== "all") sp.set("status", statusFilter);
      if (search.trim()) sp.set("q", search.trim());
      const res = await fetch(`/api/orders?${sp.toString()}`, {
        cache: "no-store",
      });
      if (res.status === 401) {
        setOrders([]);
        setAuthRequired(true);
        return;
      }
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to fetch orders");
      }
      const data = await res.json();
      setAuthRequired(false);
      setOrders(data.orders || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load orders");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, search]);

  const downloadReceiptPdf = async (order: Order) => {
    try {
      const pdf = await createOrderReceiptPdf(order);
      triggerBlobDownload(`${order.orderId}-receipt.pdf`, pdf);
    } catch (err) {
      pushToast({
        title: "Receipt could not be downloaded",
        description:
          err instanceof Error ? err.message : "The PDF could not be generated.",
        variant: "error",
      });
    }
  };

  useEffect(() => {
    const t = window.setTimeout(loadOrders, search.trim() ? 200 : 0);
    return () => window.clearTimeout(t);
  }, [loadOrders, search]);

  const changeStatus = async (
    orderId: string,
    nextStatus: OrderStatus,
    prevStatus: OrderStatus
  ) => {
    if (nextStatus === prevStatus) return;
    try {
      const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to update order");

      setOrders((prev) =>
        prev.map((o) => (o.orderId === orderId ? data.order : o))
      );

      notifyOrderStatusUpdate(orderId, nextStatus);

      const toast = {
        title: `Order ${orderId} updated`,
        description: `Status updated to ${nextStatus}.`,
        variant: nextStatus === "cancelled" ? "warning" : "success",
        ...(account?.role === "admin"
          ? {
              undoLabel: "Undo",
              onUndo: () => changeStatus(orderId, prevStatus, nextStatus),
            }
          : {}),
      } as const;
      pushToast(toast);
    } catch (err) {
      pushToast({
        title: "Update failed",
        description: err instanceof Error ? err.message : "Unknown error",
        variant: "error",
      });
    }
  };

  const metrics = useMemo(() => {
    const totalValue = orders
      .filter((o) => o.status !== "cancelled")
      .reduce((sum, o) => sum + o.total, 0);
    const inTransit = orders.filter(
      (o) => o.status === "processing" || o.status === "shipped"
    ).length;
    const delivered = orders.filter((o) => o.status === "delivered").length;
    return { totalValue, inTransit, delivered };
  }, [orders]);

  return (
    <div className="max-w-[1600px] mx-auto px-5 sm:px-10 py-12 sm:py-16 space-y-12">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 border-b border-[var(--border)]">
        <div className="space-y-2.5">
          <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-[var(--accent)]">
            Private Client Ledger
          </p>
          <h1 className="font-serif font-light text-4xl sm:text-6xl leading-none text-[var(--ink)]">
            Order <span className="italic">archive</span>
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={orders.length === 0}
            onClick={() =>
              triggerDownload(
                "knurl-orders.csv",
                ordersToCsv(orders),
                "text/csv"
              )
            }
            className="btn-atelier-outline inline-flex items-center gap-2 px-5 py-2.5 text-[10px] disabled:opacity-40"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" strokeWidth={1.4} />
            CSV
          </button>
          <button
            type="button"
            disabled={orders.length === 0}
            onClick={() =>
              triggerDownload(
                "knurl-orders.json",
                JSON.stringify(orders, null, 2),
                "application/json"
              )
            }
            className="btn-atelier-outline inline-flex items-center gap-2 px-5 py-2.5 text-[10px] disabled:opacity-40"
          >
            <FileJson className="w-3.5 h-3.5" strokeWidth={1.4} />
            JSON
          </button>
          <button
            type="button"
            onClick={loadOrders}
            aria-label="Refresh archive"
            className="btn-maison inline-flex items-center gap-2 px-5 py-2.5 text-[10px]"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
              strokeWidth={1.4}
            />
            Refresh
          </button>
        </div>
      </div>

      {/* Hairline Figures Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 border-y border-[var(--border)] divide-y lg:divide-y-0 lg:divide-x divide-[var(--border)]">
        <ArchiveMetric label="Total Orders" value={String(orders.length).padStart(2, "0")} />
        <ArchiveMetric label="Active Value" value={formatCurrency(metrics.totalValue)} />
        <ArchiveMetric label="In Dispatch" value={String(metrics.inTransit).padStart(2, "0")} />
        <ArchiveMetric
          label="Delivered"
          value={String(metrics.delivered).padStart(2, "0")}
          highlight="live"
        />
      </div>

      {/* Search & Underline Filter Tabs */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-6">
        <div className="flex flex-wrap items-center gap-6 sm:gap-8">
          {STATUS_PILLS.map((st) => {
            const active = statusFilter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`relative min-h-11 px-1 pb-2 text-[10.5px] uppercase tracking-[0.2em] transition-colors ${
                  active
                    ? "text-[var(--ink)] font-medium"
                    : "text-[var(--muted)] hover:text-[var(--ink)]"
                }`}
              >
                {st}
                {active && (
                  <span
                    className="absolute inset-x-0 bottom-0 h-[1.5px] bg-[var(--accent)]"
                  />
                )}
              </button>
            );
          })}
        </div>

        <div className="relative flex items-center w-full xl:w-72 border-b border-[var(--border-strong)] focus-within:border-[var(--accent)] pb-1.5">
          <Search
            className="w-3.5 h-3.5 text-[var(--muted)] mr-2.5 shrink-0"
            strokeWidth={1.5}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search reference, client, email"
            className="w-full bg-transparent text-xs text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none"
          />
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="border-l-2 border-[var(--danger)] bg-[var(--surface-stone)] p-4 text-xs text-[var(--danger)]"
        >
          {error}
        </div>
      )}
      {authRequired && (
        <div className="border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-8 text-center space-y-4">
          <p className="font-serif text-2xl">Sign in to open your ledger.</p>
          <p className="text-sm text-[var(--ink-secondary)]">
            Your orders are private to your Maison Knurl account.
          </p>
          <Link
            href={`/account?returnTo=${encodeURIComponent(returnTo)}`}
            className="btn-maison min-h-11 inline-flex items-center gap-2 px-6 py-3 text-[10px]"
          >
            Sign in or create an account
          </Link>
        </div>
      )}

      {/* Archive List */}
      {authRequired ? null : loading ? (
        <div className="space-y-6">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 border border-[var(--border)] skeleton-shimmer" />
          ))}
        </div>
      ) : orders.length === 0 ? (
        <div className="border-y border-[var(--border)] py-24 px-6 text-center space-y-5">
          <PackageOpen
            className="w-8 h-8 text-[var(--muted)] mx-auto"
            strokeWidth={1.1}
          />
          <h2 className="font-serif italic text-3xl text-[var(--ink)]">
            No acquisitions recorded.
          </h2>
          <p className="text-xs text-[var(--ink-secondary)] max-w-md mx-auto">
            Clear your filter criteria or explore the Collection IV boutique.
          </p>
          <div className="flex items-center justify-center gap-4 pt-2">
            {(statusFilter !== "all" || search.trim()) && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter("all");
                  setSearch("");
                }}
                className="btn-atelier-outline px-6 py-2.5 text-[10px]"
              >
                Clear Filters
              </button>
            )}
            <Link href="/" className="btn-maison px-7 py-2.5 text-[10px]">
              Enter Boutique
            </Link>
          </div>
        </div>
      ) : (
        <div ref={listRef} className="space-y-6">
          {orders.map((order) => {
            const isHighlighted = highlightId === order.orderId;
            const currentStepIdx = FULFILLMENT_STEPS.indexOf(order.status);

            return (
              <article
                key={order.orderId}
                data-order-card=""
                data-order-id={order.orderId}
                className={`border bg-[var(--surface)] transition-colors ${
                  isHighlighted
                    ? "border-[var(--accent)] border-l-4 border-l-[var(--accent)]"
                    : "border-[var(--border)]"
                }`}
              >
                {/* Header */}
                <div className="px-6 sm:px-8 py-4 border-b border-[var(--border)] bg-[var(--surface-stone)]/55 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="font-mono text-xs sm:text-sm tracking-[0.12em] tabular-nums text-[var(--ink)]">
                      {order.orderId}
                    </span>
                    <span
                      className={`px-2.5 py-0.5 border font-mono text-[9.5px] uppercase tracking-[0.18em] ${
                        STATUS_LABEL_STYLE[order.status]
                      }`}
                    >
                      {order.status}
                    </span>
                    <span className="font-mono text-[10px] text-[var(--muted)]">
                      {formatTimestamp(order.createdAt)}
                    </span>
                  </div>

                  <div className="text-xs text-[var(--ink-secondary)]">
                    <span className="font-medium text-[var(--ink)]">
                      {order.customer.name}
                    </span>
                    <span className="mx-2 text-[var(--muted)]">·</span>
                    <span>{order.customer.city}</span>
                  </div>
                </div>

                {/* Body */}
                <div className="px-6 sm:px-8 py-6 space-y-7">
                  {order.status !== "cancelled" && (
                    <div className="grid grid-cols-4 gap-3 sm:gap-5">
                      {FULFILLMENT_STEPS.map((step, sIdx) => {
                        const done = sIdx <= currentStepIdx;
                        const active = sIdx === currentStepIdx;
                        return (
                          <div key={step} className="space-y-2">
                            <div className="h-[2px] w-full bg-[var(--border)] overflow-hidden">
                              <div
                                style={{ width: done ? "100%" : "0%" }}
                                className={`h-full transition-all duration-500 ${
                                  order.status === "delivered"
                                    ? "bg-[var(--live)]"
                                    : "bg-[var(--accent)]"
                                }`}
                              />
                            </div>
                            <p
                              className={`inline-flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.16em] ${
                                active
                                  ? "text-[var(--ink)] font-medium"
                                  : done
                                  ? "text-[var(--ink-secondary)]"
                                  : "text-[var(--muted)]"
                              }`}
                            >
                              {done && (
                                <Check
                                  className={`w-2.5 h-2.5 ${
                                    order.status === "delivered"
                                      ? "text-[var(--live)]"
                                      : "text-[var(--accent)]"
                                  }`}
                                />
                              )}
                              {step}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-5">
                    {order.items.map((item) => (
                      <div key={item.productId} className="flex items-center gap-3.5">
                        <div className="w-14 h-16 bg-[var(--surface-stone)] overflow-hidden shrink-0">
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div>
                          <p className="font-serif text-lg leading-tight text-[var(--ink)] max-w-[210px] truncate">
                            {item.name}
                          </p>
                          <p className="font-mono text-[9.5px] text-[var(--muted)] tracking-[0.12em] mt-0.5 tabular-nums">
                            QTY {item.quantity} · {formatCurrency(item.price)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Footer */}
                <div className="px-6 sm:px-8 py-4 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-baseline gap-3">
                    <span className="font-mono text-[9.5px] uppercase tracking-[0.2em] text-[var(--muted)]">
                      Total
                    </span>
                    <span className="font-serif text-2xl sm:text-3xl font-light tabular-nums">
                      {formatCurrency(order.total)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-4">
                    {account?.role === "admin" && (
                      <label className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--muted)]">
                        <span className="hidden sm:inline">Stage</span>
                        <select
                          aria-label={`Update status for ${order.orderId}`}
                          value={order.status}
                          onChange={(e) =>
                            changeStatus(
                              order.orderId,
                              e.target.value as OrderStatus,
                              order.status
                            )
                          }
                          className="bg-transparent border-b border-[var(--border-strong)] py-1 pr-1 text-[var(--ink)] uppercase text-[10px] tracking-[0.14em] focus:outline-none focus:border-[var(--accent)] cursor-pointer"
                        >
                          {STATUS_OPTIONS.map((opt) => (
                            <option
                              key={opt}
                              value={opt}
                              className="bg-[var(--surface)] text-[var(--ink)]"
                            >
                              {opt}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    <button
                      type="button"
                      onClick={() => void downloadReceiptPdf(order)}
                      className="min-h-11 inline-flex items-center gap-1.5 px-2 text-[10px] uppercase tracking-[0.14em] text-[var(--ink)] hover:text-[var(--accent)]"
                    >
                      <Download className="w-3 h-3" strokeWidth={1.5} />
                      Receipt PDF
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        triggerDownload(
                          `${order.orderId}.csv`,
                          ordersToCsv([order]),
                          "text/csv"
                        )
                      }
                      className="min-h-11 inline-flex items-center gap-1.5 px-2 text-[10px] uppercase tracking-[0.14em] text-[var(--ink)] hover:text-[var(--accent)]"
                    >
                      <FileSpreadsheet className="w-3 h-3" strokeWidth={1.5} />
                      CSV
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        triggerDownload(
                          `${order.orderId}.json`,
                          JSON.stringify(order, null, 2),
                          "application/json"
                        )
                      }
                      className="min-h-11 inline-flex items-center gap-1.5 px-2 text-[10px] uppercase tracking-[0.14em] text-[var(--ink)] hover:text-[var(--accent)]"
                    >
                      <FileJson className="w-3 h-3" strokeWidth={1.5} />
                      JSON
                    </button>

                    {(account?.role === "admin"
                      ? order.status !== "cancelled" && order.status !== "delivered"
                      : order.status === "confirmed" || order.status === "processing") && (
                        <button
                          type="button"
                          onClick={() =>
                            changeStatus(order.orderId, "cancelled", order.status)
                          }
                          className="inline-flex items-center gap-1 text-[10px] uppercase tracking-[0.18em] text-[var(--danger)] hover:opacity-75 transition-opacity"
                        >
                          <XCircle className="w-3 h-3" strokeWidth={1.5} />
                          Cancel
                        </button>
                      )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

function ArchiveMetric({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string;
  highlight?: "live";
}) {
  return (
    <div className="px-6 py-7 space-y-1.5">
      <p className="font-mono text-[9.5px] uppercase tracking-[0.22em] text-[var(--muted)]">
        {label}
      </p>
      <p
        className={`font-serif font-light text-4xl sm:text-5xl tabular-nums ${
          highlight === "live" ? "text-[var(--live)]" : "text-[var(--ink)]"
        }`}
      >
        {value}
      </p>
    </div>
  );
}

export default function OrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-[1600px] mx-auto px-10 py-28 text-center font-serif italic text-xl text-[var(--muted)]">
          Opening archive…
        </div>
      }
    >
      <OrdersContent />
    </Suspense>
  );
}
