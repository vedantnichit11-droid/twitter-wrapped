"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { Tweet } from "@/lib/types";
import { TweetCard } from "./tweet-card";

const PAGE_SIZE = 24;

// ─── Feed ────────────────────────────────────────────────────────────────────
// Cards are packed into fixed columns. CSS multi-column layout rebalances the
// whole list whenever a new page is appended, which shoves cards that are
// already on screen down the page (the "tweet jumped below" bug). Fixed columns
// can only grow at the bottom, so nothing above moves.
//
// Dealing round-robin gave every column the same number of cards but not the
// same height: a column of media cards ran hundreds of pixels past a column of
// text cards, which read as whole columns vanishing while scrolling. The
// assignment below is greedy on an estimated card height and is computed over
// the full list, so the columns stay level and appending a page never moves a
// card that is already rendered.
//
// Column counts follow the layout breakpoints: 3 at lg, 2 in the md band. Below
// md the column wrappers are display:contents, so the cards fall back into a
// single ordered list; that part is pure CSS and does not depend on hydration,
// so there is no flash of squeezed columns on a phone.

const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

// Rough card height at one column's width. Only the relative size matters: it
// decides which column a card lands in, never how the card is drawn.
function estimateCardHeight(tweet: Tweet): number {
  let height = 156; // padding, author row, metrics footer
  height += Math.min(tweet.text.length / 46, 4) * 23; // 14px text, 4-line clamp
  if (tweet.in_reply_to) height += 56;

  const media = tweet.media_urls.length;
  if (media === 1) height += 208;
  else if (media === 2) height += 172;
  else if (media === 3) height += 258;
  else if (media >= 4) height += 228;

  if (tweet.quoted_tweet) {
    height += 96;
    const quotedMedia = tweet.quoted_tweet.media_urls?.length ?? 0;
    if (quotedMedia === 1) height += 150;
    else if (quotedMedia > 1) height += 160;
  }

  if (tweet.ratio_reply) height += 104;
  if (tweet.editorial_roast) height += 56;

  return height;
}

function useColumnCount() {
  const [count, setCount] = useState(3);

  useIsomorphicLayoutEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const medium = window.matchMedia("(min-width: 768px)");
    const large = window.matchMedia("(min-width: 1024px)");
    // Below md the wrappers are display:contents, so the bucket count is
    // irrelevant there — keeping 3 avoids remounting every card on phones.
    const update = () => setCount(medium.matches && !large.matches ? 2 : 3);
    update();
    const queries = [medium, large];
    queries.forEach((q) => q.addEventListener("change", update));
    return () => queries.forEach((q) => q.removeEventListener("change", update));
  }, []);

  return count;
}

export function TweetGrid({
  tweets,
  resetKey,
  ranked = false,
  shameVariant = false,
}: {
  tweets: Tweet[];
  resetKey: string;
  ranked?: boolean;
  shameVariant?: boolean;
}) {
  const [visible, setVisible] = useState(PAGE_SIZE);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const columnCount = useColumnCount();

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
      // Load the next page well before the shortest column runs out, so a
      // column never visibly ends while the others still have cards.
      { rootMargin: "1200px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, tweets.length]);

  const items = tweets.slice(0, visible);

  // Balanced once over the whole list: a growing `visible` only reveals the
  // next cards of each column, so nothing already on screen is ever moved.
  const assigned = useMemo(() => {
    const buckets: { tweet: Tweet; idx: number }[][] = Array.from(
      { length: columnCount },
      () => [],
    );
    const heights = new Array<number>(columnCount).fill(0);
    tweets.forEach((tweet, idx) => {
      let target = 0;
      for (let c = 1; c < columnCount; c += 1) {
        if (heights[c] < heights[target]) target = c;
      }
      buckets[target].push({ tweet, idx });
      heights[target] += estimateCardHeight(tweet) + 16;
    });
    return buckets;
  }, [tweets, columnCount]);

  const columns = useMemo(
    () => assigned.map((column) => column.filter((entry) => entry.idx < visible)),
    [assigned, visible],
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 md:flex md:flex-row md:items-start md:gap-4">
        {columns.map((column, ci) =>
          column.length === 0 ? null : (
            <div
              key={`col-${ci}`}
              className="contents md:flex md:min-w-0 md:flex-1 md:flex-col md:gap-4"
            >
              {column.map(({ tweet, idx }) => (
                <div
                  key={tweet.id}
                  className="animate-rise"
                  style={{
                    order: idx,
                    animationDelay: `${Math.min(idx, 8) * 40}ms`,
                  }}
                >
                  <TweetCard
                    tweet={tweet}
                    rank={ranked && !(shameVariant && tweet.ratio_reply) ? idx + 1 : undefined}
                    variant={shameVariant && tweet.ratio_reply ? "shame" : "default"}
                  />
                </div>
              ))}
            </div>
          ),
        )}
      </div>

      {hasMore && (
        <div ref={sentinelRef} className="flex flex-col items-center gap-2 pt-2">
          <button
            type="button"
            onClick={() => setVisible((v) => Math.min(v + PAGE_SIZE, tweets.length))}
            className="rounded-full border border-line bg-surface px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.14em] text-ink transition-colors duration-300 hover:border-blue/60 hover:text-blue"
          >
            Load more · {items.length} of {tweets.length}
          </button>
        </div>
      )}
    </div>
  );
}
