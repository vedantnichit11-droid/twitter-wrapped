"use client";

import { useEffect, useRef, useState } from "react";
import { compact, full } from "@/lib/format";

type Format = "compact" | "full" | "plain";

function formatValue(value: number, format: Format): string {
  if (format === "compact") return compact(value);
  if (format === "full") return full(value);
  return String(value);
}

/**
 * Editorial statistic: counts up once when it enters the viewport.
 * Renders the final value on the server so the number is never missing.
 */
export function CountUp({
  value,
  format = "plain",
  duration = 1100,
  className,
}: {
  value: number;
  format?: Format;
  duration?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [display, setDisplay] = useState(value);
  const started = useRef(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    let frame = 0;
    let cancelled = false;

    const run = () => {
      started.current = true;
      const start = performance.now();
      const tick = (now: number) => {
        if (cancelled) return;
        const t = Math.min(Math.max((now - start) / duration, 0), 1);
        const eased = 1 - Math.pow(1 - t, 3);
        setDisplay(Math.round(value * eased));
        if (t < 1) frame = requestAnimationFrame(tick);
        else setDisplay(value);
      };
      setDisplay(0);
      frame = requestAnimationFrame(tick);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !started.current) {
          run();
          observer.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    observer.observe(node);

    return () => {
      cancelled = true;
      observer.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [value, duration]);

  return (
    <span ref={ref} className={className}>
      {formatValue(display, format)}
    </span>
  );
}
