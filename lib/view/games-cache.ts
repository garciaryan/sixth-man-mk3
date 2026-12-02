// Every window's games, read once and reused until the stats change. Server-side only.
//
// A players page needs every game in its window (a whole season is tens of thousands of stat rows) and the stats only
// change when a sync writes them, so each window is read once per change instead of on every page view. Ownership,
// injuries and the like come from the players table, which pages still read fresh.
import type { DatabaseSync } from "node:sqlite";
import type { GameRow } from "../scoring.ts";
import { getGames } from "../store.ts";

type Entry = { version: string; byRange: Map<string, Map<string, GameRow[]>> };

// On globalThis so Next's separate bundles share it, per database (tests use their own).
const g = globalThis as typeof globalThis & { __sixthGames?: WeakMap<DatabaseSync, Entry> };
g.__sixthGames ??= new WeakMap();
const caches = g.__sixthGames;

/** Changes after any write to the database. total_changes() counts writes through this connection (the app's one
 * shared connection, which the sync also uses); data_version changes when another connection commits. Row ids and
 * counts can't be used: re-syncing a date deletes and re-inserts its rows, which reuses the same ids. Other writes
 * (stars, roster moves) also start a fresh read, which is rare and always correct. */
function statsVersion(db: DatabaseSync): string {
  const changes = (db.prepare("SELECT total_changes() AS n").get() as { n: number }).n;
  const dataVersion = (db.prepare("PRAGMA data_version").get() as { data_version: number }).data_version;
  return `${changes}:${dataVersion}`;
}

/** All players' games between `from` and `to` (inclusive), as getGames returns them. Treat the result as read-only. */
export function getGamesCached(db: DatabaseSync, from: string, to: string): Map<string, GameRow[]> {
  const version = statsVersion(db);
  let entry = caches.get(db);
  if (!entry || entry.version !== version) caches.set(db, (entry = { version, byRange: new Map() }));
  const key = `${from}|${to}`;
  let games = entry.byRange.get(key);
  if (!games) entry.byRange.set(key, (games = getGames(db, null, from, to)));
  return games;
}
