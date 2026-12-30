import { fields, norm } from "./formats.js";
import { isbnKey } from "./growth-match.js";
import { catalogKey, westernDigits } from "./script-search.js";

const digits = (s) => westernDigits(norm(s));
const number = (s) => (/^\d+$/.test(s) ? Number(s) : NaN);
// Blank lists are unassessed. Count duplicate numbers separately, without
// treating the number of full copies as a multiplier for individual volumes.
export function inventory(total, raw) {
  const size = number(digits(total)),
    known = !!String(raw ?? "").trim();
  if (!Number.isInteger(size) || size < 1 || size > 10000)
    return { known, invalid: known };
  const counts = new Uint16Array(size + 1);
  if (!known) return { size, known };
  if (raw.length > 30000) return { known, invalid: true };
  let visits = 0;
  for (const token of digits(raw).split(/[,،;؛、]/)) {
    const m = token.trim().match(/^(\d+)(?:\s*[-–—]\s*(\d+))?$/);
    if (!m) return { known, invalid: true };
    const a = Number(m[1]),
      b = Number(m[2] ?? a);
    if (a < 1 || a > b || b > size || (visits += b - a + 1) > 30000)
      return { known, invalid: true };
    for (let i = a; i <= b; i++) counts[i]++;
  }
  const missing = [],
    duplicates = [];
  for (let i = 1; i <= size; i++)
    if (!counts[i]) missing.push(i);
    else if (counts[i] > 1) duplicates.push(i);
  return { known, size, missing, duplicates, owned: size - missing.length };
}
function ranges(list) {
  const parts = [];
  for (let i = 0; i < list.length; i++) {
    const first = list[i];
    while (list[i + 1] === list[i] + 1) i++;
    parts.push(first === list[i] ? first : first + "–" + list[i]);
  }
  return parts.join(", ");
}
export function template(row, edition) {
  const keys = [
    "title",
    "author",
    "type",
    "work",
    "authority",
    "series",
    "language",
  ];
  if (!edition)
    keys.push(
      "isbn",
      "edition",
      "publisher",
      "year",
      "part",
      "totalParts",
      "issue",
      "translator",
      "contributors",
      "pages",
      "volumes",
      "publicationCountry",
      "medium",
      "ddc",
      "lcc",
    );
  return Object.fromEntries(keys.filter((k) => row[k]).map((k) => [k, row[k]]));
}
export function bindHoldings(form, b, items, t, esc) {
  const f = form.elements,
    volume = form.querySelector("#volumeState"),
    quality = form.querySelector("#itemQuality");
  const owned = f.ownedVolumes;
  owned.placeholder = "1-3, 5, 5";
  owned.dir = "ltr";
  function draw() {
    const v = inventory(f.volumes.value, owned.value);
    const changed =
      owned.value !== String(b.ownedVolumes ?? "") ||
      f.volumes.value !== String(b.volumes ?? "");
    const invalid =
      t("ناقص أو غير صالح|Invalid or incomplete") +
      " · " +
      t(fields.volumes) +
      " 1–10000 · " +
      t(fields.ownedVolumes) +
      " 1-3, 5";
    owned.setCustomValidity(
      v.invalid && changed && owned.value.trim() ? invalid : "",
    );
    volume.replaceChildren();
    if (v.invalid) {
      volume.textContent = invalid;
      return;
    }
    if (!v.known) {
      if (v.size > 1)
        volume.textContent = t("غير محدد|Unknown") + " · 1–" + v.size;
      return;
    }
    volume.innerHTML =
      '<div class="sumLine"><strong>' +
      t("المتاح|Available") +
      " <bdi>" +
      v.owned +
      " / " +
      v.size +
      "</bdi></strong><bdi>" +
      Math.floor((v.owned * 100) / v.size) +
      '%</bdi></div><progress max="' +
      v.size +
      '" value="' +
      v.owned +
      '" aria-label="' +
      t("الاكتمال|Completeness") +
      '"></progress><div>' +
      (v.missing.length
        ? t("الناقص|Missing") +
          ' · <bdi dir="ltr">' +
          ranges(v.missing) +
          "</bdi>"
        : t("مكتمل|Complete")) +
      "</div>" +
      (v.duplicates.length
        ? "<div>" +
          t("التكرارات|Duplicates") +
          ' · <bdi dir="ltr">' +
          ranges(v.duplicates) +
          "</bdi></div>"
        : "");
    if (v.size <= 100) {
      const grid = document.createElement("div");
      grid.className = "volGrid";
      for (let i = 1; i <= v.size; i++) {
        const n = document.createElement("span"),
          missing = v.missing.includes(i),
          duplicate = v.duplicates.includes(i);
        n.textContent = (missing ? "− " : duplicate ? "+ " : "✓ ") + i;
        n.dir = "ltr";
        n.className = missing ? "absent" : duplicate ? "repeat" : "";
        grid.append(n);
      }
      volume.append(grid);
    }
  }
  const code = (s) =>
    s ? isbnKey(digits(s)) || digits(s).replace(/[\s-]/g, "") : "";
  // Build once per editor, on the first nonempty query.
  let index;
  function candidates(title, isbn) {
    if (!index) {
      index = new Map();
      for (const r of items) {
        if (r.id === b.id) continue;
        for (const k of [
          r.title && "t:" + catalogKey(r.title),
          r.isbn && "i:" + code(r.isbn),
        ]) {
          if (!k) continue;
          if (!index.has(k)) index.set(k, []);
          index.get(k).push(r);
        }
      }
    }
    return new Set([
      ...(index.get("t:" + title) || []),
      ...(index.get("i:" + isbn) || []),
    ]);
  }
  function inspect() {
    const title = catalogKey(f.title.value),
      isbn = code(f.isbn.value),
      author = catalogKey(f.author.value);
    const missing = ["author", "publisher", "year", "location"].filter(
      (k) => !f[k].value.trim(),
    );
    const matches = [],
      others = [];
    if (title || isbn)
      for (const r of candidates(title, isbn)) {
        const same = isbn && code(r.isbn) === isbn;
        if (
          !same &&
          (!title ||
            catalogKey(r.title) !== title ||
            (author && r.author && catalogKey(r.author) !== author))
        )
          continue;
        const different =
          [
            "edition",
            "part",
            "year",
            "publisher",
            "issue",
            "medium",
            "language",
          ].some(
            (k) => r[k] && f[k].value && norm(r[k]) !== norm(f[k].value),
          ) ||
          (isbn && r.isbn && !same);
        (different ? others : matches).push(r);
      }
    quality.innerHTML =
      (missing.length
        ? "<small>" +
          t("الناقص|Missing") +
          " · " +
          missing.map((k) => t(fields[k])).join(" · ") +
          "</small>"
        : "") +
      [
        [matches, t("تكرار محتمل|Possible duplicates")],
        [others, t("طبعات وترجمات|Editions and translations")],
      ]
        .map(([rows, label]) =>
          rows.length
            ? "<details open><summary>" +
              label +
              " (" +
              rows.length +
              ")</summary>" +
              rows
                .slice(0, 8)
                .map(
                  (r) =>
                    '<div dir="auto">' +
                    esc(
                      [
                        r.title,
                        r.author,
                        r.publisher,
                        r.year,
                        r.edition,
                        r.part,
                        r.isbn,
                        r.location,
                      ]
                        .filter(Boolean)
                        .join(" · "),
                    ) +
                    "</div>",
                )
                .join("") +
              "</details>"
            : "",
        )
        .join("");
  }
  let timer;
  form.addEventListener("input", (e) => {
    if (["volumes", "ownedVolumes"].includes(e.target.name)) draw();
    if (
      ![
        "isbn",
        "title",
        "author",
        "publisher",
        "year",
        "edition",
        "part",
        "issue",
        "language",
        "medium",
        "location",
      ].includes(e.target.name)
    )
      return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (form.isConnected) inspect();
    }, 220);
  });
  draw();
  inspect();
  return inspect;
}
