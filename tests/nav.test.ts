import { test } from "node:test";
import assert from "node:assert/strict";
import { currentHref, homeHref, isCurrent, navModel, yahooLeagueUrl } from "../lib/view/nav.ts";
import type { Player, Team } from "../lib/yahoo/parse.ts";

const T = (key: string, name: string, logoUrl: string | null = null): Team => ({ teamKey: key, name, managerGuids: [], logoUrl });
const P = (key: string, owner: string | null): Player =>
  ({ playerKey: key, name: key, nbaTeam: "X", positions: [], injuryStatus: null, ownerTeamKey: owner, headshotUrl: null, pctOwned: null, pctOwnedDelta: null, uniformNumber: null });
const teams = [T("t.3", "White Castle", "https://x.test/wc.jpg"), T("t.1", "Zebras"), T("t.2", "🎶LeBron LeBron LeBronnnnn🎶")];
const players = [P("a", "t.3"), P("b", "t.3"), P("c", "t.1"), P("d", null), P("e", null), P("f", null)];
const base = { leagueName: "The Jrue League", teams, players, watchedCount: 2, isAdmin: false };

test("my team comes first, with counts, under my team's header", () => {
  const m = navModel({ ...base, myTeamKey: "t.3" });
  assert.deepEqual(m.header, { title: "White Castle", subtitle: "The Jrue League", logoUrl: "https://x.test/wc.jpg" });
  assert.deepEqual(m.main.map((i) => [i.label, i.href, i.count]), [
    ["My team", "/players?owner=mine", 2],
    ["Watched", "/players?owner=watched", 2],
    ["Free agents", "/players?owner=fa", 3],
    ["Trending", "/players?owner=trending", null],
    ["All players", "/players", null],
  ]);
});

test("without a team there is no My team and a plain header", () => {
  const m = navModel({ ...base, myTeamKey: null });
  assert.equal(m.main[0].label, "Watched");
  assert.deepEqual(m.header, { title: "Sixth Man", subtitle: "The Jrue League", logoUrl: null });
  assert.equal(m.league.length, 3);
});

test("the league lists the other teams alphabetically, keys encoded, names kept", () => {
  const m = navModel({ ...base, teams: [...teams, T("t.4", "Team & Co")], myTeamKey: "t.3" });
  assert.deepEqual(m.league.map((i) => i.label), ["🎶LeBron LeBron LeBronnnnn🎶", "Team & Co", "Zebras"]);
  assert.equal(m.league[0].href, "/players?owner=t.2");
  assert.equal(navModel({ ...base, teams: [T("466.l.1.t.9", "X")], myTeamKey: null }).league[0].href, "/players?owner=466.l.1.t.9");
});

test("settings only for the admin", () => {
  assert.deepEqual(navModel({ ...base, myTeamKey: null }).admin, []);
  assert.deepEqual(navModel({ ...base, myTeamKey: null, isAdmin: true }).admin.map((i) => i.href), ["/settings"]);
});

test("the current item follows ownership, not window or sort", () => {
  const sp = (s: string) => new URLSearchParams(s);
  assert.ok(isCurrent("/players?owner=mine", "/players", sp("owner=mine&window=l7&sort=gp")));
  assert.ok(isCurrent("/players", "/players", sp("window=l14")));
  assert.ok(!isCurrent("/players?owner=fa", "/players", sp("")));
  assert.ok(isCurrent("/players?owner=fa", "/players", sp("owner=fa&injured=1")), "a stale injured param is ignored");
  assert.ok(isCurrent("/players?owner=all", "/players", sp("")), "owner=all is the same as no owner");
  assert.ok(isCurrent("/settings", "/settings", sp("sync=started")));
  assert.ok(!isCurrent("/players", "/compare", sp("")));
});

test("home goes to my team when I have one", () => {
  assert.equal(homeHref("t.3"), "/players?owner=mine");
  assert.equal(homeHref(null), "/players");
});

test("Trending stays the current list whatever it's sorted by", () => {
  const hrefs = navModel({ ...base, myTeamKey: "t.3" }).main.map((i) => i.href);
  const sp = (s: string) => new URLSearchParams(s);
  assert.equal(currentHref(hrefs, "/players", sp("owner=trending&window=l7")), "/players?owner=trending");
  assert.equal(currentHref(hrefs, "/players", sp("owner=trending&sort=fptsPerGame&dir=desc")), "/players?owner=trending");
  assert.equal(currentHref(hrefs, "/players", sp("owner=fa")), "/players?owner=fa");
  assert.equal(currentHref(hrefs, "/players", sp("owner=fa&sort=pctDelta")), "/players?owner=fa");
  assert.equal(currentHref(hrefs, "/players", sp("owner=watched&sort=pctDelta")), "/players?owner=watched");
  assert.equal(currentHref(hrefs, "/compare", sp("")), null);
});

test("the Yahoo Fantasy link opens the league, or Yahoo Fantasy basketball without one", () => {
  assert.equal(yahooLeagueUrl("478.l.106338"), "https://basketball.fantasysports.yahoo.com/nba/106338");
  assert.equal(yahooLeagueUrl(null), "https://basketball.fantasysports.yahoo.com/");
  assert.equal(yahooLeagueUrl("not-a-key"), "https://basketball.fantasysports.yahoo.com/");
});
