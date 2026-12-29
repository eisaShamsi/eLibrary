import { catalogKey } from "./script-search.js";
import { fields } from "./formats.js";
import { referenceKeys } from "./references.js";

const doi = "extra:RIWAQ DOI";
const idOf = (b) =>
  String(b[doi] || b["extra:DOI"] || b.doi || "")
    .toLowerCase()
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//, "");
const duplicates = "مراجعة التكرار المحتمل|Review possible duplicates";
const unavailable = "غير متاح|Unavailable";

export function groups(books) {
  const sets = new Map();
  for (const b of books.values()) {
    const id = idOf(b),
      isbn = String(b.isbn || "")
        .replace(/[\s-]/g, "")
        .toUpperCase();
    const title = catalogKey(b.title),
      author = catalogKey(b.author);
    const key = id
      ? "DOI " + id
      : /^(?:\d{9}[\dX]|\d{13})$/.test(isbn)
        ? "ISBN " + isbn
        : title && author
          ? [title, author, b.year || ""].join(" · ")
          : "";
    if (!key) continue;
    if (!sets.has(key)) sets.set(key, []);
    sets.get(key).push(b);
  }
  return [...sets].filter(([, rows]) => rows.length > 1);
}

function webPage(html) {
  // Template fragments stay inert. Never attach imported elements to the live document.
  const template = document.createElement("template");
  template.innerHTML = html;
  const doc = template.content;
  const all = (k) =>
    [
      ...doc.querySelectorAll(
        'meta[name="' + k + '" i],meta[property="' + k + '" i]',
      ),
    ]
      .map((v) => v.content.trim())
      .filter(Boolean);
  const get = (...keys) => keys.map((k) => all(k)[0]).find(Boolean);
  const journal = get("citation_journal_title");
  return {
    type: journal ? "article-journal" : "webpage",
    title:
      get("citation_title", "dc.title", "og:title") ||
      doc.querySelector("title")?.textContent,
    author: all("citation_author").join("; ") || get("author", "dc.creator"),
    "container-title": journal || get("og:site_name"),
    DOI: get("citation_doi"),
    volume: get("citation_volume"),
    issue: get("citation_issue"),
    page: [get("citation_firstpage"), get("citation_lastpage")]
      .filter(Boolean)
      .join("–"),
    URL:
      get("citation_public_url", "og:url") ||
      doc.querySelector('link[rel="canonical"]')?.getAttribute("href"),
    issued: {
      "date-parts": [
        [
          get(
            "citation_publication_date",
            "citation_date",
            "article:published_time",
            "dc.date",
          )?.match(/\d{4}/)?.[0],
        ],
      ],
    },
  };
}
async function json(url) {
  const res = await fetch(url, {
    credentials: "omit",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw Error();
  return res.json();
}
export async function lookup(kind, input) {
  const value = input.trim();
  if (kind === "DOI") {
    const id = idOf({ doi: value });
    if (!/^10\.\d{4,9}\/\S+$/.test(id)) throw Error();
    const m = await json(
      "https://api.crossref.org/works/" +
        encodeURIComponent(id) +
        "/transform/application/vnd.citationstyles.csl+json",
    );
    return { ...m, DOI: id, issued: m.issued || m.published };
  }
  if (kind === "ISBN") {
    const isbn = value.replace(/[\s-]/g, "").toUpperCase();
    if (!/^(?:\d{9}[\dX]|\d{13})$/.test(isbn)) throw Error();
    const key = "ISBN:" + isbn;
    const m = (
      await json(
        "https://openlibrary.org/api/books?bibkeys=" +
          key +
          "&format=json&jscmd=data",
      )
    )[key];
    return {
      type: "book",
      ISBN: isbn,
      title: m.title,
      author: m.authors?.map((a) => a.name).join("; "),
      publisher: m.publishers?.[0]?.name,
      issued: { "date-parts": [[m.publish_date?.match(/\d{4}/)?.[0]]] },
    };
  }
  if (!/^\d{1,10}$/.test(value)) throw Error();
  const m = (
    await json(
      "https://www.ebi.ac.uk/europepmc/webservices/rest/search?format=json&query=EXT_ID:" +
        value +
        "%20AND%20SRC:MED",
    )
  ).resultList.result.find((x) => String(x.pmid || x.id) === value);
  return {
    type: "article-journal",
    title: m.title,
    author: m.authorString?.replace(/, /g, "; "),
    DOI: m.doi,
    URL: "https://pubmed.ncbi.nlm.nih.gov/" + value + "/",
    "container-title": m.journalTitle,
    volume: m.journalVolume,
    issue: m.issue,
    page: m.pageInfo,
    issued: { "date-parts": [[m.pubYear]] },
  };
}

export function sourceTools(ctx, host) {
  const { books, t, el, input, button, openCopy } = ctx;
  const tools = el(host, "details", null, { id: "sourceTools" });
  el(
    tools,
    "summary",
    "＋ " + t("مرجع|Reference") + " · DOI / ISBN / PMID / HTML",
  );
  const kind = input(tools, "النوع|Type", "", "select");
  for (const [value, name] of [
    ["DOI", "Crossref"],
    ["ISBN", "Open Library"],
    ["PMID", "Europe PMC"],
  ])
    el(kind, "option", value + " · " + name, { value });
  const q = input(tools, "الرقم|Number");
  const result = el(tools, "div", null, {
    role: "status",
    id: "sourcePreview",
  });
  let version = 0;
  async function preview(get) {
    const n = ++version;
    result.textContent = "…";
    try {
      const { convert } = await import("./exchange.js");
      const record = convert(await get());
      if (n !== version || !result.isConnected) return;
      if (!record.title) throw Error();
      result.replaceChildren();
      el(result, "b", record.title, { dir: "auto" });
      el(
        result,
        "p",
        [record.author, record.year, record.publisher, record[doi], record.isbn]
          .filter(Boolean)
          .join(" · "),
        { dir: "auto" },
      );
      const found = [...books.values()].filter(
        (b) =>
          (idOf(record) && idOf(record) === idOf(b)) ||
          (record.isbn && catalogKey(b.isbn) === catalogKey(record.isbn)) ||
          catalogKey(b.title) === catalogKey(record.title),
      );
      if (found.length)
        el(result, "small", t(duplicates) + " · " + found.length);
      button(
        result,
        t("إضافة مقتنى|Add item"),
        () => openCopy(record),
        "sourceAdd",
      );
    } catch {
      if (n === version) result.textContent = t(unavailable);
    }
  }
  const clear = () => {
    version++;
    result.replaceChildren();
  };
  kind.onchange = q.oninput = clear;
  button(
    tools,
    t("بحث على الإنترنت|Search online"),
    () => preview(() => lookup(kind.value, q.value)),
    "sourceFetch",
  );
  const file = input(tools, "HTML");
  file.type = "file";
  file.accept = ".html,.htm";
  file.onchange = () =>
    preview(async () => {
      const f = file.files[0];
      if (!f || f.size > 5000000) throw Error();
      return webPage(await f.text());
    });
  const matches = groups(books);
  if (!matches.length) return;
  const review = el(host, "details", null, { id: "refDuplicates" });
  el(review, "summary", t(duplicates) + " · " + matches.length);
  const pick = input(review, "المراجع|References", "", "select");
  matches.forEach(([key], i) => el(pick, "option", key, { value: String(i) }));
  const panel = el(review, "div");
  function display() {
    panel.replaceChildren();
    const rows = matches[pick.selectedIndex][1];
    const choices = [];
    for (const k of [
      "title",
      "author",
      "translator",
      "year",
      "edition",
      "publisher",
      "series",
      "isbn",
      "issue",
      "language",
      ...referenceKeys,
    ]) {
      const values = [...new Set(rows.map((b) => b[k]).filter(Boolean))];
      if (!values.length) continue;
      const field = input(panel, fields[k] || k.slice(12), "", "select");
      for (const v of values) el(field, "option", v);
      el(field, "option", "—", { value: "" });
      choices.push([k, field]);
    }
    button(
      panel,
      t("دمج في نسخة جديدة|Merge into a new copy"),
      () => {
        const row = Object.fromEntries(choices.map(([k, f]) => [k, f.value]));
        if (!row.title) return choices[0][1].focus();
        return openCopy({ ...row, type: "2" });
      },
      "refMerge",
    );
  }
  pick.onchange = display;
  review.ontoggle = () => {
    if (review.open && !panel.childElementCount) display();
  };
}
