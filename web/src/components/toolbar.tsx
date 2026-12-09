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
          className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-neutral-400"
        >
          <circle cx="11" cy="11" r="7" />
          <path d="m20 20-3.5-3.5" />
        </svg>
        <input
          type="search"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          placeholder="Search posts, @handles, topics…"
          className="h-9 w-full rounded-md border border-[#E5E5E5] bg-white pl-8 pr-3 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-500 focus:outline-none dark:border-[#262626] dark:bg-[#121212] dark:text-neutral-100 dark:placeholder:text-neutral-500"
        />
      </label>
      <label className="flex items-center gap-2">
        <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">Sort</span>
        <select
          value={sort}
          onChange={(e) => onSort(e.target.value as SortKey)}
          className="h-9 rounded-md border border-[#E5E5E5] bg-white px-2 text-xs text-neutral-700 focus:border-neutral-500 focus:outline-none dark:border-[#262626] dark:bg-[#121212] dark:text-neutral-300"
        >
          {SORTS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
