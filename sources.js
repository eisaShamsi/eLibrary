import catalog from "./safahat.json" with { type: "json" };
import { norm } from "./formats.js";

const compact = (s) => norm(s).replace(/[^\p{L}\p{N}]/gu, "");
const titles = catalog.map(([id, version, title]) => ({
  id,
  version,
  title,
  match: compact(title),
}));
export function safahat(title) {
  const q = compact(title);
  if (!q || !/[ء-ي]/.test(q)) return [];
  return titles
    .filter(
      (row) => row.match === q || (q.length >= 4 && row.match.includes(q)),
    )
    .sort((a, b) => a.match.length - b.match.length)
    .slice(0, 5)
    .map(({ id, version, title }) => ({
      title,
      authors: [],
      language: "العربية",
      provider: "صفحات · هنداوي",
      manual: true,
      cover: `https://downloads.hindawi.org/covers/svg/270x360/${id}.svg?v=${version}`,
      link: `https://www.safahat.org/books/${id}/`,
    }));
}

const array = (v) =>
  [v]
    .flat()
    .filter((x) => typeof x === "string" || typeof x === "number")
    .map(String);
const first = (v) => array(v)[0];
const quote = (v) => '"' + String(v).replace(/["\\]/g, " ") + '"';
const number = (values) =>
  array(values)
    .map((n) => n.replace(/[ -]/g, ""))
    .find((n) => /^(\d{9}[0-9X]|\d{13})$/.test(n));
const cooldown = new Map();
async function json(url, signal) {
  if (cooldown.get(url.host) > Date.now()) throw Error("Rate limited");
  const controller = new AbortController();
  const abort = () => controller.abort();
  signal.throwIfAborted();
  signal.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, 6500);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      referrerPolicy: "no-referrer",
    });
    if (response.status === 429 || response.status === 403)
      cooldown.set(url.host, Date.now() + 600000);
    if (!response.ok) throw Error(String(response.status));
    return await response.json();
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", abort);
  }
}
export async function archive(isbn, title, author, signal) {
  const url = new URL("https://archive.org/advancedsearch.php");
  const q = isbn
    ? "isbn:" + quote(isbn)
    : "title:" + quote(title) + (author ? " AND creator:" + quote(author) : "");
  url.search = new URLSearchParams({
    q: "mediatype:texts AND " + q,
    "fl[]": "identifier,title,creator,publisher,year,language,isbn",
    rows: "24",
    output: "json",
  });
  let data = await json(url, signal);
  if (!data.response.docs.length && title && (author || isbn)) {
    url.searchParams.set("q", "mediatype:texts AND title:" + quote(title));
    data = await json(url, signal);
  }
  return data.response.docs
    .filter((d) => d.title && d.identifier)
    .sort(
      (a, b) =>
        Number(compact(first(b.title)) === compact(title)) -
        Number(compact(first(a.title)) === compact(title)),
    )
    .slice(0, 10)
    .map((d) => ({
      provider: "Internet Archive",
      title: first(d.title),
      authors: array(d.creator),
      author: array(d.creator).join(", "),
      publisher: first(d.publisher),
      year: first(d.year),
      language: { ara: "العربية", eng: "English" }[first(d.language)],
      isbn: number(d.isbn),
      cover:
        "https://archive.org/services/img/" + encodeURIComponent(d.identifier),
      link: "https://archive.org/details/" + encodeURIComponent(d.identifier),
    }));
}
export async function google(
  isbn,
  title,
  author,
  signal,
  allLanguages = false,
) {
  const url = new URL("https://www.googleapis.com/books/v1/volumes");
  const q = isbn
    ? "isbn:" + isbn
    : "intitle:" + quote(title) + (author ? " inauthor:" + quote(author) : "");
  url.search = new URLSearchParams({ q, maxResults: 5, printType: "books" });
  const data = await json(url, signal);
  return (data.items || []).map(({ volumeInfo: d, id }) => ({
    provider: "Google Books",
    title: d.title,
    authors: array(d.authors),
    author: array(d.authors).join(", "),
    publisher: d.publisher,
    year: d.publishedDate,
    pages: d.pageCount,
    language:
      { ar: "العربية", en: "English" }[d.language] ||
      (allLanguages ? d.language : undefined),
    isbn: number(d.industryIdentifiers?.map((e) => e.identifier)),
    cover: d.imageLinks?.thumbnail?.replace(/^http:/, "https:"),
    link: "https://books.google.com/books?id=" + encodeURIComponent(id),
  }));
}

import shamelaIndex from "./shamela.json" with { type: "json" };
const shamelaTitles = shamelaIndex.map(([id, title, author]) => ({
  id,
  title,
  author,
  key: compact(title),
}));
export function shamela(title, author) {
  const q = compact(title),
    a = compact(author);
  if (!/[ء-ي]/.test(q)) return [];
  return shamelaTitles
    .filter((row) => row.key === q || (q.length >= 6 && row.key.includes(q)))
    .sort(
      (x, y) =>
        Number(y.key === q) - Number(x.key === q) ||
        Number(compact(y.author) === a) - Number(compact(x.author) === a) ||
        x.key.length - y.key.length,
    )
    .slice(0, 5)
    .map(({ id, title, author }) => ({
      title,
      author,
      manual: true,
      provider: "المكتبة الشاملة",
      link: "https://shamela.ws/book/" + id,
    }));
}
let nextApple = 0;
export async function appleBooks(title, author, signal, market, audio = false) {
  const country = /^[a-z]{2}$/i.test(market || "")
    ? market.toLowerCase()
    : "us";
  if (!title) return [];
  const start = Math.max(Date.now(), nextApple);
  nextApple = start + 3200;
  if (start > Date.now())
    await new Promise((resolve) => setTimeout(resolve, start - Date.now()));
  signal.throwIfAborted();
  const id = title.match(/^id(\d+)$/i)?.[1];
  const url = new URL("https://itunes.apple.com/" + (id ? "lookup" : "search"));
  url.search = new URLSearchParams({
    ...(id ? { id } : { term: [title, author].filter(Boolean).join(" ") }),
    country,
    entity: audio ? "audiobook" : "ebook",
    limit: "5",
  });
  const data = await json(url, signal);
  return data.results
    .map((d) =>
      audio
        ? { ...d, trackName: d.collectionName, trackId: d.collectionId }
        : d,
    )
    .filter((d) => d.trackName && d.trackId)
    .map((d) => ({
      provider: "Apple Books",
      title: d.trackName,
      author: d.artistName,
      manual: true,
      cover: d.artworkUrl100,
      link:
        "https://books.apple.com/" +
        country +
        (audio ? "/audiobook/id" : "/book/id") +
        encodeURIComponent(d.trackId),
    }));
}
