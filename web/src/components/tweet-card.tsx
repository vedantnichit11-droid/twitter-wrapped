"use client";

import { useRef, useState } from "react";
import { toPng } from "html-to-image";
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
  const [openTopics, setOpenTopics] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);

  const ratio = ratioOf(tweet);
  const multiple = replyMultiple(tweet);
  const country = tweet.country_code ? COUNTRY_SHORT[tweet.country_code] : "Unassigned";
  const confidence = tweet.country_confidence;
  const award = awardKey ?? tweet.award_tags?.[0];
  const isShame = variant === "shame";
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
      const dark = document.documentElement.classList.contains("dark");
      const dataUrl = await toPng(node, {
        pixelRatio: 2,
        cacheBust: true,
        backgroundColor: dark ? "#121212" : "#FFFFFF",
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
      className={`flex h-full flex-col rounded-md border border-[#E5E5E5] bg-white p-4 transition-colors hover:border-neutral-400 dark:border-[#262626] dark:bg-[#121212] dark:hover:border-neutral-500 ${
        isShame ? "border-l-2 border-l-red-500 dark:border-l-red-600" : ""
      }`}
    >
      <div className="flex items-start gap-3">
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
            className="h-9 w-9 shrink-0 rounded-md border border-[#E5E5E5] object-cover dark:border-[#262626]"
          />
        ) : (
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-neutral-900 font-mono text-sm font-bold text-white dark:bg-neutral-100 dark:text-neutral-900"
          >
            {monogram(tweet.author.name, tweet.author.handle)}
          </span>
        )}

        <div className="flex min-w-0 flex-1 items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight text-neutral-900 dark:text-neutral-100">
              {tweet.author.name}
            </p>
            <p className="mt-0.5 truncate font-mono text-xs text-neutral-500">
              {tweet.author.handle} · {shortDate(tweet.created_at)}
            </p>
          </div>

          {isShame ? (
            <span className="shrink-0 rounded-[3px] border border-red-200 bg-red-50 px-1.5 py-0.5 font-mono text-[10px] font-medium tabular-nums text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
              RATIO {formatRatio(multiple ?? ratio)}
            </span>
          ) : award ? (
            <span className="shrink-0 rounded-[3px] bg-neutral-900 px-1.5 py-0.5 font-mono text-[10px] tracking-wide text-white dark:bg-neutral-100 dark:text-neutral-900">
              {AWARD_SHORT[award] ?? award.replace(/_/g, " ").toUpperCase()}
            </span>
          ) : typeof rank === "number" ? (
            <span className="shrink-0 rounded-[3px] border border-[#E5E5E5] px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-neutral-500 dark:border-[#262626]">
              #{String(rank).padStart(2, "0")}
            </span>
          ) : null}
        </div>
      </div>

      {tweet.in_reply_to && (
        <div className="mt-2.5 rounded-sm border border-[#E5E5E5] bg-neutral-50 px-2.5 py-1.5 dark:border-[#262626] dark:bg-neutral-900/50">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate font-mono text-[11px] text-neutral-500">
              Replying to{" "}
              <span className="font-medium text-neutral-800 dark:text-neutral-200">
                {tweet.in_reply_to.handle}
              </span>
            </span>
            <a
              href={tweet.in_reply_to.url}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 font-mono text-[10px] text-neutral-500 underline decoration-neutral-300 underline-offset-2 hover:text-neutral-900 dark:decoration-neutral-700 dark:hover:text-neutral-100"
            >
              Parent ↗
            </a>
          </div>
          {tweet.in_reply_to.text && (
            <p className="mt-1 line-clamp-3 whitespace-pre-wrap break-words text-xs leading-relaxed text-neutral-600 dark:text-neutral-400">
              {tweet.in_reply_to.text}
            </p>
          )}
        </div>
      )}

      {displayText && (
        <p className="mt-3 line-clamp-6 whitespace-pre-wrap break-words text-sm leading-relaxed text-neutral-800 dark:text-neutral-200">
          {displayText}
        </p>
      )}

      {tweet.media_urls.length > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-2">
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
        <div className="mt-3 rounded-sm border border-[#E5E5E5] bg-neutral-50 p-2.5 dark:border-[#262626] dark:bg-neutral-900/50">
          <div className="flex items-center justify-between gap-2">
            <p className="truncate font-mono text-[11px] text-neutral-600 dark:text-neutral-400">
              <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                {tweet.quoted_tweet.author.name}
              </span>{" "}
              {tweet.quoted_tweet.author.handle}
            </p>
            <a
              href={tweet.quoted_tweet.url}
              target="_blank"
              rel="noopener noreferrer"
              className="shrink-0 font-mono text-[10px] text-neutral-500 underline decoration-neutral-300 underline-offset-2 hover:text-neutral-900 dark:decoration-neutral-700 dark:hover:text-neutral-100"
            >
              Quoted ↗
            </a>
          </div>
          <p className="mt-1.5 line-clamp-4 whitespace-pre-wrap break-words text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
            {tweet.quoted_tweet.text}
          </p>
          {(tweet.quoted_tweet.media_urls?.length ?? 0) > 0 && (
            <div className="mt-2 grid grid-cols-2 gap-1.5">
              {tweet.quoted_tweet.media_urls!.slice(0, 2).map((src) => (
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
        </div>
      )}

      <ul className="mt-3 space-y-1 font-mono text-xs text-neutral-600 dark:text-neutral-400">
        <li>• {compact(tweet.metrics.likes)} likes</li>
        <li>
          • {compact(tweet.metrics.reposts)} reposts · {compact(tweet.metrics.replies)} replies
        </li>
        <li>
          • {country} · {confidence.charAt(0).toUpperCase() + confidence.slice(1)} confidence
        </li>
        {(tweet.topics?.length ?? 0) > 0 && (
          <li>
            • {tweet.topics.slice(0, 2).join(", ")}
            {tweet.topics.length > 2 && (
              <>
                {" "}
                <button
                  type="button"
                  onClick={() => setOpenTopics((v) => !v)}
                  className="underline decoration-neutral-300 underline-offset-2 hover:text-neutral-900 dark:decoration-neutral-600 dark:hover:text-neutral-100"
                  aria-expanded={openTopics}
                >
                  +{tweet.topics.length - 2} topics
                </button>
              </>
            )}
            {openTopics && (
              <span className="mt-1 block pl-3 text-neutral-500 dark:text-neutral-500">
                {tweet.topics.join(" · ")}
              </span>
            )}
          </li>
        )}
      </ul>

      {tweet.ratio_reply && (
        <div className="mt-3 border-l-2 border-l-red-500 bg-neutral-50 px-2.5 py-2 dark:bg-[#171717]">
          <div className="flex items-baseline justify-between gap-2">
            <span className="font-mono text-[9px] uppercase tracking-wider text-neutral-500">
              Top reply · unedited
            </span>
            <span className="shrink-0 font-mono text-[10px] tabular-nums text-red-600 dark:text-red-400">
              {compact(tweet.ratio_reply.likes)} likes · {formatRatio(multiple ?? 1)}×
            </span>
          </div>
          <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-neutral-800 dark:text-neutral-200">
            {tweet.ratio_reply.text}
          </p>
          <a
            href={tweet.ratio_reply.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1 inline-block font-mono text-[10px] text-neutral-600 underline decoration-neutral-300 underline-offset-2 hover:text-neutral-900 dark:text-neutral-400 dark:decoration-neutral-600 dark:hover:text-neutral-100"
          >
            {tweet.ratio_reply.author.handle} ↗
          </a>
        </div>
      )}

      {tweet.editorial_roast && (
        <div className="mt-3 border-l-2 border-neutral-900 bg-neutral-100 px-2.5 py-1.5 dark:border-neutral-100 dark:bg-[#1A1A1A]">
          <p className="font-mono text-[9px] uppercase tracking-wider text-neutral-500">
            Editorial roast
          </p>
          <p className="mt-0.5 text-xs leading-relaxed text-neutral-700 dark:text-neutral-300">
            {tweet.editorial_roast}
          </p>
        </div>
      )}

      <div className="mt-auto flex items-center justify-between gap-2 pt-3">
        <span className="font-mono text-[11px] tabular-nums text-neutral-500">
          {typeof rank === "number" ? `#${String(rank).padStart(2, "0")} · ` : ""}
          {tweet.ratio_reply
            ? `Top reply: ${compact(tweet.ratio_reply.likes)} likes`
            : `Ratio: ${formatRatio(ratio)}`}
        </span>
        <div className="flex items-center gap-3 font-mono text-[11px]" data-no-export="true">
          <button
            type="button"
            onClick={share}
            disabled={sharing}
            className="text-neutral-600 underline decoration-neutral-300 underline-offset-2 transition-colors hover:text-neutral-900 disabled:opacity-50 dark:text-neutral-400 dark:decoration-neutral-600 dark:hover:text-neutral-100"
          >
            {sharing ? "Exporting…" : "Share Card"}
          </button>
          {tweet.url ? (
            <a
              href={tweet.url}
              target="_blank"
              rel="noopener noreferrer"
              className="text-neutral-600 underline decoration-neutral-300 underline-offset-2 transition-colors hover:text-neutral-900 dark:text-neutral-400 dark:decoration-neutral-600 dark:hover:text-neutral-100"
              title={longDate(tweet.created_at)}
            >
              Source on X ↗
            </a>
          ) : (
            <span
              className="text-neutral-500"
              title="Fictional sample post — no real source on X"
            >
              Sample post · no source
            </span>
          )}
        </div>
      </div>
      {shareError && (
        <p className="mt-1 text-right font-mono text-[10px] text-red-600 dark:text-red-400" aria-live="polite">
          {shareError}
        </p>
      )}
    </article>
  );
}
