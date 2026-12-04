import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  images: {
    // Only Yahoo's full-size player photos (and its no-photo silhouette) go through the optimizer: Yahoo's own headshot
    // thumbnails are 46 × 60 and look soft, so the app resizes the originals instead (see lib/headshot.ts).
    remotePatterns: [
      { protocol: "https", hostname: "s.yimg.com", pathname: "/xe/i/us/sp/v/nba_cutout/**" },
      { protocol: "https", hostname: "s.yimg.com", pathname: "/dh/ap/default/**" },
    ],
    minimumCacheTTL: 60 * 60 * 24 * 30, // a player's photo rarely changes; resize each one once a month at most
    qualities: [80], // the one quality Headshot asks for; Next 16 refuses any quality not listed
  },
};

export default nextConfig;
