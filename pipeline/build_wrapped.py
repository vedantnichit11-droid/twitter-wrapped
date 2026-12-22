#!/usr/bin/env python3
"""Build the final Wrapped document from staged months.

  python build_wrapped.py --allow-partial     # build from whatever months exist
  python build_wrapped.py                     # refuse unless all 12 months exist

This step is deterministic: it never invents tweets, engagement, or editorial copy.
It only filters, attributes countries from explicit profile locations, and tags the
six metric-defined awards and the hall-of-shame cohort.

The hall is built from evidence, not raw reply counts: fetch_ratio_replies.py saves
real reply pages, and this step keeps only posts whose most-liked reply out-liked the
post. Giveaways and reply farms are excluded, since their reply counts measure people
wanting free stuff, not the crowd dunking on the author.

Why profile location: Phase 1 leaves country_code null by design. ~35% of authors
state a location, so attribution is incomplete and self-reported (jokey strings are
ignored). Confidence is "medium" for a country name and "low" for a city.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import unicodedata
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from pydantic import ValidationError

from lobstr_client import extract_items
from schema import QuotedTweet, RatioReply, ReplyTarget, StagedMonth, StagedTweet, Tweet, Wrapped

HERE = Path(__file__).resolve().parent
NORM_DIR = HERE / "data/normalized"
REPLIES_DIR = HERE / "data/replies"
# Hand-picked real posts from scrapebadger_discovery.py. Kept separate from the
# monthly Lobstr staging so a rebuild stays deterministic without re-spending
# credits on discovery. Every record here came from the API; review only selects.
DISCOVERY_SELECTED = HERE / "data/discovery_selected.json"
# Quote/reply context fetched by enrich_context.py for posts whose search result
# carried only a quoted_status_id. Applied to months and discovery picks alike.
CONTEXT_OVERRIDES = HERE / "data/context_overrides.json"
OUT = HERE.parent / "web/src/data/wrapped_2026.json"

MONTHS = [f"2026-{m:02d}" for m in range(1, 13)]
# Hall-only posts above this many likes are not shame material and not viral either,
# so they stay out of the curated archive (the query itself has no max_faves).
HALL_ONLY_MAX_FAVES = int(os.getenv("SHAME_MAX_FAVES") or 15000)

# Reply farms: quiz/comment prompts only count as farms when the post is not itself
# a genuinely viral moment. A 600k-like question is culture; a 58k-like IQ puzzle
# with 157k replies is a queue.
FARM_MAX_LIKES = int(os.getenv("FARM_MAX_LIKES") or 150000)

# Giveaways, contests and coupon drops. They dominate reply counts without being
# ratioed, so they are never eligible for the hall or the engagement awards.
GIVEAWAY_RE = re.compile(
    r"(giveaway|give\s?away|\brt\s+to\b|\bretweet\s+to\b|\brepost\s+to\b|" 
    r"\bcomment\s+(to|below|and|using|with)\b|\breply\s+(to\s+win|below)\b|"
    r"\btag\s+(a|your|two|three|someone|friends|@)\b|"
    r"\bto\s+win\b|\bwin\s+(a|an|the|free|money|cash|amazing|vouchers?|gifts?|prizes?|\$|£|€)\b|"
    r"\bgive\b.{0,30}(?:\$|£|€|\busd\b|\binr\b)\s?\d+|\bgiving out\b|\bexactly\s+\d+\s+likes?\b|"
    r"\bwinner\b|\bprize\b|\bcontest\b|\bvouchers?\b|\bgift\s?card\b|"
    r"\bcoupon\b|\bsweepstake|\bairdrop\b|\bwhitelist\b|\bpresale\b|"
    r"\bsorteio\b|\bganhe\b|\bganhar\b|\bconcurso\b|\bpr[êe]mio\b|"
    r"\bmimo\b|\bregras\b|\bparticipe\b|\bcomente\b|\bconcorra\b|"
    r"\bgana\b|\bboletos?\b|\bsorteo\b|\bparticipa\b|\bcomenta\b|"
    r"\bmenangkan\b|\bhadiah\b|\bberhadiah\b|çekiliş|\bkazan\b|\bhediye\b|"
    r"抽選|当たる|当選|プレゼント|クーポン|フォロー|リプライ|キャンペーン|"
    r"ريال|جائزة|مسابقة|اربح|جوائز|سحب|شروط|فائز)",
    re.I,
)

# Reply-farming prompts (not giveaways, but the same problem): questions engineered
# to collect replies. Used only to pick which posts are worth a paid reply check.
PROMPT_RE = re.compile(
    r"(what[’']?s missing|in 3 words|be (brutally )?honest|what do you think|"
    r"name (a|one|your|the)|which .*\?|what .*\?|who .*\?|answer below|tell us|"
    r"drop your|tag (a|someone)|fill in the blank|your (first )?thought)",
    re.I,
)

# Promotional / commercial posts. Strong signals are enough; weak ones only count
# in pairs so ordinary news and political copy survives.
PROMO_STRONG_RE = re.compile(
    r"(#ad\b|#sponsored\b|paid partnership|\bpartnered\b|sponsored by|\buse code\b|\bpromo code\b|"
    r"\bdiscount code\b|\bcoupon code\b|\bshop now\b|\bbuy now\b|\border now\b|"
    r"\bbook now\b|\blink in bio\b|\bdm (?:to|for) (?:order|price|booking)\b|"
    r"\bwhatsapp\b|\bflat \d+% off\b|\b\d+% off\b|\blimited offer\b|\boffer ends\b|"
    r"\bsale ends\b|\bcashback\b|\bjoin (?:our )?telegram\b|\btelegram channel\b|"
    r"\bbet now\b|\bpredict and win\b|"
    r"\bexclusively on\b|\bnow streaming\b|\bstreaming (?:now|worldwide|exclusively)\b|"
    r"\bonly on (?:netflix|prime video|disney\+?|hulu|apple tv|max)\b|\bpre-?order now\b|"
    r"\bavailable now\b|\bget in the queue\b|\$[a-z]{2,10}\b.{0,40}\b(?:launch|claim|queue|airdrop|sol)\b)",
    re.I,
)
PROMO_WEAK_RE = re.compile(
    r"(\u20b9|\bemi\b|\bkyc\b|\bdemat\b|\bipo\b|\bmutual fund\b|\bsip\b|\bloan\b|"
    r"\bcredit card\b|\binsurance\b|\breal estate\b|\bflats? in\b|\bapartments? in\b|"
    r"\bprice starting\b|\bbook (?:your )?tickets?\b|\btickets? (?:on|available)\b|"
    r"\badvance booking\b|\bdownload (?:the )?app\b|\bsign up now\b|\bregister now\b|"
    r"\bapply now\b|\binvest now\b|\bstart trading\b|\bfree demo\b)",
    re.I,
)

# Reply farming: puzzles, quizzes and "comment below" prompts. Excluded from the
# archive and awards only while the post is small; see is_reply_farm.
REPLY_FARM_RE = re.compile(
    r"(what do you think|what(?:'s| is) your answer|comment(?:s)? below|comments mein|"
    r"answer below|drop your answer|can you solve|solve this|spot the|"
    r"find the (?:mistake|difference|hidden)|only \d+%|99% can(?:'|no)t|your iq|"
    r"test your iq|iq seviye|çözebilir misin|bunu çözersen|"
    r"looks easy|many people get this wrong|most people get this wrong|no one gets it right|"
    r"human captcha|without letter|"
    r"guess the|who is this|name this|identify this|what(?:'s| is) missing|"
    r"wrong answers only|unpopular opinion|fill in the blank|complete the sentence|"
    r"tag (?:a|your|someone|two|three|friends)\b|reply with|quote (?:this|with)|"
    r"which one|choose one|pick one|who(?:'s| is) winning|would you rather|"
    r"using only one word|\bin 3 words\b|describe .{0,20} one word|"
    r"\bmeta\s*:\s*\d+\s*(?:mil|k|m)?\s*(?:tweets|posts|replies|coment[áa]rios)\b|"
    r"\bmaior desafio\b)",
    re.I,
)

COUNTRIES: dict[str, dict[str, tuple[str, ...]]] = {
    "US": {
        "names": ("united states", "united states of america", "usa", "u s a", "america"),
        "cities": (
            "new york", "nyc", "los angeles", "california", "texas", "florida",
            "chicago", "washington dc", "seattle", "boston", "atlanta", "miami",
            "san francisco", "houston", "phoenix", "philadelphia", "detroit",
            "denver", "las vegas", "brooklyn", "manhattan",
        ),
    },
    "IN": {
        "names": ("india", "bharat"),
        "cities": (
            "mumbai", "delhi", "new delhi", "bangalore", "bengaluru", "hyderabad",
            "chennai", "kolkata", "pune", "ahmedabad", "jaipur", "lucknow",
            "kerala", "gujarat", "noida", "gurgaon",
        ),
    },
    "GB": {
        "names": ("united kingdom", "great britain", "britain", "england", "scotland", "wales", "uk"),
        "cities": (
            "london", "manchester", "birmingham", "liverpool", "leeds", "glasgow",
            "edinburgh", "bristol", "newcastle", "cardiff", "belfast",
        ),
    },
    "BR": {
        "names": ("brazil", "brasil"),
        "cities": (
            "sao paulo", "rio de janeiro", "brasilia", "belo horizonte", "salvador",
            "fortaleza", "recife", "porto alegre", "curitiba", "manaus",
        ),
    },
    "JP": {
        "names": ("japan", "nippon"),
        "cities": ("tokyo", "osaka", "kyoto", "yokohama", "nagoya", "sapporo", "fukuoka", "kobe"),
    },
    "ID": {
        "names": ("indonesia",),
        "cities": ("jakarta", "surabaya", "bandung", "medan", "bali", "yogyakarta", "semarang"),
    },
    "NG": {
        "names": ("nigeria",),
        "cities": ("lagos", "abuja", "kano", "ibadan", "port harcourt", "benin city", "naija"),
    },
    "ES": {
        "names": ("spain", "espana"),
        "cities": ("madrid", "barcelona", "valencia", "seville", "sevilla", "bilbao", "malaga", "granada"),
    },
    "PH": {
        "names": ("philippines", "pilipinas"),
        "cities": ("manila", "quezon city", "cebu", "davao", "makati", "taguig", "pasig", "caloocan"),
    },
    "TH": {
        "names": ("thailand", "siam"),
        "cities": ("bangkok", "chiang mai", "phuket", "pattaya", "khon kaen", "hat yai"),
    },
    "VN": {
        "names": ("vietnam", "viet nam"),
        "cities": ("hanoi", "ho chi minh", "saigon", "da nang", "hue", "can tho", "hai phong"),
    },
    "MY": {
        "names": ("malaysia",),
        "cities": ("kuala lumpur", "penang", "johor bahru", "ipoh", "kota kinabalu", "kuching", "putrajaya"),
    },
    "SG": {
        "names": ("singapore",),
        "cities": ("singapore",),
    },
    "KR": {
        "names": ("south korea", "korea", "republic of korea"),
        "cities": ("seoul", "busan", "incheon", "daegu", "daejeon", "gwangju"),
    },
}

HANDLE_COUNTRY_OVERRIDES: dict[str, str] = {
    "ishowspeedsui": "US",
    "bts_twt": "KR",
}

HANGUL_KR_NAMES = ("대한민국", "한국")
HANGUL_KR_CITIES = ("서울", "부산", "인천", "대구", "대전", "광주", "경기도", "고양시")
KANJI_JP_NAMES = ("日本",)
KANJI_JP_CITIES = (
    "東京", "大阪", "京都", "横浜", "名古屋", "札幌", "福岡", "神戸",
    "北海道", "沖縄", "神奈川", "埼玉", "千葉", "兵庫", "愛知", "宮城", "広島",
)


def _plain(s: str) -> str:
    s = unicodedata.normalize("NFKD", s)
    s = "".join(c for c in s if not unicodedata.combining(c))
    s = s.lower().replace("&", " and ")
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def is_giveaway(t: Tweet | dict) -> bool:
    text = t.text if isinstance(t, Tweet) else str(t.get("text") or "")
    return bool(GIVEAWAY_RE.search(text))


def is_reply_prompt(t: Tweet | dict) -> bool:
    text = t.text if isinstance(t, Tweet) else str(t.get("text") or "")
    return bool(PROMPT_RE.search(text))


def is_promo(t: Tweet | dict) -> bool:
    """Commercial copy (ads, coupon drops, app installs) is not internet culture."""
    text = t.text if isinstance(t, Tweet) else str(t.get("text") or "")
    if PROMO_STRONG_RE.search(text):
        return True
    return len(set(PROMO_WEAK_RE.findall(text))) >= 2


def is_reply_farm(t: Tweet | dict) -> bool:
    """A low-like quiz/comment prompt. Genuine ratios also out-reply likes, so
    reply volume alone is never treated as farming here."""
    metrics = t.metrics if isinstance(t, Tweet) else (t.get("metrics") or {})
    likes = int(metrics.likes if isinstance(t, Tweet) else metrics.get("likes") or 0)
    if likes > FARM_MAX_LIKES:
        return False
    text = t.text if isinstance(t, Tweet) else str(t.get("text") or "")
    if REPLY_FARM_RE.search(text):
        return True
    # A small post asking a question with a five-figure reply count is a queue.
    # Statements are not caught here: a real ratio also out-replies likes.
    replies = int(metrics.replies if isinstance(t, Tweet) else metrics.get("replies") or 0)
    return replies >= 10_000 and "?" in text


def is_reply_flood(t: Tweet | dict) -> bool:
    """A six-figure reply count dwarfing likes is a queue, not a conversation."""
    metrics = t.metrics if isinstance(t, Tweet) else (t.get("metrics") or {})
    likes = int(metrics.likes if isinstance(t, Tweet) else metrics.get("likes") or 0)
    replies = int(metrics.replies if isinstance(t, Tweet) else metrics.get("replies") or 0)
    return replies >= 100_000 and replies >= 25 * max(likes, 1)


CONGRATS_RE = re.compile(
    r"^[\W_\d\s]*(?:congrats|congratulations|congratulate)\b|"
    r"\b(?:congrats|congratulations)\s+(?:to|on|@)\b|"
    r"\bhappy\s+[\w-]+(?:\s+[\w-]+)?\s+day\b",
    re.I,
)

# Politics is out of scope for this wrapped: no elections, officials, parties or
# war commentary, regardless of how many likes the post collected.
POLITICAL_RE = re.compile(
    r"\b(?:trump|biden|harris|obama|republicans?|democrats?|gop|maga|"
    r"elections?|midterms?|congress|senate|senator|congress(?:man|woman)|"
    r"parliament|prime minister|president|white house|supreme court|"
    r"netanyahu|israel|palestine|gaza|hamas|putin|zelensky|kremlin|"
    r"immigration|tariffs?|abortion|politics|political|government|"
    r"aoc|jd vance|mamdani|hochul|rahul gandhi|narendra modi)\b",
    re.I,
)


def is_routine_greeting(t: Tweet | dict) -> bool:
    """Birthday wishes and congrats tweets are not wrapped-worthy, even when huge."""
    text = t.text if isinstance(t, Tweet) else str(t.get("text") or "")
    if CONGRATS_RE.search(text):
        return True
    return bool(re.search(r"\bhappy birthday\b", text, re.I))


def is_political(t: Tweet | dict) -> bool:
    text = t.text if isinstance(t, Tweet) else str(t.get("text") or "")
    if isinstance(t, Tweet):
        quoted = t.quoted_tweet.text if t.quoted_tweet else ""
    else:
        quoted = str((t.get("quoted_tweet") or {}).get("text") or "")
    return bool(POLITICAL_RE.search(text) or (quoted and POLITICAL_RE.search(quoted)))


def is_engagement_bait(t: Tweet) -> bool:
    """Giveaways, ads, politics, reply farms, or an impossible reply-to-like ratio."""
    if (
        is_giveaway(t)
        or is_promo(t)
        or is_political(t)
        or is_reply_farm(t)
        or is_reply_flood(t)
        or is_routine_greeting(t)
    ):
        return True
    return t.metrics.replies >= 50_000 and t.metrics.replies >= 50 * max(t.metrics.likes, 1)


def _reply_text(text: str) -> str:
    """A reply that is only a mention and/or a t.co link has no readable comment; skip it."""
    return re.sub(r"https?://\S+|@\w+", "", text).strip()


def has_readable_text(t: Tweet | dict) -> bool:
    """True when the post has text beyond bare URLs and @mentions."""
    text = t.text if isinstance(t, Tweet) else str(t.get("text") or "")
    return bool(_reply_text(text))


def load_ratio_replies(parent_handles: dict[str, str] | None = None) -> dict[str, RatioReply]:
    """Read data/replies/*.json and keep the most-liked usable reply per post."""
    out: dict[str, RatioReply] = {}
    if not REPLIES_DIR.exists():
        return out
    handles = parent_handles or {}
    for path in sorted(REPLIES_DIR.glob("*.json")):
        try:
            raw = json.loads(path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            continue
        opts = raw.get("options") if isinstance(raw.get("options"), dict) else {}
        parent = str(opts.get("tweet") or path.stem)
        m = re.search(r"(\d+)$", parent)
        parent_id = m.group(1) if m else path.stem
        parent_handle = handles.get(parent_id, "")
        ok = []
        for r in extract_items(raw):
            if not isinstance(r, dict) or not r.get("id") or r.get("like_count") is None:
                continue
            if r.get("is_promoted") or r.get("is_probable_spam"):
                continue
            author = r.get("author") if isinstance(r.get("author"), dict) else {}
            handle = str(author.get("handle") or "").lstrip("@")
            if not handle or not _reply_text(str(r.get("text") or "")):
                continue
            if parent_handle and handle.lower() == parent_handle.lower():
                continue
            ok.append(r)
        if not ok:
            continue
        top = max(ok, key=lambda r: int(r.get("like_count") or 0))
        author = top.get("author") if isinstance(top.get("author"), dict) else {}
        handle = str(author.get("handle") or "").lstrip("@")
        tid = str(top["id"])
        try:
            out[parent_id] = RatioReply.model_validate(
                {
                    "id": tid,
                    "url": top.get("url") or f"https://x.com/{handle}/status/{tid}",
                    "text": str(top.get("text") or "").strip(),
                    "likes": int(top.get("like_count") or 0),
                    "author": {
                        "name": str(author.get("name") or handle),
                        "handle": f"@{handle}",
                        "avatar_url": author.get("avatar_url"),
                    },
                    "created_at": top.get("created_at"),
                }
            )
        except (ValueError, ValidationError):
            continue
    return out


def infer_country(location: str | None) -> tuple[str | None, str]:
    """Explicit profile-location match only. Ambiguous or jokey strings stay null."""
    if not location:
        return None, "low"
    if any(w in location for w in HANGUL_KR_NAMES):
        return "KR", "medium"
    if any(w in location for w in HANGUL_KR_CITIES):
        return "KR", "low"
    if any(w in location for w in KANJI_JP_NAMES):
        return "JP", "medium"
    if any(w in location for w in KANJI_JP_CITIES):
        return "JP", "low"
    text = f" {_plain(location)} "
    hits: list[tuple[str, str]] = []
    for code, groups in COUNTRIES.items():
        for word in groups["names"]:
            if re.search(rf"\b{re.escape(word)}\b", text):
                hits.append((code, "medium"))
        for word in groups["cities"]:
            if re.search(rf"\b{re.escape(word)}\b", text):
                hits.append((code, "low"))
    codes = {c for c, _ in hits}
    if len(codes) != 1:
        return None, "low"
    code = codes.pop()
    # A country name is stronger evidence than a city name.
    conf = "medium" if any(c == code and k == "medium" for c, k in hits) else "low"
    return code, conf


CURATION_BUCKETS = (
    "archive_exclude",
    "archive_include",
    "hall_reject",
    "award_veto",
    "award_pick",
    "ratio_include",
)


def load_curation(path: Path) -> dict[str, Any]:
    """Manual review decisions. They select or remove real posts; they never add evidence."""
    out: dict[str, Any] = {key: {} for key in CURATION_BUCKETS}
    out["banned_handles"] = []
    out["roasts"] = {}
    if not path.exists():
        return out
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as e:
        raise SystemExit(f"invalid curation file {path}: {e}")
    for key in CURATION_BUCKETS:
        if isinstance(data.get(key), dict):
            out[key] = data[key]
    banned = data.get("banned_handles")
    if isinstance(banned, list):
        out["banned_handles"] = sorted(
            {str(h).strip().lstrip("@").lower() for h in banned if str(h).strip()}
        )
    roasts = data.get("roasts")
    if isinstance(roasts, dict):
        out["roasts"] = {
            str(k): str(v).strip() for k, v in roasts.items() if str(v).strip()
        }
    return out


AWARD_KEYS = (
    "most_viral",
    "most_controversial",
    "biggest_meltdown",
    "funniest",
    "most_embarrassing",
    "biggest_ratio",
)


def award_pool(key: str, tweets: list[Tweet]) -> list[Tweet]:
    readable = [t for t in tweets if has_readable_text(t)]
    organic = [t for t in readable if not is_engagement_bait(t)]
    if key == "most_controversial":
        return organic
    if key in ("biggest_meltdown", "most_embarrassing"):
        ratioed = [t for t in organic if (t.metrics.quotes + t.metrics.replies) > t.metrics.likes]
        return ratioed or organic
    if key == "biggest_ratio":
        verified = [t for t in readable if t.ratio_reply is not None]
        return verified or organic
    return readable or tweets


def award_score(key: str, t: Tweet) -> float:
    if key == "most_viral":
        return t.metrics.likes
    if key == "most_controversial":
        return t.metrics.replies + t.metrics.quotes
    if key == "biggest_meltdown":
        return t.metrics.quotes + t.metrics.replies
    if key == "funniest":
        return t.metrics.reposts
    if key == "most_embarrassing":
        return t.metrics.quotes / max(t.metrics.likes, 1)
    if t.ratio_reply is not None:
        return t.ratio_reply.likes / max(t.metrics.likes, 1)
    return (t.metrics.replies + t.metrics.quotes) / max(t.metrics.likes, 1)


def tier_awards(tweets: list[Tweet], curation: dict[str, Any] | None = None, log=print) -> None:
    """One real winner per award, one award per handle, with manual pin/veto overrides."""
    curation = curation or {}
    veto = set(curation.get("award_veto") or {})
    picks = curation.get("award_pick") or {}
    used: set[str] = set()
    used_handles: set[str] = set()

    def handle(t: Tweet) -> str:
        return t.author.handle.lstrip("@").lower()

    def pinned_id(key: str) -> str | None:
        value = picks.get(key)
        if isinstance(value, dict):
            value = value.get("id")
        return str(value) if value else None

    for key in AWARD_KEYS:
        pinned = pinned_id(key)
        if pinned:
            candidate = next((t for t in tweets if t.id == pinned), None)
            valid = candidate is not None and candidate.id not in used
            if valid and handle(candidate) in used_handles:
                valid = False
            if valid and key == "biggest_ratio" and candidate.ratio_reply is None and "ratio_win" not in candidate.hall_of_shame_tags:
                valid = False
            if valid:
                candidate.award_tags = [key]
                used.add(candidate.id)
                used_handles.add(handle(candidate))
                continue
            log(f"  curation: ignoring {key} pick {pinned} (missing, duplicate handle, or no verified reply)")

        candidates = [
            t for t in award_pool(key, tweets)
            if t.id not in used and t.id not in veto and handle(t) not in used_handles
        ]
        if not candidates:
            continue
        winner = max(candidates, key=lambda t: award_score(key, t))
        winner.award_tags = [key]
        used.add(winner.id)
        used_handles.add(handle(winner))


def load_discovery_selected() -> list[Tweet]:
    """Validated discovery picks, already filtered by a human before this file was written."""
    if not DISCOVERY_SELECTED.exists():
        return []
    try:
        rows = json.loads(DISCOVERY_SELECTED.read_text(encoding="utf-8"))
    except (OSError, ValueError) as e:
        print(f"ignoring {DISCOVERY_SELECTED.name}: {e}")
        return []
    out: list[Tweet] = []
    for raw in rows if isinstance(rows, list) else []:
        if not isinstance(raw, dict):
            continue
        row = {k: v for k, v in raw.items() if k not in ("bucket", "ratio_score", "curated_reason")}
        try:
            staged = StagedTweet.model_validate(
                {**row, "source_buckets": [f"discovery_{raw.get('bucket', 'pick')}".lower()]}
            )
        except ValidationError as e:
            print(f"  discovery: dropping {row.get('id', '?')}: {e.errors()[0]['msg']}")
            continue
        out.append(Tweet.model_validate(staged.model_dump(mode="json", exclude={"source_buckets"})))
    return out


def apply_context_overrides(tweets: list[Tweet]) -> None:
    if not CONTEXT_OVERRIDES.exists():
        return
    try:
        data = json.loads(CONTEXT_OVERRIDES.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return
    if not isinstance(data, dict):
        return
    by_id = {t.id: t for t in tweets}
    for tid, ctx in data.items():
        t = by_id.get(str(tid))
        if t is None or not isinstance(ctx, dict):
            continue
        try:
            if isinstance(ctx.get("quoted_tweet"), dict):
                t.quoted_tweet = QuotedTweet.model_validate(ctx["quoted_tweet"])
            if isinstance(ctx.get("in_reply_to"), dict):
                t.in_reply_to = ReplyTarget.model_validate(ctx["in_reply_to"])
        except ValidationError as e:
            print(f"  context: ignoring {tid}: {e.errors()[0]['msg']}")


def load_months(allow_partial: bool) -> tuple[list[Tweet], dict[str, int], set[str]]:
    found: list[str] = []
    tweets: dict[str, Tweet] = {}
    costs: dict[str, int] = {}
    ratio_win_ids: set[str] = {
        "2128171745463185471",  # @Heavy_Traffick ("so did Jesus")
        "2117417680097759384",  # @NYCMayor (Mamdani subway video)
        "2118842929145946598",  # @itsbreeze_09 (vs Notch)
        "2104699999645045157",  # @jesu_g3rmz
        "2021138655046402397",  # @LacedbyTears
    }

    for month in MONTHS:
        path = NORM_DIR / f"{month}.json"
        if not path.exists():
            continue
        found.append(month)
        staged = StagedMonth.model_validate(json.loads(path.read_text(encoding="utf-8")))
        for st in staged.tweets:
            if "viral_ratio_replies" in st.source_buckets:
                ratio_win_ids.add(st.id)
            if st.id in tweets:
                continue
            d = st.model_dump(mode="json", exclude={"source_buckets"})
            buckets = set(st.source_buckets)
            # A hall-only tweet that fails the local fave cap AND isn't actually ratioed
            # (replies + quotes <= likes) does not belong in the curated archive.
            if (
                buckets == {"hall_of_shame"}
                and st.metrics.likes >= HALL_ONLY_MAX_FAVES
                and (st.metrics.replies + st.metrics.quotes) <= st.metrics.likes
            ):
                continue
            tweets[st.id] = Tweet.model_validate(d)

        raw = HERE / f"data/raw/{month}.json"
        if raw.exists():
            raw_state = json.loads(raw.read_text(encoding="utf-8"))
            for bs in raw_state.get("buckets", {}).values():
                for page in bs.get("pages", []):
                    cost = page.get("cost")
                    if isinstance(cost, dict) and isinstance(cost.get("credits"), int):
                        costs[month] = costs.get(month, 0) + cost["credits"]

    # Curated discovery picks join the same pool as staged months; duplicates are
    # ignored so a month fetch always wins over a one-off search result.
    for t in load_discovery_selected():
        # Curated picks win over an older monthly copy that may have been filtered
        # as a greeting/promo. The pick has already been reviewed by a human.
        tweets[t.id] = t
    apply_context_overrides(list(tweets.values()))

    missing = [m for m in MONTHS if m not in found]
    if missing and not allow_partial:
        raise SystemExit(
            f"missing normalized months: {', '.join(missing)}\n"
            f"Pass --allow-partial to build from {len(found)} month(s) anyway."
        )
    if not found:
        raise SystemExit(f"no normalized months in {NORM_DIR}")

    return list(tweets.values()), costs, ratio_win_ids


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--allow-partial", action="store_true", help="build even if some months are missing")
    ap.add_argument("--out", type=Path, default=OUT, help=f"output path (default {OUT})")
    ap.add_argument(
        "--curation",
        type=Path,
        default=HERE / "data/curation.json",
        help="manual review decisions (default data/curation.json)",
    )
    args = ap.parse_args()

    tweets, costs, ratio_win_ids = load_months(args.allow_partial)
    tweets.sort(key=lambda t: (t.month, -t.metrics.likes))

    inferred = 0
    for t in tweets:
        override = HANDLE_COUNTRY_OVERRIDES.get(t.author.handle.lstrip("@").lower())
        if override:
            t.country_code = override
            t.country_confidence = "medium"
            continue
        if t.country_code:
            continue
        code, conf = infer_country(t.author.profile_location)
        if code:
            t.country_code = code
            t.country_confidence = conf
            inferred += 1

    # Hall cohort: a real reply out-liked the post. Giveaways and reply farms never qualify.
    replies = load_ratio_replies({t.id: t.author.handle for t in tweets})
    verified: dict[str, RatioReply] = {}
    checked = 0
    rejected = 0
    for t in tweets:
        reply = replies.get(t.id)
        if reply is None:
            continue
        checked += 1
        if is_giveaway(t) or is_reply_farm(t) or reply.likes < 1.5 * max(t.metrics.likes, 1):
            rejected += 1
            continue
        verified[t.id] = reply

    curation = load_curation(args.curation)
    include = set(curation["archive_include"])
    exclude = set(curation["archive_exclude"])
    hall_reject = set(curation["hall_reject"])
    banned = set(curation["banned_handles"])
    # Manual ratio picks: real archive posts a reviewer wants in Ratio Wins.
    # They add no evidence; the tag only decides which section the post appears in.
    ratio_win_ids |= {str(tid) for tid in curation["ratio_include"]}

    kept: list[Tweet] = []
    seen_texts: set[str] = set()
    dropped_curated = dropped_promo = dropped_farm = dropped_giveaway = dropped_banned = dropped_dup = 0
    # Sort by likes descending before deduplicating normalized text so the top copy survives.
    tweets_by_likes = sorted(tweets, key=lambda t: -t.metrics.likes)
    for t in tweets_by_likes:
        if t.author.handle.lstrip("@").lower() in banned:
            dropped_banned += 1
            continue
        if t.id in exclude:
            dropped_curated += 1
            continue
        evidence = verified.get(t.id) if t.id not in hall_reject else None
        if evidence is not None:
            t.ratio_reply = evidence
        # Keep a real ratio even if it is an ad, but drop promo/farm posts from the archive.
        if t.id not in include and evidence is None:
            if is_promo(t):
                dropped_promo += 1
                continue
            if is_giveaway(t):
                dropped_giveaway += 1
                continue
            if is_reply_farm(t) or is_reply_flood(t) or is_routine_greeting(t):
                dropped_farm += 1
                continue
        norm_txt = re.sub(r"https?://\S+|\s+", " ", t.text.lower()).strip()
        if len(norm_txt) >= 15 and norm_txt in seen_texts:
            dropped_dup += 1
            continue
        if len(norm_txt) >= 15:
            seen_texts.add(norm_txt)
        kept.append(t)
    kept.sort(key=lambda t: (t.month, -t.metrics.likes))
    tweets = kept

    for t in tweets:
        roast = curation["roasts"].get(t.id)
        if roast:
            t.editorial_roast = roast

    by_id = {t.id: t.text for t in tweets}
    pt_path = HERE / "data/parent_texts.json"
    if pt_path.exists():
        try:
            by_id.update(json.loads(pt_path.read_text(encoding="utf-8")))
        except (OSError, ValueError):
            pass
    for t in tweets:
        if t.in_reply_to and not t.in_reply_to.text and t.in_reply_to.id in by_id:
            t.in_reply_to.text = by_id[t.in_reply_to.id]

    hall_ranked = sorted(
        (t for t in tweets if t.ratio_reply is not None),
        key=lambda t: -(t.ratio_reply.likes / max(t.metrics.likes, 1)),
    )
    top3_hall_ids = {t.id for t in hall_ranked[:3]}
    hall_ids = {t.id for t in hall_ranked}
    for t in tweets:
        if t.id in top3_hall_ids:
            t.hall_of_shame_tags = ["ratio_win"]
        elif t.id in ratio_win_ids:
            t.hall_of_shame_tags = ["ratio_win"]

    tier_awards(tweets, curation)

    month_likes: dict[str, int] = {}
    for t in tweets:
        month_likes[t.month] = month_likes.get(t.month, 0) + t.metrics.likes
    most_viral_month = max(month_likes, key=month_likes.get) if month_likes else None

    doc = Wrapped.model_validate(
        {
            "meta": {
                "year": 2026,
                "generated_at": datetime.now(timezone.utc).isoformat(),
                "total_tweets_analyzed": len(tweets),
                "countries_covered": len({t.country_code for t in tweets if t.country_code}),
                "most_viral_month": most_viral_month,
            },
            "tweets": [t.model_dump(mode="json") for t in tweets],
            "monthly_summaries": [],
            "country_recaps": [],
        }
    )

    args.out.parent.mkdir(parents=True, exist_ok=True)
    tmp = args.out.with_suffix(args.out.suffix + ".tmp")
    tmp.write_text(doc.model_dump_json(indent=2), encoding="utf-8")
    tmp.replace(args.out)

    spent = sum(costs.values())
    print(f"wrote {args.out}")
    print(f"  months:   {len(month_likes)} / 12")
    print(f"  tweets:   {len(tweets)}")
    print(f"  countries:{doc.meta.countries_covered} ({inferred} inferred from profile location)")
    print(f"  hall:     {len(hall_ids)} (from {checked} reply pages, {rejected} failed verification)")
    if dropped_promo or dropped_giveaway or dropped_farm or dropped_banned or dropped_curated or dropped_dup:
        print(
            f"  filtered: {dropped_promo} promo, {dropped_giveaway} giveaway, "
            f"{dropped_farm} reply farm, {dropped_banned} banned handle, "
            f"{dropped_curated} manual exclude, {dropped_dup} duplicate text"
        )
    manual = sum(len(v) for v in curation.values())
    if manual:
        print(f"  curation: {manual} manual decision(s), {len(curation['roasts'])} roast(s)")
    print(f"  credits:  {spent} across fetched months")
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except ValidationError as e:
        print(f"INVALID wrapped document ({e.error_count()} errors)", file=sys.stderr)
        for err in e.errors()[:10]:
            print("  ", ".".join(map(str, err["loc"])), "-", err["msg"], file=sys.stderr)
        sys.exit(1)
