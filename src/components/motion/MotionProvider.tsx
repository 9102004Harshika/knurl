"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import type Lenis from "lenis";
import {
  getEase,
  gsap,
  isMobileViewport,
  loadCustomEase,
  loadScrollTrigger,
  prefersReducedMotion,
} from "@/lib/motion/gsap";

interface MotionContextValue {
  preloaderDone: boolean;
  markPreloaderDone: () => void;
  navigateWithTransition: (href: string) => void;
  toggleThemeWithReveal: (
    event: React.MouseEvent<HTMLElement>,
    toggleTheme: () => void
  ) => void;
  refreshScroll: () => void;
}

const MotionContext = createContext<MotionContextValue | null>(null);

export function MotionProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const [preloaderDone, setPreloaderDone] = useState(false);
  const leftShutterRef = useRef<HTMLDivElement | null>(null);
  const rightShutterRef = useRef<HTMLDivElement | null>(null);
  const seamRef = useRef<HTMLDivElement | null>(null);
  const curtainRef = useRef<HTMLDivElement | null>(null);

  const transitionTlRef = useRef<gsap.core.Timeline | null>(null);
  const isTransitioningRef = useRef(false);
  const prevPathRef = useRef(pathname);
  const lenisRef = useRef<Lenis | null>(null);
  const failsafeRef = useRef<number | null>(null);

  // Register single precision easing family lazily once on mount
  useEffect(() => {
    loadCustomEase();
  }, []);

  const markPreloaderDone = useCallback(() => {
    setPreloaderDone(true);
  }, []);

  // Lenis smooth scroll synced with ScrollTrigger (desktop + motion allowed only)
  useEffect(() => {
    if (prefersReducedMotion() || isMobileViewport()) return;

    let cancelled = false;
    let tickerFn: ((time: number) => void) | null = null;
    let stCleanup: (() => void) | null = null;

    Promise.all([import("lenis"), loadScrollTrigger()])
      .then(([{ default: Lenis }, ScrollTrigger]) => {
        if (cancelled) return;
        const lenis = new Lenis({
          duration: 1.05,
          easing: (t: number) => 1 - Math.pow(1 - t, 3.2),
          smoothWheel: true,
          touchMultiplier: 1.5,
        });
        lenisRef.current = lenis;
        document.documentElement.classList.add("lenis", "lenis-smooth");

        lenis.on("scroll", ScrollTrigger.update);
        tickerFn = (time: number) => {
          lenis.raf(time * 1000);
        };
        gsap.ticker.add(tickerFn);
        gsap.ticker.lagSmoothing(0);

        stCleanup = () => {
          ScrollTrigger.refresh();
        };
      })
      .catch(() => {
        // Lenis unavailable — native scroll stays active
      });

    return () => {
      cancelled = true;
      document.documentElement.classList.remove("lenis", "lenis-smooth");
      if (tickerFn) gsap.ticker.remove(tickerFn);
      lenisRef.current?.destroy();
      lenisRef.current = null;
      stCleanup = null;
    };
  }, []);

  const refreshScroll = useCallback(() => {
    lenisRef.current?.resize();
    loadScrollTrigger().then((ScrollTrigger) => ScrollTrigger.refresh());
  }, []);

  // Reveal shutters helper after route change completes
  const openCurtain = useCallback(() => {
    if (failsafeRef.current) {
      window.clearTimeout(failsafeRef.current);
      failsafeRef.current = null;
    }
    const left = leftShutterRef.current;
    const right = rightShutterRef.current;
    const seam = seamRef.current;
    const curtain = curtainRef.current;
    if (!left || !right || !seam || !curtain) {
      isTransitioningRef.current = false;
      return;
    }

    transitionTlRef.current?.kill();
    const ease = getEase();
    const tl = gsap.timeline({
      onComplete: () => {
        curtain.style.pointerEvents = "none";
        gsap.set(curtain, { autoAlpha: 0 });
        isTransitioningRef.current = false;
        refreshScroll();
      },
    });
    tl.to(seam, { scaleY: 0, opacity: 0, duration: 0.16, ease }, 0)
      .to(
        left,
        {
          scaleX: 0,
          transformOrigin: "left center",
          duration: 0.34,
          ease,
        },
        0.04
      )
      .to(
        right,
        {
          scaleX: 0,
          transformOrigin: "right center",
          duration: 0.34,
          ease,
        },
        0.04
      );
    transitionTlRef.current = tl;
  }, [refreshScroll]);

  // Trigger reveal when pathname updates during an active transition
  useEffect(() => {
    if (prevPathRef.current === pathname) return;
    prevPathRef.current = pathname;

    // Scroll to top cleanly for the new route
    if (lenisRef.current) {
      lenisRef.current.scrollTo(0, { immediate: true });
    } else {
      window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
    }

    if (isTransitioningRef.current) {
      // Allow React one frame to paint the incoming route
      const id = window.requestAnimationFrame(() => {
        openCurtain();
      });
      return () => window.cancelAnimationFrame(id);
    }

    // Back/forward navigation fallback subtle reveal
    const main = document.querySelector("main");
    if (main && !prefersReducedMotion()) {
      gsap.fromTo(
        main,
        { opacity: 0.25 },
        { opacity: 1, duration: 0.28, ease: getEase(), clearProps: "opacity" }
      );
    }
    refreshScroll();
  }, [pathname, openCurtain, refreshScroll]);

  // Cleanup any active transition timeline on unmount
  useEffect(() => {
    return () => {
      transitionTlRef.current?.kill();
      if (failsafeRef.current) window.clearTimeout(failsafeRef.current);
    };
  }, []);

  const navigateWithTransition = useCallback(
    (href: string) => {
      if (isTransitioningRef.current) return;
      if (!href || !href.startsWith("/")) {
        router.push(href);
        return;
      }

      // Normalize path comparison (allow query param changes without curtain hang)
      const targetPath = href.split("?")[0].split("#")[0] || "/";
      if (targetPath === pathname && !href.includes("?")) {
        if (href.includes("#")) {
          const id = href.split("#")[1];
          const target = document.getElementById(id);
          if (target) {
            target.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth" });
          }
        }
        return;
      }

      if (prefersReducedMotion()) {
        router.push(href);
        return;
      }

      const left = leftShutterRef.current;
      const right = rightShutterRef.current;
      const seam = seamRef.current;
      const curtain = curtainRef.current;
      if (!left || !right || !seam || !curtain) {
        router.push(href);
        return;
      }

      if (failsafeRef.current) window.clearTimeout(failsafeRef.current);

      isTransitioningRef.current = true;
      curtain.style.pointerEvents = "auto";

      const ease = getEase();
      gsap.set(curtain, { autoAlpha: 1 });
      gsap.set(left, { scaleX: 0, transformOrigin: "left center" });
      gsap.set(right, { scaleX: 0, transformOrigin: "right center" });
      gsap.set(seam, { scaleY: 0, opacity: 1, transformOrigin: "center center" });

      const tl = gsap.timeline({
        onComplete: () => {
          router.push(href);
          // Failsafe open if route resolves to same pathname or query-only update
          failsafeRef.current = window.setTimeout(() => {
            if (isTransitioningRef.current) {
              openCurtain();
            }
          }, 520);
        },
      });
      tl.to([left, right], { scaleX: 1, duration: 0.26, ease }, 0).to(
        seam,
        { scaleY: 1, duration: 0.2, ease },
        0.1
      );
      transitionTlRef.current = tl;
    },
    [pathname, router, openCurtain]
  );

  /** Dark-mode toggle as a circular clip-path reveal expanding from the button */
  const toggleThemeWithReveal = useCallback(
    (event: React.MouseEvent<HTMLElement>, toggleTheme: () => void) => {
      if (prefersReducedMotion()) {
        toggleTheme();
        return;
      }

      const rect = event.currentTarget.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      const maxRadius = Math.hypot(
        Math.max(x, window.innerWidth - x),
        Math.max(y, window.innerHeight - y)
      );

      type ViewTransitionDoc = Document & {
        startViewTransition?: (cb: () => void) => {
          ready: Promise<void>;
        };
      };
      const doc = document as ViewTransitionDoc;

      if (typeof doc.startViewTransition === "function") {
        const transition = doc.startViewTransition(() => {
          toggleTheme();
        });
        transition.ready
          .then(() => {
            document.documentElement.animate(
              {
                clipPath: [
                  `circle(0px at ${x}px ${y}px)`,
                  `circle(${maxRadius}px at ${x}px ${y}px)`,
                ],
              },
              {
                duration: 460,
                easing: "cubic-bezier(0.22, 1, 0.36, 1)",
                pseudoElement: "::view-transition-new(root)",
              }
            );
          })
          .catch(() => {});
        return;
      }

      // Cross-browser fallback: GSAP circular clip-path flash overlay
      const nextDark = !document.documentElement.classList.contains("dark");
      const wave = document.createElement("div");
      wave.setAttribute("aria-hidden", "true");
      wave.style.cssText = [
        "position:fixed",
        "inset:0",
        "z-index:95",
        "pointer-events:none",
        `background:${nextDark ? "#0B0809" : "#FAF9F7"}`,
        `clip-path:circle(0px at ${x}px ${y}px)`,
        "will-change:clip-path,opacity",
      ].join(";");
      document.body.appendChild(wave);

      gsap
        .timeline({ onComplete: () => wave.remove() })
        .to(wave, {
          clipPath: `circle(${maxRadius}px at ${x}px ${y}px)`,
          duration: 0.34,
          ease: getEase(),
        })
        .call(() => toggleTheme())
        .to(wave, { opacity: 0, duration: 0.16, ease: "power1.out" });
    },
    []
  );

  return (
    <MotionContext.Provider
      value={{
        preloaderDone,
        markPreloaderDone,
        navigateWithTransition,
        toggleThemeWithReveal,
        refreshScroll,
      }}
    >
      {children}

      {/* Dual steel-shutter route transition curtain */}
      <div
        ref={curtainRef}
        aria-hidden="true"
        className="fixed inset-0 z-[90] flex pointer-events-none opacity-0 invisible"
      >
        <div
          ref={leftShutterRef}
          className="w-1/2 h-full bg-[#22060C] border-r border-white/10 will-change-transform"
          style={{ transform: "scaleX(0)" }}
        />
        <div
          ref={rightShutterRef}
          className="w-1/2 h-full bg-[#22060C] border-l border-white/10 will-change-transform"
          style={{ transform: "scaleX(0)" }}
        />
        <div
          ref={seamRef}
          className="fixed top-0 bottom-0 left-1/2 -translate-x-1/2 w-[1px] bg-[#E5DCD5]/80 will-change-transform"
          style={{ transform: "scaleY(0)" }}
        />
      </div>
    </MotionContext.Provider>
  );
}

export function useMotion() {
  const ctx = useContext(MotionContext);
  if (!ctx) {
    throw new Error("useMotion must be used inside MotionProvider");
  }
  return ctx;
}
