// Loading placeholders shaped like the pages they stand in for. They stay invisible for the first moment, so a quick load
// never flashes; after that a single highlight rolls down the rows, top to bottom, the way the ranked list fills in.
import type { CSSProperties, ReactNode } from "react";

type BoneProps = { w?: number | string; h?: number; round?: boolean; pill?: boolean; style?: CSSProperties; className?: string };

/** One grey shape. `--i` (from the row) staggers its highlight. */
export function Bone({ w = "100%", h = 12, round, pill, style, className }: BoneProps) {
  const radius = round ? "50%" : pill ? 999 : Math.min(6, h / 2);
  return <span className={`bone${className ? ` ${className}` : ""}`} style={{ width: w, height: h, borderRadius: radius, ...style }} />;
}

function Frame({ label, children }: { label: string; children: ReactNode }) {
  return (
    <main className="page skeleton" role="status" aria-live="polite">
      <span className="visually-hidden">{label}</span>
      <div aria-hidden="true">{children}</div>
    </main>
  );
}

const row = (i: number) => ({ "--i": i }) as CSSProperties;

// Name widths vary row to row so the list reads as names, not a grid of equal bars.
const NAME_W = [132, 104, 150, 118, 96, 140, 122, 110, 146, 100, 128, 114];
const STAT_COLS = 9;
const ROWS = 12;

export function PlayersSkeleton() {
  return (
    <Frame label="Loading players">
      <div className="players-head">
        <div className="ph-title">
          <Bone w={210} h={30} style={row(0)} />
          <Bone w={250} h={13} style={{ ...row(0), marginTop: 10 }} />
        </div>
        <div className="ph-window sk-window">
          {[0, 1, 2, 3].map((s) => <Bone key={s} w={s === 0 ? 72 : 52} h={32} pill style={row(0)} />)}
        </div>
        <div className="ph-tools">
          <Bone className="sk-search" h={42} style={{ ...row(1), borderRadius: 10 }} />
          <Bone w={150} h={34} pill style={row(1)} />
          <Bone w={120} h={34} pill style={row(1)} />
        </div>
      </div>

      <div className="table-wrap sk-table">
        <div className="sk-trow sk-thead">
          <span />
          <Bone w={12} h={10} style={row(2)} />
          <Bone w={48} h={10} style={row(2)} />
          {Array.from({ length: STAT_COLS }, (_, c) => <Bone key={c} w={30} h={10} className="sk-num" style={row(2)} />)}
        </div>
        {NAME_W.map((nw, r) => (
          <div key={r} className="sk-trow">
            <Bone w={16} h={16} style={{ ...row(r + 3), borderRadius: 4 }} />
            <Bone w={14} h={11} style={row(r + 3)} />
            <span className="sk-player">
              <Bone w={28} h={28} round style={row(r + 3)} />
              <span className="sk-lines">
                <Bone w={nw} h={12} style={row(r + 3)} />
                <Bone w={70} h={10} style={row(r + 3)} />
              </span>
            </span>
            {Array.from({ length: STAT_COLS }, (_, c) => <Bone key={c} w={c === 1 ? 34 : 26} h={12} className="sk-num" style={row(r + 3)} />)}
          </div>
        ))}
      </div>

      <ol className="sk-list">
        {NAME_W.slice(0, ROWS - 2).map((nw, r) => (
          <li key={r} className="sk-lrow">
            <Bone w={18} h={18} style={{ ...row(r + 3), borderRadius: 4 }} />
            <Bone w={36} h={36} round style={row(r + 3)} />
            <span className="sk-lines">
              <Bone w={nw} h={13} style={row(r + 3)} />
              <Bone w={84} h={10} style={row(r + 3)} />
              <Bone w={150} h={10} style={{ ...row(r + 3), marginTop: 4 }} />
            </span>
            <span className="sk-head">
              <Bone w={40} h={20} style={row(r + 3)} />
              <Bone w={28} h={9} style={row(r + 3)} />
            </span>
          </li>
        ))}
      </ol>
    </Frame>
  );
}

export function PlayerSkeleton() {
  return (
    <Frame label="Loading player">
      <div className="player-cell" style={{ gap: 14, marginBottom: 12 }}>
        <Bone w={72} h={72} round style={row(0)} />
        <span className="sk-lines">
          <Bone w={200} h={24} style={row(0)} />
          <Bone w={130} h={12} style={{ ...row(0), marginTop: 4 }} />
          <Bone w={110} h={13} style={{ ...row(0), marginTop: 6 }} />
        </span>
      </div>
      <div className="tiles">
        {[0, 1, 2, 3].map((t) => (
          <div key={t} className="card sk-lines">
            <Bone w={52} h={10} style={row(1)} />
            <Bone w={64} h={26} style={{ ...row(1), margin: "6px 0" }} />
            <Bone w={80} h={10} style={row(1)} />
          </div>
        ))}
      </div>
      <h2><Bone w={92} h={16} style={row(2)} /></h2>
      <div className="table-wrap sk-table">
        {Array.from({ length: 10 }, (_, r) => (
          <div key={r} className="sk-trow sk-log">
            <Bone w={52} h={12} style={row(r + 3)} />
            {Array.from({ length: STAT_COLS }, (_, c) => <Bone key={c} w={c === 0 ? 34 : 22} h={12} className="sk-num" style={row(r + 3)} />)}
          </div>
        ))}
      </div>
    </Frame>
  );
}

export function CompareSkeleton() {
  return (
    <Frame label="Loading comparison">
      <h1><Bone w={120} h={26} style={row(0)} /></h1>
      <div className="compare-heads">
        {[0, 1].map((p) => (
          <div key={p} className="compare-head">
            <Bone w={48} h={48} round style={row(1)} />
            <span className="sk-lines">
              <Bone w={p ? 110 : 130} h={13} style={row(1)} />
              <Bone w={80} h={10} style={row(1)} />
            </span>
          </div>
        ))}
      </div>
      <div className="card trend">
        <Bone w={170} h={22} pill style={{ ...row(2), marginBottom: 12 }} />
        <Bone h={220} style={{ ...row(3), borderRadius: 8 }} />
      </div>
      <div className="table-wrap sk-table" style={{ marginTop: 12 }}>
        {Array.from({ length: 8 }, (_, r) => (
          <div key={r} className="sk-trow sk-cmp">
            <Bone w={r % 3 ? 60 : 80} h={12} style={row(r + 4)} />
            <Bone w={36} h={12} className="sk-num" style={row(r + 4)} />
            <Bone w={36} h={12} className="sk-num" style={row(r + 4)} />
          </div>
        ))}
      </div>
    </Frame>
  );
}
