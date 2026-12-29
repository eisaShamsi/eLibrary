import { reference } from "./references.js";
import { question, evidence } from "./semantic.js";
import { catalogKey } from "./script-search.js";

// Extract source sentences verbatim. A rhetorical cue affects ranking, never stance.
const cue =
  /لأن|لان |لذلك|نتيجة|بسبب|لكن |يشير|تشير|يدل|نستنتج|بناء على|because|therefore|however|suggests|indicates|evidence|conclude|car |donc |cependant|porque|por tanto|sin embargo|deshalb|daher|somit|infatti|portanto|поэтому|однако|因此|所以|結果|ゆえに|따라서|نتیجه|क्योंकि|সুতরাং|dolayısıyla|karena|لذا|כי |เพราะ|vì vậy|kwa hiyo|dahil|omdat|dlatego|எனவே|അതിനാൽ/iu;
export function extract(text, topic, limit = 3) {
  const q = question(topic),
    ranked = [];
  const segments = globalThis.Intl?.Segmenter
    ? new Intl.Segmenter(undefined, { granularity: "sentence" }).segment(text)
    : text.matchAll(/[^.!?؟。！？\n]+[.!?؟。！？]?/gu);
  for (const part of segments) {
    const sentence = (part.segment || part[0]).trim();
    if (!sentence) continue;
    const m = evidence(q);
    m.scan(sentence, "page", 9, 1);
    const hit = m.result();
    if (!hit) continue;
    const start = Math.max(0, hit.best.from - 170);
    ranked.push({
      text: sentence.slice(start, start + 510),
      score: hit.coverage * 10 + Number(cue.test(sentence)) * 3,
      keys: hit.proofs.map((p) => p.key),
    });
  }
  return ranked.sort((a, b) => b.score - a.score).slice(0, limit);
}

export function assess(data, books, analyse) {
  const groups = [],
    works = new Map(),
    concepts = new Map();
  for (const [ci, ch] of data.chapters.entries())
    for (const [si, s] of ch.sections.entries()) {
      const stats = analyse(s, books);
      const rows = stats.verified.map((c) => {
        const book = books.get(c.ref);
        works.set(c.ref, book);
        const row = { c, book, ci, si, card: s.cards.indexOf(c) };
        for (const key of question(c.quote).keys.slice(0, 100)) {
          if (
            [
              "لم",
              "لن",
              "كان",
              "كانت",
              "بين",
              "تكن",
              "did",
              "not",
              "are",
              "was",
              "were",
            ].includes(key) ||
            key.length < 2 ||
            /^\d+$/.test(key)
          )
            continue;
          if (!concepts.has(key)) concepts.set(key, new Map());
          concepts.get(key).set(c.ref, row);
        }
        return row;
      });
      const names = (p) =>
        new Set(
          rows
            .filter((r) => r.c.position === p)
            .map((r) =>
              catalogKey(r.book.author || r.book.work || r.book.title),
            ),
        );
      const agree = names(1).size >= 2 || names(2).size >= 2;
      const clash = [...names(1)].some((a) =>
        [...names(2)].some((b) => a !== b),
      );
      groups.push({ ch, s, ci, si, stats, rows, agree, clash });
    }
  const links = [...concepts]
    .sort((a, b) => b[1].size - a[1].size)
    .slice(0, 16);
  function counts(key) {
    const d = new Map();
    for (const b of works.values()) {
      const v = String(b[key] || "").trim();
      d.set(v, (d.get(v) || 0) + 1);
    }
    return [...d].sort((a, b) => b[1] - a[1]);
  }
  return { groups, works, links, counts };
}
export function risExport(books, locators = []) {
  const safe = (x) =>
    String(x)
      .replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ")
      .trim();
  return (
    books
      .map((b, index) => {
        const {
          ris: { TY, ...tags },
        } = reference(b);
        const lines = ["TY  - " + TY];
        const field = (tag, v) => {
          if (v && safe(v)) lines.push(tag + "  - " + safe(v));
        };
        field("TI", b.title);
        for (const author of String(b.author || "").split(/[;؛]/))
          field("AU", author);
        for (const tr of String(b.translator || "").split(/[;؛]/))
          field("A4", tr);
        for (const [tag, key] of Object.entries({
          PY: "year",
          PB: "publisher",
          SN: "isbn",
          ET: "edition",
          ...(tags.T2 ? {} : { T2: "series" }),
          LA: "language",
        }))
          field(tag, b[key]);
        for (const [tag, value] of Object.entries(tags))
          for (const v of tag === "A2" ? value.split(/[;؛]/) : [value])
            field(tag, v);
        field("N1", locators[index]);
        return [...lines, "ER  -"].join("\r\n");
      })
      .join("\r\n\r\n") + "\r\n"
  );
}
