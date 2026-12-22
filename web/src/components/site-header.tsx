import type { WrappedMeta } from "@/lib/types";
import { ART } from "@/lib/assets";
import { compact, full, longDate, monthLabel } from "@/lib/format";
import { ArtBanner } from "./art-banner";
import { CountUp } from "./count-up";
import { ThemeToggle } from "./theme-toggle";

export function SiteHeader({
  meta,
  peak,
  isSample,
}: {
  meta: WrappedMeta;
  peak: number;
  isSample: boolean;
}) {
  const mostViral = meta.most_viral_month
    ? monthLabel(meta.most_viral_month).split(" ")[0]
    : "—";

  const stats: {
    label: string;
    value: number | string;
    format?: "compact" | "full" | "plain";
  }[] = [
    { label: "Posts analyzed", value: meta.total_tweets_analyzed, format: "full" },
    { label: "Countries", value: meta.countries_covered, format: "plain" },
    { label: "Peak single-post likes", value: peak, format: "compact" },
    { label: "Most viral month", value: mostViral },
  ];

  return (
    <header className="relative">
      <ArtBanner
        art={ART.intro}
        scrim="hero"
        loading="eager"
        fit="hero"
        position="42% 50%"
        className="border-b border-line bg-canvas"
      >
        <div className="mx-auto max-w-[1240px] px-4 pb-14 pt-5 sm:px-8 sm:pt-8 lg:px-12 lg:pb-16 lg:pt-14">
          <div className="flex items-center justify-between gap-3 pb-10 sm:pb-14">
            <div className="flex items-center gap-3">
              {/* Light theme uses the dark emblem; dark theme uses the light one. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo-mark-light.png"
                alt="Twitter Wrapped"
                width={44}
                height={44}
                className="block h-11 w-11 object-contain dark:hidden"
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo-mark.png"
                alt="Twitter Wrapped"
                width={44}
                height={44}
                className="hidden h-11 w-11 object-contain dark:block"
              />
              <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-muted">
                Twitter Wrapped
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {isSample && (
                <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-amber-700 dark:text-amber-300">
                  Sample data
                </span>
              )}
              <ThemeToggle />
            </div>
          </div>

          <div className="grid gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)] lg:items-end lg:gap-14">
            <div className="animate-rise">
              <p className="flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.22em] text-muted">
                <span className="h-1.5 w-1.5 rounded-full bg-blue" aria-hidden="true" />
                Year in review · MMXXVI
              </p>

              <h1 className="h-display mt-5 text-ink">
                Twitter
                <br />
                Wrapped <span className="text-blue">2026</span>
              </h1>

              <p className="mt-6 max-w-xl text-[15px] leading-relaxed text-muted sm:text-base">
                {isSample
                  ? "A layout preview built from fictional posts. Real pipeline, placeholder numbers."
                  : "The year on X, measured. Every post is real, every number was counted, and nobody paid for a license to say it."}
              </p>

              <p className="mt-5 font-mono text-[10px] uppercase leading-relaxed tracking-[0.16em] text-muted">
                {full(meta.total_tweets_analyzed)} posts · {meta.countries_covered}{" "}
                countries · generated{" "}
                <span className="whitespace-nowrap">{longDate(meta.generated_at)}</span>
              </p>
            </div>

            <dl className="hero-metrics grid animate-rise grid-cols-2 gap-x-6 gap-y-8 rounded-[20px] p-6 sm:p-7 lg:gap-y-7">
              {stats.map((s, i) => (
                <div
                  key={s.label}
                  className={`animate-rise ${i % 2 === 1 ? "border-l border-line pl-6" : ""}`}
                  style={{ animationDelay: `${120 + i * 70}ms` }}
                >
                  <dt className="min-h-[30px] font-mono text-[10px] uppercase tracking-[0.2em] text-muted sm:min-h-0">
                    {s.label}
                  </dt>
                  <dd className="num-xl mt-2 text-ink">
                    {typeof s.value === "number" ? (
                      <CountUp value={s.value} format={s.format ?? "plain"} />
                    ) : (
                      s.value
                    )}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </ArtBanner>
    </header>
  );
}
