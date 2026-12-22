"""One-off importer for the 2026 event search picks.

Reads raw search/detail payloads, converts them to the StagedTweet shape used by
data/discovery_selected.json, validates every row, and appends new IDs only.
"""
from __future__ import annotations

import json
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path

from pydantic import ValidationError

from schema import StagedTweet

HERE = Path(__file__).resolve().parent
SELECTED = HERE / "data/discovery_selected.json"
EVENT_RAW = HERE / "data/raw/event_search.json"
EXAMPLE_RAW = HERE / "data/raw/example_tweets.json"
NORM_DIR = HERE / "data/normalized"

# Buckets are only provenance labels; the site groups by month/awards.
PICKS: dict[str, list[str]] = {
    "GTA": [
        "2123355663900242114",  # Cyberpunk -> GTA VI launch
        "2124916933208199428",  # Vice City easter egg
        "2123014483484217559",  # review score roundup
        "2123574177093259752",  # wife watching dishes in GTA
        "2123816257136865791",  # GTA 7 entire world
        "2122454916799082835",  # teacher cancels homework
        "2123841138758967404",  # IShowSpeed worst ending
        "2122379513690780057",  # last "before GTA 6" joke
        "2123585805272698951",  # Cameo in GTA VI
    ],
    "SPIDER": [
        "2128957543645077800",  # Beyond the Spider-Verse
        "2105055018617360422",  # walk past Peter Parker
        "2087207418367496442",  # Kirsten Dunst's son
        "2082995866164486209",  # couple talking during Spider-Man
        "2083618459372720325",  # didn't move during the movie
        "2059445594826191281",  # J.K. Simmons at Mets game
        "2096555896696623376",  # if Spider-Man were real
        "2086136369366114763",  # Spanish Spider-Man reaction
        "2090916208535392277",  # crush is Spider-Man
        "2089298787386929226",  # dad's favorite Spider-Man
    ],
    "SPORT": [
        "2074551335601525159",  # Messi nine straight WC matches
        "2079994602556182905",  # France/Spain without Yamal
        "2074559129775980895",  # Argentina lift Messi
        "2077499665835057584",  # final between Cape Verde non-winners
        "2075341164320846335",  # Mbappe never eliminated
    ],
    "POP": [
        "2085796514081939770",  # white at Stranger Things mourning
        "2096535963971232031",  # Netflix spelling
        "2107842198024720627",  # Netflix originals leaving Netflix
        "2038013923245338803",  # Stranger Things ending bag
        "2037327617536237590",  # Tubi vs Netflix price
        "2120354946742964273",  # Scarlet Witch returns
        "2098781779956285657",  # DC cities vs Marvel New York
    ],
    "AI": [
        "2122141320697565289",  # PhD says ChatGPT cites me
        "2083954851583554037",  # ten-page paper without ChatGPT
        "2032524904860413959",  # ChatGPT why did I fail
        "2058874322727440610",  # Pope Leo on AI
        "2110159173350772823",  # Wikipedia -> AI
        "2083580420990324809",  # Alex Hirsch vs Sam Altman
        "2112609796755226972",  # students cheating in bathroom
        "2030043553473204323",  # ChatGPT vs Grok
        "2110196316391281098",  # ChatGPT says "twin"
        "2046573239539810672",  # Quizlet warriors
        "2015737996512055475",  # ask Reddit instead of ChatGPT
    ],
    "GAMING": [
        "2127808955812594077",  # Fortnite storm
        "2015807035523187181",  # Minecraft lighting in 2012
        "2098008819263504775",  # PlayStation physical joke
        "2008949413616734669",  # baby animals in Minecraft
        "2076365941655626192",  # dying with 200 levels
        "2007171965837271224",  # fireboy and watergirl logic
        "2074527453679165626",  # finally sit in Minecraft
        "2087673522663415866",  # Minecraft hardcore all bosses
        "2103898896627818837",  # Minecraft's first new dimension
    ],
    "EXAMPLES": [
        "2075828165671530502",  # Korean cat video
        "2074257319240626404",  # TVs / eating own ass
        "2060032934623559943",  # image post
        "2057061087615287738",  # PLEASE FIND THIS IMAGE
        "2045094953983066357",  # video post
        "2043723165277307253",  # mom / screenshot story
    ],
    "BIG_MOMENTS": [
        "2071748254971449724",  # thank you Google Maps
        "2087984569652007372",  # KD practice story
        "2049243314772222240",  # Luis Enrique intensity
        "2078967480521805898",  # Lamine Yamal record
        "2102458574563840035",  # Taylor Swift "Patient Zero"
        "2113982676436992413",  # Pythagorean Theorem Day
        "2011075807696023575",  # Avengers: Doomsday date
        "2079062406068875321",  # Spain World Cup
        "2007344968294379778",  # Japanese complaint about X
    ],
}


def parse_dt(value: str) -> datetime:
    try:
        dt = datetime.fromisoformat(value.replace("Z", "+00:00"))
    except ValueError:
        dt = parsedate_to_datetime(value)
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def as_int(value) -> int:
    try:
        return int(str(value).replace(",", ""))
    except (TypeError, ValueError):
        return 0


def from_raw(raw: dict) -> dict:
    handle = str(raw.get("username") or "")
    tid = str(raw.get("id") or "")
    created = parse_dt(raw["created_at"])
    media_urls: list[str] = []
    for m in raw.get("media") or []:
        u = m.get("url") or m.get("preview_image_url")
        if u and u not in media_urls:
            media_urls.append(u)
    return {
        "id": tid,
        "text": raw.get("text") or raw.get("full_text") or "",
        "created_at": created.isoformat(),
        "metrics": {
            "likes": as_int(raw.get("favorite_count") or raw.get("like_count")),
            "reposts": as_int(raw.get("retweet_count")),
            "replies": as_int(raw.get("reply_count")),
            "quotes": as_int(raw.get("quote_count")),
            "views": as_int(raw.get("view_count")) or None,
        },
        "author": {
            "name": raw.get("user_name") or handle,
            "handle": handle,
            "avatar_url": raw.get("user_profile_image_url"),
            "bio": raw.get("user_description"),
            "profile_location": raw.get("user_location"),
        },
        "media_urls": media_urls,
        "language": raw.get("lang"),
        "url": f"https://x.com/{handle}/status/{tid}",
        "month": created.strftime("%Y-%m"),
    }


def from_normalized(t: dict) -> dict:
    return {
        k: t[k]
        for k in (
            "id", "text", "created_at", "metrics", "author", "media_urls",
            "language", "url", "month", "quoted_tweet", "in_reply_to",
        )
        if k in t
    }


def main() -> None:
    raw: dict[str, dict] = {}
    for name, rows in json.loads(EVENT_RAW.read_text(encoding="utf-8")).items():
        for row in rows:
            raw[str(row.get("id") or "")] = row
    for row in json.loads(EXAMPLE_RAW.read_text(encoding="utf-8")):
        raw[str(row.get("id") or "")] = row
    for path in NORM_DIR.glob("2026-*.json"):
        for t in json.loads(path.read_text(encoding="utf-8"))["tweets"]:
            raw[str(t["id"])] = t

    existing = json.loads(SELECTED.read_text(encoding="utf-8"))
    seen = {str(r["id"]) for r in existing}
    added = skipped = invalid = 0
    for bucket, ids in PICKS.items():
        for tid in ids:
            if tid in seen:
                skipped += 1
                continue
            source = raw.get(tid)
            if not source:
                print(f"  missing raw {bucket} {tid}")
                skipped += 1
                continue
            row = from_normalized(source) if "metrics" in source else from_raw(source)
            try:
                StagedTweet.model_validate({**row, "source_buckets": [f"discovery_{bucket.lower()}"]})
            except ValidationError as e:
                print(f"  invalid {bucket} {tid}: {e.errors()[0]['msg']}")
                invalid += 1
                continue
            row["bucket"] = bucket
            existing.append(row)
            seen.add(tid)
            added += 1
    SELECTED.write_text(json.dumps(existing, ensure_ascii=False, indent=1), encoding="utf-8")
    print(f"added {added}, skipped {skipped}, invalid {invalid}, total {len(existing)}")


if __name__ == "__main__":
    main()
