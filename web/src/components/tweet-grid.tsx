"use client";

import { useEffect, useRef, useState } from "react";
import type { Tweet } from "@/lib/types";
import { TweetCard } from "./tweet-card";

const PAGE_SIZE = 24;

export function TweetGrid({
  tweets,
  resetKey,
  ranked = false,
  shameVariant = false,
  gridClassName = "grid gap-4 sm:grid-cols-2 xl:grid-cols-3",
}: {
  tweets: Tweet[];
  resetKey: string;
  ranked?: boolean;
  shameVariant?: boolean;
  gridClassName?: string;
}) {
  const [visible, setVisible] = useState(PAGE_SIZE);
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [resetKey]);

  const hasMore = visible < tweets.length;

  useEffect(() => {
    if (!hasMore) return;
    const el = sentinelRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          setVisible((v) => Math.min(v + PAGE_SIZE, tweets.length));
        }
      },
      { rootMargin: "400px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, tweets.length]);

  const slice = tweets.slice(0, visible);

  return (
    <div className="space-y-4">
      <div className={gridClassName}>
        {slice.map((t, idx) => (
          <TweetCard
            key={t.id}
            tweet={t}
            rank={ranked && !(shameVariant && t.ratio_reply) ? idx + 1 : undefined}
            variant={shameVariant && t.ratio_reply ? "shame" : "default"}
          />
        ))}
      </div>

      {hasMore && (
        <div ref={sentinelRef} className="flex flex-col items-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => setVisible((v) => Math.min(v + PAGE_SIZE, tweets.length))}
            className="rounded-md border border-[#E5E5E5] bg-white px-4 py-2 font-mono text-xs text-neutral-700 transition-colors hover:border-neutral-400 hover:text-neutral-900 dark:border-[#262626] dark:bg-[#121212] dark:text-neutral-300 dark:hover:border-neutral-500 dark:hover:text-neutral-100"
          >
            Load more ({slice.length} of {tweets.length})
          </button>
        </div>
      )}
    </div>
  );
}
