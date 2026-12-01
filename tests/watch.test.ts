import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { migrate, migrations } from "../lib/migrations.ts";
import { getWatched, savePlayers } from "../lib/store.ts";
import { handleWatch } from "../lib/watch.ts";

function fresh() {
  const db = new DatabaseSync(":memory:");
  migrate(db, migrations);
  savePlayers(db, [{ playerKey: "p1", name: "A", nbaTeam: "LAL", positions: [], injuryStatus: null, ownerTeamKey: null, headshotUrl: null, pctOwned: null, pctOwnedDelta: null, uniformNumber: null }]);
  return db;
}
const JSON_TYPE = "application/json";

test("only JSON requests are accepted", () => {
  const db = fresh();
  assert.equal(handleWatch(db, "G1", "application/x-www-form-urlencoded", { playerKey: "p1", watched: true }).status, 415);
  assert.equal(handleWatch(db, "G1", null, { playerKey: "p1", watched: true }).status, 415);
  assert.equal(getWatched(db, "G1").size, 0);
});

test("malformed bodies are rejected", () => {
  const db = fresh();
  for (const body of [null, "p1", {}, { playerKey: "p1" }, { playerKey: 1, watched: true }, { playerKey: "p1", watched: "yes" }]) {
    assert.equal(handleWatch(db, "G1", JSON_TYPE, body).status, 400, JSON.stringify(body));
  }
  assert.equal(getWatched(db, "G1").size, 0);
});

test("unknown players are rejected", () => {
  const db = fresh();
  assert.deepEqual(handleWatch(db, "G1", JSON_TYPE, { playerKey: "nope", watched: true }), { status: 400, body: { error: "Unknown player." } });
});

test("watching and unwatching a player, per manager", () => {
  const db = fresh();
  assert.deepEqual(handleWatch(db, "G1", "application/json; charset=utf-8", { playerKey: "p1", watched: true }), { status: 200, body: { watched: true } });
  assert.deepEqual([...getWatched(db, "G1")], ["p1"]);
  assert.equal(getWatched(db, "G2").size, 0);
  assert.deepEqual(handleWatch(db, "G1", JSON_TYPE, { playerKey: "p1", watched: false }), { status: 200, body: { watched: false } });
  assert.equal(getWatched(db, "G1").size, 0);
});
