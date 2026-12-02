// Number and date display. Pure.

export function fmt(n: number | null | undefined, digits = 1): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return "—";
  return n.toFixed(digits);
}

export function fmtDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

/** A weekly change in % rostered: "▲2" (up), "▼1" (down), "0" (flat), "—" (unknown). */
export function fmtTrend(delta: number | null): { text: string; dir: "up" | "down" | "flat" | null } {
  if (delta === null) return { text: "—", dir: null };
  const size = String(Math.round(Math.abs(delta) * 10) / 10);
  if (delta > 0) return { text: `▲${size}`, dir: "up" };
  if (delta < 0) return { text: `▼${size}`, dir: "down" };
  return { text: "0", dir: "flat" };
}

/** A player's positions for display: the real positions only. Yahoo's combined G and F slots are left out (the Position
 * filter still offers them, as PG or SG and SF or PF). */
export function fmtPositions(positions: string[]): string {
  return positions.filter((p) => p !== "G" && p !== "F").join(", ");
}
