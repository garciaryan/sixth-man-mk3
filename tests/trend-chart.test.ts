import { test } from "node:test";
import assert from "node:assert/strict";
import { chartLayout, nearestDot } from "../lib/view/trend-chart.ts";
import type { TrendPoint } from "../lib/view/compare.ts";

const size = { width: 640, height: 240, pad: 28 };
const range = { from: "2026-10-20", to: "2026-11-29" };
const pt = (date: string, fpts: number, rolling = fpts): TrendPoint => ({ date, fpts, rolling });

test("dates map across the range, first to last", () => {
  const l = chartLayout([[pt("2026-10-20", 10), pt("2026-11-29", 20)]], range, size);
  assert.equal(l.series[0].dots[0].x, size.pad);
  assert.equal(l.series[0].dots[1].x, size.width - size.pad);
});

test("the highest game sits at the top and zero has its own line", () => {
  const l = chartLayout([[pt("2026-10-20", 0), pt("2026-10-21", 50)]], range, size);
  assert.equal(Math.min(...l.series[0].dots.map((d) => d.y)), size.pad);
  assert.equal(l.zeroY, l.series[0].dots[0].y);
  assert.ok(l.yTicks.length >= 3);
});

test("negative games stay inside the plot", () => {
  const l = chartLayout([[pt("2026-10-20", -8), pt("2026-10-21", 30)]], range, size);
  const neg = l.series[0].dots[0];
  assert.ok(neg.y <= size.height - size.pad && neg.y > l.zeroY);
});

test("the line follows the rolling average, the dots follow each game", () => {
  const l = chartLayout([[pt("2026-10-20", 0, 10), pt("2026-11-29", 40, 10)]], range, size);
  assert.match(l.series[0].line, /^M[\d.]+,[\d.]+L[\d.]+,[\d.]+$/);
  const ys = l.series[0].line.slice(1).split("L").map((p) => Number(p.split(",")[1]));
  assert.equal(ys[0], ys[1]); // flat rolling line
  assert.notEqual(l.series[0].dots[0].y, l.series[0].dots[1].y);
});

test("no games or one game: no line, nothing NaN", () => {
  const l = chartLayout([[], [pt("2026-11-01", 12)]], range, size);
  assert.equal(l.series[0].line, "");
  assert.deepEqual(l.series[0].dots, []);
  assert.equal(l.series[1].line, "");
  assert.equal(l.series[1].dots.length, 1);
  assert.ok(!/NaN|null|Infinity/.test(JSON.stringify(l)));
});

test("all players without games still get a 0 to 10 scale", () => {
  const l = chartLayout([[], []], range, size);
  assert.deepEqual(l.yTicks.map((t) => t.label), ["0", "5", "10"]);
  assert.ok(!/NaN|null|Infinity/.test(JSON.stringify(l)));
});

test("a one-day range does not divide by zero", () => {
  const l = chartLayout([[pt("2026-10-20", 5)]], { from: "2026-10-20", to: "2026-10-20" }, size);
  assert.ok(!/NaN|null|Infinity/.test(JSON.stringify(l)));
});

test("weekly date ticks are labelled like 'Oct 20'", () => {
  const l = chartLayout([[]], range, size);
  assert.equal(l.xTicks[0].label, "Oct 20");
  assert.equal(l.xTicks[1].label, "Oct 27");
  assert.equal(l.xTicks[0].x, size.pad);
});

test("narrow charts space date ticks two weeks apart so labels don't collide", () => {
  const l = chartLayout([[]], range, { width: 320, height: 200, pad: 28 });
  assert.deepEqual(l.xTicks.map((t) => t.label), ["Oct 20", "Nov 3", "Nov 17"]);
  for (let i = 1; i < l.xTicks.length; i++) assert.ok(l.xTicks[i].x - l.xTicks[i - 1].x >= 56);
});

test("all-negative games still show zero on the scale", () => {
  const l = chartLayout([[pt("2026-10-20", -5), pt("2026-10-21", -1)]], range, size);
  assert.ok(l.zeroY >= size.pad && l.zeroY <= size.height - size.pad);
  assert.ok(l.yTicks.some((t) => t.label === "0"));
  assert.equal(l.zeroY, size.pad); // 0 is the top of the scale
});

test("tiny scores never repeat a y-axis label", () => {
  const l = chartLayout([[pt("2026-10-20", 0), pt("2026-10-21", 1.5)]], range, size);
  const labels = l.yTicks.map((t) => t.label);
  assert.equal(new Set(labels).size, labels.length);
});

test("a tap picks the nearest visible game, skipping hidden players", () => {
  const l = chartLayout([[pt("2026-10-20", 10)], [pt("2026-10-21", 10)]], range, size);
  const [a, b] = [l.series[0].dots[0], l.series[1].dots[0]];
  assert.deepEqual(nearestDot(l, new Set(), a.x + 1, a.y), { series: 0, date: "2026-10-20" });
  assert.deepEqual(nearestDot(l, new Set(), b.x, b.y + 3), { series: 1, date: "2026-10-21" });
  assert.deepEqual(nearestDot(l, new Set([1]), b.x, b.y), { series: 0, date: "2026-10-20" });
  assert.equal(nearestDot(l, new Set(), size.width - size.pad, size.pad), null); // nothing within reach
});
