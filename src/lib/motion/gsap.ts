"use client";

import gsap from "gsap";

export const KNURL_EASE_NAME = "knurlEase";
export const KNURL_EASE_FALLBACK = "power3.out";

/** Single precision easing family for the entire motion layer */
export const MOTION = {
  ease: KNURL_EASE_NAME,
  easeFallback: KNURL_EASE_FALLBACK,
  bezier: "0.22,1,0.36,1",
  dur: {
    instant: 0.16,
    fast: 0.24,
    base: 0.36,
    slow: 0.56,
  },
} as const;

let activeEase = KNURL_EASE_FALLBACK;
let customEasePromise: Promise<string> | null = null;
let scrollTriggerPromise: Promise<typeof import("gsap/ScrollTrigger").ScrollTrigger> | null = null;
let flipPromise: Promise<typeof import("gsap/Flip").Flip> | null = null;
let splitTextPromise: Promise<typeof import("gsap/SplitText").SplitText> | null = null;
let drawSvgPromise: Promise<typeof import("gsap/DrawSVGPlugin").DrawSVGPlugin> | null = null;
let scramblePromise: Promise<typeof import("gsap/ScrambleTextPlugin").ScrambleTextPlugin> | null = null;

export function getEase(): string {
  return activeEase;
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function isFinePointer(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(pointer: fine) and (hover: hover)").matches;
}

export function isMobileViewport(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(max-width: 767px)").matches;
}

export function loadCustomEase(): Promise<string> {
  if (!customEasePromise) {
    customEasePromise = import("gsap/CustomEase")
      .then(({ CustomEase }) => {
        gsap.registerPlugin(CustomEase);
        CustomEase.create(KNURL_EASE_NAME, MOTION.bezier);
        activeEase = KNURL_EASE_NAME;
        return KNURL_EASE_NAME;
      })
      .catch(() => KNURL_EASE_FALLBACK);
  }
  return customEasePromise;
}

export function loadScrollTrigger() {
  if (!scrollTriggerPromise) {
    scrollTriggerPromise = import("gsap/ScrollTrigger").then(
      ({ ScrollTrigger }) => {
        gsap.registerPlugin(ScrollTrigger);
        return ScrollTrigger;
      }
    );
  }
  return scrollTriggerPromise;
}

export function loadFlip() {
  if (!flipPromise) {
    flipPromise = import("gsap/Flip").then(({ Flip }) => {
      gsap.registerPlugin(Flip);
      return Flip;
    });
  }
  return flipPromise;
}

export function loadSplitText() {
  if (!splitTextPromise) {
    splitTextPromise = import("gsap/SplitText").then(({ SplitText }) => {
      gsap.registerPlugin(SplitText);
      return SplitText;
    });
  }
  return splitTextPromise;
}

export function loadDrawSVG() {
  if (!drawSvgPromise) {
    drawSvgPromise = import("gsap/DrawSVGPlugin").then(({ DrawSVGPlugin }) => {
      gsap.registerPlugin(DrawSVGPlugin);
      return DrawSVGPlugin;
    });
  }
  return drawSvgPromise;
}

export function loadScrambleText() {
  if (!scramblePromise) {
    scramblePromise = import("gsap/ScrambleTextPlugin").then(
      ({ ScrambleTextPlugin }) => {
        gsap.registerPlugin(ScrambleTextPlugin);
        return ScrambleTextPlugin;
      }
    );
  }
  return scramblePromise;
}

/** Brand micro-interaction: clone item thumbnail and fly to header cart target */
export function spawnCartFly(sourceRect: DOMRect | null, imageUrl: string) {
  if (typeof window === "undefined" || prefersReducedMotion() || !sourceRect) {
    return;
  }
  const target = document.querySelector<HTMLElement>("[data-cart-target]");
  if (!target) return;

  const endRect = target.getBoundingClientRect();
  const size = 44;
  const startX = sourceRect.left + sourceRect.width / 2 - size / 2;
  const startY = sourceRect.top + sourceRect.height / 2 - size / 2;
  const dx = endRect.left + endRect.width / 2 - size / 2 - startX;
  const dy = endRect.top + endRect.height / 2 - size / 2 - startY;

  const el = document.createElement("img");
  el.src = imageUrl;
  el.alt = "";
  el.setAttribute("aria-hidden", "true");
  el.style.cssText = [
    "position:fixed",
    `left:${startX}px`,
    `top:${startY}px`,
    `width:${size}px`,
    `height:${size}px`,
    "object-fit:cover",
    "pointer-events:none",
    "z-index:120",
    "border:1px solid #9C243D",
    "will-change:transform,opacity",
  ].join(";");
  document.body.appendChild(el);

  const tl = gsap.timeline({
    onComplete: () => {
      el.remove();
      const badge = document.querySelector<HTMLElement>("[data-cart-badge]");
      if (badge) {
        gsap.fromTo(
          badge,
          { scale: 1.55 },
          { scale: 1, duration: 0.34, ease: "back.out(2.2)", clearProps: "transform" }
        );
      }
      gsap.fromTo(
        target,
        { scale: 1.07 },
        { scale: 1, duration: 0.24, ease: getEase(), clearProps: "transform" }
      );
    },
  });

  tl.to(el, {
    x: dx,
    y: dy - 42,
    duration: 0.22,
    ease: "power2.out",
  }).to(
    el,
    {
      y: dy,
      scale: 0.35,
      opacity: 0.2,
      duration: 0.28,
      ease: "power2.in",
    },
    0.18
  );
}

/** Brand micro-interaction: machined square sparks on wishlist heart toggle */
export function spawnHeartBurst(originEl: HTMLElement | null) {
  if (typeof window === "undefined" || prefersReducedMotion() || !originEl) {
    return;
  }
  const rect = originEl.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;

  gsap.fromTo(
    originEl,
    { scale: 0.8 },
    { scale: 1, duration: 0.32, ease: "back.out(3)", clearProps: "transform" }
  );

  const ring = document.createElement("div");
  ring.setAttribute("aria-hidden", "true");
  ring.style.cssText = [
    "position:fixed",
    `left:${cx - 12}px`,
    `top:${cy - 12}px`,
    "width:24px",
    "height:24px",
    "border:1.5px solid #A3202C",
    "pointer-events:none",
    "z-index:115",
    "will-change:transform,opacity",
  ].join(";");
  document.body.appendChild(ring);
  gsap.fromTo(
    ring,
    { scale: 0.6, opacity: 1, rotation: 45 },
    {
      scale: 2.1,
      opacity: 0,
      rotation: 45,
      duration: 0.36,
      ease: getEase(),
      onComplete: () => ring.remove(),
    }
  );

  const colors = ["#A3202C", "#9C243D", "#E5DCD5", "#120E0F"];
  const count = 8;
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count;
    const dist = 20 + (i % 2) * 8;
    const spark = document.createElement("div");
    spark.setAttribute("aria-hidden", "true");
    spark.style.cssText = [
      "position:fixed",
      `left:${cx - 2}px`,
      `top:${cy - 2}px`,
      "width:4px",
      "height:4px",
      `background:${colors[i % colors.length]}`,
      "pointer-events:none",
      "z-index:116",
      "will-change:transform,opacity",
    ].join(";");
    document.body.appendChild(spark);
    gsap.to(spark, {
      x: Math.cos(angle) * dist,
      y: Math.sin(angle) * dist,
      rotation: 90,
      scale: 0,
      opacity: 0,
      duration: 0.38,
      ease: getEase(),
      onComplete: () => spark.remove(),
    });
  }
}

/** Signature 5 particle burst: sharp industrial square shards in Knurl brand colors */
export function spawnBrandConfetti(originEl: HTMLElement | null) {
  if (typeof window === "undefined" || prefersReducedMotion() || !originEl) {
    return;
  }
  const rect = originEl.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const palette = ["#4E0F1D", "#9C243D", "#FAF9F7", "#48B88C", "#E09F4C"];
  const count = 26;

  for (let i = 0; i < count; i++) {
    const shard = document.createElement("div");
    const size = i % 3 === 0 ? 7 : 5;
    const aspect = i % 2 === 0 ? 1 : 2.2;
    shard.setAttribute("aria-hidden", "true");
    shard.style.cssText = [
      "position:fixed",
      `left:${cx - size / 2}px`,
      `top:${cy - size / 2}px`,
      `width:${size}px`,
      `height:${Math.round(size / aspect)}px`,
      `background:${palette[i % palette.length]}`,
      "pointer-events:none",
      "z-index:118",
      "will-change:transform,opacity",
    ].join(";");
    document.body.appendChild(shard);

    const spreadAngle = -Math.PI * 0.92 + (Math.PI * 0.84 * i) / (count - 1) + (Math.random() - 0.5) * 0.25;
    const speed = 90 + Math.random() * 140;
    const vx = Math.cos(spreadAngle) * speed;
    const vy = Math.sin(spreadAngle) * speed;

    gsap
      .timeline({ onComplete: () => shard.remove() })
      .to(shard, {
        x: vx,
        y: vy,
        rotation: (Math.random() - 0.5) * 320,
        duration: 0.42 + Math.random() * 0.18,
        ease: "power2.out",
      })
      .to(
        shard,
        {
          y: vy + 120 + Math.random() * 60,
          opacity: 0,
          duration: 0.36,
          ease: "power2.in",
        },
        "-=0.14"
      );
  }
}

export { gsap };
