#!/usr/bin/env python3
"""Verify the Lobstr API v2 shape BEFORE spending credits.

  python probe.py            # GET /v2/accounts only (free)
  python probe.py --search   # also ONE x/tweets/search call (1 credit) and its mapping

The search is one page of 20 tweets. It prints the run envelope, the cost, the
next cursor, and how the first three tweets map to our schema.
"""
import argparse
import json
import os
import sys
from pathlib import Path

from dotenv import load_dotenv

from lobstr_client import (LobstrClient, LobstrError, extract_cursor, extract_items,
                           resolve_account_id)
from normalize import to_tweet_dict

HERE = Path(__file__).resolve().parent
load_dotenv(HERE / ".env")

# Small, cheap probe query. X operators are passed through as typed.
PROBE_QUERY = "min_faves:100000 -filter:replies since:2026-01-01 until:2026-02-01"


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--search", action="store_true", help="also run ONE search (1 credit)")
    ap.add_argument("--query", default=PROBE_QUERY, help="search to probe with --search")
    args = ap.parse_args()

    try:
        c = LobstrClient(os.getenv("LOBSTR_API_KEY", ""),
                         os.getenv("LOBSTR_BASE_URL") or "https://api.lobstr.io/v2")

        accounts = c.get_accounts("x")
        print(f"GET /v2/accounts?site=x -> {len(accounts)} account(s)")
        for a in accounts:
            print(f"  id={a.get('id')}  name={a.get('name') or a.get('username')}  "
                  f"status={a.get('status')}  country={a.get('country')}  "
                  f"paused_until={a.get('paused_until')}")
        if not accounts:
            print("No X account connected. Connect the burner at app.lobstr.io first.", file=sys.stderr)
            return 2

        account_id = resolve_account_id(c, os.getenv("LOBSTR_ACCOUNT_ID") or None)
        print("Searching with:", account_id)

        if not args.search:
            print("\nAccounts OK. Run `python probe.py --search` for one paid call (1 credit).")
            return 0

        resp = c.search(args.query, account=account_id, tab="top")
        cost = (resp.get("cost") or {}).get("credits")
        print(f"\nPOST /v2/run -> status={resp.get('status')}  count={resp.get('count')}  "
              f"cost={cost} credit(s)  has_more={resp.get('has_more')}  "
              f"next_cursor={extract_cursor(resp)!r}")
        print("answer keys:", sorted(resp)[:12])

        items = extract_items(resp)
        print(f"tweet records: {len(items)}")
        for it in items[:3]:
            d, why = to_tweet_dict(it)
            if d:
                print(f"  OK   {d['url']}  likes={d['metrics']['likes']}  "
                      f"lang={d['language']}  media={len(d['media_urls'])}")
            else:
                print(f"  REJECT ({why})  keys={sorted(it)[:12]}")

        # Save the whole answer: this is what makes a field-mapping fix possible.
        out = HERE / "probe_last_response.json"
        out.write_text(json.dumps(resp, indent=2, ensure_ascii=False), encoding="utf-8")
        print(f"\nSaved {out.name} ({out.stat().st_size} bytes).")
    except LobstrError as e:
        print(f"ERROR: {e}", file=sys.stderr)
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
