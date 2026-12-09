"use client";

import { useDeferredValue, useMemo, useState } from "react";
import type { SortKey, Tweet } from "@/lib/types";
import { matches, sortTweets } from "@/lib/data";
import { compact } from "@/lib/format";
import { Toolbar } from "./toolbar";
import { TweetGrid } from "./tweet-grid";
import { EmptyState } from "./empty-state";

export function SectionRatios({
  tweets,
  query,
  onQuery,
}: {
  tweets: Tweet[];
  query: string;
  onQuery: (v: string) => void;
}) {
  const deferredQuery = useDeferredValue(query);
  const ratioWins = useMemo(
    () => tweets.filter((t) => t.hall_of_shame_tags?.includes("ratio_win")),
    [tweets],
  );
  const [sort, setSort] = useState<SortKey>("likes");

  const filtered = useMemo(
    () => sortTweets(ratioWins.filter((t) => matches(t, deferredQuery)), sort),
    [ratioWins, deferredQuery, sort],
  );

  const topLikes = ratioWins.reduce((max, t) => Math.max(max, t.metrics.likes), 0);
  const totalLikes = ratioWins.reduce((sum, t) => sum + t.metrics.likes, 0);

  return (
    <section aria-labelledby="ratios-heading" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="ratios-heading" className="text-xl font-semibold tracking-tight sm:text-2xl">
            Ratio Wins
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-neutral-600 dark:text-neutral-400">
            Viral replies and quote-tweets that ratioed the original post into orbit — including
            cases where the original author deleted their tweet or locked their account.
          </p>
        </div>
        <span className="font-mono text-[11px] tabular-nums text-neutral-500">
          {ratioWins.length} ratio killshots
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-md border border-[#E5E5E5] bg-white p-3 dark:border-[#262626] dark:bg-[#121212]">
          <p className="font-mono text-[9px] uppercase tracking-wider text-neutral-500">
            Ratio wins
          </p>
          <p className="mt-1 font-mono text-lg tabular-nums">{ratioWins.length}</p>
        </div>
        <div className="rounded-md border border-[#E5E5E5] bg-white p-3 dark:border-[#262626] dark:bg-[#121212]">
          <p className="font-mono text-[9px] uppercase tracking-wider text-neutral-500">
            Biggest killshot
          </p>
          <p className="mt-1 font-mono text-lg tabular-nums">{compact(topLikes)} likes</p>
        </div>
        <div className="rounded-md border border-[#E5E5E5] bg-white p-3 dark:border-[#262626] dark:bg-[#121212]">
          <p className="font-mono text-[9px] uppercase tracking-wider text-neutral-500">
            Combined likes
          </p>
          <p className="mt-1 font-mono text-lg tabular-nums">{compact(totalLikes)}</p>
        </div>
      </div>

      <Toolbar
        query={query}
        onQuery={onQuery}
        sort={sort}
        onSort={setSort}
      />

      {filtered.length === 0 ? (
        <EmptyState message="No ratio killshots match your search." />
      ) : (
        <TweetGrid
          tweets={filtered}
          ranked
          shameVariant
          gridClassName="grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
          resetKey={`ratios:${sort}:${deferredQuery}`}
        />
      )}
    </section>
  );
}
