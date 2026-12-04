import Link from "next/link";
import { getGames } from "@/lib/store.ts";
import { WINDOWS, WINDOW_LABELS, isWindowId, yesterday } from "@/lib/dates.ts";
import { buildCompare, parseCompareKeys } from "@/lib/view/compare.ts";
import { loadLeagueContext } from "@/lib/view/league-data.ts";
import { CompareGrid } from "@/components/CompareGrid.tsx";
import { Headshot } from "@/components/Headshot.tsx";
import { WatchStar } from "@/components/WatchStar.tsx";
import { BackToList } from "@/components/BackToList.tsx";
import { seriesColor } from "@/lib/view/trend-chart.ts";
import { TrendChart } from "@/components/TrendChart.tsx";
import { WindowTable } from "@/components/WindowTable.tsx";
import { fmtPositions } from "@/lib/format.ts";

export const dynamic = "force-dynamic";

const MESSAGES = { too_few: "Pick at least 2 different players to compare.", too_many: "You can compare up to 4 players at once." };

export default async function ComparePage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const window = isWindowId(sp.window) ? sp.window : "season";
  const parsed = parseCompareKeys(sp.p);
  const back = <BackToList />;
  if ("error" in parsed) {
    return <main className="page"><h1>Compare</h1><p>{MESSAGES[parsed.error]} {back}</p></main>;
  }
  const { db, league, players, watched } = await loadLeagueContext();
  if (!league) return <main className="page"><h1>Compare</h1><p className="muted">The first sync hasn&apos;t finished yet. {back}</p></main>;

  const now = new Date();
  const c = buildCompare(
    { players, games: getGames(db, parsed.keys, league.startDate, yesterday(now)), modifiers: league.modifiers, categories: league.categories, now, seasonStart: league.startDate },
    parsed.keys, window,
  );
  const tab = (w: string) => `/compare?p=${parsed.keys.join(",")}&window=${w}`;

  return (
    <main className="page">
      <h1>Compare</h1>
      {c.unknown.length > 0 && <p className="banner">Not found in this league: {c.unknown.join(", ")}</p>}
      {c.columns.length < 2 ? (
        <p>Not enough players to compare. {back}</p>
      ) : (
        <>
          <div className="compare-heads">
            {c.columns.map((p, i) => (
              <div key={p.playerKey} className="compare-head">
                <Headshot url={p.headshotUrl} size={48} />
                <span>
                  <span className="swatch" style={{ background: seriesColor(i) }} />
                  <Link href={`/player/${p.playerKey}`}><b>{p.name}</b></Link>
                  {p.injuryStatus && <span className="badge">{p.injuryStatus}</span>}
                  <WatchStar playerKey={p.playerKey} name={p.name} initial={watched.has(p.playerKey)} />
                  <span className="muted" style={{ display: "block", fontSize: "0.8rem" }}>{p.nbaTeam} · {fmtPositions(p.positions)}</span>
                </span>
              </div>
            ))}
          </div>
          <TrendChart names={c.columns.map((p) => p.name)} trend={c.trend} range={c.range} />
          <WindowTable names={c.columns.map((p) => p.name)} rows={c.rows} />
          <nav className="filters" aria-label="Window">
            {WINDOWS.map((w) => (
              <a key={w} href={tab(w)} className={w === window ? "button" : "button secondary"} style={{ padding: "4px 10px" }}>{WINDOW_LABELS[w]}</a>
            ))}
          </nav>
          <CompareGrid columns={c.columns} rows={c.rows} windowLabel={WINDOW_LABELS[window]} />
          <p className="muted" style={{ fontSize: "0.85rem" }}>Highlighted: best in each row. For stats worth negative points (like turnovers), lowest is best. {back}</p>
        </>
      )}
    </main>
  );
}
