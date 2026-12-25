// Allowlist both sides. Never send local IDs, user images or ownership fields.
export const keys = [
  "title",
  "author",
  "isbn",
  "year",
  "edition",
  "publisher",
  "language",
];
export const project = (b) => ({
  ...Object.fromEntries(keys.map((k) => [k, String(b[k] ?? "").trim()])),
  ...marketField(
    b.digital?.platform === "apple" ? b.digital.market : b.appleMarket,
  ),
});
function marketField(country) {
  return typeof country === "string" && /^[A-Z]{2}$/.test(country)
    ? { appleMarket: country }
    : {};
}
export const sources = (p) => ({
  ...(p.appleBooks === true ? marketField(p.appleMarket) : {}),
  ...Object.fromEntries(
    ["arabic", "archive", "google", "shamela", "appleBooks"].map((k) => [
      k,
      p[k] === true,
    ]),
  ),
});
export const safeImage = (url) =>
  typeof url === "string" &&
  /^https:\/\/(?:covers\.openlibrary\.org|archive\.org|books\.google\.com|books\.googleusercontent\.com|downloads\.hindawi\.org|is\d+[a-z0-9-]*\.mzstatic\.com)\//i.test(
    url,
  );
export function filterResults(rows) {
  return rows.slice(0, 32).map((row) => {
    const entry = {};
    for (const k of [
      ...keys,
      "series",
      "pages",
      "translator",
      "contributors",
      "lcc",
      "ddc",
      "provider",
    ]) {
      if (["string", "number"].includes(typeof row[k]))
        entry[k] = String(row[k]).slice(0, 1000);
    }
    for (const k of ["manual", "exactISBN", "multiple"])
      if (row[k] === true) entry[k] = true;
    if (Array.isArray(row.authors))
      entry.authors = row.authors
        .filter((x) => typeof x === "string")
        .slice(0, 20)
        .map((x) => x.slice(0, 200));
    if (safeImage(row.cover)) entry.cover = row.cover;
    if (
      typeof row.link === "string" &&
      /^https:\/\/(?:archive\.org|books\.google\.com|www\.safahat\.org|shamela\.ws|books\.apple\.com)\//.test(
        row.link,
      )
    )
      entry.link = row.link;
    return entry;
  });
}
