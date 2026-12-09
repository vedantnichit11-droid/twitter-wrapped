"""Raw Lobstr responses -> validated, deduplicated StagedMonth.

Field mapping is deliberately tolerant (several candidate key names per field) because the raw
response shape is confirmed by probe.py, not assumed. Every drop is counted by reason.
"""
from __future__ import annotations

import html
import json
import re
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional

from pydantic import ValidationError

from lobstr_client import extract_items
from schema import StagedMonth, StagedTweet


def pick(d: Any, *keys: str, default: Any = None) -> Any:
    if not isinstance(d, dict):
        return default
    for k in keys:
        if d.get(k) is not None:
            return d[k]
    return default


def to_int(v: Any) -> Optional[int]:
    if v is None or isinstance(v, bool):
        return None
    if isinstance(v, (int, float)):
        return int(v)
    if isinstance(v, str):
        s = v.replace(",", "").strip()
        return int(float(s)) if re.fullmatch(r"\d+(\.\d+)?", s) else None
    return None


def parse_dt(v: Any) -> Optional[datetime]:
    if v is None:
        return None
    try:
        if isinstance(v, (int, float)):
            return datetime.fromtimestamp(v / 1000 if v > 1e11 else v, tz=timezone.utc)
        s = str(v).strip()
        if re.fullmatch(r"\d{9,13}", s):
            return parse_dt(int(s))
        try:
            return datetime.strptime(s, "%a %b %d %H:%M:%S %z %Y").astimezone(timezone.utc)
        except ValueError:
            dt = datetime.fromisoformat(s.replace("Z", "+00:00"))
            return (dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)).astimezone(timezone.utc)
    except (ValueError, OverflowError, OSError):
        return None


def _metric(item: dict, *names: str) -> Optional[int]:
    for src in (item, item.get("metrics"), item.get("public_metrics"), item.get("stats"), item.get("engagement")):
        v = to_int(pick(src, *names))
        if v is not None:
            return v
    return None


def _topics(item: dict) -> list[str]:
    """Real hashtags only (plus any smart tags Lobstr returns); never invented topics."""
    raw: list = []
    for key in ("hashtags", "smart_tags"):
        v = item.get(key)
        if isinstance(v, list):
            raw.extend(v)
    out = [str(t).strip().lstrip("#") for t in raw if isinstance(t, str) and t.strip().lstrip("#")]
    return list(dict.fromkeys(out))[:5]


def _media(item: dict) -> list[str]:
    """v2: media[] = {id, type, url, page_url, width, height, alt_text, duration_ms, video_url}.

    `url` is the image, or a video's poster. Fall back to the page/video file.
    """
    raw = pick(item, "media", "media_urls", "images", "photos", default=[]) or []
    out: list[str] = []
    for m in raw if isinstance(raw, list) else []:
        u = m if isinstance(m, str) else pick(
            m, "url", "media_url_https", "media_url", "thumbnail_url", "preview_image_url",
            "page_url", "video_url", "src",
        )
        if isinstance(u, str) and u.startswith("http"):
            out.append(u)
    return list(dict.fromkeys(out))


def _reply_target(item: dict) -> Optional[dict]:
    irt = item.get("in_reply_to")
    if isinstance(irt, dict):
        rid = str(irt.get("tweet_id") or irt.get("id") or "")
        rhandle = str(irt.get("handle") or irt.get("screen_name") or "").lstrip("@")
    else:
        rid = str(item.get("in_reply_to_status_id") or "")
        rhandle = str(item.get("in_reply_to_screen_name") or "").lstrip("@")
    if not rid.isdigit() or not rhandle:
        return None
    return {
        "id": rid,
        "handle": f"@{rhandle}",
        "url": f"https://x.com/{rhandle}/status/{rid}",
    }


def _quoted_tweet(item: dict) -> Optional[dict]:
    qt = pick(item, "quoted_tweet", "quoted_status")
    if not isinstance(qt, dict):
        return None
    qtid = pick(qt, "id_str", "id", "tweet_id", "rest_id")
    qtid = str(qtid) if qtid is not None else ""
    if not qtid.isdigit():
        return None
    qt_text = pick(qt, "text", "full_text", "content", "tweet_text")
    if not isinstance(qt_text, str) or not qt_text.strip():
        return None
    qa = pick(qt, "author", "user", "user_info", "core", default={}) or {}
    qhandle = pick(qa, "handle", "screen_name", "username", "user_name") or pick(qt, "username", "screen_name")
    if not qhandle:
        return None
    qhandle = str(qhandle)
    qurl = pick(qt, "url")
    if not (isinstance(qurl, str) and re.fullmatch(r"https://(?:x|twitter)\.com/[^/\s]+/status/" + re.escape(qtid), qurl)):
        qurl = f"https://x.com/{qhandle.lstrip('@')}/status/{qtid}"
    return {
        "id": qtid,
        "url": qurl,
        "text": html.unescape(qt_text.strip()),
        "author": {
            "name": str(pick(qa, "name", "display_name", "full_name", default=qhandle)),
            "handle": qhandle,
            "avatar_url": pick(qa, "avatar_url", "profile_image_url_https", "profile_image_url", "avatar"),
        },
        "media_urls": _media(qt),
        "created_at": parse_dt(pick(qt, "created_at", "createdAt", "date", "timestamp", "created")),
    }


def to_tweet_dict(item: dict) -> tuple[Optional[dict], Optional[str]]:
    """Returns (dict ready for StagedTweet, None) or (None, reject_reason)."""
    tid = pick(item, "id_str", "id", "tweet_id", "rest_id")
    tid = str(tid) if tid is not None else ""
    if not tid.isdigit():
        return None, "missing_id"
    text = pick(item, "text", "full_text", "content", "tweet_text")
    if not isinstance(text, str) or not text.strip():
        return None, "missing_text"
    # v2 marks reposts with retweeted_tweet, and ads with is_promoted.
    # Ads are excluded: they are not organic virality and would distort the awards.
    if item.get("retweeted_tweet") is not None or item.get("is_retweet") or text.startswith("RT @"):
        return None, "retweet"
    if item.get("is_promoted") or item.get("is_paid_promotion"):
        return None, "promoted"

    a = pick(item, "author", "user", "user_info", "core", default={}) or {}
    handle = pick(a, "handle", "screen_name", "username", "user_name") or pick(item, "username", "screen_name", "user_screen_name")
    if not handle:
        return None, "missing_handle"
    handle = str(handle)
    created = parse_dt(pick(item, "created_at", "createdAt", "date", "timestamp", "created"))
    if created is None:
        return None, "bad_created_at"
    likes = _metric(item, "like_count", "likes", "favorite_count", "favorites", "favourite_count")
    if likes is None:
        return None, "missing_likes"

    # Prefer X's own canonical URL (the handle may have been renamed since); it must be a plain link.
    url = pick(item, "url")
    if not (isinstance(url, str) and re.fullmatch(r"https://(?:x|twitter)\.com/[^/\s]+/status/" + re.escape(tid), url)):
        url = f"https://x.com/{handle.lstrip('@')}/status/{tid}"

    d = {
        "id": tid,
        "url": url,
        "created_at": created,
        "month": created.strftime("%Y-%m"),
        "author": {
            "name": str(pick(a, "name", "display_name", "full_name", default=handle)),
            "handle": handle,
            "avatar_url": pick(a, "avatar_url", "profile_image_url_https", "profile_image_url", "avatar", "profile_image"),
            "bio": pick(a, "description", "bio"),
            "profile_location": pick(a, "location", "profile_location"),
        },
        "text": html.unescape(text.strip()),
        "media_urls": _media(item),
        "topics": _topics(item),
        "metrics": {
            "likes": likes,
            "reposts": _metric(item, "reposts", "retweet_count", "retweets", "repost_count") or 0,
            "replies": _metric(item, "replies", "reply_count") or 0,
            "quotes": _metric(item, "quotes", "quote_count") or 0,
            "views": _metric(item, "views", "view_count", "impressions", "impression_count"),
        },
        "language": pick(item, "language", "lang"),
        "in_reply_to": _reply_target(item),
        "quoted_tweet": _quoted_tweet(item),
    }
    return d, None


def normalize_month(month: str, checkpoint: dict) -> tuple[StagedMonth, dict, list[dict]]:
    stats: Counter = Counter()
    rejects: list[dict] = []
    merged: dict[str, dict] = {}

    for bname, bs in checkpoint.get("buckets", {}).items():
        for page in bs.get("pages", []):
            for item in extract_items(page):
                stats["raw_items"] += 1
                d, why = to_tweet_dict(item)
                if d is None:
                    stats[f"rejected:{why}"] += 1
                    rejects.append({"bucket": bname, "reason": why, "id": item.get("id") or item.get("id_str")})
                    continue
                if d["month"] != month:
                    stats["rejected:outside_month"] += 1
                    rejects.append({"bucket": bname, "reason": "outside_month", "id": d["id"], "created_at": d["created_at"].isoformat()})
                    continue
                if d["id"] in merged:
                    stats["duplicates_merged"] += 1
                    if bname not in merged[d["id"]]["source_buckets"]:
                        merged[d["id"]]["source_buckets"].append(bname)
                    continue
                d["source_buckets"] = [bname]
                merged[d["id"]] = d

    tweets: list[StagedTweet] = []
    for d in merged.values():
        try:
            tweets.append(StagedTweet.model_validate(d))
        except ValidationError as e:
            err = e.errors()[0]
            stats["rejected:schema"] += 1
            rejects.append({"id": d["id"], "reason": "schema", "loc": ".".join(map(str, err["loc"])), "msg": err["msg"]})

    stats["kept"] = len(tweets)
    tweets.sort(key=lambda t: t.metrics.likes, reverse=True)
    staged = StagedMonth(month=month, fetched_at=datetime.now(timezone.utc), stats=dict(stats), tweets=tweets)
    return staged, dict(stats), rejects


def write_json(path: Path, obj: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(obj, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(path)
