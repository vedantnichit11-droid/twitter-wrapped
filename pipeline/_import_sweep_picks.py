"""Import the second curated sweep (world/animal/viral/music/movie) into discovery_selected.json."""
from __future__ import annotations

import json
from pathlib import Path

from pydantic import ValidationError

from schema import StagedTweet

HERE = Path(__file__).resolve().parent
SELECTED = HERE / "data/discovery_selected.json"
SWEEP = HERE / "data/raw/scrapebadger_discovery.json"

PICKS: dict[str, list[str]] = {
    "ANIMAL": [
        "2081587522422128743",  # craziest animal fact
        "2050952269709856877",  # every animal loves being petted
        "2062457724512969177",  # hamster escape / egg tongs
        "2122885701846905312",  # monkey cosplayer
        "2119859331869065689",  # Punch grew up and cares for a baby monkey
        "2109997749408059744",  # stretch routine across species
        "2028978775434637713",  # Brazil's "English monkey"
        "2099321305237451241",  # wasps
        "2055378057494503935",  # rabbit crying over his wife
        "2026571305080758674",  # internet monitoring Punch
        "2024576996874010772",  # Punch attacked, returns to plush toy
        "2104476788458221987",  # zoo weirdos
        "2069021524707639387",  # animal cruelty only when dogs/cats
        "2088596865105174693",  # Zootopia sequel animal classes
        "2104213585220288559",  # animal alignment joke
    ],
    "WTF2": [
        "2039417195852140580",  # discontinued crayon
        "2101091213545754958",  # bless you sneeze
        "2127888745915420851",  # song viral on TikTok
        "2078966762356232504",  # Argentina/Spain fight
        "2033528246193602839",  # police catching pigeons
        "2015496718620487762",  # kids in tailored suits
        "2053999680275554623",  # iPod nano reproductive cycle
        "2074344704939118631",  # Moroccan girl World Cup
    ],
    "MUSIC": [
        "2043700521823875455",  # concert / nothing lasts forever
        "2051446653421510933",  # Sabrina Met Gala film outfit
        "2054859375634706513",  # tour with 3 songs
        "2100338484838048190",  # Macklemore donation
        "2040089296355365101",  # Zara Larsson chart game
    ],
    "MOVIE": [
        "2080352289936617737",  # Zendaya vampire premiere
        "2110813916620091584",  # IShowSpeed's The Eyes of Ghana
        "2118800572086116431",  # LEGO Ninjago anime
        "2082532325871571420",  # Spider-Man premiere kiss
        "2081223426232947101",  # Black Panther 3
        "2110047358264488023",  # Letterboxd
        "2074124741154324741",  # email Tarantino
        "2107346240325460082",  # quiet in movie theater
        "2019068145156112774",  # Montoya crash out
    ],
    "TV": [
        "2093392867288875428",  # joining a fandom after it ended
        "2088269316240097758",  # Black Mirror / Harry Potter director
        "2082509799141376162",  # Boss Baby top 10
        "2122707570473472140",  # Ralph Fiennes Voldemort
        "2063304393965936697",  # adult romance adaptation
    ],
    "FUNNY2": [
        "2092178540519096620",  # ashtray story
        "2110867093201781106",  # "cuck coding"
        "2018406194981871997",  # Sabrina gif
    ],
    "FUNNY": [
        "2119284095410676111",  # 14-year-old rationality
        "2011064277432745994",  # IShowSpeed Ethiopia duplicates
        "2122321358243889523",  # Tinashe Grammy nominations
    ],
    "WTF": [
        "2015608333340647789",  # "what the fuck are you playing"
        "2110717069662773606",  # quit job and asked for it back
    ],
    "WORLD": [
        "2071760759949041975",  # Japan/Germany/Italy/AC joke
        "2113234961037971633",  # Japan landmarks crab
        "2073944545113358692",  # Mexico/England hot crowd
        "2072548432124789160",  # Brazil ain't real
        "2079001656750911959",  # Mexico shirt -> Yamal Spain shirt
        "2079082803430375619",  # Anya/Shakira World Cup reaction
        "2072327544091906353",  # World Cup round of 16
    ],
    "TEXTONLY": [
        "2127323701003571705",  # comfy bed
        "2130512739974222225",  # Newton discovering gravity
        "2128331658554208615",  # 13.8 billion years to be a wage slave
    ],
    "VIRAL120": [
        "2128272160871383506",  # kiss/slap argument
        "2129296890277564809",  # fashion joint slay
        "2130530379262021870",  # online argument reaction
        "2128913004553249190",  # YouTube Wrapped
    ],
    "SPORT": [
        "2068295942483198454",  # Casemiro to Inter Miami
        "2071043797908111374",  # no Portugal vs Argentina
    ],
    "BIG250": [
        "2130012066853294155",  # leftovers to a homeless person
    ],
}


def main() -> None:
    candidates = {
        str(r["id"]): r
        for r in json.loads(SWEEP.read_text(encoding="utf-8"))["tweets"]
    }
    existing = json.loads(SELECTED.read_text(encoding="utf-8"))
    seen = {str(r["id"]) for r in existing}
    added = skipped = invalid = 0
    for bucket, ids in PICKS.items():
        for tid in ids:
            if tid in seen:
                skipped += 1
                continue
            raw = candidates.get(tid)
            if raw is None:
                print(f"  missing {bucket} {tid}")
                skipped += 1
                continue
            row = {k: v for k, v in raw.items() if k not in ("bucket", "ratio_score")}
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
