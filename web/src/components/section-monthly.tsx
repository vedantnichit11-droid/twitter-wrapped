"use client";

import { useDeferredValue, useMemo } from "react";
import type { MonthlySummary, SortKey, Tweet } from "@/lib/types";
import { MONTH_LABELS } from "@/lib/types";
import { MONTHS_2026, matches, monthCounts, sortTweets } from "@/lib/data";
import { compact, monthLabel } from "@/lib/format";
import { Toolbar } from "./toolbar";
import { TweetGrid } from "./tweet-grid";
import { EmptyState } from "./empty-state";

export function SectionMonthly({
  tweets,
  summaries,
  query,
  onQuery,
  sort,
  onSort,
  month,
  onMonth,
}: {
  tweets: Tweet[];
  summaries: MonthlySummary[];
  query: string;
  onQuery: (v: string) => void;
  sort: SortKey;
  onSort: (v: SortKey) => void;
  month: string;
  onMonth: (m: string) => void;
}) {
  const deferredQuery = useDeferredValue(query);
  const counts = useMemo(() => monthCounts(tweets), [tweets]);
  const monthTweets = useMemo(() => tweets.filter((t) => t.month === month), [tweets, month]);
  const ranked = useMemo(() => sortTweets(monthTweets, sort), [monthTweets, sort]);
  const filtered = useMemo(
    () => ranked.filter((t) => matches(t, deferredQuery)),
    [ranked, deferredQuery],
  );
  const summary = summaries.find((s) => s.month === month);
  const likes = useMemo(() => monthTweets.reduce((s, t) => s + t.metrics.likes, 0), [monthTweets]);
  const topTopic = useMemo(
    () => [...new Set(monthTweets.flatMap((t) => t.topics ?? []))][0],
    [monthTweets],
  );

  return (
    <section aria-labelledby="monthly-heading" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="monthly-heading" className="text-xl font-semibold tracking-tight sm:text-2xl">
            Monthly Timeline
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-neutral-600 dark:text-neutral-400">
            Twelve months of discourse, one month at a time. Counts are curated posts.
          </p>
        </div>
        <span className="font-mono text-[11px] text-neutral-500">
          {monthLabel(month)} · {monthTweets.length} posts
        </span>
      </div>

      <div className="no-scrollbar -mx-1 flex gap-1 overflow-x-auto px-1">
        {MONTHS_2026.map((m, i) => {
          const active = m === month;
          return (
            <button
              key={m}
              type="button"
              onClick={() => onMonth(m)}
              aria-pressed={active}
              className={`flex min-w-[62px] flex-1 flex-col items-center gap-0.5 rounded-md border px-2 py-1.5 transition-colors ${
                active
                  ? "border-neutral-900 bg-neutral-900 text-white dark:border-neutral-100 dark:bg-neutral-100 dark:text-neutral-900"
                  : "border-[#E5E5E5] bg-white text-neutral-600 hover:border-neutral-400 hover:text-neutral-900 dark:border-[#262626] dark:bg-[#121212] dark:text-neutral-400 dark:hover:border-neutral-500 dark:hover:text-neutral-100"
              }`}
            >
              <span className="font-mono text-[11px] tracking-wide">{MONTH_LABELS[i]}</span>
              <span
                className={`font-mono text-[9px] tabular-nums ${
                  active ? "opacity-60" : "text-neutral-400"
                }`}
              >
                {counts[m] ?? 0}
              </span>
            </button>
          );
        })}
      </div>

      <div className="rounded-md border border-[#E5E5E5] bg-white p-4 dark:border-[#262626] dark:bg-[#121212]">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold tracking-tight">{monthLabel(month)}</h3>
          <span className="font-mono text-[10px] tabular-nums text-neutral-500">
            {monthTweets.length} posts · {compact(likes)} likes
            {topTopic ? ` · top topic: ${topTopic}` : ""}
          </span>
        </div>
        <p className="mt-2 max-w-3xl text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
          {summary?.summary ??
            "No editorial recap was generated for this month. The posts below are the entire argument."}
        </p>
        {summary?.trend_tags && summary.trend_tags.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1">
            {summary.trend_tags.map((tag) => (
              <span
                key={tag}
                className="rounded-[3px] border border-[#E5E5E5] px-1.5 py-0.5 font-mono text-[10px] text-neutral-500 dark:border-[#262626]"
              >
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>

      <Toolbar query={query} onQuery={onQuery} sort={sort} onSort={onSort} />

      {filtered.length === 0 ? (
        <EmptyState
          message={
            monthTweets.length === 0
              ? "No curated posts in this month yet. The archive is still being scraped."
              : "No posts this month match your search."
          }
        />
      ) : (
        <TweetGrid
          tweets={filtered}
          ranked
          resetKey={`month:${month}:${sort}:${deferredQuery}`}
        />
      )}
    </section>
  );
}
