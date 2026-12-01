// Watching a player: request validation and the write. Server-side only; the GUID comes from the session.
import type { DatabaseSync } from "node:sqlite";
import { setWatched } from "./store.ts";

type Result = { status: number; body: { watched: boolean } | { error: string } };

/** JSON only, so a cross-site form post can't watch or unwatch players for a signed-in manager. */
export function handleWatch(db: DatabaseSync, guid: string, contentType: string | null, body: unknown): Result {
  if (!contentType?.toLowerCase().startsWith("application/json")) return { status: 415, body: { error: "Send JSON." } };
  const b = body as { playerKey?: unknown; watched?: unknown } | null;
  if (!b || typeof b !== "object" || typeof b.playerKey !== "string" || typeof b.watched !== "boolean") {
    return { status: 400, body: { error: "Expected { playerKey, watched }." } };
  }
  if (!db.prepare("SELECT 1 FROM players WHERE player_key = ?").get(b.playerKey)) return { status: 400, body: { error: "Unknown player." } };
  setWatched(db, guid, b.playerKey, b.watched);
  return { status: 200, body: { watched: b.watched } };
}
