"use client";

import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  Eye,
  Heart,
  LayoutGrid,
  List,
  RefreshCw,
  SearchX,
  ShoppingBag,
  Star,
  X,
} from "lucide-react";
import type { Product, ProductCategory, SearchResponse } from "@/types";
import { formatCurrency } from "@/lib/format";
import {
  getEase,
  gsap,
  isMobileViewport,
  loadFlip,
  loadScrollTrigger,
  loadSplitText,
  prefersReducedMotion,
  spawnCartFly,
  spawnHeartBurst,
} from "@/lib/motion/gsap";
import { useApp } from "./AppProvider";
import { useMotion } from "./motion/MotionProvider";
import { MagneticAction, TiltPlate } from "./motion/CardMotionHelpers";
import { ProductDetailModal } from "./ProductDetailModal";

const CATEGORIES: Array<"All" | ProductCategory> = [
  "All",
  "Audio",
  "Wearables",
  "Workspace",
  "Smart Home",
  "Accessories",
];

const LOOKBOOK_META: Record<
  ProductCategory,
  { numeral: string; note: string; image: string }
> = {
  Audio: {
    numeral: "I",
    note: "Acoustics & Silence",
    image:
      "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=85",
  },
  Wearables: {
    numeral: "II",
    note: "Titanium Horology",
    image:
      "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=900&q=85",
  },
  Workspace: {
    numeral: "III",
    note: "Sculpted Desk Tools",
    image:
      "https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=900&q=85",
  },
  "Smart Home": {
    numeral: "IV",
    note: "Ambient Architecture",
    image:
      "https://images.unsplash.com/photo-1545454675-3531b543be5d?auto=format&fit=crop&w=900&q=85",
  },
  Accessories: {
    numeral: "V",
    note: "Power & Carry",
    image:
      "https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=900&q=85",
  },
};

const PRICE_RANGES = [
  { value: "all", label: "All Prices" },
  { value: "under-150", label: "Under $150", max: 150 },
  { value: "150-300", label: "$150 – $300", min: 150, max: 300 },
  { value: "over-300", label: "$300+", min: 300 },
];

export function CatalogView() {
  const router = useRouter();
  const { preloaderDone, navigateWithTransition } = useMotion();
  const {
    searchQuery,
    setSearchQuery,
    addToCart,
    wishlist,
    toggleWishlist,
    setCartOpen,
  } = useApp();

  const [category, setCategory] = useState<"All" | ProductCategory>("All");
  const [priceRange, setPriceRange] = useState("all");
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sort, setSort] = useState("relevance");
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [products, setProducts] = useState<Product[]>([]);
  const [allCatalog, setAllCatalog] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [selectedSourceRect, setSelectedSourceRect] = useState<DOMRect | null>(null);

  const heroRef = useRef<HTMLElement | null>(null);
  const heroTitleRef = useRef<HTMLHeadingElement | null>(null);
  const heroCopyRef = useRef<HTMLDivElement | null>(null);
  const heroWatermarkRef = useRef<HTMLSpanElement | null>(null);
  const heroImgRef = useRef<HTMLImageElement | null>(null);
  const heroEnteredRef = useRef(false);
  const catalogSectionRef = useRef<HTMLElement | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  const flipStateRef = useRef<unknown>(null);
  const gridRevealedRef = useRef(false);
  const prevProductKeyRef = useRef("");
  const tabRuleRef = useRef<HTMLSpanElement | null>(null);
  const tabListRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    fetch("/api/products", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d && Array.isArray(d.products)) setAllCatalog(d.products);
      })
      .catch(() => {});
  }, []);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const sp = new URLSearchParams();
      if (category !== "All") sp.set("category", category);
      if (inStockOnly) sp.set("inStock", "true");
      if (sort !== "relevance") sp.set("sort", sort);
      const range = PRICE_RANGES.find((r) => r.value === priceRange);
      if (range?.min !== undefined) sp.set("minPrice", String(range.min));
      if (range?.max !== undefined) sp.set("maxPrice", String(range.max));

      if (searchQuery.trim()) {
        sp.set("q", searchQuery.trim());
        const res = await fetch(`/api/search?${sp.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error("Failed to search catalog");
        const data = (await res.json()) as SearchResponse;
        if (gridRef.current && !prefersReducedMotion()) {
          const Flip = await loadFlip();
          const items = Array.from(
            gridRef.current.querySelectorAll("[data-flip-id]")
          );
          if (items.length) {
            flipStateRef.current = Flip.getState(items);
          }
        }
        setProducts(data.products);
      } else {
        const res = await fetch(`/api/products?${sp.toString()}`, {
          cache: "no-store",
        });
        if (!res.ok) throw new Error("Failed to load products");
        const data = await res.json();
        if (gridRef.current && !prefersReducedMotion()) {
          const Flip = await loadFlip();
          const items = Array.from(
            gridRef.current.querySelectorAll("[data-flip-id]")
          );
          if (items.length) {
            flipStateRef.current = Flip.getState(items);
          }
        }
        setProducts(data.products);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setLoading(false);
    }
  }, [category, priceRange, inStockOnly, sort, searchQuery]);

  useEffect(() => {
    const t = window.setTimeout(loadProducts, searchQuery.trim() ? 220 : 0);
    return () => window.clearTimeout(t);
  }, [loadProducts, searchQuery]);

  const openProduct = (product: Product, sourceEl?: HTMLElement | null) => {
    const img =
      sourceEl?.tagName === "IMG"
        ? sourceEl
        : sourceEl?.querySelector("img") || null;
    setSelectedSourceRect(img ? img.getBoundingClientRect() : null);
    setSelectedProduct(product);
  };

  // Signature 1 handoff: Hero SplitText mask-line reveal right after preloader opens
  useEffect(() => {
    if (!preloaderDone || heroEnteredRef.current) return;
    heroEnteredRef.current = true;
    const title = heroTitleRef.current;
    const copy = heroCopyRef.current;
    if (!title) return;

    const ease = getEase();
    if (prefersReducedMotion()) {
      gsap.fromTo(
        [title, copy].filter(Boolean),
        { opacity: 0 },
        { opacity: 1, duration: 0.25, stagger: 0.06, clearProps: "opacity" }
      );
      return;
    }

    let cancelled = false;
    let splitInstance: { revert: () => void } | null = null;

    loadSplitText().then((SplitText) => {
      if (cancelled || !heroTitleRef.current) return;
      const split = SplitText.create(heroTitleRef.current, {
        type: "lines",
        mask: "lines",
      });
      splitInstance = split;
      gsap.fromTo(
        split.lines,
        { yPercent: 110, opacity: 0.01 },
        {
          yPercent: 0,
          opacity: 1,
          duration: 0.72,
          stagger: 0.1,
          ease,
          clearProps: "transform,opacity",
        }
      );
      if (copy) {
        gsap.fromTo(
          copy.children,
          { opacity: 0, y: 14 },
          {
            opacity: 1,
            y: 0,
            duration: 0.56,
            stagger: 0.08,
            delay: 0.16,
            ease,
            clearProps: "transform,opacity",
          }
        );
      }
    });

    return () => {
      cancelled = true;
      splitInstance?.revert();
    };
  }, [preloaderDone]);

  // Signature 2: Hero-to-catalog ScrollTrigger parallax (desktop only)
  useEffect(() => {
    if (prefersReducedMotion() || isMobileViewport() || !heroRef.current) return;
    let cancelled = false;
    let ctx: gsap.Context | null = null;

    loadScrollTrigger().then(() => {
      if (cancelled || !heroRef.current) return;
      ctx = gsap.context(() => {
        const trigger = heroRef.current!;
        if (heroCopyRef.current?.parentElement) {
          gsap.to(heroCopyRef.current.parentElement, {
            yPercent: -8,
            ease: "none",
            scrollTrigger: {
              trigger,
              start: "top top",
              end: "bottom top",
              scrub: 0.6,
            },
          });
        }
        if (heroWatermarkRef.current) {
          gsap.to(heroWatermarkRef.current, {
            yPercent: -22,
            ease: "none",
            scrollTrigger: {
              trigger,
              start: "top top",
              end: "bottom top",
              scrub: 0.8,
            },
          });
        }
        if (heroImgRef.current) {
          gsap.to(heroImgRef.current, {
            yPercent: 14,
            scale: 1.06,
            ease: "none",
            scrollTrigger: {
              trigger,
              start: "top top",
              end: "bottom top",
              scrub: 0.6,
            },
          });
        }
      }, heroRef);
    });

    return () => {
      cancelled = true;
      ctx?.revert();
    };
  }, [allCatalog.length]);

  // Sliding underline on active category tab (transform-only)
  useLayoutEffect(() => {
    const list = tabListRef.current;
    const rule = tabRuleRef.current;
    if (!list || !rule) return;
    const activeBtn = list.querySelector<HTMLElement>('[aria-selected="true"]');
    if (!activeBtn) return;
    const listRect = list.getBoundingClientRect();
    const btnRect = activeBtn.getBoundingClientRect();
    const x = btnRect.left - listRect.left;
    const scaleX = btnRect.width / 100;
    if (prefersReducedMotion()) {
      gsap.set(rule, { x, scaleX, opacity: 1 });
    } else {
      gsap.to(rule, {
        x,
        scaleX,
        opacity: 1,
        duration: 0.34,
        ease: getEase(),
      });
    }
  }, [category]);

  // Signature 3: Staggered clip-path reveal on initial grid + Flip layout morph on filter/search
  useEffect(() => {
    if (loading || viewMode !== "grid" || products.length === 0 || !gridRef.current) {
      return;
    }
    const grid = gridRef.current;
    const productKey = products.map((p) => p.id).join("|");
    if (prevProductKeyRef.current === productKey && gridRevealedRef.current) {
      return;
    }
    prevProductKeyRef.current = productKey;
    const ease = getEase();

    if (prefersReducedMotion()) {
      const items = Array.from(grid.querySelectorAll("[data-flip-id]"));
      if (items.length) {
        gsap.fromTo(
          items,
          { opacity: 0 },
          { opacity: 1, duration: 0.2, stagger: 0.02, clearProps: "opacity" }
        );
      }
      gridRevealedRef.current = true;
      flipStateRef.current = null;
      return;
    }

    // Subsequent filter/search updates: smooth Flip layout morph
    const savedState = flipStateRef.current;
    if (savedState && gridRevealedRef.current) {
      flipStateRef.current = null;
      loadFlip().then((Flip) => {
        if (!gridRef.current) return;
        const targets = Array.from(
          gridRef.current.querySelectorAll("[data-flip-id]")
        );
        if (targets.length === 0) return;
        Flip.from(savedState as Flip.FlipState, {
          targets,
          duration: 0.46,
          ease,
          scale: true,
          absolute: true,
          stagger: 0.022,
          onEnter: (els) =>
            gsap.fromTo(
              els,
              { opacity: 0, clipPath: "inset(100% 0 0 0)" },
              {
                opacity: 1,
                clipPath: "inset(0% 0 0 0)",
                duration: 0.42,
                ease,
                clearProps: "clipPath,opacity",
              }
            ),
          onLeave: (els) =>
            gsap.to(els, { opacity: 0, scale: 0.94, duration: 0.22, ease }),
        });
      });
      return;
    }

    // Initial mount: staggered clip-path image shutter reveal (not a generic fade-up!)
    gridRevealedRef.current = true;
    const plates = Array.from(
      grid.querySelectorAll<HTMLElement>(".gallery-plate")
    );
    const metas = Array.from(
      grid.querySelectorAll<HTMLElement>("[data-card-meta]")
    );
    if (plates.length === 0 && metas.length === 0) return;
    let ctx: gsap.Context | null = null;
    loadScrollTrigger().then(() => {
      if (!gridRef.current) return;
      ctx = gsap.context(() => {
        if (plates.length) {
          gsap.fromTo(
            plates,
            { clipPath: "inset(100% 0 0 0)", scale: 1.04 },
            {
              clipPath: "inset(0% 0 0 0)",
              scale: 1,
              duration: 0.62,
              stagger: { amount: 0.34, from: "start" },
              ease,
              clearProps: "clipPath,transform",
              scrollTrigger: {
                trigger: grid,
                start: "top 88%",
                once: true,
              },
            }
          );
        }
        if (metas.length) {
          gsap.fromTo(
            metas,
            { opacity: 0, y: 10 },
            {
              opacity: 1,
              y: 0,
              duration: 0.44,
              stagger: { amount: 0.28, from: "start" },
              delay: 0.14,
              ease,
              clearProps: "transform,opacity",
              scrollTrigger: {
                trigger: grid,
                start: "top 88%",
                once: true,
              },
            }
          );
        }
      }, grid);
    });
    return () => {
      ctx?.revert();
    };
  }, [loading, products, viewMode]);

  const handleBuyNow = (product: Product, quantity = 1) => {
    setSelectedProduct(null);
    addToCart(product, quantity);
    setCartOpen(false);
    navigateWithTransition(
      `/checkout?buyNow=${encodeURIComponent(product.id)}&qty=${quantity}`
    );
  };

  const resetFilters = () => {
    setCategory("All");
    setPriceRange("all");
    setInStockOnly(false);
    setSort("relevance");
    setSearchQuery("");
  };

  const selectLookbook = (cat: ProductCategory) => {
    setCategory(cat);
    const el = document.getElementById("catalog-section");
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const pool = allCatalog.length > 0 ? allCatalog : products;
  const heroFlagship =
    pool.find((p) => p.id === "prod-aether-anc") ||
    pool.find((p) => p.stock > 0) ||
    pool[0];
  const featureIcon =
    pool.find((p) => p.id === "prod-chronos-watch") ||
    pool.find((p) => p.id !== heroFlagship?.id && p.stock > 0);

  const countByCategory = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of pool) map[p.category] = (map[p.category] ?? 0) + 1;
    return map;
  }, [pool]);

  const hasActiveFilters =
    category !== "All" ||
    priceRange !== "all" ||
    inStockOnly ||
    Boolean(searchQuery.trim());

  return (
    <div className="w-full">
      {/* 1. FULL-BLEED LACQUERED BORDEAUX CAMPAIGN DIPTYCH */}
      <section
        ref={heroRef}
        className="w-full grid grid-cols-1 lg:grid-cols-12 min-h-[78vh] lg:min-h-[82vh] border-b border-[var(--border)] overflow-hidden"
      >
        {/* Left Lacquered Chamber */}
        <div className="lg:col-span-6 relative lacquer-chamber text-[#FAF9F7] px-7 sm:px-14 lg:px-16 py-12 sm:py-16 flex flex-col justify-between overflow-hidden">
          {/* Subtle oversized Roman numeral watermark */}
          <span
            ref={heroWatermarkRef}
            aria-hidden="true"
            className="select-none pointer-events-none absolute -right-8 -bottom-16 font-serif font-light text-[22rem] sm:text-[28rem] leading-none text-white/[0.04] will-change-transform"
          >
            IV
          </span>

          <div className="relative z-10 flex items-center justify-between gap-4 font-mono text-[10px] uppercase tracking-[0.26em] text-[#E3D1D5]">
            <span>Maison Knurl</span>
            <span>Edition IV · 2026</span>
          </div>

          <div className="relative z-10 space-y-7 py-10 max-w-xl">
            <h1
              ref={heroTitleRef}
              className="font-serif font-light text-[clamp(3.2rem,6.4vw,5.8rem)] leading-[0.95] tracking-[-0.015em] text-[#FAF9F7]"
            >
              Objects of
              <br />
              <span className="italic text-[#F2DDE2]">quiet</span> permanence.
            </h1>

            <div ref={heroCopyRef} className="space-y-7">
              <p className="text-sm sm:text-[15px] font-light text-[#E4D5D8]/85 max-w-md leading-[1.75]">
                Machined titanium horology, beryllium studio acoustics, and calm
                architectural instruments — crafted in small numbered runs.
              </p>

              <div className="flex flex-wrap items-center gap-6 pt-2">
                <a
                  href="#catalog-section"
                  data-cursor="EXPLORE"
                  className="inline-flex items-center gap-3 px-8 py-4 bg-[#FAF9F7] text-[#3B0B15] text-[10.5px] font-medium uppercase tracking-[0.2em] hover:bg-[#F0E3E6] transition-colors"
                >
                  Explore Boutique
                  <ArrowRight className="w-3.5 h-3.5" strokeWidth={1.5} />
                </a>
                {heroFlagship && (
                  <button
                    type="button"
                    data-cursor="VIEW"
                    onClick={() => openProduct(heroFlagship, heroImgRef.current)}
                    className="link-maison text-[10.5px] font-normal uppercase tracking-[0.2em] text-[#F4E6E9]"
                  >
                    Inspect Plate 01
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="relative z-10 flex items-center justify-between pt-6 border-t border-white/[0.14] text-[10px] font-mono uppercase tracking-[0.22em] text-[#DFCBD0]">
            <a
              href="#manifesto"
              className="inline-flex items-center gap-2 hover:text-white transition-colors"
            >
              <ArrowDown className="w-3 h-3" />
              Scroll to discover
            </a>
            <span>{pool.length || 12} Numbered Instruments</span>
          </div>
        </div>

        {/* Right Edge-to-Edge Studio Photograph */}
        <div className="lg:col-span-6 relative min-h-[420px] lg:min-h-full bg-[#141012] overflow-hidden group">
          {heroFlagship && (
            <>
              <img
                ref={heroImgRef}
                src={heroFlagship.imageUrl}
                alt={heroFlagship.name}
                className="absolute inset-0 w-full h-full object-cover transition-transform duration-[1400ms] ease-out group-hover:scale-[1.03] will-change-transform"
              />
              <div
                className="absolute inset-0 pointer-events-none"
                style={{
                  background:
                    "linear-gradient(180deg, rgba(14,10,12,0.08) 0%, rgba(14,10,12,0.12) 55%, rgba(14,10,12,0.72) 100%)",
                }}
              />

              {/* Museum Placard */}
              <button
                type="button"
                data-cursor="VIEW"
                onClick={() => openProduct(heroFlagship, heroImgRef.current)}
                className="absolute bottom-7 left-7 right-7 sm:right-auto sm:min-w-[300px] text-left bg-[#FAF9F7]/94 dark:bg-[#0D0A0B]/92 backdrop-blur-md text-[#120E0F] dark:text-[#FAF9F7] px-6 py-4 border border-black/10 dark:border-white/15 flex items-center justify-between gap-6 hover:bg-[#3B0B15] hover:text-[#FAF9F7] dark:hover:bg-[#3B0B15] transition-colors duration-300"
              >
                <div>
                  <p className="font-mono text-[9.5px] uppercase tracking-[0.22em] opacity-65">
                    Plate 01 · {heroFlagship.sku}
                  </p>
                  <p className="font-serif text-xl mt-0.5 leading-tight">
                    {heroFlagship.name}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <p className="font-mono text-xs tabular-nums">
                    {formatCurrency(heroFlagship.price)}
                  </p>
                  <p className="text-[9.5px] uppercase tracking-[0.18em] opacity-70 mt-0.5">
                    View →
                  </p>
                </div>
              </button>
            </>
          )}
        </div>
      </section>

      {/* 2. ATELIER MANIFESTO & ARCHITECTURAL FIGURES */}
      <section
        id="manifesto"
        className="max-w-[1440px] mx-auto px-6 sm:px-12 py-20 sm:py-28 scroll-mt-20"
      >
        <div className="max-w-3xl mx-auto text-center space-y-8">
          <p className="font-mono text-[10px] uppercase tracking-[0.3em] text-[var(--accent)]">
            The Philosophy
          </p>
          <p className="font-serif font-light text-3xl sm:text-5xl leading-[1.2] tracking-[-0.01em] text-[var(--ink)]">
            We machine fewer objects, to tolerances once reserved for{" "}
            <span className="italic text-[var(--accent)]">fine horology.</span>
          </p>
          <div className="h-px w-16 bg-[var(--accent)] mx-auto" />
        </div>

        <div className="mt-16 sm:mt-20 grid grid-cols-1 sm:grid-cols-3 border-y border-[var(--border)] divide-y sm:divide-y-0 sm:divide-x divide-[var(--border)]">
          <ManifestoStat numeral="05" label="Curated Departments" />
          <ManifestoStat numeral="02 YR" label="Anodized Chassis Warranty" />
          <ManifestoStat numeral="30 D" label="Private Studio Trial" />
        </div>
      </section>

      {/* 3. FULL-WIDTH ZERO-GAP EDITORIAL LOOKBOOK WALL */}
      <section id="lookbook" className="w-full scroll-mt-20">
        <div className="max-w-[1600px] mx-auto px-5 sm:px-10 pb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-[var(--accent)]">
              Curated Lookbook
            </p>
            <h2 className="font-serif font-light text-4xl sm:text-5xl tracking-[-0.01em] text-[var(--ink)]">
              Five <span className="italic">departments</span>
            </h2>
          </div>
          <p className="text-xs text-[var(--ink-secondary)] max-w-xs leading-relaxed">
            Select any department plate to enter its curated selection inside
            the boutique below.
          </p>
        </div>

        <div className="w-full grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-px bg-[var(--border)] border-y border-[var(--border)]">
          {(Object.keys(LOOKBOOK_META) as ProductCategory[]).map((cat) => {
            const meta = LOOKBOOK_META[cat];
            const active = category === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => selectLookbook(cat)}
                className="group relative aspect-[3/4.1] bg-[#120E0F] overflow-hidden text-left flex flex-col justify-between p-5 sm:p-6"
              >
                <img
                  src={meta.image}
                  alt={cat}
                  loading="lazy"
                  className="absolute inset-0 w-full h-full object-cover opacity-75 group-hover:opacity-95 group-hover:scale-105 transition-all duration-[900ms] ease-out"
                />
                <div
                  className="absolute inset-0 transition-opacity duration-500"
                  style={{
                    background: active
                      ? "linear-gradient(180deg, rgba(59,11,21,0.35) 0%, rgba(59,11,21,0.88) 100%)"
                      : "linear-gradient(180deg, rgba(12,9,10,0.18) 0%, rgba(12,9,10,0.82) 100%)",
                  }}
                />

                <div className="relative z-10 flex items-center justify-between font-mono text-[10px] tracking-[0.2em] text-white/85">
                  <span>{meta.numeral}</span>
                  <span>
                    {String(countByCategory[cat] ?? 0).padStart(2, "0")} PCS
                  </span>
                </div>

                <div className="relative z-10 text-white space-y-1.5">
                  <p className="font-serif text-2xl sm:text-3xl font-light leading-none">
                    {cat}
                  </p>
                  <p className="text-[11px] font-light text-white/75 tracking-[0.06em]">
                    {meta.note}
                  </p>
                  <span
                    className={`block h-[1px] bg-white transition-all duration-500 mt-3 ${
                      active ? "w-full" : "w-6 group-hover:w-full"
                    }`}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. THE COMPLETE BOUTIQUE GALLERY */}
      <section
        id="catalog-section"
        ref={catalogSectionRef}
        className="max-w-[1600px] mx-auto px-5 sm:px-10 pt-20 sm:pt-28 space-y-10 scroll-mt-20"
      >
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[var(--border)]">
          <div className="space-y-2">
            <p className="font-mono text-[10px] uppercase tracking-[0.28em] text-[var(--accent)]">
              Collection IV Index
            </p>
            <h2 className="font-serif font-light text-4xl sm:text-6xl tracking-[-0.015em] text-[var(--ink)]">
              The <span className="italic">Boutique</span>
            </h2>
          </div>
          <p
            aria-live="polite"
            className="font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--muted)] tabular-nums"
          >
            {String(products.length).padStart(2, "0")} Object
            {products.length === 1 ? "" : "s"} Shown
            {searchQuery.trim() && ` · “${searchQuery.trim()}”`}
          </p>
        </div>

        {/* Minimal Architectural Filter Strip */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-5">
          {/* Tabs with GSAP sliding Bordeaux underline */}
          <div
            ref={tabListRef}
            role="tablist"
            aria-label="Filter by department"
            className="relative flex flex-wrap items-center gap-6 sm:gap-8"
          >
            {CATEGORIES.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setCategory(cat)}
                  className={`relative pb-2 text-[11px] uppercase tracking-[0.2em] transition-colors ${
                    active
                      ? "text-[var(--ink)] font-medium"
                      : "text-[var(--muted)] hover:text-[var(--ink)] font-normal"
                  }`}
                >
                  {cat}
                </button>
              );
            })}
            <span
              ref={tabRuleRef}
              aria-hidden="true"
              className="pointer-events-none absolute left-0 bottom-0 h-[1.5px] w-[100px] bg-[var(--accent)] origin-left opacity-0 will-change-transform"
            />
          </div>

          {/* Right Controls */}
          <div className="flex flex-wrap items-center gap-5 text-[11px] uppercase tracking-[0.14em]">
            <select
              aria-label="Filter by price"
              value={priceRange}
              onChange={(e) => setPriceRange(e.target.value)}
              className="bg-transparent border-b border-[var(--border-strong)] py-1.5 pr-2 text-[var(--ink)] focus:outline-none focus:border-[var(--accent)] cursor-pointer uppercase text-[10.5px] tracking-[0.14em]"
            >
              {PRICE_RANGES.map((r) => (
                <option
                  key={r.value}
                  value={r.value}
                  className="bg-[var(--surface)] text-[var(--ink)]"
                >
                  {r.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              role="switch"
              aria-checked={inStockOnly}
              onClick={() => setInStockOnly((v) => !v)}
              className="inline-flex items-center gap-2 text-[10.5px] tracking-[0.14em] text-[var(--ink)]"
            >
              <span
                className={`relative w-7 h-3.5 rounded-full transition-colors ${
                  inStockOnly
                    ? "bg-[var(--accent)]"
                    : "bg-[var(--border-strong)]"
                }`}
              >
                <span
                  className={`absolute top-0.5 left-0.5 w-2.5 h-2.5 rounded-full bg-[#FAF9F7] transition-transform ${
                    inStockOnly ? "translate-x-3.5" : ""
                  }`}
                />
              </span>
              Available
            </button>

            <select
              aria-label="Sort objects"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
              className="bg-transparent border-b border-[var(--border-strong)] py-1.5 pr-2 text-[var(--ink)] focus:outline-none focus:border-[var(--accent)] cursor-pointer uppercase text-[10.5px] tracking-[0.14em]"
            >
              <option value="relevance" className="bg-[var(--surface)]">
                Curated Order
              </option>
              <option value="price_asc" className="bg-[var(--surface)]">
                Price ↑
              </option>
              <option value="price_desc" className="bg-[var(--surface)]">
                Price ↓
              </option>
              <option value="rating_desc" className="bg-[var(--surface)]">
                Highest Rated
              </option>
              <option value="newest" className="bg-[var(--surface)]">
                Newest
              </option>
            </select>

            <div className="inline-flex items-center gap-1 border-l border-[var(--border)] pl-4">
              <button
                type="button"
                aria-label="Gallery view"
                onClick={() => setViewMode("grid")}
                className={`p-1.5 transition-colors ${
                  viewMode === "grid"
                    ? "text-[var(--accent)]"
                    : "text-[var(--muted)] hover:text-[var(--ink)]"
                }`}
              >
                <LayoutGrid className="w-4 h-4" strokeWidth={1.4} />
              </button>
              <button
                type="button"
                aria-label="Catalogue ledger view"
                onClick={() => setViewMode("list")}
                className={`p-1.5 transition-colors ${
                  viewMode === "list"
                    ? "text-[var(--accent)]"
                    : "text-[var(--muted)] hover:text-[var(--ink)]"
                }`}
              >
                <List className="w-4 h-4" strokeWidth={1.4} />
              </button>
            </div>
          </div>
        </div>

        {/* Active Filter Tags */}
        {hasActiveFilters && (
          <div className="flex flex-wrap items-center gap-2.5 text-[10px] uppercase tracking-[0.16em]">
            {category !== "All" && (
              <FilterTag label={category} onRemove={() => setCategory("All")} />
            )}
            {priceRange !== "all" && (
              <FilterTag
                label={
                  PRICE_RANGES.find((r) => r.value === priceRange)?.label ||
                  priceRange
                }
                onRemove={() => setPriceRange("all")}
              />
            )}
            {inStockOnly && (
              <FilterTag
                label="Available Only"
                onRemove={() => setInStockOnly(false)}
              />
            )}
            {searchQuery.trim() && (
              <FilterTag
                label={`Query: ${searchQuery.trim()}`}
                onRemove={() => setSearchQuery("")}
              />
            )}
            <button
              type="button"
              onClick={resetFilters}
              className="text-[var(--accent)] underline underline-offset-4 ml-1"
            >
              Clear All
            </button>
          </div>
        )}

        {/* Error */}
        {error && (
          <div
            role="alert"
            className="border border-[var(--danger)] bg-[var(--surface)] p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          >
            <div className="flex items-start gap-3">
              <AlertCircle className="w-4 h-4 text-[var(--danger)] shrink-0 mt-0.5" />
              <div>
                <p className="text-xs uppercase tracking-[0.16em] font-medium text-[var(--ink)]">
                  Catalogue unavailable
                </p>
                <p className="text-xs text-[var(--ink-secondary)] mt-1">
                  {error}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={loadProducts}
              className="btn-noir inline-flex items-center gap-2 px-5 py-2.5 text-[10px]"
            >
              <RefreshCw className="w-3 h-3" />
              Retry
            </button>
          </div>
        )}

        {/* Loading */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-7 gap-y-14">
            {Array.from({ length: 8 }).map((_, idx) => (
              <div key={idx} className="space-y-4">
                <div className="aspect-[4/5] skeleton-shimmer" />
                <div className="h-3 w-20 skeleton-shimmer" />
                <div className="h-5 w-3/4 skeleton-shimmer" />
                <div className="h-3 w-28 skeleton-shimmer" />
              </div>
            ))}
          </div>
        ) : products.length === 0 ? (
          <div className="border-y border-[var(--border)] py-24 px-6 text-center space-y-5">
            <SearchX
              className="w-8 h-8 text-[var(--muted)] mx-auto"
              strokeWidth={1.1}
            />
            <h3 className="font-serif italic text-3xl text-[var(--ink)]">
              No objects match your selection.
            </h3>
            <p className="text-xs text-[var(--ink-secondary)] max-w-md mx-auto">
              Clear your filters or explore another department to view the full
              Collection IV index.
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="btn-atelier-outline px-8 py-3 text-[10px]"
            >
              Return to Full Index
            </button>
          </div>
        ) : viewMode === "grid" ? (
          /* Unboxed Museum Gallery Plates with Flip morph, 3D tilt, spec overlay & magnetic Buy Now */
          <div
            ref={gridRef}
            className="relative grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-7 gap-y-14"
          >
            {products.map((product, index) => {
              const isSaved = wishlist.includes(product.id);
              const outOfStock = product.stock <= 0;
              const lowStock = product.stock > 0 && product.stock < 12;
              const topSpecs = Object.entries(product.specs).slice(0, 3);

              return (
                <article
                  key={product.id}
                  data-flip-id={product.id}
                  className="group flex flex-col"
                >
                  {/* Sharp Aspect-[4/5] Gallery Plate with 3D hover tilt & clip-path reveal */}
                  <TiltPlate
                    onClick={(e) => openProduct(product, e.currentTarget)}
                    className="gallery-plate relative aspect-[4/5] bg-[var(--surface-stone)] overflow-hidden cursor-pointer will-change-transform"
                  >
                    <img
                      src={product.imageUrl}
                      alt={product.name}
                      loading="lazy"
                      className={`w-full h-full object-cover transition-transform duration-[950ms] ease-out group-hover:scale-[1.05] ${
                        outOfStock ? "grayscale opacity-60" : ""
                      }`}
                    />

                    {/* Subtle clip-path spec blueprint overlay on hover */}
                    <div
                      aria-hidden="true"
                      className="spec-overlay pointer-events-none absolute inset-x-0 bottom-11 bg-[#0B0809]/82 backdrop-blur-[2px] px-4 py-3 text-[#FAF9F7] border-t border-white/10"
                    >
                      <p className="font-mono text-[8.5px] uppercase tracking-[0.22em] text-[#D8C5C8] mb-1.5">
                        {product.sku}
                      </p>
                      <dl className="space-y-1">
                        {topSpecs.map(([k, v]) => (
                          <div
                            key={k}
                            className="flex items-baseline justify-between gap-2 text-[10px]"
                          >
                            <dt className="font-mono uppercase text-white/55 tracking-wider shrink-0">
                              {k}
                            </dt>
                            <dd className="font-light text-white/95 truncate text-right">
                              {v}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>

                    {/* Subtle plate number & wishlist */}
                    <div className="absolute top-4 left-4 right-4 flex items-center justify-between z-10">
                      <span className="font-mono text-[9.5px] uppercase tracking-[0.2em] px-2.5 py-1 bg-[#FAF9F7]/88 dark:bg-[#0D0A0B]/82 backdrop-blur-sm text-[#120E0F] dark:text-[#FAF9F7]">
                        No. {String(index + 1).padStart(2, "0")}
                      </span>
                      <button
                        type="button"
                        data-cursor="SAVE"
                        aria-label={
                          isSaved ? "Remove from wishlist" : "Save object"
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          spawnHeartBurst(e.currentTarget);
                          toggleWishlist(product);
                        }}
                        className="w-8 h-8 flex items-center justify-center bg-[#FAF9F7]/88 dark:bg-[#0D0A0B]/82 backdrop-blur-sm text-[#120E0F] dark:text-[#FAF9F7] hover:text-[var(--accent)] transition-colors"
                      >
                        <Heart
                          className={`w-3.5 h-3.5 ${
                            isSaved
                              ? "fill-[var(--accent)] text-[var(--accent)]"
                              : ""
                          }`}
                          strokeWidth={1.4}
                        />
                      </button>
                    </div>

                    {outOfStock && (
                      <div className="absolute inset-0 flex items-center justify-center bg-[#0D0A0B]/30">
                        <span className="px-5 py-2 bg-[#0D0A0B] text-[#FAF9F7] font-mono text-[9.5px] uppercase tracking-[0.24em]">
                          Archive · Waitlist
                        </span>
                      </div>
                    )}

                    {/* Flush Bottom Slide-Up Acquisition Bar */}
                    {!outOfStock && (
                      <div className="absolute inset-x-0 bottom-0 z-10 grid grid-cols-2 translate-y-full group-hover:translate-y-0 transition-transform duration-300 ease-out border-t border-white/15">
                        <button
                          type="button"
                          data-cursor="BAG"
                          onClick={(e) => {
                            e.stopPropagation();
                            const plate = e.currentTarget.closest("article")?.querySelector("img");
                            spawnCartFly(plate?.getBoundingClientRect() || null, product.imageUrl);
                            addToCart(product, 1);
                          }}
                          className="h-11 bg-[#FAF9F7]/96 dark:bg-[#0D0A0B]/94 text-[#120E0F] dark:text-[#FAF9F7] text-[10px] uppercase tracking-[0.18em] font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[#3B0B15] hover:text-[#FAF9F7] transition-colors border-r border-black/10 dark:border-white/10"
                        >
                          <ShoppingBag className="w-3 h-3" strokeWidth={1.5} />
                          Add to Bag
                        </button>
                        <button
                          type="button"
                          data-cursor="VIEW"
                          onClick={(e) => {
                            e.stopPropagation();
                            const plate = e.currentTarget.closest("article")?.querySelector("img");
                            openProduct(product, plate);
                          }}
                          className="h-11 bg-[#FAF9F7]/96 dark:bg-[#0D0A0B]/94 text-[#120E0F] dark:text-[#FAF9F7] text-[10px] uppercase tracking-[0.18em] font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[#120E0F] hover:text-[#FAF9F7] dark:hover:bg-[#FAF9F7] dark:hover:text-[#0D0A0B] transition-colors"
                        >
                          <Eye className="w-3 h-3" strokeWidth={1.5} />
                          Dossier
                        </button>
                      </div>
                    )}
                  </TiltPlate>

                  {/* Pure Unboxed Editorial Meta */}
                  <div
                    data-card-meta=""
                    className="pt-4 space-y-2 flex-1 flex flex-col justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center justify-between font-mono text-[9.5px] uppercase tracking-[0.16em] text-[var(--muted)]">
                        <span>{product.category}</span>
                        <span
                          className={
                            outOfStock
                              ? "text-[var(--danger)]"
                              : lowStock
                              ? "text-[var(--mock)]"
                              : "text-[var(--live)]"
                          }
                        >
                          {outOfStock
                            ? "Sold Out"
                            : lowStock
                            ? `${product.stock} Remaining`
                            : "Available"}
                        </span>
                      </div>

                      <button
                        type="button"
                        data-cursor="VIEW"
                        onClick={(e) => {
                          const plate = e.currentTarget.closest("article")?.querySelector("img");
                          openProduct(product, plate);
                        }}
                        className="text-left font-serif text-[23px] font-normal leading-[1.15] text-[var(--ink)] group-hover:text-[var(--accent)] transition-colors line-clamp-1"
                      >
                        {product.name}
                      </button>

                      <p className="text-xs font-light text-[var(--ink-secondary)] line-clamp-1">
                        {product.description}
                      </p>
                    </div>

                    <div className="pt-3 mt-1 border-t border-[var(--border)] flex items-center justify-between gap-2">
                      <div className="flex items-baseline gap-2">
                        <span className="font-mono text-xs tabular-nums text-[var(--ink)]">
                          {formatCurrency(product.price)}
                        </span>
                        {product.compareAtPrice && (
                          <span className="font-mono text-[10px] line-through text-[var(--muted)] tabular-nums">
                            {formatCurrency(product.compareAtPrice)}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="hidden sm:inline-flex items-center gap-1 font-mono text-[10px] text-[var(--muted)]">
                          <Star className="w-2.5 h-2.5 fill-current text-[var(--accent)]" />
                          {product.rating.toFixed(1)}
                        </span>
                        <MagneticAction>
                          <button
                            type="button"
                            data-cursor="BUY"
                            disabled={outOfStock}
                            onClick={() => handleBuyNow(product, 1)}
                            className="link-maison text-[10px] uppercase tracking-[0.2em] font-medium text-[var(--ink)] hover:text-[var(--accent)] disabled:opacity-35 disabled:cursor-not-allowed"
                          >
                            Acquire
                          </button>
                        </MagneticAction>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          /* Sotheby's-Style Catalogue Ledger */
          <div className="border-t border-[var(--border-strong)] divide-y divide-[var(--border)]">
            {products.map((product, index) => {
              const outOfStock = product.stock <= 0;
              return (
                <div
                  key={product.id}
                  className="py-5 grid grid-cols-12 items-center gap-4 hover:bg-[var(--surface-stone)]/50 transition-colors px-2"
                >
                  <span className="col-span-2 sm:col-span-1 font-mono text-[10px] text-[var(--muted)] tracking-[0.14em]">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <div className="col-span-10 sm:col-span-5 flex items-center gap-4 min-w-0">
                    <button
                      type="button"
                      onClick={() => setSelectedProduct(product)}
                      className="w-16 h-20 bg-[var(--surface-stone)] shrink-0 overflow-hidden"
                    >
                      <img
                        src={product.imageUrl}
                        alt={product.name}
                        className="w-full h-full object-cover"
                      />
                    </button>
                    <div className="min-w-0">
                      <p className="font-mono text-[9.5px] uppercase tracking-[0.16em] text-[var(--muted)]">
                        {product.sku} · {product.category}
                      </p>
                      <button
                        type="button"
                        onClick={() => setSelectedProduct(product)}
                        className="text-left font-serif text-xl sm:text-2xl text-[var(--ink)] hover:text-[var(--accent)] transition-colors truncate block"
                      >
                        {product.name}
                      </button>
                    </div>
                  </div>
                  <div className="hidden md:block col-span-2 font-mono text-[10px] uppercase tracking-[0.14em]">
                    <span
                      className={
                        outOfStock ? "text-[var(--danger)]" : "text-[var(--live)]"
                      }
                    >
                      {outOfStock ? "Sold Out" : `${product.stock} Available`}
                    </span>
                  </div>
                  <div className="col-span-5 sm:col-span-2 font-mono text-xs tabular-nums text-[var(--ink)]">
                    {formatCurrency(product.price)}
                  </div>
                  <div className="col-span-7 sm:col-span-2 flex items-center justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => setSelectedProduct(product)}
                      className="text-[10px] uppercase tracking-[0.16em] text-[var(--muted)] hover:text-[var(--ink)]"
                    >
                      Dossier
                    </button>
                    <button
                      type="button"
                      disabled={outOfStock}
                      onClick={() => handleBuyNow(product, 1)}
                      className="btn-maison px-4 py-2 text-[9.5px] disabled:opacity-40"
                    >
                      Acquire
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 5. MONUMENTAL FULL-BLEED DOUBLE FEATURE DIPTYCH */}
      {featureIcon && (
        <section className="w-full mt-24 sm:mt-32 grid grid-cols-1 lg:grid-cols-12 border-y border-[var(--border)]">
          <div className="lg:col-span-5 bg-[#0D0A0B] text-[#FAF9F7] px-8 sm:px-14 py-14 sm:py-20 flex flex-col justify-between gap-12">
            <div className="space-y-6">
              <p className="font-mono text-[10px] uppercase tracking-[0.26em] text-[#D89BA8]">
                Icon Study · No. II
              </p>
              <h2 className="font-serif font-light text-4xl sm:text-6xl leading-[1.02]">
                {featureIcon.name.split(" ")[0]}{" "}
                <span className="italic text-[#F2DDE2]">
                  {featureIcon.name.split(" ").slice(1).join(" ")}
                </span>
              </h2>
              <p className="text-sm font-light text-[#CFC4C7] leading-[1.8] max-w-md">
                {featureIcon.description}
              </p>
            </div>

            <dl className="divide-y divide-white/[0.12] border-y border-white/[0.12] text-xs">
              {Object.entries(featureIcon.specs)
                .slice(0, 4)
                .map(([k, v]) => (
                  <div
                    key={k}
                    className="py-3.5 flex items-center justify-between gap-4"
                  >
                    <dt className="font-mono text-[9.5px] uppercase tracking-[0.18em] text-[#9E8F93]">
                      {k}
                    </dt>
                    <dd className="text-[#FAF9F7] font-light text-right">
                      {v}
                    </dd>
                  </div>
                ))}
            </dl>

            <div className="flex flex-wrap items-center gap-6">
              <button
                type="button"
                onClick={() => handleBuyNow(featureIcon, 1)}
                className="px-8 py-4 bg-[#691628] hover:bg-[#8A2036] text-[#FAF9F7] text-[10.5px] uppercase tracking-[0.2em] font-medium transition-colors"
              >
                Acquire · {formatCurrency(featureIcon.price)}
              </button>
              <button
                type="button"
                onClick={() => setSelectedProduct(featureIcon)}
                className="link-maison text-[10.5px] uppercase tracking-[0.2em] text-[#E6D7DA]"
              >
                Full Dossier
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 relative min-h-[420px] lg:min-h-[640px] bg-[#1A1417] overflow-hidden">
            <img
              src={featureIcon.imageUrl}
              alt={featureIcon.name}
              loading="lazy"
              className="absolute inset-0 w-full h-full object-cover"
            />
            <span
              aria-hidden="true"
              className="absolute top-6 right-8 font-serif font-light italic text-7xl sm:text-8xl text-white/85 drop-shadow"
            >
              II
            </span>
          </div>
        </section>
      )}

      {/* 6. PRIVATE SALON SERVICES */}
      <section className="max-w-[1600px] mx-auto px-5 sm:px-10 pt-20 sm:pt-24">
        <div className="grid grid-cols-1 md:grid-cols-3 border-y border-[var(--border)] divide-y md:divide-y-0 md:divide-x divide-[var(--border)]">
          <SalonService
            numeral="I."
            title="White-Glove Dispatch"
            copy="Insured express courier delivery on every acquisition, complimentary above $250."
          />
          <SalonService
            numeral="II."
            title="Two-Year Assurance"
            copy="Every machined enclosure, acoustic driver, and sensor carries full Maison coverage."
          />
          <SalonService
            numeral="III."
            title="Thirty-Day Private Trial"
            copy="Experience your instrument in your own studio before making it permanent."
          />
        </div>
      </section>

      <ProductDetailModal
        product={selectedProduct}
        sourceRect={selectedSourceRect}
        onClose={() => {
          setSelectedProduct(null);
          setSelectedSourceRect(null);
        }}
        onBuyNow={handleBuyNow}
      />
    </div>
  );
}

function ManifestoStat({ numeral, label }: { numeral: string; label: string }) {
  return (
    <div className="py-10 px-6 text-center space-y-2">
      <p className="font-serif font-light text-4xl sm:text-5xl text-[var(--accent)] tabular-nums">
        {numeral}
      </p>
      <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-[var(--muted)]">
        {label}
      </p>
    </div>
  );
}

function SalonService({
  numeral,
  title,
  copy,
}: {
  numeral: string;
  title: string;
  copy: string;
}) {
  return (
    <div className="py-10 sm:py-12 md:px-10 first:md:pl-0 last:md:pr-0 space-y-3">
      <span className="font-serif italic text-2xl text-[var(--accent)]">
        {numeral}
      </span>
      <h3 className="text-sm uppercase tracking-[0.2em] font-medium text-[var(--ink)]">
        {title}
      </h3>
      <p className="text-xs font-light text-[var(--ink-secondary)] leading-relaxed max-w-xs">
        {copy}
      </p>
    </div>
  );
}

function FilterTag({
  label,
  onRemove,
}: {
  label: string;
  onRemove: () => void;
}) {
  return (
    <span className="inline-flex items-center gap-2 px-3 py-1 border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--ink)]">
      <span>{label}</span>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove ${label}`}
        className="text-[var(--muted)] hover:text-[var(--accent)]"
      >
        <X className="w-3 h-3" />
      </button>
    </span>
  );
}
