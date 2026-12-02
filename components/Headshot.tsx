"use client";
import { useState } from "react";
import { getImageProps } from "next/image";
import { headshotSource } from "@/lib/headshot.ts";

/** Photos Yahoo crops from are 3:2 (3504 × 2336). Only used to pick how wide a copy to ask the optimizer for. */
const ORIGINAL_ASPECT = 1.5;

/** A player's Yahoo headshot, or an empty circle when there is none or it fails to load. Decorative: the name is
 * always beside it. Shows the same face area as Yahoo's 46 × 60 thumbnail, but from a sharp, resized copy of the
 * full-size original. */
export function Headshot({ url, size }: { url: string | null; size: number }) {
  const [broken, setBroken] = useState(false);
  const style = { width: size, height: size };
  if (!url || broken) return <span className="headshot" style={style} aria-hidden="true" />;

  const source = headshotSource(url);
  if (!source) {
    return <img className="headshot" src={url} alt="" width={size} height={size} loading="lazy" style={style} onError={() => setBroken(true)} />;
  }

  // The circle shows a square from the top of Yahoo's crop, as the thumbnail did with object-fit: cover at the top.
  const scale = size / source.crop.w;
  const height = Math.round((source.crop.y + source.crop.h) * scale);
  const { props } = getImageProps({
    src: source.original, alt: "", width: Math.round(height * ORIGINAL_ASPECT), height, quality: 80, loading: "lazy",
  });
  return (
    <span className="headshot headshot-crop" style={style} aria-hidden="true">
      <img
        {...props}
        alt=""
        onError={() => setBroken(true)}
        style={{ height, width: "auto", left: -Math.round(source.crop.x * scale), top: -Math.round(source.crop.y * scale) }}
      />
    </span>
  );
}
