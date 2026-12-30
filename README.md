# The Daily Chronicle

**An automated digital broadsheet for America.** Every morning the newsroom researches the web, ranks and consolidates the day's news into six stories, writes and fact-checks each article, creates a labeled visual for every story, composes one front page, publishes it under the day's date and keeps it in an archive.

> *One page every morning. Six agents behind it.*

This repository implements the product described in [`PRD.md`](./PRD.md) as a working full-stack application:

- **Reader experience** — a traditional American broadsheet front page (masthead, lead well, secondary story, four-story lower deck, sources and editor's note), full article pages, archive, print stylesheet, downloadable PDF, and share links.
- **Automated newsroom** — a calendar-date scheduler and eight-stage agent workflow with durable checkpoints, retries, traceability and one-edition-per-date enforcement.
- **Live content pipeline** — 48 RSS feeds from established newsrooms, headline clustering, weighted scoring with diversity/duplicate-event penalties, multi-source dossiers, LLM writing and claim-level fact-checking, image generation, and deterministic fallbacks when no LLM or image key is available.

---

## Quick start

Requirements: **Node.js 22.13+** (built and tested on Node 24.18) and npm.

```bash
cp .env.example .env      # optional: add LLM / image provider keys
npm install
npm run build             # typecheck + build the React front end
npm start                 # production server on http://localhost:8787
```

Open **http://localhost:8787**.

For development with hot reload:

```bash
npm run dev               # API on :8787 + Vite on :5173
```

The first run seeds the SQLite archive with two real, source-cited editions dated **December 28 and 27, 2026** so the newspaper is immediately readable without any API keys. Every later edition is produced live by the workflow.

### Useful commands

| Command | What it does |
| --- | --- |
| `npm start` | Production Hono server that serves the API, live media and the built SPA (`dist/`). |
| `npm run dev` | Runs the API (`tsx watch`) and Vite dev server together. |
| `npm run build` | `tsc --noEmit` followed by `vite build`. |
| `npm test` | Unit/integration tests for calendar logic, DST, clustering, selection, dedupe, scheduling and PDF output. |
| `npm run generate -- --date 2026-12-29` | Runs the newsroom workflow from the command line. Resumes from checkpoints by default; `--force` starts an unpublished date over. |
| `node scripts/visual-check.mjs http://localhost:8787` | Playwright smoke test across desktop/tablet/mobile, checks navigation, archive search, labels and records screenshots. |
| `npm run generate -- --date YYYY-MM-DD --refresh-visuals` | Regenerates only the illustrations of a published edition with the current Visual Editor briefs (articles are untouched). Also available as `POST /api/admin/editions/:date/refresh-visuals`. |
| `node scripts/generate-seed-images.mjs` | Re-renders the twelve starter illustrations (free endpoint, paced ~45s/image). |
| `node scripts/optimize-images.mjs` | Trims and re-encodes the starter illustrations for the web. |

---

## What the reader sees

| Route | Page |
| --- | --- |
| `/` | Today's (latest published) edition — masthead, edition bar with Print / Download PDF / Share, lead story, secondary story, four-story lower deck, editor's note, production stats, full source list, previous edition. |
| `/edition/:date` | Any archived edition, with newer/older edition navigation and the same toolset. |
| `/story/:storyId` | Complete article with labeled image, byline, reading progress, sticky "In This Edition" rail, fact-check summary, source list and adjacent stories. |
| `/archive` | Every published edition with client-side search by date, headline or subject, PDF link and edition preview. |
| `/newsroom` | Production desk: schedule, providers/keys status (never secrets), manual commissioning, nine-stage pipeline, full agent activity log with inputs/outputs/failures, and the edition ledger. |

Reader interactions: **Print** uses a dedicated print stylesheet (front page fits a letter page; article pages print cleanly). **Download PDF** streams a server-rendered multi-page PDF built with PDFKit. **Share** uses the Web Share API where available and falls back to copying the URL. On small screens columns stack, type scales, and navigation remains reachable.

### Newspaper design

- **Masthead:** *The Daily Chronicle* in a blackletter face, flanked by volume/issue and edition metadata. It does not copy The New York Times logo, masthead or proprietary assets; the inspiration is the general American broadsheet idiom.
- **Typography:** Playfair Display for headlines, Source Serif 4 for body copy, Libre Franklin for labels and metadata, UnifrakturMaguntia for the masthead — all self-hosted via `@fontsource` (no external font requests at runtime).
- **Palette:** warm paper, black ink, hairlines and a restrained dark-red accent; rules, double rules and justified lead copy create the print feel.
- **Images:** every story has a visual. Synthetic images carry a visible **AI-GENERATED ILLUSTRATION** badge over the image and an explicit caption stating it is not a photograph of the event. The PDF prints the same label.

---

## How the automated newsroom works

### Daily Scheduler Agent

`server/scheduler.ts` wakes every 30 seconds and compares the **calendar date in the publication timezone** (`America/New_York` by default) with the date of the current edition.

- It does **not** use a 24-hour interval or `now + 24h`. Dates are computed with `Intl.DateTimeFormat` in the target IANA timezone, and local midnight is converted to UTC by iterating the real offset (see `server/lib/time.ts`), so spring-forward and fall-back days are handled correctly.
- The default trigger is `PUBLISH_AT=00:00`: the first tick after local midnight requests the new date's edition. A later time such as `06:00` is supported: before 06:00 the current edition date is still the previous day; at 06:00 it is the new day.
- On boot the scheduler catches up: if the current edition date has no edition, it starts generation automatically. A failed edition is retried after a cooldown.
- Duplicate triggers are harmless: the scheduler checks for an existing edition, the orchestrator coalesces concurrent in-process requests for the same date, and SQLite enforces `UNIQUE(publication_date)`.
- `POST /api/cron/trigger` exposes the same check for an external scheduler (for example Cloudflare Cron Triggers). Protect it with `CRON_SECRET` (`x-cron-secret` header, bearer token, or `?secret=` for schedulers that cannot set headers).

### Chief Editor / Orchestrator

`server/agents/orchestrator.ts` owns the workflow, checkpoints, validation and publication.

```
trigger → discover → select → research → write → factcheck → visuals → compose → publish
```

- **Durable checkpoints.** After every successful stage the artifact is saved in `editions.pipeline_state`. If a later stage fails, the edition is marked `failed`, its completed stories remain in the database, and a retry resumes from the failed stage. Resumed stages are logged as `skipped` with a note that the checkpoint was restored.
- **Single-flight lock.** Concurrent `generate` calls for the same date share one promise; the second caller receives the finished edition marked as a duplicate.
- **No duplicate editions.** A published date is never regenerated — even with `force: true`, the published edition is returned untouched. A stale `generating` row left by a crash or another worker is recovered on restart and resumed.
- **No future editions.** Manual generation is rejected for dates after the current edition date in the publication timezone.
- **Validation before publish.** Exactly six stories, unique headlines, at least four paragraphs each, at least one valid source URL, a labeled visual, and a fact-check status of `passed` or `revised`. Anything less stays in draft/failed and is never published.
- **Traceability.** Every stage writes an `agent_runs` row with agent name, stage, status, attempt, input summary, output summary, error, timestamps and duration. The Newsroom page renders this trace, including JSON payloads.

### News Research Agent

`server/agents/research.ts` and `server/providers/feeds.ts`.

**Discovery.** Parallel public RSS feeds from NPR, BBC, CNN, NBC News, ABC News, CBS News, PBS NewsHour, The Wall Street Journal, Politico, The Hill, ProPublica, The New York Times, STAT News and The Washington Post (48 feeds in total). Optional NewsAPI and Tavily search supplements activate when their keys are present. Failed feeds are recorded and never block the edition.

Candidate hygiene:

- canonicalized URLs and de-duplication by URL and publisher+title;
- removes sports, horoscopes/deals/recipes and multi-topic newsletter roundups that would poison clustering;
- drops items older than 96 hours;
- classifies each item into Politics, World, Economy, Technology, Health & Science, Environment, National, Justice or Culture using subject rules (feed section is only a fallback).

**Consolidation.** Headlines are tokenized with light stemming. Frequent political actors (“Trump”, “Congress”, “bill”, “law”, “say”) count at only 0.35 weight so they cannot merge unrelated stories. Each candidate is compared to a cluster's lead headline only (no transitive chaining); two shared distinctive terms — or one distinctive term plus a long tail of shared context words — are required. A second pass merges leads that still overlap strongly.

**Scoring.** Clusters are scored with the PRD weights:

| Criterion | Weight | Evidence |
| --- | --- | --- |
| National importance | 30% | Weighted policy/security/economic/health/climate terms, US relevance, analysis/roundup penalty |
| Public impact | 25% | Scale words (millions, nationwide, states), affected groups, emergencies, rules/laws |
| Recency | 20% | Exponential decay over the freshest item in the cluster |
| Source credibility | 15% | Tier-1 newsroom base plus coverage bonus for additional distinct publishers |
| Diversity of coverage | 10% | Distinct publishers in the cluster |

**Selection.** Greedy selection of exactly six clusters applies penalties for repeating a category (0.10 per repeat), a lead publisher (0.04), single-source clusters (0.07), and — most importantly — any remaining cluster sharing a distinctive term with an already selected lead (shared-topic/event penalty of 0.24–0.38). The selected set therefore spans subjects instead of returning six angles on the same event. If fewer than six distinct credible clusters exist, selection throws and the edition fails; it never invents or pads stories.

The ranking, weights, publisher lists and per-criterion scores are written to the agent trace. The selector also benches the next six diverse clusters as reserves: during Research, if a chosen story's reporting file is too thin to support a front-page article, the best-documented reserve with stronger evidence is promoted and the swap is recorded in the trace.

### Research stage

For each selected cluster the agent keeps up to five distinct-publisher sources, fetches their article pages (with timeout), strips scripts/navigation/boilerplate, prefers JSON-LD `articleBody` or semantic article containers, and builds a dossier capped at ~24k characters. When a page cannot be fetched, the wire summary is used with an explicit note that it is a summary only. Fetch failures are recorded.

### Journalist Agent

`server/providers/llm.ts` supports any OpenAI-compatible endpoint (OpenAI, OpenRouter, DeepSeek, Groq, Ollama), Anthropic Messages, and Google Gemini. Configure it with `LLM_PROVIDER` / `LLM_MODEL` / `LLM_API_KEY`, or simply set a provider key (`OPENAI_API_KEY`, `GEMINI_API_KEY`, etc.) and let `LLM_PROVIDER=auto` choose.

The writer prompt enforces newspaper craft and source discipline: third-person American English, AP style, inverted pyramid, 380–620 words, 7–12 paragraphs, 2–4 subheads, at most one exact quote from the dossier, no invented facts/people/statistics/background, no chatbot phrasing. The response is coerced into a strict JSON shape: headline length checks, paragraph/subhead/quote validation, banned-phrase rejection, minimum length. Invalid output is retried once.

**Extractive fallback (no LLM).** The agent assembles an attributed report only from fetched source text and named-publisher summaries, adds explicit attribution, and refuses to write if there is insufficient material. It is recorded as `extractive` or `hybrid` in the trace.

### Fact-Check Desk

With an LLM, every article is checked claim-by-claim against the dossier: unsupported facts/numbers, inexact quotations, allegations stated as facts and loaded language. A `revise` verdict sends the article back to the Journalist Agent with the exact issues; the revised draft is checked again. If critical problems survive a second review, the desk reverts that story to the strictly attributed extractive compilation and records why.

Without an LLM, deterministic checks verify structural sourcing, minimum substance, banned phrases and attribution, and the trace says so explicitly.

### Visual Editor Agent

Before any image is generated, the Visual Editor asks the configured LLM for a **story-specific art-direction brief** built from the article's headline, dek and summary (a concrete scene, objects and setting tied to that story, with no identifiable real people, legible text, seals or logos). That brief becomes the core of the image prompt. If no LLM is configured or the brief call fails, the image falls back to a fixed direction for the article's section, and the trace records why.

`server/providers/images.ts` supports:

- **OpenAI** Images API (`gpt-image-1` by default; configurable `IMAGE_MODEL`/`IMAGE_BASE_URL`);
- **Google Gemini** image models (`generateContent` with image output);
- **Pollinations** free Flux endpoint (no key; roughly one image per 45 seconds);
- **none** → deterministic coded editorial illustrations drawn as SVG by `server/agents/illustration.ts`.

Each image gets a visible **AI-generated illustration** badge in the reader and PDF, an explanatory caption (“not a photograph of the event”), and a credit. Prompts ask for realistic editorial photography aesthetics, symbolic/scene-based composition, no identifiable real people, no fake documents, no logos or text, and no gore. Provider failures are retried, then fall back to a coded illustration so one bad image never blocks an edition.

> **Starter artwork note:** the twelve illustrations in the seeded Dec 27–28 editions were rendered through Pollinations Flux and post-processed locally by `scripts/optimize-images.mjs` (letterbox/provider mark trimmed, progressive JPEG, 26–55 KB each). They live in `public/images/editions/`. The Gemini key used for writing in the local `.env` has zero free-tier quota for Gemini image models, which is why the local `.env` sets `IMAGE_PROVIDER=pollinations`. Point `IMAGE_PROVIDER` at `openai` or `gemini` (with a key that has image quota) to use those instead.

### Newspaper Designer Agent

Assigns the lead, secondary and four lower-deck stories; validates completeness; saves the six stories and layout; `server/pdf.ts` renders a print-ready edition: a broadsheet front page (masthead, lead headline/dek, labeled lead image, three-column lead text, “Inside this edition” strip), one full page per remaining story with its visual, and a Sources & Editorial Credits page, with running heads/footers and page numbers.

---

## Configuration

Copy `.env.example` to `.env`. Secrets are read only on the server and never sent to the browser (the Newsroom shows provider names and configured flags only).

### Publication

| Variable | Default | Notes |
| --- | --- | --- |
| `PUBLICATION_TIMEZONE` | `America/New_York` | IANA timezone that defines the publication calendar. |
| `PUBLISH_AT` | `00:00` | 24-hour local time. Midnight = date-change trigger; set e.g. `06:00` for an early-morning deadline. |
| `SCHEDULER_ENABLED` | `true` | Set `false` to pause automatic runs; manual commissioning still works. |
| `PORT` | `8787` | API/production HTTP port. |
| `APP_URL` | `http://localhost:8787` | Public origin used in generated links and logs. |
| `NEWSPAPER_NAME` | `The Daily Chronicle` | Used by the server/PDF. The web masthead is styled for “The Daily Chronicle”. |
| `DATABASE_PATH` | `data/newsbot.db` | SQLite file (Node's built-in `node:sqlite`; no native build step). |
| `MEDIA_DIR` | `data/media` | Live-generated images, served at `/media/*`. |
| `EXPORTS_DIR` | `data/exports` | Reserved for exported artifacts. |

### Access control

| Variable | Notes |
| --- | --- |
| `ADMIN_TOKEN` | When set, `POST /api/admin/generate` and `/api/admin/editions/:date/retry` require `x-admin-token` or `Authorization: Bearer …`. The Newsroom UI asks for the token and keeps it in `sessionStorage` only. |
| `CRON_SECRET` | When set, `POST /api/cron/trigger` requires `x-cron-secret`, bearer token or `?secret=…`. |

Leaving tokens empty is convenient for local use but **set both before exposing the server to a network**.

### Writing / LLM

`LLM_PROVIDER` = `auto` | `openai` | `anthropic` | `gemini` | `openrouter` | `deepseek` | `groq` | `ollama` | `none`.

- `LLM_API_KEY` (generic) or the provider-specific key (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, `DEEPSEEK_API_KEY`, `GROQ_API_KEY`; Ollama needs `OLLAMA_BASE_URL`).
- `LLM_MODEL` overrides the default (`gpt-4.1-mini`, `claude-sonnet-4-20250514`, `gemini-flash-lite-latest`, etc.). `LLM_BASE_URL` overrides the endpoint for self-hosted gateways. The local `.env` uses `gemini-flash-lite-latest` because the provided Gemini key's free-tier quota for `gemini-3.5-flash` was exhausted during testing while the Flash-Lite line still had quota.

### Images

`IMAGE_PROVIDER` = `auto` | `openai` | `gemini` | `pollinations` | `none`.

- `auto`: uses an OpenAI/Gemini key when available, otherwise coded illustrations.
- `IMAGE_API_KEY`, `IMAGE_MODEL`, `IMAGE_BASE_URL`.
- `pollinations`: free Flux endpoint, no key, ~45s per image. The workflow processes images sequentially in this mode, so six images take about five minutes — within the 30-minute publication target.

### Extra discovery (optional)

`NEWSAPI_KEY` adds NewsAPI US top headlines. `SEARCH_API_KEY` with `SEARCH_PROVIDER=tavily` adds a Tavily news search. Both degrade gracefully when absent or failing.

---

## Data model

SQLite tables (see `server/store.ts`):

- `editions` — id, unique publication_date, timezone, status (`generating`/`failed`/`published`), volume, issue, headline, subheadline, editor_note, trigger, model, generation_ms, published_at, timestamps, error, layout JSON, pipeline_state JSON.
- `stories` — one per rank per edition, headline, dek, kicker, category, tags, byline, summary, article blocks JSON, fact_check JSON, word count, read time.
- `sources` — publisher, title, URL, published_at, role (`primary`/`supporting`/`reference`), order.
- `images` — url, alt, caption, credit, image_type, attribution, prompt, dimensions.
- `agent_runs` — agent, stage, status, input/output JSON, error, started/completed timestamps, duration, attempt.
- `publications` — one per edition (unique edition_id), published_at, page_url, pdf_url.

The database is created automatically; `server/seed/index.ts` loads the starter archive only when no editions exist, in a transaction. Seeded editions are marked with `model = "Seed edition · human-reviewed newsroom copy"` and contain real reporting from December 27–28, 2026 with links to AP, NPR, Reuters, PBS, BBC, Bloomberg, STAT, The Hill, Politico, CISA-style primary documents and others as appropriate. They are not passed off as live agent output.

---

## API

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Liveness and latest edition summary. |
| `GET` | `/api/editions?limit=&offset=` | Published edition summaries, newest first. |
| `GET` | `/api/editions/latest` | Latest published edition with stories, sources, images, layout. |
| `GET` | `/api/editions/:date` | Published edition for `YYYY-MM-DD`, plus previous/next. |
| `GET` | `/api/editions/:date/pdf` | Generated PDF (`?download=1` for attachment). |
| `GET` | `/api/stories/:storyId` | Full story, edition summary, previous/next and other stories. |
| `GET` | `/api/schedule` | Timezone, publish time, edition date, next run, last scheduler result. |
| `GET` | `/api/newsroom` | Schedule, safe provider config, edition summaries, latest agent runs, stats. |
| `POST` | `/api/admin/generate` | `{date?, force?, trigger?}` → generate/resume or return duplicate. Admin-protected when configured. |
| `POST` | `/api/admin/editions/:date/retry` | Resume from the last successful checkpoint. |
| `POST` | `/api/cron/trigger` | Scheduler check for external cron; cron-protected when configured. |
| `GET` | `/sitemap.xml`, `/robots.txt` | SEO endpoints built from published editions/stories. |
| `GET` | `/media/*` | Live-generated images (static files from `MEDIA_DIR`). |

Responses use JSON errors `{ "error": "...", "code": "...", "edition"?: {...} }` with proper status codes (`400` validation, `401` auth, `404` not found, `409` conflict, `500` generation failure with the failed edition attached when available).

---

## Reliability, security, performance

- **One edition per date:** unique DB constraint + orchestrator coalescing + scheduler check + published immutability.
- **Retries and resume:** provider clients retry transient failures; LLM stages retry malformed output; checkpoints let failed workflows resume from the failed stage; interrupted `generating` rows and `running` runs are marked failed on boot and recovered.
- **Incomplete editions are never published:** validation in the Designer stage and again in Publication; `publications` row only created after validation.
- **Security:** API keys live only in server env; no provider is called from the browser; React escapes all rendered content; generated text is plain text (markdown/HTML stripped and coerced to a strict block schema) — no `dangerouslySetInnerHTML`; image URLs are restricted to local `/images` or `/media` paths when rendering PDFs (no SSRF/file traversal via image paths); admin and cron endpoints use constant-time token comparison; security headers (`nosniff`, `SAMEORIGIN`, referrer policy, permissions policy, COOP) are applied.
- **Performance:** self-hosted Latin font subsets, small optimized JPEGs, lazy loading below the fold, one API call for the homepage, no client-side framework beyond React/Router, SQLite WAL mode, PDF generated on demand. Homepage payload is a few hundred KB including images.
- **Responsive and accessible:** semantic landmarks/headings, `aria-label`s on controls, skip link, visible focus rings, `aria-live` for status messages, labeled form fields, keyboard-operable `<details>` trace, reduced-motion support.

---

## Tests and verification

`npm test` runs 14 tests covering:

- midnight and early-morning edition-date logic in `America/New_York`;
- DST spring-forward (23-hour day) and fall-back (25-hour day) midnight conversion;
- calendar arithmetic and invalid-date rejection;
- category classification, same-publisher de-duplication and cluster separation of lookalike stories;
- selection weights, event/topic penalties and the “never pad with invented stories” failure;
- seed idempotency, published-edition immutability, future-date rejection;
- scheduler trigger-once and duplicate-tick behavior;
- complete multi-page PDF generation.

`node scripts/visual-check.mjs` drives Chromium at 1440px, 834px and 390px across home, story, archive, newsroom and archived-edition pages, checks zero broken images, zero horizontal overflow and expected headings, and exercises story navigation and archive search. Screenshots are written to a temp directory.

The live workflow was also exercised end-to-end against an isolated database using the real providers: discovery → selection → research (with a thin-story swap from the reserve bench) → Gemini Flash-Lite writing and fact-checking → six Pollinations visuals → compose → publish. It produced a six-story edition in about **5.2 minutes** (310 seconds), well inside the 30-minute target. A separate run after the Gemini daily quota was exhausted completed through the extractive fallback and coded/HTTP image path, confirming graceful degradation. Isolated test databases and media were removed afterwards.

---

## Project structure

```
.
├─ index.html
├─ package.json / tsconfig.json / vite.config.ts
├─ .env.example                 secrets template (never commit .env)
├─ PRD.md                       product requirements
├─ public/
│  ├─ favicon.svg
│  └─ images/editions/…         twelve starter illustrations (Dec 27–28)
├─ scripts/
│  ├─ generate-seed-images.mjs  Pollinations renderer (paced)
│  ├─ optimize-images.mjs       trim + JPEG optimization
│  └─ visual-check.mjs          Playwright smoke test/screenshots
├─ shared/types.ts              types shared by API and UI
├─ server/
│  ├─ index.ts                  bootstrap, seed, scheduler, HTTP server
│  ├─ app.ts                    Hono routes, auth, static/SPA/media serving
│  ├─ config.ts                 env loading and provider resolution
│  ├─ store.ts                  node:sqlite schema + data access
│  ├─ scheduler.ts              Daily Scheduler Agent
│  ├─ pdf.ts                    PDFKit edition renderer
│  ├─ lib/time.ts               timezone/calendar helpers
│  ├─ agents/
│  │  ├─ orchestrator.ts        Chief Editor workflow + checkpoints
│  │  ├─ research.ts            discovery hygiene, clustering, scoring, selection
│  │  ├─ prompts.ts             writer / fact-check / revision prompts + schemas
│  │  ├─ dossier.ts             article text fetching/extraction
│  │  └─ illustration.ts        coded SVG fallback artwork
│  ├─ providers/
│  │  ├─ feeds.ts               48-feed RSS rack
│  │  ├─ extra.ts               optional NewsAPI / Tavily
│  │  ├─ llm.ts                 OpenAI-compatible / Anthropic / Gemini client
│  │  └─ images.ts              OpenAI / Gemini / Pollinations image client
│  ├─ seed/                     starter editions + loader
│  └─ cli/generate.ts           command-line generation
└─ src/
   ├─ main.tsx / App.tsx / styles.css
   ├─ lib/api.ts, format.ts
   ├─ components/  Masthead, FrontPage, ArticleImage, Toolbar, Footer, States, Icons
   └─ pages/       HomePage, EditionPage, StoryPage, ArchivePage, NewsroomPage, NotFoundPage
```

---

## Deployment notes

### One-click Render blueprint

[`render.yaml`](./render.yaml) defines a **free-plan** Node web service. It runs `npm ci && npm run build` then `npm start`, health-checks `/api/health`, generates `ADMIN_TOKEN` and `CRON_SECRET`, and defaults to no-key image generation (`IMAGE_PROVIDER=pollinations`).

1. In Render, choose **New → Blueprint** and connect the `manjula049-r/newsbot` repository (or paste its public Git URL).
2. Leave the optional provider keys blank to use the built-in fallbacks, or paste your `GEMINI_API_KEY` / `OPENAI_API_KEY` to enable LLM writing and fact-checking.
3. After the first deploy, set `APP_URL` to the service URL (for example `https://newsbot.onrender.com`).
4. Copy the generated `ADMIN_TOKEN` / `CRON_SECRET` from the Render dashboard's Environment tab into the Newsroom page when commissioning or retrying editions.

> **Free tier caveat:** Render's free plan has no persistent disk, so the SQLite archive and generated images live on ephemeral storage and reset when the service restarts or redeploys (the starter editions re-seed automatically). Free services also spin down after 15 minutes of inactivity, which pauses the in-process daily scheduler. For permanent editions and reliable scheduling, upgrade to `plan: starter`, add a disk mounted at `/var/data`, and set `DATABASE_PATH=/var/data/newsbot.db`, `MEDIA_DIR=/var/data/media`, `EXPORTS_DIR=/var/data/exports` (the previous blueprint configuration).

### Vercel (serverless + Blob snapshot)

[`vercel.json`](./vercel.json) deploys the SPA as static Vite output and the entire Hono API as one Node serverless function (`api/index.ts`). Because Vercel has no persistent local disk, the app adapts automatically when `VERCEL=1`:

- SQLite lives in ephemeral `/tmp/newsbot.db`. On cold start the function downloads the latest archive snapshot from **Vercel Blob** (`newsbot/newsbot.db`); if none exists it seeds the starter editions and uploads one. The snapshot is refreshed per request when another instance has uploaded a newer version, and uploaded after every mutating `/api/admin/*` or `/api/cron/trigger` call.
- Generated story images are uploaded to **Vercel Blob** (public URLs) instead of `/media/...`; the PDF endpoint fetches those Blob images to embed them.
- **Vercel Cron** replaces the in-process scheduler: `vercel.json` schedules a daily GET to `/api/cron/trigger` at 05:05 UTC (00:05 ET in winter, 01:05 ET in summer). Vercel sends `Authorization: Bearer $CRON_SECRET` automatically when `CRON_SECRET` is set in the project environment.
- `IMAGE_PROVIDER=none` is recommended on Vercel: Pollinations can take ~5 minutes for six images, close to the function's `maxDuration` (300 s). Coded SVG illustrations are instant.
- Bundle note: the function includes `public/**` (seed images for PDF) and `node_modules/pdfkit/js/data/**` (PDFKit font metrics).

Setup:

1. Create a Vercel project from `manjula049-r/newsbot` (framework preset: Vite) or run `vercel` in the repo.
2. In the project's **Storage** tab, create a **Blob** store and connect it to the project (`BLOB_READ_WRITE_TOKEN` is added automatically).
3. Add environment variables: `LLM_PROVIDER` (`auto`), `GEMINI_API_KEY` (optional, enables LLM writing), `IMAGE_PROVIDER` (`none`), `ADMIN_TOKEN`, `CRON_SECRET`, and `APP_URL` (your `https://…vercel.app` URL).
4. Deploy. The first request seeds the Blob archive; `GET /api/health` should return `{ "ok": true }`.

> **Concurrency caveat:** the Blob snapshot is a last-writer-wins copy of the SQLite file. It is reliable for reading and for occasional admin/cron generation, but two simultaneous generations on different function instances could race. For heavy multi-writer production use, swap the store for a hosted database (Turso/libSQL or Postgres).

The implementation is a Node.js Hono server plus static SPA, which keeps the multi-agent workflow, SQLite persistence and PDFKit rendering in one process. It runs on any Node host (Render, Railway, Fly.io, a VPS, Docker, etc.) with a persistent disk for `data/`. The suggested Cloudflare Workers/D1/R2 stack from the PRD is an option, not a requirement; moving there would mean swapping the store (D1), media directory (R2) and PDF renderer, and adding a Cron Trigger that calls `POST /api/cron/trigger`.

Before exposing an instance publicly:

1. Set strong `ADMIN_TOKEN` and `CRON_SECRET` values.
2. Put the server behind HTTPS (reverse proxy or platform).
3. Set `APP_URL` to the public origin.
4. Keep `.env` and `data/` out of source control (`.gitignore` already excludes `.env`, `dist`, runtime media/exports and the local DB).
5. Review the requirements of your LLM/image providers, and keep the AI-illustration labels intact.

---

## Known limits and honest notes

- **Live sources at generation time:** the seeded Dec 27–28 editions are frozen snapshots. A live run for the current date uses whatever those 48 feeds carry at that moment; if fewer than six distinct credible stories are available, the workflow fails loudly instead of padding the paper.
- **Extractive fallback is not award-winning prose:** without an LLM the app still produces an attributed, source-grounded edition (and labels the mode in the newsroom trace), but the writing is compilation-style. Configure an LLM for newspaper-quality prose.
- **Provider quotas:** the live run depends on the quota of the configured LLM and image providers. The author's Gemini key hit its free-tier limit for `gemini-3.5-flash` and for Gemini image models during testing, so the local `.env` uses `gemini-flash-lite-latest` for writing (verified working) and Pollinations Flux for images. If a provider is exhausted, the workflow still completes using the attributed extractive writer or coded illustrations and says so in the trace; configure keys with sufficient quota for the intended production load.
- **Clustering is heuristic, not semantic embeddings:** headline token overlap handles the common wire cases and was tuned against the live feed set, but unusual headline phrasing can still split one event or merge two closely worded ones. The source list, duplicate-topic selection penalties and LLM fact-check provide defence in depth.
- **No authentication for readers:** this is a public newspaper; only generation and cron endpoints are protected.
- **Cloudflare-native components are not included:** the app uses Node, SQLite and local media as permitted by the PRD's “technology choices are recommendations” clause.
