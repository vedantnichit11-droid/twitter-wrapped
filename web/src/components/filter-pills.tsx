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
            className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-3 py-1 text-xs transition-colors ${
              active
                ? "border-neutral-900 bg-neutral-900 font-medium text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-900"
                : "border-[#E5E5E5] bg-white text-neutral-600 hover:border-neutral-400 hover:text-neutral-900 dark:border-[#262626] dark:bg-[#121212] dark:text-neutral-400 dark:hover:border-neutral-500 dark:hover:text-neutral-100"
            }`}
          >
            {o.label}
            {typeof o.count === "number" && (
              <span className={`font-mono text-[10px] ${active ? "opacity-60" : "text-neutral-400"}`}>
                ({o.count})
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
