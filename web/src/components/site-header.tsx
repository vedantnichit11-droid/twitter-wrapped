import type { Wrapped } from "@/lib/types";
import { compact, full, monthLabel } from "@/lib/format";
import { ThemeToggle } from "./theme-toggle";

export function SiteHeader({ data, isSample }: { data: Wrapped; isSample: boolean }) {
  const peak = data.tweets.reduce((max, t) => Math.max(max, t.metrics.likes), 0);
  const mostViral = data.meta.most_viral_month
    ? monthLabel(data.meta.most_viral_month).split(" ")[0]
    : "—";

  const stats = [
    { label: "Posts analyzed", value: full(data.meta.total_tweets_analyzed) },
    { label: "Countries", value: String(data.meta.countries_covered) },
    { label: "Peak single-post likes", value: compact(peak) },
    { label: "Most viral month", value: mostViral },
  ];

  return (
    <header className="border-b border-[#E5E5E5] dark:border-[#262626]">
      <div className="mx-auto max-w-[1280px] px-4 sm:px-6">
        <div className="flex items-start justify-between gap-3 pb-5 pt-6">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[4px] bg-neutral-900 font-mono text-[11px] font-bold tracking-tight text-white dark:bg-neutral-100 dark:text-neutral-900">
                IW
              </span>
              <h1 className="truncate text-[22px] font-semibold leading-none tracking-tight sm:text-2xl">
                Internet Wrapped 2026
              </h1>
            </div>
            <p className="mt-2 max-w-2xl text-sm text-neutral-600 dark:text-neutral-400">
              {isSample
                ? "A layout preview built from fictional posts. Real pipeline, placeholder numbers."
                : "The year on X, measured. Real posts, scraped numbers, no licensing fees."}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2 pt-0.5">
            {isSample && (
              <span className="rounded-[3px] border border-amber-300 bg-amber-50 px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wider text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-300">
                Sample data
              </span>
            )}
            <ThemeToggle />
          </div>
        </div>

        <dl className="grid grid-cols-2 border-t border-[#E5E5E5] dark:border-[#262626] sm:grid-cols-4">
          {stats.map((s, i) => (
            <div
              key={s.label}
              className={`py-3 pr-4 ${i > 0 ? "sm:border-l sm:border-[#E5E5E5] sm:pl-4 dark:sm:border-[#262626]" : ""} ${
                i % 2 === 1 ? "border-l border-[#E5E5E5] pl-4 dark:border-[#262626]" : ""
              }`}
            >
              <dt className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                {s.label}
              </dt>
              <dd className="mt-1 font-mono text-sm tabular-nums text-neutral-900 dark:text-neutral-100">
                {s.value}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </header>
  );
}
