"use client";

import { useState } from "react";
import type { Tweet } from "@/lib/types";
import { COUNTRY_SHORT } from "@/lib/types";
import { compact, formatRatio, ratioOf, replyMultiple } from "@/lib/format";

export function AwardCard({
  awardLabel,
  index,
  tweet,
}: {
  awardLabel: string;
  index: number;
  tweet: Tweet;
}) {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const ratio = replyMultiple(tweet) ?? ratioOf(tweet);
  const displayText =
    tweet.media_urls.length > 0 || tweet.quoted_tweet
      ? tweet.text.replace(/\s*https:\/\/t\.co\/\w+/g, "").trim()
      : tweet.text;

  return (
    <article className="flex h-full flex-col rounded-md border border-[#E5E5E5] bg-white p-4 dark:border-[#262626] dark:bg-[#121212]">
      <div className="flex items-start justify-between gap-2 border-b border-[#E5E5E5] pb-2 dark:border-[#262626]">
        <span className="font-mono text-[10px] uppercase tracking-wider text-neutral-500">
          Award {String(index + 1).padStart(2, "0")}
        </span>
        <span className="text-right text-[11px] font-semibold uppercase tracking-tight text-neutral-900 dark:text-neutral-100">
          {awardLabel}
        </span>
      </div>

      <div className="mt-3 flex items-center gap-2.5">
        {tweet.author.avatar_url && !avatarFailed ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={tweet.author.avatar_url}
            alt=""
            width={32}
            height={32}
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setAvatarFailed(true)}
            className="h-8 w-8 shrink-0 rounded-md border border-[#E5E5E5] object-cover dark:border-[#262626]"
          />
        ) : (
          <span
            aria-hidden="true"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-neutral-900 font-mono text-xs font-bold text-white dark:bg-neutral-100 dark:text-neutral-900"
          >
            {(tweet.author.name || tweet.author.handle).charAt(0).toUpperCase()}
          </span>
        )}
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold leading-tight">{tweet.author.name}</p>
          <p className="truncate font-mono text-[11px] text-neutral-500">
            {tweet.author.handle} · {tweet.country_code ? COUNTRY_SHORT[tweet.country_code] : "—"}
          </p>
        </div>
      </div>

      {displayText && (
        <p className="mt-3 line-clamp-4 text-sm leading-relaxed text-neutral-800 dark:text-neutral-200">
          {displayText}
        </p>
      )}

      {tweet.media_urls.length > 0 && (
        <div className="mt-2.5 grid grid-cols-2 gap-2">
          {tweet.media_urls.slice(0, 2).map((src) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              key={src}
              src={src}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              className="aspect-[16/10] w-full rounded-sm border border-[#E5E5E5] object-cover dark:border-[#262626]"
            />
          ))}
        </div>
      )}

      {tweet.quoted_tweet && (
        <div className="mt-2.5 rounded-sm border border-[#E5E5E5] bg-neutral-50 p-2 dark:border-[#262626] dark:bg-neutral-900/50">
          <p className="truncate font-mono text-[10px] text-neutral-500">
            {tweet.quoted_tweet.author.name} · {tweet.quoted_tweet.author.handle}
          </p>
          <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
            {tweet.quoted_tweet.text}
          </p>
        </div>
      )}

      <dl className="mt-3 grid grid-cols-3 gap-2 border-t border-[#E5E5E5] pt-3 dark:border-[#262626]">
        {[
          { label: "Likes", value: compact(tweet.metrics.likes) },
          { label: "Replies", value: compact(tweet.metrics.replies) },
          { label: "Ratio", value: formatRatio(ratio) },
        ].map((s) => (
          <div key={s.label}>
            <dt className="font-mono text-[9px] uppercase tracking-wider text-neutral-500">{s.label}</dt>
            <dd className="font-mono text-sm tabular-nums text-neutral-900 dark:text-neutral-100">
              {s.value}
            </dd>
          </div>
        ))}
      </dl>

      {tweet.ratio_reply && (
        <div className="mt-3 border-l-2 border-l-red-500 pl-2">
          <p className="font-mono text-[9px] uppercase tracking-wider text-neutral-500">
            Top reply · {compact(tweet.ratio_reply.likes)} likes · unedited
          </p>
          <p className="mt-0.5 line-clamp-3 text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
            {tweet.ratio_reply.text}
          </p>
        </div>
      )}

      {tweet.editorial_roast && (
        <div className="mt-3 border-l-2 border-neutral-900 pl-2 dark:border-neutral-100">
          <p className="font-mono text-[9px] uppercase tracking-wider text-neutral-500">
            Editorial roast
          </p>
          <p className="mt-0.5 line-clamp-4 text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
            {tweet.editorial_roast}
          </p>
        </div>
      )}

      {tweet.url ? (
        <a
          href={tweet.url}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-auto pt-3 font-mono text-[11px] text-neutral-600 underline decoration-neutral-300 underline-offset-2 hover:text-neutral-900 dark:text-neutral-400 dark:decoration-neutral-600 dark:hover:text-neutral-100"
        >
          Source on X ↗
        </a>
      ) : (
        <span
          className="mt-auto pt-3 font-mono text-[11px] text-neutral-500"
          title="Fictional sample post — no real source on X"
        >
          Sample post · no source
        </span>
      )}
    </article>
  );
}
