"use client";

import type { CSSProperties } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Wrapped } from "@/lib/types";
import { MONTH_LABELS } from "@/lib/types";
import { MONTHS_2026, monthlyLikes, monthCounts, topicCounts } from "@/lib/data";
import { compact, full, longDate, monthLabel } from "@/lib/format";
import { ART } from "@/lib/assets";
import { CountUp } from "./count-up";
import { SectionBanner } from "./section-banner";
import { ThemeArt } from "./theme-art";

const tooltipStyle = {
  background: "#101010",
  border: "1px solid rgba(255,255,255,0.14)",
  borderRadius: 14,
  color: "#F3F4F5",
  fontSize: 11,
  padding: "8px 10px",
  boxShadow: "0 24px 48px -24px rgba(0,0,0,0.9)",
};

const ACCENTS = ["22, 141, 229", "45, 212, 191", "139, 92, 246", "245, 181, 68"];

export function SectionStats({ data }: { data: Wrapped }) {
  const peak = data.tweets.reduce((max, t) => Math.max(max, t.metrics.likes), 0);
  const topTweet = data.tweets.reduce(
    (best, t) => (t.metrics.likes > best.metrics.likes ? t : best),
    data.tweets[0],
  );
  const topText = topTweet.text.replace(/\s*https:\/\/t\.co\/\w+/g, "").trim();
  const counts = monthCounts(data.tweets);
  const volume = MONTHS_2026.map((m, i) => ({
    month: MONTH_LABELS[i],
    posts: counts[m] ?? 0,
  }));
  const engagement = monthlyLikes(data.tweets, MONTHS_2026).map((m, i) => ({
    month: MONTH_LABELS[i],
    likes: m.likes,
  }));
  const topics = topicCounts(data.tweets).slice(0, 8);
  const mostViralMonth = data.meta.most_viral_month ?? "—";

  const kpis: { label: string; value: number | string; format?: "compact" | "full" | "plain" }[] = [
    { label: "Total tweets analyzed", value: data.meta.total_tweets_analyzed, format: "full" },
    { label: "Countries covered", value: data.meta.countries_covered, format: "plain" },
    { label: "Most viral month", value: monthLabel(mostViralMonth).split(" ")[0] },
    { label: "Peak single-post likes", value: peak, format: "compact" },
  ];

  return (
    <section aria-labelledby="stats-heading" className="space-y-10">
      <SectionBanner
        index="05"
        kicker="The numbers"
        title="Statistics"
        description="The year in aggregate. Curated posts are charted; the analyzed count covers the full scrape."
        meta={<>2026 · static snapshot</>}
        headingId="stats-heading"
        art={ART.statistics}
        className="animate-rise"
      />

      <div className="grid overflow-hidden rounded-[24px] border border-line bg-canvas lg:grid-cols-[minmax(0,0.62fr)_minmax(0,1.38fr)]">
        <div className="relative isolate aspect-[4/5]">
          <ThemeArt art={ART.viral} position="50% 46%" />
          <div className="absolute inset-0 flex items-center justify-center p-6">
            <div
              className="rounded-[22px] border border-line px-7 py-6 text-center"
              style={{ background: "color-mix(in srgb, var(--canvas) 84%, transparent)" }}
            >
              <p className="font-mono text-[9px] uppercase tracking-[0.24em] text-muted">
                Peak single-post likes
              </p>
              <p className="mt-2 text-[clamp(2.8rem,5vw,4.4rem)] font-semibold leading-none tracking-[-0.05em] text-ink">
                {compact(peak)}
              </p>
              <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                {full(peak)} likes · one post
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-col justify-center p-6 sm:p-8 lg:p-10">
          <p className="kicker text-blue">The peak</p>
          <h3 className="mt-3 max-w-lg text-2xl font-semibold tracking-[-0.03em] text-ink sm:text-[28px]">
            The post that broke the scale.
          </h3>
          <p className="mt-4 max-w-xl text-[15px] leading-relaxed text-muted">
            {topText || "No text — just the image everyone shared."}
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-4">
            <div>
              <p className="text-sm font-semibold text-ink">{topTweet.author.name}</p>
              <p className="mt-0.5 font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                {topTweet.author.handle} · {longDate(topTweet.created_at)}
              </p>
            </div>
            {topTweet.url && (
              <a
                href={topTweet.url}
                target="_blank"
                rel="noopener noreferrer"
                className="ml-auto font-mono text-[11px] text-blue underline-offset-4 transition-colors hover:text-ink hover:underline"
              >
                Source on X ↗
              </a>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {kpis.map((k, i) => (
          <div
            key={k.label}
            className="card card-accent card-lift animate-rise p-5"
            style={{ "--acc-rgb": ACCENTS[i], animationDelay: `${i * 70}ms` } as CSSProperties}
          >
            <p className="kicker">{k.label}</p>
            <p className="num-xl mt-4 text-ink">
              {typeof k.value === "number" ? (
                <CountUp value={k.value} format={k.format ?? "plain"} />
              ) : (
                k.value
              )}
            </p>
          </div>
        ))}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <ChartCard
          title="Monthly volume"
          caption="curated posts per month"
          wide
          accent="22, 141, 229"
          delay={0}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={volume} margin={{ top: 8, right: 4, left: -24, bottom: 0 }}>
              <CartesianGrid stroke="currentColor" strokeOpacity={0.08} vertical={false} />
              <XAxis
                dataKey="month"
                tick={{ fill: "currentColor", fontSize: 10 }}
                tickLine={false}
                axisLine={{ stroke: "currentColor", strokeOpacity: 0.16 }}
              />
              <YAxis
                tick={{ fill: "currentColor", fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                cursor={{ fill: "currentColor", fillOpacity: 0.05 }}
                formatter={(value) => [compact(Number(value)), "posts"]}
              />
              <Bar dataKey="posts" fill="#168DE5" radius={[4, 4, 0, 0]} maxBarSize={24} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard
          title="Engagement spikes"
          caption="total likes per month"
          wide
          accent="45, 212, 191"
          delay={80}
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={engagement} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid stroke="currentColor" strokeOpacity={0.08} vertical={false} />
              <XAxis
                dataKey="month"
                tick={{ fill: "currentColor", fontSize: 10 }}
                tickLine={false}
                axisLine={{ stroke: "currentColor", strokeOpacity: 0.16 }}
              />
              <YAxis
                tick={{ fill: "currentColor", fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(value: number) => compact(value)}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                cursor={{ stroke: "currentColor", strokeOpacity: 0.2 }}
                formatter={(value) => [compact(Number(value)), "likes"]}
              />
              <Line
                type="monotone"
                dataKey="likes"
                stroke="#2DD4BF"
                strokeWidth={2}
                dot={false}
                activeDot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <div className="lg:col-span-2">
          <ChartCard
            title="Top discussed topics"
            caption="distinct posts per topic"
            tall
            accent="139, 92, 246"
            delay={160}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topics}
                layout="vertical"
                margin={{ top: 4, right: 16, left: 8, bottom: 0 }}
              >
                <CartesianGrid stroke="currentColor" strokeOpacity={0.08} horizontal={false} />
                <XAxis type="number" hide allowDecimals={false} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={150}
                  tick={{ fill: "currentColor", fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={(value: string) =>
                    value.length > 22 ? `${value.slice(0, 21)}…` : value
                  }
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  cursor={{ fill: "currentColor", fillOpacity: 0.05 }}
                  formatter={(value) => [compact(Number(value)), "posts"]}
                />
                <Bar dataKey="count" fill="#8B5CF6" radius={[0, 3, 3, 0]} maxBarSize={14} />
              </BarChart>
            </ResponsiveContainer>
          </ChartCard>
        </div>
      </div>
    </section>
  );
}

function ChartCard({
  title,
  caption,
  children,
  wide = false,
  tall = false,
  accent = "22, 141, 229",
  delay = 0,
}: {
  title: string;
  caption: string;
  children: React.ReactNode;
  wide?: boolean;
  tall?: boolean;
  accent?: string;
  delay?: number;
}) {
  return (
    <div
      className="card card-accent animate-rise p-5 sm:p-6"
      style={{ "--acc-rgb": accent, animationDelay: `${delay}ms` } as CSSProperties}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{title}</h3>
        <span className="kicker">{caption}</span>
      </div>
      <div
        className={`mt-6 text-ink ${wide ? "h-[230px]" : ""} ${tall ? "h-[320px]" : ""}`}
      >
        {children}
      </div>
    </div>
  );
}
