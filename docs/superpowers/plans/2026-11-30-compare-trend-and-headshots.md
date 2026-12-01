# Compare Trend Chart and Player Headshots Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lead `/compare` with an interactive fantasy-points trend chart and an FP/G-by-window table, and show Yahoo
headshots on the players, compare and player pages.

**Architecture:** Headshot URLs ride on the existing daily players sync into a new `players.headshot_url` column. The
compare view model gains per-player trend series (pure); a pure layout function turns them into SVG geometry; a client
component renders that geometry (server-rendered first) and adds hover details and legend toggles.

**Tech Stack:** Next.js App Router, React, TypeScript, `node:sqlite`, Node's built-in test runner.

**Spec:** `docs/superpowers/specs/2026-11-30-compare-trend-and-headshots-design.md`

## Global Constraints

- Runtime dependencies stay `next`, `react`, `react-dom` only. No chart library.
- No extra Yahoo requests; headshots come from the players step the sync already runs.
- Pages read only SQLite. Tokens never reach the browser.
- Rolling average = mean FP of the last up-to-5 games, including the current one.
- Chart x-axis is game date, from season start to yesterday (`America/New_York`).
- Headshot sizes: ~28px players table, 48px compare, 72px player page; `alt=""`; neutral circle when missing.
- Colours must read in light and dark mode (define as CSS tokens in `app/globals.css`, both themes).
- Commands: `npm test`, `npm run typecheck`, `npm run build`.

## Review Focus

- A compared player with 0 or 1 games this season: chart must not crash or draw NaN; legend still lists them.
- All of a player's games score 0 or negative FP: y-scale must include 0 and negatives.
- A player missing a headshot (`null`, or a URL that 404s): neutral circle, layout unchanged.
- Existing databases at schema version 1: migration 2 adds the column without losing rows; old rows read as `null`.
- Phone width (375px): chart fits without horizontal page scroll; points are tappable.

---

### Task 1: Store headshot URLs

**Files:**
- Modify: `lib/migrations.ts` (append step 2), `lib/yahoo/parse.ts` (`Player`, `parsePlayers`), `lib/store.ts` (`savePlayers`, `getPlayers`)
- Modify: `tests/fixtures/league-players.json` (add a `headshot` to player 0 only, in Yahoo's shape: `{ "headshot": { "url": "https://s.yimg.com/x/6583.png", "size": "small" } }` inside `player[0]`)
- Modify: every test/helper that builds a `Player` literal (`tests/view-compare.test.ts`, `tests/store.test.ts`, others found by `npm run typecheck`) to add `headshotUrl: null`
- Test: `tests/yahoo-parse.test.ts`, `tests/store.test.ts`, `tests/db.test.ts`

**Interfaces:**
- Produces: `Player.headshotUrl: string | null`

- [ ] **Step 1: Write failing tests**
  - parse: `ps[0].headshotUrl === "https://s.yimg.com/x/6583.png"`; `ps[1].headshotUrl === null`. Also a player with only `image_url` (no `headshot`) yields that URL.
  - store: round-trip `savePlayers`/`getPlayers` keeps `headshotUrl`; a second save with `headshotUrl: null` stores `null`.
  - db: a database migrated to version 1 with one `players` row, then migrated to latest, still has the row and `headshot_url IS NULL`.
- [ ] **Step 2: Run `npm test` — the new assertions fail.**
- [ ] **Step 3: Implement.** Migration 2: `ALTER TABLE players ADD COLUMN headshot_url TEXT;`. `parsePlayers` reads `f.headshot?.url ?? f.image_url ?? null` (string or null). `savePlayers` inserts and updates `headshot_url`.
- [ ] **Step 4: Run `npm test` and `npm run typecheck` — all pass.**
- [ ] **Step 5: Commit** `feat: store player headshot URLs from the players sync`

### Task 2: Headshot component on all three pages

**Files:**
- Create: `components/Headshot.tsx`
- Modify: `components/PlayerTable.tsx` (`TableRow` gains `headshotUrl: string | null`; render before the name), `lib/view/players.ts` and `app/players/page.tsx` (pass it through), `components/CompareGrid.tsx` header cells, `app/player/[key]/page.tsx` (beside the `h1`), `app/globals.css` (`.headshot` class)
- Test: `tests/view-players.test.ts`

**Interfaces:**
- Consumes: `Player.headshotUrl`
- Produces: `Headshot({ url, size }: { url: string | null; size: number }): JSX.Element` — round, `object-fit: cover`, background `var(--border)`; plain `<img loading="lazy" alt="" width height>` when `url`, otherwise an empty circle `<span>`. On image error, hide the img (client `onError`) so the circle shows — make it a client component for that.

- [ ] **Step 1: Write failing test:** the players view row for a player with `headshotUrl: "u"` has `headshotUrl === "u"`.
- [ ] **Step 2: Run `npm test` — fails.**
- [ ] **Step 3: Implement** the component and wire the three pages (sizes 28 / 48 / 72).
- [ ] **Step 4: Run `npm test`, `npm run typecheck` — pass.** Run `npm run dev`, sign in, Sync now on `/settings`, and check `/players`, a `/compare`, and a `/player/…` page show headshots at 375px and desktop widths.
- [ ] **Step 5: Commit** `feat: show player headshots`

### Task 3: Trend series in the compare view model

**Files:**
- Modify: `lib/view/compare.ts` (replace `spark` with `trend`; drop `SPARK_GAMES`), `components/CompareGrid.tsx` and `app/compare/page.tsx` (drop the sparkline row and `spark` prop so the app still compiles)
- Delete: `components/Sparkline.tsx` (no other users)
- Test: `tests/view-compare.test.ts` (replace the sparkline test)

**Interfaces:**
- Produces:
  - `export type TrendPoint = { date: string; fpts: number; rolling: number }`
  - `buildCompare(...)` returns `{ columns, rows, unknown, trend: TrendPoint[][]; range: { from: string; to: string } }` — `trend[i]` is column `i`'s games in the season range, oldest first; `range` is the season window range.
  - `export function rollingTrend(games: GameRow[], modifiers: StatMap, n = 5): TrendPoint[]` (exported for tests)

- [ ] **Step 1: Write failing tests**
  - `rollingTrend` with FP `[10, 20, 30, 40, 50, 60]` → `rolling` `[10, 15, 20, 25, 30, 40]`.
  - `rollingTrend([])` → `[]`.
  - `buildCompare(input, ["a","b"], "season").trend[0]` dates `["2026-10-21","2026-11-03"]`, fpts `[25, 16]`; `range` `{ from: "2026-10-20", to: "2026-11-04" }`.
  - Games after yesterday are excluded from `trend`.
- [ ] **Step 2: Run `npm test` — fails.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run `npm test` and `npm run typecheck` — pass.**
- [ ] **Step 5: Commit** `feat: per-player rolling fantasy-point trend for compare`

### Task 4: Pure chart layout

**Files:**
- Create: `lib/view/trend-chart.ts`
- Test: `tests/trend-chart.test.ts`

**Interfaces:**
- Consumes: `TrendPoint`
- Produces:
  ```ts
  export type ChartSeries = { line: string; dots: { x: number; y: number; date: string; fpts: number; rolling: number }[] };
  export type ChartLayout = { width: number; height: number; series: ChartSeries[];
    xTicks: { x: number; label: string }[]; yTicks: { y: number; label: string }[]; zeroY: number };
  export function chartLayout(trend: TrendPoint[][], range: { from: string; to: string }, size: { width: number; height: number; pad: number }): ChartLayout
  ```
  `line` is an SVG path `d` through `rolling` values (`M…L…`, empty string for 0 points; a single point is a dot only, no line). Dots plot `fpts`. x maps dates linearly across `range` (inclusive); y spans `min(0, all fpts) … max(all fpts)` with ~4 rounded ticks. x ticks: about one per week, labelled like `Nov 2` (reuse `fmtDate` from `lib/format.ts` if it fits).

- [ ] **Step 1: Write failing tests**
  - Point on `range.from` has `x === pad`; on `range.to` has `x === width - pad`.
  - Highest fpts has `y === pad`; `zeroY` equals the y of a 0-FP point.
  - Negative fpts are inside the plot (`y <= height - pad`).
  - Empty series → `line === ""`, `dots` `[]`; one game → `line === ""`, one dot; no `NaN` anywhere (check `JSON.stringify(layout)` has no `null`/`NaN`).
  - All series empty → valid layout with y ticks spanning 0…10.
- [ ] **Step 2: Run `npm test` — fails.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run `npm test` — passes.**
- [ ] **Step 5: Commit** `feat: pure layout for the compare trend chart`

### Task 5: Trend chart component and compare page

**Files:**
- Create: `components/TrendChart.tsx` (`"use client"`)
- Modify: `components/CompareGrid.tsx` (remove the `fpts` group, now shown by `WindowTable`; take a `colors` prop for header swatches), `app/compare/page.tsx`, `app/globals.css` (`--series-1`…`--series-4`, both themes; chart styles)
- Create: `components/WindowTable.tsx` (FP/G by window: rows = players, columns = Season, L30, L14, L7; built from the existing `fpts` rows transposed, best per column highlighted with `td.best`)

**Interfaces:**
- Consumes: `buildCompare(...).trend`, `.range`, `.rows` (group `"fpts"`), `chartLayout`
- Produces: `TrendChart({ names, trend, range }: { names: string[]; trend: TrendPoint[][]; range: { from: string; to: string } })`. Computes `chartLayout` with a fixed viewBox (e.g. 640×240, pad 28) and scales to container width via `width="100%"`. State: `hidden: Set<number>`, `active: { series, dot } | null`. Legend = buttons with colour swatch, `aria-pressed`. Hover/tap on a dot sets `active`; a small readout above the chart shows `Name · Nov 2 · 41.5 FP · 5-game avg 38.2`. Dots are faint (`opacity .35`, r=2.5) with invisible r=8 hit circles for touch. Lines `stroke-width 2`. Players with no games show "No games yet" in the legend.

Page order: headers → `TrendChart` → `WindowTable` → window tabs → per-stat groups (unchanged).

- [ ] **Step 1: Implement components and page wiring.**
- [ ] **Step 2: Run `npm test`, `npm run typecheck`, `npm run build` — all pass.**
- [ ] **Step 3: Check in the browser** (`npm run dev`, https://localhost:3001): compare 2 and 4 players; hover and tap points; toggle legend entries; switch window tabs (chart unchanged, per-stat tables change); 375px width has no horizontal scroll; dark mode readable; view source shows the SVG paths in the server HTML.
- [ ] **Step 4: Commit** `feat: lead compare with a fantasy-points trend chart`
