"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import type { SectionKey, SortKey, Wrapped, WrappedMeta } from "@/lib/types";
import { MONTHS_2026, monthCounts } from "@/lib/data";
import { ART } from "@/lib/assets";
import { full, longDate } from "@/lib/format";
import { ArtBanner } from "./art-banner";
import { ThemeArt } from "./theme-art";
import { SiteHeader } from "./site-header";
import { SectionNav } from "./section-nav";
import { SectionAwards } from "./section-awards";
import { SectionCountries } from "./section-countries";
import { SectionMonthly } from "./section-monthly";
import { SectionRatios } from "./section-ratios";

const SectionStats = dynamic(
  () => import("./section-stats").then((m) => m.SectionStats),
  {
    ssr: false,
    loading: () => (
      <div className="py-24 text-center">
        <p className="kicker text-blue">Loading figures</p>
        <p className="mt-3 font-mono text-xs text-muted">Drawing the year in charts…</p>
      </div>
    ),
  },
);

function busiestMonth(data: Wrapped): string {
  const counts = monthCounts(data.tweets);
  return MONTHS_2026.reduce(
    (best, m) => ((counts[m] ?? 0) >= (counts[best] ?? 0) ? m : best),
    MONTHS_2026[0],
  );
}

export function WrappedApp({
  meta,
  peak,
  isSample,
}: {
  meta: WrappedMeta;
  peak: number;
  isSample: boolean;
}) {
  const [data, setData] = useState<Wrapped | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [section, setSection] = useState<SectionKey>("awards");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("likes");
  const [country, setCountry] = useState("all");
  const [month, setMonth] = useState(() => meta.most_viral_month ?? MONTHS_2026[0]);

  useEffect(() => {
    let cancelled = false;
    fetch("/data/wrapped.json")
      .then((res) => {
        if (!res.ok) throw new Error(`Archive request failed: ${res.status}`);
        return res.json() as Promise<Wrapped>;
      })
      .then((archive) => {
        if (cancelled) return;
        setData(archive);
        setMonth(busiestMonth(archive));
      })
      .catch(() => {
        if (!cancelled) setLoadFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function changeSection(key: SectionKey) {
    setSection(key);
    // Bring the sticky section bar to the top of the viewport instead of the
    // very top of the page. Once it is already stuck, this is a no-op.
    const nav = document.getElementById("section-nav");
    if (nav) {
      const top = nav.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top, behavior: "auto" });
    }
  }

  return (
    <div id="top" className="flex min-h-screen flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-blue focus:px-4 focus:py-2 focus:text-sm focus:text-white"
      >
        Skip to content
      </a>

      <SiteHeader meta={meta} peak={peak} isSample={isSample} />
      <SectionNav active={section} onChange={changeSection} />

      <main
        id="main"
        aria-busy={data === null && !loadFailed}
        className="mx-auto w-full max-w-[1240px] flex-1 px-4 pb-24 pt-10 sm:px-8 sm:pt-14 lg:px-12"
      >
        {data === null ? (
          <ArchiveLoading failed={loadFailed} total={meta.total_tweets_analyzed} />
        ) : (
          <div key={section} className="animate-fade">
            {section === "awards" && (
              <SectionAwards
                tweets={data.tweets}
                query={query}
                onQuery={setQuery}
                sort={sort}
                onSort={setSort}
              />
            )}

            {section === "countries" && (
              <SectionCountries
                tweets={data.tweets}
                recaps={data.country_recaps ?? []}
                query={query}
                onQuery={setQuery}
                sort={sort}
                onSort={setSort}
                selected={country}
                onSelect={setCountry}
              />
            )}

            {section === "monthly" && (
              <SectionMonthly
                tweets={data.tweets}
                summaries={data.monthly_summaries ?? []}
                query={query}
                onQuery={setQuery}
                sort={sort}
                onSort={setSort}
                month={month}
                onMonth={setMonth}
              />
            )}

            {section === "ratios" && (
              <SectionRatios tweets={data.tweets} query={query} onQuery={setQuery} />
            )}

            {section === "stats" && <SectionStats data={data} />}
          </div>
        )}
      </main>

      <footer>
        {/* Full-bleed closing scene. The artwork is a torn-paper frame around an
            empty centre, so the sign-off is painted directly into that hollow at
            every width instead of sitting below a separate picture band. */}
        <div className="relative isolate min-h-[420px] overflow-hidden md:h-[clamp(320px,30vw,430px)]">
          <div className="band-fade absolute inset-0">
            <ThemeArt art={ART.closing} position="50% 50%" />
          </div>
          <div
            aria-hidden="true"
            className="closing-scrim pointer-events-none absolute inset-0"
          />

          <div className="closing-copy relative px-4 py-14 sm:px-8 md:absolute md:px-0 md:py-0">
            <div className="w-full max-w-[34rem]">
              <p className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted">
                End of the feed · MMXXVI
              </p>
              <p className="mt-4 max-w-xl text-[clamp(2rem,4vw,3.4rem)] font-semibold leading-[0.98] tracking-[-0.04em] text-ink">
                The year, counted.
              </p>
              <p className="mt-4 max-w-md text-sm leading-relaxed text-muted">
                {full(meta.total_tweets_analyzed)} posts · {meta.countries_covered} countries ·
                generated {longDate(meta.generated_at)}.
              </p>
              <a
                href="#top"
                className="mt-7 inline-flex items-center gap-2 self-start rounded-full border border-line-strong px-4 py-2 font-mono text-[10px] uppercase tracking-[0.16em] text-ink transition-colors hover:border-blue/60 hover:text-blue"
              >
                Back to the cover <span aria-hidden="true">↑</span>
              </a>
            </div>
          </div>
        </div>

        <div className="border-t border-line">
          <div className="mx-auto flex max-w-[1240px] flex-col gap-4 px-4 py-10 sm:flex-row sm:items-end sm:justify-between sm:px-8 lg:px-12">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
                Twitter Wrapped · MMXXVI
              </p>
              <p className="mt-2 font-mono text-[11px] tabular-nums text-muted">
                {isSample ? "Sample dataset (fictional posts)" : "Generated"}{" "}
                {longDate(meta.generated_at)} · {meta.total_tweets_analyzed} posts archived
              </p>
            </div>
            <p className="max-w-md font-mono text-[10px] leading-relaxed text-muted sm:text-right">
              Scraped from X via Lobstr v2 · ratio = (replies + quotes) / likes · hall ratio = top reply
              likes / post likes
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}

function ArchiveLoading({ failed, total }: { failed: boolean; total: number }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="card flex min-h-[300px] flex-col items-center justify-center rounded-[18px] p-8 text-center"
    >
      <p className="kicker text-blue">{failed ? "Archive unavailable" : "Loading the archive"}</p>
      <p className="mt-3 max-w-sm font-mono text-xs leading-relaxed text-muted">
        {failed
          ? "The archive data could not be loaded. Check your connection and reload the page."
          : `Reading ${full(total)} curated posts…`}
      </p>
    </div>
  );
}
