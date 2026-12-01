// Keeps who owns whom current between nightly syncs from the league's completed adds, drops and trades. Server-side only.
import type { DatabaseSync } from "node:sqlite";
import { applyMoves, getPickedLeagueKey, playersRefreshedAt } from "../store.ts";
import { getMovesSince } from "../yahoo/api.ts";
import type { YahooClient } from "../yahoo/client.ts";

/** How often a page visit may check Yahoo for roster moves. */
export const CHECK_EVERY_MS = 5 * 60_000;
/** Moves this long before the last full refresh are applied again, in case Yahoo's player list lagged behind them.
 * Re-applying is harmless: later moves are applied after earlier ones. */
export const OVERLAP_MS = 10 * 60_000;

/** Applies every completed move since the last full player refresh. Writes nothing if the admin switched leagues while
 * Yahoo was answering. */
export async function checkOwnership(deps: { db: DatabaseSync; client: Pick<YahooClient, "get">; leagueKey: string }): Promise<{ applied: number }> {
  const refreshedAt = playersRefreshedAt(deps.db);
  if (refreshedAt === null) return { applied: 0 };
  const moves = await getMovesSince(deps.client, deps.leagueKey, refreshedAt - OVERLAP_MS);
  const picked = getPickedLeagueKey(deps.db);
  if (picked !== null && picked !== deps.leagueKey) return { applied: 0 };
  return { applied: applyMoves(deps.db, moves) };
}
