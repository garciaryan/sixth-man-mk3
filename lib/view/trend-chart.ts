// Geometry for the compare trend chart: SVG coordinates for each player's games and rolling line, plus axis ticks. Pure.
import { addDays } from "../dates.ts";
import { fmtDate } from "../format.ts";
import type { TrendPoint } from "./compare.ts";

export type ChartDot = { x: number; y: number; date: string; fpts: number; rolling: number };
export type ChartSeries = { line: string; dots: ChartDot[] };
export type ChartLayout = {
  width: number; height: number; series: ChartSeries[];
  xTicks: { x: number; label: string }[]; yTicks: { y: number; label: string }[]; zeroY: number;
};

/** The CSS colour token for the i-th compared player (defined in app/globals.css for both themes). */
export const seriesColor = (i: number) => `var(--series-${i + 1})`;

const DAY_MS = 86_400_000;
const dayIndex = (date: string, from: string) => Math.round((Date.parse(`${date}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / DAY_MS);
const r1 = (v: number) => Math.round(v * 10) / 10;
const MIN_TICK_GAP = 56; // px between date labels, enough for "Nov 10"

/** The smallest 1, 2 or 5 × 10^k at least `raw`. */
function niceStep(raw: number): number {
  const mag = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
}

/** Lines plot the rolling average; dots plot each game. y spans min(0, lowest game) to the highest game. */
export function chartLayout(
  trend: TrendPoint[][], range: { from: string; to: string }, size: { width: number; height: number; pad: number },
): ChartLayout {
  const { width, height, pad } = size;
  const days = Math.max(1, dayIndex(range.to, range.from));
  const all = trend.flat().map((p) => p.fpts);
  const lo = Math.min(0, ...all);
  const top = Math.max(0, ...all);
  const hi = top > lo ? top : lo + 10;
  const x = (date: string) => r1(pad + (dayIndex(date, range.from) / days) * (width - 2 * pad));
  const y = (v: number) => r1(pad + ((hi - v) / (hi - lo)) * (height - 2 * pad));

  const series = trend.map((points) => {
    const dots = points.map((p) => ({ x: x(p.date), y: y(p.fpts), date: p.date, fpts: p.fpts, rolling: p.rolling }));
    const line = points.length < 2 ? "" : points.map((p, i) => `${i ? "L" : "M"}${x(p.date)},${y(p.rolling)}`).join("");
    return { line, dots };
  });

  const step = Math.max(1, niceStep((hi - lo) / 4)); // whole-point ticks, so labels never repeat
  const yTicks: ChartLayout["yTicks"] = [];
  for (let v = Math.ceil(lo / step) * step; v <= hi + 1e-9; v += step) yTicks.push({ y: y(v), label: String(Math.round(v)) });

  const xTicks: ChartLayout["xTicks"] = [];
  const weeks = Math.max(1, Math.ceil(MIN_TICK_GAP / ((7 * (width - 2 * pad)) / days)));
  for (let d = 0; d <= days; d += 7 * weeks) {
    const date = addDays(range.from, d);
    xTicks.push({ x: x(date), label: fmtDate(date) });
  }
  return { width, height, series, xTicks, yTicks, zeroY: y(0) };
}

const TAP_RADIUS = 16; // px: how far from a game a tap may land and still pick it

/** The visible game closest to (x, y) in chart coordinates, within TAP_RADIUS; one handler for the whole chart, so
 * crowded late-season games stay tappable. */
export function nearestDot(layout: ChartLayout, hidden: Set<number>, x: number, y: number): { series: number; date: string } | null {
  let best: { series: number; date: string } | null = null;
  let bestDist = TAP_RADIUS ** 2;
  layout.series.forEach((s, i) => {
    if (hidden.has(i)) return;
    for (const d of s.dots) {
      const dist = (d.x - x) ** 2 + (d.y - y) ** 2;
      if (dist <= bestDist) [best, bestDist] = [{ series: i, date: d.date }, dist];
    }
  });
  return best;
}
