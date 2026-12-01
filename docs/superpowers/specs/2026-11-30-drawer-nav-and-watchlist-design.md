# Drawer navigation and watched players — Design

Date: 2026-11-30. Status: approved approach, short design.

## Intent

The top bar looks generic and offers only two links. Managers should land on their own team and reach the lists they
use (their team, players they're watching, free agents, other teams) from a side drawer, like the reference the
owner shared: dark panel, icon + label items in sections, identity at the top.

## Goals

- A side drawer replaces the top bar on every signed-in page.
- Signing in (and `/`) lands on **My team**.
- Managers can **watch** players and see them as a list.

## Non-goals

- No sync with Yahoo's own watch list (the Fantasy API doesn't expose it and is read-only).
- No new pages: every list is the existing players table with a filter.
- No change to compare, player pages or the sync beyond what's listed.

## Anti-goals

- The drawer must not crowd the players table on phones: on narrow screens it is hidden until opened.
- Watching must feel instant; no full page reload on star.

## Approaches

1. **Server-rendered drawer; watched list in SQLite (chosen).** The drawer is part of the root layout, built on the
   server from SQLite. Client code only for the phone open/close and the star. Stars save through `/api/watch`.
2. Watched list in browser storage: no server work, but not shared across a manager's devices, and the server can't
   count or filter it. Rejected.
3. Server actions instead of a route: equivalent to 1; the app already uses route handlers, so stay consistent.

## Design

### Drawer contents (top to bottom)

- **Header:** team logo (fallback: initials) · team name · league name.
- **My team** (roster count) → `/players?owner=mine`
- **Watched** (count) → `/players?owner=watched`
- **Free agents** (count) → `/players?owner=fa`
- **All players** → `/players`
- **Injured** → `/players?injured=1`
- divider, label **League**: each other team (alphabetical) → `/players?owner=<team key>`
- divider: **Settings** (admin only)
- footer: **Stats through <date>**, **Sign out**; the "sync paused" banner stays above page content.
- The item matching the current URL is highlighted.

Signed-out pages (`/login`, `/denied`) show no drawer, as today.

### Layout

- ≥ 900px wide: drawer always open, fixed 240px column on the left; page content scrolls beside it.
- < 900px: a slim top bar with ☰ and "Sixth Man"; ☰ slides the drawer over the page with a dimmed backdrop. Picking
  an item, tapping the backdrop or pressing Escape closes it.
- Dark drawer in both themes (as in the reference); the page keeps its light/dark theme.

### Landing

- `/` redirects to `/players?owner=mine` (falls back to `/players` when the manager has no team key).
- Sign-in's default `next` becomes `/` so it lands there.

### Watched players

- Table `watched(guid TEXT, player_key TEXT, added_at INTEGER, PRIMARY KEY (guid, player_key))`.
- `POST /api/watch` with JSON `{ playerKey, watched: boolean }`; signed-in only (session GUID, never a GUID from the
  body); unknown player keys rejected with 400. Returns `{ watched }`.
- Star button (client component, optimistic, reverts on failure) on: players table rows, player page title, compare
  headers. `aria-pressed`, label "Watch <name>".
- `owner=watched` is a new ownership filter in `parsePlayersQuery`/`buildRows`, also offered in the players page's
  owner dropdown.
- A watched player stays watched if they join any team, including yours.

### Team logos

- `parseTeams` reads `team_logos[0].team_logo.url`; migration adds `teams.logo_url` (nullable); filled on the next
  sync, no extra request.

### Injured filter

- `injured=1` keeps players whose `injury_status` is set; combinable with the other filters.

## Left to the builder

Icons (inline SVG, no icon library), exact colours and spacing within the reference's look, the animation, and how the
current-item highlight is matched.
