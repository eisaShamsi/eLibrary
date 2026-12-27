import { searchKey } from "./passages.js";

export const fold = (s) =>
  searchKey(String(s ?? ""))
    .replace(/[أإآ]/g, "ا")
    .replace(/[^\p{L}\p{N}\p{M}]+/gu, " ")
    .trim();
// Map valid ISBN-10s to ISBN-13 for comparison only.
export function isbnKey(value) {
  const id = fold(value).replaceAll(" ", "").toUpperCase();
  const check = (body) =>
    (10 -
      ([...body].reduce((sum, n, i) => sum + Number(n) * (i % 2 ? 3 : 1), 0) %
        10)) %
    10;
  if (/^97[89]\d{10}$/.test(id) && check(id.slice(0, 12)) === Number(id[12]))
    return id;
  if (
    /^\d{9}[0-9X]$/.test(id) &&
    [...id].reduce(
      (sum, n, i) => sum + (n === "X" ? 10 : Number(n)) * (10 - i),
      0,
    ) %
      11 ===
      0
  ) {
    const body = "978" + id.slice(0, 9);
    return body + check(body);
  }
  return "";
}
export function collectionIndex(books) {
  const isbn = new Map(),
    titles = new Map(),
    authors = new Map();
  function add(map, k, b) {
    if (k) {
      if (!map.has(k)) map.set(k, new Set());
      map.get(k).add(b);
    }
  }
  for (const b of books) {
    add(isbn, isbnKey(b.isbn), b);
    for (const v of [b.work, b.title]) add(titles, fold(v), b);
    for (const v of [b.author, b.authority])
      for (const name of String(v || "").split(/[;؛\n]/))
        add(authors, fold(name), b);
  }
  return (candidate) => {
    const strong = new Set(),
      possible = new Set();
    for (const id of [candidate.isbn, ...(candidate.ids || [])]) {
      for (const b of isbn.get(isbnKey(id)) || []) strong.add(b);
    }
    for (const id of candidate.relatedIds || [])
      for (const b of isbn.get(isbnKey(id)) || [])
        if (!strong.has(b)) possible.add(b);
    for (const title of [candidate.title, candidate.work]) {
      for (const b of titles.get(fold(title)) || [])
        if (!strong.has(b)) possible.add(b);
    }
    const by = authors.get(fold(candidate.author));
    const ordered = [...possible].sort(
      (a, b) => Number(by?.has(b) || false) - Number(by?.has(a) || false),
    );
    return {
      matches: [...strong, ...ordered],
      isbn: strong.size,
      author: ordered.some((b) => by?.has(b)),
    };
  };
}
export function wishText(item) {
  return [item.title, item.author, item.isbn]
    .map((v) =>
      String(v || "")
        .replace(/[\r\n]+/g, " ")
        .trim(),
    )
    .join("\n")
    .trimEnd();
}
export function wishItem(w) {
  if (!w.id.startsWith("wish:plan:"))
    return isbnKey(w.text) ? { isbn: w.text } : { title: w.text };
  const [title, author, isbn, work, related] = w.text.split("\n");
  return {
    title,
    author,
    isbn,
    work,
    relatedIds: related?.split(" ").filter(isbnKey),
  };
}
export function interests(books) {
  const scores = new Map();
  for (const book of books) {
    const weight = 1 + (Number(book.rating) >= 4 ? 2 : 0);
    for (const type of ["author", "publisher"]) {
      const list =
        type === "author"
          ? String(book.author || "").split(/[;؛\n]/)
          : [book.publisher];
      for (const term of list) {
        const k = fold(term);
        if (!k) continue;
        const id = type + ":" + k;
        const entry = scores.get(id) || {
          type,
          term: term.trim(),
          score: 0,
          count: 0,
        };
        entry.score += weight;
        entry.count++;
        scores.set(id, entry);
      }
    }
  }
  const top = (type) =>
    [...scores.values()]
      .filter((e) => e.type === type)
      .sort((a, b) => b.score - a.score)
      .slice(0, 5);
  return [...top("author"), ...top("publisher")];
}
