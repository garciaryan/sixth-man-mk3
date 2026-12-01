# Ownership Updates Between Syncs Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Keep who owns which player current between nightly syncs by applying the league's completed adds, drops and
trades from Yahoo's transactions list, checked at most every 5 minutes on signed-in page visits.

**Architecture:** A pure parser turns Yahoo's transactions response into `Move`s. An API call pages them back to a
cutoff (the last full player refresh minus 10 minutes). A store function applies successful moves oldest first to
`players.owner_team_key`. The existing sync worker gains `maybeCheckOwnership()`, throttled in memory, which the
middleware calls next to the stats catch-up.

**Tech Stack:** Next.js App Router, TypeScript, `node:sqlite`, Node's built-in test runner.

**Spec:** `docs/superpowers/specs/2026-12-01-ownership-updates-design.md`

## Global Constraints

- Runtime dependencies stay `next`, `react` and `react-dom`. No migration and no new tables.
- All Yahoo calls go through the throttled client (`lib/yahoo/client.ts`); tests use a stub `{ get }` like
  `tests/yahoo-api.test.ts` and `tests/sync.test.ts`.
- Only `status === "successful"` moves change data. Times inside the app are ms since epoch; Yahoo's `timestamp` is
  seconds and is converted in the parser.
- Constants: check every `5 * 60_000` ms; overlap `10 * 60_000` ms; page size `PAGE` (25) from `lib/yahoo/api.ts`;
  at most 4 pages per check.
- Request path: `/league/${leagueKey}/transactions;types=add,drop,trade;start=${start};count=${PAGE}`.
- Do not run `npm run build` while the user's dev server runs (it shares `.next` and breaks the dev server). CI builds.

## Review Focus

- A move that isn't complete (a proposed trade, `status` other than `successful`) must not change ownership. Test in
  Task 3.
- A move naming a player we don't have (new to Yahoo since the last refresh) is skipped without an error, and the
  others in the same check still apply. Test in Task 3.
- More moves since the refresh than 4 pages hold: the check applies what it read and stops (no endless paging). Test in
  Task 2.
- A Yahoo error or lost connection during a check writes nothing, doesn't block the stats catch-up, and the next check
  waits 5 minutes. Test in Task 4.
- The admin switches leagues while a check is in flight: nothing is written to the new league. Test in Task 4.

---

### Task 1: Parse Yahoo's transactions into moves

**Files:**
- Create: `tests/fixtures/league-transactions.json`
- Modify: `lib/yahoo/parse.ts` (types next to `Player`; function after `parsePlayerPoints`)
- Modify: `scripts/capture-fixtures.ts` (save the real response too)
- Test: `tests/yahoo-parse.test.ts`

**Interfaces:**
- Produces:
  - `export type OwnerChange = { playerKey: string; ownerTeamKey: string | null }`
  - `export type Move = { id: number; type: string; status: string; at: number /* ms */; changes: OwnerChange[] }`
  - `export function parseTransactions(json: Obj): Move[]` — in Yahoo's order (newest first).

- [ ] **Step 1: Create the hand-made fixture.** Same shape as the real response captured on 2026-12-01 (the add half of
  an add/drop has `transaction_data` as a one-item array; a drop has it as an object). The trade is hand-made: no real
  trade was available. Player keys match `league-players.json`.

```json
{ "_handmade": true, "fantasy_content": { "league": [ { "league_key": "466.l.1001" }, { "transactions": {
  "0": { "transaction": [
    { "transaction_key": "466.l.1001.tr.105", "transaction_id": "105", "type": "trade", "status": "proposed", "timestamp": "1800000500" },
    { "players": { "0": { "player": [ [ { "player_key": "466.p.6583" }, { "name": { "full": "Luka Doncic" } } ],
      { "transaction_data": { "type": "trade", "source_type": "team", "source_team_key": "466.l.1001.t.3", "destination_type": "team", "destination_team_key": "466.l.1001.t.1" } } ] }, "count": 1 } } ] },
  "1": { "transaction": [
    { "transaction_key": "466.l.1001.tr.104", "transaction_id": "104", "type": "trade", "status": "successful", "timestamp": "1800000400" },
    { "players": { "0": { "player": [ [ { "player_key": "466.p.7001" }, { "name": { "full": "Trade Guy" } } ],
      { "transaction_data": { "type": "trade", "source_type": "team", "source_team_key": "466.l.1001.t.1", "destination_type": "team", "destination_team_key": "466.l.1001.t.2" } } ] }, "count": 1 } } ] },
  "2": { "transaction": [
    { "transaction_key": "466.l.1001.tr.103", "transaction_id": "103", "type": "add/drop", "status": "successful", "timestamp": "1800000300" },
    { "players": {
      "0": { "player": [ [ { "player_key": "466.p.5352" }, { "name": { "full": "Nikola Jokic" } } ],
        { "transaction_data": [ { "type": "add", "source_type": "freeagents", "destination_type": "team", "destination_team_key": "466.l.1001.t.3" } ] } ] },
      "1": { "player": [ [ { "player_key": "466.p.6583" }, { "name": { "full": "Luka Doncic" } } ],
        { "transaction_data": { "type": "drop", "source_type": "team", "source_team_key": "466.l.1001.t.3", "destination_type": "waivers" } } ] },
      "count": 2 } } ] },
  "3": { "transaction": [
    { "transaction_key": "466.l.1001.tr.102", "transaction_id": "102", "type": "drop", "status": "successful", "timestamp": "1800000200" },
    { "players": { "0": { "player": [ [ { "player_key": "466.p.9999" }, { "name": { "full": "Not Ours" } } ],
      { "transaction_data": { "type": "drop", "source_type": "team", "source_team_key": "466.l.1001.t.2", "destination_type": "waivers" } } ] }, "count": 1 } } ] },
  "count": 4 } } ] } }
```

- [ ] **Step 2: Write the failing test** in `tests/yahoo-parse.test.ts`:

```ts
test("transactions become moves, newest first, with each player's new owner", () => {
  const moves = parseTransactions(fixture("league-transactions"));
  assert.deepEqual(moves.map((m) => [m.id, m.type, m.status, m.at]), [
    [105, "trade", "proposed", 1800000500000], [104, "trade", "successful", 1800000400000],
    [103, "add/drop", "successful", 1800000300000], [102, "drop", "successful", 1800000200000],
  ]);
  assert.deepEqual(moves[2].changes, [
    { playerKey: "466.p.5352", ownerTeamKey: "466.l.1001.t.3" }, // transaction_data as an array
    { playerKey: "466.p.6583", ownerTeamKey: null }, // dropped to waivers, transaction_data as an object
  ]);
  assert.deepEqual(moves[1].changes, [{ playerKey: "466.p.7001", ownerTeamKey: "466.l.1001.t.2" }]);
});

test("an empty transactions list has no moves", () => {
  assert.deepEqual(parseTransactions({ fantasy_content: { league: [{}, { transactions: { count: 0 } }] } }), []);
});
```

- [ ] **Step 3: Run it to see it fail.** `npm test` — Expected: FAIL, `parseTransactions` is not exported.

- [ ] **Step 4: Implement `parseTransactions(json: Obj): Move[]`** in `lib/yahoo/parse.ts` with the existing `items`,
  `merge` and `sub` helpers. Per transaction: `merge` the first element for the header fields, then each player's
  `transaction_data` normalised with `items`/array handling (object → `[object]`). Owner is
  `destination_team_key` when `destination_type === "team"`, else `null`. `at = Number(timestamp) * 1000`.

- [ ] **Step 5: Add the real capture** to `scripts/capture-fixtures.ts`, after the players lines:
  `save("league-transactions", await client.get(\`/league/${leagueKey}/transactions;types=add,drop,trade;start=0;count=25\`));`

- [ ] **Step 6: Run the tests.** `npm test` and `npm run typecheck` — Expected: all pass.

- [ ] **Step 7: Commit.**

```bash
git add tests/fixtures/league-transactions.json lib/yahoo/parse.ts scripts/capture-fixtures.ts tests/yahoo-parse.test.ts
git commit -m "feat: parse Yahoo league transactions into ownership moves"
```

### Task 2: Fetch moves back to a cutoff

**Files:**
- Modify: `lib/yahoo/api.ts` (after `getAllPlayers`)
- Test: `tests/yahoo-api.test.ts`

**Interfaces:**
- Consumes: `parseTransactions`, `Move` (Task 1).
- Produces: `export async function getMovesSince(client: Getter, leagueKey: string, since: number, maxPages = 4): Promise<Move[]>`
  — moves with `at >= since`, newest first.

- [ ] **Step 1: Write the failing tests** in `tests/yahoo-api.test.ts`, with a local helper
  `movesPage(ids: number[], atOf: (id: number) => number)` that builds a transactions response (one drop to waivers
  per id, player key `466.p.${id}`), and the file's existing `stub`:

```ts
test("getMovesSince stops at the first move older than the cutoff", async () => {
  const at = (id: number) => id * 1000;
  const s = stub(() => movesPage([60, 59, 58, 57], at));
  const moves = await getMovesSince(s.client, "466.l.1", 58_000);
  assert.deepEqual(moves.map((m) => m.id), [60, 59, 58]);
  assert.deepEqual(s.paths, ["/league/466.l.1/transactions;types=add,drop,trade;start=0;count=25"]);
});

test("getMovesSince pages while every move is newer, up to the page limit", async () => {
  const s = stub((p) => {
    const start = Number(/start=(\d+)/.exec(p)![1]);
    return movesPage(Array.from({ length: 25 }, (_, i) => 1000 - start - i), (id) => id * 1000);
  });
  const moves = await getMovesSince(s.client, "466.l.1", 0, 4);
  assert.equal(moves.length, 100);
  assert.equal(s.paths.length, 4);
  assert.match(s.paths[3], /start=75;count=25$/);
});

test("getMovesSince stops on a short page", async () => {
  const s = stub(() => movesPage([3, 2], (id) => id * 1000));
  assert.equal((await getMovesSince(s.client, "466.l.1", 0)).length, 2);
  assert.equal(s.paths.length, 1);
});
```

- [ ] **Step 2: Run them to see them fail.** `npm test` — Expected: FAIL, `getMovesSince` is not exported.

- [ ] **Step 3: Implement `getMovesSince`** with the Global Constraints path, `PAGE` and the three stopping rules
  (short page, a move older than `since`, `maxPages` read).

- [ ] **Step 4: Run the tests.** `npm test` — Expected: all pass.

- [ ] **Step 5: Commit.**

```bash
git add lib/yahoo/api.ts tests/yahoo-api.test.ts
git commit -m "feat: fetch league moves back to a cutoff"
```

### Task 3: Apply moves to player ownership

**Files:**
- Modify: `lib/store.ts` (after `getPlayers`)
- Test: `tests/store.test.ts`

**Interfaces:**
- Consumes: `Move` (Task 1).
- Produces:
  - `export function playersRefreshedAt(db: DatabaseSync): number | null` — the newest `players.updated_at` (ms), or
    `null` with no players.
  - `export function applyMoves(db: DatabaseSync, moves: Move[]): number` — applies `successful` moves in ascending
    `id`, inside one transaction; returns how many player rows actually changed owner. Never touches `updated_at`.

- [ ] **Step 1: Write the failing tests** in `tests/store.test.ts`. Each test makes a fresh migrated in-memory `db`
  (as the file's other tests do) seeded with `savePlayers(db, [...], 1_000)`: players `466.p.6583` owned by
  `466.l.1001.t.3`, `466.p.5352` free agent, `466.p.7001` owned by `466.l.1001.t.1`. `emptyDb` is another fresh database
  with no players.

```ts
test("moves apply oldest first; incomplete moves and unknown players are skipped", () => {
  const changed = applyMoves(db, parseTransactions(fixture("league-transactions")));
  const owner = (k: string) => getPlayers(db).find((p) => p.playerKey === k)!.ownerTeamKey;
  assert.equal(owner("466.p.5352"), "466.l.1001.t.3"); // added
  assert.equal(owner("466.p.6583"), null); // dropped; the newer proposed trade to t.1 is ignored
  assert.equal(owner("466.p.7001"), "466.l.1001.t.2"); // traded
  assert.equal(changed, 3); // 466.p.9999 isn't ours and changes nothing
  assert.equal(applyMoves(db, parseTransactions(fixture("league-transactions"))), 0, "applying again changes nothing");
});

test("applying moves keeps the last full refresh time", () => {
  applyMoves(db, parseTransactions(fixture("league-transactions")));
  assert.equal(playersRefreshedAt(db), 1_000);
  assert.equal(playersRefreshedAt(emptyDb), null);
});
```

- [ ] **Step 2: Run them to see them fail.** `npm test` — Expected: FAIL, functions not exported.

- [ ] **Step 3: Implement both functions.** Count changes with
  `UPDATE players SET owner_team_key = ? WHERE player_key = ? AND owner_team_key IS NOT ?` and the statement's
  `changes`.

- [ ] **Step 4: Run the tests.** `npm test` — Expected: all pass.

- [ ] **Step 5: Commit.**

```bash
git add lib/store.ts tests/store.test.ts
git commit -m "feat: apply league moves to player ownership"
```

### Task 4: Check ownership on page visits

**Files:**
- Create: `lib/sync/ownership.ts`
- Modify: `lib/sync/worker.ts` (new function in `createWorker`, added to its return value)
- Modify: `middleware.ts` (the `"pass"` case, inside the existing `try`)
- Modify: `CLAUDE.md` ("Decisions already made", Data bullet)
- Test: `tests/ownership.test.ts`

**Interfaces:**
- Consumes: `getMovesSince` (Task 2), `playersRefreshedAt`, `applyMoves` (Task 3), `getPickedLeagueKey` (existing).
- Produces:
  - `lib/sync/ownership.ts`: `export const CHECK_EVERY_MS = 5 * 60_000`, `export const OVERLAP_MS = 10 * 60_000`,
    `export async function checkOwnership(deps: { db: DatabaseSync; client: Pick<YahooClient, "get">; leagueKey: string }): Promise<{ applied: number }>`.
    No players yet → `{ applied: 0 }` with no request. Otherwise `getMovesSince(client, leagueKey, refreshedAt - OVERLAP_MS)`,
    then, if `getPickedLeagueKey(db)` is set and differs from `leagueKey`, return `{ applied: 0 }` without writing;
    else `applyMoves`.
  - Worker: `maybeCheckOwnership(): boolean` and `currentOwnership(): Promise<unknown>`. Starts a background
    `checkOwnership` only when no full sync and no other check is running, `leagueKey` is set, `getService(db)?.status
    === "ok"`, and `now - lastStarted >= CHECK_EVERY_MS` (`lastStarted` starts at `-Infinity`, is set when a check
    starts, and is kept in the worker's closure). Errors are logged with `console.error("ownership check failed", e)`.

- [ ] **Step 1: Write the failing tests** in `tests/ownership.test.ts`. Each test builds `db` with the `fresh()` setup
  from `tests/sync.test.ts` (copy it: in-memory, migrated, a working `yahoo_auth` row), seeds players with
  `savePlayers(db, [...], 1_000)` exactly as in Task 3, and uses
  `client = { paths: [] as string[], onGet: () => {}, get: async (p) => { client.paths.push(p); client.onGet(); return fixture("league-transactions"); } }`.
  The fixture's timestamps are all after the seed time, so every move is inside the cutoff.

```ts
test("a check applies completed moves since the last refresh", async () => {
  const r = await checkOwnership({ db, client, leagueKey: "466.l.1001" });
  assert.equal(r.applied, 3);
  assert.match(client.paths[0], /transactions;types=add,drop,trade;start=0;count=25$/);
});

test("a check writes nothing once the admin has switched leagues", async () => {
  client.onGet = () => pickLeague(db, "466.l.2002");
  assert.deepEqual(await checkOwnership({ db, client, leagueKey: "466.l.1001" }), { applied: 0 });
});

test("checks run at most every 5 minutes, and a failure waits too", async () => {
  let now = new Date("2026-12-01T20:00:00Z");
  const failing = { get: async () => { throw new Error("Yahoo request failed (503)"); } };
  const worker = createWorker(() => ({ db, client: failing, leagueKey: "466.l.1001", now }));
  assert.equal(worker.maybeCheckOwnership(), true);
  await worker.currentOwnership();
  assert.equal(getPlayers(db).find((p) => p.playerKey === "466.p.5352")!.ownerTeamKey, null, "nothing written");
  now = new Date(now.getTime() + CHECK_EVERY_MS - 1);
  assert.equal(worker.maybeCheckOwnership(), false, "within 5 minutes, even after a failure");
  now = new Date(now.getTime() + 1);
  assert.equal(worker.maybeCheckOwnership(), true);
  await worker.currentOwnership();
});

test("no check while a full sync runs", async () => {
  let release!: () => void;
  const gate = new Promise<void>((r) => (release = r));
  const slow = { get: async (p: string) => { await gate; return client.get(p); } };
  const worker = createWorker(() => ({ db, client: slow, leagueKey: "466.l.1001", now: new Date() }));
  worker.startSync();
  assert.equal(worker.maybeCheckOwnership(), false);
  release();
  await worker.current();
});

test("no check without a league or a working connection", () => {
  assert.equal(createWorker(() => ({ db, client, leagueKey: null, now: new Date() })).maybeCheckOwnership(), false);
  db.prepare("UPDATE yahoo_auth SET status = 'needs_reconnect'").run();
  assert.equal(createWorker(() => ({ db, client, leagueKey: "466.l.1001", now: new Date() })).maybeCheckOwnership(), false);
});
```

- [ ] **Step 2: Run them to see them fail.** `npm test` — Expected: FAIL, module and functions missing.

- [ ] **Step 3: Implement `lib/sync/ownership.ts` and `maybeCheckOwnership`/`currentOwnership`** per the Interfaces
  block.

- [ ] **Step 4: Call it from the middleware.** In the `"pass"` case, inside the existing `try` after
  `appWorker().maybeCatchUp();`, add `appWorker().maybeCheckOwnership();` and update the comment above it to say a
  signed-in visit also checks for roster moves every few minutes.

- [ ] **Step 5: Record the decision in `CLAUDE.md`.** Add to the Data bullet: "Between syncs, signed-in page visits
  check Yahoo's league transactions at most every 5 minutes and apply completed adds, drops and trades to
  `players.owner_team_key`; the nightly sync stays the source of truth."

- [ ] **Step 6: Run the tests.** `npm test` and `npm run typecheck` — Expected: all pass.

- [ ] **Step 7: Verify against the real league.** Restart the dev server on 3001 (preview `sixth-man-dev`), load
  `/players` while signed in, then check the server log (`preview_logs`, search `ownership`) shows no
  `ownership check failed`, and reload within 5 minutes to confirm no second Yahoo transactions request is made. If a
  manager has made a move since the last sync, that player's owner on `/player/<key>` matches Yahoo.

- [ ] **Step 8: Commit.**

```bash
git add lib/sync/ownership.ts lib/sync/worker.ts middleware.ts CLAUDE.md tests/ownership.test.ts
git commit -m "feat: keep player ownership current between nightly syncs"
```
