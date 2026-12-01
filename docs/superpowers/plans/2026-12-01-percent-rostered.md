# % Rostered and Trend Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show Yahoo's % rostered and its colour-coded weekly change on the players table, sort free agents by it by
default, and add a Trending drawer item.

**Architecture:** One more `out=` field on the existing players request feeds two new nullable `players` columns.
Pure view code adds sort keys, the free-agent default and trend formatting; the drawer gains an item and a
best-match current-item rule.

**Tech Stack:** Next.js App Router, React, TypeScript, `node:sqlite`, Node's built-in test runner.

**Spec:** `docs/superpowers/specs/2026-12-01-percent-rostered-design.md`

## Global Constraints

- No extra Yahoo requests; runtime deps stay `next`, `react`, `react-dom`.
- Colour: green when delta > 0, red when < 0, regular text when 0; tokens `--up`/`--down` in both themes.
- Do not run `npm run build` while the user's dev server runs.

## Review Focus

- Players with no `percent_owned` (null): "—", sort last both ways, no crash.
- Yahoo sends `delta` as a string ("-1", "0", "2"): parsed to a number; "0" renders uncoloured.
- An explicit `sort` in the URL overrides the free-agent default (the table's sort links keep working).
- Trending and Free agents never both highlight in the drawer.
- Phone width: % Rost stays visible without horizontal page scroll.

---

### Task 1: Store % rostered from the sync

**Files:** Modify `lib/migrations.ts` (step 4), `lib/yahoo/parse.ts`, `lib/yahoo/api.ts:33`, `lib/store.ts`,
`tests/fixtures/league-players.json` (player 0 gets `{ "percent_owned": [ { "coverage_type": "week", "week": 7 }, { "value": 69 }, { "delta": "-1" } ] }` as an element after `player[0]`); `Player` literals in tests gain `pctOwned: null, pctOwnedDelta: null`.
Test: `tests/yahoo-parse.test.ts`, `tests/yahoo-api.test.ts`, `tests/store.test.ts`.

**Interfaces:** Produces `Player.pctOwned: number | null`, `Player.pctOwnedDelta: number | null`.

- [ ] **Step 1: Failing tests:** parse — player 0 `pctOwned 69`, `pctOwnedDelta -1`; player 1 both `null`. api — players path ends `out=percent_owned,ownership`. store — round-trip keeps both.
- [ ] **Step 2: `npm test` — fails.**
- [ ] **Step 3: Implement.** Migration 4: `ALTER TABLE players ADD COLUMN percent_owned REAL; ALTER TABLE players ADD COLUMN percent_owned_delta REAL;`
- [ ] **Step 4: `npm test`, `npm run typecheck` — pass.**
- [ ] **Step 5: Commit** `feat: store Yahoo % rostered and its weekly change`

### Task 2: Sorting, default and formatting

**Files:** Modify `lib/view/players.ts`, `lib/format.ts`. Test: `tests/view-players.test.ts`, `tests/format.test.ts` (create).

**Interfaces:** Produces sort keys `"pctOwned"`, `"pctDelta"`; `PlayerRow.pctOwned`, `PlayerRow.pctOwnedDelta`;
`fmtTrend(delta: number | null): { text: string; dir: "up" | "down" | "flat" | null }` (`2` → `▲2` up, `-1` → `▼1` down, `0` → `0` flat, `null` → `—` null; one decimal only when not whole).

- [ ] **Step 1: Failing tests:** `parsePlayersQuery("owner=fa").sort === "pctOwned"`; `"owner=fa&sort=gp"` → `gp`; `"owner=mine"` → `fptsPerGame`; `sort=pctDelta` accepted; sorting by `pctOwned` desc puts null last, and asc also null last; `fmtTrend` cases above plus `0.5` → `▲0.5`.
- [ ] **Step 2: `npm test` — fails.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: `npm test` — passes.**
- [ ] **Step 5: Commit** `feat: sort free agents by % rostered`

### Task 3: Column, colours and Trending

**Files:** Modify `components/PlayerTable.tsx` (`cells: Record<string, ReactNode>`), `app/players/page.tsx` (column `pctOwned` "% Rost" after FP/G, not `stat`; cell `69%` + `<span class="trend up|down">▲2</span>`; header sort link), `app/globals.css` (`--up`, `--down`, `.trend.up/.down`), `lib/view/nav.ts` (Trending item, `currentHref`), `components/DrawerShell.tsx` (use `currentHref`). Test: `tests/nav.test.ts`.

**Interfaces:** Produces `NavIcon` gains `"trend"`; `currentHref(hrefs: string[], pathname: string, search: URLSearchParams): string | null` — among hrefs where `isCurrent` holds, prefer one whose `sort` param equals the current `sort`, else one with no `sort` param, else null.

- [ ] **Step 1: Failing tests:** `navModel` main order My team, Watched, Free agents, Trending (`/players?owner=fa&sort=pctDelta`), All players, Injured; `currentHref` → Trending for `owner=fa&sort=pctDelta&window=l7`, Free agents for `owner=fa` and `owner=fa&sort=gp`.
- [ ] **Step 2: `npm test` — fails.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: `npm test`, `npm run typecheck` — pass.** Fill the live DB with a one-off players refresh (the dev server's in-process sync runs old code) and check in the browser at desktop and 375px, light and dark: Free agents opens by % Rost, colours correct, Trending highlights alone, % Rost visible on phones.
- [ ] **Step 5: Commit** `feat: % rostered column with colour-coded trend, and a Trending list`
