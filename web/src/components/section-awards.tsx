"use client";

import { useDeferredValue, useMemo, useState } from "react";
import type { SortKey, Tweet } from "@/lib/types";
import { AWARD_LABELS } from "@/lib/types";
import { AWARDS, matches, pickAwards, sortTweets } from "@/lib/data";
import { AwardCard } from "./award-card";
import { FilterPills } from "./filter-pills";
import { Toolbar } from "./toolbar";
import { TweetGrid } from "./tweet-grid";
import { EmptyState } from "./empty-state";

export function SectionAwards({
  tweets,
  query,
  onQuery,
  sort,
  onSort,
}: {
  tweets: Tweet[];
  query: string;
  onQuery: (v: string) => void;
  sort: SortKey;
  onSort: (v: SortKey) => void;
}) {
  const [awardFilter, setAwardFilter] = useState("all");
  const deferredQuery = useDeferredValue(query);

  const awards = useMemo(() => pickAwards(tweets), [tweets]);
  const filtered = useMemo(
    () =>
      sortTweets(
        tweets.filter(
          (t) =>
            (awardFilter === "all" || t.award_tags?.includes(awardFilter)) &&
            matches(t, deferredQuery),
        ),
        sort,
      ),
    [tweets, awardFilter, deferredQuery, sort],
  );

  const options = useMemo(
    () => [
      { key: "all", label: "All posts", count: tweets.length },
      ...AWARDS.map((a) => ({
        key: a.key,
        label: AWARD_LABELS[a.key] ?? a.label,
        count: tweets.filter((t) => t.award_tags?.includes(a.key)).length,
      })),
    ],
    [tweets],
  );

  return (
    <section aria-labelledby="awards-heading" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="awards-heading" className="text-xl font-semibold tracking-tight sm:text-2xl">
            Global Awards
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-neutral-600 dark:text-neutral-400">
            Six categories, decided by the only metric that matters: what the timeline did next.
          </p>
        </div>
        <span className="font-mono text-[11px] text-neutral-500">
          {AWARDS.length} awards · {tweets.length} posts archived
        </span>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {AWARDS.map((a, i) =>
          awards[a.key] ? (
            <AwardCard
              key={a.key}
              awardLabel={a.label}
              index={i}
              tweet={awards[a.key] as Tweet}
            />
          ) : null,
        )}
      </div>

      <div className="space-y-3 border-t border-[#E5E5E5] pt-6 dark:border-[#262626]">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold tracking-tight">Full archive</h3>
            <p className="mt-0.5 text-xs text-neutral-500">
              Every curated post, filterable by award and searchable by keyword, handle, or topic.
            </p>
          </div>
          <span className="font-mono text-[11px] tabular-nums text-neutral-500">
            {filtered.length} / {tweets.length}
          </span>
        </div>

        <Toolbar query={query} onQuery={onQuery} sort={sort} onSort={onSort} />
        <FilterPills
          options={options}
          value={awardFilter}
          onChange={setAwardFilter}
          label="Filter by award"
        />

        {filtered.length === 0 ? (
          <EmptyState message="No posts match that award filter and search. Clear the search or pick another category." />
        ) : (
          <TweetGrid
            tweets={filtered}
            resetKey={`awards:${awardFilter}:${sort}:${deferredQuery}`}
          />
        )}
      </div>
    </section>
  );
}

