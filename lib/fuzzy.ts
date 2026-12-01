// Forgiving player-name search. Pure.

/** Lower case, accents and punctuation gone: "Şengün" → "sengun", "De'Aaron" → "deaaron". Hyphens become spaces. */
function normalize(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/[-_]/g, " ").replace(/[^\p{L}\p{N} ]/gu, "");
}

/** How many typos a typed word of this length may have: none for short words, so "lux" doesn't find Luka. */
function allowedTypos(len: number): number {
  return len < 4 ? 0 : len < 7 ? 1 : 2;
}

/** The fewest edits (insert, delete, substitute, or swap two neighbours) turning `word` into the start of `target`. */
function prefixDistance(word: string, target: string): number {
  const rows: number[][] = [];
  for (let i = 0; i <= word.length; i++) {
    rows.push([i]);
    for (let j = 1; j <= target.length; j++) {
      if (i === 0) { rows[0][j] = j; continue; }
      const cost = word[i - 1] === target[j - 1] ? 0 : 1;
      let d = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && word[i - 1] === target[j - 2] && word[i - 2] === target[j - 1]) d = Math.min(d, rows[i - 2][j - 2] + 1);
      rows[i][j] = d;
    }
  }
  return Math.min(...rows[word.length]);
}

/** Does a player's name match what was typed? Every typed word has to fit some part of the name (its start, allowing
 * typos) or the name's initials; or the whole query appears somewhere in the name. */
export function nameMatches(name: string, query: string): boolean {
  const q = normalize(query).trim();
  if (!q) return true;
  const full = normalize(name);
  const parts = full.split(/\s+/).filter(Boolean);
  const compact = parts.join("");
  if (compact.includes(q.replace(/\s+/g, ""))) return true;
  const initials = parts.map((p) => p[0]).join("");
  return q.split(/\s+/).every((word) =>
    word === initials ||
    parts.some((part) => part.startsWith(word) || prefixDistance(word, part) <= allowedTypos(word.length)),
  );
}
