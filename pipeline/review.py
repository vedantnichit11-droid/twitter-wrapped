#!/usr/bin/env python3
"""Manual review gate for the Hall of Shame and the six awards.

  python review.py --hall                 # keep/drop each verified hall post
  python review.py --awards               # pick one real winner per award
  python review.py --list                 # show current decisions
  python review.py --exclude <tweet_id> --reason "not a fit"
  python review.py --include <tweet_id> --reason "false positive filter"
  python review.py --veto <tweet_id>      # never award this post
  python review.py --clear <tweet_id>     # forget every decision for it

Decisions are written to data/curation.json and applied by build_wrapped.py.
Manual review can only select or remove real posts; it cannot add a reply,
metric, or hall receipt that the pipeline did not already verify.
"""
from __future__ import annotations

import argparse
import json
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from build_wrapped import AWARD_KEYS, award_pool, award_score, load_curation
from schema import Tweet

HERE = Path(__file__).resolve().parent
WRAPPED = HERE.parent / "web/src/data/wrapped_2026.json"
CURATION = HERE / "data/curation.json"

AWARD_LABELS = {
    "most_viral": "Most Viral Tweet",
    "most_controversial": "Most Controversial Opinion",
    "biggest_meltdown": "Biggest Internet Meltdown",
    "funniest": "Funniest Post",
    "most_embarrassing": "Most Embarrassing Take",
    "biggest_ratio": "Biggest Ratio",
}


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


def load_tweets() -> list[Tweet]:
    if not WRAPPED.exists():
        raise SystemExit(f"{WRAPPED} does not exist; run build_wrapped.py first")
    data = json.loads(WRAPPED.read_text(encoding="utf-8"))
    return [Tweet.model_validate(t) for t in data["tweets"]]


def save(curation: dict[str, dict]) -> None:
    doc = {"updated_at": now(), **curation}
    CURATION.parent.mkdir(parents=True, exist_ok=True)
    tmp = CURATION.with_suffix(".json.tmp")
    tmp.write_text(json.dumps(doc, ensure_ascii=False, indent=2), encoding="utf-8")
    tmp.replace(CURATION)


def preview(t: Tweet, n: int = 110) -> str:
    text = " ".join(t.text.split())
    return text[:n] + ("…" if len(text) > n else "")


def record(curation: dict[str, dict], bucket: str, tid: str, reason: str) -> None:
    curation[bucket][tid] = {"reason": reason, "at": now()}


def clear_id(curation: dict[str, dict], tid: str) -> int:
    removed = 0
    for bucket, items in curation.items():
        if bucket == "award_pick":
            for key, value in list(items.items()):
                picked = value.get("id") if isinstance(value, dict) else value
                if str(picked) == tid:
                    items.pop(key)
                    removed += 1
        elif tid in items:
            items.pop(tid)
            removed += 1
    return removed


def show_decisions(curation: dict[str, Any], tweets: dict[str, Tweet]) -> None:
    total = sum(len(v) for v in curation.values())
    print(f"curation file: {CURATION} ({total} decisions)")
    for bucket in ("archive_exclude", "archive_include", "ratio_include", "hall_reject", "award_veto"):
        items = curation.get(bucket) or {}
        print(f"\n{bucket} ({len(items)})")
        for tid, value in items.items():
            t = tweets.get(tid)
            reason = value.get("reason") if isinstance(value, dict) else ""
            label = f"{t.author.handle} · {preview(t, 80)}" if t else "(not in current dataset)"
            print(f"  {tid}  {label}\n      reason: {reason}")
    picks = curation.get("award_pick") or {}
    print(f"\naward_pick ({len(picks)})")
    for key, value in picks.items():
        tid = str(value.get("id") if isinstance(value, dict) else value)
        t = tweets.get(tid)
        label = f"{t.author.handle} · {preview(t, 80)}" if t else "(not in current dataset)"
        print(f"  {AWARD_LABELS.get(key, key)}: {tid}  {label}")

    banned = curation.get("banned_handles") or []
    print(f"\nbanned_handles ({len(banned)})")
    for handle in banned:
        print(f"  @{str(handle).lstrip('@')}")

    roasts = curation.get("roasts") or {}
    print(f"\nroasts ({len(roasts)})")
    for tid, text in roasts.items():
        t = tweets.get(str(tid))
        label = f"{t.author.handle} · {preview(t, 70)}" if t else "(not in current dataset)"
        print(f"  {tid}  {label}\n      {text}")


def review_hall(tweets: list[Tweet], curation: dict[str, Any]) -> None:
    posts = [t for t in tweets if t.ratio_reply is not None]
    posts.sort(key=lambda t: -(t.ratio_reply.likes / max(t.metrics.likes, 1)))
    if not posts:
        print("No verified hall posts in the current dataset.")
        return

    dropped = set(curation["hall_reject"])
    print(f"{len(posts)} verified hall posts. k=keep, d=drop, s=skip, q=quit.\n")
    for i, t in enumerate(posts, start=1):
        reply = t.ratio_reply
        assert reply is not None
        multiple = reply.likes / max(t.metrics.likes, 1)
        state = "DROPPED" if t.id in dropped else "IN HALL"
        print(f"[{i}/{len(posts)}] {state} · {multiple:.1f}x · {t.month} · {t.author.handle}")
        print(f"  post:  {t.metrics.likes:,} likes · {t.metrics.replies:,} replies · {t.metrics.quotes:,} quotes")
        print(f"  text:  {preview(t)}")
        print(f"  reply: {reply.likes:,} likes · {reply.author.handle} · {preview(reply)}")
        print(f"  url:   {t.url}")
        answer = input("  [k]eep / [d]rop / [s]kip / [q]uit > ").strip().lower()
        if answer == "q":
            break
        if answer == "d":
            record(curation, "hall_reject", t.id, "manual hall review")
            dropped.add(t.id)
        elif answer == "k":
            curation["hall_reject"].pop(t.id, None)
            dropped.discard(t.id)
        save(curation)
    print(f"\n{len(dropped)} hall post(s) currently dropped.")


def review_awards(tweets: list[Tweet], curation: dict[str, Any]) -> None:
    veto = set(curation["award_veto"])
    picks = curation["award_pick"]
    taken: dict[str, str] = {}
    for key, value in picks.items():
        tid = str(value.get("id") if isinstance(value, dict) else value)
        taken[tid] = key

    for key in AWARD_KEYS:
        pool = [t for t in award_pool(key, tweets) if t.id not in veto]
        ranked = sorted(pool, key=lambda t: award_score(key, t), reverse=True)[:5]
        if not ranked:
            print(f"\n{AWARD_LABELS[key]}: no eligible candidates.")
            continue
        current_pick = picks.get(key)
        current_id = str(
            current_pick.get("id") if isinstance(current_pick, dict) else current_pick or ""
        )
        print(f"\n{AWARD_LABELS[key]}")
        for i, t in enumerate(ranked, start=1):
            marker = " ← pinned" if t.id == current_id else (f" (used: {taken[t.id]})" if t.id in taken else "")
            print(f"  {i}. {award_score(key, t):,.2f}  {t.author.handle}  {preview(t, 85)}{marker}")
            print(f"     {t.url}")
        answer = input("  pick 1-5, [k]eep current, [s]kip, [q]uit > ").strip().lower()
        if answer == "q":
            break
        if answer == "k":
            picks.pop(key, None)
            save(curation)
            continue
        if answer in {"1", "2", "3", "4", "5"}:
            choice = ranked[int(answer) - 1]
            if choice.id in taken:
                print(f"  already pinned for {AWARD_LABELS.get(taken[choice.id], taken[choice.id])}; try another.")
                continue
            picks[key] = {"id": choice.id, "reason": "manual award review", "at": now()}
            taken[choice.id] = key
            save(curation)
    print(f"\n{len(picks)} award pick(s) saved.")


def main() -> int:
    ap = argparse.ArgumentParser(
        description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter
    )
    ap.add_argument("--hall", action="store_true", help="review verified hall posts")
    ap.add_argument("--awards", action="store_true", help="choose one winner per award")
    ap.add_argument("--list", action="store_true", help="show current decisions")
    ap.add_argument("--exclude", metavar="ID", help="drop a tweet from the archive")
    ap.add_argument("--include", metavar="ID", help="keep a tweet past the promo/farm filters")
    ap.add_argument("--veto", metavar="ID", help="never give this tweet an award")
    ap.add_argument("--unveto", metavar="ID", help="remove an award veto")
    ap.add_argument("--ban", metavar="HANDLE", help="drop every tweet from this handle")
    ap.add_argument("--unban", metavar="HANDLE", help="remove a handle ban")
    ap.add_argument("--clear", metavar="ID", help="remove every decision for this tweet")
    ap.add_argument("--reason", default="manual review", help="reason stored with the decision")
    args = ap.parse_args()

    curation = load_curation(CURATION)
    tweets = load_tweets()
    by_id = {t.id: t for t in tweets}

    if args.clear:
        removed = clear_id(curation, args.clear)
        save(curation)
        print(f"cleared {removed} decision(s) for {args.clear}")
    if args.exclude:
        curation["archive_include"].pop(args.exclude, None)
        record(curation, "archive_exclude", args.exclude, args.reason)
        save(curation)
        print(f"archive exclude: {args.exclude}")
    if args.include:
        curation["archive_exclude"].pop(args.include, None)
        record(curation, "archive_include", args.include, args.reason)
        save(curation)
        print(f"archive include: {args.include}")
    if args.veto:
        record(curation, "award_veto", args.veto, args.reason)
        save(curation)
        print(f"award veto: {args.veto}")
    if args.unveto:
        curation["award_veto"].pop(args.unveto, None)
        save(curation)
        print(f"award veto removed: {args.unveto}")
    if args.ban:
        handle = args.ban.strip().lstrip("@").lower()
        if handle and handle not in curation["banned_handles"]:
            curation["banned_handles"].append(handle)
        save(curation)
        print(f"banned handle: @{handle}")
    if args.unban:
        handle = args.unban.strip().lstrip("@").lower()
        if handle in curation["banned_handles"]:
            curation["banned_handles"].remove(handle)
        save(curation)
        print(f"handle unbanned: @{handle}")

    if args.hall:
        review_hall(tweets, curation)
    if args.awards:
        review_awards(tweets, curation)
    if args.list:
        show_decisions(curation, by_id)
    if not any((args.hall, args.awards, args.list, args.clear, args.exclude,
                args.include, args.veto, args.unveto, args.ban, args.unban)):
        ap.print_help()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
