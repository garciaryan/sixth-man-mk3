"use client";
import { Headshot } from "./Headshot.tsx";

export type BenchPick = { playerKey: string; name: string; headshotUrl: string | null };

export const BENCH_SEATS = 4;

/** The compare bench: four seats docked at the bottom of the players list. Ticked players take a seat; with two or more
 * the Compare button opens them side by side. */
export function CompareBench({ picks, window, onRemove, onClear }: {
  picks: BenchPick[]; window: string; onRemove: (playerKey: string) => void; onClear: () => void;
}) {
  const ready = picks.length >= 2;
  const hint = picks.length === 0 ? "Pick 2–4 players to compare" : picks.length === 1 ? "Pick 1 more to compare" : null;
  const seats = Array.from({ length: BENCH_SEATS }, (_, i) => picks[i] ?? null);

  return (
    <>
      <div className="bench-spacer" aria-hidden="true" />
      <section className={`bench${picks.length ? " bench-active" : ""}`} aria-label="Compare players">
        <ol className="bench-seats">
          {seats.map((p, i) =>
            p ? (
              <li key={p.playerKey} className="bench-seat filled">
                <Headshot url={p.headshotUrl} size={32} />
                <span className="bench-name">{p.name}</span>
                <button type="button" className="bench-x" aria-label={`Take ${p.name} off the bench`} onClick={() => onRemove(p.playerKey)}>
                  ×
                </button>
              </li>
            ) : (
              <li key={`empty-${i}`} className="bench-seat" aria-label="Empty seat" />
            ),
          )}
        </ol>
        {hint && <p className="bench-hint" aria-live="polite">{hint}</p>}
        {picks.length > 0 && (
          <div className="bench-actions">
            <button type="button" className="bench-clear" onClick={onClear}>Clear</button>
            {ready && (
              <a className="button bench-go" href={`/compare?p=${picks.map((p) => p.playerKey).join(",")}&window=${window}`}>Compare</a>
            )}
          </div>
        )}
      </section>
    </>
  );
}
