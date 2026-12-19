"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  getEase,
  gsap,
  loadCustomEase,
  loadDrawSVG,
  prefersReducedMotion,
} from "@/lib/motion/gsap";
import { useMotion } from "./motion/MotionProvider";

export function BrandMark({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* Fine-jeweler diamond-cut knurl monogram */}
      <path
        d="M14 2L26 14L14 26L2 14L14 2Z"
        stroke="currentColor"
        strokeWidth="1.2"
      />
      <path
        d="M14 7.5L20.5 14L14 20.5L7.5 14L14 7.5Z"
        stroke="currentColor"
        strokeWidth="1"
        opacity="0.72"
      />
      <path
        d="M14 2V7.5M26 14H20.5M14 26V20.5M2 14H7.5"
        stroke="currentColor"
        strokeWidth="0.75"
        opacity="0.55"
      />
      <path
        d="M10 10L12.5 12.5M18 10L15.5 12.5M18 18L15.5 15.5M10 18L12.5 15.5"
        stroke="currentColor"
        strokeWidth="0.75"
      />
      <circle cx="14" cy="14" r="1.2" fill="currentColor" />
    </svg>
  );
}

export function SplashLoader() {
  const { markPreloaderDone } = useMotion();
  const [mounted, setMounted] = useState(true);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const leftDoorRef = useRef<HTMLDivElement | null>(null);
  const rightDoorRef = useRef<HTMLDivElement | null>(null);
  const seamRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const counterRef = useRef<HTMLSpanElement | null>(null);
  const progressRef = useRef<HTMLDivElement | null>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const finishedRef = useRef(false);

  const finish = useCallback(() => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    tlRef.current?.kill();
    markPreloaderDone();
    setMounted(false);
  }, [markPreloaderDone]);

  const handleSkip = useCallback(() => {
    if (finishedRef.current) return;
    tlRef.current?.kill();
    markPreloaderDone();
    const root = rootRef.current;
    if (!root) {
      finish();
      return;
    }
    gsap.to(root, {
      opacity: 0,
      duration: 0.22,
      ease: getEase(),
      onComplete: finish,
    });
  }, [finish, markPreloaderDone]);

  useEffect(() => {
    if (!mounted) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleSkip();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [mounted, handleSkip]);

  // Signature 1: DrawSVG diamond monogram -> fill core -> counter 0-100 -> masked wordmark -> dual lacquer shutters
  useEffect(() => {
    if (!mounted || !rootRef.current) return;

    const root = rootRef.current;
    if (prefersReducedMotion()) {
      const tl = gsap.timeline({ onComplete: finish });
      tl.to(root, { opacity: 0, duration: 0.28, delay: 0.28, ease: "power1.out" });
      tlRef.current = tl;
      return () => {
        tl.kill();
      };
    }

    let cancelled = false;
    const ctx = gsap.context(() => {}, root);

    Promise.all([loadCustomEase(), loadDrawSVG()]).then(([ease]) => {
      if (cancelled || !rootRef.current) return;

      ctx.add(() => {
        const outer = root.querySelector<SVGPathElement>("[data-mark='outer']");
        const inner = root.querySelector<SVGPathElement>("[data-mark='inner']");
        const cuts = root.querySelector<SVGPathElement>("[data-mark='cuts']");
        const core = root.querySelector<SVGCircleElement>("[data-mark='core']");
        const frame = root.querySelector<HTMLElement>("[data-splash='frame']");
        const lines = root.querySelectorAll<HTMLElement>("[data-splash='line']");
        const counterObj = { val: 0 };

        if (outer) gsap.set(outer, { drawSVG: "0%" });
        if (inner) {
          gsap.set(inner, {
            drawSVG: "0%",
            rotation: -45,
            transformOrigin: "50% 50%",
          });
        }
        if (cuts) gsap.set(cuts, { drawSVG: "0%" });
        if (core) gsap.set(core, { scale: 0, opacity: 0, transformOrigin: "50% 50%" });
        if (frame) gsap.set(frame, { opacity: 0 });
        if (lines.length) gsap.set(lines, { yPercent: 112 });
        if (progressRef.current) {
          gsap.set(progressRef.current, { scaleX: 0, transformOrigin: "left center" });
        }
        if (seamRef.current) {
          gsap.set(seamRef.current, { scaleY: 0, transformOrigin: "center center" });
        }

        // Total duration ~1.96s (well under 3.5s)
        const tl = gsap.timeline({ onComplete: finish });

        if (frame) {
          tl.to(frame, { opacity: 1, duration: 0.36, ease }, 0);
        }
        // 1. Logo mark draws on (stroke)
        if (outer) {
          tl.to(outer, { drawSVG: "100%", duration: 0.56, ease }, 0.06);
        }
        if (inner) {
          tl.to(
            inner,
            {
              drawSVG: "100%",
              rotation: 0,
              duration: 0.5,
              ease,
              clearProps: "transform",
            },
            0.22
          );
        }
        if (cuts) {
          tl.to(cuts, { drawSVG: "100%", duration: 0.3, ease }, 0.47);
        }
        // 2. Center jewel fills in
        if (core) {
          tl.to(core, { scale: 1, opacity: 1, duration: 0.3, ease }, 0.56);
        }

        // 3. Monospace counter runs 0 -> 100
        tl.to(
          counterObj,
          {
            val: 100,
            duration: 1.15,
            ease,
            onUpdate: () => {
              if (counterRef.current) {
                counterRef.current.textContent = String(
                  Math.round(counterObj.val)
                ).padStart(3, "0");
              }
            },
          },
          0.08
        );
        if (progressRef.current) {
          tl.to(progressRef.current, { scaleX: 1, duration: 1.15, ease }, 0.08);
        }

        // 4. Wordmark reveals LAST with masked line reveal
        if (lines.length) {
          tl.to(
            lines,
            { yPercent: 0, duration: 0.48, stagger: 0.09, ease },
            0.66
          );
        }

        // 5. Center hairline locks & content clears
        if (seamRef.current) {
          tl.to(seamRef.current, { scaleY: 1, duration: 0.24, ease }, 1.24);
        }
        if (contentRef.current) {
          tl.to(
            contentRef.current,
            { opacity: 0, scale: 0.985, duration: 0.22, ease },
            1.3
          );
        }

        // 6. Trigger Hero SplitText mask-line reveal right as lacquer doors open
        tl.call(() => markPreloaderDone(), undefined, 1.44);

        if (seamRef.current) {
          tl.to(seamRef.current, { opacity: 0, duration: 0.16, ease }, 1.44);
        }
        if (leftDoorRef.current) {
          tl.to(leftDoorRef.current, { xPercent: -100, duration: 0.54, ease }, 1.42);
        }
        if (rightDoorRef.current) {
          tl.to(rightDoorRef.current, { xPercent: 100, duration: 0.54, ease }, 1.42);
        }

        tlRef.current = tl;
      });
    });

    return () => {
      cancelled = true;
      tlRef.current?.kill();
      ctx.revert();
    };
  }, [mounted, finish, markPreloaderDone]);

  if (!mounted) return null;

  return (
    <div
      ref={rootRef}
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center text-[#FAF9F7] overflow-hidden pointer-events-none"
      role="status"
      aria-label="Loading Maison Knurl"
    >
      {/* Dual Lacquered Bordeaux Curtain Panels */}
      <div
        ref={leftDoorRef}
        aria-hidden="true"
        className="fixed inset-y-0 left-0 w-1/2 lacquer-chamber border-r border-white/[0.08] will-change-transform"
      />
      <div
        ref={rightDoorRef}
        aria-hidden="true"
        className="fixed inset-y-0 right-0 w-1/2 lacquer-chamber border-l border-white/[0.08] will-change-transform"
      />
      <div
        ref={seamRef}
        aria-hidden="true"
        className="fixed inset-y-0 left-1/2 -translate-x-1/2 w-[1px] bg-[#E5DCD5]/80 will-change-transform z-20"
      />

      {/* Foreground Content */}
      <div
        ref={contentRef}
        className="relative z-10 w-full h-full flex flex-col justify-between p-6 sm:p-10 will-change-transform"
      >
        {/* Engraved Architectural Frame */}
        <div
          data-splash="frame"
          className="absolute inset-6 sm:inset-10 border border-white/[0.1] pointer-events-none"
        />

        {/* Top Bar */}
        <div className="relative z-10 flex items-center justify-between px-4 sm:px-6 pt-3 font-mono text-[10px] uppercase tracking-[0.26em] text-[#D8C5C8]">
          <span>Maison Knurl</span>
          <div className="flex items-center gap-5">
            <span className="tabular-nums text-[#FAF9F7]">
              <span ref={counterRef}>000</span>
            </span>
            <button
              type="button"
              onClick={handleSkip}
              data-cursor="SKIP"
              className="pointer-events-auto px-3 py-1 border border-white/20 text-[#FAF9F7] hover:bg-[#FAF9F7] hover:text-[#3B0B15] transition-colors font-mono text-[9.5px] uppercase tracking-[0.2em]"
            >
              Skip
            </button>
          </div>
        </div>

        {/* Center Diamond-Cut Monogram + Wordmark */}
        <div className="relative z-10 flex flex-col items-center gap-7">
          <svg
            viewBox="0 0 64 64"
            fill="none"
            className="w-16 h-16 sm:w-20 sm:h-20 text-[#F4F1EC]"
            aria-hidden="true"
          >
            <path
              data-mark="outer"
              d="M32 4L60 32L32 60L4 32L32 4Z"
              stroke="currentColor"
              strokeWidth="1"
            />
            <path
              data-mark="inner"
              d="M32 16L48 32L32 48L16 32L32 16Z"
              stroke="#E5DCD5"
              strokeOpacity="0.65"
              strokeWidth="0.9"
            />
            <path
              data-mark="cuts"
              d="M32 4V16M60 32H48M32 60V48M4 32H16M22 22L28 28M42 22L36 28M42 42L36 36M22 42L28 36"
              stroke="#E5DCD5"
              strokeOpacity="0.7"
              strokeWidth="0.8"
            />
            <circle
              data-mark="core"
              cx="32"
              cy="32"
              r="2.8"
              fill="#FAF9F7"
            />
          </svg>

          <div className="text-center space-y-2.5">
            <span className="knurl-mask-line">
              <span
                data-splash="line"
                className="inline-block font-serif font-light text-4xl sm:text-6xl tracking-[0.26em] pl-[0.26em] text-[#FAF9F7] will-change-transform"
              >
                KNURL
              </span>
            </span>
            <span className="knurl-mask-line">
              <span
                data-splash="line"
                className="inline-block font-mono text-[9.5px] uppercase tracking-[0.34em] text-[#D8C5C8] will-change-transform"
              >
                Maison · Collection IV
              </span>
            </span>
          </div>
        </div>

        {/* Bottom Hairline Progress */}
        <div className="relative z-10 px-4 sm:px-6 pb-3 space-y-3">
          <div className="h-[1px] w-full bg-white/[0.14] overflow-hidden">
            <div
              ref={progressRef}
              className="h-full bg-[#FAF9F7] will-change-transform"
            />
          </div>
          <div className="flex items-center justify-between font-mono text-[9.5px] uppercase tracking-[0.24em] text-[#D8C5C8]/75">
            <span>Precision Acoustics</span>
            <span className="hidden sm:inline">Edition IV · 2026</span>
            <span>Titanium Horology</span>
          </div>
        </div>
      </div>
    </div>
  );
}
