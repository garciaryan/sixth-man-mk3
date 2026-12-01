import { test } from "node:test";
import assert from "node:assert/strict";
import { nameMatches } from "../lib/fuzzy.ts";

test("an empty query matches everyone", () => {
  assert.equal(nameMatches("Nikola Jokić", ""), true);
  assert.equal(nameMatches("Nikola Jokić", "   "), true);
});

test("ignores case, accents and punctuation", () => {
  assert.equal(nameMatches("Nikola Jokić", "JOKIC"), true);
  assert.equal(nameMatches("Alperen Şengün", "sengun"), true);
  assert.equal(nameMatches("Shai Gilgeous-Alexander", "gilgeous alexander"), true);
  assert.equal(nameMatches("Karl-Anthony Towns", "karlanthony"), true);
  assert.equal(nameMatches("De'Aaron Fox", "deaaron"), true);
});

test("matches the start of any name part, in any order", () => {
  assert.equal(nameMatches("Victor Wembanyama", "wemb"), true);
  assert.equal(nameMatches("Victor Wembanyama", "wemb vic"), true);
  assert.equal(nameMatches("Victor Wembanyama", "wemb luka"), false);
});

test("still finds substrings of the full name", () => {
  assert.equal(nameMatches("Giannis Antetokounmpo", "kounmpo"), true);
});

test("forgives typos, more of them in longer words", () => {
  assert.equal(nameMatches("Nikola Jokić", "jokc"), true); // dropped letter
  assert.equal(nameMatches("Victor Wembanyama", "wembanyma"), true);
  assert.equal(nameMatches("Victor Wembanyama", "wenbanyana"), true); // two slips in a long word
  assert.equal(nameMatches("Giannis Antetokounmpo", "antetokoumpo"), true);
  assert.equal(nameMatches("Luka Dončić", "dnocic"), true); // swapped letters
  assert.equal(nameMatches("Luka Dončić", "lbj"), false);
});

test("short words must be exact so results stay tight", () => {
  assert.equal(nameMatches("Luka Dončić", "lux"), false);
  assert.equal(nameMatches("Luka Dončić", "luk"), true);
});

test("matches initials", () => {
  assert.equal(nameMatches("Shai Gilgeous-Alexander", "sga"), true);
  assert.equal(nameMatches("Karl-Anthony Towns", "KAT"), true);
  assert.equal(nameMatches("Anthony Davis", "ad"), true);
  assert.equal(nameMatches("Anthony Edwards", "ad"), false);
});
