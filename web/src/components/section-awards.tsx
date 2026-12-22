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
import { ArtBanner } from "./art-banner";
import { OwnerPickSpotlight } from "./owner-pick";
import { ViralAward } from "./viral-award";
import { SectionBanner } from "./section-banner";
import { ART } from "@/lib/assets";

const AWARD_ACCENTS: Record<string, string> = {
  most_viral: "22, 141, 229",
  most_controversial: "139, 92, 246",
  biggest_meltdown: "245, 181, 68",
  funniest: "45, 212, 191",
  most_embarrassing: "244, 114, 182",
  biggest_ratio: "239, 68, 68",
};

type AwardItem = {
  key: string;
  label: string;
  blurb?: string;
  tweet: Tweet;
  accentRgb?: string;
  kicker?: string;
  index: number;
};

// Rough height of an award card, used only to balance the three columns.
// Cards keep their natural heights; this just decides which column they land in.
function estimateAwardHeight(item: AwardItem): number {
  const t = item.tweet;
  let h = 230;
  if (item.blurb) h += 32;
  h += Math.min(t.text.length / 42, 5) * 21;
  if (t.media_urls.length > 0) h += 230;
  if (t.quoted_tweet) {
    h += 110;
    if ((t.quoted_tweet.media_urls?.length ?? 0) > 0) h += 110;
  }
  if (t.ratio_reply) h += 100;
  if (t.editorial_roast) h += 60;
  return h;
}

// Greedy shortest-column packing. Handles the six awards plus the owner's pick
// without the ragged empty column a plain column-count leaves behind.
function groupAwards(items: AwardItem[], columnCount: number): AwardItem[][] {
  const count = Math.max(1, Math.min(columnCount, items.length));
  const columns = Array.from({ length: count }, () => ({
    items: [] as AwardItem[],
    height: 0,
  }));
  for (const item of items) {
    const target = columns.reduce((min, col) => (col.height < min.height ? col : min), columns[0]);
    target.items.push(item);
    target.height += estimateAwardHeight(item) + 16;
  }
  return columns.map((col) => col.items);
}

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
  const wildcard = useMemo(() => {
    const WILDCARD_ID = "2021138655046402397";
    const used = new Set(
      Object.values(awards)
        .filter((t): t is Tweet => Boolean(t))
        .map((t) => t.id),
    );
    const featured = tweets.find((t) => t.id === WILDCARD_ID);
    return featured && !used.has(featured.id) ? featured : undefined;
  }, [tweets, awards]);
  const awardItems = useMemo<AwardItem[]>(() => {
    const items: AwardItem[] = [];
    AWARDS.forEach((a, i) => {
      const tweet = awards[a.key];
      // The most viral post is presented as its own full-width reveal.
      if (tweet && a.key !== "most_viral") {
        items.push({
          key: a.key,
          label: a.label,
          blurb: a.blurb,
          tweet,
          accentRgb: AWARD_ACCENTS[a.key],
          index: i,
        });
      }
    });
    return items;
  }, [awards]);
  const awardColumns = useMemo(() => groupAwards(awardItems, 3), [awardItems]);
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
    <section aria-labelledby="awards-heading" className="space-y-10">
      <SectionBanner
        index="01"
        kicker="The honours"
        title="Global Awards"
        description="Six categories, decided by the only metric that matters: what the timeline did next."
        meta={
          <>
            {AWARDS.length} awards + handpicked
            <br />
            {tweets.length} posts archived
          </>
        }
        headingId="awards-heading"
        art={ART.awards}
        className="animate-rise"
      />

      {awards.most_viral && (
        <ViralAward
          tweet={awards.most_viral}
          blurb={AWARDS.find((a) => a.key === "most_viral")?.blurb}
        />
      )}

      <div className="grid grid-cols-1 gap-4 lg:flex lg:flex-row lg:items-start lg:gap-4">
        {awardColumns.map((column, ci) => (
          <div
            key={`award-col-${ci}`}
            className="contents lg:flex lg:min-w-0 lg:flex-1 lg:flex-col lg:gap-4"
          >
            {column.map((item) => (
              <div
                key={item.key}
                className="animate-rise"
                style={{
                  order: item.index,
                  animationDelay: `${item.index * 70}ms`,
                }}
              >
                <AwardCard
                  awardLabel={item.label}
                  awardBlurb={item.blurb}
                  index={item.index}
                  tweet={item.tweet}
                  accentRgb={item.accentRgb}
                  kicker={item.kicker}
                />
              </div>
            ))}
          </div>
        ))}
      </div>

      {wildcard && <OwnerPickSpotlight tweet={wildcard} />}

      <div className="space-y-4 border-t border-line pt-10">
        <ArtBanner
          art={ART.transition}
          scrim="left"
          fit="strip"
          className="animate-rise rounded-[20px] border border-line"
        >
          <div className="flex flex-wrap items-end justify-between gap-3 px-5 py-7 sm:px-7">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-blue">
                The archive
              </p>
              <h3 className="mt-2 text-xl font-semibold tracking-[-0.02em] text-ink">
                Every curated post
              </h3>
              <p className="mt-1.5 text-sm text-muted">
                Filterable by award, searchable by keyword, handle, or topic.
              </p>
            </div>
            <span className="rounded-full border border-line bg-canvas/80 px-2.5 py-1 font-mono text-[11px] tabular-nums text-muted">
              {filtered.length} / {tweets.length}
            </span>
          </div>
        </ArtBanner>

        <div className="card rounded-[18px] p-3">
          <div className="flex flex-col gap-2">
            <Toolbar query={query} onQuery={onQuery} sort={sort} onSort={onSort} />
            <FilterPills
              options={options}
              value={awardFilter}
              onChange={setAwardFilter}
              label="Filter by award"
            />
          </div>
        </div>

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
