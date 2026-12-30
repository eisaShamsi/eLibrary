import { catalogKey, westernDigits } from "./script-search.js";
import { isbnKey } from "./growth-match.js";
export function codeKey(value) {
  const raw = westernDigits(String(value ?? ""))
    .replace(/[\s-]/g, "")
    .toUpperCase();
  return isbnKey(raw) || raw;
}
export function photoMatches(books, text) {
  const normalized = " " + catalogKey(text) + " ";
  const numbers = new Set(
    [...westernDigits(text).matchAll(/(?:97[89][- ]?)?(?:\d[- ]?){9}[\dX]\b/gi)]
      .map((m) => isbnKey(m[0]))
      .filter(Boolean),
  );
  return books.filter((b) => {
    if (
      b.isbn &&
      numbers.size &&
      numbers.has(isbnKey(westernDigits(String(b.isbn))))
    )
      return true;
    const title = catalogKey(b.title);
    if (title.length < 2) return false;
    if (
      normalized.includes(" " + title + " ") ||
      (/[\p{Script=Han}\p{Script=Thai}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(
        title,
      ) &&
        normalized.includes(title))
    )
      return true;
    const words = [...new Set(title.split(" ").filter((w) => w.length >= 3))];
    return (
      words.length >= 4 &&
      words.filter((w) => normalized.includes(" " + w + " ")).length >=
        words.length * 0.8
    );
  });
}
export function expected(b, scope) {
  return !scope || b.location === scope;
}
export function auditRows(pool, scope, marks) {
  return pool
    .filter((b) => expected(b, scope) || marks.has(b.syncId))
    .map((b) => ({
      uid: b.syncId,
      title: b.title,
      author: b.author,
      location: b.location || "",
      rev: b.rev,
      state: marks.get(b.syncId) || "unchecked",
    }));
}
export function resumeMarks(saved, pool) {
  const current = new Map(pool.map((b) => [b.syncId, b]));
  const marks = new Map();
  let changed = 0;
  for (const row of saved.rows) {
    const b = current.get(row.uid);
    if (
      !b ||
      b.rev !== row.rev ||
      (b.location || "") !== row.location ||
      b.title !== row.title
    ) {
      changed++;
      continue;
    }
    if (row.state !== "unchecked") marks.set(row.uid, row.state);
  }
  return { marks, changed };
}
export function dueDay(date, days) {
  if (!days) return "";
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()]
    .map((n) => String(n).padStart(2, "0"))
    .join("-");
}
