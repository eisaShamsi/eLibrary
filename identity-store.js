import Dexie from "dexie";

// Separate annotations keyed by stable item ID and the exact credit.
export const db = new Dexie("riwaq-identities");
db.version(1).stores({ links: "[book+role+name+source],[source+value]" });
export const sources = {
  Wikidata: ["https://www.wikidata.org/wiki/", ""],
  VIAF: ["https://viaf.org/viaf/", "P214"],
  ISNI: ["https://isni.org/isni/", "P213"],
  ORCID: ["https://orcid.org/", "P496"],
};

export function identifier(source, input) {
  let id = String(input)
    .normalize("NFKC")
    .trim()
    .replace(/[٠-٩]/g, (x) => x.charCodeAt(0) - 1632)
    .replace(/[۰-۹]/g, (x) => x.charCodeAt(0) - 1776);
  const prefix = sources[source][0];
  if (id.startsWith(prefix)) id = id.slice(prefix.length).replace(/\/$/, "");
  id = id.toUpperCase();
  if (source === "Wikidata") return /^Q[1-9]\d{0,14}$/.test(id) ? id : "";
  if (source === "VIAF") return /^[1-9]\d{0,21}$/.test(id) ? id : "";
  // ISNI and ORCID both use ISO 7064 MOD 11-2.
  id = id.replace(/[\s-]/g, "");
  if (!/^\d{15}[0-9X]$/.test(id)) return "";
  let total = 0;
  for (const n of id.slice(0, 15)) total = ((total + Number(n)) * 2) % 11;
  const check = (12 - total) % 11;
  if (id[15] !== (check === 10 ? "X" : String(check))) return "";
  return source === "ORCID" ? id.match(/.{4}/g).join("-") : id;
}

export const linksChanged = () =>
  window.dispatchEvent(new Event("identities-edited"));
const key = (r) => [r.book, r.role, r.name, r.source];
export function validateLinks(rows) {
  if (!Array.isArray(rows) || rows.length > 100000)
    throw Error("Invalid identity set");
  return rows.map(({ book, role, name, source, value }) => {
    if (
      ![book, name, source, value].every(
        (v) => typeof v === "string" && v.length > 0 && v.length <= 4096,
      ) ||
      !["author", "translator", "contributors"].includes(role) ||
      !Object.hasOwn(sources, source) ||
      identifier(source, value) !== value
    )
      throw Error("Invalid identity");
    return { book, role, name, source, value };
  });
}
function matched(rows, books) {
  const index = new Map(books.map((b) => [b.syncId, b]));
  return rows.filter((r) => {
    const b = index.get(r.book);
    return (
      b &&
      String(b[r.role] || "")
        .split(/[;؛\n]+/u)
        .some((x) => x.normalize("NFC").replace(/\s+/gu, " ").trim() === r.name)
    );
  });
}
export async function snapshotLinks(books) {
  return validateLinks(
    matched(
      (await db.links.toArray()).filter((r) => r.value),
      books,
    ),
  );
}
export async function mergeLinks(input, books, active, restore = false) {
  const rows = matched(validateLinks(input), books);
  // Conflicting proposals for the same credit are ambiguous. Skip both.
  const unique = new Map();
  for (const row of rows) {
    const k = JSON.stringify(key(row));
    unique.set(
      k,
      unique.has(k) && unique.get(k)?.value !== row.value ? null : row,
    );
  }
  const candidates = [...unique.values()].filter(Boolean);
  return db.transaction("rw", db.links, async () => {
    const local = await db.links.bulkGet(candidates.map(key));
    const add = candidates.filter(
      (r, i) => !local[i] || (restore && !local[i].value),
    );
    if (!active()) return 0;
    if (add.length) await db.links.bulkPut(add);
    if (!active()) throw Error("Cancelled");
    return add.length;
  });
}
