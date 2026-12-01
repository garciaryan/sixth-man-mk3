# Ownership updates between syncs — Design

Date: 2026-12-01. Status: proposed, short design (small change).

## Intent

Stats syncing once a day is fine, but rosters change during the day. Today an add, drop or trade only shows up after
the next nightly sync, so Free agents can list a player who was picked up hours ago. Keep who owns whom current
without syncing more stats.

## Goals

- A completed add, drop or trade in the league shows on the next page load after a check, within about 5 minutes of
  someone using the app.
- At most one Yahoo request per check in the common case (25 moves per page).
- Only signed-in page visits trigger a check, so an idle, suspended machine is never woken for it.
- The nightly sync is unchanged and stays the source of truth for everything, ownership included.

## Non-goals

- Injury status, % rostered, positions, headshots and jersey numbers between syncs (they stay nightly).
- Pending moves: proposed trades and waiver claims count only once Yahoo completes them.
- Pushing changes to open pages; the next load shows them.

## Approaches

1. **Yahoo's league transactions list (chosen).** `/league/{key}/transactions;types=add,drop,trade` lists moves newest
   first; one request covers the last 25. Yahoo has no webhooks, so we poll it.
2. Re-download the whole player list (about 30 requests, ~30 s at 1 request/second). Rejected: too slow and heavy to run
   every few minutes.
3. A frequent cron. Rejected: wakes the suspended Fly machine all day whether or not anyone is looking.

## Design

- **What Yahoo sends** (checked against a real response from this league on 2026-12-01): each transaction has
  `transaction_id` (rising), `type` (`add`, `drop`, `add/drop`, `trade`), `status` (`successful` once complete) and
  `timestamp` (seconds). Each player in it has `transaction_data` with `destination_type` (`team`, `waivers`,
  `freeagents`) and `destination_team_key` when it went to a team. `transaction_data` is a plain object on some players
  and a one-item array on others (the add half of an add/drop), so the parser accepts both. No trade was in the recent
  history, so the trade shape is assumed to match and is checked against a real trade when one happens.
- **Which moves apply:** every `successful` move at or after the last full player refresh (the newest
  `players.updated_at`) minus a 10-minute overlap, oldest first. Applying a move sets the player's `owner_team_key` to
  the destination team, or clears it for waivers and free agents. Re-applying a move the nightly refresh already
  reflected is harmless because later moves are applied after it, so no "last transaction" bookkeeping is stored.
- **Paging:** fetch 25 moves at a time until a page is short, reaches a move older than the cutoff, or 4 pages have been
  read. More than 100 moves since the last refresh is far beyond this league's pace; the nightly sync covers anything
  missed.
- **When:** the middleware already runs the stats catch-up on signed-in page visits. Next to it, the worker starts an
  ownership check in the background when the last check started 5 or more minutes ago, no check or full sync is
  running, a league is picked and the Yahoo connection works. The last-check time is kept in memory, so the first visit
  after the machine wakes always checks. A failed check waits the same 5 minutes.
- **Safety:** if the admin switches leagues during a check, it writes nothing. Moves for players we don't have are
  skipped. Applying moves doesn't change `players.updated_at`, so the cutoff stays tied to the last full refresh.
- **Data:** no migration and no new tables.
