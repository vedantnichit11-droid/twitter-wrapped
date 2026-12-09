"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import type { SectionKey, SortKey, Wrapped } from "@/lib/types";
import { MONTHS_2026, monthCounts } from "@/lib/data";
import { longDate } from "@/lib/format";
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
      <div className="py-12 text-center font-mono text-xs text-neutral-500">
        Loading charts…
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

export function WrappedApp({ data, isSample }: { data: Wrapped; isSample: boolean }) {
  const [section, setSection] = useState<SectionKey>("awards");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortKey>("likes");
  const [country, setCountry] = useState("all");
  const [month, setMonth] = useState(() => busiestMonth(data));

  function changeSection(key: SectionKey) {
    setSection(key);
    window.scrollTo({ top: 0, behavior: "auto" });
  }

  return (
    <div className="min-h-screen">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-md focus:bg-neutral-900 focus:px-3 focus:py-2 focus:text-sm focus:text-white"
      >
        Skip to content
      </a>

      <SiteHeader data={data} isSample={isSample} />
      <SectionNav active={section} onChange={changeSection} />

      <main id="main" className="mx-auto max-w-[1280px] px-4 pb-16 pt-6 sm:px-6">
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
      </main>

      <footer className="border-t border-[#E5E5E5] dark:border-[#262626]">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-2 px-4 py-6 font-mono text-[10px] text-neutral-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>
            Internet Wrapped 2026 · {isSample ? "sample dataset (fictional posts)" : "generated"}{" "}
            {longDate(data.meta.generated_at)}
          </p>
          <p>
            Scraped from X via Lobstr v2 · ratio = (replies + quotes) / likes · hall ratio = top
            reply likes / post likes
          </p>
        </div>
      </footer>
    </div>
  );
}
