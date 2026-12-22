import type { CSSProperties, ReactNode } from "react";
import type { ArtPair } from "@/lib/assets";
import { ThemeArt, type ArtFit } from "./theme-art";

export type ArtScrim = "hero" | "left" | "map" | "center" | "none";

const SCRIM_CLASS: Record<ArtScrim, string> = {
  hero: "art-scrim-hero",
  left: "art-scrim-left",
  map: "art-scrim-map",
  center: "art-scrim-center",
  none: "",
};

/**
 * Full-bleed editorial artwork behind real HTML content. The light and dark
 * variants are both mounted; CSS shows the one that matches the current theme.
 */
export function ArtBanner({
  art,
  scrim = "left",
  className = "",
  scrimClassName,
  fit = "cover",
  position,
  loading = "lazy",
  artClassName = "",
  children,
}: {
  art: ArtPair;
  scrim?: ArtScrim;
  className?: string;
  scrimClassName?: string;
  fit?: ArtFit;
  position?: CSSProperties["objectPosition"];
  loading?: "eager" | "lazy";
  artClassName?: string;
  children: ReactNode;
}) {
  return (
    <div className={`relative isolate overflow-hidden ${className}`}>
      <ThemeArt
        art={art}
        loading={loading}
        fit={fit}
        position={position}
        className={artClassName}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 -z-10 ${
          scrimClassName ?? SCRIM_CLASS[scrim]
        }`}
      />
      <div className="relative">{children}</div>
    </div>
  );
}
