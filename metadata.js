import { isbnKey as editionNumber } from "./growth-match.js";
import { norm } from "./formats.js";
export const clean = (s) => norm(s).toUpperCase().replace(/[\s-]/g, "");
const isbnPattern = /^(\d{9}[X0-9]|\d{13})$/;
const words = (s) =>
  norm(s)
    .replace(/ى/g, "ي")
    .replace(/[^\p{L}\p{N}]/gu, "");
const authorKey = (s) =>
  words(
    norm(s)
      .replace(/^(?:د\.|الدكتور|تاليف|الشيخ|الاستاذ|ا\.د\.)\s+/u, "")
      .split(/[،,]/)
      .reverse()
      .join(" "),
  );
const editionKey = (s) =>
  words(norm(s).replace(/^(?:الطبعة|طبعة|ط)\s*/u, ""))
    .replace(/^الاولي$|^الاولى$/, "1")
    .replace(/^الثانية$/, "2")
    .replace(/^الثالثة$/, "3");
const year = (s) => norm(s).match(/\d{4}/)?.[0];
const first = (v) => (Array.isArray(v) ? v[0] : v);
const byId = (id) =>
  Number(id) > 0
    ? `https://covers.openlibrary.org/b/id/${id}-L.jpg?default=false`
    : "";
const coverUrl = (isbn) =>
  `https://covers.openlibrary.org/b/isbn/${isbn}-L.jpg?default=false`;
// These are the only bibliographic fields eligible for automatic completion.
// Ownership and reading data always belong to the user.
export const catalogFields = [
  "author",
  "publisher",
  "year",
  "pages",
  "isbn",
  "edition",
  "language",
  "ddc",
  "lcc",
  "series",
  "translator",
  "contributors",
];
export const blank = (value) => !String(value ?? "").trim();
export const identity = (b) =>
  JSON.stringify([
    b.title,
    ...catalogFields.map((k) => b[k]),
    b.cover?.startsWith("data:") ? "uploaded" : b.cover,
  ]);
export function eligible(b) {
  return (
    !!(
      isbnPattern.test(clean(b.isbn)) ||
      (words(b.title) && words(b.title) !== "0")
    ) &&
    (blank(b.cover) || catalogFields.some((k) => blank(b[k])))
  );
}
function editionExtras(ed) {
  const names = (translation) =>
    (Array.isArray(ed.contributors) ? ed.contributors : [])
      .filter(
        (c) =>
          c?.name &&
          /translator|translated by|مترجم|ترجمة/i.test(c.role || "") ===
            translation,
      )
      .map((c) => c.name)
      .join("، ");
  const series = first(ed.series);
  return {
    series: typeof series === "string" ? series : "",
    translator: names(true),
    contributors: names(false),
  };
}
const languages = {
  ara: "العربية",
  eng: "English",
  fre: "Français",
  fra: "Français",
  spa: "Español",
  deu: "Deutsch",
};
function isbnKey(value) {
  const n = clean(value);
  if (
    /^\d{9}[\dX]$/.test(n) &&
    [...n].reduce(
      (sum, x, i) => sum + (x === "X" ? 10 : Number(x)) * (10 - i),
      0,
    ) %
      11 ===
      0
  )
    return "978" + n.slice(0, 9);
  if (
    /^978\d{10}$/.test(n) &&
    [...n].reduce((sum, x, i) => sum + Number(x) * (i % 2 ? 3 : 1), 0) % 10 ===
      0
  )
    return n.slice(0, 12);
  return n;
}
export function choose(b, results) {
  if (isbnPattern.test(clean(b.isbn))) {
    const exact = results.filter(
      (d) =>
        !d.manual &&
        (d.exactISBN || (d.isbn && isbnKey(d.isbn) === isbnKey(b.isbn))),
    );
    if (!exact.length) return;
    return mergeEdition(exact);
  }
  const matches = results.filter((d) => {
    if (!words(b.title) || d.manual) return false;
    if (words(b.title) !== words(d.title)) {
      // A subtitle may differ between catalogs. Only use the main title with a matching author.
      const main = (s) => words(norm(s).split(/[:：]|\s[–—-]\s/u)[0]);
      if (
        !words(b.author) ||
        main(b.title).length < 10 ||
        main(b.title) !== main(d.title)
      )
        return false;
    }
    if (
      words(b.author) &&
      !d.authors?.some((name) => authorKey(name) === authorKey(b.author)) &&
      authorKey(d.author) !== authorKey(b.author)
    )
      return false;
    if (year(b.year) && year(d.year) && year(b.year) !== year(d.year))
      return false;
    if (b.publisher && d.publisher && words(b.publisher) !== words(d.publisher))
      return false;
    if (
      b.edition &&
      d.edition &&
      editionKey(b.edition) !== editionKey(d.edition)
    )
      return false;
    const lang = Object.keys(languages).find((k) =>
      [words(k), words(languages[k])].includes(words(b.language)),
    );
    return !lang || !d.language || words(languages[lang]) === words(d.language);
  });
  if (
    matches.length > 1 &&
    matches[0].isbn &&
    matches.every((d) => isbnKey(d.isbn) === isbnKey(matches[0].isbn))
  ) {
    matches.splice(0, matches.length, mergeEdition(matches));
  }
  if (matches.length !== 1) return;
  const d = matches[0];
  // A work may contain several editions. Don't infer a specific ISBN from a work alone.
  const confirmed =
    (year(b.year) && year(b.year) === year(d.year)) ||
    (b.publisher && words(b.publisher) === words(d.publisher));
  if (!words(b.author) && (!confirmed || !d.author)) {
    // A single distinctive title can suggest a cover, but not an edition.
    if (
      !b.publisher &&
      !b.year &&
      !b.edition &&
      d.author &&
      d.cover &&
      !d.multiple &&
      words(b.title).length >= 10 &&
      norm(b.title).split(/\s+/).length >= 3 &&
      results.filter((r) => words(r.title) === words(b.title)).length === 1
    )
      return {
        cover: d.cover,
        language: d.language,
        review: true,
        provider: d.provider,
      };
    return;
  }
  if (
    words(b.title) !== words(d.title) ||
    ((d.multiple || (b.edition && !d.edition)) && !confirmed)
  )
    return {
      cover: d.cover,
      language: d.language,
      review: true,
      provider: d.provider,
    };
  return d;
}
function mergeEdition(results) {
  const merged = { ...results[0] };
  for (const candidate of results.slice(1))
    Object.assign(merged, additions(merged, candidate));
  merged.covers = [...new Set(results.map((d) => d.cover).filter(Boolean))];
  merged.key = results.find((d) => d.key)?.key;
  // Even exact ISBN records can disagree. Leave disputed facts for review.
  for (const k of catalogFields) {
    const normalize =
      k === "year"
        ? (v) => year(v) || words(v)
        : k === "isbn"
          ? isbnKey
          : k === "edition"
            ? editionKey
            : k === "author"
              ? authorKey
              : words;
    const values = new Set(
      results
        .map((d) => d[k])
        .filter((v) => !blank(v))
        .map(normalize),
    );
    if (values.size > 1) {
      delete merged[k];
      merged.review = true;
    }
  }
  return merged;
}
export function additions(b, candidate) {
  const patch = {};
  for (const k of ["title", "cover", ...catalogFields]) {
    const v = candidate?.[k];
    if (!blank(b[k]) || !["string", "number"].includes(typeof v) || blank(v))
      continue;
    const text = String(v).trim();
    if (k === "pages" && !/^[1-9]\d*$/.test(norm(text))) continue;
    if (k === "isbn" && !isbnPattern.test(clean(text))) continue;
    patch[k] = text;
  }
  return patch;
}
let nextRequest = 0;
async function get(path, signal) {
  const at = Math.max(Date.now(), nextRequest);
  nextRequest = at + 1100;
  if (at > Date.now())
    await new Promise((resolve) => setTimeout(resolve, at - Date.now()));
  signal.throwIfAborted();
  const res = await fetch("https://openlibrary.org/" + path, {
    signal: AbortSignal.any
      ? AbortSignal.any([signal, AbortSignal.timeout(5500)])
      : signal,
    referrerPolicy: "no-referrer",
  });
  if ([400, 404, 422].includes(res.status)) return null;
  if (!res.ok) throw Error(String(res.status));
  return res.json();
}
async function openLibrary(isbn, title, author, signal, editions = false) {
  if (isbn) {
    if (!isbnPattern.test(isbn)) return [];
    const b = await get("isbn/" + isbn + ".json", signal);
    if (!b?.title) return [];
    if (editions) {
      const ids = [b.isbn_13, b.isbn_10]
        .flat()
        .filter((v) => typeof v === "string")
        .map((v) => editionNumber(clean(v)))
        .filter(Boolean);
      if (ids.length && !ids.includes(isbn)) return [];
    }
    const name = b.authors?.[0]?.key;
    return [
      {
        ...editionExtras(b),
        title: b.title,
        ddc: first(b.dewey_decimal_class),
        lcc: first(b.lc_classifications),
        author:
          name && (!editions || /^\/authors\/OL\d+A$/.test(name))
            ? (await get(name.slice(1) + ".json", signal).catch(() => null))
                ?.name
            : "",
        publisher: b.publishers?.[0],
        edition: b.edition_name,
        year: b.publish_date,
        pages: b.number_of_pages,
        language: languages[b.languages?.[0]?.key?.split("/").pop()],
        cover: byId(b.covers?.[0]) || coverUrl(isbn),
      },
    ];
  }
  const params = new URLSearchParams({
    title,
    fields:
      "key,title,author_name,cover_i,editions,editions.key,editions.title,editions.isbn,editions.publish_date,editions.publisher,editions.number_of_pages,editions.cover_i,editions.language,editions.edition_name",
    limit: "5",
  });
  if (author) params.set("author", author);
  const data = await get("search.json?" + params, signal);
  return (data?.docs || []).flatMap((d) => {
    const entries = d.editions?.docs?.length ? d.editions.docs : [{}];
    return entries.slice(0, editions ? 8 : 1).map((ed) => {
      const authors = d.author_name || [];
      const date = first(ed.publish_date);
      const numbers = [ed.isbn]
        .flat()
        .filter((n) => isbnPattern.test(clean(n)));
      return {
        key: ed.key,
        title: ed.title || d.title,
        author: authors.join(", "),
        authors,
        multiple: d.editions?.numFound > 1,
        year: year(date) ? date : "",
        publisher: first(ed.publisher),
        isbn: numbers.find((n) => clean(n).length === 13) || numbers[0],
        pages: first(ed.number_of_pages),
        edition: first(ed.edition_name),
        language:
          languages[first(ed.language)] ||
          (editions ? first(ed.language) : undefined),
        cover: byId(first(ed.cover_i)) || (editions ? "" : byId(d.cover_i)),
      };
    });
  });
}
export async function shelfEditions(isbn, title, signal) {
  const rows = await openLibrary(isbn, title, "", signal, true);
  return isbn ? rows.map((row) => ({ ...row, isbn })) : rows;
}
export async function editionDetails(candidate, book, signal) {
  if (
    !/^\/books\/OL[0-9]+M$/.test(candidate?.key) ||
    catalogFields.every((k) => book[k] || candidate[k])
  )
    return candidate;
  const ed = await get(candidate.key.slice(1) + ".json", signal).catch(
    () => null,
  );
  if (!ed) return candidate;
  return {
    ...candidate,
    ...additions(candidate, editionExtras(ed)),
    language:
      candidate.language || languages[ed.languages?.[0]?.key?.split("/").pop()],
    pages: candidate.pages || ed.number_of_pages,
    ddc: candidate.ddc || first(ed.dewey_decimal_class),
    lcc: candidate.lcc || first(ed.lc_classifications),
    year: candidate.year || (year(ed.publish_date) ? ed.publish_date : ""),
    publisher: candidate.publisher || ed.publishers?.[0],
    edition: candidate.edition || ed.edition_name,
    isbn:
      candidate.isbn ||
      [ed.isbn_13?.[0], ed.isbn_10?.[0]].find((n) =>
        isbnPattern.test(clean(n)),
      ),
    cover: byId(ed.covers?.[0]) || candidate.cover,
  };
}
import { archive, google, safahat, shamela, appleBooks } from "./sources.js";
export async function lookup(isbn, title, author, signal, options = {}) {
  if (!isbnPattern.test(isbn)) isbn = "";
  const calls = [openLibrary(isbn, title, author, signal)];
  if (options.archive) calls.push(archive(isbn, title, author, signal));
  if (options.google) calls.push(google(isbn, title, author, signal));
  if (options.appleBooks)
    calls.push(appleBooks(title, author, signal, options.appleMarket));
  const local = [
    ...(options.arabic ? safahat(title) : []),
    ...(options.shamela ? shamela(title, author) : []),
  ];
  const outcomes = await Promise.allSettled(calls);
  signal.throwIfAborted();
  if (!local.length && outcomes.every((o) => o.status === "rejected"))
    throw Error("Sources unavailable");
  const results = outcomes.flatMap((o, i) =>
    o.status === "fulfilled"
      ? o.value.map((r) =>
          i === 0 ? { ...r, provider: "Open Library", exactISBN: !!isbn } : r,
        )
      : [],
  );
  return [...local, ...results.filter((r) => r.title || r.exactISBN)];
}
