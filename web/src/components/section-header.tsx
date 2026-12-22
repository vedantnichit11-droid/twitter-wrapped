import type { ReactNode } from "react";

export function SectionHeader({
  index,
  kicker,
  title,
  description,
  meta,
  headingId,
  children,
}: {
  index: string;
  kicker: string;
  title: string;
  description: ReactNode;
  meta?: ReactNode;
  headingId?: string;
  children?: ReactNode;
}) {
  return (
    <header className="animate-rise">
      <div className="flex items-center gap-3">
        <span className="font-mono text-[10px] tabular-nums text-blue">{index}</span>
        <span className="h-px w-8 bg-blue/60" aria-hidden="true" />
        <span className="kicker">{kicker}</span>
      </div>

      <div className="mt-4 flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div className="max-w-3xl">
          <h2 id={headingId} className="h-section text-ink">
            {title}
          </h2>
          <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-muted">{description}</p>
        </div>
        {meta ? (
          <div className="font-mono text-[11px] tabular-nums leading-relaxed text-muted">
            {meta}
          </div>
        ) : null}
      </div>

      {children}
      <div className="rule mt-7" aria-hidden="true" />
    </header>
  );
}
