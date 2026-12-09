#!/usr/bin/env python3
"""Fetch one month of 2026 from Lobstr, with checkpoint/resume, then normalize.

  python fetch_month.py --month 2026-01 --dry-run                      # plan only, no key needed, no credits
  python fetch_month.py --month 2026-01 --buckets global_viral --max-pages 1   # cheapest real smoke test
  python fetch_month.py --month 2026-01                                # full month (asks to confirm)
"""
from __future__ import annotations

import argparse
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

from dotenv import load_dotenv

from config import MONTH_RE, BucketSpec, build_buckets, month_range
from lobstr_client import LobstrClient, LobstrError, extract_items, extract_next_call, resolve_account_id
from normalize import normalize_month, write_json

HERE = Path(__file__).resolve().parent
RAW_DIR, NORM_DIR, REJ_DIR = HERE / "data/raw", HERE / "data/normalized", HERE / "data/rejects"


def load_checkpoint(path: Path, month: str) -> dict:
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    return {"month": month, "created_at": datetime.now(timezone.utc).isoformat(), "buckets": {}}


def run_buckets(client, account_id: str, buckets: list[BucketSpec], state: dict, ckpt: Path,
                max_pages: int, max_requests: int, log=print) -> int:
    """Fetch pages bucket by bucket. Saves after EVERY page so interrupted runs never re-spend credits.

    v2 gives the whole next call in `next`; an empty page is not the end of a search.
    """
    used = 0
    for b in buckets:
        bs = state["buckets"].setdefault(b.name, {"query": b.query, "pages": [], "next": None, "done": False})
        if bs["pages"] and bs["query"] != b.query:
            raise LobstrError(f"{b.name}: query changed since checkpoint (thresholds edited?). Re-run with --reset to start this month over.")
        bs["query"] = b.query
        while not bs["done"]:
            if len(bs["pages"]) >= max_pages:
                log(f"  {b.name}: stopped at --max-pages {max_pages} (more available; raise it to continue)")
                break
            if used >= max_requests:
                log(f"  request cap ({max_requests}) reached; stopping. Re-run to resume.")
                return used
            nxt = bs.get("next") if isinstance(bs.get("next"), dict) else None
            resp = client.search(b.query, account=account_id, tab="top", next_call=nxt)
            used += 1
            bs["pages"].append(resp)
            items = extract_items(resp)
            following = extract_next_call(resp)
            if following == nxt:  # defensive: never loop on the same cursor
                following = None
            bs["next"], bs["done"] = following, following is None
            write_json(ckpt, state)
            cost = resp.get("cost", {}).get("credits") if isinstance(resp.get("cost"), dict) else None
            log(f"  {b.name}: page {len(bs['pages'])} -> {len(items)} items"
                f"{' (end)' if bs['done'] else ' (more)'} · {cost if cost is not None else '-'} credit(s)")
    return used


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--month", required=True, help="YYYY-MM, 2026-01 .. 2026-12")
    ap.add_argument("--dry-run", action="store_true", help="print the query plan; no network, no key, no writes")
    ap.add_argument("--buckets", help="comma list of bucket names or prefixes (e.g. global_viral,country_IN)")
    ap.add_argument("--max-pages", type=int, default=5, help="max pages per bucket (default 5)")
    ap.add_argument("--max-requests", type=int, default=80, help="hard cap on API calls this run (default 80)")
    ap.add_argument("--reset", action="store_true", help="discard this month's checkpoint")
    ap.add_argument("--normalize-only", action="store_true", help="skip fetching; just rebuild normalized output from the raw file")
    ap.add_argument("--provider", choices=("lobstr", "scrapebadger"), default="lobstr", help="API provider (default lobstr)")
    ap.add_argument("-y", "--yes", action="store_true", help="skip the confirmation prompt")
    args = ap.parse_args(argv)

    load_dotenv(HERE / ".env")
    if not MONTH_RE.match(args.month):
        ap.error("--month must be 2026-01 .. 2026-12")
    buckets = build_buckets(args.month)
    if args.buckets:
        wanted = [w.strip() for w in args.buckets.split(",") if w.strip()]
        buckets = [b for b in buckets if any(b.name == w or b.name.startswith(w) for w in wanted)]
        if not buckets:
            ap.error("--buckets matched nothing")

    since, until = month_range(args.month)
    worst_case = min(args.max_requests, len(buckets) * args.max_pages)
    print(f"Month {args.month}  window [{since}, {until})  buckets={len(buckets)}  "
          f"calls this run: <= {worst_case} (~{worst_case} credits, 20 tweets/page)")
    print("Empty pages, failed calls and rate-limited calls are free.")
    for b in buckets:
        print(f"  - {b.name:<16} {b.query}")
    if args.dry_run:
        print("\n--dry-run: nothing fetched, nothing written.")
        return 0

    ckpt = RAW_DIR / f"{args.month}.json"
    if args.reset and ckpt.exists():
        ckpt.unlink()
    state = load_checkpoint(ckpt, args.month)

    if not args.normalize_only:
        if not args.yes:
            if input(f"\nThis can use up to {worst_case} Lobstr calls (<= {worst_case} credits). Continue? [y/N] ").strip().lower() != "y":
                return 1
        try:
            if args.provider == "scrapebadger":
                from scrapebadger_client import ScrapeBadgerClient

                client = ScrapeBadgerClient(os.getenv("SCRAPEBADGER_API_KEY", ""))
                account_id = "scrapebadger"
            else:
                client = LobstrClient(os.getenv("LOBSTR_API_KEY", ""), os.getenv("LOBSTR_BASE_URL") or "https://api.lobstr.io/v2")
                account_id = resolve_account_id(client, os.getenv("LOBSTR_ACCOUNT_ID") or None)
            print(f"Using X account {account_id}")
            used = run_buckets(client, account_id, buckets, state, ckpt, args.max_pages, args.max_requests)
        except (LobstrError, RuntimeError) as e:
            print(f"ERROR: {e}", file=sys.stderr)
            return 2
        print(f"Calls used this run: {used}")

    staged, stats, rejects = normalize_month(args.month, state)
    write_json(NORM_DIR / f"{args.month}.json", json.loads(staged.model_dump_json()))
    write_json(REJ_DIR / f"{args.month}.json", rejects)
    print(f"\nNormalized -> data/normalized/{args.month}.json")
    for k, v in sorted(stats.items()):
        print(f"  {k}: {v}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
