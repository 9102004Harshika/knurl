"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Heart,
  LogIn,
  Minus,
  Moon,
  Plus,
  Search,
  ShoppingBag,
  Sun,
  Trash2,
  UserRound,
  WifiOff,
  Vibrate,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { BrandMark } from "./SplashLoader";
import { useApp } from "./AppProvider";
import { useMotion } from "./motion/MotionProvider";
import { HealthStrip } from "./motion/HealthStrip";
import { formatCurrency, formatTimeOnly } from "@/lib/format";
import { getEase, gsap, prefersReducedMotion } from "@/lib/motion/gsap";
import type { CustomerAccount, Product } from "@/types";

const NAV_LINKS = [
  { href: "/", label: "Collection" },
  { href: "/orders", label: "Orders" },
];

const MOBILE_NAV_LINKS = [
  ...NAV_LINKS,
  { href: "/account", label: "Account" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { navigateWithTransition, toggleThemeWithReveal } = useMotion();
  const {
    theme,
    toggleTheme,
    cart,
    cartCount,
    cartSubtotal,
    updateCartQty,
    removeFromCart,
    isCartOpen,
    setCartOpen,
    wishlist,
    toggleWishlist,
    isWishlistOpen,
    setWishlistOpen,
    addToCart,
    searchQuery,
    setSearchQuery,
    searchInputRef,
    webPermission,
    requestWebPermission,
    syncFcmDeviceToken,
    toasts,
    pushToast,
    dismissToast,
    activities,
    unreadCount,
    markAllActivitiesRead,
    isOnline,
    soundEnabled,
    setSoundEnabled,
    hapticsEnabled,
    setHapticsEnabled,
  } = useApp();

  const [bellOpen, setBellOpen] = useState(false);
  const [hapticsSupported, setHapticsSupported] = useState(false);
  const [currentAccount, setCurrentAccount] = useState<CustomerAccount | null>(null);
  const bellRef = useRef<HTMLDivElement | null>(null);
  const bellMenuRef = useRef<HTMLDivElement | null>(null);
  const [wishlistProducts, setWishlistProducts] = useState<Product[]>([]);

  const [cartMounted, setCartMounted] = useState(false);
  const cartOverlayRef = useRef<HTMLDivElement | null>(null);
  const cartPanelRef = useRef<HTMLElement | null>(null);

  const [wishMounted, setWishMounted] = useState(false);
  const wishOverlayRef = useRef<HTMLDivElement | null>(null);
  const wishPanelRef = useRef<HTMLElement | null>(null);

  const toastContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setHapticsSupported(typeof navigator.vibrate === "function");
  }, []);

  useEffect(() => {
    let active = true;
    const loadAccount = async () => {
      try {
        const response = await fetch("/api/auth/session", { cache: "no-store" });
        const data = (await response.json()) as {
          user?: CustomerAccount | null;
          error?: string;
        };
        if (!response.ok) {
          throw new Error(data.error || "Account service unavailable.");
        }
        if (active) setCurrentAccount(data.user ?? null);
      } catch (error) {
        console.error("Unable to load account session.", error);
        if (active) setCurrentAccount(null);
      }
    };

    void loadAccount();
    window.addEventListener("knurl:auth-change", loadAccount);
    return () => {
      active = false;
      window.removeEventListener("knurl:auth-change", loadAccount);
    };
  }, [pathname]);

  useEffect(() => {
    if (webPermission !== "granted") return;
    let active = true;
    fetch("/api/auth/session", { cache: "no-store" })
      .then(async (response) => {
        if (!response.ok) return;
        const data = (await response.json()) as {
          user: { email: string } | null;
        };
        if (active && data.user) {
          await syncFcmDeviceToken(data.user.email);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [pathname, syncFcmDeviceToken, webPermission]);

  const enableAlerts = async () => {
    try {
      const response = await fetch("/api/auth/session", { cache: "no-store" });
      const data = (await response.json()) as {
        user: { email: string } | null;
        error?: string;
      };
      if (!response.ok) throw new Error(data.error || "Account service unavailable.");
      if (!data.user) {
        router.push("/account?returnTo=%2F");
        return;
      }
      await requestWebPermission(data.user.email);
    } catch (err) {
      pushToast({
        title: "Alerts could not be enabled",
        description:
          err instanceof Error ? err.message : "Account service unavailable.",
        variant: "error",
      });
    }
  };

  const handleNavClick = (
    e: React.MouseEvent<HTMLAnchorElement>,
    href: string
  ) => {
    if (
      e.defaultPrevented ||
      e.button !== 0 ||
      e.metaKey ||
      e.ctrlKey ||
      e.shiftKey ||
      e.altKey
    ) {
      return;
    }
    e.preventDefault();
    navigateWithTransition(href);
  };

  useEffect(() => {
    const handleClick = (e: MouseEvent) => {
      if (bellRef.current && !bellRef.current.contains(e.target as Node)) {
        setBellOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  useEffect(() => {
    if (!bellOpen || !bellMenuRef.current) return;
    const el = bellMenuRef.current;
    if (prefersReducedMotion()) {
      gsap.fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.14 });
      return;
    }
    gsap.fromTo(
      el,
      { opacity: 0, y: 8, clipPath: "inset(0 0 100% 0)" },
      {
        opacity: 1,
        y: 0,
        clipPath: "inset(0 0 0% 0)",
        duration: 0.24,
        ease: getEase(),
        clearProps: "clipPath",
      }
    );
  }, [bellOpen]);

  useEffect(() => {
    if (isCartOpen) {
      setCartMounted(true);
      return;
    }
    if (!cartMounted) return;
    const panel = cartPanelRef.current;
    const overlay = cartOverlayRef.current;
    if (!panel || !overlay) {
      setCartMounted(false);
      return;
    }
    const ease = getEase();
    const dur = prefersReducedMotion() ? 0.12 : 0.22;
    gsap.to(overlay, { opacity: 0, duration: dur, ease });
    gsap.to(panel, {
      xPercent: prefersReducedMotion() ? 0 : 100,
      opacity: prefersReducedMotion() ? 0 : 1,
      duration: dur,
      ease,
      onComplete: () => setCartMounted(false),
    });
  }, [isCartOpen, cartMounted]);

  useEffect(() => {
    if (!cartMounted || !isCartOpen) return;
    const panel = cartPanelRef.current;
    const overlay = cartOverlayRef.current;
    if (!panel || !overlay) return;
    const ease = getEase();
    if (prefersReducedMotion()) {
      gsap.fromTo(overlay, { opacity: 0 }, { opacity: 1, duration: 0.14 });
      gsap.fromTo(panel, { opacity: 0 }, { opacity: 1, duration: 0.14 });
      return;
    }
    gsap.fromTo(overlay, { opacity: 0 }, { opacity: 1, duration: 0.2, ease });
    gsap.fromTo(
      panel,
      { xPercent: 100 },
      { xPercent: 0, duration: 0.34, ease, clearProps: "transform" }
    );
  }, [cartMounted, isCartOpen]);

  useEffect(() => {
    if (isWishlistOpen) {
      setWishMounted(true);
      return;
    }
    if (!wishMounted) return;
    const panel = wishPanelRef.current;
    const overlay = wishOverlayRef.current;
    if (!panel || !overlay) {
      setWishMounted(false);
      return;
    }
    const ease = getEase();
    const dur = prefersReducedMotion() ? 0.12 : 0.22;
    gsap.to(overlay, { opacity: 0, duration: dur, ease });
    gsap.to(panel, {
      xPercent: prefersReducedMotion() ? 0 : 100,
      opacity: prefersReducedMotion() ? 0 : 1,
      duration: dur,
      ease,
      onComplete: () => setWishMounted(false),
    });
  }, [isWishlistOpen, wishMounted]);

  useEffect(() => {
    if (!wishMounted || !isWishlistOpen) return;
    const panel = wishPanelRef.current;
    const overlay = wishOverlayRef.current;
    if (!panel || !overlay) return;
    const ease = getEase();
    if (prefersReducedMotion()) {
      gsap.fromTo(overlay, { opacity: 0 }, { opacity: 1, duration: 0.14 });
      gsap.fromTo(panel, { opacity: 0 }, { opacity: 1, duration: 0.14 });
      return;
    }
    gsap.fromTo(overlay, { opacity: 0 }, { opacity: 1, duration: 0.2, ease });
    gsap.fromTo(
      panel,
      { xPercent: 100 },
      { xPercent: 0, duration: 0.34, ease, clearProps: "transform" }
    );
  }, [wishMounted, isWishlistOpen]);

  useEffect(() => {
    if (!toastContainerRef.current || toasts.length === 0) return;
    const latest = toastContainerRef.current.querySelector<HTMLElement>(
      `[data-toast-id="${toasts[0].id}"]`
    );
    if (!latest || latest.dataset.animated === "1") return;
    latest.dataset.animated = "1";
    if (prefersReducedMotion()) {
      gsap.fromTo(latest, { opacity: 0 }, { opacity: 1, duration: 0.15 });
    } else {
      gsap.fromTo(
        latest,
        { opacity: 0, x: 28, clipPath: "inset(0 0 0 100%)" },
        {
          opacity: 1,
          x: 0,
          clipPath: "inset(0 0 0 0%)",
          duration: 0.3,
          ease: getEase(),
          clearProps: "clipPath,transform",
        }
      );
    }
  }, [toasts]);

  useEffect(() => {
    if (!isWishlistOpen || wishlist.length === 0) {
      setWishlistProducts([]);
      return;
    }
    fetch("/api/products")
      .then((r) => r.json())
      .then((d) => {
        if (Array.isArray(d.products)) {
          setWishlistProducts(
            d.products.filter((p: Product) => wishlist.includes(p.id))
          );
        }
      })
      .catch(() => {});
  }, [isWishlistOpen, wishlist]);

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    if (pathname !== "/" && value.trim()) {
      router.push("/");
    }
  };

  return (
    <>
      {!isOnline && (
        <div
          role="alert"
          className="bg-[var(--accent)] text-[#FAF9F7] text-[10px] font-mono uppercase tracking-[0.2em] py-2 px-4 flex items-center justify-center gap-2"
        >
          <WifiOff className="w-3.5 h-3.5" />
          Offline — reconnect to search and place orders
        </div>
      )}

      <header className="sticky top-0 z-40 w-full maison-nav border-b border-[var(--border)]">
        <div className="max-w-[1600px] mx-auto px-5 sm:px-10 h-16 flex items-center justify-between gap-4">
          {/* Maison Wordmark */}
          <Link
            href="/"
            onClick={(e) => handleNavClick(e, "/")}
            data-cursor="SHOP"
            className="flex items-center gap-2.5 text-[var(--ink)] hover:text-[var(--accent)] transition-colors shrink-0"
          >
            <BrandMark className="w-5 h-5 text-[var(--accent)]" />
            <span className="font-serif text-2xl font-light tracking-[0.24em] pl-[0.06em] uppercase">
              Knurl
            </span>
          </Link>

          {/* Primary Navigation */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 shrink-0"
          >
            {NAV_LINKS.map((link) => {
              const active =
                link.href === "/"
                  ? pathname === "/"
                  : pathname.startsWith(link.href);
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={(e) => handleNavClick(e, link.href)}
                  data-cursor="OPEN"
                  className={`relative py-1 text-[10.5px] uppercase tracking-[0.2em] transition-colors ${
                    active
                      ? "text-[var(--ink)] font-medium"
                      : "text-[var(--muted)] hover:text-[var(--ink)]"
                  }`}
                >
                  {link.label}
                  {active && (
                    <span className="absolute inset-x-0 -bottom-[2px] h-[1px] bg-[var(--accent)]" />
                  )}
                </Link>
              );
            })}
          </nav>

          {/* Search */}
          <div className="flex-1 max-w-sm min-w-0 relative">
            <Search
              className="w-3.5 h-3.5 absolute left-0 top-1/2 -translate-y-1/2 text-[var(--muted)] pointer-events-none"
              strokeWidth={1.3}
            />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder="Search objects, SKU…"
              aria-label="Search products"
              className="w-full h-11 pl-6 pr-8 bg-transparent border-b border-[var(--border)] text-xs font-light text-[var(--ink)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent)] transition-colors"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-0 top-1/2 -translate-y-1/2 p-1 text-[var(--muted)] hover:text-[var(--ink)]"
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.4} />
              </button>
            ) : (
              <kbd className="hidden sm:inline-flex items-center justify-center absolute right-0 top-1/2 -translate-y-1/2 font-mono text-[9.5px] text-[var(--muted)]">
                /
              </kbd>
            )}
          </div>

          {/* Utility Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <div className="relative" ref={bellRef}>
              <button
                type="button"
                aria-label="Order updates"
                onClick={() => {
                  setBellOpen((o) => !o);
                  markAllActivitiesRead();
                }}
                className="relative p-2 text-[var(--ink)] hover:text-[var(--accent)] transition-colors"
              >
                <Bell className="w-4 h-4" strokeWidth={1.3} />
                {unreadCount > 0 && (
                  <span className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[var(--accent)]" />
                )}
              </button>
              {bellOpen && (
                <div
                  ref={bellMenuRef}
                  className="absolute right-0 top-full mt-3 w-80 bg-[var(--surface)] border border-[var(--border-strong)] z-50"
                >
                  <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border)]">
                    <span className="font-mono text-[9.5px] uppercase tracking-[0.2em] text-[var(--ink)]">
                      Order Updates
                    </span>
                    {webPermission === "default" && (
                      <button
                        type="button"
                        onClick={() => void enableAlerts()}
                        className="min-h-11 px-2 font-mono text-[9.5px] uppercase tracking-[0.16em] text-[var(--accent)] hover:underline"
                      >
                        Enable Alerts
                      </button>
                    )}
                    {webPermission === "granted" && (
                      <span className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-[var(--live)]">
                        Active
                      </span>
                    )}
                    {webPermission === "denied" && (
                      <span
                        title="Allow notifications for this site in your browser settings."
                        className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-[var(--mock)]"
                      >
                        Blocked
                      </span>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border)]">
                    {activities.length === 0 ? (
                      <p className="text-xs text-[var(--muted)] py-8 text-center font-light">
                        No updates yet
                      </p>
                    ) : (
                      activities.map((a) => {
                        const content = (
                          <div className="px-4 py-3 hover:bg-[var(--surface-stone)] transition-colors">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-medium text-[var(--ink)] truncate">
                                {a.title}
                              </span>
                              <span className="font-mono text-[9.5px] text-[var(--muted)] shrink-0 tabular-nums">
                                {formatTimeOnly(a.timestamp)}
                              </span>
                            </div>
                            <p className="text-[11px] font-light text-[var(--ink-secondary)] mt-0.5 leading-snug">
                              {a.message}
                            </p>
                          </div>
                        );
                        return a.orderId ? (
                          <Link
                            key={a.id}
                            href={`/orders?highlight=${encodeURIComponent(a.orderId)}`}
                            onClick={(e) => {
                              setBellOpen(false);
                              handleNavClick(
                                e,
                                `/orders?highlight=${encodeURIComponent(a.orderId!)}`
                              );
                            }}
                            className="block"
                          >
                            {content}
                          </Link>
                        ) : (
                          <div key={a.id}>{content}</div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              aria-label="Toggle dark mode"
              onClick={(e) => toggleThemeWithReveal(e, toggleTheme)}
              title={theme === "dark" ? "Switch to alabaster mode" : "Switch to nocturne mode"}
              className="p-2 text-[var(--ink)] hover:text-[var(--accent)] transition-colors"
            >
              {theme === "dark" ? (
                <Sun className="w-4 h-4" strokeWidth={1.3} />
              ) : (
                <Moon className="w-4 h-4" strokeWidth={1.3} />
              )}
            </button>

            <button
              type="button"
              aria-label="Wishlist"
              onClick={() => setWishlistOpen(true)}
              className="relative p-2 text-[var(--ink)] hover:text-[var(--accent)] transition-colors"
            >
              <Heart
                className={`w-4 h-4 ${
                  wishlist.length > 0 ? "fill-[var(--accent)] text-[var(--accent)]" : ""
                }`}
                strokeWidth={1.3}
              />
              {wishlist.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[15px] h-[15px] px-1 bg-[var(--accent)] text-[#FAF9F7] font-mono text-[8.5px] flex items-center justify-center tabular-nums">
                  {wishlist.length}
                </span>
              )}
            </button>

            <button
              type="button"
              data-cart-target=""
              aria-label="Shopping bag"
              onClick={() => setCartOpen(true)}
              className="min-h-11 px-3 sm:px-4 border border-[var(--border-strong)] hover:border-[var(--accent)] hover:bg-[var(--accent)] hover:text-[#FAF9F7] flex items-center gap-2 text-[10px] uppercase tracking-[0.18em] transition-colors"
            >
              <ShoppingBag className="w-3.5 h-3.5" strokeWidth={1.3} />
              <span className="hidden sm:inline">Bag</span>
              <span
                data-cart-badge=""
                className="font-mono tabular-nums inline-block origin-center"
              >
                {cartCount}
              </span>
            </button>

            {currentAccount ? (
              <Link
                href="/account"
                onClick={(e) => handleNavClick(e, "/account")}
                aria-label={`Your profile, ${currentAccount.name}`}
                title="Your profile"
                data-cursor="PROFILE"
                className="min-h-11 min-w-11 inline-flex items-center justify-center gap-2 border border-[var(--border-strong)] px-2 sm:px-3 text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
              >
                <UserRound className="w-4 h-4" strokeWidth={1.4} />
                <span className="hidden xl:inline max-w-28 truncate text-[10px] uppercase tracking-[0.16em]">
                  {currentAccount.name}
                </span>
              </Link>
            ) : (
              <>
                <Link
                  href="/account?mode=create"
                  onClick={(e) => handleNavClick(e, "/account?mode=create")}
                  data-cursor="JOIN"
                  className="hidden lg:inline-flex min-h-11 items-center border border-[var(--border-strong)] px-3 text-[9px] uppercase tracking-[0.13em] text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)] transition-colors"
                >
                  Create account
                </Link>
                <Link
                  href="/account"
                  onClick={(e) => handleNavClick(e, "/account")}
                  aria-label="Log in"
                  title="Log in"
                  data-cursor="SIGN IN"
                  className="min-h-11 min-w-11 inline-flex items-center justify-center gap-2 border border-[var(--accent)] bg-[var(--accent)] px-2 sm:px-3 text-[#FAF9F7] hover:opacity-90 transition-opacity"
                >
                  <LogIn className="w-4 h-4 lg:hidden" strokeWidth={1.4} />
                  <span className="hidden lg:inline text-[9px] uppercase tracking-[0.16em]">
                    Log in
                  </span>
                </Link>
              </>
            )}
          </div>
        </div>

        {/* Mobile Nav */}
        <div className="md:hidden grid grid-cols-3 border-t border-[var(--border)]">
          {MOBILE_NAV_LINKS.map((link, idx) => {
            const active =
              link.href === "/"
                ? pathname === "/"
                : pathname.startsWith(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                onClick={(e) => handleNavClick(e, link.href)}
                className={`min-h-11 py-2 text-center text-[10px] uppercase tracking-[0.2em] ${
                  idx < MOBILE_NAV_LINKS.length - 1
                    ? "border-r border-[var(--border)]"
                    : ""
                } ${
                  active
                    ? "text-[var(--accent)] font-medium"
                    : "text-[var(--muted)]"
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </div>
      </header>

      <main className="flex-1 w-full">{children}</main>

      <footer className="border-t border-[var(--border)] bg-[var(--surface)]/60 mt-20">
        <div className="max-w-[1600px] mx-auto px-5 sm:px-10 py-10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 text-xs">
          <div className="flex items-center gap-3">
            <BrandMark className="w-4 h-4 text-[var(--accent)]" />
            <span className="font-serif text-lg tracking-[0.22em] uppercase text-[var(--ink)]">
              Knurl
            </span>
            <span className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-[var(--muted)] hidden sm:inline">
              Maison · Collection IV
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-[var(--muted)]">
            <HealthStrip />
            <div className="flex items-center gap-1 border-r border-[var(--border)] pr-4">
              <button
                type="button"
                aria-pressed={soundEnabled}
                onClick={() => setSoundEnabled(!soundEnabled)}
                title={
                  soundEnabled
                    ? "Turn order chime and sound feedback off"
                    : "Turn on the order chime and sound feedback"
                }
                className="min-h-11 inline-flex items-center gap-2 px-2.5 text-[10px] uppercase tracking-[0.14em] hover:text-[var(--ink)]"
              >
                {soundEnabled ? (
                  <Volume2 className="w-3.5 h-3.5" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
                Sound
              </button>
              <button
                type="button"
                aria-pressed={hapticsEnabled}
                disabled={!hapticsSupported}
                onClick={() => {
                  const enabled = !hapticsEnabled;
                  setHapticsEnabled(enabled);
                  if (enabled) navigator.vibrate(12);
                }}
                title={
                  hapticsSupported
                    ? hapticsEnabled
                      ? "Turn haptic feedback off"
                      : "Turn haptic feedback on"
                    : "Haptic feedback is unavailable in this browser"
                }
                className="min-h-11 inline-flex items-center gap-2 px-2.5 text-[10px] uppercase tracking-[0.14em] hover:text-[var(--ink)] disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Vibrate className="w-3.5 h-3.5" />
                Haptics
              </button>
            </div>
            <Link
              href="/"
              onClick={(e) => handleNavClick(e, "/")}
              className="text-[10px] uppercase tracking-[0.18em] hover:text-[var(--ink)] transition-colors"
            >
              Collection
            </Link>
            <Link
              href="/orders"
              onClick={(e) => handleNavClick(e, "/orders")}
              className="text-[10px] uppercase tracking-[0.18em] hover:text-[var(--ink)] transition-colors"
            >
              Orders
            </Link>
            <span className="hidden md:inline font-mono text-[9.5px] uppercase tracking-[0.16em]">
              / Search · G O Orders
            </span>
          </div>
        </div>
      </footer>

      {/* Bag Drawer */}
      {cartMounted && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            ref={cartOverlayRef}
            onClick={() => setCartOpen(false)}
            className="fixed inset-0 bg-[#0B0809]/65 backdrop-blur-[2px]"
          />
          <aside
            ref={cartPanelRef}
            aria-label="Shopping bag drawer"
            className="relative w-full max-w-md bg-[var(--surface)] border-l border-[var(--border-strong)] h-full flex flex-col z-10 will-change-transform"
          >
            <div className="px-7 py-6 border-b border-[var(--border)] flex items-center justify-between">
              <div>
                <h2 className="font-serif text-3xl font-light text-[var(--ink)] leading-none">
                  Your Bag <span className="italic text-[var(--accent)]">({cartCount})</span>
                </h2>
                <p className="font-mono text-[9.5px] uppercase tracking-[0.2em] text-[var(--muted)] mt-2">
                  Complimentary Insured Dispatch
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label="Close bag"
                className="p-2 text-[var(--ink)] hover:text-[var(--accent)] transition-colors"
              >
                <X className="w-5 h-5" strokeWidth={1.25} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-[var(--border)]">
              {cart.length === 0 ? (
                <div className="text-center py-28 px-8 space-y-3">
                  <ShoppingBag
                    className="w-8 h-8 text-[var(--muted)] mx-auto opacity-45"
                    strokeWidth={1.1}
                  />
                  <p className="font-serif italic text-2xl text-[var(--ink)]">
                    Your bag is empty.
                  </p>
                  <p className="text-xs font-light text-[var(--muted)]">
                    Select an object from Collection IV to begin.
                  </p>
                </div>
              ) : (
                cart.map((item) => (
                  <div key={item.productId} className="flex gap-4 p-6">
                    <img
                      src={item.imageUrl}
                      alt={item.name}
                      className="w-16 h-20 object-cover bg-[var(--surface-stone)] border border-[var(--border)] shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-serif text-lg leading-tight text-[var(--ink)] truncate">
                        {item.name}
                      </p>
                      <p className="font-mono text-[10.5px] text-[var(--muted)] tabular-nums mt-1">
                        {formatCurrency(item.price)}
                      </p>
                      <div className="mt-3 flex items-center justify-between">
                        <div className="inline-flex items-center border border-[var(--border-strong)]">
                          <button
                            type="button"
                            aria-label="Decrease quantity"
                            onClick={() =>
                              updateCartQty(item.productId, item.quantity - 1)
                            }
                            className="min-h-11 min-w-11 flex items-center justify-center hover:bg-[var(--surface-stone)]"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="px-3 font-mono text-[11px] tabular-nums">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label="Increase quantity"
                            onClick={() =>
                              updateCartQty(item.productId, item.quantity + 1)
                            }
                            className="min-h-11 min-w-11 flex items-center justify-center hover:bg-[var(--surface-stone)]"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="font-mono text-xs tabular-nums text-[var(--ink)]">
                            {formatCurrency(item.price * item.quantity)}
                          </span>
                          <button
                            type="button"
                            aria-label="Remove item"
                            onClick={() => removeFromCart(item.productId)}
                            className="min-h-11 min-w-11 flex items-center justify-center text-[var(--muted)] hover:text-[var(--danger)] transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.3} />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {cart.length > 0 && (
              <div className="p-7 border-t border-[var(--border-strong)] bg-[var(--canvas)]/60 space-y-5">
                <div className="space-y-2 text-xs">
                  <div className="flex items-center justify-between text-[var(--muted)] font-mono text-[10px] uppercase tracking-[0.16em]">
                    <span>Subtotal</span>
                    <span className="tabular-nums text-[var(--ink)]">
                      {formatCurrency(cartSubtotal)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[var(--muted)] font-mono text-[10px] uppercase tracking-[0.16em]">
                    <span>Est. Tax (8%)</span>
                    <span className="tabular-nums">
                      {formatCurrency(cartSubtotal * 0.08)}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  data-cursor="PAY"
                  onClick={() => {
                    setCartOpen(false);
                    navigateWithTransition("/checkout");
                  }}
                  className="btn-maison w-full py-4 px-6 text-[10.5px] font-medium flex items-center justify-between"
                >
                  <span>Proceed to Checkout</span>
                  <span className="inline-flex items-center gap-2 font-mono tabular-nums">
                    {formatCurrency(cartSubtotal * 1.08)}
                    <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                  </span>
                </button>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* Wishlist Drawer */}
      {wishMounted && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            ref={wishOverlayRef}
            onClick={() => setWishlistOpen(false)}
            className="fixed inset-0 bg-[#0B0809]/65 backdrop-blur-[2px]"
          />
          <aside
            ref={wishPanelRef}
            aria-label="Wishlist drawer"
            className="relative w-full max-w-md bg-[var(--surface)] border-l border-[var(--border-strong)] h-full flex flex-col z-10 will-change-transform"
          >
            <div className="px-7 py-6 border-b border-[var(--border)] flex items-center justify-between">
              <h2 className="font-serif text-3xl font-light text-[var(--ink)] leading-none">
                Saved <span className="italic text-[var(--accent)]">({wishlist.length})</span>
              </h2>
              <button
                type="button"
                onClick={() => setWishlistOpen(false)}
                aria-label="Close wishlist"
                className="p-2 text-[var(--ink)] hover:text-[var(--accent)] transition-colors"
              >
                <X className="w-5 h-5" strokeWidth={1.25} />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-[var(--border)]">
              {wishlistProducts.length === 0 ? (
                <div className="text-center py-28 px-8 space-y-3">
                  <Heart
                    className="w-8 h-8 text-[var(--muted)] mx-auto opacity-45"
                    strokeWidth={1.1}
                  />
                  <p className="font-serif italic text-2xl text-[var(--ink)]">
                    No saved objects.
                  </p>
                  <p className="text-xs font-light text-[var(--muted)]">
                    Select the heart on any gallery plate to preserve it here.
                  </p>
                </div>
              ) : (
                wishlistProducts.map((product) => (
                  <div key={product.id} className="flex gap-4 p-6">
                    <img
                      src={product.imageUrl}
                      alt={product.name}
                      className="w-16 h-20 object-cover bg-[var(--surface-stone)] border border-[var(--border)] shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-[var(--muted)]">
                        {product.sku}
                      </p>
                      <p className="font-serif text-lg leading-tight truncate text-[var(--ink)] mt-0.5">
                        {product.name}
                      </p>
                      <p className="font-mono text-[11px] tabular-nums mt-1 text-[var(--ink)]">
                        {formatCurrency(product.price)}
                      </p>
                      <div className="mt-3 flex items-center gap-4">
                        <button
                          type="button"
                          onClick={() => {
                            addToCart(product, 1);
                            setWishlistOpen(false);
                            setCartOpen(true);
                          }}
                          className="btn-maison px-4 py-1.5 text-[9.5px]"
                        >
                          Add to Bag
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleWishlist(product)}
                          className="text-[10px] uppercase tracking-[0.16em] text-[var(--muted)] hover:text-[var(--danger)] transition-colors"
                        >
                          Remove
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </aside>
        </div>
      )}

      {/* Toast Stack */}
      <div
        ref={toastContainerRef}
        aria-live="polite"
        className="fixed bottom-5 right-5 z-[60] flex flex-col gap-2.5 w-80 max-w-[calc(100vw-2.5rem)]"
      >
        {toasts.map((t) => {
          const stripeColor =
            t.variant === "success"
              ? "border-l-[var(--live)]"
              : t.variant === "warning"
              ? "border-l-[var(--mock)]"
              : t.variant === "error"
              ? "border-l-[var(--danger)]"
              : "border-l-[var(--accent)]";
          return (
            <div
              key={t.id}
              data-toast-id={t.id}
              className={`border border-[var(--border-strong)] border-l-2 ${stripeColor} bg-[var(--surface)]/95 backdrop-blur-md p-4 flex items-start gap-2.5`}
            >
              {(t.variant === "warning" || t.variant === "error") && (
                <AlertTriangle
                  className={`w-4 h-4 shrink-0 mt-0.5 ${
                    t.variant === "error"
                      ? "text-[var(--danger)]"
                      : "text-[var(--mock)]"
                  }`}
                />
              )}
              <div className="flex-1 min-w-0">
                <p className="font-mono text-[10px] uppercase tracking-[0.14em] font-medium text-[var(--ink)]">
                  {t.title}
                </p>
                {t.description && (
                  <p className="text-xs font-light text-[var(--ink-secondary)] mt-1 leading-snug">
                    {t.description}
                  </p>
                )}
              </div>
              {t.undoLabel && t.onUndo && (
                <button
                  type="button"
                  onClick={() => {
                    t.onUndo?.();
                    dismissToast(t.id);
                  }}
                  className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-[var(--accent)] hover:underline shrink-0"
                >
                  {t.undoLabel}
                </button>
              )}
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dismissToast(t.id)}
                className="text-[var(--muted)] hover:text-[var(--ink)] shrink-0"
              >
                <X className="w-3.5 h-3.5" strokeWidth={1.3} />
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}
