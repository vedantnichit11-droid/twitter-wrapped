"use client";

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
import { compact, full, monthLabel } from "@/lib/format";

const tooltipStyle = {
  background: "#171717",
  border: "1px solid #171717",
  borderRadius: 4,
  color: "#FAFAFA",
  fontSize: 11,
  padding: "6px 8px",
};

export function SectionStats({ data }: { data: Wrapped }) {
  const peak = data.tweets.reduce((max, t) => Math.max(max, t.metrics.likes), 0);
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

  const kpis = [
    { label: "Total tweets analyzed", value: full(data.meta.total_tweets_analyzed) },
    { label: "Countries covered", value: String(data.meta.countries_covered) },
    { label: "Most viral month", value: monthLabel(mostViralMonth).split(" ")[0] },
    { label: "Peak single-post likes", value: compact(peak) },
  ];

  return (
    <section aria-labelledby="stats-heading" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="stats-heading" className="text-xl font-semibold tracking-tight sm:text-2xl">
            Statistics
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-neutral-600 dark:text-neutral-400">
            The year in aggregate. Curated posts are charted; the analyzed count covers the full
            scrape.
          </p>
        </div>
        <span className="font-mono text-[11px] text-neutral-500">2026 · static snapshot</span>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {kpis.map((k) => (
          <div
            key={k.label}
            className="rounded-md border border-[#E5E5E5] bg-white p-4 dark:border-[#262626] dark:bg-[#121212]"
          >
            <p className="font-mono text-[9px] uppercase tracking-wider text-neutral-500">
              {k.label}
            </p>
            <p className="mt-1.5 font-mono text-xl tabular-nums tracking-tight text-neutral-900 dark:text-neutral-100">
              {k.value}
            </p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <ChartCard title="Monthly volume" caption="curated posts per month" wide>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={volume} margin={{ top: 4, right: 4, left: -24, bottom: 0 }}>
              <CartesianGrid stroke="currentColor" strokeOpacity={0.12} vertical={false} />
              <XAxis
                dataKey="month"
                tick={{ fill: "currentColor", fontSize: 10 }}
                tickLine={false}
                axisLine={{ stroke: "currentColor", strokeOpacity: 0.2 }}
              />
              <YAxis
                tick={{ fill: "currentColor", fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                allowDecimals={false}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                cursor={{ fill: "currentColor", fillOpacity: 0.06 }}
                formatter={(value) => [compact(Number(value)), "posts"]}
              />
              <Bar dataKey="posts" fill="currentColor" radius={[2, 2, 0, 0]} maxBarSize={26} />
            </BarChart>
          </ResponsiveContainer>
        </ChartCard>

        <ChartCard title="Engagement spikes" caption="total likes per month" wide>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={engagement} margin={{ top: 4, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid stroke="currentColor" strokeOpacity={0.12} vertical={false} />
              <XAxis
                dataKey="month"
                tick={{ fill: "currentColor", fontSize: 10 }}
                tickLine={false}
                axisLine={{ stroke: "currentColor", strokeOpacity: 0.2 }}
              />
              <YAxis
                tick={{ fill: "currentColor", fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                tickFormatter={(value: number) => compact(value)}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                cursor={{ stroke: "currentColor", strokeOpacity: 0.25 }}
                formatter={(value) => [compact(Number(value)), "likes"]}
              />
              <Line
                type="monotone"
                dataKey="likes"
                stroke="currentColor"
                strokeWidth={1.5}
                dot={false}
                activeDot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </ChartCard>

        <div className="lg:col-span-2">
          <ChartCard title="Top discussed topics" caption="distinct posts per topic" tall>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topics} layout="vertical" margin={{ top: 4, right: 16, left: 8, bottom: 0 }}>
                <CartesianGrid stroke="currentColor" strokeOpacity={0.12} horizontal={false} />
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
                  cursor={{ fill: "currentColor", fillOpacity: 0.06 }}
                  formatter={(value) => [compact(Number(value)), "posts"]}
                />
                <Bar dataKey="count" fill="currentColor" radius={[0, 2, 2, 0]} maxBarSize={14} />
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
}: {
  title: string;
  caption: string;
  children: React.ReactNode;
  wide?: boolean;
  tall?: boolean;
}) {
  return (
    <div className="rounded-md border border-[#E5E5E5] bg-white p-4 dark:border-[#262626] dark:bg-[#121212]">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold tracking-tight">{title}</h3>
        <span className="font-mono text-[9px] uppercase tracking-wider text-neutral-500">
          {caption}
        </span>
      </div>
      <div
        className={`mt-4 text-neutral-900 dark:text-neutral-100 ${tall ? "h-[280px]" : "h-[220px]"} ${
          wide ? "" : ""
        }`}
      >
        {children}
      </div>
    </div>
  );
}
