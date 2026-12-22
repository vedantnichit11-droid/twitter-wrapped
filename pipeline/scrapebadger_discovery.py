"""One-off ScrapeBadger discovery sweep for Twitter Wrapped 2026 candidates.

Runs a set of categorized X search queries (Top tab), normalizes each hit with
normalize.to_tweet_dict, drops anything already in web/src/data/wrapped_2026.json,
and keeps only real 2026 posts with >= MIN_LIKES likes. Nothing is invented:
every field comes from the API response.

Usage (from pipeline/):
    $env:SCRAPEBADGER_API_KEY='sb_live_...'
    .venv/Scripts/python.exe scrapebadger_discovery.py --pages 2
    .venv/Scripts/python.exe scrapebadger_discovery.py --replies <tweet_id>   # ratio receipt
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

import time

from scrapebadger_client import ScrapeBadgerClient
from normalize import to_tweet_dict

SB_TIMEOUT = int(os.getenv("SB_TIMEOUT", "240"))


def search_with_retry(client: ScrapeBadgerClient, query: str, cursor: str | None) -> dict:
    """ScrapeBadger queues live scrapes that can take minutes; one retry on timeout."""
    for attempt in (1, 2):
        try:
            return client.search(query=query, tab="top", cursor=cursor)
        except Exception as e:
            if attempt == 2 or not any(s in str(e).lower() for s in ("timeout", "timed out")):
                raise
            print(f"  attempt {attempt} timed out ({type(e).__name__}); retrying in 15s…", flush=True)
            time.sleep(15)
    raise RuntimeError("unreachable")


HERE = Path(__file__).resolve().parent
WRAPPED_PATH = HERE.parent / "web" / "src" / "data" / "wrapped_2026.json"
OUT_PATH = HERE / "data" / "raw" / "scrapebadger_discovery.json"

MIN_LIKES = 180_000

# (label, query, default_pages). All windows are the 2026 calendar year.
QUERIES: list[tuple[str, str, int]] = [
    ("BIG250", "min_faves:250000 lang:en -filter:replies since:2026-01-01 until:2027-01-01", 3),
    ("VIRAL120", "min_faves:120000 lang:en -filter:replies since:2026-01-01 until:2027-01-01", 3),
    ("TEXTONLY", "min_faves:150000 lang:en -filter:links -filter:media -filter:replies since:2026-01-01 until:2027-01-01", 2),
    ("RATIO", "min_replies:25000 lang:en -filter:replies since:2026-01-01 until:2027-01-01", 3),
    ("QUOTED", "min_quotes:8000 lang:en -filter:replies since:2026-01-01 until:2027-01-01", 2),
    ("RACE", "min_faves:100000 lang:en (racism OR racist) -filter:replies since:2026-01-01 until:2027-01-01", 2),
    ("FUNNY", "min_faves:100000 lang:en (lmao OR crying OR 😭 OR 💀) -filter:replies since:2026-01-01 until:2027-01-01", 2),
    # Second sweep: the moments people actually liked, with politics and routine
    # birthday/congrats copy excluded up front. Race here means posts about
    # racism/racist incidents, not slurs.
    ("ICONIC", 'min_faves:350000 lang:en -filter:replies -"happy birthday" -congratulations since:2026-01-01 until:2027-01-01', 3),
    ("WTF", 'min_faves:150000 lang:en (wtf OR "what the fuck" OR "what is happening" OR "i can\'t believe" OR "no way") -filter:replies -"happy birthday" -congratulations since:2026-01-01 until:2027-01-01', 2),
    ("RACE2", 'min_faves:150000 lang:en racist -filter:replies since:2026-01-01 until:2027-01-01', 2),
    ("RATIO2", 'min_quotes:15000 lang:en -filter:replies since:2026-01-01 until:2027-01-01', 2),
    ("RATIO3", 'min_replies:50000 min_faves:200000 lang:en -filter:replies since:2026-01-01 until:2027-01-01', 2),
    ("FUNNY2", 'min_faves:200000 lang:en (lmao OR "i\'m crying" OR "im crying" OR 😭 OR 💀) -filter:replies since:2026-01-01 until:2027-01-01', 2),
    ("SPORT", 'min_faves:250000 lang:en (football OR soccer OR NBA OR NFL OR cricket OR Messi OR Ronaldo OR "World Cup") -filter:replies since:2026-01-01 until:2027-01-01', 2),
    ("POP", 'min_faves:250000 lang:en (movie OR film OR album OR netflix OR "music video" OR trailer OR concert) -filter:replies since:2026-01-01 until:2027-01-01', 2),
    ("MUSIC", 'min_faves:180000 lang:en (album OR single OR tour OR concert OR Grammy OR "Taylor Swift") -filter:replies -"happy birthday" -congratulations since:2026-01-01 until:2027-01-01', 2),
    ("MOVIE", 'min_faves:180000 lang:en (movie OR film OR trailer OR "in theaters" OR cinema) -filter:replies -"happy birthday" -congratulations since:2026-01-01 until:2027-01-01', 2),
    ("TV", 'min_faves:180000 lang:en (Netflix OR HBO OR "season finale" OR "new season" OR series) -filter:replies -"happy birthday" -congratulations since:2026-01-01 until:2027-01-01', 2),
    ("ANIMAL", 'min_faves:180000 (monkey OR macaque OR animal OR zoo OR escaped OR "caught on camera") -filter:replies since:2026-01-01 until:2027-01-01', 2),
    ("WORLD", 'min_faves:180000 (Japan OR Korea OR India OR Brazil OR Nigeria OR Mexico OR Spain OR France OR Germany OR "around the world" OR worldwide) -filter:replies since:2026-01-01 until:2027-01-01', 2),
    ("WTF2", 'min_faves:180000 ("went viral" OR "what is happening" OR "no way" OR "i can not believe" OR "i can\'t believe") -filter:replies -"happy birthday" since:2026-01-01 until:2027-01-01', 2),
]


def load_key() -> str:
    key = os.getenv("SCRAPEBADGER_API_KEY", "").strip()
    if key:
        return key
    env = HERE / ".env"
    if env.exists():
        m = re.search(r"^SCRAPEBADGER_API_KEY=(.+)$", env.read_text(encoding="utf-8"), re.M)
        if m:
            return m.group(1).strip()
    sys.exit("SCRAPEBADGER_API_KEY not set (env or pipeline/.env)")


def existing_ids() -> set[str]:
    """Tweet ids already on the site: archive entries, ratio receipts, quotes."""
    ids: set[str] = set()
    if not WRAPPED_PATH.exists():
        return ids
    doc = json.loads(WRAPPED_PATH.read_text(encoding="utf-8"))
    for t in doc.get("tweets", []):
        ids.add(str(t.get("id", "")))
        rr = t.get("ratio_reply") or {}
        if rr.get("id"):
            ids.add(str(rr["id"]))
        qt = t.get("quoted_tweet") or {}
        if qt.get("id"):
            ids.add(str(qt["id"]))
    return ids


def norm_client_meta(item: dict) -> dict:
    """Keep the normalized payload — receipts for everything we report."""
    return {
        "id": item.get("id"),
        "text": item.get("text"),
        "created_at": item.get("created_at"),
        "metrics": item.get("metrics"),
        "author": item.get("author"),
        "media_urls": item.get("media_urls"),
        "language": item.get("language"),
        "url": item.get("url"),
    }


def sweep(pages: int, only: list[str] | None = None) -> None:
    client = ScrapeBadgerClient(load_key(), timeout=SB_TIMEOUT)
    seen = existing_ids()
    print(f"{len(seen)} ids already on the site — new finds only.\n", flush=True)

    run_queries = QUERIES if not only else [q for q in QUERIES if q[0] in only]
    unknown = set(only or []) - {q[0] for q in QUERIES}
    if unknown:
        print(f"unknown --only labels ignored: {sorted(unknown)}", flush=True)

    by_id: dict[str, dict] = {}
    queries_done: list[str] = []
    stats = {"raw": 0, "dup_site": 0, "dup_batch": 0, "reject": 0, "old": 0, "lowlikes": 0, "kept": 0}
    calls = 0
    credits = 0

    # Resume: pick up candidates + completed queries from a previous partial run.
    if OUT_PATH.exists():
        try:
            prev = json.loads(OUT_PATH.read_text(encoding="utf-8"))
            for r in prev.get("tweets", []):
                by_id[r["id"]] = r
            queries_done = list(prev.get("queries_done", []))
            calls = int(prev.get("search_calls", 0))
            credits = int(prev.get("credits_spent", 0))
            if by_id or queries_done:
                print(f"resuming: {len(by_id)} candidates in hand, done queries: {queries_done or '[]'}", flush=True)
        except Exception as e:
            print(f"could not resume from {OUT_PATH.name}: {e}", flush=True)

    # --only re-runs those queries even if a previous run marked them done.
    if only:
        queries_done = [q for q in queries_done if q not in set(only)]

    def save() -> None:
        rows = sorted(by_id.values(), key=lambda r: r["metrics"]["likes"], reverse=True)
        try:
            OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
            OUT_PATH.write_text(
                json.dumps(
                    {
                        "generated_at": datetime.now(timezone.utc).isoformat(),
                        "search_calls": calls,
                        "credits_spent": credits,
                        "stats": stats,
                        "queries_done": queries_done,
                        "tweets": rows,
                    },
                    ensure_ascii=False,
                    indent=2,
                    default=str,  # created_at arrives as datetime
                ),
                encoding="utf-8",
            )
        except Exception as e:  # never let a save crash kill the sweep
            print(f"SAVE FAILED: {e}", flush=True)

    for label, query, qpages in run_queries:
        if label in queries_done:
            print(f"[{label}] already saved from a previous run — skipped", flush=True)
            continue
        n = min(pages, qpages)
        cursor = None
        got = 0
        for page in range(n):
            print(f"[{label}] page {page + 1}…", flush=True)
            res = search_with_retry(client, query, cursor)
            calls += 1
            credits += int((res.get("cost") or {}).get("credits") or 0)
            items = res.get("results") or []
            got += len(items)
            for item in items:
                stats["raw"] += 1
                d, why = to_tweet_dict(item)
                if d is None:
                    stats["reject"] += 1
                    continue
                if d["id"] in seen:
                    stats["dup_site"] += 1
                    continue
                if d["id"] in by_id:
                    stats["dup_batch"] += 1
                    continue
                if d["month"][:4] != "2026":
                    stats["old"] += 1
                    continue
                likes = d["metrics"]["likes"]
                if likes < MIN_LIKES:
                    stats["lowlikes"] += 1
                    continue
                stats["kept"] += 1
                m = d["metrics"]
                ratio = (m["replies"] + m["quotes"]) / max(likes, 1)
                by_id[d["id"]] = {
                    **norm_client_meta(d),
                    "bucket": label,
                    "month": d["month"],
                    "ratio_score": round(ratio, 4),
                }
            nxt = res.get("next")
            cursor = (nxt or {}).get("options", {}).get("cursor")
            if not cursor:
                break

        queries_done.append(label)
        save()
        print(f"[{label:8s}] {got:3d} tweets over {page + 1} page(s)", flush=True)

    rows = sorted(by_id.values(), key=lambda r: r["metrics"]["likes"], reverse=True)
    save()

    print(f"\nstats: {stats}")
    print(f"search calls spent: {calls} · credits: {credits}")
    print(f"saved {len(rows)} candidates -> {OUT_PATH}\n")

    print(f"{'likes':>9} {'rt':>7} {'rep':>7} {'quo':>6} {'ratio':>6}  {'month':7} {'bucket':8} handle")
    for r in rows:
        m = r["metrics"]
        print(
            f"{m['likes']:>9} {m['reposts']:>7} {m['replies']:>7} {m['quotes']:>6} "
            f"{r['ratio_score']:>6.2f}  {r['month']:7} {r['bucket']:8} @{r['author']['handle']}"
        )


def receipt(tweet_id: str) -> None:
    """Fetch one page of ranked replies and show whether the killshot is real."""
    client = ScrapeBadgerClient(load_key(), timeout=SB_TIMEOUT)
    print("fetching tweet…", flush=True)
    base = client.get_tweet(tweet_id)
    print("fetching replies…", flush=True)
    m = {
        "likes": base.get("like_count"),
        "reposts": base.get("retweet_count"),
        "replies": base.get("reply_count"),
        "quotes": base.get("quote_count"),
    }
    author = base.get("author") or {}
    print(f"POST  @{author.get('handle')} | {m}")
    print(f"TEXT  {(base.get('text') or '')[:160]}")

    res = client.replies(tweet=tweet_id)
    replies = []
    for r in res.get("results") or []:
        rl = r.get("like_count")
        ra = r.get("author") or {}
        if isinstance(rl, int):
            replies.append((rl, ra.get("handle"), (r.get("text") or "")[:110]))
    replies.sort(reverse=True)
    print(f"\nTop replies ({len(replies)} fetched):")
    for rl, rh, tx in replies[:5]:
        print(f"  {rl:>9}  @{rh}  {tx!r}")
    if replies and isinstance(m.get("likes"), int) and m["likes"] > 0:
        top = replies[0][0]
        mult = top / m["likes"]
        verdict = "RATIO CONFIRMED" if mult >= 1.5 else "below 1.5x — not a hall receipt"
        print(f"\nTop reply out-liked the post by {mult:.2f}x -> {verdict}")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--pages", type=int, default=2, help="max pages per query")
    ap.add_argument("--replies", type=str, default=None, help="tweet id: pull ranked replies receipt")
    ap.add_argument("--only", type=str, default=None, help="comma-separated query labels to (re)run")
    args = ap.parse_args()
    if args.replies:
        receipt(args.replies)
    else:
        sweep(args.pages, [x.strip() for x in args.only.split(",")] if args.only else None)

