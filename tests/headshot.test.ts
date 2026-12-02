import { test } from "node:test";
import assert from "node:assert/strict";
import { headshotSource } from "../lib/headshot.ts";

// A real headshot URL from the league: Yahoo's resizer asking for a 46 × 60 thumbnail of a 3504 × 2336 original.
const LEBRON =
  "https://s.yimg.com/iu/api/res/1.2/4FkD8iJO6zI0zgkZl.6xMA--~C/YXBwaWQ9eXNwb3J0cztjaD0yMzM2O2NyPTE7Y3c9MTc5MDtkeD04NTc7ZHk9MDtmaT11bGNyb3A7aD02MDtxPTEwMDt3PTQ2/https://s.yimg.com/xe/i/us/sp/v/nba_cutout/players_l/10082026/3704.1.png";

test("a resizer URL gives the full-size original and the face area Yahoo crops", () => {
  assert.deepEqual(headshotSource(LEBRON), {
    original: "https://s.yimg.com/xe/i/us/sp/v/nba_cutout/players_l/10082026/3704.1.png",
    crop: { x: 857, y: 0, w: 1790, h: 2336 },
  });
});

test("anything else has no original to use", () => {
  assert.equal(headshotSource(null), null);
  assert.equal(headshotSource("https://example.com/p.png"), null);
  assert.equal(headshotSource("https://s.yimg.com/iu/api/res/1.2/sig--~C/!!!notbase64!!!/https://s.yimg.com/xe/a.png"), null);
  // A crop with a missing or zero width can't be scaled.
  const noWidth = Buffer.from("appid=ysports;ch=200;dx=74;dy=0;fi=ulcrop").toString("base64");
  assert.equal(headshotSource(`https://s.yimg.com/iu/api/res/1.2/sig--~C/${noWidth}/https://s.yimg.com/xe/a.png`), null);
});

test("only originals on Yahoo's image host are used", () => {
  const params = Buffer.from("ch=2336;cw=1790;dx=857;dy=0").toString("base64");
  assert.equal(headshotSource(`https://s.yimg.com/iu/api/res/1.2/sig--~C/${params}/https://evil.example/x.png`), null);
});
