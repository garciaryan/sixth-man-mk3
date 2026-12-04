import { getGamesCached } from "@/lib/view/games-cache.ts";
import { WINDOWS, WINDOW_LABELS, windowRange } from "@/lib/dates.ts";
import { buildRows, defaultMinGpFor, listName as nameOfList, formSortFields, parsePlayersQuery, POSITIONS, shownCount, SHOW_STEP } from "@/lib/view/players.ts";
import { loadLeagueContext, scoringCategories } from "@/lib/view/league-data.ts";
import { fmt, fmtDate, fmtPositions, fmtTrend } from "@/lib/format.ts";
import { PlayerTable, type TableColumn } from "@/components/PlayerTable.tsx";
import { PlayerFilters } from "@/components/PlayerFilters.tsx";
import { RememberList } from "@/components/BackToList.tsx";

export const dynamic = "force-dynamic";

type SP = Promise<Record<string, string | string[] | undefined>>;

export default async function PlayersPage({ searchParams }: { searchParams: SP }) {
  const raw = await searchParams;
  const sp = new URLSearchParams(Object.entries(raw).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])));
  const q = parsePlayersQuery(sp);
  const { db, league, players, teams, myTeamKey, watched } = await loadLeagueContext();
  if (!league) {
    return (
      <main className="page">
        <h1>Players</h1>
        <p className="muted">The first sync hasn&apos;t finished yet. Check back in a few minutes.</p>
      </main>
    );
  }

  const range = windowRange(q.window, new Date(), league.startDate);
  const rows = buildRows({ players, games: getGamesCached(db, range.from, range.to), modifiers: league.modifiers, teams, myTeamKey, range, watched }, q);
  const cats = scoringCategories(league);

  const columns: TableColumn[] = [
    { key: "gp", label: "GP" },
    { key: "fptsPerGame", label: "FPTS", title: "Fantasy points per game" },
    { key: "pctOwned", label: "% Rost", title: "% rostered across Yahoo leagues" },
    { key: "pctDelta", label: "Trend", title: "Change in % rostered this week, in percentage points" },
    { key: "fpts", label: "Total", title: "Total fantasy points in this window", stat: true },
    ...cats.map((c) => ({ key: `stat:${c.statId}`, label: c.display, title: `${c.name} per game (×${league.modifiers[c.statId]})`, stat: true })),
  ];
  // The header names the list being shown, as the drawer does; a league team's list shows its logo too.
  const team = teams.find((t) => t.teamKey === q.owner) ?? null;
  const listName = nameOfList(q.owner, team);
  const href = (over: Record<string, string>) => {
    const next = new URLSearchParams(sp);
    for (const [k, v] of Object.entries(over)) next.set(k, v);
    return `/players?${next}`;
  };
  // Long lists render a page at a time: ranks and the count above cover the whole list, the rows only the first `shown`.
  const shown = shownCount(sp.get("show"), rows.length);
  const more = shown < rows.length
    ? { href: href({ show: String(shown + SHOW_STEP) }), count: Math.min(SHOW_STEP, rows.length - shown), left: rows.length - shown }
    : null;
  const sortHref: Record<string, string> = {};
  for (const key of ["name", ...columns.map((c) => c.key)]) {
    const dir = q.sort === key ? (q.dir === "desc" ? "asc" : "desc") : key === "name" ? "asc" : "desc";
    sortHref[key] = href({ sort: key, dir });
  }

  return (
    <main className="page">
      <RememberList name={listName} />
      <PlayerFilters
        heading={
          <h1 className="ph-heading">
            {team?.logoUrl && <img className="ph-logo" src={team.logoUrl} alt="" width={36} height={36} />}
            {listName}
          </h1>
        }
        summary={`${rows.length} ${rows.length === 1 ? "player" : "players"}, ${fmtDate(range.from)} – ${fmtDate(range.to)}`}
        scoringNote={`Fantasy points use ${league.name}'s scoring.`}
        window={q.window} owner={q.owner} pos={q.pos ?? ""} q={q.q}
        minGp={q.minGp} defaultMinGp={defaultMinGpFor(q.owner)} ranges={q.ranges}
        rangeFields={columns.map((c) => ({ key: c.key, label: c.label, title: c.title }))}
        windows={WINDOWS.map((w) => ({ value: w, label: WINDOW_LABELS[w] }))}
        owners={[
          { value: "all", label: "All players" },
          { value: "fa", label: "Free agents" },
          { value: "trending", label: "Trending" },
          ...(myTeamKey ? [{ value: "mine", label: "My team" }] : []),
          { value: "watched", label: "Watched" },
          ...teams.map((t) => ({ value: t.teamKey, label: t.name })),
        ]}
        positions={POSITIONS}
        sortFields={formSortFields(sp)}
      />
      <PlayerTable
        columns={columns}
        sortHref={sortHref}
        sort={q.sort}
        dir={q.dir}
        window={q.window}
        more={more}
        rows={rows.slice(0, shown).map((r) => ({
          rank: r.rank, playerKey: r.playerKey, name: r.name, headshotUrl: r.headshotUrl, watched: r.watched, injury: r.injuryStatus,
          meta: `${r.nbaTeam} · ${fmtPositions(r.positions)}`,
          cells: Object.fromEntries([
            ["gp", String(r.agg.gp)],
            ["fptsPerGame", fmt(r.agg.fptsPerGame)],
            ["pctOwned", r.pctOwned === null ? "—" : `${fmt(r.pctOwned, 0)}%`],
            ["pctDelta", <Trend delta={r.pctOwnedDelta} />],
            ["fpts", r.agg.gp ? fmt(r.agg.fpts) : "—"],
            ...cats.map((c) => [`stat:${c.statId}`, fmt(r.agg.perGame[c.statId] ?? (r.agg.gp ? 0 : null))]),
          ]),
        }))}
      />
    </main>
  );
}

function Trend({ delta }: { delta: number | null }) {
  const t = fmtTrend(delta);
  return t.dir === "up" || t.dir === "down" ? <span className={`pct-trend ${t.dir}`}>{t.text}</span> : <>{t.text}</>;
}
