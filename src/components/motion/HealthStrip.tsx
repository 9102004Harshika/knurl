"use client";

import React, { useEffect, useRef, useState } from "react";
import type { ServiceHealth } from "@/types";
import { gsap, prefersReducedMotion } from "@/lib/motion/gsap";

type DotStatus = "live" | "fallback" | "offline" | "loading";

function dotColor(status: DotStatus): string {
  switch (status) {
    case "live":
      return "bg-[#48B88C]";
    case "fallback":
      return "bg-[#E09F4C]";
    case "offline":
      return "bg-[#E86673]";
    default:
      return "bg-[var(--muted)]";
  }
}

export function HealthStrip() {
  const [health, setHealth] = useState<ServiceHealth | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      fetch("/api/health", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: ServiceHealth | null) => {
          if (!cancelled && d) setHealth(d);
        })
        .catch(() => {});
    };
    const timer = window.setTimeout(load, 900);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, []);

  useEffect(() => {
    if (!rootRef.current || prefersReducedMotion()) return;
    const rings = Array.from(
      rootRef.current.querySelectorAll<HTMLElement>(".health-ring")
    );
    if (rings.length === 0) return;
    const ctx = gsap.context(() => {
      gsap.fromTo(
        rings,
        { scale: 1, opacity: 0.7 },
        {
          scale: 2.3,
          opacity: 0,
          duration: 1.5,
          stagger: 0.25,
          ease: "power2.out",
          repeat: -1,
        }
      );
    }, rootRef);
    return () => ctx.revert();
  }, [health]);

  const items: Array<{ label: string; status: DotStatus; title: string }> = [
    {
      label: "DB",
      status: !health
        ? "loading"
        : health.mongodb.connected
        ? "live"
        : health.mongodb.mode === "fallback"
        ? "fallback"
        : "offline",
      title: health?.mongodb.detail || "Checking database",
    },
    {
      label: "ES",
      status: !health
        ? "loading"
        : health.elasticsearch.connected
        ? "live"
        : health.elasticsearch.mode === "fallback"
        ? "fallback"
        : "offline",
      title: health?.elasticsearch.detail || "Checking search index",
    },
    {
      label: "FCM",
      status: !health
        ? "loading"
        : health.fcm.configured
        ? "live"
        : "fallback",
      title: health?.fcm.detail || "Checking push dispatch",
    },
  ];

  return (
    <div
      ref={rootRef}
      aria-label="Service health status"
      className="flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--muted)]"
    >
      {items.map((item) => {
        const bg = dotColor(item.status);
        return (
          <span
            key={item.label}
            title={item.title}
            className="inline-flex items-center gap-1.5"
          >
            <span className="relative inline-flex w-2 h-2 items-center justify-center">
              {item.status !== "loading" && (
                <span
                  aria-hidden="true"
                  className={`health-ring absolute inset-0 ${bg} opacity-60 will-change-transform`}
                />
              )}
              <span className={`relative w-1.5 h-1.5 ${bg}`} />
            </span>
            <span>{item.label}</span>
          </span>
        );
      })}
    </div>
  );
}
