import { isbnKey } from "./growth-match.js";
async function get(url, signal) {
  const response = await fetch(url, {
    signal,
    credentials: "omit",
    referrerPolicy: "no-referrer",
  });
  if (!response.ok) throw Error(String(response.status));
  return response.json();
}
const cleanIds = (ids) => (ids || []).map(isbnKey).filter(Boolean);
const languages = (values) =>
  (values || []).filter(Boolean).slice(0, 8).join(" · ");
export async function searchCatalog(source, kind, term, signal) {
  if (kind === "q" && isbnKey(term)) {
    kind = "isbn";
    term = isbnKey(term);
  }
  const newest = ["author", "publisher"].includes(kind);
  if (source === "Google Books") {
    const q =
      ({
        author: "inauthor:",
        publisher: "inpublisher:",
        subject: "subject:",
        title: "intitle:",
        isbn: "isbn:",
      }[kind] || "") +
      '"' +
      term +
      '"';
    const params = new URLSearchParams({
      q,
      maxResults: 12,
      orderBy: newest ? "newest" : "relevance",
    });
    const data = await get(
      "https://www.googleapis.com/books/v1/volumes?" + params,
      signal,
    );
    return (data.items || []).map(({ volumeInfo: v, id, saleInfo: s }) => ({
      title: v.title,
      author: v.authors?.join("؛ "),
      year: v.publishedDate,
      publisher: v.publisher,
      language: v.language,
      isbn: cleanIds(v.industryIdentifiers?.map((i) => i.identifier))[0],
      sale: s?.saleability,
      country: s?.country,
      url: "https://books.google.com/books?id=" + encodeURIComponent(id),
    }));
  }
  const params = new URLSearchParams({
    [kind]: term,
    limit: 12,
    fields:
      "key,title,author_name,first_publish_year,isbn,language,ebook_access",
  });
  if (newest) params.set("sort", "new");
  const data = await get(
    "https://openlibrary.org/search.json?" + params,
    signal,
  );
  return data.docs
    .filter((d) => /^\/works\/OL\d+W$/.test(d.key))
    .map((d) => ({
      title: d.title,
      author: d.author_name?.join("؛ "),
      year: d.first_publish_year,
      language: languages(d.language),
      ids: cleanIds(d.isbn),
      access: d.ebook_access,
      url: "https://openlibrary.org" + d.key,
    }));
}
export async function editions(work, offset, signal) {
  const data = await get(
    work.url + "/editions.json?limit=12&offset=" + offset,
    signal,
  );
  return {
    more: offset + 12 < data.size,
    items: data.entries
      .filter((e) => /^\/books\/OL\d+M$/.test(e.key))
      .map((e) => ({
        title: e.title,
        work: work.title,
        relatedIds: work.ids,
        author: work.author,
        year: e.publish_date,
        publisher: e.publishers?.[0],
        isbn: cleanIds([...(e.isbn_13 || []), ...(e.isbn_10 || [])])[0],
        language: languages(e.languages?.map((l) => l.key?.split("/").pop())),
        url: "https://openlibrary.org" + e.key,
      })),
  };
}
