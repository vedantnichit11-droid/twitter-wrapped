import type { CSSProperties, ReactNode } from "react";
import type { ArtPair } from "@/lib/assets";
import { ArtBanner, type ArtScrim } from "./art-banner";
import type { ArtFit } from "./theme-art";

export function SectionBanner({
  index,
  kicker,
  title,
  description,
  meta,
  headingId,
  art,
  scrim = "left",
  className = "",
  loading = "lazy",
  fit = "edge",
  position,
}: {
  index: string;
  kicker: string;
  title: string;
  description: ReactNode;
  meta?: ReactNode;
  headingId?: string;
  art: ArtPair;
  scrim?: ArtScrim;
  className?: string;
  loading?: "eager" | "lazy";
  fit?: ArtFit;
  position?: CSSProperties["objectPosition"];
}) {
  return (
    <ArtBanner
      art={art}
      scrim={scrim}
      loading={loading}
      fit={fit}
      position={position}
      className={`rounded-[24px] border border-line ${className}`}
    >
      <div className="flex min-h-[280px] flex-col justify-between px-6 pb-9 pt-8 sm:min-h-[300px] sm:px-9 sm:pb-11 sm:pt-10 md:min-h-[340px] md:px-9 md:py-11 lg:min-h-[380px] lg:px-12 lg:py-12">
        <div>
          <div className="flex items-center gap-3">
            <span className="font-mono text-[10px] tabular-nums tracking-[0.16em] text-blue">
              {index}
            </span>
            <span className="h-px w-8 bg-blue/50" aria-hidden="true" />
            <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted">
              {kicker}
            </span>
          </div>

          <div className="mt-4 max-w-2xl">
            <h2 id={headingId} className="h-section text-ink">
              {title}
            </h2>
            <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-muted">{description}</p>
          </div>
        </div>

        {meta ? (
          <div className="mt-7 font-mono text-[10px] uppercase leading-relaxed tracking-[0.14em] text-muted">
            {meta}
          </div>
        ) : null}
      </div>
    </ArtBanner>
  );
}
