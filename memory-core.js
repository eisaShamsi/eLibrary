import { memoryTerms, question, evidence } from "./semantic.js";
import { catalogKey } from "./script-search.js";
import { localDay } from "./reading-life.js";
export function schedule(card, correct, now = new Date()) {
  const step = correct ? Math.min((card.step || 0) + 1, 6) : 0;
  const next = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + [1, 1, 3, 7, 14, 30, 60][step],
    12,
  );
  return { ...card, step, due: localDay(next) };
}
export function search(entries, query, semantic) {
  const term = catalogKey(query);
  if (!term) return entries;
  const q = question(query, true);
  const hits = [];
  for (const r of entries) {
    const text = [r.title, r.author, r.quote, r.note, r.ref].join(" ");
    const direct = catalogKey(text).includes(term);
    const test = semantic && evidence(q);
    if (test) test.scan(text, "notes", 1);
    const result = test && test.result();
    if (direct || result)
      hits.push({ r, score: (direct ? 10000 : 0) + (result?.score || 0) });
  }
  return hits.sort((a, b) => b.score - a.score).map((h) => h.r);
}
export function network(entries) {
  const groups = new Map();
  for (const r of entries) {
    const add = (k, name) => {
      if (!groups.has(k)) groups.set(k, { name, items: [], books: new Set() });
      const g = groups.get(k);
      g.items.push(r);
      g.books.add(r.bookKey);
    };
    if (r.author) add("a:" + catalogKey(r.author), r.author);
    for (const [k, label] of memoryTerms(
      [r.quote, r.note].filter(Boolean).join(" "),
    ))
      add("t:" + k, label);
  }
  return [...groups.values()].sort(
    (a, b) => b.books.size - a.books.size || b.items.length - a.items.length,
  );
}
// Extract one source sentence without joining fragments or inventing claims.
export function extract(text, terms) {
  const matches = memoryTerms(terms);
  const parts = text
    .split(/(?<=[.!?؟。！？।])\s*|\n+/u)
    .filter((s) => s.trim())
    .slice(0, 100);
  let best = "",
    score = -1;
  for (const s of parts) {
    const keys = memoryTerms(s);
    let n = 0;
    for (const k of matches.keys()) if (keys.has(k)) n++;
    if (n > score) {
      best = s;
      score = n;
    }
  }
  return best.length > 300
    ? Array.from(best).slice(0, 300).join("") + "…"
    : best;
}
