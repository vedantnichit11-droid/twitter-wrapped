import type { Tweet } from "@/lib/types";
import { COUNTRY_NAMES } from "@/lib/types";
import { ART } from "@/lib/assets";
import { compact, formatRatio, longDate, ratioOf } from "@/lib/format";
import { ThemeArt } from "./theme-art";
import { IconHeart, IconReply, IconRepost } from "./twitter-icons";

/**
 * The Most Viral Tweet gets its own full-width reveal instead of sitting in the
 * award columns. Its portrait artwork is shown at its native 4:5 ratio, never
 * stretched across the wide layout.
 */
export function ViralAward({ tweet, blurb }: { tweet: Tweet; blurb?: string }) {
  const displayText = tweet.text.replace(/\s*https:\/\/t\.co\/\w+/g, "").trim();

  return (
    <article
      aria-labelledby="viral-award-heading"
      className="animate-rise overflow-hidden rounded-[24px] border border-line bg-canvas"
    >
      <div className="grid lg:grid-cols-[minmax(0,1.12fr)_minmax(280px,0.72fr)]">
        <div className="flex flex-col p-6 sm:p-8 lg:p-10">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono text-[10px] tabular-nums tracking-[0.16em] text-blue">
              Award 01
            </span>
            <span className="h-px w-8 bg-blue/50" aria-hidden="true" />
            <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted">
              Most Viral Tweet
            </span>
          </div>

          <h3
            id="viral-award-heading"
            className="mt-4 max-w-lg text-2xl font-semibold tracking-[-0.03em] text-ink sm:text-[30px]"
          >
            {blurb ?? "The post the timeline could not scroll past."}
          </h3>

          <div className="mt-7 flex items-center gap-3">
            {tweet.author.avatar_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={tweet.author.avatar_url}
                alt=""
                width={44}
                height={44}
                loading="lazy"
                referrerPolicy="no-referrer"
                className="h-11 w-11 shrink-0 rounded-full border border-line object-cover"
              />
            ) : (
              <span
                aria-hidden="true"
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-blue font-mono text-sm font-bold text-white"
              >
                {(tweet.author.name || tweet.author.handle).charAt(0).toUpperCase()}
              </span>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">{tweet.author.name}</p>
              <p className="mt-0.5 truncate font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                {tweet.author.handle} · {longDate(tweet.created_at)}
                {tweet.country_code ? ` · ${COUNTRY_NAMES[tweet.country_code]}` : ""}
              </p>
            </div>
          </div>

          <blockquote className="mt-5 border-l-2 border-blue pl-4 text-[clamp(1.2rem,2.4vw,1.85rem)] leading-snug tracking-[-0.025em] text-ink">
            {displayText || "No text — just the image everyone shared."}
          </blockquote>

          <div className="mt-auto flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-line pt-5">
            {[
              { icon: <IconHeart className="h-[18px] w-[18px]" />, value: compact(tweet.metrics.likes), label: "Likes" },
              { icon: <IconRepost className="h-[18px] w-[18px]" />, value: compact(tweet.metrics.reposts), label: "Reposts" },
              { icon: <IconReply className="h-[18px] w-[18px]" />, value: compact(tweet.metrics.replies), label: "Replies" },
            ].map((metric) => (
              <div key={metric.label} className="flex items-center gap-2" title={metric.label}>
                <span className="text-muted">{metric.icon}</span>
                <span className="font-mono text-[13px] tabular-nums text-ink">{metric.value}</span>
              </div>
            ))}
            <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
              Ratio {formatRatio(ratioOf(tweet))}
            </span>
            {tweet.url ? (
              <a
                href={tweet.url}
                target="_blank"
                rel="noopener noreferrer"
                className="ml-auto inline-flex min-h-[32px] items-center font-mono text-[11px] text-blue underline-offset-4 transition-colors hover:text-blue-hover hover:underline"
              >
                Source on X ↗
              </a>
            ) : null}
          </div>
        </div>

        <div className="relative min-h-[360px] border-t border-line sm:min-h-[440px] lg:min-h-full lg:border-l lg:border-t-0">
          <ThemeArt art={ART.viral} position="50% 46%" />
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-[linear-gradient(180deg,rgba(246,243,237,0)_0%,rgba(246,243,237,0)_58%,rgba(246,243,237,0.18)_100%)] dark:bg-[linear-gradient(180deg,rgba(4,6,9,0)_0%,rgba(4,6,9,0)_58%,rgba(4,6,9,0.24)_100%)]"
          />
          <div className="absolute inset-0 flex items-center justify-center p-6">
            <div
              className="rounded-[22px] border border-line px-7 py-6 text-center"
              style={{ background: "color-mix(in srgb, var(--canvas) 86%, transparent)" }}
            >
              <p className="font-mono text-[9px] uppercase tracking-[0.24em] text-muted">
                Peak single-post likes
              </p>
              <p className="num-xl mt-3 text-ink">{compact(tweet.metrics.likes)}</p>
              <p className="mt-2 font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                {tweet.metrics.likes.toLocaleString("en-US")} likes
              </p>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
