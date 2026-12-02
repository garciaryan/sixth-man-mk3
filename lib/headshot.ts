// Yahoo's headshot URLs, unpacked. Pure; runs in the browser too.
//
// Yahoo sends each headshot through its signed image resizer as a 46 × 60 thumbnail, which looks soft on screen. The
// URL also holds the full-size original and the face area the resizer crops, so the app can show that same area from
// a properly sized copy of the original instead.

export type HeadshotSource = { original: string; crop: { x: number; y: number; w: number; h: number } };

const RESIZER = /^https:\/\/s\.yimg\.com\/iu\/api\/res\/1\.2\/[^/]+\/(.+?)\/(https:\/\/s\.yimg\.com\/.+)$/;

/** The original photo and its face area, or null when the URL isn't Yahoo's resizer (use it as it is). */
export function headshotSource(url: string | null): HeadshotSource | null {
  const m = RESIZER.exec(url ?? "");
  if (!m) return null;
  let params: Record<string, string>;
  try {
    const text = atob(m[1].replace(/-/g, "+").replace(/_/g, "/"));
    params = Object.fromEntries(text.split(";").map((kv) => kv.split("=") as [string, string]));
  } catch {
    return null;
  }
  const n = (k: string) => Number(params[k] ?? "0");
  const crop = { x: n("dx"), y: n("dy"), w: n("cw"), h: n("ch") };
  if (![crop.x, crop.y, crop.w, crop.h].every(Number.isFinite) || crop.w <= 0 || crop.h <= 0) return null;
  return { original: m[2], crop };
}
