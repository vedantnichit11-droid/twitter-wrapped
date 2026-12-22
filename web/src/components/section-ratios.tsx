"use client";

import type { CSSProperties } from "react";
import { useDeferredValue, useMemo, useState } from "react";
import type { SortKey, Tweet } from "@/lib/types";
import { matches, sortTweets } from "@/lib/data";
import { compact } from "@/lib/format";
import { Toolbar } from "./toolbar";
import { TweetGrid } from "./tweet-grid";
import { EmptyState } from "./empty-state";
import { SectionBanner } from "./section-banner";
import { ART } from "@/lib/assets";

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

  const stats = [
    { label: "Ratio wins", value: String(ratioWins.length), unit: "posts", accent: "239, 68, 68" },
    { label: "Biggest killshot", value: compact(topLikes), unit: "likes", accent: "245, 181, 68" },
    { label: "Combined likes", value: compact(totalLikes), unit: "likes", accent: "22, 141, 229" },
  ];

  return (
    <section aria-labelledby="ratios-heading" className="space-y-10">
      <SectionBanner
        index="04"
        kicker="The crowd's verdict"
        title="Ratio Wins"
        description="Viral replies and quote-tweets that ratioed the original post into orbit — including cases where the original author deleted their tweet or locked their account."
        meta={
          <>
            {ratioWins.length} ratio killshots
            <br />
            {compact(topLikes)} likes on the biggest
          </>
        }
        headingId="ratios-heading"
        art={ART.ratio}
        className="animate-rise"
      />

      <div className="grid gap-4 sm:grid-cols-3">
        {stats.map((s, i) => (
          <div
            key={s.label}
            className="card card-accent card-lift animate-rise p-5"
            style={{ "--acc-rgb": s.accent, animationDelay: `${i * 70}ms` } as CSSProperties}
          >
            <p className="kicker">{s.label}</p>
            <p className="num-xl mt-3 text-ink">
              {s.value}
              <span className="ml-2 font-sans text-xs font-medium tracking-normal text-muted">
                {s.unit}
              </span>
            </p>
          </div>
        ))}
      </div>

      <p className="font-mono text-[10px] uppercase leading-relaxed tracking-[0.12em] text-muted">
        Engagement ratio = (replies + quotes) / likes · Hall ratio = top reply likes / post likes
      </p>

      <Toolbar query={query} onQuery={onQuery} sort={sort} onSort={setSort} />

      {filtered.length === 0 ? (
        <EmptyState message="No ratio killshots match your search." />
      ) : (
        <TweetGrid
          tweets={filtered}
          ranked
          shameVariant
          resetKey={`ratios:${sort}:${deferredQuery}`}
        />
      )}
    </section>
  );
}
