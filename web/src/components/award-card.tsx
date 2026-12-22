"use client";

import { useState } from "react";
import type { CSSProperties } from "react";
import type { Tweet } from "@/lib/types";
import { COUNTRY_SHORT } from "@/lib/types";
import { compact, formatRatio, ratioOf, replyMultiple } from "@/lib/format";
import { MediaGrid } from "@/components/media-grid";
import { IconHeart, IconRepost, IconReply } from "@/components/twitter-icons";

export function AwardCard({
  awardLabel,
  awardBlurb,
  index,
  tweet,
  accentRgb = "22, 141, 229",
  kicker,
}: {
  awardLabel: string;
  awardBlurb?: string;
  index: number;
  tweet: Tweet;
  accentRgb?: string;
  kicker?: string;
}) {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const ratio = replyMultiple(tweet) ?? ratioOf(tweet);
  const displayText =
    tweet.media_urls.length > 0 || tweet.quoted_tweet
      ? tweet.text.replace(/\s*https:\/\/t\.co\/\w+/g, "").trim()
      : tweet.text;

  return (
    <article
      className="card card-accent card-lift group flex flex-col p-5"
      style={{ "--acc-rgb": accentRgb } as CSSProperties}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-mono text-[9px] uppercase tracking-[0.22em] text-muted">
            {kicker ?? `Award ${String(index + 1).padStart(2, "0")}`}
          </p>
          <h3 className="mt-2 text-[17px] font-semibold leading-tight tracking-[-0.02em] text-ink">
            {awardLabel}
          </h3>
          {awardBlurb && (
            <p className="mt-1.5 text-xs leading-relaxed text-muted">{awardBlurb}</p>
          )}
        </div>
        <span
          aria-hidden="true"
          className="mt-1 h-2 w-2 shrink-0 rounded-full"
          style={{
            backgroundColor: `rgb(${accentRgb})`,
            boxShadow: `0 0 18px rgba(${accentRgb}, 0.65)`,
          }}
        />
      </div>

      <div className="mt-5 flex items-center gap-3">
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
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#168DE5] font-mono text-xs font-bold text-white"
          >
            {(tweet.author.name || tweet.author.handle).charAt(0).toUpperCase()}
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold leading-tight text-ink">{tweet.author.name}</p>
          <p className="mt-0.5 truncate font-mono text-[11px] text-muted">
            {tweet.author.handle} · {tweet.country_code ? COUNTRY_SHORT[tweet.country_code] : "—"}
          </p>
        </div>
      </div>

      {displayText && (
        <p className="mt-4 line-clamp-5 text-[14px] leading-relaxed text-ink">{displayText}</p>
      )}

      {tweet.media_urls.length > 0 && (
        <MediaGrid urls={tweet.media_urls} />
      )}

      {tweet.quoted_tweet && (
        <div className="mt-4 rounded-[14px] border border-line bg-surface-2 p-3">
          <p className="truncate font-mono text-[10px] text-muted">
            {tweet.quoted_tweet.author.name} · {tweet.quoted_tweet.author.handle}
          </p>
          <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-ink">
            {tweet.quoted_tweet.text}
          </p>
        </div>
      )}

      <div className="mt-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line pt-4">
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
        <div className="flex items-center gap-1.5">
          <span className="kicker">Ratio</span>
          <span className="num-sm text-ink">{formatRatio(ratio)}</span>
        </div>
      </div>

      {tweet.ratio_reply && (
        <div className="mt-4 rounded-r-[10px] border-l-2 border-l-red-500 bg-[rgba(239,68,68,0.06)] py-2 pl-3 pr-2">
          <p className="kicker">
            Top reply · {compact(tweet.ratio_reply.likes)} likes · unedited
          </p>
          <p className="mt-1.5 line-clamp-3 text-xs leading-relaxed text-ink">
            {tweet.ratio_reply.text}
          </p>
        </div>
      )}

      {tweet.editorial_roast && (
        <div className="mt-4 rounded-r-[10px] border-l-2 border-l-line-strong py-1 pl-3">
          <p className="kicker">Editorial roast</p>
          <p className="mt-1.5 line-clamp-4 text-xs leading-relaxed text-ink">
            {tweet.editorial_roast}
          </p>
        </div>
      )}

      {tweet.url ? (
        <a
          href={tweet.url}
          target="_blank"
          rel="noopener noreferrer"
          className="pt-4 font-mono text-[11px] text-blue underline-offset-4 transition-colors hover:text-blue-hover hover:underline"
        >
          Source on X ↗
        </a>
      ) : (
        <span
          className="pt-4 font-mono text-[11px] text-muted"
          title="Fictional sample post — no real source on X"
        >
          Sample post · no source
        </span>
      )}
    </article>
  );
}
