# AGENTS.md

Operating notes for agents working in this repository. Read this before changing code.

## What this is

**Twitter Wrapped 2026** — a year-in-review for X (Twitter). Two parts:

- `pipeline/` — Python 3.11 data pipeline. Scrapes 2026 month by month through Lobstr API v2, normalizes/deduplicates, validates, and writes the `Wrapped` document.
- `web/` — Next.js 15 App Router frontend that renders the wrapped document as a static site.

The product is editorial, not a dashboard. The data is the point: every tweet is real and every metric was measured.

## Non-negotiable data rules

- **Never invent tweets, engagement numbers, quotes, replies, authors, dates, or URLs.** No placeholder content in production data.
- **Hall posts need a checked receipt.** A post is inducted only when a real, stored reply out-liked it by at least **1.5x**. Giveaways, contests and reply farms are not eligible; never substitute a reply that did not out-like the original.
- **Every record must be a real X post.** Phase 1 already rejects reposts and promoted tweets; keep it that way.
- **Manual review is a gate, not a source.** `review.py` may keep, drop, pin, or veto existing posts. It may never invent a tweet, reply, metric, author, date, or URL, and it cannot override the out-like rule for the hall.
- **URLs are plain** `https://x.com/<handle>/status/<id>` with no markdown wrapping and an id matching the tweet's `id`.
- **Do not set `country_code` from language.** Phase 1 leaves it `null` with confidence `low`; only Phase 2 inference may fill it.
- **Lobstr v2 only.** Use `Authorization: Bearer`, `GET /v2/accounts`, `POST /v2/run` with `source`/`operation`/`options`. Do not use the legacy v1 Squids/Tasks API.
- **Never re-spend credits needlessly.** The pipeline checkpoints after every page; resuming must follow the saved `next` call, not restart. Empty/failed/rate-limited calls are free; calls that return tweets cost credits.
- **`.env` is secret.** Never commit it, paste keys into source, logs, README, or commits. It is gitignored.

## Layout

```
pipeline/
  config.py            thresholds, 16 buckets, month windows
  lobstr_client.py     all Lobstr HTTP: auth, pagination, retries, idempotency
  normalize.py         raw v2 tweet -> schema dict, rejects, dedupe
  fetch_month.py       CLI: fetch/checkpoint/resume/normalize
  fetch_ratio_replies.py  CLI: one ranked reply page per hall candidate (1 credit)
  review.py            manual gate: keep/drop hall posts, pin/veto awards
  review_ui.py         zero-dependency browser gate for the same curation file
  probe.py             free account check + optional 1-credit search check
  validate.py          schema validator
  schema.py            canonical Pydantic contract (source of truth)
  data/raw/            checkpoints (gitignored)
  data/normalized/     staged months
  data/replies/        saved reply pages that back the verified hall
  data/curation.json   manual review decisions applied at build time
  data/rejects/        dropped items with reasons (gitignored)
web/
  src/app/             App Router pages, layout, global CSS
  src/components/      UI (directory cards, sections, filters, charts)
  src/lib/             types, data loading/derivation, formatting, share PNG
  src/data/            wrapped_2026.json (generated), wrapped_2026.sample.json (fallback)
```

## Commands

Pipeline (Windows Git Bash; use the project venv):

```bash
cd pipeline
source .venv/Scripts/activate
python -m pytest -q                     # 12 tests, no network
python probe.py                         # free: account visibility
python probe.py --search                # 1 credit: mapping check
python fetch_month.py --month 2026-01 -y
python validate.py data/normalized/2026-01.json
python fetch_ratio_replies.py --dry-run     # free: show hall candidates
python fetch_ratio_replies.py --limit 18 -y # 1 credit per candidate
python review.py --list                     # show manual decisions
python review.py --hall                     # keep/drop verified hall posts
python review.py --awards                   # pin one real winner per award
python review.py --exclude <id> --reason "..."  # drop a bad archive post
python review.py --ban <handle>             # drop every post from a handle
python review_ui.py                         # browser gate at localhost:8765
```

Web:

```bash
cd web
npm install
npm run dev
npm run build    # static export to web/out; must stay green
```

## Data contract

`pipeline/schema.py` is authoritative. The frontend consumes:

```
{ meta: { year, generated_at, total_tweets_analyzed, countries_covered, most_viral_month },
  tweets: [ { id, url, created_at, month, author{name,handle,avatar_url,bio,profile_location},
              text, media_urls[], metrics{likes,reposts,replies,quotes,views,ratio_score},
              language, country_code, country_confidence, topics[], award_tags[],
              hall_of_shame_tags[], ratio_reply{id,url,text,likes,author,created_at},
              editorial_roast } ],
  monthly_summaries: [...], country_recaps: [...] }
```

`meta` + `tweets` are required; summaries are optional. If `web/src/data/wrapped_2026.json` is absent or invalid, the site must fall back to `wrapped_2026.sample.json` without a build error.

## Frontend design constraints

- Utilitarian indie-directory aesthetic, modeled on fck-claude.dev/where. Stark light mode by default with a dark toggle.
- **No** purple/blue gradients, glassmorphism, floating blobs, oversized marketing hero, or live X embeds.
- Sans for headings/copy, mono for every metric, date, country code, ratio, and verdict tag.
- Hairline `1px` borders; no heavy shadows. Cards are compact and information-dense.
- The share action must export the card as a PNG with `html-to-image`, not a screenshot service.

## Current state

- **Real 2026 dataset built and cleaned.** All 12 months were fetched (5 global-viral pages + 3 hall pages per month, 2 for December), normalized, and aggregated into `web/src/data/wrapped_2026.json`: **4,785 unique tweets**, **12 verified hall receipts**, 11 countries from profile-location inference (721 tweets attributed; 4,064 stay null). Schema validation passes. The global checkpoints were fetched at a **450000** like floor (each month capped at 5 pages); `.env` now configures **100000** for the unrun broader pass — the raw files, not `.env`, are the source of truth for what was measured.
- **ScrapeBadger discovery is a second, curated source.** `scrapebadger_discovery.py` sweeps non-political iconic/WTF/funny/sport/pop-culture/racism-callout queries; hand-picked real records live in `data/discovery_selected.json` (237 posts in the current build) and `build_wrapped.py` merges them with the normalized months; curated picks override a monthly copy that an archive filter would otherwise drop. Targeted event sweeps (GTA 6, Spider-Man, the World Cup, Marvel/Netflix, AI/Sora, Minecraft) plus the six missing user examples added 64 genuinely new posts in the first pass and 66 more in the world/animal/viral sweep (including the Punch monkey story). `enrich_context.py` fetches the quoted/parent tweet for posts whose search result only had a `quoted_status_id` and writes `data/context_overrides.json`, which the builder applies. The full enrichment pass is resumable through `data/context_checked.json` and is only partially complete; re-run `python enrich_context.py` to continue. The broad political archive purge was reverted to keep the dataset growing; politics is excluded from new picks and non-pinned awards, while the owner explicitly restored the original six award winners (including the pinned Mamdani ratio).
- Archive-level filter: `build_wrapped.py` drops promo copy, giveaways, reply-farm prompts and six-figure reply floods before awards/country sections. A low-like (<50K) question with 10K+ replies counts as a farm; a statement with the same reply volume does not, because genuine ratios also out-reply their likes. `archive_include` in `data/curation.json` restores a false positive.
- Credits: the first account used all 100 (74 month fetch, 2 diagnostics, 18 reply pages, 4 India trial, plus the 2 leftovers spent on the India clause test). A **fresh account** (`acc_gtbyj55mxve5jod7wvliynmu24`, key in `.env`) then spent **42 of its 100**: 1 smoke test, 30 for India on 2026-01..06, 11 for 2026-07..09 (Sep only got `lang:hi` before the account paused). **58 credits remain.** Empty/rate-limited pages are free, and the rebuild used zero.
- The Hall of Shame ranks by `ratio_reply.likes / post likes`, not raw reply count. `fetch_ratio_replies.py` saves one page of X's ranked replies per candidate in `data/replies/`; `build_wrapped.py` keeps only the most-liked usable reply and only when it out-liked the post by at least 1.5x. Giveaways, contests and reply farms are excluded because their reply count is a queue, not a verdict. 18 candidates produced 14 inducted posts; four failed the out-like/farm check.
- **Manual review gate.** `review.py --hall` keeps/drops verified hall posts and `review.py --awards` pins one real winner per award. `review_ui.py` is a stdlib-only browser queue for the same decisions plus handle bans and custom roasts. Decisions live in `data/curation.json` and are applied by `build_wrapped.py`. Review can only select or remove real posts; it can never manufacture a reply, metric, or hall receipt. `curation.json` also carries `ratio_include`, a reviewer-chosen list of real archive posts that belong in the Ratio Wins section (it chooses the section only, never adds evidence).
- **Broader global pass is still configured, not run.** A 12-month global refetch at the blueprint's **100000** floor would need roughly 60+ credits at 5 pages/month, and a monthly checkpoint refuses a changed query unless that bucket is deleted first (deleting only `global_viral` preserves the hall pages). With 58 credits left, the better next spend is countries other than India. The country floor is now **50000** (`COUNTRY_MIN_FAVES`) so cricket/film virality can appear; global remains what was measured at 450000.
- **India coverage was an omission, not a filter result.** No country bucket was ever fetched: every monthly checkpoint contains only `global_viral` and `hall_of_shame`, so `country_recaps` was empty and only profile-location inference over the global pool could attribute a country. The original India clause (`lang:en (India OR IPL OR Bollywood OR Delhi OR Mumbai)`) also required the post *text* to name India in English, which no viral fan post does. The clause set is now: `lang:hi`; a wide Hinglish/English term net (India, Kohli, Modi, IPL, BCCI, "Team India", SRK, cities, crore, lakh…); and a seed clause of six real high-reach IN accounts. `place_country:IN` is **not** usable — Lobstr passes the query as typed into X's search box, and that operator is API-only (and only ~1–2% of posts carry geo tags).
- A tested caveat on `from:` seeds: some handle groups silently ignore both `since:`/`until:` and `min_faves:` (the IPL and T-Series clauses returned December 2026 posts with 12–5,013 likes for a January window and a 100K floor), while the six-account Modí/cricket/film clause respected both. Verify dates and like counts on any new seed clause before trusting it; normalize's outside-month reject is what catches the violation.
- **India buckets now cover 2026-01..09** (2 pages per clause, 3 clauses) and produce **292 India-attributed posts**, up from 17. At the 50K country floor this includes the cricket/film virality the 100K floor hid: `@imVkohli` 13 posts (404K, 196K, 178K, 104K…), `@BCCI` 5, `@iamsrk` 2, `@BeingSalmanKhan` 3. `@narendramodi` still dominates with 247. **2026-10..12 have no India buckets** — the account paused mid-run on 2026-09 and the remaining months were not fetched. Re-run `--month 2026-10/11/12 --buckets country_IN` to close that gap; 2026-09 is missing `country_IN_2` and `country_IN_3`.
- X silently returns **zero results for `max_faves`**, so the Hall of Shame query is `min_replies:20000 -filter:replies`; `build_wrapped.py` still drops hall-only posts with 15,000+ likes from the archive. Never reintroduce `max_faves` (or the blueprint's invalid `-min_faves`) into the query.
- Country attribution is the only inferred field: explicit profile-location matches only, no language inference. `country_confidence` is `medium` for a country name, `low` for a city; ambiguous/joke locations stay null. The Countries UI states this.
- December 2026 is partial (data through Dec 7; fetch ran Dec 8 UTC). The monthly counts make this visible. Re-fetching December after month end needs a fresh idempotency key, because the current key is derived only from the request body and would replay the old run for 30 days.
- `LOBSTR_ACCOUNT_ID` is empty, so the client resolves the single connected account: `acc_gtbyj55mxve5jod7wvliynmu24` (`@burner2008_1`, country IN). The first account was `acc_i2fxcfmezjbahia746bmd3cpx4`; its key is kept as `LOBSTR_API_KEY_OLD`. A stale `status=paused` whose `paused_until` has passed still blocks calls until Lobstr refreshes the record; direct calls fail free while paused.
- The website renders the generated document at build time and falls back to the fictional 30-post sample only when it is absent/invalid. Sample posts have an empty `url` and render "Sample post · no source" instead of a dead X link.
- `npm run build` passes with static export to `web/out/` (no sample badge, real X links, 4,785 tweets). The UI has not been visually reviewed in a browser.
- Phase 2 editorial fields (roasts, generated summaries) are intentionally empty; hashtags are used as real topics. The frontend has fallbacks for summaries and awards.

## Conventions

- Match existing naming and file structure; prefer editing over adding parallel abstractions.
- Keep changes scoped. No dependency additions without a reason tied to the task.
- Do not weaken validation, tests, or type checks to make a build pass.
- Verify with the narrowest check that covers the change (`pytest -q` for pipeline, `npm run build` for web).
