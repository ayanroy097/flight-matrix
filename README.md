# Flight Matrix

**Flexible-date, open-jaw flight fare optimizer and tracker.**

Flight Matrix answers a different question from a normal flight search:

> Given an origin, a travel month, a region, and a minimum/maximum stay, what is the cheapest combination of departure date, arrival gateway, return date, and departure gateway?

The default profile is the concrete use case this project was built for:

- Origin: **Bengaluru / BLR**
- Travel month: **November 2026**
- Region: **Western + Central Europe**
- Stay: **10–15 days**
- Cabins: **Economy + Business**
- Open-jaw: **enabled** — e.g. `BLR → MAD`, then `BCN → BLR`
- Currency: **INR**

It is deliberately not a browser-clicking bot. The search engine uses structured Google Flights data through SerpApi, stores observations in SQLite, and exposes the same engine through a Next.js dashboard, CLI, cron endpoint, and MCP server.

## Why this architecture

A naïve brute-force search blows up quickly:

```text
30 departure dates × 6 stay lengths × 40 arrivals × 40 departures × 2 cabins
= 576,000 theoretical combinations
```

Flight Matrix reduces provider calls without throwing away the combinatorial search:

1. **Discover** promising routes with Google Flight Deals using the complete month and exact stay range.
2. **Scan exact one-way fares** for each relevant outbound and return date, querying multiple European airports in each provider request.
3. **Join locally**: every compatible outbound quote is combined with every compatible inbound quote where the stay is within the configured range.
4. **Rank** the matrix by fare, stops, duration, verification confidence, and mixed-cabin risk.
5. **Verify the leaders** as actual round-trip or multi-city/open-jaw searches. This catches the important fact that `BLR→MAD + BCN→BLR` as two one-ways can price differently from a single open-jaw ticket.
6. **Persist every run** so route-level lows and price drops can be tracked over time.

## Search modes

| Mode | Date coverage | Gateway coverage | Verification | Expected quota use |
|---|---|---|---|---|
| `quick` | Roughly every second day + deal dates | 10 gateways | Small beam | Low |
| `balanced` | Every departure day | Up to 40 discovered/curated gateways in one batch | Top same-city + open-jaw candidates | Roughly ~200 live calls for both cabins on a cold cache |
| `exhaustive` | Every departure day | Up to 55 gateways, split into smaller chunks | Larger beam + deep search | **High — can exceed 1,000 calls** |

The exact number varies with the month, stay window, cached queries, returned choices, and verification tokens. Repeated identical SerpApi requests are cached locally for 55 minutes by default; SerpApi also has its own identical-query cache. Exact scans run with bounded concurrency (`SEARCH_CONCURRENCY=4` by default) so a month-wide search does not take one network round-trip at a time.

`exhaustive` means exhaustive over the configured **gateway universe**, not literally every commercial runway in Europe. The curated airport registry is in `src/lib/airports.ts`; Flight Deals can add additional discovered gateways ahead of that list. Add airports there if you want a larger universe.

## Stack

- **Next.js 16 / React 19 / TypeScript** — dashboard + API routes
- **better-sqlite3** — local persistent fare history
- **SerpApi**
  - Google Flights Deals for candidate discovery
  - Google Flights for exact one-way / round-trip / multi-city verification
- **MCP TypeScript SDK v2** — local stdio MCP server for Codex or other MCP hosts
- **Node test runner** — pure search/date/ranking tests
- **Docker** — optional self-hosting

## 1. Get a SerpApi key

Create a SerpApi account and obtain an API key:

- https://serpapi.com/
- Google Flights API docs: https://serpapi.com/google-flights-api
- Google Flights Deals API docs: https://serpapi.com/google-flights-deals-api

Do **not** commit the key.

## 2. Run locally

Requirements:

- Node.js 22+
- npm

```bash
git clone https://github.com/ayanroy097/flight-matrix.git
cd flight-matrix
npm install
cp .env.example .env
```

Edit `.env`:

```dotenv
SERPAPI_API_KEY=your_key_here
DATABASE_PATH=./data/flight-matrix.db
DEFAULT_CURRENCY=INR
```

Initialize and seed the default November profile:

```bash
npm run db:init
npm run seed
```

Run the dashboard:

```bash
npm run dev
```

Open `http://localhost:3000`.

## CLI

Run the default seeded profile:

```bash
npm run search
```

Run by profile id:

```bash
npm run search -- 1
```

Or by profile name:

```bash
npm run search -- "BLR Europe November 2026"
```

Refresh every enabled profile:

```bash
npm run refresh
```

That command is the intended target for `cron`, `launchd`, systemd timers, or a container scheduler.

## Daily tracking

### Option A — local/VPS cron

For a persistent machine, the simplest setup is:

```cron
0 8 * * * cd /path/to/flight-matrix && /usr/bin/npm run refresh >> /var/log/flight-matrix.log 2>&1
```

Use the machine's timezone or adjust the cron expression.

### Option B — deployed app + GitHub Actions trigger

The project includes `.github/workflows/refresh.yml`, which calls:

```text
POST /api/cron
Authorization: Bearer <CRON_SECRET>
```

Set these repository secrets:

- `TRACKER_URL` — e.g. `https://flights.example.com`
- `CRON_SECRET` — same value as the deployment's `CRON_SECRET`

The included schedule is `02:30 UTC`, i.e. `08:00 Asia/Kolkata`.

**Important:** SQLite needs persistent disk. Do not deploy this unchanged to an ephemeral/serverless filesystem and expect history to survive. A small VPS, Fly.io volume, Railway volume, or any Docker host with a persistent mount is a better fit. If you want pure serverless later, replace the repository layer with Postgres/Turso.

## Notifications

Set:

```dotenv
NOTIFY_WEBHOOK_URL=https://your-webhook.example/flight-drop
PRICE_DROP_NOTIFY_PERCENT=7
```

Before a run is saved, Flight Matrix compares each result to the prior historical low for the same route key. If the new fare is lower by at least the configured percentage, it POSTs JSON to the webhook.

This is deliberately a generic webhook rather than hard-wiring Telegram/Slack/Discord. Add an adapter in `src/lib/notify.ts` if you want a specific service.

## MCP for Codex

Start the server manually:

```bash
npm run mcp
```

It uses stdio and exposes:

- `list_profiles`
- `upsert_profile`
- `search_flexible_flights`
- `get_best_itineraries`
- `get_price_history`

### Add it to Codex

A local stdio MCP server can be configured in `~/.codex/config.toml`:

```toml
[mcp_servers.flight_matrix]
command = "npm"
args = ["--prefix", "/ABSOLUTE/PATH/TO/flight-matrix", "run", "mcp"]
enabled = true

[mcp_servers.flight_matrix.env]
SERPAPI_API_KEY = "YOUR_KEY"
DATABASE_PATH = "/ABSOLUTE/PATH/TO/flight-matrix/data/flight-matrix.db"
DEFAULT_CURRENCY = "INR"
```

You can also keep the API key in the project's `.env`; the application calls Node's environment-file loader for CLI/MCP execution. Keeping secrets out of `config.toml` is preferable if that file is synced or backed up.

Verify in Codex with:

```bash
codex mcp list
```

A useful agent request after setup is:

```text
Use flight_matrix. Search my BLR Europe November 2026 profile fresh. Give me the ten cheapest verified economy options and ten cheapest verified business options. Prefer open-jaw routes when they are cheaper, call out mixed-cabin results, and compare each fare with its stored history.
```

## HTTP API

### Profiles

```text
GET  /api/profiles
POST /api/profiles
```

Example POST body:

```json
{
  "name": "BLR Europe November 2026",
  "origin": "BLR",
  "month": "2026-11",
  "scope": "western-central-europe",
  "minStayDays": 10,
  "maxStayDays": 15,
  "currency": "INR",
  "adults": 1,
  "cabins": ["economy", "business"],
  "allowOpenJaw": true,
  "maxStops": 2,
  "maxDurationMinutes": 1800,
  "budget": "balanced",
  "enabled": true
}
```

### Run a search

```text
POST /api/search
```

```json
{ "profileId": 1 }
```

### Latest offers

```text
GET /api/offers?profileId=1&limit=100
```

### Price history

```text
GET /api/history?profileId=1&routeKey=<encoded-route-key>
```

### Scheduled refresh

```text
POST /api/cron
Authorization: Bearer <CRON_SECRET>
```

## Data model

SQLite tables:

- `search_profiles` — reusable search definitions
- `search_runs` — run status, timestamps, provider-call count, warnings
- `offers` — normalized fare observations; every successful run creates new history rows
- `provider_cache` — short-lived cache for identical upstream queries

A route key is stable across runs:

```text
<cabin>|<outbound-date>|<arrival-airport>|<return-date>|<departure-airport>
```

For example:

```text
economy|2026-11-10|MAD|2026-11-23|BCN
```

## What “verified” means

There are intentionally two result classes:

### `separate-tickets`

The optimizer found a cheap outbound and inbound independently and summed them. This is useful for discovery but it is **not** proof that a single open-jaw fare prices at that amount.

### `verified-roundtrip` / `verified-open-jaw`

Flight Matrix made the appropriate round-trip or multi-city Google Flights search and followed its selection token(s) to obtain the return/next-leg choices. These are ranked above theoretical combinations.

Fares can still change between scan and booking. “Verified” is a price observation, not a guarantee or reservation.

## Business-class handling

Business results are inspected segment by segment. If the provider returns a result where not every flight segment is business class, the offer is marked `mixedCabin` and heavily penalized by the ranker instead of being silently presented as equivalent to true long-haul business class.

## Ranking

Raw cheapest price remains dominant, but the score also penalizes:

- additional stops
- unusually long total journey time
- mixed-cabin itineraries
- theoretical/unverified combinations

See `src/lib/ranking.ts`. The scoring is intentionally simple and editable; it is not an ML model.

## Tests and CI

```bash
npm run typecheck
npm test
npm run build
```

GitHub Actions runs typecheck, tests, and production build on pushes to the default branch and on pull requests.

## Project layout

```text
src/
  app/                 Next.js dashboard + HTTP API
  components/          Search form, metrics, fare tables
  cli/                 init / seed / search / refresh commands
  lib/
    airports.ts        curated European gateway universe
    date.ts            month + stay combinatorics
    db.ts              SQLite schema/migrations
    repository.ts      persistence layer
    serpapi.ts         provider integration + normalization
    search-engine.ts   discovery → scan → join → verify pipeline
    ranking.ts         offer scoring
    notify.ts          price-drop webhook
  mcp/server.ts        Codex/MCP interface

tests/                 deterministic unit tests
```

## Deliberate non-features

- No scraping Google Flights HTML directly.
- No browser automation dependency.
- No LLM in the fare-search loop.
- No LangChain/vector DB/agent framework.
- No automatic ticket purchase.
- No claim that a cached fare is still bookable minutes or hours later.

Those would make the core optimizer less reliable, not more.

## Provider caveats

Flight Matrix is provider-adapted, not provider-locked. `src/lib/serpapi.ts` is the current adapter. A future Skyscanner, Amadeus, Duffel, or airline-direct adapter can implement the same normalized itinerary/deal shapes and be fed into the search engine.

Google Flights supports multiple departure/arrival airports in one exact query, which is the main reason the batched scan is feasible. Multi-city searches require selecting the first leg and following its `departure_token` for the next leg; the provider adapter does that for the top beam instead of treating two independent one-way prices as a verified open-jaw ticket.

---

Built for finding the cheapest *trip window and gateway combination*, not merely the cheapest flight on dates you already guessed.
