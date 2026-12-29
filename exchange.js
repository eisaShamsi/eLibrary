import { Cite, plugins } from "@citation-js/core";
import "@citation-js/plugin-bibtex";
import "@citation-js/plugin-ris";

plugins.config.get("@bibtex").format.asciiOnly = false;
export function bibtex(records) {
  return new Cite(
    records.map((record, i) => ({
      ...record,
      id: String(i + 1),
      "citation-key": "riwaq" + (i + 1),
    })),
  ).format("bibtex");
}

function text(v) {
  return typeof v === "string" || typeof v === "number" ? String(v).trim() : "";
}
function names(list) {
  return Array.isArray(list)
    ? list
        .map(
          (n) =>
            text(n?.literal) ||
            [text(n?.family), text(n?.given)].filter(Boolean).join(", "),
        )
        .filter(Boolean)
        .join("; ")
    : text(list);
}
// Only copy public catalog metadata. Never restore IDs, attachments or account fields.
export function convert(r) {
  const row = {
    type: "2",
    title: text(r.title),
    author: names(r.author),
    translator: names(r.translator),
    year: text(r.issued?.["date-parts"]?.[0]?.[0]),
    edition: text(r.edition),
    language: text(r.language),
    isbn: text(r.ISBN) || text(r.ISSN),
    issue: text(r.issue),
    publisher: text(r.publisher),
    series: text(r["collection-title"]),
  };
  const extras = {
    "CSL type": r.type,
    editor: names(r.editor),
    container: r["container-title"],
    volume: r.volume,
    page: r.page,
    genre: r.genre,
    number: r.number,
    event: r["event-title"] || r.event,
    DOI: r.DOI,
    URL: /^https?:\/\//i.test(text(r.URL)) ? r.URL : "",
  };
  for (const [key, value] of Object.entries(extras))
    if (text(value)) row["extra:RIWAQ " + key] = text(value);
  return row;
}
export function parseReferences(data, ext) {
  const records =
    ext === "json"
      ? data
      : new Cite(data, {
          forceType: ext === "ris" ? "@ris/file" : "@bibtex/text",
        }).data;
  if (!records.length || !records.every((r) => r && typeof r.type === "string"))
    throw Error();
  return records.map(convert);
}
