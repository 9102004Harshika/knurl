"use client";

import React, { useEffect, useRef, useState } from "react";
import { getEase, gsap, isFinePointer, prefersReducedMotion } from "@/lib/motion/gsap";

export function CustomCursor() {
  const [enabled, setEnabled] = useState(false);
  const dotRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const labelRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const check = () => setEnabled(isFinePointer() && !prefersReducedMotion());
    check();
    const mqPointer = window.matchMedia("(pointer: fine) and (hover: hover)");
    const mqMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    mqPointer.addEventListener("change", check);
    mqMotion.addEventListener("change", check);
    return () => {
      mqPointer.removeEventListener("change", check);
      mqMotion.removeEventListener("change", check);
    };
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const dot = dotRef.current;
    const frame = frameRef.current;
    const label = labelRef.current;
    if (!dot || !frame || !label) return;

    const ease = getEase();
    const dotX = gsap.quickTo(dot, "x", { duration: 0.08, ease: "power2.out" });
    const dotY = gsap.quickTo(dot, "y", { duration: 0.08, ease: "power2.out" });
    const frameX = gsap.quickTo(frame, "x", { duration: 0.22, ease: "power3.out" });
    const frameY = gsap.quickTo(frame, "y", { duration: 0.22, ease: "power3.out" });

    let visible = false;
    let hovering = false;

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" && e.pointerType !== "pen") return;
      if (!visible) {
        visible = true;
        gsap.set([dot, frame], { x: e.clientX, y: e.clientY });
        gsap.to([dot, frame], { opacity: 1, duration: 0.18, ease });
      }
      dotX(e.clientX);
      dotY(e.clientY);
      frameX(e.clientX);
      frameY(e.clientY);
    };

    const setHoverState = (active: boolean, text = "") => {
      if (active === hovering && label.textContent === text) return;
      hovering = active;
      label.textContent = text;
      gsap.to(frame, {
        scale: active ? (text ? 2.4 : 1.7) : 1,
        borderColor: active ? "#E5DCD5" : "currentColor",
        duration: 0.2,
        ease,
      });
      gsap.to(label, {
        opacity: active && text ? 1 : 0,
        duration: 0.14,
        ease,
      });
      gsap.to(dot, {
        scale: active ? 0 : 1,
        duration: 0.14,
        ease,
      });
    };

    const onOver = (e: MouseEvent) => {
      const target = (e.target as HTMLElement | null)?.closest<HTMLElement>(
        "[data-cursor], a, button, [role='button'], select"
      );
      if (!target) {
        setHoverState(false, "");
        return;
      }
      const customLabel = target.getAttribute("data-cursor") || "";
      setHoverState(true, customLabel);
    };

    const onLeave = () => {
      visible = false;
      gsap.to([dot, frame], { opacity: 0, duration: 0.16, ease });
    };

    const onDown = () => {
      gsap.to(frame, { scale: hovering ? 1.45 : 0.78, duration: 0.1, ease });
    };

    const onUp = () => {
      gsap.to(frame, {
        scale: hovering ? (label.textContent ? 2.4 : 1.7) : 1,
        duration: 0.18,
        ease,
      });
    };

    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("mouseover", onOver, { passive: true });
    document.documentElement.addEventListener("mouseleave", onLeave);
    window.addEventListener("pointerdown", onDown, { passive: true });
    window.addEventListener("pointerup", onUp, { passive: true });

    return () => {
      window.removeEventListener("pointermove", onMove);
      document.removeEventListener("mouseover", onOver);
      document.documentElement.removeEventListener("mouseleave", onLeave);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
      gsap.killTweensOf([dot, frame, label]);
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-[130]">
      {/* Inner crosshair pixel */}
      <div
        ref={dotRef}
        className="fixed top-0 left-0 w-1.5 h-1.5 -ml-[3px] -mt-[3px] rounded-full bg-[#9C243D] opacity-0 will-change-transform"
      />
      {/* Outer machined square reticle */}
      <div
        ref={frameRef}
        className="fixed top-0 left-0 w-6 h-6 -ml-3 -mt-3 rounded-full border border-white/80 opacity-0 flex items-center justify-center will-change-transform mix-blend-difference text-white"
      >
        <span
          ref={labelRef}
          className="font-mono text-[4px] font-medium tracking-[0.16em] uppercase text-[#FAF9F7] opacity-0 leading-none select-none"
        />
      </div>
    </div>
  );
}
