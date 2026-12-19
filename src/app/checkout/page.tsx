"use client";

import React, { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Bell,
  BellOff,
  Check,
  Copy,
  Download,
  FileJson,
  FileSpreadsheet,
  Loader2,
  Lock,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { useApp } from "@/components/AppProvider";
import {
  getEase,
  gsap,
  loadDrawSVG,
  prefersReducedMotion,
  spawnBrandConfetti,
} from "@/lib/motion/gsap";
import {
  createOrderReceiptPdf,
  formatCurrency,
  ordersToCsv,
  triggerBlobDownload,
  triggerDownload,
} from "@/lib/format";
import { primeOrderReceivedSound } from "@/lib/notifications/order-sound";
import { customerSchema } from "@/lib/validation";
import type { CustomerAccount, Order, Product } from "@/types";

function CheckoutContent() {
  const params = useSearchParams();
  const buyNowId = params.get("buyNow");
  const buyNowQty = Math.max(1, Number(params.get("qty") || 1));

  const {
    cart,
    updateCartQty,
    removeFromCart,
    clearCart,
    webPermission,
    requestWebPermission,
    notifyOrderConfirmed,
    pushToast,
    soundEnabled,
  } = useApp();

  const [buyNowItem, setBuyNowItem] = useState<{
    productId: string;
    sku: string;
    name: string;
    price: number;
    quantity: number;
    imageUrl: string;
    stock: number;
  } | null>(null);
  const [form, setForm] = useState({
    name: "",
    email: "",
    phone: "",
    address: "",
    city: "",
    postalCode: "",
    notes: "",
  });
  const [account, setAccount] = useState<CustomerAccount | null>(null);
  const [accountLoading, setAccountLoading] = useState(true);
  const [accountError, setAccountError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [confirmedOrder, setConfirmedOrder] = useState<Order | null>(null);
  const [alertStatus, setAlertStatus] = useState<
    "sent" | "denied" | "unsupported" | "pending"
  >("pending");
  const [copiedId, setCopiedId] = useState(false);

  const formShellRef = useRef<HTMLDivElement | null>(null);
  const certRef = useRef<HTMLDivElement | null>(null);
  const checkSealRef = useRef<HTMLDivElement | null>(null);
  const orderIdRef = useRef<HTMLSpanElement | null>(null);
  const pendingToastRef = useRef<{
    orderId: string;
    delivered: "sent" | "denied" | "unsupported" | "pending";
  } | null>(null);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/session", { cache: "no-store" })
      .then(async (response) => {
        const data = (await response.json()) as {
          user: CustomerAccount | null;
          error?: string;
        };
        if (!response.ok) throw new Error(data.error || "Account service unavailable.");
        if (!active) return;
        const signedInAccount = data.user;
        setAccount(signedInAccount);
        if (signedInAccount) {
          setForm((previous) => ({
            ...previous,
            name: signedInAccount.name,
            email: signedInAccount.email,
          }));
        }
      })
      .catch((err) => {
        if (active) {
          setAccountError(
            err instanceof Error ? err.message : "Account service unavailable."
          );
        }
      })
      .finally(() => {
        if (active) setAccountLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!buyNowId) return;
    const fromCart = cart.find((c) => c.productId === buyNowId);
    if (fromCart) return;
    fetch(`/api/products/${encodeURIComponent(buyNowId)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d.product) {
          const p = d.product as Product;
          setBuyNowItem({
            productId: p.id,
            sku: p.sku,
            name: p.name,
            price: p.price,
            quantity: Math.min(p.stock || 1, buyNowQty),
            imageUrl: p.imageUrl,
            stock: p.stock,
          });
        }
      })
      .catch(() => {});
  }, [buyNowId, buyNowQty, cart]);

  const items = useMemo(() => {
    if (cart.length > 0) return cart;
    if (buyNowItem) return [buyNowItem];
    return [];
  }, [cart, buyNowItem]);

  const subtotal = useMemo(
    () =>
      Number(items.reduce((sum, i) => sum + i.price * i.quantity, 0).toFixed(2)),
    [items]
  );
  const tax = Number((subtotal * 0.08).toFixed(2));
  const total = Number((subtotal + tax).toFixed(2));

  const updateField = (key: keyof typeof form, value: string) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    if (!account) {
      setSubmitError("Sign in before placing an order.");
      return;
    }
    if (items.length === 0) {
      setSubmitError("Your bag is empty. Please add an object first.");
      return;
    }

    const validation = customerSchema.safeParse(form);
    if (!validation.success) {
      const errs: Record<string, string> = {};
      for (const issue of validation.error.issues) {
        const k = String(issue.path[0] || "form");
        if (!errs[k]) errs[k] = issue.message;
      }
      setFieldErrors(errs);
      return;
    }

    if (soundEnabled) primeOrderReceivedSound();
    setSubmitting(true);
    try {
      const currentWebPermission =
        typeof window !== "undefined" && "Notification" in window
          ? Notification.permission
          : webPermission;
      const webStatus =
        currentWebPermission === "granted"
          ? "sent"
          : currentWebPermission === "denied"
          ? "denied"
          : currentWebPermission === "unsupported"
          ? "unsupported"
          : "pending";

      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: items.map((i) => ({
            productId: i.productId,
            quantity: i.quantity,
          })),
          customer: validation.data,
          webNotificationStatus: webStatus,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Acquisition could not be completed");
      }

      const order = data.order as Order;
      const delivered = notifyOrderConfirmed(order.orderId, order.total);
      setAlertStatus(delivered);
      pendingToastRef.current = { orderId: order.orderId, delivered };

      // Collapse checkout form before swapping to confirmation certificate
      if (formShellRef.current && !prefersReducedMotion()) {
        await new Promise<void>((resolve) => {
          gsap.to(formShellRef.current, {
            opacity: 0,
            scale: 0.96,
            y: -12,
            duration: 0.28,
            ease: getEase(),
            onComplete: () => resolve(),
          });
        });
      }

      setConfirmedOrder(order);
      clearCart();
      setBuyNowItem(null);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Could not complete acquisition"
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyId = (id: string) => {
    navigator.clipboard?.writeText(id).catch(() => {});
    setCopiedId(true);
    window.setTimeout(() => setCopiedId(false), 1800);
  };

  // Signature 5: Confirmation reveal -> DrawSVG checkmark -> character-by-character Order ID -> brand confetti -> toast
  useEffect(() => {
    if (!confirmedOrder || !certRef.current) return;
    const cert = certRef.current;
    const toastInfo = pendingToastRef.current;
    pendingToastRef.current = null;

    const fireToast = () => {
      if (!toastInfo) return;
      pushToast({
        title: `Order ${toastInfo.orderId} recorded`,
        description:
          toastInfo.delivered === "sent"
            ? "Concierge alert delivered to your browser."
            : toastInfo.delivered === "pending"
            ? "Browser permission has not been granted for this site. Allow it from the portal header; if already allowed, return to this page to sync."
            : toastInfo.delivered === "denied"
            ? "Notifications are blocked for this site. Allow them in browser site settings; your order remains in Orders."
            : toastInfo.delivered === "unsupported"
            ? "This browser cannot show notifications. Your order remains in Orders."
            : "Your certificate is saved in the Order Archive.",
        variant: toastInfo.delivered === "sent" ? "success" : "info",
      }, { feedback: false });
    };

    if (prefersReducedMotion()) {
      gsap.fromTo(cert, { opacity: 0 }, { opacity: 1, duration: 0.25 });
      fireToast();
      return;
    }

    let cancelled = false;
    const ctx = gsap.context(() => {}, cert);
    const idText = confirmedOrder.orderId;
    const idEl = orderIdRef.current;
    if (idEl) idEl.textContent = "";

    loadDrawSVG().then(() => {
      if (cancelled || !certRef.current) return;
      ctx.add(() => {
        const ease = getEase();
        const circle = cert.querySelector<SVGPathElement>("[data-check='ring']");
        const tick = cert.querySelector<SVGPathElement>("[data-check='tick']");

        if (circle) gsap.set(circle, { drawSVG: "0%" });
        if (tick) gsap.set(tick, { drawSVG: "0%" });

        const counter = { chars: 0 };
        const tl = gsap.timeline();

        tl.fromTo(
          cert,
          { opacity: 0, scale: 0.96, clipPath: "inset(8% 0% 8% 0%)" },
          {
            opacity: 1,
            scale: 1,
            clipPath: "inset(0% 0% 0% 0%)",
            duration: 0.44,
            ease,
            clearProps: "clipPath,transform",
          }
        );

        if (circle) {
          tl.to(circle, { drawSVG: "100%", duration: 0.42, ease }, 0.24);
        }
        if (tick) {
          tl.to(tick, { drawSVG: "100%", duration: 0.3, ease }, 0.52);
        }

        // Brand-color geometric shard burst right as checkmark locks
        tl.call(
          () => {
            spawnBrandConfetti(checkSealRef.current);
          },
          undefined,
          0.66
        );

        // Character-by-character Order ID count-in
        tl.to(
          counter,
          {
            chars: idText.length,
            duration: Math.max(0.45, idText.length * 0.045),
            ease: "none",
            onUpdate: () => {
              if (idEl) {
                idEl.textContent = idText.slice(0, Math.round(counter.chars));
              }
            },
            onComplete: () => {
              if (idEl) idEl.textContent = idText;
            },
          },
          0.56
        );

        // Slide confirmation toast in after burst & ID finish
        tl.call(fireToast, undefined, "+=0.22");
      });
    });

    return () => {
      cancelled = true;
      ctx.revert();
    };
  }, [confirmedOrder, pushToast]);

  return (
    <div className="max-w-[1440px] mx-auto px-5 sm:px-10 py-12 sm:py-16 space-y-12">
      {/* Editorial Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[var(--border)]">
        <div className="space-y-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.22em] text-[var(--muted)] hover:text-[var(--ink)] transition-colors"
          >
            <ArrowLeft className="w-3 h-3" />
            Return to Boutique
          </Link>
          <h1 className="font-serif font-light text-4xl sm:text-6xl leading-none text-[var(--ink)]">
            {accountLoading ? (
              <div className="border-y border-[var(--border)] py-24 text-center font-serif italic text-xl text-[var(--muted)]">
                Checking your client account…
              </div>
            ) : !account ? (
              <div className="max-w-2xl mx-auto border border-[var(--border)] bg-[var(--surface)] p-8 sm:p-12 text-center space-y-5">
                <Lock className="w-6 h-6 text-[var(--accent)] mx-auto" strokeWidth={1.3} />
                <h2 className="font-serif text-3xl font-light">Sign in to continue.</h2>
                <p className="text-sm text-[var(--ink-secondary)]">
                  Orders are attached to a customer account and visible only to that account.
                  {accountError ? ` ${accountError}` : ""}
                </p>
                <Link
                  href="/account?returnTo=%2Fcheckout"
                  className="btn-maison min-h-11 inline-flex items-center gap-3 px-7 py-3 text-[10px]"
                >
                  Sign in or create an account <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            ) : confirmedOrder ? (
              <>
                Acquisition <span className="italic text-[var(--accent)]">confirmed</span>
              </>
            ) : (
              <>
                Private <span className="italic">checkout</span>
              </>
            )}
          </h1>
        </div>

        <div className="flex items-center gap-4 font-mono text-[10px] uppercase tracking-[0.2em]">
          <span
            className={
              confirmedOrder
                ? "text-[var(--live)] inline-flex items-center gap-1.5"
                : "text-[var(--ink)]"
            }
          >
            {confirmedOrder && <Check className="w-3 h-3" />}
            I. Client &amp; Dispatch
          </span>
          <span className="w-8 h-px bg-[var(--border-strong)]" />
          <span
            className={
              confirmedOrder ? "text-[var(--accent)]" : "text-[var(--muted)]"
            }
          >
            II. Certificate
          </span>
        </div>
      </div>

      {confirmedOrder ? (
        /* Sealed Bordeaux Certificate with Signature 5 motion sequence */
        <div
          ref={certRef}
          className="max-w-3xl mx-auto border border-[var(--border-strong)] bg-[var(--surface)] will-change-transform"
        >
          <div className="lacquer-chamber text-[#FAF9F7] px-8 sm:px-14 py-12 text-center space-y-5">
            {/* Animated DrawSVG Seal Checkmark */}
            <div
              ref={checkSealRef}
              className="mx-auto w-16 h-16 flex items-center justify-center"
            >
              <svg
                viewBox="0 0 64 64"
                fill="none"
                className="w-16 h-16 text-[#FAF9F7]"
                aria-hidden="true"
              >
                <path
                  data-check="ring"
                  d="M32 6 L58 32 L32 58 L6 32 Z"
                  stroke="#E5DCD5"
                  strokeWidth="1.4"
                />
                <path
                  data-check="tick"
                  d="M21 32.5 L28.5 40 L43.5 24"
                  stroke="#FAF9F7"
                  strokeWidth="2.4"
                  strokeLinecap="square"
                />
              </svg>
            </div>

            <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-[#E6D1D6]">
              Maison Knurl · Order Certificate
            </p>
            <h2 className="font-serif font-light text-4xl sm:text-5xl leading-tight">
              Thank you,{" "}
              <span className="italic">{confirmedOrder.customer.name}.</span>
            </h2>
            <p className="text-sm font-light text-[#E4D5D8]/85 max-w-md mx-auto">
              Your objects are reserved. Confirmation has been prepared for{" "}
              {confirmedOrder.customer.email}.
            </p>

            <div className="inline-flex items-center gap-4 px-5 py-2.5 border border-white/25 bg-black/15 mt-2 min-w-[210px] justify-between">
              <span
                ref={orderIdRef}
                className="font-mono text-sm tracking-[0.14em] tabular-nums"
              >
                {confirmedOrder.orderId}
              </span>
              <button
                type="button"
                onClick={() => handleCopyId(confirmedOrder.orderId)}
                className="inline-flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.2em] text-[#F2DDE2] hover:text-white"
              >
                {copiedId ? (
                  <>
                    <Check className="w-3 h-3" /> Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" /> Copy
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="p-8 sm:p-12 space-y-8">
            <div className="flex items-center justify-between gap-4 pb-6 border-b border-[var(--border)]">
              <div className="flex items-center gap-3">
                {alertStatus === "sent" ? (
                  <Bell className="w-4 h-4 text-[var(--live)] shrink-0" />
                ) : (
                  <BellOff className="w-4 h-4 text-[var(--mock)] shrink-0" />
                )}
                <div>
                  <p className="text-[11px] uppercase tracking-[0.16em] font-medium">
                    Concierge Browser Alert
                  </p>
                  <p className="text-xs text-[var(--ink-secondary)] mt-0.5">
                    {alertStatus === "sent"
                      ? "Your confirmation notification has been delivered."
                      : alertStatus === "denied"
                      ? "Browser alerts are blocked; track progress anytime in Orders."
                      : alertStatus === "pending"
                      ? "Alerts are off for now. Enable them from the portal header whenever you like."
                      : "Native alerts unavailable on this browser."}
                  </p>
                </div>
              </div>
              <span
                className={`font-mono text-[9.5px] uppercase tracking-[0.2em] ${
                  alertStatus === "sent"
                    ? "text-[var(--live)]"
                    : alertStatus === "pending"
                    ? "text-[var(--muted)]"
                    : "text-[var(--mock)]"
                }`}
              >
                {alertStatus}
              </span>
            </div>

            <div className="divide-y divide-[var(--border)]">
              {confirmedOrder.items.map((item) => (
                <div
                  key={item.productId}
                  className="py-4 flex items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="w-14 h-16 bg-[var(--surface-stone)] shrink-0 overflow-hidden">
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="font-serif text-xl truncate">{item.name}</p>
                      <p className="font-mono text-[10px] text-[var(--muted)] tracking-[0.1em]">
                        QTY {item.quantity} × {formatCurrency(item.price)}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-xs tabular-nums shrink-0">
                    {formatCurrency(item.price * item.quantity)}
                  </span>
                </div>
              ))}
            </div>

            <div className="pt-5 border-t border-[var(--border-strong)] flex items-baseline justify-between">
              <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--muted)]">
                Total Verified (Demo)
              </span>
              <span className="font-serif text-4xl font-light tabular-nums">
                {formatCurrency(confirmedOrder.total)}
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-4 pt-3">
              <button
                type="button"
                onClick={() => void downloadReceiptPdf(confirmedOrder)}
                className="btn-atelier-outline min-h-11 inline-flex items-center gap-2 px-5 py-3.5 text-[10.5px]"
              >
                <Download className="w-3.5 h-3.5" />
                Receipt PDF
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    `${confirmedOrder.orderId}.csv`,
                    ordersToCsv([confirmedOrder]),
                    "text/csv"
                  )
                }
                className="btn-atelier-outline min-h-11 inline-flex items-center gap-2 px-5 py-3.5 text-[10.5px]"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                CSV
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerDownload(
                    `${confirmedOrder.orderId}.json`,
                    JSON.stringify(confirmedOrder, null, 2),
                    "application/json"
                  )
                }
                className="btn-atelier-outline min-h-11 inline-flex items-center gap-2 px-5 py-3.5 text-[10.5px]"
              >
                <FileJson className="w-3.5 h-3.5" />
                JSON
              </button>
              <Link
                href={`/orders?highlight=${encodeURIComponent(
                  confirmedOrder.orderId
                )}`}
                className="btn-maison inline-flex items-center gap-2 px-8 py-3.5 text-[10.5px]"
              >
                Track in Archive
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      ) : (
        /* Unboxed Architectural Split Invoice Form */
        <div
          ref={formShellRef}
          className="grid grid-cols-1 lg:grid-cols-12 gap-14 lg:gap-20 items-start will-change-transform"
        >
          <form
            onSubmit={handleSubmit}
            noValidate
            className="lg:col-span-7 space-y-12"
          >
            {/* Section I */}
            <div className="space-y-7">
              <div className="flex items-baseline justify-between border-b border-[var(--border)] pb-3">
                <h2 className="font-serif text-3xl font-light">
                  <span className="italic text-[var(--accent)] mr-2">I.</span>
                  Client details
                </h2>
                <span className="font-mono text-[9.5px] uppercase tracking-[0.2em] text-[var(--muted)]">
                  Required *
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-7">
                <SalonField
                  label="Full Name"
                  value={form.name}
                  onChange={(v) => updateField("name", v)}
                  placeholder="Your account name"
                  error={fieldErrors.name}
                  readOnly
                  required
                />
                <SalonField
                  label="Email Address"
                  type="email"
                  value={form.email}
                  onChange={(v) => updateField("email", v)}
                  placeholder="Your account email"
                  error={fieldErrors.email}
                  readOnly
                  required
                />
                <div className="sm:col-span-2">
                  <SalonField
                    label="Telephone"
                    type="tel"
                    value={form.phone}
                    onChange={(v) => updateField("phone", v)}
                    placeholder="+1 415 555 0142"
                    error={fieldErrors.phone}
                    required
                  />
                </div>
              </div>
            </div>

            {/* Section II */}
            <div className="space-y-7">
              <h2 className="font-serif text-3xl font-light border-b border-[var(--border)] pb-3">
                <span className="italic text-[var(--accent)] mr-2">II.</span>
                Dispatch address
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-7">
                <div className="sm:col-span-2">
                  <SalonField
                    label="Street & Residence"
                    value={form.address}
                    onChange={(v) => updateField("address", v)}
                    placeholder="742 Evergreen Terrace, Apt 4B"
                    error={fieldErrors.address}
                    required
                  />
                </div>
                <SalonField
                  label="City"
                  value={form.city}
                  onChange={(v) => updateField("city", v)}
                  placeholder="San Francisco"
                  error={fieldErrors.city}
                  required
                />
                <SalonField
                  label="Postal Code"
                  value={form.postalCode}
                  onChange={(v) => updateField("postalCode", v)}
                  placeholder="94107"
                  error={fieldErrors.postalCode}
                  required
                />
                <div className="sm:col-span-2">
                  <SalonField
                    label="Courier Instructions (Optional)"
                    value={form.notes}
                    onChange={(v) => updateField("notes", v)}
                    placeholder="Deliver to residence concierge"
                    error={fieldErrors.notes}
                  />
                </div>
              </div>
            </div>

            {/* Section III */}
            <div className="space-y-5">
              <h2 className="font-serif text-3xl font-light border-b border-[var(--border)] pb-3">
                <span className="italic text-[var(--accent)] mr-2">III.</span>
                Dispatch alerts
              </h2>
              <div className="bg-[var(--surface-stone)] border border-[var(--border)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  {webPermission === "granted" ? (
                    <Bell className="w-4 h-4 text-[var(--live)] shrink-0 mt-1" />
                  ) : webPermission === "denied" ||
                    webPermission === "unsupported" ? (
                    <BellOff className="w-4 h-4 text-[var(--mock)] shrink-0 mt-1" />
                  ) : (
                    <Bell className="w-4 h-4 text-[var(--accent)] shrink-0 mt-1" />
                  )}
                  <div className="space-y-1">
                    <p className="text-[11px] uppercase tracking-[0.16em] font-medium">
                      {webPermission === "granted"
                        ? "Concierge alerts enabled"
                        : webPermission === "denied"
                        ? "Browser alerts blocked"
                        : webPermission === "unsupported"
                        ? "Alerts unavailable on device"
                        : "Enable live dispatch notifications"}
                    </p>
                    <p className="text-xs font-light text-[var(--ink-secondary)] max-w-md leading-relaxed">
                      {webPermission === "granted"
                        ? "You will be notified immediately when your order is recorded and as it advances."
                        : webPermission === "denied"
                        ? "Your acquisition proceeds normally. Re-enable notifications in browser settings anytime."
                        : webPermission === "unsupported"
                        ? "Native alerts are unavailable here; all milestones remain in Orders."
                        : "Receive understated browser notifications when your order is confirmed or dispatched."}
                    </p>
                  </div>
                </div>
                {webPermission === "default" && (
                  <button
                    type="button"
                    onClick={() => void requestWebPermission(form.email)}
                    className="btn-atelier-outline min-h-11 shrink-0 px-5 py-2.5 text-[10px]"
                  >
                    Enable
                  </button>
                )}
              </div>
            </div>

            {submitError && (
              <div
                role="alert"
                className="border-l-2 border-[var(--danger)] bg-[var(--surface-stone)] px-4 py-3.5 flex items-center gap-3 text-xs text-[var(--danger)]"
              >
                <AlertCircle className="w-4 h-4 shrink-0" />
                {submitError}
              </div>
            )}

            <div className="space-y-4 pt-2">
              <p className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--muted)]">
                <Lock className="w-3 h-3 text-[var(--accent)]" />
                Demo acquisition — totals verified server-side, no card charged
              </p>

              <button
                type="submit"
                disabled={submitting || items.length === 0}
                className="btn-maison w-full py-5 px-7 text-[11px] font-medium flex items-center justify-between disabled:opacity-40 disabled:cursor-not-allowed"
              >
                {submitting ? (
                  <span className="inline-flex items-center gap-2 mx-auto">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Recording Acquisition…
                  </span>
                ) : (
                  <>
                    <span>Confirm Acquisition</span>
                    <span className="inline-flex items-center gap-2.5 font-mono tabular-nums">
                      {formatCurrency(total)}
                      <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                    </span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Right Sticky Atelier Summary */}
          <aside className="lg:col-span-5 lg:sticky lg:top-28 border border-[var(--border)] bg-[var(--surface)] p-7 sm:p-9 space-y-7">
            <div className="flex items-baseline justify-between border-b border-[var(--border)] pb-4">
              <h2 className="font-serif text-3xl font-light">Summary</h2>
              <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[var(--muted)]">
                {items.reduce((s, i) => s + i.quantity, 0)} Piece(s)
              </span>
            </div>

            {items.length === 0 ? (
              <div className="py-16 text-center space-y-4">
                <ShoppingBag
                  className="w-7 h-7 text-[var(--muted)] mx-auto"
                  strokeWidth={1.1}
                />
                <p className="font-serif italic text-2xl">No objects selected.</p>
                <Link
                  href="/"
                  className="link-maison text-[10px] uppercase tracking-[0.2em] text-[var(--accent)]"
                >
                  Return to Boutique
                </Link>
              </div>
            ) : (
              <>
                <div className="divide-y divide-[var(--border)] max-h-[380px] overflow-y-auto pr-1">
                  {items.map((item) => (
                    <div key={item.productId} className="py-4 first:pt-0 flex gap-4">
                      <div className="w-16 h-20 bg-[var(--surface-stone)] shrink-0 overflow-hidden">
                        <img
                          src={item.imageUrl}
                          alt={item.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="flex-1 min-w-0 flex flex-col justify-between py-0.5">
                        <div>
                          <p className="font-serif text-lg leading-tight truncate">
                            {item.name}
                          </p>
                          <p className="font-mono text-[9.5px] text-[var(--muted)] tracking-[0.1em] mt-0.5">
                            {item.sku} · {formatCurrency(item.price)}
                          </p>
                        </div>
                        {cart.length > 0 && (
                          <div className="flex items-center gap-3 pt-2">
                            <div className="inline-flex items-center border border-[var(--border-strong)]">
                              <button
                                type="button"
                                aria-label="Decrease quantity"
                                onClick={() =>
                                  updateCartQty(item.productId, item.quantity - 1)
                                }
                                className="min-w-11 min-h-11 flex items-center justify-center text-[var(--ink-secondary)]"
                              >
                                <Minus className="w-2.5 h-2.5" />
                              </button>
                              <span className="w-5 text-center font-mono text-[10px] tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                aria-label="Increase quantity"
                                onClick={() =>
                                  updateCartQty(item.productId, item.quantity + 1)
                                }
                                className="min-w-11 min-h-11 flex items-center justify-center text-[var(--ink-secondary)]"
                              >
                                <Plus className="w-2.5 h-2.5" />
                              </button>
                            </div>
                            <button
                              type="button"
                              aria-label="Remove item"
                              onClick={() => removeFromCart(item.productId)}
                              className="text-[var(--muted)] hover:text-[var(--danger)]"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </div>
                      <span className="font-mono text-xs tabular-nums shrink-0 pt-1">
                        {formatCurrency(item.price * item.quantity)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="space-y-2.5 pt-5 border-t border-[var(--border)] text-xs">
                  <div className="flex justify-between text-[var(--ink-secondary)]">
                    <span className="uppercase tracking-[0.16em] text-[10px]">
                      Subtotal
                    </span>
                    <span className="font-mono tabular-nums text-[var(--ink)]">
                      {formatCurrency(subtotal)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[var(--ink-secondary)]">
                    <span className="uppercase tracking-[0.16em] text-[10px]">
                      White-Glove Dispatch
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--live)]">
                      Complimentary
                    </span>
                  </div>
                  <div className="flex justify-between text-[var(--ink-secondary)]">
                    <span className="uppercase tracking-[0.16em] text-[10px]">
                      Estimated Tax (8%)
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(tax)}
                    </span>
                  </div>
                  <div className="flex justify-between items-baseline pt-4 border-t border-[var(--border-strong)]">
                    <span className="uppercase tracking-[0.2em] text-[10px] font-medium">
                      Total Due
                    </span>
                    <span className="font-serif text-4xl font-light tabular-nums">
                      {formatCurrency(total)}
                    </span>
                  </div>
                </div>
              </>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

function SalonField({
  label,
  value,
  onChange,
  placeholder,
  error,
  type = "text",
  readOnly = false,
  required,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  error?: string;
  type?: string;
  readOnly?: boolean;
  required?: boolean;
}) {
  return (
    <label className="block space-y-2">
      <span className="block font-mono text-[9.5px] uppercase tracking-[0.2em] text-[var(--muted)]">
        {label} {required && <span className="text-[var(--accent)]">*</span>}
      </span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        readOnly={readOnly}
        className={`w-full pb-2.5 pt-1 bg-transparent border-b text-sm text-[var(--ink)] placeholder:text-[var(--muted)]/55 focus:outline-none transition-colors ${
          error
            ? "border-[var(--danger)]"
            : "border-[var(--border-strong)] focus:border-[var(--accent)]"
        }`}
      />
      {error && (
        <span className="block text-[11px] text-[var(--danger)]">{error}</span>
      )}
    </label>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="max-w-[1440px] mx-auto px-10 py-28 text-center font-serif italic text-xl text-[var(--muted)]">
          Preparing private checkout…
        </div>
      }
    >
      <CheckoutContent />
    </Suspense>
  );
}
