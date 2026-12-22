"use client";

import type { CSSProperties } from "react";
import { useEffect, useRef, useState } from "react";
import type { ArtPair } from "@/lib/assets";

/**
 * Theme artwork as a CSS background layer instead of two stacked <img> tags.
 * The `.dark` class on <html> resolves `--art-dark` vs `--art-light`, so the
 * browser only ever downloads the artwork for the theme that is in use.
 * Off-screen banners wait for the viewport before requesting their image.
 *
 * `fit` names the role of the backdrop (see globals.css): `edge` for section
 * banners, `hero` for the cover, `strip` for separator bands. Each stretches
 * the piece across the whole banner, and the placement's scrim decides how
 * much of the collage shows behind the copy.
 */
export type ArtFit = "cover" | "edge" | "hero" | "strip";

// Fitted layers get their box from CSS (globals.css): a 16:9 frame that matches
// the artwork's own ratio, so the piece is drawn complete and never enlarged and
// the feather lands on the artwork's edge rather than cutting through it.
const FIT_CLASS: Record<ArtFit, string> = {
  cover: "inset-0 bg-cover",
  edge: "art-edge",
  hero: "art-hero",
  strip: "art-strip",
};

export function ThemeArt({
  art,
  loading = "lazy",
  fit = "cover",
  position,
  className = "",
}: {
  art: ArtPair;
  loading?: "eager" | "lazy";
  fit?: ArtFit;
  position?: CSSProperties["backgroundPosition"];
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(loading === "eager");

  useEffect(() => {
    if (visible) return;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: "600px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [visible]);

  return (
    <div
      ref={ref}
      aria-hidden="true"
      className={`theme-art absolute -z-20 select-none ${FIT_CLASS[fit]} ${className}`}
      style={
        {
          backgroundPosition: position,
          ...(visible
            ? {
                "--art-light": `url(${art.light})`,
                "--art-dark": `url(${art.dark})`,
              }
            : {}),
        } as CSSProperties
      }
    />
  );
}
