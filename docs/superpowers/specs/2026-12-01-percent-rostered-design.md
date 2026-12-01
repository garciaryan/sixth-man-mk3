# % Rostered and trend — Design

Date: 2026-12-01. Status: approved, short design (small change).

## Intent

Managers look for pickups. Yahoo's % rostered (across all Yahoo leagues) and its weekly change show which free agents
other leagues value and who is rising, so the free-agent list should lead with it.

## Goals

- A **% Rost** column on the players table: value plus this week's change, e.g. `69%` and `▲1`, sortable, visible on
  phones (not hidden with the stat columns).
- The change is **colour coded**: green when positive, red when negative, regular text when 0.
- **Free agents** open sorted by % rostered, highest first. Other lists keep FP/G as the default. Explicit `sort` in
  the URL always wins.
- A **Trending** drawer item after Free agents: free agents sorted by the biggest weekly rise
  (`/players?owner=fa&sort=pctDelta`), highlighted instead of Free agents when active.

## Non-goals

- Waiver status ("Waivers · Dec 4"), though it comes from the same response.
- Our own history of % rostered; Yahoo's `delta` (weekly, percentage points) is used as is.

## Approaches

1. **Use Yahoo's `percent_owned` (value + delta) from the existing players request (chosen).** No extra requests;
   refreshed nightly.
2. Snapshot % rostered daily and compute our own trend: more control, but needs history we don't have. Rejected.

## Design

- Sync: the players request adds `percent_owned` to `out=` (`out=percent_owned,ownership`).
- Data: `Player.pctOwned: number | null`, `Player.pctOwnedDelta: number | null`; migration adds
  `players.percent_owned REAL` and `players.percent_owned_delta REAL` (nullable; filled on the next sync).
- Sort keys `pctOwned` and `pctDelta`; nulls sort last in both directions (as today).
- Colours: CSS tokens `--up` / `--down` defined for light and dark themes.
