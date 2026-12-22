"use client";

import { useDeferredValue, useMemo } from "react";
import type { MonthlySummary, SortKey, Tweet } from "@/lib/types";
import { MONTH_LABELS } from "@/lib/types";
import { MONTHS_2026, matches, monthCounts, sortTweets } from "@/lib/data";
import { compact, monthLabel } from "@/lib/format";
import { Toolbar } from "./toolbar";
import { TweetGrid } from "./tweet-grid";
import { EmptyState } from "./empty-state";
import { SectionBanner } from "./section-banner";
import { ART } from "@/lib/assets";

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
  const peak = Math.max(1, ...MONTHS_2026.map((m) => counts[m] ?? 0));

  return (
    <section aria-labelledby="monthly-heading" className="space-y-10">
      <SectionBanner
        index="03"
        kicker="Month by month"
        title="Monthly Timeline"
        description="Twelve months of discourse, one month at a time. Counts are curated posts."
        meta={
          <>
            {monthLabel(month)}
            <br />
            {monthTweets.length} posts
          </>
        }
        headingId="monthly-heading"
        art={ART.monthly}
        className="animate-rise"
      />

      <div className="card animate-rise rounded-[18px] p-3">
        <div className="no-scrollbar flex gap-1.5 overflow-x-auto">
          {MONTHS_2026.map((m, i) => {
            const active = m === month;
            const count = counts[m] ?? 0;
            return (
              <button
                key={m}
                type="button"
                onClick={() => onMonth(m)}
                aria-pressed={active}
                className={`group flex min-w-[68px] flex-1 flex-col items-start gap-1 rounded-[14px] border px-3 py-2.5 text-left transition-all duration-300 ${
                  active
                    ? "border-transparent bg-[#168DE5] text-white shadow-[0_14px_30px_-16px_rgba(22,141,229,0.95)]"
                    : "border-line bg-surface text-muted hover:border-line-strong hover:text-ink"
                }`}
              >
                <span className="font-mono text-[10px] uppercase tracking-[0.16em]">
                  {MONTH_LABELS[i]}
                </span>
                <span
                  className={`font-mono text-sm tabular-nums ${
                    active ? "text-white" : "text-ink"
                  }`}
                >
                  {count}
                </span>
                <span
                  aria-hidden="true"
                  className={`mt-0.5 h-[3px] w-full overflow-hidden rounded-full ${
                    active ? "bg-white/25" : "bg-line"
                  }`}
                >
                  <span
                    className={`block h-full rounded-full ${
                      active ? "bg-white" : "bg-[#168DE5]/60"
                    }`}
                    style={{ width: `${Math.max(4, (count / peak) * 100)}%` }}
                  />
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="card card-accent animate-rise rounded-[18px] p-6 sm:p-7" style={{ "--acc-rgb": "139, 92, 246" } as React.CSSProperties}>
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <p className="kicker text-violet">The month in review</p>
            <h3 className="mt-2 text-2xl font-semibold tracking-[-0.025em] text-ink sm:text-[28px]">
              {monthLabel(month)}
            </h3>
          </div>
          <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
            {monthTweets.length} posts · {compact(likes)} likes
            {topTopic ? ` · ${topTopic}` : ""}
          </p>
        </div>
        <p className="mt-4 max-w-3xl text-[15px] leading-relaxed text-ink">
          {summary?.summary ??
            "No editorial recap was generated for this month. The posts below are the entire argument."}
        </p>
        {summary?.trend_tags && summary.trend_tags.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-1.5">
            {summary.trend_tags.map((tag) => (
              <span
                key={tag}
                className="rounded-full border border-line px-2.5 py-1 font-mono text-[10px] text-muted"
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
