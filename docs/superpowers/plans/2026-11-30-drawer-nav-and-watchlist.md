# Drawer Navigation and Watched Players Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the top bar with an always-open side drawer (slide-over on phones) that lands managers on their own
team, and add a per-manager watched-players list.

**Architecture:** New SQLite schema (team logos, `watched`). Pure view functions decide filters and the drawer's
items; a server component renders the drawer in the root layout; small client components handle the phone toggle,
current-item highlight and the star button, which posts to `/api/watch`.

**Tech Stack:** Next.js App Router, React, TypeScript, `node:sqlite`, Node's built-in test runner.

**Spec:** `docs/superpowers/specs/2026-11-30-drawer-nav-and-watchlist-design.md`

## Global Constraints

- Runtime dependencies stay `next`, `react`, `react-dom`. Icons are inline SVG.
- Pages read only SQLite; no extra Yahoo requests (logos come from the existing teams step).
- The watch route takes the GUID from the session only, never from the request body.
- Drawer: always open, 240px, at ≥ 900px; slide-over with backdrop below 900px; dark in both themes.
- `/` → `/players?owner=mine` (or `/players` with no team key).
- Commands: `npm test`, `npm run typecheck`. Do **not** run `npm run build` while the user's dev server runs (it
  overwrites `.next`); run it only at the end, after asking.

## Review Focus

- A manager with no team key (`users.team_key` null): drawer has no My team count, `/` goes to `/players`, nothing crashes.
- Watch POST with a bad body, unknown player key, or a cross-site form post: 400/415, nothing written.
- `owner=watched` with an empty list: the table shows its normal empty state, not an error.
- Phone: drawer closed by default, Escape/backdrop/item tap closes it, page doesn't scroll behind it while open.
- Team names with emoji or quotes (this league has "🎶LeBron LeBron LeBronnnnn🎶" and "Jokic’s …"): render and link correctly.

---

### Task 1: Schema, team logos and watched store

**Files:**
- Modify: `lib/migrations.ts` (step 3), `lib/yahoo/parse.ts` (`Team`, `parseTeams`), `lib/store.ts`
- Modify: `tests/fixtures/league-teams.json` (team 0 gets `{ "team_logos": [{ "team_logo": { "size": "large", "url": "https://x.test/logo.jpg" } }] }` inside `team[0]`); Team literals in tests gain `logoUrl: null`
- Test: `tests/yahoo-parse.test.ts`, `tests/store.test.ts`, `tests/db.test.ts`

**Interfaces:**
- Produces: `Team.logoUrl: string | null`; `getWatched(db, guid: string): Set<string>`; `setWatched(db, guid: string, playerKey: string, on: boolean, now?: number): void`
- Migration 3: `ALTER TABLE teams ADD COLUMN logo_url TEXT; CREATE TABLE watched (guid TEXT NOT NULL, player_key TEXT NOT NULL, added_at INTEGER NOT NULL, PRIMARY KEY (guid, player_key));`

- [ ] **Step 1: Failing tests:** parse — team 0 `logoUrl === "https://x.test/logo.jpg"`, team 1 `null`. store — teams round-trip keeps `logoUrl`; `setWatched(db,"G1","p1",true)` twice then `getWatched(db,"G1")` is `{p1}`; `getWatched(db,"G2")` empty; `setWatched(..., false)` removes it; removing a missing one is a no-op. db — migrating to latest creates `watched`.
- [ ] **Step 2: `npm test` — new assertions fail.**
- [ ] **Step 3: Implement.** `setWatched(true)` uses `INSERT OR IGNORE`.
- [ ] **Step 4: `npm test`, `npm run typecheck` — pass.**
- [ ] **Step 5: Commit** `feat: store team logos and watched players`

### Task 2: Watched and Injured filters on the players table

**Files:**
- Modify: `lib/view/players.ts`, `lib/view/league-data.ts` (`loadLeagueContext` also returns `guid` and `watched: Set<string>`), `app/players/page.tsx` (owner dropdown gains "Watched"; an "Injured only" checkbox named `injured` value `1`)
- Test: `tests/view-players.test.ts`

**Interfaces:**
- Produces: `PlayersQuery.injured: boolean` (from `injured=1`); `owner: "watched"` accepted; `buildRows` input gains `watched: Set<string>`; `PlayerRow.watched: boolean`

- [ ] **Step 1: Failing tests:** `parsePlayersQuery("injured=1").injured === true`, default `false`; `owner=watched` keeps only watched keys; empty watched set → `[]`; `injured` keeps only players with `injuryStatus`; combined `owner=fa&injured=1`; rows carry `watched`.
- [ ] **Step 2: `npm test` — fails.**
- [ ] **Step 3: Implement** and wire the page.
- [ ] **Step 4: `npm test`, `npm run typecheck` — pass.**
- [ ] **Step 5: Commit** `feat: watched and injured filters on the players table`

### Task 3: Watch API

**Files:**
- Create: `lib/watch.ts`, `app/api/watch/route.ts`
- Test: `tests/watch.test.ts`

**Interfaces:**
- Produces: `handleWatch(db, guid: string, contentType: string | null, body: unknown): { status: number; body: { watched: boolean } | { error: string } }` (pure over `db`); route `POST /api/watch` reads the session GUID via `currentGuid()` (401 if none), the `content-type` header and JSON body, and returns `handleWatch`'s result. Middleware already requires a session for `/api/*` except public paths.

- [ ] **Step 1: Failing tests:** non-JSON content type → 415; body not `{ playerKey: string, watched: boolean }` → 400; unknown player key → 400; valid → 200 `{ watched: true }` and `getWatched` has it; then `{ watched: false }` → 200 and removed; one manager's watch doesn't appear for another GUID.
- [ ] **Step 2: `npm test` — fails.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: `npm test`, `npm run typecheck` — pass.**
- [ ] **Step 5: Commit** `feat: watch API`

### Task 4: Star button

**Files:**
- Create: `components/WatchStar.tsx` (`"use client"`)
- Modify: `components/PlayerTable.tsx` (`TableRow.watched: boolean`; star before the headshot), `app/players/page.tsx`, `app/player/[key]/page.tsx` (beside the name), `app/compare/page.tsx` (in each compare head), `app/globals.css`

**Interfaces:**
- Consumes: `POST /api/watch`, `PlayerRow.watched`, `loadLeagueContext().watched`
- Produces: `WatchStar({ playerKey, name, initial }: { playerKey: string; name: string; initial: boolean })` — `<button aria-pressed aria-label="Watch {name}">` with outline/filled star SVG; flips state immediately, POSTs JSON, reverts and sets `title="Couldn't save"` on failure; then `router.refresh()` so drawer counts update.

- [ ] **Step 1: Implement** and place on the three pages. (No unit test: behaviour is covered by Task 3's tests and the browser check.)
- [ ] **Step 2: `npm test`, `npm run typecheck` — pass.**
- [ ] **Step 3: Browser check:** star a player in the table → filled; reload → still filled; `/players?owner=watched` lists it; unstar on the player page → gone from the list.
- [ ] **Step 4: Commit** `feat: star players to watch them`

### Task 5: Drawer navigation and landing

**Files:**
- Create: `lib/view/nav.ts`, `components/Drawer.tsx` (server), `components/DrawerShell.tsx` (`"use client"`), `components/icons.tsx`
- Modify: `app/layout.tsx`, `app/page.tsx`, `app/globals.css`
- Delete: `components/SiteHeader.tsx` (its paused banner and stats-through move into the drawer/layout)
- Test: `tests/nav.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type NavItem = { label: string; href: string; icon: "team" | "star" | "plus" | "list" | "injury" | "settings" | null; count: number | null; logoUrl?: string | null };
  export type NavModel = { header: { title: string; subtitle: string; logoUrl: string | null }; main: NavItem[]; league: NavItem[]; admin: NavItem[] };
  export function navModel(input: { leagueName: string; teams: Team[]; myTeamKey: string | null; players: Player[]; watchedCount: number; isAdmin: boolean }): NavModel
  export function isCurrent(href: string, pathname: string, search: URLSearchParams): boolean
  export function homeHref(myTeamKey: string | null): string
  ```
  `main` = My team (only when `myTeamKey`; count = roster size), Watched, Free agents (count), All players, Injured. `league` = other teams, alphabetical, `href=/players?owner=<encodeURIComponent(teamKey)>`, with logos. `admin` = Settings when `isAdmin`. Header: my team's name and logo, else "Sixth Man". `isCurrent` compares pathname and the `owner`/`injured` params only (so window/sort changes keep the highlight); `/players` with no owner and no injured = All players.
- `DrawerShell({ children, footer })`: renders the mobile top bar (☰, "Sixth Man") and the `<aside>`; open state, backdrop, Escape, closes on navigation (`usePathname`/`useSearchParams` change), locks body scroll while open; marks `aria-current="page"` on links via `isCurrent`.

- [ ] **Step 1: Failing tests:** `navModel` — no team key → no My team, header "Sixth Man"; counts (roster 11, FA count, watched count); league excludes my team, sorted, keys URL-encoded; admin item only for admin; emoji team name preserved. `isCurrent` — `/players?owner=mine&window=l7` matches My team; `/players` matches All players but not Free agents; `/players?owner=fa&injured=1` matches neither Free agents nor Injured exactly → define: matches the item whose `owner` and `injured` both equal (so neither). `homeHref(null) === "/players"`, `homeHref("t.3") === "/players?owner=mine"`.
- [ ] **Step 2: `npm test` — fails.**
- [ ] **Step 3: Implement** nav model, drawer, layout (`body` becomes a grid: drawer column + main), landing redirect, remove `SiteHeader`.
- [ ] **Step 4: `npm test`, `npm run typecheck` — pass.**
- [ ] **Step 5: Browser check** (desktop 1280 and mobile 375, light and dark): drawer contents and counts, highlight follows filters, ☰ opens/closes (backdrop, Escape, item), no horizontal page scroll, `/` lands on My team, signed-out `/login` has no drawer.
- [ ] **Step 6: Commit** `feat: drawer navigation that lands on your team`
