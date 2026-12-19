"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRight, Heart, Minus, Plus, Star, X } from "lucide-react";
import type { Product } from "@/types";
import { formatCurrency } from "@/lib/format";
import {
  getEase,
  gsap,
  loadScrambleText,
  prefersReducedMotion,
  spawnCartFly,
  spawnHeartBurst,
} from "@/lib/motion/gsap";
import { useApp } from "./AppProvider";

export function ProductDetailModal({
  product,
  sourceRect,
  onClose,
  onBuyNow,
}: {
  product: Product | null;
  sourceRect?: DOMRect | null;
  onClose: () => void;
  onBuyNow: (product: Product, quantity: number) => void;
}) {
  const { addToCart, wishlist, toggleWishlist } = useApp();
  const [qty, setQty] = useState(1);
  const [activeProduct, setActiveProduct] = useState<Product | null>(product);

  const overlayRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const titleRef = useRef<HTMLHeadingElement | null>(null);
  const closingRef = useRef(false);

  const handleClose = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    const overlay = overlayRef.current;
    const panel = panelRef.current;
    if (!overlay || !panel) {
      closingRef.current = false;
      setActiveProduct(null);
      onClose();
      return;
    }
    const ease = getEase();
    const dur = prefersReducedMotion() ? 0.14 : 0.22;
    gsap.killTweensOf([overlay, panel, imgRef.current, titleRef.current]);
    gsap.to(overlay, { opacity: 0, duration: dur, ease });
    gsap.to(panel, {
      opacity: 0,
      y: prefersReducedMotion() ? 0 : 14,
      duration: dur,
      ease,
      onComplete: () => {
        closingRef.current = false;
        setActiveProduct(null);
        onClose();
      },
    });
  }, [onClose]);

  useEffect(() => {
    if (product) {
      closingRef.current = false;
      setQty(1);
      setActiveProduct(product);
    } else if (activeProduct && !closingRef.current) {
      setActiveProduct(null);
    }
  }, [product, activeProduct]);

  useEffect(() => {
    if (!activeProduct) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeProduct, handleClose]);

  // Signature 4: Shared-element FLIP image morph from clicked card + single ScrambleText title decode
  useEffect(() => {
    if (!activeProduct) return;
    const overlay = overlayRef.current;
    const panel = panelRef.current;
    const img = imgRef.current;
    const title = titleRef.current;
    if (!overlay || !panel) return;

    const reduced = prefersReducedMotion();
    const ease = getEase();

    if (reduced) {
      gsap.fromTo(overlay, { opacity: 0 }, { opacity: 1, duration: 0.16 });
      gsap.fromTo(panel, { opacity: 0 }, { opacity: 1, duration: 0.18 });
      return;
    }

    gsap.fromTo(overlay, { opacity: 0 }, { opacity: 1, duration: 0.28, ease });
    gsap.fromTo(
      panel,
      { opacity: 0, y: 18 },
      { opacity: 1, y: 0, duration: 0.36, ease, clearProps: "transform" }
    );

    // Transform-only shared-element FLIP from card thumbnail rect to modal studio plate
    if (img && sourceRect && sourceRect.width > 0 && sourceRect.height > 0) {
      const targetRect = img.getBoundingClientRect();
      if (targetRect.width > 0 && targetRect.height > 0) {
        const dx = sourceRect.left - targetRect.left;
        const dy = sourceRect.top - targetRect.top;
        const sx = sourceRect.width / targetRect.width;
        const sy = sourceRect.height / targetRect.height;

        gsap.fromTo(
          img,
          {
            x: dx,
            y: dy,
            scaleX: sx,
            scaleY: sy,
            transformOrigin: "top left",
          },
          {
            x: 0,
            y: 0,
            scaleX: 1,
            scaleY: 1,
            duration: 0.56,
            ease,
            clearProps: "transform,transformOrigin",
          }
        );
      }
    } else if (img) {
      gsap.fromTo(
        img,
        { clipPath: "inset(100% 0 0 0)", scale: 1.04 },
        {
          clipPath: "inset(0% 0 0 0)",
          scale: 1,
          duration: 0.5,
          ease,
          clearProps: "clipPath,transform",
        }
      );
    }

    // Hardware hex/SKU ScrambleText title decode once
    let cancelled = false;
    if (title) {
      const finalTitle = activeProduct.name;
      loadScrambleText().then(() => {
        if (cancelled || !titleRef.current) return;
        gsap.to(titleRef.current, {
          duration: 0.56,
          scrambleText: {
            text: finalTitle,
            chars: "0123456789ABCDEF/-",
            speed: 0.65,
            revealDelay: 0.08,
          },
          ease: "none",
        });
      });
    }

    return () => {
      cancelled = true;
      gsap.killTweensOf([overlay, panel, img, title]);
    };
  }, [activeProduct, sourceRect]);

  if (!activeProduct) return null;

  const saved = wishlist.includes(activeProduct.id);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-8"
      role="dialog"
      aria-modal="true"
      aria-labelledby="product-modal-title"
    >
      <div
        ref={overlayRef}
        onClick={handleClose}
        className="fixed inset-0 bg-[#0B0809]/70 backdrop-blur-[3px]"
      />
      <div
        ref={panelRef}
        className="relative z-10 w-full max-w-5xl max-h-[92vh] overflow-y-auto bg-[var(--surface)] border border-[var(--border-strong)] grid grid-cols-1 md:grid-cols-12"
      >
        <button
          type="button"
          aria-label="Close dossier"
          onClick={handleClose}
          data-cursor="CLOSE"
          className="absolute top-5 right-5 z-20 p-2 bg-[var(--surface)]/90 text-[var(--ink)] hover:text-[var(--accent)] transition-colors"
        >
          <X className="w-5 h-5" strokeWidth={1.25} />
        </button>

        {/* Left Full-Bleed Studio Plate */}
        <div className="md:col-span-6 relative bg-[var(--surface-stone)] min-h-[340px] md:min-h-[580px] overflow-visible md:overflow-hidden">
          <img
            ref={imgRef}
            src={activeProduct.imageUrl}
            alt={activeProduct.name}
            className={`w-full h-full object-cover will-change-transform ${
              activeProduct.stock === 0 ? "grayscale opacity-65" : ""
            }`}
          />
          <span className="absolute top-5 left-5 px-3 py-1 bg-[#FAF9F7]/90 dark:bg-[#0D0A0B]/85 font-mono text-[9.5px] uppercase tracking-[0.22em] text-[#120E0F] dark:text-[#FAF9F7]">
            {activeProduct.category}
          </span>
        </div>

        {/* Right Dossier Specification Sheet */}
        <div className="md:col-span-6 p-7 sm:p-11 flex flex-col justify-between gap-8">
          <div className="space-y-5">
            <div className="flex items-center justify-between pr-8 font-mono text-[10px] uppercase tracking-[0.2em] text-[var(--muted)]">
              <span>{activeProduct.sku}</span>
              <span className="inline-flex items-center gap-1.5 text-[var(--ink)]">
                <Star className="w-3 h-3 fill-[var(--accent)] text-[var(--accent)]" />
                {activeProduct.rating.toFixed(1)} ({activeProduct.reviewCount})
              </span>
            </div>

            <h2
              id="product-modal-title"
              ref={titleRef}
              className="font-serif font-light text-3xl sm:text-5xl leading-[1.06] text-[var(--ink)]"
            >
              {activeProduct.name}
            </h2>

            <div className="flex items-baseline gap-3">
              <span className="font-mono text-xl tabular-nums text-[var(--ink)]">
                {formatCurrency(activeProduct.price)}
              </span>
              {activeProduct.compareAtPrice && (
                <span className="font-mono text-xs line-through text-[var(--muted)] tabular-nums">
                  {formatCurrency(activeProduct.compareAtPrice)}
                </span>
              )}
            </div>

            <p className="text-sm font-light text-[var(--ink-secondary)] leading-[1.75]">
              {activeProduct.description}
            </p>

            {/* Availability hairline */}
            <div className="space-y-2 pt-1">
              <p
                className={`font-mono text-[10px] uppercase tracking-[0.18em] ${
                  activeProduct.stock === 0
                    ? "text-[var(--danger)]"
                    : activeProduct.stock < 12
                    ? "text-[var(--mock)]"
                    : "text-[var(--live)]"
                }`}
              >
                {activeProduct.stock === 0
                  ? "Currently unavailable · Archive waitlist"
                  : activeProduct.stock < 12
                  ? `Private stock · Only ${activeProduct.stock} remaining`
                  : `Available for immediate dispatch (${activeProduct.stock} ready)`}
              </p>
              <div className="h-[1px] w-full bg-[var(--border)] overflow-hidden">
                <div
                  className={`h-full transition-all duration-500 ${
                    activeProduct.stock === 0
                      ? "bg-[var(--danger)]"
                      : activeProduct.stock < 12
                      ? "bg-[var(--mock)]"
                      : "bg-[var(--live)]"
                  }`}
                  style={{
                    width: `${Math.min(100, (activeProduct.stock / 35) * 100)}%`,
                  }}
                />
              </div>
            </div>

            {/* Specifications Ledger */}
            <div className="pt-3">
              <p className="font-mono text-[9.5px] uppercase tracking-[0.24em] text-[var(--muted)] mb-2">
                Technical Dossier
              </p>
              <dl className="divide-y divide-[var(--border)] border-y border-[var(--border)] text-xs">
                {Object.entries(activeProduct.specs).map(([k, v]) => (
                  <div
                    key={k}
                    className="py-3 grid grid-cols-5 gap-3 items-baseline"
                  >
                    <dt className="col-span-2 font-mono text-[9.5px] uppercase tracking-[0.16em] text-[var(--muted)]">
                      {k}
                    </dt>
                    <dd className="col-span-3 text-[var(--ink)] font-light text-right sm:text-left">
                      {v}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </div>

          {/* Actions */}
          <div className="space-y-3 pt-4 border-t border-[var(--border)]">
            <div className="flex items-stretch gap-3">
              <div className="inline-flex items-center border border-[var(--border-strong)]">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  disabled={qty <= 1 || activeProduct.stock === 0}
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="px-3 py-2.5 hover:bg-[var(--surface-stone)] disabled:opacity-35"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="px-4 font-mono text-xs tabular-nums">
                  {qty}
                </span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  disabled={qty >= activeProduct.stock || activeProduct.stock === 0}
                  onClick={() =>
                    setQty((q) => Math.min(activeProduct.stock, q + 1))
                  }
                  className="px-3 py-2.5 hover:bg-[var(--surface-stone)] disabled:opacity-35"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                aria-label="Save to wishlist"
                onClick={(e) => {
                  spawnHeartBurst(e.currentTarget);
                  toggleWishlist(activeProduct);
                }}
                className={`px-4 border transition-colors ${
                  saved
                    ? "bg-[var(--accent)] text-[#FAF9F7] border-[var(--accent)]"
                    : "border-[var(--border-strong)] text-[var(--ink)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                }`}
              >
                <Heart
                  className={`w-4 h-4 ${saved ? "fill-current" : ""}`}
                  strokeWidth={1.3}
                />
              </button>

              <button
                type="button"
                disabled={activeProduct.stock === 0}
                onClick={() => {
                  spawnCartFly(
                    imgRef.current?.getBoundingClientRect() || null,
                    activeProduct.imageUrl
                  );
                  addToCart(activeProduct, qty);
                  handleClose();
                }}
                className="btn-atelier-outline flex-1 py-3 px-4 text-[10px] font-medium disabled:opacity-35"
              >
                Add to Bag
              </button>
            </div>

            <button
              type="button"
              disabled={activeProduct.stock === 0}
              data-cursor="BUY"
              onClick={() => onBuyNow(activeProduct, qty)}
              className="btn-maison w-full py-4 px-6 text-[10.5px] font-medium flex items-center justify-between disabled:opacity-35 disabled:cursor-not-allowed"
            >
              <span>Acquire Now</span>
              <span className="inline-flex items-center gap-2 font-mono tabular-nums">
                {formatCurrency(activeProduct.price * qty)}
                <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
