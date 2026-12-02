import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { migrate, migrations } from "../lib/migrations.ts";
import { saveService, getService } from "../lib/yahoo/auth-store.ts";
import { createClient, NeedsReconnectError } from "../lib/yahoo/client.ts";
import { stubFetch, json } from "./helpers/fetch-stub.ts";

const cfg = { clientId: "cid", clientSecret: "csec", redirectUri: "https://x.test/api/auth/callback" };
const HOUR = 3_600_000;

function setup(responses: Response[], expiresIn = HOUR) {
  const db = new DatabaseSync(":memory:");
  migrate(db, migrations);
  let clock = 1_000_000;
  saveService(db, "G", { accessToken: "AT", refreshToken: "RT", expiresAt: clock + expiresIn });
  const sleeps: number[] = [];
  const s = stubFetch(responses);
  const client = createClient({
    db, cfg, fetchFn: s.fetch, now: () => clock,
    sleep: async (ms) => { sleeps.push(ms); clock += ms; },
    throttle: { nextAt: 0 },
  });
  return { db, client, calls: s.calls, sleeps, tick: (ms: number) => (clock += ms) };
}

test("get prefixes the API base, asks for JSON and sends the token", async () => {
  const t = setup([json({ fantasy_content: {} })]);
  assert.deepEqual(await t.client.get("/league/466.l.1/settings"), { fantasy_content: {} });
  assert.equal(t.calls[0].url, "https://fantasysports.yahooapis.com/fantasy/v2/league/466.l.1/settings?format=json");
  assert.equal(t.calls[0].headers.authorization, "Bearer AT");
});

test("back-to-back requests are spaced one second apart", async () => {
  const t = setup([json({}), json({})]);
  await t.client.get("/a");
  t.tick(200);
  await t.client.get("/b;x=1?y=2");
  assert.deepEqual(t.sleeps, [800]);
  assert.equal(t.calls[1].url, "https://fantasysports.yahooapis.com/fantasy/v2/b;x=1?y=2&format=json");
});

test("429 and 5xx are retried with 2 s then 4 s backoff", async () => {
  const t = setup([new Response("", { status: 429 }), new Response("", { status: 503 }), json({ ok: 1 })]);
  assert.deepEqual(await t.client.get("/a"), { ok: 1 });
  assert.deepEqual(t.sleeps.filter((ms) => ms >= 2000), [2000, 4000]);
});

test("three server errors give up", async () => {
  const t = setup([new Response("", { status: 500 }), new Response("", { status: 500 }), new Response("", { status: 500 })]);
  await assert.rejects(t.client.get("/a"), /500/);
  assert.equal(t.calls.length, 3);
});

test("a 4xx other than 429 fails at once", async () => {
  const t = setup([new Response("", { status: 404 })]);
  await assert.rejects(t.client.get("/a"), /404/);
  assert.equal(t.calls.length, 1);
});

test("a token with under 5 minutes left is refreshed first and saved", async () => {
  const t = setup([json({ access_token: "AT2", refresh_token: "RT2", expires_in: 3600 }), json({})], 4 * 60_000);
  await t.client.get("/a");
  assert.equal(t.calls[0].url, "https://api.login.yahoo.com/oauth2/get_token");
  assert.equal(t.calls[1].headers.authorization, "Bearer AT2");
  assert.equal(getService(t.db)?.refreshToken, "RT2");
});

test("a refused refresh marks the connection for reconnect", async () => {
  const t = setup([json({ error: "invalid_grant" }, 400)], 0);
  await assert.rejects(t.client.get("/a"), NeedsReconnectError);
  assert.equal(getService(t.db)?.status, "needs_reconnect");
});

test("a connection needing reconnect never fetches", async () => {
  const t = setup([]);
  t.db.prepare("UPDATE yahoo_auth SET status = 'needs_reconnect'").run();
  await assert.rejects(t.client.get("/a"), NeedsReconnectError);
  assert.equal(t.calls.length, 0);
});

test("no connection at all needs reconnect", async () => {
  const t = setup([]);
  t.db.prepare("DELETE FROM yahoo_auth").run();
  await assert.rejects(t.client.get("/a"), NeedsReconnectError);
});

test("separate copies of the client module share one rate limit, as the middleware and routes bundles do", async () => {
  // A query string loads a second, independent instance of the module, like Next's separate bundles.
  const copy = new URL("../lib/yahoo/client.ts?copy", import.meta.url).href;
  const other = (await import(copy)) as typeof import("../lib/yahoo/client.ts");
  const db = new DatabaseSync(":memory:");
  migrate(db, migrations);
  let clock = 9_000_000_000_000;
  saveService(db, "G", { accessToken: "AT", refreshToken: "RT", expiresAt: clock + HOUR });
  const sleeps: number[] = [];
  const s = stubFetch([json({}), json({})]);
  const deps = { db, cfg, fetchFn: s.fetch, now: () => clock, sleep: async (ms: number) => { sleeps.push(ms); clock += ms; } };
  await createClient(deps).get("/a");
  await other.createClient(deps).get("/b");
  assert.deepEqual(sleeps, [1000]);
});

test("a 401 refreshes the token once and retries", async () => {
  const t = setup([
    new Response("", { status: 401 }),
    json({ access_token: "AT2", refresh_token: "RT2", expires_in: 3600 }),
    json({ ok: 1 }),
  ]);
  assert.deepEqual(await t.client.get("/a"), { ok: 1 });
  assert.equal(t.calls[1].url, "https://api.login.yahoo.com/oauth2/get_token");
  assert.equal(t.calls[2].headers.authorization, "Bearer AT2");
  assert.equal(getService(t.db)?.accessToken, "AT2");
});

test("a 401 whose refresh is refused marks the connection for reconnect", async () => {
  const t = setup([new Response("", { status: 401 }), json({ error: "invalid_grant" }, 400)]);
  await assert.rejects(t.client.get("/a"), NeedsReconnectError);
  assert.equal(getService(t.db)?.status, "needs_reconnect");
});

test("a second 401 after a refresh fails without refreshing again", async () => {
  const t = setup([
    new Response("", { status: 401 }),
    json({ access_token: "AT2", refresh_token: "RT2", expires_in: 3600 }),
    new Response("", { status: 401 }),
  ]);
  await assert.rejects(t.client.get("/a"), /401/);
  assert.equal(t.calls.length, 3);
});

test("a refused request includes Yahoo's reason", async () => {
  const body = '<?xml version="1.0"?><error><description>Please provide valid credentials. OAuth oauth_problem="scope_rejected"</description></error>';
  const t = setup([new Response(body, { status: 403 })]);
  await assert.rejects(t.client.get("/a"), /403.*scope_rejected/s);
});

/** A fetch that hangs like a dead connection (after the machine was suspended) until its signal gives up on it. */
function hangingThen(answers: ("hang" | unknown)[]) {
  let i = 0;
  return (async (_url: string, init?: RequestInit) => {
    const next = answers[i++];
    if (next !== "hang") return json(next);
    return new Promise<Response>((_, reject) => {
      init?.signal?.addEventListener("abort", () => reject(init.signal!.reason));
    });
  }) as unknown as typeof fetch;
}

function timeoutClient(fetchFn: typeof fetch) {
  const db = new DatabaseSync(":memory:");
  migrate(db, migrations);
  saveService(db, "G", { accessToken: "AT", refreshToken: "RT", expiresAt: Date.now() + HOUR });
  const sleeps: number[] = [];
  const client = createClient({ db, cfg, fetchFn, timeoutMs: 20, sleep: async (ms) => { sleeps.push(ms); }, throttle: { nextAt: 0 } });
  return { client, sleeps };
}

test("a request that never answers is cut off and retried", async () => {
  const t = timeoutClient(hangingThen(["hang", { ok: true }]));
  assert.deepEqual(await t.client.get("/a"), { ok: true });
  assert.deepEqual(t.sleeps.filter((ms) => ms >= 2000), [2000]);
});

test("a request that keeps hanging fails, and the next request still runs", async () => {
  const t = timeoutClient(hangingThen(["hang", "hang", "hang", { next: true }]));
  await assert.rejects(t.client.get("/a"), /Yahoo didn't answer in time for \/a/);
  assert.deepEqual(await t.client.get("/b"), { next: true }, "the queue isn't left stuck");
});
