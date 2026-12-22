/** Mirrors pipeline/schema.py — keep in sync. */

export type CountryCode =
  | "US" | "IN" | "GB" | "BR" | "JP" | "ID" | "NG" | "ES"
  | "PH" | "TH" | "VN" | "MY" | "SG" | "KR";

export type Confidence = "high" | "medium" | "low";

export interface Author {
  name: string;
  handle: string;
  avatar_url?: string | null;
  bio?: string | null;
  profile_location?: string | null;
}

export interface Metrics {
  likes: number;
  reposts: number;
  replies: number;
  quotes: number;
  views?: number | null;
  ratio_score?: number | null;
}

export interface ReplyTarget {
  id: string;
  handle: string;
  url: string;
  text?: string | null;
}

export interface QuotedTweet {
  id: string;
  url: string;
  text: string;
  author: Author;
  media_urls?: string[];
  created_at?: string | null;
}

export interface RatioReply {
  id: string;
  url: string;
  text: string;
  likes: number;
  author: Author;
  created_at: string;
}

export interface Tweet {
  id: string;
  url: string;
  created_at: string;
  month: string;
  author: Author;
  text: string;
  media_urls: string[];
  metrics: Metrics;
  language?: string | null;
  country_code?: CountryCode | null;
  country_confidence: Confidence;
  topics: string[];
  award_tags: string[];
  hall_of_shame_tags: string[];
  in_reply_to?: ReplyTarget | null;
  quoted_tweet?: QuotedTweet | null;
  ratio_reply?: RatioReply | null;
  editorial_roast?: string | null;
}

export interface WrappedMeta {
  year: number;
  generated_at: string;
  total_tweets_analyzed: number;
  countries_covered: number;
  most_viral_month?: string | null;
}

export interface MonthlySummary {
  month: string;
  summary: string;
  tweet_count?: number;
  trend_tags?: string[];
}

export interface CountryRecap {
  country_code: CountryCode;
  summary: string;
  tweet_count?: number;
  trend_tags?: string[];
}

export interface Wrapped {
  meta: WrappedMeta;
  tweets: Tweet[];
  monthly_summaries?: MonthlySummary[];
  country_recaps?: CountryRecap[];
}

export type SortKey = "likes" | "ratio" | "replies" | "chronological";

export type SectionKey = "awards" | "countries" | "monthly" | "ratios" | "stats";

export const COUNTRY_NAMES: Record<CountryCode, string> = {
  US: "United States",
  IN: "India",
  GB: "UK",
  BR: "Brazil",
  JP: "Japan",
  ID: "Indonesia",
  NG: "Nigeria",
  ES: "Spain",
  PH: "Philippines",
  TH: "Thailand",
  VN: "Vietnam",
  MY: "Malaysia",
  SG: "Singapore",
  KR: "South Korea",
};

export const COUNTRY_SHORT: Record<CountryCode, string> = {
  US: "US",
  IN: "India",
  GB: "UK",
  BR: "Brazil",
  JP: "Japan",
  ID: "Indonesia",
  NG: "Nigeria",
  ES: "Spain",
  PH: "Philippines",
  TH: "Thailand",
  VN: "Vietnam",
  MY: "Malaysia",
  SG: "Singapore",
  KR: "South Korea",
};

export const AWARD_LABELS: Record<string, string> = {
  most_viral: "Most Viral Tweet",
  most_controversial: "Most Controversial Opinion",
  biggest_meltdown: "Biggest Timeline Meltdown",
  funniest: "Funniest Post",
  most_embarrassing: "Most Embarrassing Take",
  biggest_ratio: "Biggest Ratio",
};

export const AWARD_SHORT: Record<string, string> = {
  most_viral: "MOST VIRAL",
  most_controversial: "CONTROVERSIAL",
  biggest_meltdown: "MELTDOWN",
  funniest: "FUNNIEST",
  most_embarrassing: "EMBARRASSING",
  biggest_ratio: "BIGGEST RATIO",
};

export const SHAME_LABELS: Record<string, string> = {
  worst_take: "Worst Take",
  confidently_incorrect: "Confidently Incorrect",
  main_character: "Main Character Syndrome",
  professional_yapper: "Professional Yapper",
  absurd_argument: "Absurd Argument",
};

export const MONTH_LABELS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];
