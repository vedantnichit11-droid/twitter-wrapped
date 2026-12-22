"use client";

import type { SortKey } from "@/lib/types";

const SORTS: { value: SortKey; label: string }[] = [
  { value: "likes", label: "Most Likes" },
  { value: "ratio", label: "Highest Ratio" },
  { value: "replies", label: "Most Replies" },
  { value: "chronological", label: "Chronological" },
];

export function Toolbar({
  query,
  onQuery,
  sort,
  onSort,
}: {
  query: string;
  onQuery: (value: string) => void;
  sort: SortKey;
  onSort: (value: SortKey) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <label className="relative min-w-[220px] flex-1">
        <span className="sr-only">Search posts, handles, and topics</span>
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          aria-hidden="true"
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="Search posts, @handles, topics…"
          className="h-10 w-full rounded-full border border-line bg-surface pl-9 pr-4 text-sm text-ink placeholder:text-muted transition-colors duration-300 focus:border-blue/60 focus:outline-none"
        />
      </label>
      <label className="flex items-center gap-2 rounded-full border border-line bg-surface px-3.5 py-1">
        <span className="font-mono text-[9px] uppercase tracking-[0.18em] text-muted">Sort</span>
        <select
          value={sort}
          onChange={(e) => onSort(e.target.value as SortKey)}
          className="h-8 cursor-pointer bg-transparent font-mono text-[11px] text-ink focus:outline-none"
        >
          {SORTS.map((s) => (
            <option key={s.value} value={s.value} className="bg-surface text-ink">
              {s.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
