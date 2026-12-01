"use client";
import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Headshot } from "./Headshot.tsx";
import { WatchStar } from "./WatchStar.tsx";

export type TableColumn = { key: string; label: string; title?: string; stat?: boolean };
export type TableRow = {
  rank: number; playerKey: string; name: string; headshotUrl: string | null; watched: boolean; meta: string; injury: string | null;
  cells: Record<string, ReactNode>;
};

const MAX_COMPARE = 4;

/** The ranked players: a full table on wide screens, a ranked list on phones. Both share the up-to-4 compare picks.
 * Sorting links come from the server as `sortHref`. */
export function PlayerTable(props: {
  columns: TableColumn[]; rows: TableRow[]; sortHref: Record<string, string>; sort: string; dir: "asc" | "desc";
  window: string;
}) {
  const router = useRouter();
  const [picked, setPicked] = useState<string[]>([]);
  const [open, setOpen] = useState<string[]>([]);
  const toggle = (key: string) =>
    setPicked((p) => (p.includes(key) ? p.filter((k) => k !== key) : p.length < MAX_COMPARE ? [...p, key] : p));
  const toggleOpen = (key: string) => setOpen((o) => (o.includes(key) ? o.filter((k) => k !== key) : [...o, key]));
  const arrow = (key: string) => (props.sort === key ? (props.dir === "desc" ? " ▼" : " ▲") : "");

  // On phones the sorted stat is the row's headline number; sorting by name falls back to FP/G.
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
      disabled={!picked.includes(r.playerKey) && picked.length >= MAX_COMPARE}
      onChange={() => toggle(r.playerKey)}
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
        <a
          className="button"
          aria-disabled={picked.length < 2}
          href={picked.length >= 2 ? `/compare?p=${picked.join(",")}&window=${props.window}` : undefined}
          style={picked.length < 2 ? { opacity: 0.5, pointerEvents: "none" } : undefined}
        >
          Compare {picked.length > 0 ? `(${picked.length})` : ""}
        </a>
        <span className="muted" style={{ fontSize: "0.85rem" }}>Pick 2–4 players.</span>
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
                      <a href={`/player/${r.playerKey}`}>{r.name}</a>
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
                  <a href={`/player/${r.playerKey}`}>{r.name}</a>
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
    </>
  );
}
