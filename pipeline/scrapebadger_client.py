"""ScrapeBadger Twitter/X API v1 client, shaped to match LobstrClient's envelope."""
from __future__ import annotations

import re
from typing import Any

import requests

DEFAULT_BASE = "https://scrapebadger.com/v1/twitter"


def _adapt_tweet(item: dict) -> dict:
    """Ensure flat ScrapeBadger tweet fields also expose author/like_count/url."""
    if not isinstance(item, dict):
        return item
    out = dict(item)
    handle = str(out.get("username") or out.get("screen_name") or "").lstrip("@")
    tid = str(out.get("id") or out.get("id_str") or "")
    if "author" not in out and handle:
        out["author"] = {
            "id": out.get("user_id"),
            "handle": handle,
            "name": out.get("user_name") or handle,
            "avatar_url": out.get("user_profile_image_url"),
            "description": out.get("user_description"),
            "location": out.get("user_location"),
        }
    if "like_count" not in out and out.get("favorite_count") is not None:
        out["like_count"] = out["favorite_count"]
    if "url" not in out and handle and tid.isdigit():
        out["url"] = f"https://x.com/{handle}/status/{tid}"
    return out


class ScrapeBadgerClient:
    def __init__(
        self,
        api_key: str,
        base_url: str = DEFAULT_BASE,
        timeout: int = 60,
        session: requests.Session | None = None,
    ):
        if not api_key:
            raise RuntimeError("SCRAPEBADGER_API_KEY is empty. Fill it in pipeline/.env")
        self.base = base_url.rstrip("/")
        self.timeout = timeout
        self.s = session or requests.Session()
        self.s.headers.update({"x-api-key": api_key})
        # Exact charge from the last successful call, per the X-Credits-Used header.
        self.last_credits: int | None = None

    def _get(self, path: str, params: dict[str, Any] | None = None) -> dict:
        r = self.s.get(f"{self.base}{path}", params=params or {}, timeout=self.timeout)
        if not r.ok:
            raise RuntimeError(f"ScrapeBadger {path} -> HTTP {r.status_code}: {r.text[:300]}")
        used = r.headers.get("X-Credits-Used")
        self.last_credits = int(used) if used and str(used).isdigit() else None
        return r.json()

    def get_tweet(self, tweet_id: str) -> dict:
        tid = re.search(r"(\d+)$", str(tweet_id)).group(1)
        return _adapt_tweet(self._get(f"/tweets/tweet/{tid}"))

    def search(
        self,
        query: str | None = None,
        account: str | None = None,
        tab: str = "top",
        cursor: str | None = None,
        next_call: dict | None = None,
    ) -> dict:
        opts = dict((next_call or {}).get("options") or {})
        q = opts.get("query") or query
        cur = opts.get("cursor") or cursor
        qtype = "Latest" if str(opts.get("tab") or tab).lower() == "latest" else "Top"
        params: dict[str, Any] = {"query": q, "query_type": qtype, "count": 20}
        if cur:
            params["cursor"] = cur
        raw = self._get("/tweets/advanced_search", params)
        items = [_adapt_tweet(x) for x in (raw.get("data") or [])]
        nxt_cur = raw.get("next_cursor")
        nxt = (
            {
                "source": "scrapebadger",
                "operation": "tweets/advanced_search",
                "options": {"query": q, "tab": qtype.lower(), "cursor": nxt_cur},
            }
            if nxt_cur
            else None
        )
        credits = self.last_credits if items else 0
        if credits is None and items:
            credits = 1 + len(items)
        return {
            "status": "succeeded",
            "count": len(items),
            "results": items,
            "next": nxt,
            "cost": {"credits": credits},
        }

    def replies(
        self,
        tweet: str,
        account: str | None = None,
        cursor: str | None = None,
        next_call: dict | None = None,
    ) -> dict:
        opts = dict((next_call or {}).get("options") or {})
        tid = re.search(r"(\d+)$", str(opts.get("tweet") or tweet)).group(1)
        cur = opts.get("cursor") or cursor
        params = {"cursor": cur} if cur else {}
        raw = self._get(f"/tweets/tweet/{tid}/replies", params)
        items = [_adapt_tweet(x) for x in (raw.get("data") or [])]
        nxt_cur = raw.get("next_cursor")
        nxt = (
            {
                "source": "scrapebadger",
                "operation": "tweets/replies",
                "options": {"tweet": tid, "cursor": nxt_cur},
            }
            if nxt_cur
            else None
        )
        credits = self.last_credits if items else 0
        if credits is None and items:
            credits = 1 + len(items)
        return {
            "status": "succeeded",
            "count": len(items),
            "results": items,
            "next": nxt,
            "options": {"tweet": tid},
            "cost": {"credits": credits},
        }
