// The one way to call the Yahoo Fantasy API: the service connection's token, at most one request per second, and
// retries on 429/5xx. Server-side only.
import type { DatabaseSync } from "node:sqlite";
import { getService, markNeedsReconnect, saveService } from "./auth-store.ts";
import { refreshTokens, YahooAuthError, type OAuthConfig } from "./oauth.ts";

export const API_BASE = "https://fantasysports.yahooapis.com/fantasy/v2";
const MIN_GAP_MS = 1000;
const BACKOFF_MS = [2000, 4000];
const REFRESH_EARLY_MS = 5 * 60_000;
/** How long one Yahoo request may take. Without a limit, a connection left dead by Fly suspending the machine hangs
 * forever, and every request queued behind it (the sync, sign-in) hangs with it. */
const TIMEOUT_MS = 20_000;

export class NeedsReconnectError extends Error {
  constructor() {
    super("Reconnect Yahoo");
  }
}

/** Yahoo's explanation from an error response (its <description> or JSON description), shortened for logs and UI. */
async function reason(res: Response): Promise<string> {
  const text = (await res.text().catch(() => "")).trim();
  if (!text) return "";
  const desc = /<description>([\s\S]*?)<\/description>/.exec(text)?.[1] ?? /"description"\s*:\s*"([^"]*)"/.exec(text)?.[1] ?? text;
  return `: ${desc.replace(/\s+/g, " ").slice(0, 300)}`;
}

export type YahooClient = { get(path: string): Promise<unknown> };
type Throttle = { nextAt: number };

// Shared by every client in the process, so the sync and sign-in never exceed the rate together. Kept on globalThis
// because Next's middleware and route handlers are separate bundles, each with its own copy of this module.
const g = globalThis as typeof globalThis & { __sixthYahoo?: { throttle: Throttle; queue: Promise<unknown> } };
g.__sixthYahoo ??= { throttle: { nextAt: 0 }, queue: Promise.resolve() };
const shared = g.__sixthYahoo;

export function createClient(deps: {
  db: DatabaseSync;
  cfg: OAuthConfig;
  fetchFn?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
  throttle?: Throttle;
  /** A signed-in user's own token, used once at sign-in instead of the service connection. */
  accessToken?: string;
  timeoutMs?: number;
}): YahooClient {
  const fetchFn = deps.fetchFn ?? fetch;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = deps.now ?? Date.now;
  const throttle = deps.throttle ?? shared.throttle;
  const timeoutMs = deps.timeoutMs ?? TIMEOUT_MS;

  async function token(): Promise<string> {
    if (deps.accessToken) return deps.accessToken;
    const s = getService(deps.db);
    if (!s || s.status !== "ok") throw new NeedsReconnectError();
    if (s.expiresAt - now() >= REFRESH_EARLY_MS) return s.accessToken;
    return refresh(s.guid, s.refreshToken);
  }

  async function refresh(guid: string, refreshToken: string): Promise<string> {
    try {
      const t = await refreshTokens(deps.cfg, refreshToken, fetchFn, now());
      saveService(deps.db, guid, t);
      return t.accessToken;
    } catch (e) {
      if (e instanceof YahooAuthError && e.code === "invalid_grant") {
        markNeedsReconnect(deps.db);
        throw new NeedsReconnectError();
      }
      throw e;
    }
  }

  async function slot(): Promise<void> {
    const wait = throttle.nextAt - now();
    if (wait > 0) await sleep(wait);
    throttle.nextAt = now() + MIN_GAP_MS;
  }

  async function request(path: string): Promise<unknown> {
    const url = `${API_BASE}${path}${path.includes("?") ? "&" : "?"}format=json`;
    let refreshed = false;
    for (let attempt = 0; ; attempt++) {
      const access = await token();
      await slot();
      // A timeout or a dropped connection is retried like Yahoo being busy; the limit covers reading the body too.
      let res: Response;
      let body: unknown;
      try {
        res = await fetchFn(url, { headers: { authorization: `Bearer ${access}` }, signal: AbortSignal.timeout(timeoutMs) });
        if (res.ok) body = await res.json();
      } catch (e) {
        if (attempt >= BACKOFF_MS.length) {
          const timedOut = e instanceof Error && (e.name === "TimeoutError" || e.name === "AbortError");
          throw new Error(timedOut ? `Yahoo didn't answer in time for ${path}` : `Yahoo request failed for ${path}: ${e instanceof Error ? e.message : e}`);
        }
        await sleep(BACKOFF_MS[attempt]);
        continue;
      }
      if (res.ok) return body;
      // Yahoo can revoke an access token before it expires: refresh once and try again.
      const s = deps.accessToken ? null : getService(deps.db);
      if (res.status === 401 && !refreshed && s) {
        refreshed = true;
        await refresh(s.guid, s.refreshToken);
        attempt--;
        continue;
      }
      const retryable = res.status === 429 || res.status >= 500;
      if (!retryable || attempt >= BACKOFF_MS.length) {
        throw new Error(`Yahoo request failed (${res.status}) for ${path}${await reason(res)}`);
      }
      await sleep(BACKOFF_MS[attempt]);
    }
  }

  return {
    get(path) {
      const run = shared.queue.then(() => request(path));
      shared.queue = run.catch(() => undefined);
      return run;
    },
  };
}
