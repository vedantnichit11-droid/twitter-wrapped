"use client";

import { useState } from "react";
import type { SortKey, Tweet } from "@/lib/types";
import { SHAME_LABELS } from "@/lib/types";
import { SHAME_TAGS, matches, sortTweets } from "@/lib/data";
import { compact, formatRatio, ratioOf, replyMultiple } from "@/lib/format";
import { FilterPills } from "./filter-pills";
import { Toolbar } from "./toolbar";
import { TweetCard } from "./tweet-card";
import { EmptyState } from "./empty-state";

export function SectionShame({
  tweets,
  query,
  onQuery,
}: {
  tweets: Tweet[];
  query: string;
  onQuery: (v: string) => void;
}) {
  const shamed = tweets.filter(
    (t) => Boolean(t.ratio_reply) || (t.hall_of_shame_tags?.some((x) => x !== "ratio_win") ?? false),
  );
  const [tag, setTag] = useState("all");
  const [sort, setSort] = useState<SortKey>("ratio");

  const hasReplies = shamed.some((t) => t.ratio_reply);
  const multipleOf = (t: Tweet) => replyMultiple(t) ?? 0;

  const options = [
    { key: "all", label: "All shame", count: shamed.length },
    ...SHAME_TAGS.filter((s) => shamed.some((t) => t.hall_of_shame_tags?.includes(s.key))).map(
      (s) => ({
        key: s.key,
        label: SHAME_LABELS[s.key] ?? s.label,
        count: shamed.filter((t) => t.hall_of_shame_tags?.includes(s.key)).length,
      }),
    ),
  ];

  const filtered = sortTweets(
    shamed.filter((t) => (tag === "all" || t.hall_of_shame_tags?.includes(tag)) && matches(t, query)),
    sort,
  );
  if (sort === "ratio" && hasReplies) {
    filtered.sort((a, b) => multipleOf(b) - multipleOf(a));
  }

  const totalReplies = shamed.reduce((s, t) => s + t.metrics.replies + t.metrics.quotes, 0);
  const totalLikes = shamed.reduce((s, t) => s + t.metrics.likes, 0);
  const houseRatio = totalLikes > 0 ? totalReplies / totalLikes : 0;
  const worst = [...shamed].sort((a, b) =>
    hasReplies ? multipleOf(b) - multipleOf(a) : ratioOf(b) - ratioOf(a),
  )[0];
  const biggestReply = shamed.reduce((max, t) => Math.max(max, t.ratio_reply?.likes ?? 0), 0);

  return (
    <section aria-labelledby="shame-heading" className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="shame-heading" className="text-xl font-semibold tracking-tight sm:text-2xl">
            Hall of Shame
          </h2>
          <p className="mt-1 max-w-2xl text-sm text-neutral-600 dark:text-neutral-400">
            {hasReplies
              ? "Ranked by the top reply — how many times the most-liked reply out-liked the post. Giveaways and reply farms are excluded, because their reply count is a queue, not a verdict."
              : "Ranked by ratio — replies plus quotes divided by likes. A high score means the crowd arrived to argue, not to agree."}
          </p>
          {hasReplies && (
            <p className="mt-1 font-mono text-[10px] text-neutral-500">
              Replies reproduced unedited from X.
            </p>
          )}
        </div>
        <span className="font-mono text-[11px] tabular-nums text-neutral-500">
          {hasReplies ? `top reply wins · ${shamed.length} posts` : `house ratio ${formatRatio(houseRatio)} · ${shamed.length} posts`}
        </span>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-md border border-[#E5E5E5] bg-white p-3 dark:border-[#262626] dark:bg-[#121212]">
          <p className="font-mono text-[9px] uppercase tracking-wider text-neutral-500">Inducted</p>
          <p className="mt-1 font-mono text-lg tabular-nums">{shamed.length}</p>
        </div>
        <div className="rounded-md border border-[#E5E5E5] bg-white p-3 dark:border-[#262626] dark:bg-[#121212]">
          <p className="font-mono text-[9px] uppercase tracking-wider text-neutral-500">
            Worst ratio
          </p>
          <p className="mt-1 font-mono text-lg tabular-nums text-red-600 dark:text-red-400">
            {worst
              ? formatRatio(hasReplies ? multipleOf(worst) : ratioOf(worst))
              : "—"}
          </p>
        </div>
        <div className="rounded-md border border-[#E5E5E5] bg-white p-3 dark:border-[#262626] dark:bg-[#121212]">
          <p className="font-mono text-[9px] uppercase tracking-wider text-neutral-500">
            {hasReplies ? "Top reply likes" : "Replies + quotes per like"}
          </p>
          <p className="mt-1 font-mono text-lg tabular-nums">
            {hasReplies ? compact(biggestReply) : formatRatio(houseRatio)}
          </p>
        </div>
      </div>

      <Toolbar query={query} onQuery={onQuery} sort={sort} onSort={setSort} />
      <FilterPills options={options} value={tag} onChange={setTag} label="Filter by shame tag" />

      {filtered.length === 0 ? (
        <EmptyState message="No shame-inducted posts match that tag and search." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {filtered.map((t, i) => (
            <TweetCard key={t.id} tweet={t} variant="shame" rank={i + 1} />
          ))}
        </div>
      )}
    </section>
  );
}
