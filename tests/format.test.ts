import { test } from "node:test";
import assert from "node:assert/strict";
import { fmtPositions, fmtTrend } from "../lib/format.ts";

test("trend shows direction and size, coloured only when it moved", () => {
  assert.deepEqual(fmtTrend(2), { text: "▲2", dir: "up" });
  assert.deepEqual(fmtTrend(-1), { text: "▼1", dir: "down" });
  assert.deepEqual(fmtTrend(0), { text: "0", dir: "flat" });
  assert.deepEqual(fmtTrend(0.5), { text: "▲0.5", dir: "up" });
  assert.deepEqual(fmtTrend(null), { text: "—", dir: null });
});

test("positions never show the combined G and F slots", () => {
  assert.equal(fmtPositions(["PG", "SG", "G"]), "PG, SG");
  assert.equal(fmtPositions(["SG", "G", "SF", "F"]), "SG, SF");
  assert.equal(fmtPositions(["PF", "F", "C"]), "PF, C");
  assert.equal(fmtPositions(["C"]), "C");
  assert.equal(fmtPositions([]), "");
});
