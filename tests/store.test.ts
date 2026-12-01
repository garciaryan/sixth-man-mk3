import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { migrate, migrations } from "../lib/migrations.ts";
import {
  getWatched, setWatched, saveGameDay, getGames, getSyncState, saveLeague, getLeague, savePlayers, getPlayers, saveTeams, getTeams, upsertUser, getUser,
  applyMoves, playersRefreshedAt,
} from "../lib/store.ts";
import { parseTransactions } from "../lib/yahoo/parse.ts";
import { fixture } from "./helpers/fixtures.ts";

function fresh() {
  const db = new DatabaseSync(":memory:");
  migrate(db, migrations);
  return db;
}

test("game days round-trip and set the sync state", () => {
  const db = fresh();
  saveGameDay(db, "2026-10-21", [{ playerKey: "p.1", stats: { "12": 20, "15": 5 } }, { playerKey: "p.2", stats: { "12": 8 } }]);
  saveGameDay(db, "2026-10-22", [{ playerKey: "p.1", stats: { "12": 30 } }]);
  const games = getGames(db, ["p.1"], "2026-10-01", "2026-10-31");
  assert.deepEqual(games.get("p.1"), [
    { date: "2026-10-21", stats: { "12": 20, "15": 5 } },
    { date: "2026-10-22", stats: { "12": 30 } },
  ]);
  assert.equal(games.has("p.2"), false);
  assert.equal(getGames(db, null, "2026-10-21", "2026-10-21").size, 2);
  assert.equal(getSyncState(db).lastDate, "2026-10-22");
});

test("saving a date twice replaces it", () => {
  const db = fresh();
  saveGameDay(db, "2026-10-21", [{ playerKey: "p.1", stats: { "12": 20 } }]);
  saveGameDay(db, "2026-10-21", [{ playerKey: "p.1", stats: { "12": 21 } }]);
  assert.deepEqual(getGames(db, null, "2026-10-21", "2026-10-21").get("p.1"), [{ date: "2026-10-21", stats: { "12": 21 } }]);
});

test("an empty game day still advances the sync state", () => {
  const db = fresh();
  assert.equal(getSyncState(db).lastDate, null);
  saveGameDay(db, "2026-10-21", []);
  assert.equal(getSyncState(db).lastDate, "2026-10-21");
});

test("league, teams, players and users round-trip", () => {
  const db = fresh();
  const league = {
    leagueKey: "466.l.1", name: "Hoops", season: "2026", startDate: "2026-10-20", endDate: "2027-04-12",
    categories: [{ statId: "12", name: "Points Scored", display: "PTS", displayOnly: false }], modifiers: { "12": 1 },
  };
  saveLeague(db, league);
  assert.deepEqual(getLeague(db), league);
  saveTeams(db, [{ teamKey: "466.l.1.t.1", name: "Team A", managerGuids: ["G1"], logoUrl: "https://x.test/a.jpg" }]);
  assert.deepEqual(getTeams(db), [{ teamKey: "466.l.1.t.1", name: "Team A", managerGuids: ["G1"], logoUrl: "https://x.test/a.jpg" }]);
  const p = { playerKey: "466.p.1", name: "A B", nbaTeam: "LAL", positions: ["PG", "G"], injuryStatus: null, ownerTeamKey: null, headshotUrl: "https://s.yimg.com/x/1.png", pctOwned: 42.5, pctOwnedDelta: 3, uniformNumber: "00" };
  savePlayers(db, [p]);
  assert.deepEqual(getPlayers(db), [p]);
  savePlayers(db, [{ ...p, ownerTeamKey: "466.l.1.t.1", headshotUrl: null, pctOwned: null, pctOwnedDelta: null, uniformNumber: null }]);
  assert.deepEqual(getPlayers(db), [{ ...p, ownerTeamKey: "466.l.1.t.1", headshotUrl: null, pctOwned: null, pctOwnedDelta: null, uniformNumber: null }]);
  upsertUser(db, { guid: "G1", name: "Ryan", teamKey: "466.l.1.t.1", checkedAt: 5 });
  assert.deepEqual(getUser(db, "G1"), { guid: "G1", name: "Ryan", teamKey: "466.l.1.t.1", checkedAt: 5 });
  assert.equal(getUser(db, "nope"), null);
});

test("watched players are kept per manager", () => {
  const db = fresh();
  setWatched(db, "G1", "p1", true, 1);
  setWatched(db, "G1", "p1", true, 2);
  assert.deepEqual([...getWatched(db, "G1")], ["p1"]);
  assert.equal(getWatched(db, "G2").size, 0);
  setWatched(db, "G1", "p1", false);
  setWatched(db, "G1", "p9", false);
  assert.equal(getWatched(db, "G1").size, 0);
});

/** Three players as the last full refresh (at 1 000 ms) left them. */
function seeded() {
  const db = fresh();
  const P = (playerKey: string, ownerTeamKey: string | null) =>
    ({ playerKey, name: playerKey, nbaTeam: "X", positions: [], injuryStatus: null, ownerTeamKey, headshotUrl: null, pctOwned: null, pctOwnedDelta: null, uniformNumber: null });
  savePlayers(db, [P("466.p.6583", "466.l.1001.t.3"), P("466.p.5352", null), P("466.p.7001", "466.l.1001.t.1")], 1_000);
  return db;
}

test("moves apply oldest first; incomplete moves and unknown players are skipped", () => {
  const db = seeded();
  const changed = applyMoves(db, parseTransactions(fixture("league-transactions")));
  const owner = (k: string) => getPlayers(db).find((p) => p.playerKey === k)!.ownerTeamKey;
  assert.equal(owner("466.p.5352"), "466.l.1001.t.3"); // added
  assert.equal(owner("466.p.6583"), null); // dropped; the newer proposed trade to t.1 is ignored
  assert.equal(owner("466.p.7001"), "466.l.1001.t.2"); // traded
  assert.equal(changed, 3); // 466.p.9999 isn't ours and changes nothing
  assert.equal(applyMoves(db, parseTransactions(fixture("league-transactions"))), 0, "applying again changes nothing");
});

test("applying moves keeps the last full refresh time", () => {
  const db = seeded();
  applyMoves(db, parseTransactions(fixture("league-transactions")));
  assert.equal(playersRefreshedAt(db), 1_000);
  assert.equal(playersRefreshedAt(fresh()), null);
});
