"use client";
import { useState } from "react";

/** A player's Yahoo headshot, or an empty circle when there is none or it fails to load. Decorative: the name is
 * always beside it. */
export function Headshot({ url, size }: { url: string | null; size: number }) {
  const [broken, setBroken] = useState(false);
  const style = { width: size, height: size };
  if (!url || broken) return <span className="headshot" style={style} aria-hidden="true" />;
  return <img className="headshot" src={url} alt="" width={size} height={size} loading="lazy" style={style} onError={() => setBroken(true)} />;
}
