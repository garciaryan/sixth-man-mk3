import Link from "next/link";
import { notFound } from "next/navigation";
import { getGames } from "@/lib/store.ts";
import { WINDOWS, WINDOW_LABELS, windowRange, yesterday } from "@/lib/dates.ts";
import { aggregate } from "@/lib/scoring.ts";
import { gameLogRows, playerOwner } from "@/lib/view/players.ts";
import { loadLeagueContext, scoringCategories } from "@/lib/view/league-data.ts";
import { fmt, fmtDate, fmtPositions } from "@/lib/format.ts";
import { Headshot } from "@/components/Headshot.tsx";
import { WatchStar } from "@/components/WatchStar.tsx";
import { BackToList } from "@/components/BackToList.tsx";

export const dynamic = "force-dynamic";

export default async function PlayerPage({ params }: { params: Promise<{ key: string }> }) {
  const key = decodeURIComponent((await params).key);
  const { db, league, players, teams, watched } = await loadLeagueContext();
  const player = players.find((p) => p.playerKey === key);
  if (!league || !player) notFound();

  const now = new Date();
  const games = getGames(db, [key], league.startDate, yesterday(now)).get(key) ?? [];
  const cats = scoringCategories(league);
  const owner = playerOwner(player, teams);

  return (
    <main className="page">
      <div className="player-cell" style={{ gap: 14, marginBottom: 12 }}>
        <Headshot url={player.headshotUrl} size={72} />
        <div>
          <h1 style={{ margin: 0 }}>
            {player.name}
            <WatchStar playerKey={player.playerKey} name={player.name} initial={watched.has(player.playerKey)} />
            {player.injuryStatus && <span className="badge">{player.injuryStatus}</span>}
          </h1>
          <p className="muted" style={{ margin: "4px 0 0" }}>
            {[player.uniformNumber && `#${player.uniformNumber}`, player.nbaTeam, fmtPositions(player.positions)].filter(Boolean).join(" · ")}
          </p>
          {owner && (
            <Link className="owner-line" href={`/players?owner=${encodeURIComponent(owner.teamKey)}`}>
              {owner.name}
            </Link>
          )}
        </div>
      </div>

      <div className="tiles">
        {WINDOWS.map((w) => {
          const a = aggregate(games, windowRange(w, now, league.startDate), league.modifiers);
          return (
            <div key={w} className="card">
              <div className="muted" style={{ fontSize: "0.8rem" }}>{WINDOW_LABELS[w]}</div>
              <div className="num" style={{ fontSize: "1.5rem", fontWeight: 700, textAlign: "left" }}>{fmt(a.fptsPerGame)}</div>
              <div className="muted" style={{ fontSize: "0.8rem" }}>FPTS · {a.gp} GP</div>
            </div>
          );
        })}
      </div>

      <h2>Game log</h2>
      {games.length === 0 ? (
        <p className="muted">No games played yet this season.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th className="num" title="Fantasy points in this game">FPTS</th>
                {cats.map((c) => <th key={c.statId} className="num" title={c.name}>{c.display}</th>)}
              </tr>
            </thead>
            <tbody>
              {gameLogRows(games, league.modifiers).map((g) => (
                <tr key={g.date}>
                  <td style={{ whiteSpace: "nowrap" }}>{fmtDate(g.date)}</td>
                  <td className="num"><strong>{fmt(g.fpts)}</strong></td>
                  {cats.map((c) => <td key={c.statId} className="num">{fmt(g.stats[c.statId] ?? 0, 0)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p><BackToList /></p>
    </main>
  );
}
