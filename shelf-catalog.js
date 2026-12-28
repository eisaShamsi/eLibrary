import { catalogKey, westernDigits } from "./script-search.js";
import { isbnKey } from "./growth-match.js";

// Keep comparison keys separate from the visible text and identifiers.
export function isbnOf(s) {
  const digits = westernDigits(String(s ?? ""))
    .normalize("NFKC")
    .replace(/^\s*(?:ISBN(?:-1[03])?|ردمك)\s*[:：]?\s*/i, "")
    .replace(/[\s‐‑–-]/g, "")
    .toUpperCase();
  return /^[0-9]{9}[0-9X]$|^97[89][0-9]{10}$/.test(digits)
    ? isbnKey(digits)
    : "";
}
const key = (s) => catalogKey(s).replace(/[^\p{L}\p{N}\p{M}]/gu, "");
function similarity(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  if (Math.min(a.length, b.length) < 4) return 0;
  if (Math.min(a.length, b.length) / Math.max(a.length, b.length) < 0.5)
    return 0;
  // Multiset bigrams work without word boundaries, including CJK titles.
  const pairs = new Map();
  for (let i = 1; i < a.length; i++) {
    const pair = a.slice(i - 1, i + 1);
    pairs.set(pair, (pairs.get(pair) || 0) + 1);
  }
  let matches = 0;
  for (let i = 1; i < b.length; i++) {
    const pair = b.slice(i - 1, i + 1),
      count = pairs.get(pair);
    if (count) {
      matches++;
      pairs.set(pair, count - 1);
    }
  }
  return (2 * matches) / (a.length + b.length - 2);
}
export const labels = {
  title: "العنوان|Title",
  author: "المؤلف|Author",
  publisher: "الناشر|Publisher",
  edition: "الطبعة|Edition",
  year: "تاريخ النشر|Published",
  isbn: "الرقم الدولي|ISBN",
  language: "اللغة|Language",
  pages: "عدد الصفحات|Pages",
};
function safeCover(value, provider) {
  if (typeof value !== "string") return "";
  if (!provider)
    return /^data:image\/(?:jpeg|png|webp|gif);base64,[a-z0-9+/=]+$/i.test(
      value,
    )
      ? value
      : "";
  try {
    const u = new URL(value);
    if (u.protocol !== "https:" || u.username || u.password || u.port)
      return "";
    if (
      provider === "Open Library" &&
      u.hostname === "covers.openlibrary.org" &&
      /^\/b\/(isbn|id)\/[\dX]+-[SML]\.jpg$/.test(u.pathname)
    )
      return u.href;
    if (
      provider === "Google Books" &&
      u.hostname === "books.google.com" &&
      u.pathname === "/books/content"
    )
      return u.href;
  } catch {}
  return "";
}
// Allow-list only displayed bibliographic fields. Never clone a library row.
export function bibliography(row, provider = "") {
  const out = {};
  for (const field of Object.keys(labels)) {
    const v = row[field];
    if (typeof v !== "string" && typeof v !== "number") continue;
    const text = String(v)
      .trim()
      .replace(/[\r\n]+/g, " ");
    if (!text || text.length > 1000) continue;
    if (field === "isbn" && !isbnOf(text)) continue;
    out[field] = text;
  }
  const cover = safeCover(row.cover, provider);
  if (cover) out.cover = cover;
  return out;
}
export function rankEditions(query, candidates, provider = "", hints = []) {
  const isbn = isbnOf(query),
    needle = key(query),
    evidence = hints.map(key).filter((v) => v.length >= 3);
  const found = [];
  for (const row of candidates) {
    if (!row?.title) continue;
    const title = key(row.title);
    const exact = isbn ? isbn === isbnOf(row.isbn) : needle === title;
    const score = exact ? 1 : isbn ? 0 : similarity(needle, title);
    if (score < 0.58) continue;
    const record = bibliography(row, provider);
    if (!record.title) continue;
    const author = key(record.author);
    const authorHit =
      author.length >= 3 && evidence.some((v) => v.includes(author));
    found.push({
      record,
      provider,
      score: (exact ? 1.1 : score) + (authorHit ? 0.08 : 0),
      reason: exact ? (isbn ? "isbn" : "title") : "similar",
      authorHit,
    });
  }
  return found.sort((a, b) => b.score - a.score).slice(0, 8);
}
// A title without a reliable identifier remains a possible duplicate.
// Different verified editions can coexist. ISBN-10 and ISBN-13 are equivalent.
export function duplicationIndex(books, base) {
  const titles = new Map(),
    numbers = new Set();
  function remember(b) {
    const title = catalogKey(b.title),
      number = isbnOf(b.isbn);
    if (number) numbers.add(number);
    titles.set(title, Boolean(titles.get(title) || !number));
  }
  books.forEach(remember);
  return {
    remember,
    has(b) {
      if (base?.has(b)) return true;
      const title = catalogKey(b.title),
        number = isbnOf(b.isbn);
      return Boolean(
        (number && numbers.has(number)) ||
        (titles.has(title) && (!number || titles.get(title))),
      );
    },
  };
}
export function reviewBooks(drafts, existing, skip, base) {
  const index = duplicationIndex(existing, base),
    books = [],
    duplicates = [];
  for (const book of drafts) {
    if (!catalogKey(book.title)) continue;
    if (index.has(book)) {
      duplicates.push(book.title);
      if (skip) continue;
    }
    index.remember(book);
    books.push(book);
  }
  return { books, duplicates };
}
