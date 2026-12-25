import { fields, norm, read, cell } from "./formats.js";
import { bookURL } from "./digital-record.js";
import shamela from "./shamela.json" with { type: "json" };
import hindawi from "./safahat.json" with { type: "json" };

export const platforms = {
  audible: [
    "أوديبل|Audible",
    "audible.com",
    "audible.co.uk",
    "audible.com.au",
    "audible.ca",
    "audible.fr",
    "audible.de",
    "audible.it",
    "audible.es",
    "audible.in",
    "audible.co.jp",
    "audible.com.br",
  ],
  nwf: ["نيل وفرات|Neelwafurat", "neelwafurat.com", "nwf.com"],
  shamela: ["المكتبة الشاملة|Shamela", "shamela.ws"],
  hindawi: ["هنداوي · صفحات|Hindawi · Safahat", "hindawi.org", "safahat.org"],
  abjjad: ["أبجد|Abjjad", "abjjad.com"],
  jarir: ["جرير|Jarir", "jarir.com", "jarirreader.com"],
  kotobon: ["كتبون|Kotobon", "kotobon.com"],
  apple: ["Apple Books|Apple Books", "books.apple.com", "itunes.apple.com"],
  kindle: [
    "Kindle|Kindle",
    "amazon.com",
    "amazon.ae",
    "amazon.co.uk",
    "amazon.sa",
    "amazon.eg",
    "amazon.de",
    "amazon.in",
    "amazon.ca",
    "amazon.com.au",
    "amazon.it",
    "amazon.fr",
    "amazon.es",
    "amazon.co.jp",
    "amazon.com.br",
    "amazon.com.mx",
  ],
  google: [
    "Google Play Books|Google Play Books",
    "play.google.com",
    "books.google.com",
  ],
  kobo: ["Kobo|Kobo", "kobo.com"],
  archive: ["أرشيف الإنترنت|Internet Archive", "archive.org"],
};
const index = new Map(
  shamela.map(([id, title, author]) => [
    String(id),
    { title, author, language: "العربية" },
  ]),
);
const arabic = new Map(
  hindawi.map(([id, version, title]) => [
    String(id),
    {
      title,
      language: "العربية",
      cover: `https://downloads.hindawi.org/covers/svg/270x360/${id}.svg?v=${version}`,
    },
  ]),
);
export function provider(host) {
  return Object.keys(platforms).find((k) =>
    platforms[k]
      .slice(1)
      .some((domain) => host === domain || host.endsWith("." + domain)),
  );
}
export function details(value, t) {
  const href = bookURL(value);
  if (!href) return {};
  const u = new URL(href),
    host = u.hostname.replace(/^www\./, ""),
    key = provider(host);
  const source = key ? t(platforms[key][0]) : host;
  const id = u.pathname.match(/^\/(?:books?|book)\/(\d+)(?:\/|$)/)?.[1];
  const info =
    key === "shamela"
      ? index.get(id)
      : key === "hindawi"
        ? arabic.get(id)
        : null;
  return { source, ...info };
}
export function platformURL(platform, id, title, author, market = "") {
  const s = norm(id).trim();
  const region = /^[A-Z]{2}$/.test(market) ? market.toLowerCase() : "";
  const amazon =
    {
      GB: "co.uk",
      DE: "de",
      CA: "ca",
      IN: "in",
      AU: "com.au",
      IT: "it",
      FR: "fr",
      ES: "es",
      JP: "co.jp",
      BR: "com.br",
      MX: "com.mx",
    }[market] || "com";
  if (platform === "shamela" && /^\d+$/.test(s))
    return "https://shamela.ws/book/" + s;
  if (platform === "hindawi" && /^\d+$/.test(s))
    return "https://www.hindawi.org/books/" + s + "/";
  if (platform === "kindle" && /^[a-z0-9]{10}$/.test(s))
    return "https://read.amazon." + amazon + "/?asin=" + s.toUpperCase();
  if (platform === "apple" && /^(id)?\d+$/.test(s))
    return (
      "https://books.apple.com/" +
      (region ? region + "/" : "") +
      "book/id" +
      s.replace(/^id/, "")
    );
  if (platform === "nwf" && /^[a-z]{1,6}\d+(?:-\d+)?$/.test(s))
    return (
      "https://www.neelwafurat.com/itempage.aspx?id=" + s + "&search=books"
    );
  if (platform === "google" && id && /^[\w-]+$/.test(id))
    return (
      "https://play.google.com/store/books/details?id=" +
      id +
      (region ? "&gl=" + market : "")
    );
  if (!title) return "";
  const term = encodeURIComponent([title, author].filter(Boolean).join(" "));
  if (platform === "apple" && region)
    return "https://books.apple.com/" + region + "/search?term=" + term;
  if (platform === "shamela") return "https://shamela.ws/search?q=" + term;
  if (platform === "kindle")
    return "https://www.amazon." + amazon + "/s?i=digital-text&k=" + term;
  if (platform === "google")
    return (
      "https://play.google.com/store/search?c=books&q=" +
      term +
      (region ? "&gl=" + market : "")
    );
  return (
    "https://www.google.com/search?q=site%3A" +
    platforms[platform][1] +
    "+" +
    term
  );
}
export function platformKey(value) {
  const u = new URL(value),
    k = provider(u.hostname);
  const id = u.pathname.match(/^\/book\/(\d+)/)?.[1];
  if (k === "shamela" && id) return k + id;
  if (k === "nwf" && u.searchParams.get("id"))
    return k + u.searchParams.get("id").toLowerCase();
  if (k === "apple" && /\/id\d+/.test(u.pathname))
    return k + u.pathname.match(/\/id(\d+)/)[1];
  const asin =
    u.searchParams.get("asin") ||
    u.pathname.match(/\/(?:dp|gp\/product)\/(\w{10})/i)?.[1];
  if (k === "kindle" && asin) return k + asin.toUpperCase();
  return u.href;
}
export function searchCatalog(platform, text) {
  const q = norm(text);
  if (!q) return [];
  const data = platform === "shamela" ? index : arabic;
  return (data.has(q) ? [[q, data.get(q)]] : [...data])
    .filter(
      ([id, b]) =>
        q === id || norm(b.title + " " + (b.author || "")).includes(q),
    )
    .slice(0, 50)
    .map(([id, b]) => ({ ...b, url: platformURL(platform, id) }));
}
const label = (s) => norm(s).replace(/[^\p{L}\p{N}]/gu, "");
const columns = new Map();
for (const k of [
  "title",
  "author",
  "isbn",
  "publisher",
  "year",
  "edition",
  "language",
  "pages",
  "ddc",
  "lcc",
  "series",
  "part",
  "purchase",
  "cost",
  "currency",
  "cover",
  "translator",
  "contributors",
  "totalParts",
]) {
  for (const name of [k, ...fields[k].split("|")]) columns.set(label(name), k);
}
for (const [key, names] of Object.entries({
  url: "URL|link|book URL|رابط|رابط الكتاب|الرابط|product URL|trackViewUrl",
  id: "ID|ASIN|Apple ID|معرف|رقم الكتاب|رقم المادة|رمز المنتج|trackId|Adam ID|Product ID|Item ID|Book ID",
  title:
    "Product Name|Item Name|اسم المادة|اسم المنتج|trackName|BookTitle|Item Title",
  author: "Authors|artistName|Artist|اسم الكاتب|Author Name",
  purchase: "Order Date|Purchase Date|تاريخ الطلب",
  cover: "رابط الصورة|صورة الغلاف|Image URL|Cover URL|artworkUrl100",
}))
  for (const name of names.split("|")) columns.set(label(name), key);
export function parseList(data) {
  const rows = data.filter((row) => row.some((v) => cell(v)));
  const first = rows.findIndex((row) =>
    row.some((v) => ["title", "url", "id"].includes(columns.get(label(v)))),
  );
  const header =
    first < 0
      ? ["title", "author", "url"]
      : rows[first].map((v) => columns.get(label(v)));
  return rows.slice(first + 1).map((row) => {
    if (first < 0 && /^https:\/\//i.test(cell(row[0])))
      return { url: cell(row[0]), title: cell(row[1]), author: cell(row[2]) };
    const b = {};
    header.forEach((key, i) => {
      if (key && cell(row[i])) b[key] = cell(row[i]);
    });
    return b;
  });
}
// Read only inert structured metadata. No page scripts or embedded resources run.
function savedPage(html) {
  const template = document.createElement("template");
  template.innerHTML = html;
  const doc = template.content;
  const meta = (k) =>
    doc.querySelector(`meta[property="og:${k}"],meta[name="${k}"]`)?.content;
  const url = bookURL(
    doc.querySelector("link[rel=canonical]")?.getAttribute("href") ||
      meta("url") ||
      html.match(/<!-- saved from url=\(\d+\)(https:\/\/[^\s>]+)/i)?.[1],
  );
  const absolute = (v) => {
    try {
      return v ? bookURL(new URL(v, url || undefined).href) : "";
    } catch {
      return "";
    }
  };
  const name = (v) =>
    Array.isArray(v)
      ? v.map(name).join(", ")
      : typeof v === "string"
        ? v
        : v?.name || "";
  const books = [];
  for (const block of doc.querySelectorAll(
    'script[type="application/ld+json"]',
  )) {
    try {
      const obj = JSON.parse(block.textContent);
      for (const b of [obj["@graph"] || obj].flat()) {
        if (!["Book", "Product", "EBook"].includes(b["@type"])) continue;
        const img = [b.image].flat()[0];
        books.push({
          title: name(b.name),
          author: name(b.author) || meta("author"),
          isbn: b.isbn || b.gtin13,
          publisher: name(b.publisher),
          year: String(b.datePublished || "").slice(0, 4),
          edition: b.bookEdition,
          pages: b.numberOfPages,
          cover: absolute(img?.url || img || meta("image")),
          url: absolute(b.url) || url,
        });
      }
    } catch {}
  }
  return books.length
    ? books
    : [
        {
          title:
            meta("title") ||
            doc.querySelector("h1")?.textContent ||
            doc.querySelector("title")?.textContent,
          author:
            meta("author") ||
            doc.querySelector('[itemprop="author"]')?.textContent,
          publisher: doc.querySelector('[itemprop="publisher"]')?.textContent,
          isbn: doc.querySelector('[itemprop="isbn"]')?.textContent,
          cover: absolute(meta("image")),
          url,
        },
      ];
}
export async function listFile(file) {
  if (file.size > 30000000) throw Error();
  if (/\.html?$/i.test(file.name)) return savedPage(await file.text());
  if (/\.json$/i.test(file.name)) {
    const obj = JSON.parse(await file.text());
    const rows = Array.isArray(obj)
      ? obj
      : obj.books || obj.items || obj.results;
    return rows
      .map((row) => parseList([Object.keys(row), Object.values(row)])[0])
      .filter(Boolean);
  }
  return (await read(file)).flatMap((table) => parseList(table.data));
}
export function normalizeEntry(row, platform, t, profile = {}) {
  const b = {};
  for (const [k, v] of Object.entries(row))
    if ((typeof v === "string" || typeof v === "number") && String(v).trim())
      b[k] = String(v).trim().slice(0, 2048);
  const { url, id, cover, ...metadata } = b;
  const direct =
    bookURL(url) || platformURL(platform, id || "", "", "", profile.market);
  if (url && !bookURL(url)) return null;
  const href =
    direct || platformURL(platform, "", b.title, b.author, profile.market);
  if (!href) return null;
  const info = details(href, t);
  const record = {
    ...info,
    ...metadata,
    digital: { format: "Web", url: href },
  };
  if (profile.market) {
    record.digital.platform = platform;
    record.digital.market = profile.market;
    if (profile.id) record.digital.profile = profile.id;
    const u = new URL(href);
    if (platform === "apple" && provider(u.hostname) === "apple") {
      const region = u.pathname.match(/^\/([a-z]{2})\//i)?.[1];
      if (region) record.digital.market = region.toUpperCase();
    }
  }
  if (!direct) {
    record.source = t(platforms[platform][0]);
    record.digital.search = true;
  }
  if (!record.title) record.title = "";
  if (bookURL(cover)) record.cover = bookURL(cover);
  if (record.cost && !/^\d+(\.\d+)?$/.test(norm(record.cost)))
    delete record.cost;
  if (record.purchase || record.cost) record.acquisition = "1";
  return record;
}
