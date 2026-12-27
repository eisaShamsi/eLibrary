import { subjects } from "./classification.js";
import { norm, fields, choices } from "./formats.js";
import { amountText, countText } from "./regional.js";
import { medium } from "./copy-medium.js";
import { currencyBase, minorUnits, purchaseDate } from "./valuation.js";
import world from "./world.json";
export { world };

const key = (v) =>
  norm(v)
    .normalize("NFC")
    .replace(/[۰-۹]/g, (n) => n.charCodeAt(0) - 1776)
    .replace(/[\u064b-\u065fـ]/g, "")
    .replace(/\s+/g, " ");
const aliases = new Map();
for (const field of ["publicationCountry", "readingFinished"])
  for (const name of [field, ...fields[field].split("|")])
    aliases.set(key(name), field);
function optional(b) {
  const values = {
    publicationCountry: b.publicationCountry,
    readingFinished: b.readingFinished,
  };
  if (!values.publicationCountry || !values.readingFinished)
    for (const field in b)
      if (field.startsWith("extra:")) {
        const k = aliases.get(key(field.slice(6)));
        if (k && !values[k]) values[k] = b[field];
      }
  return values;
}
function year(value) {
  const raw = key(value);
  if (/^[1-9]\d{3}$/.test(raw)) return raw;
  if (/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(raw)) return raw.slice(0, 4);
  return purchaseDate(raw).slice(0, 4);
}
function geocoder(lang) {
  const index = new Map(),
    display = new Intl.DisplayNames(lang, { type: "region" });
  for (const code of Object.keys(world)) {
    index.set(key(code), code);
    index.set(key(world[code][0]), code);
  }
  for (const locale of new Set([
    lang,
    "ar",
    "en",
    "es",
    "fr",
    "de",
    "pt",
    "it",
    "ru",
    "zh",
    "ja",
    "hi",
    "tr",
    "fa",
    "ur",
  ])) {
    const dn = new Intl.DisplayNames(locale, { type: "region" });
    for (const code of Object.keys(world)) index.set(key(dn.of(code)), code);
  }
  for (const [name, code] of Object.entries({
    UAE: "AE",
    الإمارات: "AE",
    السعودية: "SA",
    UK: "GB",
    US: "US",
    USA: "US",
    مصر: "EG",
    대한민국: "KR",
  }))
    index.set(key(name), code);
  return (v) => {
    const code = index.get(key(v));
    return { code, label: code ? display.of(code) : String(v || "").trim() };
  };
}
function languages(lang) {
  const display = new Intl.DisplayNames(lang, { type: "language" });
  const map = new Map();
  for (const locale of new Set([lang, "ar", "en", "fr", "es"])) {
    const names = new Intl.DisplayNames(locale, { type: "language" });
    for (const code of "ar en fr es de ru hi fa zh ja ko ur pt it tr id bn nl sw he uk ms pl ta te vi el".split(
      " ",
    )) {
      map.set(key(names.of(code)), code);
      map.set(
        key(new Intl.DisplayNames(code, { type: "language" }).of(code)),
        code,
      );
    }
  }
  for (const [label, code] of Object.entries({
    عربي: "ar",
    انجليزي: "en",
    انكليزي: "en",
    انجليزية: "en",
    فرنسي: "fr",
    中文: "zh",
    العربيه: "ar",
  }))
    map.set(key(label), code);
  return (value) => {
    const text = String(value || "").trim(),
      code = map.get(key(text)) || text;
    if (/^[a-z]{2,3}(-[a-z\d]{2,8})*$/i.test(code))
      try {
        return display.of(code) || text;
      } catch {}
    return text;
  };
}
export function prepareInsights(books, lang, currencies) {
  const country = geocoder(lang),
    language = languages(lang),
    digits = new Map();
  return books.map((b) => {
    const extra = optional(b);
    const { code, label } = country(extra.publicationCountry);
    const raw = key(b.cost).replace("٫", ".");
    const base = currencyBase(b.currency);
    let cost;
    if (
      (!b.acquisition || b.acquisition === "0" || b.acquisition === "1") &&
      raw.length <= 60 &&
      /^\d+(\.\d+)?$/.test(raw) &&
      currencies.includes(base)
    ) {
      if (!digits.has(base))
        digits.set(
          base,
          new Intl.NumberFormat("en", {
            style: "currency",
            currency: base,
          }).resolvedOptions().maximumFractionDigits,
        );
      cost = {
        base,
        digits: digits.get(base),
        amount: minorUnits(raw, 1, digits.get(base)),
      };
    }
    const ddc = key(b.ddc),
      lcc = key(b.lcc).toUpperCase();
    return {
      b,
      code,
      country: label,
      language: language(b.language),
      acquired: year(b.purchase),
      published: year(b.year),
      finished: year(extra.readingFinished),
      status: String(b.status || "0"),
      format: medium(b),
      ddc: /^\d{3}(?:[.,\s/]|$)/.test(ddc) ? ddc[0] + "00" : "",
      lcc:
        /^[A-Z]{1,3}(?:[\s\d.]|$)/.test(lcc) &&
        Object.hasOwn(subjects.lcc, lcc[0])
          ? lcc[0]
          : "",
      cost,
    };
  });
}
export function analyze(rows, t) {
  const missing = t("غير محدد أو غير صالح|Missing or invalid");
  function group(label, by, mode = "count", names = null, subset = rows) {
    const data = new Map();
    if (names) for (const k of Object.keys(names).sort()) data.set(k, []);
    for (const r of subset) {
      const k = by(r) || "";
      if (!data.has(k)) data.set(k, []);
      data.get(k).push(r);
    }
    const values = Array.from(data, ([id, items]) => ({
      id,
      items,
      label: !id ? missing : names ? id + " · " + t(names[id]) : id,
      n: items.length,
    }));
    values.sort(
      (a, b) =>
        Number(!a.id) - Number(!b.id) ||
        (mode === "year" ? a.id.localeCompare(b.id) : b.n - a.n),
    );
    return { label, values };
  }
  const classes = Object.keys(subjects).map((k) =>
    group(t(fields[k]), (r) => r[k], "count", subjects[k]),
  );
  const read = rows.filter((r) => r.status === "2");
  const interests = group(
    t("المؤلفون الأعلى تقييماً وتكراراً|Frequent and highly rated authors"),
    (r) => r.b.author?.trim(),
  );
  interests.values = interests.values.filter((g) => g.id);
  for (const g of interests.values) {
    const top = g.items.filter((r) => Number(r.b.rating) >= 4).length;
    g.score = g.n + top * 2;
    g.note = t("تقييم 4 أو 5|Rated 4 or 5") + " · " + countText(top);
  }
  interests.values.sort((a, b) => b.score - a.score);
  const acquisition = group(
    t("الاقتناء السنوي|Annual acquisitions"),
    (r) => r.acquired,
    "year",
  );
  let total = 0;
  for (const g of acquisition.values)
    if (g.id) {
      total += g.n;
      g.note = t("تراكمي|Cumulative") + " · " + countText(total);
    }
  const priced = rows.filter((r) => r.cost);
  const money = group(
    t("تكلفة الشراء حسب العملة|Purchase cost by currency"),
    (r) => r.cost.base,
    "count",
    null,
    priced,
  );
  // Only recorded, priced purchases contribute to either financial series.
  const years = [];
  function amount(g) {
    const { base, digits } = g.items[0].cost;
    g.sum = g.items.reduce((s, r) => s + r.cost.amount, 0n);
    g.note = base + " " + amountText(g.sum, digits);
  }
  for (const g of money.values) {
    amount(g);
    const yearGroup = group(g.id, (r) => r.acquired, "year", null, g.items);
    yearGroup.values.forEach(amount);
    yearGroup.financial = true;
    years.push(yearGroup);
  }
  return {
    classes,
    interests,
    acquisition,
    money,
    years,
    priced,
    read,
    publication: group(
      t("سنة النشر|Publication year"),
      (r) => r.published,
      "year",
    ),
    countries: group(t(fields.publicationCountry), (r) => r.country),
    languages: group(t(fields.language), (r) => r.language),
    status: group(t(fields.status), (r) =>
      t(choices.status[r.status] || choices.status[0]),
    ),
    finished: group(
      t("قراءات مكتملة حسب السنة|Completions by year"),
      (r) => r.finished,
      "year",
      null,
      read,
    ),
    media: group(t(fields.medium), (r) => t(choices.medium[r.format])),
    ratings: group(t(fields.rating), (r) =>
      r.b.rating ? String(r.b.rating) : "",
    ),
  };
}
