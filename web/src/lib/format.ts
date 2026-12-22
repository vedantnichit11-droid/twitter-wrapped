import type { Tweet } from "./types";

const compactFmt = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 1,
});

const fullFmt = new Intl.NumberFormat("en-US");

export const compact = (n: number): string => compactFmt.format(n);
export const full = (n: number): string => fullFmt.format(n);

/**
 * X serves every uploaded media file through pbs.twimg.com and accepts a size
 * variant. Cards cap images at ~600px, so ask for the small rendition instead
 * of the multi-megabyte original.
 */
export function smallMediaUrl(url: string): string {
  if (!/^https:\/\/pbs\.twimg\.com\/media\//.test(url)) return url;
  return `${url}${url.includes("?") ? "&" : "?"}name=small`;
}

export function ratioOf(t: Tweet): number {
  if (typeof t.metrics.ratio_score === "number") return t.metrics.ratio_score;
  return (t.metrics.replies + t.metrics.quotes) / Math.max(t.metrics.likes, 1);
}

export function replyMultiple(t: Tweet): number | null {
  if (!t.ratio_reply) return null;
  return t.ratio_reply.likes / Math.max(t.metrics.likes, 1);
}

export function formatRatio(r: number): string {
  if (r >= 1) return r.toFixed(2);
  if (r >= 0.01) return r.toFixed(3);
  return r.toFixed(4);
}

export function shortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export function longDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function monthLabel(month: string): string {
  const d = new Date(`${month}-01T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return month;
  return d.toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

export function monthShort(month: string): string {
  const d = new Date(`${month}-01T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return month;
  return d.toLocaleDateString("en-US", { month: "short", timeZone: "UTC" }).toUpperCase();
}

export function monogram(name: string, handle: string): string {
  const source = name.trim() || handle.replace(/^@/, "");
  return source.charAt(0).toUpperCase() || "?";
}

export function searchText(t: Tweet): string {
  return [
    t.text,
    t.author.name,
    t.author.handle,
    t.country_code ?? "",
    t.month,
    ...t.topics,
  ]
    .join(" ")
    .toLowerCase();
}
