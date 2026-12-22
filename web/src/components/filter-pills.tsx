"use client";

export interface PillOption {
  key: string;
  label: string;
  count?: number;
}

export function FilterPills({
  options,
  value,
  onChange,
  label = "Filter",
}: {
  options: PillOption[];
  value: string;
  onChange: (key: string) => void;
  label?: string;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 py-1"
    >
      {options.map((o) => {
        const active = o.key === value;
        return (
          <button
            key={o.key}
            type="button"
            onClick={() => onChange(o.key)}
            aria-pressed={active}
            className={`inline-flex min-h-[34px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3.5 py-1.5 text-xs transition-all duration-300 ${
              active
                ? "border-transparent bg-[#168DE5] font-medium text-white shadow-[0_10px_24px_-12px_rgba(22,141,229,0.95)]"
                : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink"
            }`}
          >
            {o.label}
            {typeof o.count === "number" && (
              <span
                className={`font-mono text-[10px] tabular-nums ${
                  active ? "text-white/70" : "text-muted"
                }`}
              >
                {o.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
