import ieee from "./csl/ieee.csl?raw";
import nature from "./csl/nature.csl?raw";
import { reference } from "./references.js";
import CSL from "citeproc";
import apa from "./csl/apa.csl?raw";
import chicago from "./csl/chicago-author-date.csl?raw";
import mla from "./csl/modern-language-association.csl?raw";
import en from "./csl/en-US.xml?raw";
import ar from "./csl/ar.xml?raw";
import { wordPackage } from "./formats.js";

function people(value) {
  return String(value || "")
    .split(/[;؛]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      // Keep names in their original order unless family and given names are explicitly separated.
      const [family, given] = s.split(/[,،]\s*/);
      return given ? { family, given } : { literal: s };
    });
}
export function record(b) {
  const { csl } = reference(b);
  const year = String(b.year || "").match(/\b\d{4}\b/);
  return {
    id: b.syncId,
    ...csl,
    editor: csl.editor ? people(csl.editor) : undefined,
    title: b.title,
    author: people(b.author),
    translator: people(b.translator),
    edition: b.edition ? String(b.edition) : undefined,
    publisher: b.publisher,
    ...(/^(periodical|article-journal)$/.test(csl.type)
      ? { ISSN: b.isbn }
      : { ISBN: b.isbn }),
    "collection-title": b.series,
    language: b.language,
    issued: year ? { "date-parts": [[Number(year[0])]] } : undefined,
  };
}
export function citations(cards, books, style, inline = true) {
  const sources = new Map();
  for (const c of cards)
    if (books.has(c.ref)) sources.set(c.ref, record(books.get(c.ref)));
  const cites = new Map(),
    bibliography = [];
  if (!sources.size) return { cites, bibliography };
  const engine = new CSL.Engine(
    {
      retrieveItem: (id) => sources.get(id),
      retrieveLocale: (locale) => (locale.startsWith("ar") ? ar : en),
    },
    [apa, chicago, mla, ieee, nature][style],
    document.documentElement.lang === "ar" ? "ar" : "en-US",
    true,
  );
  engine.setOutputFormat("text");
  engine.updateItems([...sources.keys()]);
  const order = [];
  for (const c of inline ? cards : []) {
    if (!sources.has(c.ref)) continue;
    order.push(c);
    const item = { id: c.ref };
    if (c.locator) {
      item.locator = c.locator;
      item.label =
        c.hash && !c.pdf && books.get(c.ref).digital?.format !== "PDF"
          ? "section"
          : "page";
    }
    const updates = engine.appendCitationCluster({
      citationItems: [item],
      properties: { noteIndex: 0 },
    });
    for (const [i, text] of updates) cites.set(order[i], text);
  }
  for (const line of engine.makeBibliography()[1])
    bibliography.push(line.trim());
  return { cites, bibliography };
}
const escape = (s) =>
  String(s)
    .replace(
      /[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu,
      "",
    )
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
export function documentFile(lines) {
  const xml = lines
    .flatMap(([s, size = 24]) =>
      String(s || "")
        .split(/\r?\n/)
        .map((line) => {
          const letter = line.match(/\p{L}/u)?.[0] || "";
          const rtl = letter
            ? /[\u0590-\u08ff]/u.test(letter)
            : document.documentElement.dir === "rtl";
          const heading = size > 24;
          return (
            "<w:p><w:pPr>" +
            (heading ? "<w:keepNext/>" : "") +
            (rtl ? "<w:bidi/>" : "") +
            '<w:spacing w:after="110" w:line="320" w:lineRule="auto"/>' +
            (heading
              ? '<w:outlineLvl w:val="' +
                (size >= 36 ? 0 : size >= 30 ? 1 : 2) +
                '"/>'
              : "") +
            '</w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:cs="Arial"/>' +
            (heading ? "<w:b/><w:bCs/>" : "") +
            '<w:color w:val="' +
            (heading ? "104F49" : "203735") +
            '"/><w:sz w:val="' +
            size +
            '"/><w:szCs w:val="' +
            size +
            '"/>' +
            (rtl ? "<w:rtl/>" : "") +
            '</w:rPr><w:t xml:space="preserve">' +
            escape(line) +
            "</w:t></w:r></w:p>"
          );
        }),
    )
    .join("");
  return new Blob(
    [
      wordPackage(
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
          xml +
          '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1200" w:left="1250" w:bottom="1200" w:right="1250"/></w:sectPr></w:body></w:document>',
      ),
    ],
    {
      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    },
  );
}
