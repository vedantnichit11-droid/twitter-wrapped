"""Print the discovery candidates compactly for manual curation."""
from __future__ import annotations

import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
doc = json.loads((HERE / "data" / "raw" / "scrapebadger_discovery.json").read_text(encoding="utf-8"))

for t in doc["tweets"]:
    m = t["metrics"]
    text = " ".join((t["text"] or "").split())
    print(f"{m['likes']:>8}L {m['reposts']:>6}R {m['replies']:>6}P {t['month']} {t['bucket']:8} "
          f"@{t['author']['handle']}  |  {text[:170]}")
    print(f"          {t['url']}")
print(f"\ntotal: {len(doc['tweets'])} candidates, stats: {doc['stats']}")
