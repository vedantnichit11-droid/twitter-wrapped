#!/usr/bin/env python3
"""Fetch the most-liked reply for the strongest Hall of Shame candidates.

  python fetch_ratio_replies.py --dry-run          # show the candidate list, no credits
  python fetch_ratio_replies.py --limit 18 -y      # 1 credit per tweet

The hall used to rank by raw reply counts, which promoted giveaways and reply farms.
This step picks posts that look like real ratios (high quotes-per-like, no giveaway
text, one per author), reads one page of X's ranked replies, and saves the whole
answer to data/replies/<tweet_id>.json. build_wrapped.py then keeps only the replies
that out-liked the original post.

Each call is 1 credit (about 35 replies). Empty/failed/rate-limited calls are free.
Checkpoints mean re-running never pays for a tweet twice.
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
from pathlib import Path

from dotenv import load_dotenv

from build_wrapped import has_readable_text, is_giveaway, is_promo, is_reply_farm, is_reply_flood, is_reply_prompt
from lobstr_client import LobstrClient, LobstrError, extract_items
from normalize import write_json

HERE = Path(__file__).resolve().parent
WRAPPED = HERE.parent / "web/src/data/wrapped_2026.json"
REPLIES_DIR = HERE / "data/replies"


def pick_top_reply(items: list[dict], parent_handle: str) -> dict | None:
    """The most-liked real reply by someone other than the original author."""
    me = parent_handle.lstrip("@").lower()
    ok = []
    for r in items:
        if not isinstance(r, dict) or not r.get("id") or r.get("like_count") is None:
            continue
        if r.get("is_promoted") or r.get("is_probable_spam"):
            continue
        handle = str((r.get("author") or {}).get("handle") or "").lstrip("@").lower()
        if not handle or handle == me:
            continue
        if not re.sub(r"https?://\S+|@\w+", "", str(r.get("text") or "")).strip():
            continue
        ok.append(r)
    return max(ok, key=lambda r: int(r.get("like_count") or 0)) if ok else None


def candidates(tweets: list[dict], limit: int) -> list[dict]:
    pool = [
        t
        for t in tweets
        if (t.get("hall_of_shame_tags") or t["metrics"].get("ratio_score", 0) >= 0.8)
        and not is_giveaway(t)
        and not is_promo(t)
        and not is_reply_farm(t)
        and not is_reply_flood(t)
        and not is_reply_prompt(t)
        and has_readable_text(t)
        and t["metrics"]["quotes"] > 0
    ]
    pool.sort(key=lambda t: -(t["metrics"]["quotes"] / max(t["metrics"]["likes"], 1)))
    seen: set[str] = set()
    out: list[dict] = []
    for t in pool:
        handle = t["author"]["handle"].lower()
        if handle in seen:
            continue
        seen.add(handle)
        out.append(t)
        if len(out) >= limit:
            break
    return out


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--limit", type=int, default=18, help="new tweets to fetch (default 18)")
    ap.add_argument("--max-calls", type=int, default=None, help="hard cap on calls (default: --limit)")
    ap.add_argument("--only", help="comma-separated tweet ids to fetch instead of auto-selecting")
    ap.add_argument("--dry-run", action="store_true", help="print candidates; no network, no key, no writes")
    ap.add_argument("--provider", choices=("lobstr", "scrapebadger"), default="lobstr", help="API provider (default lobstr)")
    ap.add_argument("-y", "--yes", action="store_true", help="skip the confirmation prompt")
    args = ap.parse_args(argv)

    load_dotenv(HERE / ".env")
    data = json.loads(WRAPPED.read_text(encoding="utf-8"))
    tweets = data["tweets"]

    if args.only:
        wanted = [x.strip() for x in args.only.split(",") if x.strip()]
        by_id = {t["id"]: t for t in tweets}
        chosen = [by_id[i] for i in wanted if i in by_id]
    else:
        chosen = candidates(tweets, args.limit)

    REPLIES_DIR.mkdir(parents=True, exist_ok=True)
    todo = [t for t in chosen if not (REPLIES_DIR / f"{t['id']}.json").exists()]
    max_calls = min(args.max_calls or args.limit, len(todo))

    print(f"{len(chosen)} candidates, {len(chosen) - len(todo)} already checked, {max_calls} to fetch")
    for i, t in enumerate(todo[:max_calls], start=1):
        m = t["metrics"]
        qr = m["quotes"] / max(m["likes"], 1)
        print(
            f"  {i:2d}. {t['author']['handle']:<18} L={m['likes']:>7} R={m['replies']:>8} "
            f"Q={m['quotes']:>6} q/l={qr:.2f} | {t['text'][:58].replace(chr(10), ' ')}"
        )
    print(f"\nWorst case: {max_calls} credits. Empty/failed/rate-limited calls are free.")
    if args.dry_run:
        print("--dry-run: nothing fetched, nothing written.")
        return 0
    if not todo:
        print("Nothing to fetch.")
        return 0
    if not args.yes and input("\nContinue? [y/N] ").strip().lower() != "y":
        return 1

    if args.provider == "scrapebadger":
        from scrapebadger_client import ScrapeBadgerClient

        client = ScrapeBadgerClient(os.getenv("SCRAPEBADGER_API_KEY", ""))
    else:
        client = LobstrClient(os.getenv("LOBSTR_API_KEY", ""), os.getenv("LOBSTR_BASE_URL") or "https://api.lobstr.io/v2")
    spent = 0
    calls = 0
    for t in todo:
        if calls >= max_calls:
            break
        calls += 1
        tid = t["id"]
        try:
            resp = client.replies(tid)
        except (LobstrError, RuntimeError) as e:
            print(f"  {t['author']['handle']}: ERROR {e} (free)")
            continue

        write_json(REPLIES_DIR / f"{tid}.json", resp)
        cost = (resp.get("cost") or {}).get("credits")
        spent += int(cost or 0)
        top = pick_top_reply(extract_items(resp), t["author"]["handle"])
        if not top:
            print(f"  {t['author']['handle']}: no usable reply ({cost} credit)")
            continue
        likes = int(top.get("like_count") or 0)
        beats = "OUT-LIKES" if likes > t["metrics"]["likes"] else "does not out-like"
        print(
            f"  {t['author']['handle']}: top reply {likes} likes vs {t['metrics']['likes']} "
            f"({beats}) · {cost} credit(s) · {(top.get('author') or {}).get('handle')}"
        )

    print(f"\nCalls: {calls} · credits: {spent} · saved to {REPLIES_DIR}")
    print("Rebuild with: python build_wrapped.py")
    return 0


if __name__ == "__main__":
    sys.exit(main())
