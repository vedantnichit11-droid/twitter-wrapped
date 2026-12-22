# Twitter Wrapped 2026

The year on X, measured. A static editorial site and data pipeline tracking 2026's most viral posts, global awards, country recaps, monthly timelines, and verified ratios.

**Live site:** [getxwrapped.vercel.app](https://getxwrapped.vercel.app/)

![Twitter Wrapped 2026 — Cover](docs/screenshots/hero.png)

## Screenshots

### Global Awards
Six category winners from 2026, plus handpicked highlights and a searchable 4,782-post archive.

![Global Awards](docs/screenshots/awards.png)

### Ratio Wins
Verified replies that out-liked the original post by at least 1.5x, ranked by ratio.

![Ratio Wins](docs/screenshots/ratios.png)

### Statistics
Monthly post volume, engagement spikes, and the most-discussed topics across the year.

![Statistics](docs/screenshots/statistics.png)

## What's in the repo

- **`web/`** — Next.js 15 (App Router, static export) frontend with Tailwind CSS, Recharts, light/dark theme toggle, and PNG card export via `html-to-image`.
- **`pipeline/`** — Python 3.11 data pipeline for collecting 2026 posts month by month, normalizing and validating records against `schema.py`, verifying ratio replies (`ratio_reply.likes / post.likes >= 1.5`), and building `web/src/data/wrapped_2026.json`.

The current dataset in `web/src/data/wrapped_2026.json` covers **4,785** posts across **11** countries and **12** verified Hall of Shame receipts.

## Running locally

### Web app

```bash
cd web
npm install
npm run dev
```

To build the static export (`web/out/`):

```bash
npm run build
```

### Data pipeline

```bash
cd pipeline
source .venv/Scripts/activate
python -m pytest -q
```

To open the local curation UI or rebuild the dataset:

```bash
python review_ui.py
python build_wrapped.py
```
