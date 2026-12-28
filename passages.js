import { foldScript } from "./script-search.js";
// Only derived page keys are cached. Never normalize the source record.
const letters = /\p{Script=Latin}/u;
function indexed(text, flexible, multilingual = false) {
  let value = "",
    offset = 0,
    latin = false;
  const offsets = [];
  for (const char of text) {
    const start = offset;
    offset += char.length;
    const part = flexible ? char.normalize("NFKD").toLowerCase() : char;
    for (let s of part) {
      if (flexible) {
        if (!/\p{M}/u.test(s)) latin = letters.test(s);
        if (
          (latin && /\p{M}/u.test(s)) ||
          /[\u064b-\u065f\u0670ـ\u00ad]/u.test(s)
        )
          continue;
        if (/[٠-٩۰-۹]/.test(s)) s = String(s.charCodeAt(0) % 16);
        if (s === "ß") s = "ss";
        if (s === "ς") s = "σ";
        if (multilingual && s.charCodeAt(0) > 127) s = foldScript(s);
      }
      if (/\s/u.test(s)) {
        if (value.endsWith(" ")) continue;
        s = " ";
      }
      value += s;
      for (let i = 0; i < s.length; i++) offsets.push(start);
    }
  }
  offsets.push(text.length);
  return { value, offsets };
}
export const searchKey = (text) => indexed(text, true).value;
export function matcher(query, flexible, whole = false) {
  const needle = indexed(query, flexible, true).value.trim();
  if (!needle) return null;
  const segmenter =
    whole && typeof Intl.Segmenter === "function"
      ? new Intl.Segmenter(undefined, { granularity: "word" })
      : null;
  return function* matches(text) {
    const { value, offsets } = indexed(text, flexible, true);
    let boundaries;
    for (
      let pos = value.indexOf(needle);
      pos >= 0;
      pos = value.indexOf(needle, pos + needle.length)
    ) {
      const end = pos + needle.length;
      // A decomposed character or ligature must not produce a partial highlight.
      if (
        offsets[pos] === offsets[pos - 1] ||
        offsets[end] === offsets[end - 1]
      )
        continue;
      if (whole) {
        if (segmenter) {
          boundaries ??= new Set([
            value.length,
            ...Array.from(segmenter.segment(value), (x) => x.index),
          ]);
          if (!boundaries.has(pos) || !boundaries.has(end)) continue;
        } else if (
          /[\p{L}\p{M}\p{N}_]$/u.test(value.slice(0, pos)) ||
          /^[\p{L}\p{M}\p{N}_]/u.test(value.slice(end))
        )
          continue;
      }
      yield { from: offsets[pos], to: offsets[end] };
    }
  };
}
// TXT and EPUB pages are artificial. Include adjacent context, but assign
// each hit only to the page on which it starts.
export function* pageMatches(matches, sections, page) {
  const body = sections[page - 1];
  const prefix = sections[page - 2]?.slice(-48) || "";
  const text = body + (sections[page]?.slice(0, 500) || "");
  for (const hit of matches(prefix + text)) {
    const from = hit.from - prefix.length;
    if (from >= body.length) break;
    if (from >= 0) yield { text, from, to: hit.to - prefix.length };
  }
}
export async function pdfText(doc, page) {
  const pdf = await doc.getPage(page);
  const content = await pdf.getTextContent();
  return content.items
    .map((item) => (item.str ?? "") + (item.hasEOL ? " " : ""))
    .join("");
}
export function excerpt(target, text, from, to) {
  const mark = document.createElement("mark");
  mark.textContent = text.slice(from, to);
  target.replaceChildren(
    text.slice(Math.max(0, from - 55), from),
    mark,
    text.slice(to, to + 55),
  );
  return mark;
}
