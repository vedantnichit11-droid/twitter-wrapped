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
      aria-label="Wrapped sections"
      className="sticky top-0 z-30 border-b border-[#E5E5E5] bg-[#FAFAFA] dark:border-[#262626] dark:bg-[#0A0A0A]"
    >
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
        <div className="no-scrollbar flex gap-1 overflow-x-auto">
          {SECTIONS.map((s) => {
            const isActive = s.key === active;
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => onChange(s.key)}
                aria-current={isActive ? "page" : undefined}
                className={`relative whitespace-nowrap px-3 py-3 text-sm transition-colors ${
                  isActive
                    ? "font-medium text-neutral-900 dark:text-neutral-100"
                    : "text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-neutral-100"
                }`}
              >
                {s.label}
                {isActive && (
                  <span className="absolute inset-x-2 -bottom-px h-[2px] bg-neutral-900 dark:bg-neutral-100" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}
