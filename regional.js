// Display only. Persisted dates, input values, currency math and identifiers stay canonical.
const formats = new Map();
export const defaultRegion = (tag) => (tag === "ar" ? "ar-AE" : tag || "en");
// Override any saved numbering-system extension without changing language, calendar or grouping.
const western = (tag) =>
  new Intl.Locale(tag, { numberingSystem: "latn" }).toString();
export function region(code, type, tag) {
  const fallback = defaultRegion(tag);
  if (!code) return western(fallback);
  const [canonical] = Intl.getCanonicalLocales(code);
  const service = type === "date" ? Intl.DateTimeFormat : Intl.NumberFormat;
  if (!canonical || !service.supportedLocalesOf(canonical).length)
    throw RangeError();
  return western(canonical);
}
function selected(type) {
  const tag = globalThis.document?.documentElement.lang || "en";
  try {
    return region(
      globalThis.localStorage?.getItem("riwaq." + type + "Locale"),
      type,
      tag,
    );
  } catch {
    return western(defaultRegion(tag));
  }
}
export const numberLocale = () => selected("number");
export const dateLocale = () => selected("date");
function formatter(type, options) {
  const code = selected(type),
    key = JSON.stringify([type, code, options]);
  if (!formats.has(key)) {
    const Service = type === "date" ? Intl.DateTimeFormat : Intl.NumberFormat;
    formats.set(key, new Service(code, options));
  }
  return formats.get(key);
}
export const countText = (n) => formatter("number").format(n);
export function dateText(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return value;
  const date = new Date(value);
  if (!Number.isFinite(+date) || date.toISOString().slice(0, 10) !== value)
    return value;
  return formatter("date", { timeZone: "UTC", dateStyle: "medium" }).format(
    date,
  );
}
export function amountText(value, digits) {
  // Format the exact decimal, even when the minor-unit total exceeds MAX_SAFE_INTEGER.
  const unsigned = (value < 0n ? -value : value)
    .toString()
    .padStart(digits + 1, "0");
  const decimal =
    (value < 0n ? "-" : "") +
    (digits
      ? unsigned.slice(0, -digits) + "." + unsigned.slice(-digits)
      : unsigned);
  return formatter("number", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(decimal);
}
