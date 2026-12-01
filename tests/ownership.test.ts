import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { migrate, migrations } from "../lib/migrations.ts";
import { getPlayers, pickLeague, savePlayers } from "../lib/store.ts";
import { CHECK_EVERY_MS, checkOwnership } from "../lib/sync/ownership.ts";
import { createWorker } from "../lib/sync/worker.ts";
import type { Player } from "../lib/yahoo/parse.ts";
import { fixture } from "./helpers/fixtures.ts";

const LEAGUE = "466.l.1001";

/** A migrated database with a working Yahoo connection and three players as the last full refresh (1 000 ms) left
 * them. The fixture's moves are all later than that. */
function fresh() {
  const db = new DatabaseSync(":memory:");
  migrate(db, migrations);
  db.prepare("INSERT INTO yahoo_auth (id, guid, access_token, refresh_token, expires_at) VALUES (1, 'G', 'a', 'r', 0)").run();
  const P = (playerKey: string, ownerTeamKey: string | null): Player =>
    ({ playerKey, name: playerKey, nbaTeam: "X", positions: [], injuryStatus: null, ownerTeamKey, headshotUrl: null, pctOwned: null, pctOwnedDelta: null, uniformNumber: null });
  savePlayers(db, [P("466.p.6583", "466.l.1001.t.3"), P("466.p.5352", null), P("466.p.7001", "466.l.1001.t.1")], 1_000);
  return db;
}

function movesClient() {
  const client = {
    paths: [] as string[],
    onGet: () => {},
    get: async (p: string) => {
      client.paths.push(p);
      client.onGet();
      return fixture("league-transactions");
    },
  };
  return client;
}

const owner = (db: DatabaseSync, key: string) => getPlayers(db).find((p) => p.playerKey === key)!.ownerTeamKey;

test("a check applies completed moves since the last refresh", async () => {
  const db = fresh();
  const client = movesClient();
  const r = await checkOwnership({ db, client, leagueKey: LEAGUE });
  assert.equal(r.applied, 3);
  assert.match(client.paths[0], /transactions;types=add,drop,trade;start=0;count=25$/);
  assert.equal(owner(db, "466.p.5352"), "466.l.1001.t.3");
});

test("a check makes no request before the first full refresh", async () => {
  const db = new DatabaseSync(":memory:");
  migrate(db, migrations);
  const client = movesClient();
  assert.deepEqual(await checkOwnership({ db, client, leagueKey: LEAGUE }), { applied: 0 });
  assert.equal(client.paths.length, 0);
});

test("a check writes nothing once the admin has switched leagues", async () => {
  const db = fresh();
  const client = movesClient();
  client.onGet = () => pickLeague(db, "466.l.2002");
  assert.deepEqual(await checkOwnership({ db, client, leagueKey: LEAGUE }), { applied: 0 });
});

test("checks run at most every 5 minutes, and a failure waits too", async (t) => {
  t.mock.method(console, "error", () => {});
  const db = fresh();
  let now = new Date("2026-12-01T20:00:00Z");
  const failing = { get: async () => { throw new Error("Yahoo request failed (503)"); } };
  const worker = createWorker(() => ({ db, client: failing, leagueKey: LEAGUE, now }));
  assert.equal(worker.maybeCheckOwnership(), true);
  await worker.currentOwnership();
  assert.equal(owner(db, "466.p.5352"), null, "nothing written");
  now = new Date(now.getTime() + CHECK_EVERY_MS - 1);
  assert.equal(worker.maybeCheckOwnership(), false, "within 5 minutes, even after a failure");
  now = new Date(now.getTime() + 1);
  assert.equal(worker.maybeCheckOwnership(), true);
  await worker.currentOwnership();
});

test("no check while a full sync runs", async () => {
  const db = fresh();
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const client = movesClient();
  const slow = { get: async (p: string) => { await gate; return client.get(p); } };
  const worker = createWorker(() => ({ db, client: slow, leagueKey: LEAGUE, now: new Date() }));
  worker.startSync();
  assert.equal(worker.maybeCheckOwnership(), false);
  release();
  await worker.current();
});

test("no check without a league or a working connection", () => {
  const db = fresh();
  const client = movesClient();
  assert.equal(createWorker(() => ({ db, client, leagueKey: null, now: new Date() })).maybeCheckOwnership(), false);
  db.prepare("UPDATE yahoo_auth SET status = 'needs_reconnect'").run();
  assert.equal(createWorker(() => ({ db, client, leagueKey: LEAGUE, now: new Date() })).maybeCheckOwnership(), false);
});
