import { test } from "node:test";
import assert from "node:assert/strict";
import { parsePlayersQuery, buildRows, listName, formSortFields, playerOwner, shownCount, SHOW_STEP, type PlayersQuery } from "../lib/view/players.ts";
import type { GameRow } from "../lib/scoring.ts";
import type { Player } from "../lib/yahoo/parse.ts";

const range = { from: "2026-10-20", to: "2026-10-31" };
const mods = { "12": 1, "15": 1.2 };
const P = (key: string, name: string, positions: string[], owner: string | null): Player =>
  ({ playerKey: key, name, nbaTeam: "LAL", positions, injuryStatus: null, ownerTeamKey: owner, headshotUrl: null, pctOwned: null, pctOwnedDelta: null, uniformNumber: null });
const players = [
  P("a", "Alpha Guard", ["PG", "SG", "G"], "t.1"),
  P("b", "Bravo Big", ["C"], null),
  P("c", "Charlie Wing", ["SF", "F"], "t.2"),
  P("d", "Delta Bench", ["PF", "F"], null),
];
const g = (date: string, pts: number): GameRow => ({ date, stats: { "12": pts } });
const games = new Map<string, GameRow[]>([
  ["a", [g("2026-10-21", 20), g("2026-10-23", 30)]],             // 25 FP/G, 2 GP
  ["b", [g("2026-10-21", 40), g("2026-10-22", 20), g("2026-10-24", 30)]], // 30 FP/G, 3 GP
  ["c", [g("2026-10-22", 10)]],                                  // 10 FP/G, 1 GP
]);                                                               // d: 0 GP
const teams = [{ teamKey: "t.1", name: "Garcia Guards", managerGuids: [], logoUrl: null }, { teamKey: "t.2", name: "Paint Patrol", managerGuids: [], logoUrl: null }];
const input = { players, games, modifiers: mods, teams, myTeamKey: "t.1", range, watched: new Set<string>() };
const q = (over: Partial<PlayersQuery> = {}) => ({ ...parsePlayersQuery(new URLSearchParams()), ...over });

test("query defaults and bad values fall back", () => {
  assert.deepEqual(parsePlayersQuery(new URLSearchParams()), { window: "season", owner: "all", pos: null, minGp: 1, ranges: {}, q: "", sort: "fptsPerGame", dir: "desc" });
  const bad = parsePlayersQuery(new URLSearchParams("window=bogus&minGp=-3&dir=sideways&sort=evil&pos=QB"));
  assert.equal(bad.window, "season");
  assert.equal(bad.minGp, 1);
  assert.equal(bad.dir, "desc");
  assert.equal(bad.sort, "fptsPerGame");
  assert.equal(bad.pos, null);
  assert.equal(parsePlayersQuery(new URLSearchParams("sort=stat:15&dir=asc&window=l7&minGp=3")).sort, "stat:15");
});

test("min and max ranges parse from the URL; bad keys and values are ignored", () => {
  const sp = new URLSearchParams("min.fptsPerGame=20&max.fptsPerGame=40.5&max.gp=3&min.stat:12=-1&min.evil=5&max.pctOwned=abc&min.pctOwned=");
  assert.deepEqual(parsePlayersQuery(sp).ranges, { fptsPerGame: { min: 20, max: 40.5 }, gp: { max: 3 }, "stat:12": { min: -1 } });
});

test("ranges filter on any column, and a missing value never passes", () => {
  const keys = (over: Partial<PlayersQuery>) => buildRows(input, q({ minGp: 0, ...over })).map((r) => r.playerKey).sort();
  assert.deepEqual(keys({ ranges: { fptsPerGame: { min: 20 } } }), ["a", "b"]);
  assert.deepEqual(keys({ ranges: { fptsPerGame: { min: 20, max: 26 } } }), ["a"]);
  assert.deepEqual(keys({ ranges: { gp: { max: 1 } } }), ["c", "d"]);
  assert.deepEqual(keys({ ranges: { "stat:12": { min: 30 } } }), ["b"]);
  assert.deepEqual(keys({ ranges: { fpts: { max: 1000 } } }), ["a", "b", "c"]); // d has no FP: 0 games
  assert.deepEqual(keys({ ranges: { pctOwned: { min: 0 } } }), []); // nobody's % rostered is known here
});

test("default ranking is FP/G descending with ranks 1..n", () => {
  const rows = buildRows(input, q());
  assert.deepEqual(rows.map((r) => [r.rank, r.playerKey]), [[1, "b"], [2, "a"], [3, "c"]]);
});

test("rows carry the player's headshot", () => {
  const withShot = { ...input, players: [{ ...players[1], headshotUrl: "u" }] };
  assert.equal(buildRows(withShot, q())[0].headshotUrl, "u");
  assert.equal(buildRows(input, q())[0].headshotUrl, null);
});

test("players with no games sort last in both directions", () => {
  assert.equal(buildRows(input, q({ minGp: 0 })).at(-1)!.playerKey, "d");
  assert.equal(buildRows(input, q({ minGp: 0, dir: "asc" })).at(-1)!.playerKey, "d");
  assert.equal(buildRows(input, q({ minGp: 0 })).at(-1)!.agg.fptsPerGame, null);
});

test("ownership filters", () => {
  assert.deepEqual(buildRows(input, q({ owner: "fa", minGp: 0 })).map((r) => r.playerKey), ["b", "d"]);
  assert.deepEqual(buildRows(input, q({ owner: "mine" })).map((r) => r.playerKey), ["a"]);
  assert.deepEqual(buildRows(input, q({ owner: "t.2" })).map((r) => r.playerKey), ["c"]);
  assert.deepEqual(buildRows({ ...input, myTeamKey: null }, q({ owner: "mine" })), []);
});

test("position, search and minimum games", () => {
  assert.deepEqual(buildRows(input, q({ pos: "G" })).map((r) => r.playerKey), ["a"]);
  assert.deepEqual(buildRows(input, q({ pos: "F", minGp: 0 })).map((r) => r.playerKey), ["c", "d"]);
  assert.deepEqual(buildRows(input, q({ q: "bRaVo" })).map((r) => r.playerKey), ["b"]);
  assert.deepEqual(buildRows(input, q({ q: "charly" })).map((r) => r.playerKey), ["c"]); // fuzzy
  assert.deepEqual(buildRows(input, q({ minGp: 3 })).map((r) => r.playerKey), ["b"]);
});

test("sorting by name, games and a stat", () => {
  assert.deepEqual(buildRows(input, q({ sort: "name", dir: "asc" })).map((r) => r.playerKey), ["a", "b", "c"]);
  assert.deepEqual(buildRows(input, q({ sort: "gp" })).map((r) => r.playerKey), ["b", "a", "c"]);
  assert.deepEqual(buildRows(input, q({ sort: "stat:12", dir: "asc" })).map((r) => r.playerKey), ["c", "a", "b"]);
});


test("owner=watched keeps only the manager's watched players", () => {
  const rows = buildRows({ ...input, watched: new Set(["a", "c"]) }, q({ owner: "watched" }));
  assert.deepEqual(rows.map((r) => r.playerKey).sort(), ["a", "c"]);
  assert.ok(rows.every((r) => r.watched));
  assert.deepEqual(buildRows(input, q({ owner: "watched" })), []);
});

test("rows say whether the player is watched", () => {
  const rows = buildRows({ ...input, watched: new Set(["b"]) }, q());
  assert.equal(rows.find((r) => r.playerKey === "b")!.watched, true);
  assert.equal(rows.find((r) => r.playerKey === "a")!.watched, false);
});


test("watched and my team lists include players with no games unless Min GP is set", () => {
  assert.equal(parsePlayersQuery(new URLSearchParams("owner=watched")).minGp, 0);
  assert.equal(parsePlayersQuery(new URLSearchParams("owner=mine")).minGp, 0);
  assert.equal(parsePlayersQuery(new URLSearchParams("injured=1")).minGp, 1);
  assert.equal(parsePlayersQuery(new URLSearchParams("owner=watched&minGp=2")).minGp, 2);
  assert.equal(parsePlayersQuery(new URLSearchParams("owner=fa")).minGp, 1);
  const rows = buildRows({ ...input, watched: new Set(["a", "d"]) }, parsePlayersQuery(new URLSearchParams("owner=watched")));
  assert.deepEqual(rows.map((r) => r.playerKey), ["a", "d"]); // d has 0 GP
});

test("free agents open sorted by % rostered; other lists by FP/G; an explicit sort wins", () => {
  assert.equal(parsePlayersQuery(new URLSearchParams("owner=fa")).sort, "pctOwned");
  assert.equal(parsePlayersQuery(new URLSearchParams("owner=fa&sort=gp")).sort, "gp");
  assert.equal(parsePlayersQuery(new URLSearchParams("owner=mine")).sort, "fptsPerGame");
  assert.equal(parsePlayersQuery(new URLSearchParams("sort=pctDelta")).sort, "pctDelta");
});

test("sorting by % rostered puts players without a value last both ways", () => {
  const pct = players.map((p, i) => ({ ...p, pctOwned: [40, 90, null, 10][i], pctOwnedDelta: [1, -2, null, 5][i] }));
  const withPct = { ...input, players: pct };
  assert.deepEqual(buildRows(withPct, q({ sort: "pctOwned", minGp: 0 })).map((r) => r.playerKey), ["b", "a", "d", "c"]);
  assert.deepEqual(buildRows(withPct, q({ sort: "pctOwned", minGp: 0, dir: "asc" })).map((r) => r.playerKey), ["d", "a", "b", "c"]);
  assert.deepEqual(buildRows(withPct, q({ sort: "pctDelta", minGp: 0 })).map((r) => r.playerKey), ["d", "a", "b", "c"]);
  assert.equal(buildRows(withPct, q({ minGp: 0 })).find((r) => r.playerKey === "b")!.pctOwnedDelta, -2);
});

test("the filter form carries the sort only when the URL chose one, so each list keeps its own default", () => {
  assert.deepEqual(formSortFields(new URLSearchParams("owner=fa")), []);
  assert.deepEqual(formSortFields(new URLSearchParams("owner=fa&sort=gp&dir=asc")), [["sort", "gp"], ["dir", "asc"]]);
  assert.deepEqual(formSortFields(new URLSearchParams("owner=fa&sort=pctDelta")), [["sort", "pctDelta"]]);
  assert.deepEqual(formSortFields(new URLSearchParams("sort=evil")), []);
});

test("a player's owner is their team, or nobody for free agents and unknown teams", () => {
  assert.equal(playerOwner(players[0], teams)?.name, "Garcia Guards");
  assert.equal(playerOwner(players[1], teams), null);
  assert.equal(playerOwner({ ...players[0], ownerTeamKey: "t.99" }, teams), null);
});

test("the G filter finds PG or SG players and the F filter SF or PF, whatever slots Yahoo lists", () => {
  const ps = [
    P("pg", "Point Only", ["PG"], null), P("sg", "Shooting Only", ["SG", "G"], null),
    P("sf", "Small Only", ["SF"], null), P("pf", "Power Only", ["PF", "F"], null), P("c", "Center Only", ["C"], null),
  ];
  const rows = (pos: string) => buildRows({ ...input, players: ps }, q({ pos, minGp: 0 })).map((r) => r.playerKey).sort();
  assert.deepEqual(rows("G"), ["pg", "sg"]);
  assert.deepEqual(rows("F"), ["pf", "sf"]);
  assert.deepEqual(rows("PG"), ["pg"]);
});

test("lists show 50 players at a time; ?show= asks for more, in steps, never past the list", () => {
  assert.equal(SHOW_STEP, 50);
  assert.equal(shownCount(null, 479), 50);
  assert.equal(shownCount("100", 479), 100);
  assert.equal(shownCount("120", 479), 150, "rounded up to a whole step");
  assert.equal(shownCount("1000", 479), 479);
  assert.equal(shownCount(null, 12), 12);
  assert.equal(shownCount("abc", 479), 50);
  assert.equal(shownCount("-5", 479), 50);
});

test("Trending is the free agents, sorted by trend unless another sort is chosen", () => {
  const t = parsePlayersQuery(new URLSearchParams("owner=trending"));
  assert.equal(t.owner, "trending");
  assert.equal(t.sort, "pctDelta");
  assert.equal(t.dir, "desc");
  assert.equal(t.minGp, 1);
  assert.equal(parsePlayersQuery(new URLSearchParams("owner=trending&sort=fptsPerGame")).sort, "fptsPerGame");
  assert.deepEqual(buildRows(input, q({ owner: "trending", minGp: 0 })).map((r) => r.playerKey).sort(), ["b", "d"]);
});

test("each list keeps its name whatever it's sorted by", () => {
  assert.equal(listName("trending", null), "Trending");
  assert.equal(listName("fa", null), "Free agents");
  assert.equal(listName("mine", null), "My team");
  assert.equal(listName("watched", null), "Watched");
  assert.equal(listName("t.2", teams[1]), "Paint Patrol");
  assert.equal(listName("all", null), "All players");
});
