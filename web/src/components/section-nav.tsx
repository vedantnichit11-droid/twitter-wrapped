"use client";

import type { SectionKey } from "@/lib/types";

const SECTIONS: { key: SectionKey; label: string }[] = [
  { key: "awards", label: "Global Awards" },
  { key: "countries", label: "Countries" },
  { key: "monthly", label: "Monthly" },
  { key: "ratios", label: "Ratio Wins" },
  { key: "stats", label: "Statistics" },
];

export function SectionNav({
  active,
  onChange,
}: {
  active: SectionKey;
  onChange: (key: SectionKey) => void;
}) {
  return (
    <nav
      id="section-nav"
      aria-label="Wrapped sections"
      className="glass sticky top-0 z-30 border-b border-line"
    >
      <div className="mx-auto max-w-[1240px] px-3 sm:px-7 lg:px-11">
        <div className="no-scrollbar flex gap-1 overflow-x-auto">
          {SECTIONS.map((s) => {
            const isActive = s.key === active;
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => onChange(s.key)}
                aria-current={isActive ? "page" : undefined}
                className={`group relative shrink-0 rounded-full px-3.5 py-2 my-2 text-[13px] tracking-tight transition-colors duration-300 ${
                  isActive
                    ? "bg-[rgba(22,141,229,0.14)] font-medium text-blue"
                    : "text-muted hover:bg-[rgba(255,255,255,0.04)] hover:text-ink"
                }`}
              >
                {s.label}
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
