"use client";

import { useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { Tweet } from "@/lib/types";
import { AWARD_SHORT, COUNTRY_SHORT } from "@/lib/types";
import {
  compact,
  formatRatio,
  longDate,
  monogram,
  ratioOf,
  replyMultiple,
  shortDate,
} from "@/lib/format";
import { MediaGrid } from "@/components/media-grid";
import { IconHeart, IconRepost, IconReply } from "@/components/twitter-icons";

export function TweetCard({
  tweet,
  awardKey,
  rank,
  variant = "default",
}: {
  tweet: Tweet;
  awardKey?: string;
  rank?: number;
  variant?: "default" | "shame";
}) {
  const cardRef = useRef<HTMLElement>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);

  const ratio = ratioOf(tweet);
  const multiple = replyMultiple(tweet);
  const country = tweet.country_code
    ? `${COUNTRY_SHORT[tweet.country_code]} · ${tweet.country_confidence}`
    : "Country unassigned";
  const award = awardKey ?? tweet.award_tags?.[0];
  const isShame = variant === "shame";
  const topics = tweet.topics ?? [];
  const displayText =
    tweet.media_urls.length > 0 || tweet.quoted_tweet
      ? tweet.text.replace(/\s*https:\/\/t\.co\/\w+/g, "").trim()
      : tweet.text;

  async function share() {
    const node = cardRef.current;
    if (!node || sharing) return;
    setSharing(true);
    setShareError(null);
    try {
      // Loaded on demand: the export library is never part of the first paint.
      const { toPng } = await import("html-to-image");
      const dark = document.documentElement.classList.contains("dark");
      const dataUrl = await toPng(node, {
        pixelRatio: 2,
        cacheBust: true,
        backgroundColor: dark ? "#101010" : "#FFFFFF",
        filter: (n) =>
          !(n instanceof HTMLElement && n.dataset.noExport === "true"),
      });
      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = `${tweet.author.handle.replace(/^@/, "")}-${tweet.id}.png`;
      a.click();
    } catch {
      setShareError("Export failed. Try again.");
    } finally {
      setSharing(false);
    }
  }

  return (
    <article
      ref={cardRef}
      className={`card card-accent card-lift flex w-full flex-col p-4 ${
        isShame ? "border-l-2 border-l-red-500/80" : ""
      }`}
      style={
        { "--acc-rgb": isShame ? "239, 68, 68" : "22, 141, 229" } as CSSProperties
      }
    >
      <div className="flex items-start gap-2.5">
        {tweet.author.avatar_url && !avatarFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={tweet.author.avatar_url}
            alt=""
            width={36}
            height={36}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setAvatarFailed(true)}
            className="h-9 w-9 shrink-0 rounded-full border border-line object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[linear-gradient(150deg,#2aa4f4,#0f6fb8)] font-mono text-xs font-bold text-white"
          >
            {monogram(tweet.author.name, tweet.author.handle)}
          </span>
        )}

        <div className="flex min-w-0 flex-1 items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight text-ink">
              {tweet.author.name}
            </p>
            <p className="mt-0.5 truncate font-mono text-[10px] uppercase tracking-[0.1em] text-muted">
              {tweet.author.handle} · {shortDate(tweet.created_at)}
            </p>
          </div>

          {isShame ? (
            <span className="shrink-0 rounded-full border border-red-500/30 bg-red-500/10 px-2 py-0.5 font-mono text-[9px] tabular-nums text-red-500 dark:text-red-400">
              RATIO {formatRatio(multiple ?? ratio)}
            </span>
          ) : award ? (
            <span className="shrink-0 rounded-full bg-[#168DE5] px-2 py-0.5 font-mono text-[9px] tracking-[0.1em] text-white">
              {AWARD_SHORT[award] ?? award.replace(/_/g, " ").toUpperCase()}
            </span>
          ) : typeof rank === "number" ? (
            <span className="shrink-0 rounded-full border border-line px-2 py-0.5 font-mono text-[9px] tabular-nums text-muted">
              #{String(rank).padStart(2, "0")}
            </span>
          ) : null}
        </div>
      </div>

      {tweet.in_reply_to && (
        <div className="mt-2.5 rounded-[12px] border border-line bg-surface-2 px-2.5 py-2">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-mono text-[10px] text-muted">
              Replying to{" "}
              <span className="font-medium text-ink">{tweet.in_reply_to.handle}</span>
            </span>
            <a
              href={tweet.in_reply_to.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[28px] shrink-0 items-center font-mono text-[9px] text-blue underline-offset-2 transition-colors hover:text-blue-hover hover:underline"
            >
              Parent ↗
            </a>
          </div>
          {tweet.in_reply_to.text && (
            <p className="mt-1 line-clamp-2 whitespace-pre-wrap break-words text-[12px] leading-relaxed text-muted">
              {tweet.in_reply_to.text}
            </p>
          )}
        </div>
      )}

      {displayText && (
        <p className="mt-2.5 line-clamp-4 whitespace-pre-wrap break-words text-[14px] leading-relaxed text-ink">
          {displayText}
        </p>
      )}

      {tweet.media_urls.length > 0 && (
        <MediaGrid urls={tweet.media_urls} />
      )}

      {tweet.quoted_tweet && (
        <div className="mt-2.5 rounded-[12px] border border-line bg-surface-2 p-2.5">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate font-mono text-[9px] text-muted">
              <span className="font-semibold text-ink">{tweet.quoted_tweet.author.name}</span>{" "}
              {tweet.quoted_tweet.author.handle}
            </p>
            <a
              href={tweet.quoted_tweet.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[28px] shrink-0 items-center font-mono text-[9px] text-blue underline-offset-2 transition-colors hover:text-blue-hover hover:underline"
            >
              Quoted ↗
            </a>
          </div>
          <p className="mt-1 line-clamp-3 whitespace-pre-wrap break-words text-[12px] leading-relaxed text-ink">
            {tweet.quoted_tweet.text}
          </p>
          {(tweet.quoted_tweet.media_urls?.length ?? 0) > 0 && (
            <div className="mt-2">
              <MediaGrid urls={tweet.quoted_tweet.media_urls!} isCompact />
            </div>
          )}
        </div>
      )}

      {tweet.ratio_reply && (
        <div className="mt-2.5 rounded-r-[8px] border-l-2 border-l-red-500 bg-[rgba(239,68,68,0.06)] py-1.5 pl-2.5 pr-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted">
              Top reply · unedited
            </span>
            <span className="shrink-0 font-mono text-[9px] tabular-nums text-red-500 dark:text-red-400">
              {compact(tweet.ratio_reply.likes)} likes · {formatRatio(multiple ?? 1)}×
            </span>
          </div>
          <p className="mt-1 line-clamp-4 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-ink">
            {tweet.ratio_reply.text}
          </p>
          <a
            href={tweet.ratio_reply.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 inline-block font-mono text-[9px] text-blue underline-offset-2 transition-colors hover:text-blue-hover hover:underline"
          >
            {tweet.ratio_reply.author.handle} ↗
          </a>
        </div>
      )}

      {tweet.editorial_roast && (
        <div className="mt-2.5 rounded-r-[8px] border-l-2 border-l-line-strong py-0.5 pl-2.5">
          <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted">
            Editorial roast
          </p>
          <p className="mt-1 line-clamp-3 text-[12px] leading-relaxed text-ink">
            {tweet.editorial_roast}
          </p>
        </div>
      )}

      <div className="mt-auto pt-3">
        <div className="flex items-center justify-between gap-3 border-t border-line pt-2.5">
          <div className="flex items-center gap-4">
            {[
              { icon: <IconHeart className="h-[18px] w-[18px]" />, value: compact(tweet.metrics.likes), label: "Likes" },
              { icon: <IconRepost className="h-[18px] w-[18px]" />, value: compact(tweet.metrics.reposts), label: "Reposts" },
              { icon: <IconReply className="h-[18px] w-[18px]" />, value: compact(tweet.metrics.replies), label: "Replies" },
            ].map((s) => (
              <div key={s.label} className="flex items-center gap-2" title={s.label}>
                <span className="text-muted">{s.icon}</span>
                <span className="font-mono text-[13px] tabular-nums text-ink">{s.value}</span>
              </div>
            ))}
          </div>
          {!isShame && (
            <span className="shrink-0 font-mono text-[10px] tabular-nums text-muted">
              ratio {formatRatio(ratio)}
            </span>
          )}
        </div>

        <div className="mt-2 flex items-center justify-between gap-2">
          <p
            className="min-w-0 truncate font-mono text-[10px] uppercase tracking-[0.1em] text-muted"
            title={topics.length > 0 ? topics.join(" · ") : undefined}
          >
            {country}
            {topics.length > 0 ? ` · ${topics.join(" · ")}` : ""}
          </p>
          <div
            className="flex shrink-0 items-center gap-3 font-mono text-[10px] tracking-normal"
            data-no-export="true"
          >
            <button
              type="button"
              onClick={share}
              disabled={sharing}
              className="inline-flex min-h-[32px] items-center text-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-blue disabled:opacity-50"
            >
              {sharing ? "Exporting…" : "Share"}
            </button>
            {tweet.url ? (
              <a
                href={tweet.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[32px] items-center text-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-blue"
                title={longDate(tweet.created_at)}
              >
                Source ↗
              </a>
            ) : (
              <span className="text-muted" title="Fictional sample post — no real source on X">
                Sample
              </span>
            )}
          </div>
        </div>
        {shareError && (
          <p
            className="mt-1.5 text-right font-mono text-[9px] text-red-500 dark:text-red-400"
            aria-live="polite"
          >
            {shareError}
          </p>
        )}
      </div>
    </article>
  );
}
