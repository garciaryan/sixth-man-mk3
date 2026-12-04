// The ranked players table: query parsing, filtering, sorting and ranking. Pure.
import { isWindowId, type WindowId } from "../dates.ts";
import { nameMatches } from "../fuzzy.ts";
import { aggregate, fantasyPoints, type Aggregate, type GameRow, type StatMap } from "../scoring.ts";
import type { Player, Team } from "../yahoo/parse.ts";

export const POSITIONS = ["PG", "SG", "G", "SF", "PF", "F", "C"];

export type PlayersQuery = {
  window: WindowId;
  owner: "all" | "fa" | "trending" | "mine" | "watched" | string; // or a team key
  pos: string | null;
  minGp: number;
  /** Advanced filters: inclusive bounds on any column but the name, from `min.<column>` / `max.<column>`. */
  ranges: Record<string, Range>;
  q: string;
  sort: string; // "fptsPerGame" | "fpts" | "gp" | "name" | "pctOwned" | "pctDelta" | "stat:<id>"
  dir: "asc" | "desc";
};

export type PlayerRow = {
  rank: number; playerKey: string; name: string; nbaTeam: string; positions: string[]; injuryStatus: string | null;
  headshotUrl: string | null; agg: Aggregate; watched: boolean;
  pctOwned: number | null; pctOwnedDelta: number | null;
};

export type Range = { min?: number; max?: number };

const SORTS = /^(fptsPerGame|fpts|gp|name|pctOwned|pctDelta|stat:\d+)$/;

function parseRanges(sp: URLSearchParams): Record<string, Range> {
  const out: Record<string, Range> = {};
  for (const [name, raw] of sp) {
    const m = /^(min|max)\.(.+)$/.exec(name);
    if (!m || m[2] === "name" || !SORTS.test(m[2]) || raw.trim() === "") continue;
    const n = Number(raw);
    if (!Number.isFinite(n)) continue;
    (out[m[2]] ??= {})[m[1] as "min" | "max"] = n;
  }
  return out;
}

/** Lists a manager curates (their team, watched) show players who haven't played yet, unless asked otherwise. */
export function defaultMinGpFor(owner: string | null): number {
  return ["mine", "watched"].includes(owner ?? "") ? 0 : 1;
}

export function parsePlayersQuery(sp: URLSearchParams): PlayersQuery {
  const window = sp.get("window");
  const defaultMinGp = defaultMinGpFor(sp.get("owner"));
  const minGp = Number(sp.get("minGp") ?? defaultMinGp);
  const pos = sp.get("pos");
  const sort = sp.get("sort") ?? "";
  return {
    window: isWindowId(window) ? window : "season",
    owner: sp.get("owner") || "all",
    pos: pos && POSITIONS.includes(pos) ? pos : null,
    minGp: Number.isInteger(minGp) && minGp >= 0 ? minGp : defaultMinGp,
    ranges: parseRanges(sp),
    q: (sp.get("q") ?? "").trim(),
    // Free agents lead with what other leagues roster; everything else with production.
    sort: SORTS.test(sort) ? sort : defaultSortFor(sp.get("owner")),
    dir: sp.get("dir") === "asc" ? "asc" : "desc",
  };
}

/** Each list's own order until a sort is chosen: Trending by the week's change in % rostered, Free agents by %
 * rostered, everything else by production. */
function defaultSortFor(owner: string | null): string {
  return owner === "trending" ? "pctDelta" : owner === "fa" ? "pctOwned" : "fptsPerGame";
}

/** The list's name, for the header and the back link. It depends on the list alone, never the sort. */
export function listName(owner: string, team: { name: string } | null): string {
  if (owner === "trending") return "Trending";
  if (owner === "fa") return "Free agents";
  if (owner === "mine") return "My team";
  if (owner === "watched") return "Watched";
  return team?.name ?? "All players";
}

/** Hidden sort fields for the filter form: only a sort the URL already chose, so changing Owner doesn't carry one
 * list's default sort (free agents: % rostered) into another list. */
export function formSortFields(sp: URLSearchParams): [string, string][] {
  const out: [string, string][] = [];
  const sort = sp.get("sort");
  if (sort && SORTS.test(sort)) out.push(["sort", sort]);
  const dir = sp.get("dir");
  if (out.length && (dir === "asc" || dir === "desc")) out.push(["dir", dir]);
  return out;
}

/** The league team that rosters a player, or null (free agent, or a team we don't know). */
export function playerOwner(player: Player, teams: Team[]): Team | null {
  return teams.find((t) => t.teamKey === player.ownerTeamKey) ?? null;
}

function sortValue(row: PlayerRow, sort: string): number | string | null {
  if (sort === "name") return row.name.toLowerCase();
  if (sort === "gp") return row.agg.gp;
  if (sort === "pctOwned") return row.pctOwned;
  if (sort === "pctDelta") return row.pctOwnedDelta;
  if (sort === "fpts") return row.agg.gp > 0 ? row.agg.fpts : null;
  if (sort.startsWith("stat:")) return row.agg.perGame[sort.slice(5)] ?? null;
  return row.agg.fptsPerGame;
}

/** Whether a row fits every advanced filter. A player with no value for a filtered column doesn't. */
function inRanges(row: PlayerRow, ranges: Record<string, Range>): boolean {
  for (const [key, { min, max }] of Object.entries(ranges)) {
    const v = sortValue(row, key);
    if (typeof v !== "number") return false;
    if (min !== undefined && v < min) return false;
    if (max !== undefined && v > max) return false;
  }
  return true;
}

/** G means a PG or SG and F means an SF or PF, whichever combined slots Yahoo happens to list. */
const COMBINED: Record<string, string[]> = { G: ["G", "PG", "SG"], F: ["F", "SF", "PF"] };
function playsPosition(positions: string[], pos: string): boolean {
  return (COMBINED[pos] ?? [pos]).some((p) => positions.includes(p));
}

export function buildRows(
  input: {
    players: Player[]; games: Map<string, GameRow[]>; modifiers: StatMap; teams: Team[]; myTeamKey: string | null;
    range: { from: string; to: string }; watched: Set<string>;
  },
  q: PlayersQuery,
): PlayerRow[] {
  const rows: PlayerRow[] = [];
  for (const p of input.players) {
    if ((q.owner === "fa" || q.owner === "trending") && p.ownerTeamKey) continue;
    if (q.owner === "mine" && (!input.myTeamKey || p.ownerTeamKey !== input.myTeamKey)) continue;
    if (q.owner === "watched" && !input.watched.has(p.playerKey)) continue;
    if (!["all", "fa", "trending", "mine", "watched"].includes(q.owner) && p.ownerTeamKey !== q.owner) continue;
    if (q.pos && !playsPosition(p.positions, q.pos)) continue;
    if (q.q && !nameMatches(p.name, q.q)) continue;
    const agg = aggregate(input.games.get(p.playerKey) ?? [], input.range, input.modifiers);
    if (agg.gp < q.minGp) continue;
    const row: PlayerRow = {
      rank: 0, playerKey: p.playerKey, name: p.name, nbaTeam: p.nbaTeam, positions: p.positions, injuryStatus: p.injuryStatus,
      headshotUrl: p.headshotUrl, pctOwned: p.pctOwned, pctOwnedDelta: p.pctOwnedDelta, watched: input.watched.has(p.playerKey), agg,
    };
    if (!inRanges(row, q.ranges)) continue;
    rows.push(row);
  }
  const sign = q.dir === "asc" ? 1 : -1;
  rows.sort((a, b) => {
    const va = sortValue(a, q.sort);
    const vb = sortValue(b, q.sort);
    if (va === null || vb === null) return va === vb ? a.name.localeCompare(b.name) : va === null ? 1 : -1; // empty values last
    if (va < vb) return -sign;
    if (va > vb) return sign;
    return a.name.localeCompare(b.name);
  });
  rows.forEach((r, i) => (r.rank = i + 1));
  return rows;
}


/** One player's games, newest first, with each game's fantasy points. */
export function gameLogRows(games: GameRow[], modifiers: StatMap): (GameRow & { fpts: number })[] {
  return [...games].sort((a, b) => b.date.localeCompare(a.date)).map((g) => ({ ...g, fpts: fantasyPoints(g.stats, modifiers) }));
}

/** Long lists render 50 players at a time; "Show more" asks for the next 50 with ?show=. */
export const SHOW_STEP = 50;

/** How many of `total` rows to render for a ?show= value: at least one step, rounded up to whole steps, capped at total. */
export function shownCount(raw: string | null, total: number): number {
  const asked = Number(raw);
  const steps = Number.isFinite(asked) && asked > SHOW_STEP ? Math.ceil(asked / SHOW_STEP) : 1;
  return Math.min(total, steps * SHOW_STEP);
}
