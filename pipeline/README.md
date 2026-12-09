# Internet Wrapped 2026 — Pipeline (Phase 1)

Scrapes X month by month through **Lobstr API v2**, normalizes to the section-3
schema, and validates before Phase 2 touches the data.

## API contract (verified 2026-12-08)

v2 is real (`POST /v2/run`, launched 2026-10-26) — the spec was right. The
scaffold's *request and response handling* was not, so it has been corrected
against the live docs:

- Base `https://api.lobstr.io/v2`, auth `Authorization: Bearer $LOBSTR_API_KEY`.
- `POST /v2/run` with
  `{"source":"x","operation":"tweets/search","options":{"query":...,"tab":"top","account":...}}`.
  Options are nested in `options`; `tab` is lowercase `top`/`latest`.
- The answer is the run envelope: `results`, `count`, `cost.credits`,
  `has_more`, `next`. **`next` is the whole next call**, not a bare cursor.
- **20 tweets per page, 1 credit per call that returns tweets.** Empty pages,
  failed calls and `account_rate_limited` answers are free.
- An **empty page is not the end** of a search; follow `next` until it is null
  (the API nulls it after three empty pages in a row).
- One X account can search about **50 times per 15 minutes**. A busy account
  answers `429 account_rate_limited` with `retry_after`; the client waits it out.
- Reposts arrive as a non-null `retweeted_tweet`; ads as `is_promoted`.
  Phase 1 rejects both (ads would distort the awards) and counts them in
  `data/rejects/`.

Every POST carries an `Idempotency-Key` derived from its body, so a retried page
replays its first answer instead of spending credits twice.

## Setup (Windows / Git Bash, from `pipeline/`)

```bash
python -m venv .venv
source .venv/Scripts/activate        # macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env                 # then set LOBSTR_API_KEY
pytest -q                            # offline, no credits
```

## Run order (cheapest first)

```bash
python probe.py                       # 1. accounts only — free
python probe.py --search              # 2. ONE search — 1 credit; checks mapping
python fetch_month.py --month 2026-01 --dry-run                        # 3. no network
python fetch_month.py --month 2026-01 --buckets global_viral --max-pages 1 -y
python fetch_month.py --month 2026-01                                  # 4. full month
python validate.py data/normalized/2026-01.json
python build_wrapped.py                    # 5. all 12 months -> web/src/data/wrapped_2026.json
python build_wrapped.py --allow-partial    # build from whatever months exist
python fetch_ratio_replies.py --dry-run    # 6. hall candidates; no network, no credits
python fetch_ratio_replies.py --limit 18 -y # 7. one ranked reply page per candidate, 1 credit each
python build_wrapped.py                    # 8. attach only replies that out-liked the post
python review.py --hall                    # 9. manual keep/drop for the hall
python review.py --awards                  # 10. manual winner per award
python review_ui.py                        # 11. optional browser gate, localhost:8765
python build_wrapped.py                    # 12. apply data/curation.json
```

Review decisions go to `data/curation.json`: `archive_exclude` and
`archive_include` control the archive filters, `hall_reject` removes a verified
hall post, `award_veto` blocks a post from every award, `award_pick` pins a
real tweet to one award, `banned_handles` drops every post from an account, and
`roasts` fills `editorial_roast`. `review.py --list` shows them, `--clear <id>`
removes them, and `--ban <handle>` bans an account. `review_ui.py` is a
zero-dependency local browser version of the same gate. Review can select or
remove real posts only; it cannot add a reply or a metric that the pipeline did
not already fetch.

`build_wrapped.py` drops hall-only posts with 15,000+ likes from the archive
(X silently returns zero results for `max_faves`, so the query is
`min_replies:20000 -filter:replies`). The Hall of Shame itself is evidence-based:
`fetch_ratio_replies.py` reads one page of X's ranked replies for the strongest
quote-ratio candidates, and the builder keeps only posts whose most-liked usable
reply out-liked the post by at least 1.5x. Giveaways, contests and reply farms are excluded.
The archive itself is filtered before awards and country sections: promo copy,
giveaways, low-like quiz/comment farms (under 50K likes), and six-figure reply
floods are dropped. A genuine ratio is usually a statement, so reply volume
alone is not treated as farming. `data/curation.json` can restore a false
positive. The builder still attributes countries only from explicit
self-reported profile locations, applies the six metric-defined awards, and
never invents text, replies, or engagement.

`probe.py --search` saves the whole answer to `probe_last_response.json`; that
file is enough to fix any field mapping without another paid call.

## Cost and time

- Defaults are now **16 buckets × 5 pages = at most 80 calls ≈ 80 credits/month**,
  and 5 pages = at most 100 tweets per bucket. `.env` uses `min_faves:100000`
  for global and **50000** for countries (`COUNTRY_MIN_FAVES`), plus
  `-filter:replies` so discovery only sees top-level posts. The existing raw
  checkpoints were fetched at a 450000 global floor, so `.env` describes the
  next pass, not the current dataset. Raise `--max-pages` for depth; the prompt
  shows the new worst case.
- Empty country buckets are free, so the realistic cost is far below the worst
  case: the first account's 12-month global+hall pass cost **74 credits**, 18
  reply pages cost 18, and the India trial cost 4 (all 100 used). The fresh
  account spent **42 of 100** on the India backfill — 1 smoke test, 30 for
  2026-01..06, 11 for 2026-07..09 — leaving **58**. `lang:hi` pages are often
  tiny or free; the two English/seed clauses usually return 20 per page. The
  cleaned rebuild used zero credits. Do not reset a checkpointed month until you
  are ready to pay for every bucket in it.
- Each account makes one call every ~2–4s, and X allows ~50 searches per
  15 minutes, so a full month takes a few minutes and a 12-month backfill takes
  hours. Run months separately; checkpoints make stopping safe.
- If X rate-limits the burner, `account_rate_limited` is free and retried. If
  the account is logged out, the call fails with `account_unusable`: log in
  again in the browser and reconnect it (same account keeps its id).

## Credit safety

- Raw responses are saved to `data/raw/YYYY-MM.json` after **every page**; a
  restart resumes from the saved `next` call.
- `--max-pages` (per bucket, default 5) and `--max-requests` (per run, default
  80) cap spend.
- Changing a threshold mid-month requires `--reset`, so a bucket's pages are
  never mixed from two different queries.

## Notes

- `country_code` is **never** set in Phase 1 (and never from language alone).
  Country buckets are retrieval hints; Phase 2 infers country.
- `GB` is used instead of "UK" (ISO 3166-1). English-speaking countries cannot
  be separated by `lang:`, hence the keyword hints.
- India cannot be reached with a country-word query. A Kohli or Modi post at
  2M likes rarely contains "India", and `place_country:IN` is API-only, so there
  is no search-box operator for it. The `IN` clauses are therefore `lang:hi`, a
  wide Hinglish/English term net, and a seed clause of six real high-reach
  accounts. Seeds decide only what is **retrieved**; country is still inferred
  locally from the profile location.
- Some `from:` seed groups silently ignore `since:`/`until:` **and**
  `min_faves:`. A January window with a 100K floor came back as December posts
  with 12–5,013 likes for the IPL and T-Series clauses, while the six-account
  Modí/cricket/film clause held both. Check dates and like counts on any new
  seed clause before trusting it.
- Nigeria/Indonesia and the five SEA buckets can be thin at
  `min_faves:100000`; `COUNTRY_MIN_FAVES` is now **50000**, which is what brings
  in Indian cricket/film virality (20K–90K likes). Only the India buckets have
  been fetched so far, for 2026-01..09 (Sep partially). 2026-10..12 still need
  `--buckets country_IN`. The blueprint's `-min_faves` upper-bound syntax is
  **not** valid X search; keep using `min_faves` plus the local likes cap.
- The spec's sample `url` was markdown-wrapped; the schema accepts only a plain
  `https://x.com/.../status/...`.
- December 2026 is still in progress: re-run `--month 2026-12` after the month ends.
- Hall replies are checkpointed in `data/replies/<tweet_id>.json`; re-running the
  fetch skips a tweet that already has one. The builder reads them and keeps only
  replies that out-liked the original post.
- `data/raw/` and `data/rejects/` are git-ignored; `data/normalized/` and
  `data/replies/` are not.
