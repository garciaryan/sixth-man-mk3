"use client";
import { useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";

type Option = { value: string; label: string };
type Range = { min?: number; max?: number };
export type RangeField = { key: string; label: string; title?: string };

const TYPING_DELAY_MS = 200;

/** The input names for a column's bounds. GP's minimum keeps its long-standing `minGp` so links and list defaults hold. */
const minName = (key: string) => (key === "gp" ? "minGp" : `min.${key}`);
const maxName = (key: string) => `max.${key}`;

/** How an active stat filter reads on its chip: "FPTS ≥ 40", "GP ≤ 10", "% Rost 20–60". */
function describe(label: string, min: number | undefined, max: number | undefined): string {
  if (min !== undefined && max !== undefined) return `${label} ${min}–${max}`;
  return min !== undefined ? `${label} ≥ ${min}` : `${label} ≤ ${max}`;
}

/** The Players filters. A dropdown applies at once; typed fields apply once typing pauses. Stat filters (a min and max on
 * any column) stay out of the way: chips show the ones in use, and the panel lists only those plus a picker to add
 * another. Without JavaScript the form still submits on Enter. */
export function PlayerFilters(props: {
  heading: ReactNode; summary: string; scoringNote: string;
  window: string; owner: string; pos: string; q: string; minGp: number; defaultMinGp: number; ranges: Record<string, Range>;
  windows: Option[]; owners: Option[]; positions: string[]; rangeFields: RangeField[]; sortFields: [string, string][];
}) {
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const focusNext = useRef<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [win, setWin] = useState(props.window);
  useEffect(() => setWin(props.window), [props.window]); // Back, or a link to another window
  const [added, setAdded] = useState<string[]>([]); // rows opened here that may not have a value yet

  // The bounds the URL holds, by column. GP's minimum only counts when it differs from the list's default.
  const bounds = new Map<string, Range>();
  for (const f of props.rangeFields) {
    const r = { ...props.ranges[f.key] };
    if (f.key === "gp") r.min = props.minGp !== props.defaultMinGp ? props.minGp : r.min;
    if (r.min !== undefined || r.max !== undefined) bounds.set(f.key, r);
  }
  const rows = props.rangeFields.filter((f) => bounds.has(f.key) || added.includes(f.key));
  const addable = props.rangeFields.filter((f) => !rows.includes(f));

  // What each typed field holds according to the URL.
  const typed: Record<string, string> = { q: props.q };
  for (const f of props.rangeFields) {
    const r = props.ranges[f.key] ?? {};
    typed[minName(f.key)] = f.key === "gp" ? String(props.minGp) : r.min === undefined ? "" : String(r.min);
    typed[maxName(f.key)] = r.max === undefined ? "" : String(r.max);
  }
  const typedKey = JSON.stringify(typed);

  useEffect(() => () => clearTimeout(timer.current), []);
  // Typed fields follow the URL when it changes elsewhere (a drawer link, Back, a removed chip), but never under someone's
  // fingers.
  useEffect(() => {
    for (const [name, value] of Object.entries(JSON.parse(typedKey) as Record<string, string>)) {
      const el = form.current?.elements.namedItem(name);
      if (el instanceof HTMLInputElement && el !== document.activeElement && el.value !== value) el.value = value;
    }
  }, [typedKey]);
  // A row just added from the picker gets the cursor.
  useEffect(() => {
    if (!focusNext.current) return;
    const el = form.current?.elements.namedItem(minName(focusNext.current));
    if (el instanceof HTMLInputElement) el.focus();
    focusNext.current = null;
  });

  /** Push the form into the URL. `drop` names fields to remove outright (a removed row's inputs are already gone). */
  function apply(drop: string[] = []) {
    clearTimeout(timer.current);
    if (!form.current) return;
    const next = new URLSearchParams(window.location.search);
    for (const [name, value] of new FormData(form.current)) {
      if (typeof value !== "string") continue;
      if (value.trim() === "") next.delete(name);
      else next.set(name, value.trim());
    }
    for (const name of drop) next.delete(name);
    next.delete("show"); // a changed filter starts back at the first page of the list
    if (next.toString() === new URLSearchParams(window.location.search).toString()) return;
    startTransition(() => router.replace(`/players?${next}`, { scroll: false }));
  }
  const applySoon = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => apply(), TYPING_DELAY_MS);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    apply();
  };
  function addRow(key: string) {
    if (!key) return;
    focusNext.current = key;
    setAdded((a) => [...a, key]);
  }
  function removeRows(keys: string[]) {
    setAdded((a) => a.filter((k) => !keys.includes(k)));
    apply(keys.flatMap((k) => [minName(k), maxName(k)]));
  }

  return (
    <form ref={form} className="players-head" method="get" onSubmit={submit} aria-busy={pending} data-pending={pending || undefined}>
      <div className="ph-title">
        {props.heading}
        <p className="ph-summary" title={props.scoringNote}>{props.summary}</p>
      </div>

      <fieldset className="ph-window">
        <legend className="visually-hidden">Stats from</legend>
        {props.windows.map((o) => (
          <label key={o.value} className="ph-seg">
            <input type="radio" name="window" value={o.value} checked={win === o.value}
              onChange={() => { setWin(o.value); apply(); }} />
            <span>{o.label}</span>
          </label>
        ))}
      </fieldset>

      <div className="ph-tools">
        <label className="ph-search">
          <span className="visually-hidden">Search players</span>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <circle cx="11" cy="11" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" />
            <path d="M16 16l4.5 4.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
          <input name="q" type="search" defaultValue={props.q} placeholder="Search players" autoComplete="off" spellCheck={false}
            onChange={applySoon} />
        </label>
        <label className="ph-pick">
          <span>Owner</span>
          <select name="owner" defaultValue={props.owner} onChange={() => apply()}>
            {props.owners.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </label>
        <label className="ph-pick">
          <span>Position</span>
          <select name="pos" defaultValue={props.pos} onChange={() => apply()}>
            <option value="">Any</option>
            {props.positions.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>

      <div className="stat-filters">
        <button type="button" className="stat-toggle" aria-expanded={open} aria-controls="stat-filter-panel" onClick={() => setOpen((o) => !o)}>
          Stat filters
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
            <path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
        {!open && [...bounds].map(([key, r]) => {
          const f = props.rangeFields.find((c) => c.key === key)!;
          return (
            <span key={key} className="stat-chip">
              <button type="button" className="stat-chip-edit" onClick={() => setOpen(true)} title="Edit stat filters">
                {describe(f.label, r.min, r.max)}
              </button>
              <button type="button" className="stat-chip-x" aria-label={`Remove the ${f.label} filter`} onClick={() => removeRows([key])}>×</button>
            </span>
          );
        })}
      </div>

      </div>

      <fieldset id="stat-filter-panel" className="stat-panel" hidden={!open}>
        <legend className="visually-hidden">Stat filters</legend>
        {rows.map((f) => (
          <div key={f.key} className="stat-row">
            <span className="stat-row-label" title={f.title}>{f.label}</span>
            <input name={minName(f.key)} type="number" step="any" placeholder="Min" aria-label={`Minimum ${f.label}`}
              min={f.key === "gp" ? 0 : undefined} defaultValue={typed[minName(f.key)]} onChange={applySoon} />
            <span className="muted" aria-hidden="true">to</span>
            <input name={maxName(f.key)} type="number" step="any" placeholder="Max" aria-label={`Maximum ${f.label}`}
              defaultValue={typed[maxName(f.key)]} onChange={applySoon} />
            <button type="button" className="stat-row-x" aria-label={`Remove the ${f.label} filter`} onClick={() => removeRows([f.key])}>×</button>
          </div>
        ))}
        <div className="stat-panel-foot">
          {addable.length > 0 && (
            <select className="stat-add" value="" aria-label="Add a stat filter" onChange={(e) => addRow(e.target.value)}>
              <option value="">Add a filter…</option>
              {addable.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
            </select>
          )}
          {rows.length > 0 && (
            <button type="button" className="stat-clear" onClick={() => removeRows(rows.map((f) => f.key))}>Remove all</button>
          )}
          <span className="muted stat-note">Category stats are per game.</span>
        </div>
      </fieldset>

      {props.sortFields.map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      {/* Lets Enter submit the form; filters apply on their own, so it isn't shown. */}
      <button type="submit" className="visually-hidden" tabIndex={-1}>Apply filters</button>
    </form>
  );
}
