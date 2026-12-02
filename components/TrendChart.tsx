"use client";
import { useEffect, useRef, useState } from "react";
import type { TrendPoint } from "@/lib/view/compare.ts";
import { chartLayout, nearestDot, seriesColor, type ChartDot } from "@/lib/view/trend-chart.ts";
import { fmt, fmtDate } from "@/lib/format.ts";

const PAD = 28;
/** Height for a given width: shorter on phones, so the chart keeps its proportions without shrinking the labels. */
const heightFor = (width: number) => (width < 500 ? 200 : 240);

/** Each player's 5-game rolling fantasy points across the season, with every game as a faint dot. Rendered on the
 * server; in the browser, hovering or tapping a dot shows that game and the legend hides or shows players. */
export function TrendChart({ names, trend, range }: { names: string[]; trend: TrendPoint[][]; range: { from: string; to: string } }) {
  const [hidden, setHidden] = useState<Set<number>>(new Set());
  const [picked, setActive] = useState<{ series: number; date: string } | null>(null);
  // The server lays out at 640 wide (scaled by the viewBox); in the browser the chart re-lays out at its real width.
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.max(240, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const size = { width, height: heightFor(width), pad: PAD };
  const layout = chartLayout(trend, range, size);
  const dot = picked && layout.series[picked.series].dots.find((d) => d.date === picked.date);
  const active: { series: number; dot: ChartDot } | null = picked && dot ? { series: picked.series, dot } : null;
  // One handler for the whole chart picks the nearest visible game, so crowded games stay tappable.
  const pick = (e: React.PointerEvent<SVGSVGElement> | React.MouseEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const scale = layout.width / box.width;
    const hit = nearestDot(layout, hidden, (e.clientX - box.left) * scale, (e.clientY - box.top) * scale);
    if (hit) setActive(hit);
  };
  const toggle = (i: number) => {
    setHidden((h) => {
      const next = new Set(h);
      if (!next.delete(i)) next.add(i);
      return next;
    });
    if (active?.series === i) setActive(null);
  };

  return (
    <section className="card trend" aria-label="Fantasy points trend">
      <div className="trend-legend">
        {names.map((name, i) => (
          <button key={i} type="button" aria-pressed={!hidden.has(i)} onClick={() => toggle(i)} className={hidden.has(i) ? "off" : ""}>
            <span className="swatch" style={{ background: seriesColor(i) }} />
            {name}
            {trend[i].length === 0 && <span className="muted"> · No games yet</span>}
          </button>
        ))}
      </div>
      <div className="trend-readout muted" aria-live="polite">
        {active
          ? <><b style={{ color: "var(--text)" }}>{names[active.series]}</b> · {fmtDate(active.dot.date)} · {fmt(active.dot.fpts)} FPTS · 5-game avg {fmt(active.dot.rolling)}</>
          : "5-game rolling FPTS · hover or tap a game"}
      </div>
      <div ref={wrap}>
      <svg viewBox={`0 0 ${layout.width} ${layout.height}`} width="100%" role="img" onPointerMove={pick} onClick={pick}
        aria-label={`Fantasy points per game, ${fmtDate(range.from)} to ${fmtDate(range.to)}`}>
        {layout.yTicks.map((t) => (
          <g key={t.label}>
            <line x1={PAD} x2={layout.width - PAD} y1={t.y} y2={t.y} className="trend-grid" />
            <text x={PAD - 6} y={t.y + 4} textAnchor="end" className="trend-tick">{t.label}</text>
          </g>
        ))}
        {layout.xTicks.map((t) => (
          <text key={t.label} x={t.x} y={layout.height - 8} textAnchor="middle" className="trend-tick">{t.label}</text>
        ))}
        <line x1={PAD} x2={layout.width - PAD} y1={layout.zeroY} y2={layout.zeroY} className="trend-zero" />
        {layout.series.map((s, i) => hidden.has(i) ? null : (
          <g key={i} style={{ color: seriesColor(i) }}>
            {s.dots.map((d) => <circle key={d.date} cx={d.x} cy={d.y} r={2.5} fill="currentColor" opacity={0.35} />)}
            {s.line && <path d={s.line} fill="none" stroke="currentColor" strokeWidth={2} strokeLinejoin="round" />}
          </g>
        ))}
        {active && <circle cx={active.dot.x} cy={active.dot.y} r={5} fill={seriesColor(active.series)} stroke="var(--surface)" strokeWidth={2} />}
      </svg>
      </div>
    </section>
  );
}
