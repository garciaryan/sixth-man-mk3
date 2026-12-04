"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Headshot } from "./Headshot.tsx";
import { WatchStar } from "./WatchStar.tsx";
import { BENCH_SEATS, CompareBench, type BenchPick } from "./CompareBench.tsx";

export type TableColumn = { key: string; label: string; title?: string; stat?: boolean };
export type TableRow = {
  rank: number; playerKey: string; name: string; headshotUrl: string | null; watched: boolean; meta: string; injury: string | null;
  cells: Record<string, ReactNode>;
};

const BENCH_KEY = "sixth.compare-bench";

/** The ranked players: a full table on wide screens, a ranked list on phones. Both share the up-to-4 compare picks.
 * Sorting links come from the server as `sortHref`. */
export function PlayerTable(props: {
  columns: TableColumn[]; rows: TableRow[]; sortHref: Record<string, string>; sort: string; dir: "asc" | "desc";
  window: string;
  /** The next page of a long list: where to load it, how many it adds, and how many are still hidden. */
  more: { href: string; count: number; left: number } | null;
}) {
  const router = useRouter();
  // Picks keep each player's name and photo, so they survive searching, filtering and (for this tab) switching lists.
  const [bench, setBench] = useState<BenchPick[]>([]);
  const loaded = useRef(false);
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(BENCH_KEY) ?? "[]");
      if (Array.isArray(saved)) setBench(saved.slice(0, BENCH_SEATS));
    } catch {}
    loaded.current = true;
  }, []);
  useEffect(() => {
    if (!loaded.current) return;
    try {
      sessionStorage.setItem(BENCH_KEY, JSON.stringify(bench));
    } catch {}
  }, [bench]);
  const picked = bench.map((p) => p.playerKey);
  const [open, setOpen] = useState<string[]>([]);
  const toggle = (r: TableRow) =>
    setBench((b) =>
      b.some((p) => p.playerKey === r.playerKey)
        ? b.filter((p) => p.playerKey !== r.playerKey)
        : b.length < BENCH_SEATS ? [...b, { playerKey: r.playerKey, name: r.name, headshotUrl: r.headshotUrl }] : b,
    );
  const toggleOpen = (key: string) => setOpen((o) => (o.includes(key) ? o.filter((k) => k !== key) : [...o, key]));
  const arrow = (key: string) => (props.sort === key ? (props.dir === "desc" ? " ▼" : " ▲") : "");

  // On phones the sorted stat is the row's headline number; sorting by name falls back to FPTS.
  const headKey = props.columns.some((c) => c.key === props.sort) ? props.sort : "fptsPerGame";
  const headCol = props.columns.find((c) => c.key === headKey);
  // Phones leave GP out, unless it is the sort and so the headline number.
  const listCols = props.columns.filter((c) => c.key !== "gp" && c.key !== headKey);
  let keyCols = listCols.filter((c) => !c.stat);
  // The % rostered trend rides along after % Rost on phones rather than taking its own slot.
  const trendInline = keyCols.some((c) => c.key === "pctOwned") && keyCols.some((c) => c.key === "pctDelta");
  if (trendInline) keyCols = keyCols.filter((c) => c.key !== "pctDelta");
  const statCols = listCols.filter((c) => c.stat);
  const pickBox = (r: TableRow) => (
    <input
      type="checkbox" aria-label={`Compare ${r.name}`} checked={picked.includes(r.playerKey)}
      disabled={!picked.includes(r.playerKey) && picked.length >= BENCH_SEATS}
      onChange={() => toggle(r)}
    />
  );

  function sortBy(key: string) {
    const next = new URLSearchParams(window.location.search);
    next.set("sort", key);
    next.set("dir", key === "name" ? "asc" : "desc");
    router.push(`/players?${next}`);
  }
  const dirText = props.sort === "name" ? (props.dir === "asc" ? "A to Z" : "Z to A") : props.dir === "desc" ? "Highest first" : "Lowest first";

  return (
    <>
      <div className="table-tools">
        <div className="list-sort">
          <label>Sort
            <select value={props.sort} onChange={(e) => sortBy(e.target.value)}>
              <option value="name">Player</option>
              {/* GP is left off phones; it stays listed only if a link already sorted by it, so the picker isn't wrong. */}
              {props.columns.filter((c) => c.key !== "gp" || props.sort === "gp").map((c) => (
                <option key={c.key} value={c.key}>{c.label}</option>
              ))}
            </select>
          </label>
          <a className="list-dir" href={props.sortHref[props.sort]} aria-label={`${dirText}. Reverse the order.`}>
            {props.dir === "desc" ? "▼" : "▲"} {dirText}
          </a>
        </div>
      </div>

      <div className="table-wrap player-table">
        <table>
          <thead>
            <tr>
              <th aria-label="Compare" />
              <th className="num">#</th>
              <th><a href={props.sortHref.name}>Player{arrow("name")}</a></th>
              {props.columns.map((c) => (
                <th key={c.key} className="num" title={c.title}>
                  <a href={props.sortHref[c.key]}>{c.label}{arrow(c.key)}</a>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {props.rows.map((r) => (
              <tr key={r.playerKey}>
                <td>{pickBox(r)}</td>
                <td className="num muted">{r.rank}</td>
                <td>
                  <div className="player-cell">
                    <WatchStar playerKey={r.playerKey} name={r.name} initial={r.watched} />
                    <Headshot url={r.headshotUrl} size={28} />
                    <div>
                      <Link href={`/player/${r.playerKey}`} prefetch={false}>{r.name}</Link>
                      {r.injury && <span className="badge">{r.injury}</span>}
                      <div className="muted" style={{ fontSize: "0.8rem" }}>{r.meta}</div>
                    </div>
                  </div>
                </td>
                {props.columns.map((c) => (
                  <td key={c.key} className="num">{r.cells[c.key]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {props.rows.length === 0 && <p className="muted" style={{ padding: 16 }}>No players match these filters.</p>}
      </div>

      <ol className="player-list">
        {props.rows.map((r) => {
          const isOpen = open.includes(r.playerKey);
          return (
            <li key={r.playerKey} className={`pl-row${picked.includes(r.playerKey) ? " picked" : ""}`}>
              <span className="pl-pick">{pickBox(r)}</span>
              <span className="pl-rank num">{r.rank}</span>
              <Headshot url={r.headshotUrl} size={36} />
              <div className="pl-id">
                <div className="pl-name">
                  <Link href={`/player/${r.playerKey}`} prefetch={false}>{r.name}</Link>
                  {r.injury && <span className="badge">{r.injury}</span>}
                  <WatchStar playerKey={r.playerKey} name={r.name} initial={r.watched} />
                </div>
                <div className="muted pl-meta">{r.meta}</div>
              </div>
              <div className="pl-head num" title={headCol?.title}>
                <span className="pl-head-val">{r.cells[headKey]}</span>
                <span className="pl-head-label">{headCol?.label}</span>
              </div>
              <dl className="pl-key">
                {keyCols.map((c) => (
                  <div key={c.key}>
                    <dt>{c.label}</dt>
                    <dd className="num">
                      {r.cells[c.key]}
                      {trendInline && c.key === "pctOwned" && <span className="pl-trend">{r.cells.pctDelta}</span>}
                    </dd>
                  </div>
                ))}
              </dl>
              <button
                type="button" className="pl-more" aria-expanded={isOpen} aria-controls={`pl-stats-${r.playerKey}`}
                aria-label={`${isOpen ? "Hide" : "Show"} ${r.name}'s stats`} onClick={() => toggleOpen(r.playerKey)}
              >
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                  <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              {isOpen && (
                <dl className="pl-stats" id={`pl-stats-${r.playerKey}`}>
                  {statCols.map((c) => (
                    <div key={c.key} title={c.title}><dt>{c.label}</dt><dd className="num">{r.cells[c.key]}</dd></div>
                  ))}
                </dl>
              )}
            </li>
          );
        })}
        {props.rows.length === 0 && <li className="muted pl-empty">No players match these filters.</li>}
      </ol>

      {props.more && (
        <p className="show-more">
          <Link className="button secondary" href={props.more.href} replace scroll={false} prefetch={false}>
            Show {props.more.count} more
          </Link>
          <span className="muted">{props.more.left} not shown</span>
        </p>
      )}

      <CompareBench picks={bench} window={props.window} onRemove={(key) => setBench((b) => b.filter((p) => p.playerKey !== key))}
        onClear={() => setBench([])} />
    </>
  );
}
