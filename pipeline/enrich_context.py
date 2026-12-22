#!/usr/bin/env python3
"""Restore quote/reply context that a search result does not carry.

  python enrich_context.py                 # selected discovery picks + award posts
  python enrich_context.py --extra id1,id2 # also enrich specific posts

ScrapeBadger's search and detail endpoints return `is_quote_status` and
`quoted_status_id` but not the quoted tweet itself. This script fetches those
parent tweets (1 credit each, detail is 1 credit) and writes
`data/context_overrides.json`, which build_wrapped.py applies to the matching
ids. Every field comes from the API; the script only attaches real context.
"""
from __future__ import annotations

import argparse
import json
import os
import pathlib
import sys

from dotenv import load_dotenv

from normalize import to_tweet_dict
from scrapebadger_client import ScrapeBadgerClient

HERE = pathlib.Path(__file__).resolve().parent
SELECTED = HERE / "data/discovery_selected.json"
OVERRIDES = HERE / "data/context_overrides.json"
CHECKED = HERE / "data/context_checked.json"
AWARDS = [
    "2057496655381860753",  # biggest_meltdown
    "2073901686410608901",  # most_viral
    "2078966606965641685",  # funniest
    "2072289330287222812",  # most_controversial
    "2117417680097759384",  # biggest_ratio
    "2119350746483188110",  # most_embarrassing
    "2021138655046402397",  # owner's pick
]


def quote_from(detail: dict) -> dict | None:
    d, why = to_tweet_dict(detail)
    if d is None:
        return None
    return {
        "id": d["id"],
        "url": d["url"],
        "text": d["text"],
        "author": d["author"],
        "media_urls": d["media_urls"],
        "created_at": d["created_at"],
    }


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--extra", help="comma-separated additional tweet ids")
    ap.add_argument("--only", help="comma-separated ids to enrich instead of all")
    ap.add_argument("--dry-run", action="store_true", help="list ids; no network")
    args = ap.parse_args()

    load_dotenv(HERE / ".env")
    key = os.getenv("SCRAPEBADGER_API_KEY", "").strip()
    if not key:
        sys.exit("SCRAPEBADGER_API_KEY is not set")

    if args.only:
        ids = [x.strip() for x in args.only.split(",") if x.strip()]
    else:
        ids = [t["id"] for t in json.loads(SELECTED.read_text(encoding="utf-8"))] if SELECTED.exists() else []
        ids += AWARDS
        if args.extra:
            ids += [x.strip() for x in args.extra.split(",") if x.strip()]
    ids = list(dict.fromkeys(ids))
    overrides: dict[str, dict] = {}
    checked: set[str] = set()
    if OVERRIDES.exists():
        overrides = json.loads(OVERRIDES.read_text(encoding="utf-8"))
    if CHECKED.exists():
        checked = set(json.loads(CHECKED.read_text(encoding="utf-8")))
    checked |= set(overrides)
    if not args.only:
        ids = [i for i in ids if i not in checked]
    print(f"{len(ids)} posts to check")
    if args.dry_run:
        print("\n".join(ids))
        return 0

    def save() -> None:
        tmp = OVERRIDES.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(overrides, ensure_ascii=False, indent=2, default=str), encoding="utf-8")
        tmp.replace(OVERRIDES)
        tmp = CHECKED.with_suffix(".json.tmp")
        tmp.write_text(json.dumps(sorted(checked), indent=2), encoding="utf-8")
        tmp.replace(CHECKED)

    client = ScrapeBadgerClient(key, timeout=120)
    credits = 0
    for i, tid in enumerate(ids, 1):
        try:
            detail = client.get_tweet(tid)
        except Exception as e:
            print(f"[{i:3d}/{len(ids)}] {tid}: detail failed ({e})")
            continue
        credits += int(client.last_credits or 0)
        ctx: dict = {}
        if detail.get("is_quote_status") and detail.get("quoted_status_id"):
            qid = str(detail["quoted_status_id"])
            try:
                parent = client.get_tweet(qid)
                credits += int(client.last_credits or 0)
                qt = quote_from(parent)
                if qt:
                    ctx["quoted_tweet"] = qt
            except Exception as e:
                print(f"  quote {qid} failed: {e}")
        if detail.get("in_reply_to_status_id") and detail.get("in_reply_to_screen_name"):
            rid = str(detail["in_reply_to_status_id"])
            try:
                parent = client.get_tweet(rid)
                credits += int(client.last_credits or 0)
                pd, _ = to_tweet_dict(parent)
                if pd:
                    ctx["in_reply_to"] = {
                        "id": pd["id"],
                        "handle": pd["author"]["handle"],
                        "url": pd["url"],
                        "text": pd["text"],
                    }
            except Exception as e:
                print(f"  reply {rid} failed: {e}")
        checked.add(tid)
        if ctx:
            overrides[tid] = ctx
            print(
                f"[{i:3d}/{len(ids)}] {tid}: "
                f"{'quote @'+ctx['quoted_tweet']['author']['handle'] if 'quoted_tweet' in ctx else ''}"
                f"{' reply @'+ctx['in_reply_to']['handle'] if 'in_reply_to' in ctx else ''}"
                f" · {credits} credits"
            )
        else:
            print(f"[{i:3d}/{len(ids)}] {tid}: no context · {credits} credits")
        if i % 10 == 0:
            save()

    save()
    print(f"wrote {OVERRIDES} ({len(overrides)} with context) · {credits} credits")
    return 0


if __name__ == "__main__":
    sys.exit(main())
