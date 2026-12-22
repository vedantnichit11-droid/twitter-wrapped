"use client";

import type { CSSProperties } from "react";
import { useDeferredValue, useMemo } from "react";
import type { CountryCode, CountryRecap, SortKey, Tweet } from "@/lib/types";
import { COUNTRY_NAMES, COUNTRY_SHORT } from "@/lib/types";
import { countryCounts, matches, sortTweets } from "@/lib/data";
import { compact } from "@/lib/format";
import { FilterPills } from "./filter-pills";
import { Toolbar } from "./toolbar";
import { TweetGrid } from "./tweet-grid";
import { EmptyState } from "./empty-state";
import { SectionBanner } from "./section-banner";
import { ART } from "@/lib/assets";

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
  const countryLikes = countryTweets.reduce((sum, t) => sum + t.metrics.likes, 0);
  const countryTopLikes = countryTweets.reduce((max, t) => Math.max(max, t.metrics.likes), 0);

  return (
    <section aria-labelledby="countries-heading" className="space-y-10">
      <SectionBanner
        index="02"
        kicker="National moods"
        title="Country-Wise Recaps"
        description={
          <>
            {codes.length} countries, {codes.length} local dialects of the same argument. Country is
            inferred from self-reported profile location, so treat it as a hint; {unattributed} posts
            stay unattributed.
          </>
        }
        meta={
          <>
            {codes.length} countries
            <br />
            {tweets.length} posts
          </>
        }
        headingId="countries-heading"
        art={ART.countries}
        scrim="map"
        className="animate-rise"
      />

      <div className="card rounded-[18px] p-3">
        <div className="flex flex-col gap-2">
          <FilterPills
            options={options}
            value={selected}
            onChange={onSelect}
            label="Filter by country"
          />
          <Toolbar query={query} onQuery={onQuery} sort={sort} onSort={onSort} />
        </div>
      </div>

      {selected === "all" ? (
        deferredQuery.trim() ? (
          <CountrySearchResults tweets={tweets} query={deferredQuery} sort={sort} />
        ) : (
          <CountryOverview tweets={tweets} codes={codes} onSelect={onSelect} />
        )
      ) : (
        <div className="animate-fade space-y-6">
          <div
            className="card card-accent overflow-hidden rounded-[18px] p-0"
            style={{ "--acc-rgb": "45, 212, 191" } as CSSProperties}
          >
            <div className="grid lg:grid-cols-[minmax(0,1.18fr)_minmax(0,0.82fr)]">
              <div className="flex h-full flex-col p-6 sm:p-7">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="kicker text-teal">Local recap</p>
                    <h3 className="mt-2 text-2xl font-semibold tracking-[-0.025em] text-ink sm:text-[28px]">
                      {COUNTRY_NAMES[selected as CountryCode] ?? selected}
                    </h3>
                  </div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted">
                    {selected} · {counts[selected] ?? 0} curated posts
                  </p>
                </div>
                <p className="mt-4 max-w-3xl text-[15px] leading-relaxed text-ink">
                  {recap?.summary ??
                    (countryTweets.length > 0
                      ? `The ${COUNTRY_NAMES[selected as CountryCode] ?? selected} timeline produced ${compact(
                          countryLikes,
                        )} likes across ${countryTweets.length} curated posts.`
                      : "No curated posts for this country.")}
                </p>
                {recap?.trend_tags && recap.trend_tags.length > 0 && (
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {recap.trend_tags.map((tag) => (
                      <span
                        key={tag}
                        className="rounded-full border border-line px-2.5 py-1 font-mono text-[10px] text-muted"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

                <dl className="mt-auto grid grid-cols-3 gap-3 border-t border-line pt-5">
                  <div>
                    <dt className="kicker">Posts</dt>
                    <dd className="num-sm mt-1.5 text-ink">{counts[selected] ?? 0}</dd>
                  </div>
                  <div>
                    <dt className="kicker">Total likes</dt>
                    <dd className="num-sm mt-1.5 text-ink">{compact(countryLikes)}</dd>
                  </div>
                  <div>
                    <dt className="kicker">Top post</dt>
                    <dd className="num-sm mt-1.5 text-ink">{compact(countryTopLikes)}</dd>
                  </div>
                </dl>
              </div>

              <div className="relative min-h-[280px] border-t border-line lg:min-h-[340px] lg:border-l lg:border-t-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={ART.countryPortrait}
                  alt=""
                  aria-hidden="true"
                  loading="lazy"
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(247,242,233,0.34)_0%,rgba(247,242,233,0.08)_54%,rgba(3,5,8,0.14)_100%)]"
                />
                <div className="absolute inset-0 flex items-center justify-center p-5">
                  <div className="rounded-[18px] border border-black/10 bg-[#f7f2e9]/82 px-5 py-4 text-center backdrop-blur-[2px]">
                    <p className="font-mono text-[9px] uppercase tracking-[0.24em] text-[#55606a]">
                      Country file
                    </p>
                    <p className="mt-2 text-4xl font-semibold tracking-[-0.03em] text-[#0b0e12]">
                      {selected}
                    </p>
                    <p className="mt-1 text-xs font-medium text-[#4b5660]">
                      {COUNTRY_NAMES[selected as CountryCode] ?? selected}
                    </p>
                    <p className="mt-3 font-mono text-[10px] uppercase tracking-[0.12em] text-[#55606a]">
                      {counts[selected] ?? 0} posts · {compact(countryLikes)} likes
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {filtered.length === 0 ? (
            <EmptyState message="No posts from this country match your search." />
          ) : (
            <TweetGrid
              tweets={filtered}
              resetKey={`country:${selected}:${sort}:${deferredQuery}`}
            />
          )}
        </div>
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
    <div className="grid gap-5 md:grid-cols-2">
      {codes.map((code, index) => {
        const local = tweets
          .filter((t) => t.country_code === code)
          .sort((a, b) => b.metrics.likes - a.metrics.likes);
        const top = local.slice(0, 3);
        const likes = local.reduce((s, t) => s + t.metrics.likes, 0);
        const trends = [...new Set(local.flatMap((t) => t.topics ?? []))].slice(0, 4);

        return (
          <article
            key={code}
            className="card card-accent card-lift flex flex-col p-6 animate-rise"
            style={
              {
                "--acc-rgb": index % 2 === 0 ? "22, 141, 229" : "45, 212, 191",
                animationDelay: `${Math.min(index, 8) * 70}ms`,
              } as CSSProperties
            }
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-mono text-[9px] uppercase tracking-[0.22em] text-muted">
                  {code} · #{String(index + 1).padStart(2, "0")}
                </p>
                <h3 className="mt-2 text-[22px] font-semibold leading-tight tracking-[-0.025em] text-ink">
                  {COUNTRY_NAMES[code]}
                </h3>
              </div>
              <div className="text-right">
                <p className="kicker">Posts</p>
                <p className="num-lg mt-1 text-ink">{local.length}</p>
              </div>
            </div>

            <dl className="mt-5 grid grid-cols-2 gap-3 border-y border-line py-3">
              <div>
                <dt className="kicker">Total likes</dt>
                <dd className="num-lg mt-1.5 text-ink">{compact(likes)}</dd>
              </div>
              <div className="text-right">
                <dt className="kicker">Top post</dt>
                <dd className="num-lg mt-1.5 text-ink">
                  {compact(local[0]?.metrics.likes ?? 0)}
                </dd>
              </div>
            </dl>

            <ol className="mt-4 space-y-3">
              {top.map((t, i) => (
                <li key={t.id} className="flex items-start gap-3">
                  <span className="mt-0.5 w-5 shrink-0 font-mono text-[10px] tabular-nums text-muted">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div className="min-w-0">
                    <p className="line-clamp-2 text-xs leading-relaxed text-ink">{t.text}</p>
                    <p className="mt-1 font-mono text-[10px] tabular-nums text-muted">
                      {t.author.handle} · {compact(t.metrics.likes)} likes
                    </p>
                  </div>
                </li>
              ))}
            </ol>

            <div className="mt-4 flex flex-wrap gap-1.5">
              {trends.map((topic) => (
                <span
                  key={topic}
                  className="rounded-full border border-line px-2.5 py-1 font-mono text-[10px] text-muted"
                >
                  {topic}
                </span>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onSelect(code)}
              className="mt-auto self-start pt-5 font-mono text-[11px] text-blue underline-offset-4 transition-colors hover:text-blue-hover hover:underline"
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
