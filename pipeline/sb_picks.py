"""Dump full records for curated tweet ids (full text, metrics, author, url)."""
from __future__ import annotations

import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
doc = json.loads((HERE / "data" / "raw" / "scrapebadger_discovery.json").read_text(encoding="utf-8"))

PICKS = [
    "2046757352733397038",  # Obama
    "2113853040734117901",  # yyeahsure
    "2130621489745666315",  # anjizu
    "2130074796746744303",  # feelhomewithj
    "2121038484337201221",  # omgsidewalks
    "2126409269646147845",  # minuet_wwa
    "2089744601552982343",  # Mia5062
    "2100957229591441416",  # YourDudeJCage
    "2129164982323417187",  # soupcanarchist
    "2021782661409157630",  # DijahSB
    "2048808357773401507",  # RpsAgainstTrump
    "2107854307077034294",  # elonmusk
    "2098484986718642591",  # ginamilan_
    "2130328370542236087",  # redrummarts
    "2130673917165539391",  # pfaffphobic
    "2078960055852950011",  # archiveforJK
    "2035320227156889897",  # netflix
    "2077924715986051229",  # TrollFootball Enzo
    "2122010069499921915",  # rovabtw
    "2103428287053828161",  # VideosAICant
]

by_id = {t["id"]: t for t in doc["tweets"]}
for tid in PICKS:
    t = by_id.get(tid)
    if not t:
        print(f"=== {tid} NOT FOUND ===\n")
        continue
    m = t["metrics"]
    a = t["author"]
    print(f"=== {tid} ===")
    print(f"@{a['handle']}  ({a.get('name', '')})  {t['month']}  bucket={t['bucket']}")
    print(f"likes={m['likes']} reposts={m['reposts']} replies={m['replies']} quotes={m['quotes']} ratio={t['ratio_score']}")
    print(f"created: {t['created_at']}")
    print(f"media: {len(t.get('media_urls') or [])}")
    print(f"url: {t['url']}")
    print("TEXT:")
    print(t["text"])
    print()
