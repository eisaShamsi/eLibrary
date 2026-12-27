import { medium, textFormats } from "./copy-medium.js";
import { models } from "./ocr-languages.js";

const codes = {
  ar: "ara",
  en: "eng",
  fr: "fra",
  es: "spa",
  de: "deu",
  it: "ita",
  pt: "por",
  ru: "rus",
  hi: "hin",
  ur: "urd",
  fa: "fas",
  tr: "tur",
  zh: "chi_sim",
  ja: "jpn",
  ko: "kor",
  he: "heb",
  bn: "ben",
  id: "ind",
};
const aliases = new Map();
for (const [lang, key] of Object.entries(codes)) {
  for (const tag of [key, lang, models[key]])
    aliases.set(tag.toLowerCase(), key);
  for (const locale of ["ar", "en", "fr", "es"]) {
    try {
      const name = new Intl.DisplayNames(locale, { type: "language" }).of(lang);
      aliases.set(name.toLowerCase(), key);
    } catch {
      /* Native names and ISO codes still work. */
    }
  }
}
export function languagesFor(book, defaults, auto) {
  if (!defaults.length || book.digital.format !== "PDF") return [];
  if (!auto) return defaults;
  const tags = String(book.language || "")
    .toLowerCase()
    .split(/[,،;؛/+]/)
    .map((s) => s.trim())
    .map((s) => aliases.get(s) || aliases.get(s.split(/[-_]/)[0]))
    .filter(Boolean);
  return tags.length ? [...new Set(tags)].slice(0, 2) : defaults;
}
export function planIndex(books, format = "") {
  const unique = new Map();
  let missing = 0,
    duplicates = 0;
  for (const book of books) {
    const d = book.digital;
    if (format && d?.format !== format) continue;
    if (!d?.hash || !textFormats.includes(d.format)) {
      if (medium(book) === "1") missing++;
      continue;
    }
    if (unique.has(d.hash)) {
      duplicates++;
      continue;
    }
    unique.set(d.hash, book);
  }
  const files = [...unique.values()].sort(
    (a, b) =>
      Number(a.digital.format === "PDF") - Number(b.digital.format === "PDF") ||
      a.digital.bytes - b.digital.bytes,
  );
  return { files, missing, duplicates };
}
export function reusable(row, d, langs) {
  return (
    row?.version === 1 &&
    row.bytes === d.bytes &&
    row.format === d.format &&
    Array.isArray(row.sections) &&
    row.sections.length > 0 &&
    (!langs.length ||
      row.models === langs.join("+") ||
      (!row.ocr?.length && row.sections.every((s) => s.trim())))
  );
}
let busy = false;
export async function exclusiveIndex(work) {
  if (busy) return false;
  busy = true;
  try {
    if (navigator.locks?.request)
      return await navigator.locks.request(
        "riwaq-local-index",
        { ifAvailable: true },
        async (lock) => {
          if (!lock) return false;
          await work();
          return true;
        },
      );
    await work();
    return true;
  } finally {
    busy = false;
  }
}
