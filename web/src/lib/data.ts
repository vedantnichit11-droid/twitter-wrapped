import type { CountryCode, SortKey, Tweet } from "./types";
import { ratioOf, replyMultiple, searchText } from "./format";

export const AWARDS = [
  { key: "most_viral", label: "Most Viral Tweet", blurb: "The post the timeline could not scroll past." },
  { key: "most_controversial", label: "Most Controversial Opinion", blurb: "Engagement bait with a body count." },
  { key: "biggest_meltdown", label: "Biggest Internet Meltdown", blurb: "A public apology nobody requested." },
  { key: "funniest", label: "Funniest Post", blurb: "Certified organic comedy." },
  { key: "most_embarrassing", label: "Most Embarrassing Take", blurb: "Posted with confidence, deleted with speed." },
  { key: "biggest_ratio", label: "Biggest Ratio", blurb: "The top reply out-liked the post. Receipts included." },
] as const;

export const SHAME_TAGS = [
  { key: "worst_take", label: "Worst Take" },
  { key: "confidently_incorrect", label: "Confidently Incorrect" },
  { key: "main_character", label: "Main Character Syndrome" },
  { key: "professional_yapper", label: "Professional Yapper" },
  { key: "absurd_argument", label: "Absurd Argument" },
] as const;

export function pickAwards(tweets: Tweet[]): Record<string, Tweet | undefined> {
  const used = new Set<string>();
  const out: Record<string, Tweet | undefined> = {};

  const take = (key: string) => {
    const tagged = tweets.find((t) => t.award_tags?.includes(key) && !used.has(t.id));
    if (tagged) {
      used.add(tagged.id);
      out[key] = tagged;
    }
  };

  for (const a of AWARDS) take(a.key);

  const fallbacks: Record<string, (t: Tweet) => number> = {
    most_viral: (t) => t.metrics.likes,
    most_controversial: (t) => t.metrics.replies + t.metrics.quotes,
    biggest_meltdown: (t) => t.metrics.quotes + t.metrics.replies,
    funniest: (t) => t.metrics.reposts,
    most_embarrassing: (t) => t.metrics.quotes,
    biggest_ratio: (t) => (replyMultiple(t) ?? ratioOf(t)) * 1000,
  };

  for (const a of AWARDS) {
    if (out[a.key]) continue;
    const ranked = tweets
      .filter((t) => !used.has(t.id))
      .sort((x, y) => fallbacks[a.key](y) - fallbacks[a.key](x));
    if (ranked[0]) {
      out[a.key] = ranked[0];
      used.add(ranked[0].id);
    }
  }

  return out;
}

export function countryCounts(tweets: Tweet[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const t of tweets) {
    if (t.country_code) counts[t.country_code] = (counts[t.country_code] ?? 0) + 1;
  }
  return counts;
}

export function monthCounts(tweets: Tweet[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const t of tweets) counts[t.month] = (counts[t.month] ?? 0) + 1;
  return counts;
}

export function topicCounts(tweets: Tweet[]): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const t of tweets) {
    for (const topic of t.topics ?? []) {
      counts.set(topic, (counts.get(topic) ?? 0) + 1);
    }
  }
  return [...counts.entries()]
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count);
}

export function monthlyLikes(tweets: Tweet[], months: string[]) {
  return months.map((month) => {
    const set = tweets.filter((t) => t.month === month);
    return {
      month,
      likes: set.reduce((sum, t) => sum + t.metrics.likes, 0),
      posts: set.length,
    };
  });
}

export function countriesIn(tweets: Tweet[]): CountryCode[] {
  return [...new Set(tweets.map((t) => t.country_code).filter(Boolean))] as CountryCode[];
}

export const MONTHS_2026 = Array.from({ length: 12 }, (_, i) => `2026-${String(i + 1).padStart(2, "0")}`);

export function matches(tweet: Tweet, query: string): boolean {
  const q = query.trim().toLowerCase();
  return q === "" || searchText(tweet).includes(q);
}

export function sortTweets(tweets: Tweet[], sort: SortKey): Tweet[] {
  const copy = [...tweets];
  switch (sort) {
    case "ratio":
      return copy.sort((a, b) => ratioOf(b) - ratioOf(a));
    case "replies":
      return copy.sort((a, b) => b.metrics.replies - a.metrics.replies);
    case "chronological":
      return copy.sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
      );
    case "likes":
    default:
      return copy.sort((a, b) => b.metrics.likes - a.metrics.likes);
  }
}
