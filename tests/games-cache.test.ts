import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { migrate, migrations } from "../lib/migrations.ts";
import { pickLeague, saveGameDay } from "../lib/store.ts";
import { getGamesCached } from "../lib/view/games-cache.ts";

function fresh() {
  const db = new DatabaseSync(":memory:");
  migrate(db, migrations);
  saveGameDay(db, "2026-10-21", [{ playerKey: "p1", stats: { "12": 20 } }]);
  saveGameDay(db, "2026-10-22", [{ playerKey: "p1", stats: { "12": 30 } }]);
  return db;
}
const pts = (games: Map<string, { date: string; stats: Record<string, number> }[]>) =>
  (games.get("p1") ?? []).map((g) => g.stats["12"]);

test("a window's games are read once and reused until the stats change", () => {
  const db = fresh();
  const a = getGamesCached(db, "2026-10-20", "2026-10-31");
  assert.deepEqual(pts(a), [20, 30]);
  assert.equal(getGamesCached(db, "2026-10-20", "2026-10-31"), a, "same data, same object: nothing re-read");
});

test("a re-synced date (a stat correction) is picked up", () => {
  const db = fresh();
  getGamesCached(db, "2026-10-20", "2026-10-31");
  saveGameDay(db, "2026-10-22", [{ playerKey: "p1", stats: { "12": 31 } }]);
  assert.deepEqual(pts(getGamesCached(db, "2026-10-20", "2026-10-31")), [20, 31]);
});

test("new dates and a cleared league are picked up; windows are kept apart", () => {
  const db = fresh();
  assert.deepEqual(pts(getGamesCached(db, "2026-10-22", "2026-10-31")), [30]);
  saveGameDay(db, "2026-10-23", [{ playerKey: "p1", stats: { "12": 10 } }]);
  assert.deepEqual(pts(getGamesCached(db, "2026-10-20", "2026-10-31")), [20, 30, 10]);
  pickLeague(db, "466.l.2002"); // switching leagues clears the stats
  assert.deepEqual(pts(getGamesCached(db, "2026-10-20", "2026-10-31")), []);
});
