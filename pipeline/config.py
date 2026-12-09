"""Query construction for the three buckets. Everything env-tunable is read lazily."""
from __future__ import annotations

import os
import re
from dataclasses import dataclass

MONTH_RE = re.compile(r"^2026-(0[1-9]|1[0-2])$")
ALL_MONTHS = [f"2026-{m:02d}" for m in range(1, 13)]

# Retrieval HINTS only. They bias what X returns; they never decide country_code.
# country_code is inferred in Phase 2 from bio / profile location / entities / timezone cues.
# Language alone is never treated as country (en spans US/UK/IN/NG, es spans many, etc).
COUNTRIES: dict[str, dict] = {
    "US": {"name": "United States", "clauses": ['lang:en (America OR Congress OR NFL OR NBA OR "White House")']},
    # India cannot be reached with a country-word query: a Kohli or Modi post at
    # 2M likes rarely contains "India", and place_country:IN is API-only (Lobstr
    # passes queries as typed into X's search box, which has no such operator).
    # So: the Hindi corpus, a wide Hinglish/English term net, and a seed list of
    # real high-reach Indian accounts. Seeds only decide what gets RETRIEVED;
    # country_code is still inferred locally from the profile location.
    "IN": {
        "name": "India",
        "clauses": [
            "lang:hi",
            'lang:en (India OR Indian OR Kohli OR Modi OR IPL OR Bollywood OR BCCI OR "Team India" OR SRK OR "Shah Rukh" OR Mumbai OR Delhi OR Bengaluru OR Chennai OR Kolkata OR Hyderabad OR Hindi OR desi OR crore OR lakh)',
            "(from:imVkohli OR from:BCCI OR from:iamsrk OR from:akshaykumar)",
        ],
    },
    "GB": {"name": "United Kingdom", "clauses": ['lang:en (UK OR Britain OR BBC OR "Premier League" OR London)']},
    "BR": {"name": "Brazil", "clauses": ["lang:pt"]},
    "JP": {"name": "Japan", "clauses": ["lang:ja"]},
    "ID": {"name": "Indonesia", "clauses": ["lang:in"]},  # X uses "in" for Indonesian
    "NG": {"name": "Nigeria", "clauses": ["lang:en (Nigeria OR Lagos OR Naija OR Abuja OR \"Super Eagles\")"]},
    "ES": {"name": "Spain", "clauses": ["lang:es (España OR Madrid OR Barcelona OR LaLiga)"]},
    "PH": {"name": "Philippines", "clauses": ["lang:tl"]},
    "TH": {"name": "Thailand", "clauses": ["lang:th"]},
    "VN": {"name": "Vietnam", "clauses": ["lang:vi"]},
    "MY": {"name": "Malaysia", "clauses": ["lang:ms"]},
    "SG": {"name": "Singapore", "clauses": ["lang:en (Singapore OR Singaporean)"]},
    "KR": {"name": "South Korea", "clauses": ["lang:ko"]},
}


def month_range(month: str) -> tuple[str, str]:
    """Half-open interval [since, until). December rolls to 2027-01-01."""
    if not MONTH_RE.match(month):
        raise ValueError(f"Invalid month {month!r}; expected 2026-01 .. 2026-12")
    y, m = int(month[:4]), int(month[5:])
    ny, nm = (y + 1, 1) if m == 12 else (y, m + 1)
    return f"{y}-{m:02d}-01", f"{ny}-{nm:02d}-01"


@dataclass(frozen=True)
class BucketSpec:
    name: str
    query: str
    kind: str  # "global" | "shame" | "country"
    country: str | None = None


def _int_env(name: str, default: int) -> int:
    return int(os.getenv(name) or default)


def build_buckets(month: str) -> list[BucketSpec]:
    since, until = month_range(month)
    window = f"since:{since} until:{until}"
    out = [
        BucketSpec("global_viral", f"min_faves:{_int_env('GLOBAL_MIN_FAVES', 100000)} -filter:replies {window}", "global"),
        # X silently returns zero results for `max_faves`, so the fave cap is applied
        # locally in build_wrapped.py instead of in the query.
        BucketSpec(
            "hall_of_shame",
            f"min_replies:{_int_env('SHAME_MIN_REPLIES', 20000)} -filter:replies {window}",
            "shame",
        ),
        BucketSpec(
            "hall_quotes",
            f"min_quotes:2500 min_replies:2500 -filter:replies {window}",
            "shame",
        ),
    ]
    cmin = _int_env("COUNTRY_MIN_FAVES", 100000)
    for cc, info in COUNTRIES.items():
        for i, clause in enumerate(info["clauses"], start=1):
            out.append(
                BucketSpec(
                    f"country_{cc}_{i}",
                    f"min_faves:{cmin} {clause} -filter:replies {window}",
                    "country",
                    cc,
                )
            )
    return out
