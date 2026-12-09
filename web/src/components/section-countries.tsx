"use client";

import { useDeferredValue, useMemo } from "react";
import type { CountryCode, CountryRecap, SortKey, Tweet } from "@/lib/types";
import { COUNTRY_NAMES, COUNTRY_SHORT } from "@/lib/types";
import { countryCounts, matches, sortTweets } from "@/lib/data";
import { compact } from "@/lib/format";
import { FilterPills } from "./filter-pills";
import { Toolbar } from "./toolbar";
import { TweetGrid } from "./tweet-grid";
import { EmptyState } from "./empty-state";

export function SectionCountries({
  tweets,
  recaps,
  query,
  onQuery,
  sort,
  onSort,
  selected,
  onSelect,
}: {
  tweets: Tweet[];
  recaps: CountryRecap[];
  query: string;
  onQuery: (v: string) => void;
  sort: SortKey;
  onSort: (v: SortKey) => void;
  selected: string;
  onSelect: (v: string) => void;
}) {
  const deferredQuery = useDeferredValue(query);
  const counts = useMemo(() => countryCounts(tweets), [tweets]);
  const codes = useMemo(() => Object.keys(counts) as CountryCode[], [counts]);
  const unattributed = useMemo(() => tweets.filter((t) => !t.country_code).length, [tweets]);
  const options = useMemo(
    () => [
      { key: "all", label: "All", count: tweets.length },
      ...codes.map((c) => ({
        key: c,
        label: COUNTRY_SHORT[c],
        count: counts[c],
      })),
    ],
    [tweets.length, codes, counts],
  );

  const countryTweets = useMemo(
    () => tweets.filter((t) => t.country_code === selected),
    [tweets, selected],
  );
  const filtered = useMemo(
    () => sortTweets(countryTweets.filter((t) => matches(t, deferredQuery)), sort),
    [countryTweets, deferredQuery, sort],
  );
  const recap = recaps.find((r) => r.country_code === selected);

  return (
    <section aria-labelledby="countries-heading" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="countries-heading" className="text-xl font-semibold tracking-tight sm:text-2xl">
            Country-Wise Recaps
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-neutral-600 dark:text-neutral-400">
            {codes.length} countries, {codes.length} local dialects of the same argument. Country is
            inferred from self-reported profile location, so treat it as a hint; {unattributed} posts
            stay unattributed.
          </p>
        </div>
        <span className="font-mono text-[11px] text-neutral-500">
          {codes.length} countries · {tweets.length} posts
        </span>
      </div>

      <FilterPills options={options} value={selected} onChange={onSelect} label="Filter by country" />
      <Toolbar query={query} onQuery={onQuery} sort={sort} onSort={onSort} />

      {selected === "all" ? (
        deferredQuery.trim() ? (
          <CountrySearchResults tweets={tweets} query={deferredQuery} sort={sort} />
        ) : (
          <CountryOverview tweets={tweets} codes={codes} onSelect={onSelect} />
        )
      ) : (
        <>
          <div className="rounded-md border border-[#E5E5E5] bg-white p-4 dark:border-[#262626] dark:bg-[#121212]">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h3 className="text-sm font-semibold tracking-tight">
                {COUNTRY_NAMES[selected as CountryCode] ?? selected}
                <span className="ml-2 font-mono text-[10px] font-normal text-neutral-500">
                  {selected} · {counts[selected] ?? 0} curated posts
                </span>
              </h3>
              <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
                Local recap
              </span>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-neutral-700 dark:text-neutral-300">
              {recap?.summary ??
                (countryTweets.length > 0
                  ? `The ${COUNTRY_NAMES[selected as CountryCode] ?? selected} timeline produced ${compact(
                      countryTweets.reduce((s, t) => s + t.metrics.likes, 0),
                    )} likes across ${countryTweets.length} curated posts.`
                  : "No curated posts for this country.")}
            </p>
            {recap?.trend_tags && recap.trend_tags.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {recap.trend_tags.map((tag) => (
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

          {filtered.length === 0 ? (
            <EmptyState message="No posts from this country match your search." />
          ) : (
            <TweetGrid
              tweets={filtered}
              resetKey={`country:${selected}:${sort}:${deferredQuery}`}
            />
          )}
        </>
      )}
    </section>
  );
}

function CountryOverview({
  tweets,
  codes,
  onSelect,
}: {
  tweets: Tweet[];
  codes: CountryCode[];
  onSelect: (v: string) => void;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {codes.map((code) => {
        const local = tweets
          .filter((t) => t.country_code === code)
          .sort((a, b) => b.metrics.likes - a.metrics.likes);
        const top = local.slice(0, 3);
        const likes = local.reduce((s, t) => s + t.metrics.likes, 0);
        const trends = [...new Set(local.flatMap((t) => t.topics ?? []))].slice(0, 4);

        return (
          <article
            key={code}
            className="flex flex-col rounded-md border border-[#E5E5E5] bg-white p-4 dark:border-[#262626] dark:bg-[#121212]"
          >
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-sm font-semibold tracking-tight">
                {COUNTRY_NAMES[code]}
                <span className="ml-1.5 font-mono text-[10px] font-normal text-neutral-500">{code}</span>
              </h3>
              <span className="font-mono text-[10px] tabular-nums text-neutral-500">
                {local.length} posts · {compact(likes)} likes
              </span>
            </div>

            <div className="mt-3 space-y-2">
              {top.map((t, i) => (
                <div key={t.id} className="flex items-start gap-2">
                  <span className="mt-0.5 w-5 shrink-0 font-mono text-[10px] tabular-nums text-neutral-400">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs text-neutral-700 dark:text-neutral-300">
                      {t.text}
                    </p>
                    <p className="font-mono text-[10px] text-neutral-500">
                      {t.author.handle} · {compact(t.metrics.likes)} likes
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-3 flex flex-wrap gap-1">
              {trends.map((topic) => (
                <span
                  key={topic}
                  className="rounded-[3px] border border-[#E5E5E5] px-1.5 py-0.5 font-mono text-[10px] text-neutral-500 dark:border-[#262626]"
                >
                  {topic}
                </span>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onSelect(code)}
              className="mt-3 self-start font-mono text-[11px] text-neutral-600 underline decoration-neutral-300 underline-offset-2 hover:text-neutral-900 dark:text-neutral-400 dark:decoration-neutral-600 dark:hover:text-neutral-100"
            >
              View {COUNTRY_SHORT[code]} posts →
            </button>
          </article>
        );
      })}
    </div>
  );
}

function CountrySearchResults({
  tweets,
  query,
  sort,
}: {
  tweets: Tweet[];
  query: string;
  sort: SortKey;
}) {
  const results = useMemo(
    () => sortTweets(tweets.filter((t) => matches(t, query)), sort),
    [tweets, query, sort],
  );
  if (results.length === 0) {
    return <EmptyState message="No posts from any country match your search." />;
  }
  return <TweetGrid tweets={results} resetKey={`country-search:${sort}:${query}`} />;
}
