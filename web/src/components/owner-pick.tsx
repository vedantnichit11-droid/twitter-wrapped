"use client";

import { useState } from "react";
import type { Tweet } from "@/lib/types";
import { ART } from "@/lib/assets";
import { compact, monogram } from "@/lib/format";
import { ThemeArt } from "./theme-art";
import { IconHeart, IconReply, IconRepost } from "./twitter-icons";

export function OwnerPickSpotlight({ tweet }: { tweet: Tweet }) {
  const [avatarFailed, setAvatarFailed] = useState(false);
  const displayText = tweet.text.replace(/\s*https:\/\/t\.co\/\w+/g, "").trim();

  return (
    <article
      className="animate-rise overflow-hidden rounded-[24px] border border-line bg-canvas text-ink"
      aria-labelledby="owner-pick-heading"
    >
      <div className="grid lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.72fr)]">
        <div className="flex flex-col p-6 sm:p-8 lg:p-10">
          <div className="flex items-center gap-3">
            <span className="h-1.5 w-1.5 rounded-full bg-blue" aria-hidden="true" />
            <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-muted">
              Handpicked
            </span>
          </div>

          <h3
            id="owner-pick-heading"
            className="mt-3 text-xl font-semibold tracking-[-0.02em] text-ink sm:text-2xl"
          >
            No vote, no algorithm. Just the one worth keeping.
          </h3>

          <blockquote className="mt-5 border-l-2 border-blue pl-4 text-[clamp(1.15rem,2.2vw,1.7rem)] leading-snug tracking-[-0.02em] text-ink">
            {displayText}
          </blockquote>

          <div className="mt-6 flex flex-wrap items-center justify-between gap-x-5 gap-y-3 border-t border-line pt-4">
            <div className="flex min-w-0 items-center gap-3">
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
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-ink">{tweet.author.name}</p>
                <p className="mt-0.5 truncate font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                  {tweet.author.handle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              {[
                {
                  icon: <IconHeart className="h-[17px] w-[17px]" />,
                  value: compact(tweet.metrics.likes),
                  label: "Likes",
                },
                {
                  icon: <IconRepost className="h-[17px] w-[17px]" />,
                  value: compact(tweet.metrics.reposts),
                  label: "Reposts",
                },
                {
                  icon: <IconReply className="h-[17px] w-[17px]" />,
                  value: compact(tweet.metrics.replies),
                  label: "Replies",
                },
              ].map((metric) => (
                <div key={metric.label} className="flex items-center gap-1.5" title={metric.label}>
                  <span className="text-muted">{metric.icon}</span>
                  <span className="font-mono text-[12px] tabular-nums text-ink">
                    {metric.value}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {tweet.url ? (
            <a
              href={tweet.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-5 inline-flex min-h-[32px] items-center self-start font-mono text-[11px] text-blue underline-offset-4 transition-colors hover:text-blue-hover hover:underline"
            >
              Source on X ↗
            </a>
          ) : (
            <span className="mt-5 font-mono text-[11px] text-muted">Sample post</span>
          )}
        </div>

        <div className="relative min-h-[300px] border-t border-line lg:min-h-[340px] lg:border-l lg:border-t-0">
          <ThemeArt art={ART.awards} position="72% center" />
          <div className="absolute inset-0 flex items-center justify-center p-6">
            <div
              className="rounded-[18px] border border-line px-6 py-5 text-center"
              style={{ background: "color-mix(in srgb, var(--canvas) 86%, transparent)" }}
            >
              <p className="font-mono text-[9px] uppercase tracking-[0.24em] text-muted">
                Handpicked
              </p>
              <p className="mt-2 text-lg font-semibold tracking-[-0.02em] text-ink">
                {tweet.author.handle}
              </p>
              <p className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                {compact(tweet.metrics.likes)} likes
              </p>
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
