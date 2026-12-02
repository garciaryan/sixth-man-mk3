import type { CompareRow } from "@/lib/view/compare.ts";
import { fmt } from "@/lib/format.ts";
import { seriesColor } from "@/lib/view/trend-chart.ts";

const ORDER = ["Season", "Last 30", "Last 14", "Last 7"];

/** FPTS (fantasy points per game) for each window: one row per player, best per window highlighted. `rows` are the compare view's "fpts" rows. */
export function WindowTable({ names, rows }: { names: string[]; rows: CompareRow[] }) {
  const cols = ORDER.map((label) => rows.find((r) => r.group === "fpts" && r.label === label)).filter((r): r is CompareRow => !!r);
  return (
    <div className="table-wrap" style={{ margin: "12px 0" }}>
      <table>
        <thead>
          <tr>
            <th title="Fantasy points per game">FPTS</th>
            {cols.map((c) => <th key={c.label} className="num">{c.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {names.map((name, i) => (
            <tr key={i}>
              <td><span className="swatch" style={{ background: seriesColor(i) }} />{name}</td>
              {cols.map((c) => <td key={c.label} className={`num${c.best === i ? " best" : ""}`}>{fmt(c.values[i])}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
