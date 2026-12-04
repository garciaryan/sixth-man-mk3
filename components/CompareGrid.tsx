import Link from "next/link";
import type { CompareRow } from "@/lib/view/compare.ts";
import type { Player } from "@/lib/yahoo/parse.ts";
import { fmt, fmtPositions } from "@/lib/format.ts";
import { seriesColor } from "@/lib/view/trend-chart.ts";

// FPTS by window (the "fpts" rows) is shown by WindowTable above the chart's details.
const GROUPS: { id: CompareRow["group"]; title: string; digits: number }[] = [
  { id: "stats", title: "Per game", digits: 1 },
  { id: "points", title: "Fantasy points per game, by stat", digits: 2 },
];

export function CompareGrid({ columns, rows, windowLabel }: { columns: Player[]; rows: CompareRow[]; windowLabel: string }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th />
            {columns.map((p, i) => (
              <th key={p.playerKey} className="num" style={{ verticalAlign: "bottom" }}>
                <span className="swatch" style={{ background: seriesColor(i) }} />
                <Link href={`/player/${p.playerKey}`} prefetch={false} style={{ color: "var(--text)", fontSize: "0.95rem" }}>{p.name}</Link>
                {p.injuryStatus && <span className="badge">{p.injuryStatus}</span>}
                <div className="muted" style={{ fontWeight: 400 }}>{p.nbaTeam} · {fmtPositions(p.positions)}</div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {GROUPS.map((g) => [
            <tr key={g.id}>
              <th colSpan={columns.length + 1} style={{ paddingTop: 16 }}>
                {g.title} · {windowLabel}
              </th>
            </tr>,
            ...rows.filter((r) => r.group === g.id).map((r) => (
              <tr key={`${g.id}-${r.label}`}>
                <td title={r.title}>{r.label}</td>
                {r.values.map((v, i) => <td key={i} className={`num${r.best === i && columns.length > 1 ? " best" : ""}`}>{fmt(v, g.digits)}</td>)}
              </tr>
            )),
          ])}
        </tbody>
      </table>
    </div>
  );
}
