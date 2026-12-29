import { reference } from "./references.js";

const citation = /⟦([0-9a-f]{12})⟧/g;
const issue = "بحاجة إلى دليل|Needs evidence";
const unavailable = "غير متاح|Unavailable";
const invalid = "ناقص أو غير صالح|Missing or invalid";

export function paragraphs(text) {
  // Treat a citation immediately after punctuation as belonging to that sentence.
  const parts = [];
  const re =
    /[^.!?؟。！？\n]+(?:[.!?؟。！？]+|(?=\n|$))(?:[ \t]*⟦[a-f0-9]{12}⟧)*/gu;
  for (const match of text.matchAll(re))
    parts.push({ text: match[0], offset: match.index });
  return parts;
}
function checks(card, b, t) {
  if (!card || !b) return [t(unavailable)];
  const labels = [];
  const { csl } = reference(b);
  if (!b.title?.trim()) labels.push(t("العنوان|Title"));
  if (!b.author?.trim()) labels.push(t("المؤلف|Author"));
  if (!/\d{4}/.test(b.year || "")) labels.push(t("السنة|Year"));
  if (
    csl.DOI &&
    !/^10\.\d{4,9}\/\S+$/i.test(
      csl.DOI.replace(/^https?:\/\/(?:dx\.)?doi\.org\//i, ""),
    )
  )
    labels.push("DOI");
  if (csl.type === "article-journal" && !csl["container-title"])
    labels.push(t("المصدر|Source"));
  if (card.quote && !card.locator.trim()) labels.push(t("الصفحة|Page"));
  if (card.quote && !card.checked)
    labels.push(t("راجعت الأصل|Checked against original"));
  if (card.hash && b.digital?.hash && card.hash !== b.digital.hash)
    labels.push(t("الأصل|Original"));
  return labels;
}
export function review(data, books, t) {
  const entries = [],
    anchors = new Map(),
    problems = [];
  for (const [i, ch] of data.chapters.entries())
    for (const [j, s] of ch.sections.entries()) {
      for (const [k, card] of s.cards.entries()) {
        const entry = { i, j, k, ch, s, card, book: books.get(card.ref) };
        entries.push(entry);
        if (card.anchor) anchors.set(card.anchor, entry);
      }
    }
  for (const [i, ch] of data.chapters.entries())
    for (const [j, s] of ch.sections.entries()) {
      const push = (offset, text, label, where = { i, j }) =>
        problems.push({ offset, text, label, ...where });
      for (const { text, offset } of paragraphs(s.text)) {
        if (text.match(citation) || /[?؟？]\s*$/u.test(text)) continue;
        const words = text.match(/[\p{L}\p{N}]+/gu) || [];
        if (
          words.length >= 7 ||
          /\p{N}.*[%٪]/u.test(text) ||
          (/[\p{Script=Han}\p{Script=Thai}\p{Script=Hiragana}]/u.test(text) &&
            text.trim().length >= 12)
        )
          push(offset, text.trim(), t(issue));
      }
      for (const match of s.text.matchAll(citation)) {
        const entry = anchors.get(match[1]);
        const flags = checks(entry?.card, entry?.book, t);
        if (flags.length)
          push(
            match.index,
            entry?.book?.title || match[0],
            flags.join(" · "),
            entry
              ? { i: entry.i, j: entry.j, k: entry.k, offset: null }
              : undefined,
          );
      }
      if (broken(s.text))
        push(0, s.title, t(invalid) + " · " + t("الاستشهادات|Citations"));
    }
  return { entries, problems };
}
export function broken(text) {
  return /[⟦⟧]/.test(text.replace(citation, ""));
}
