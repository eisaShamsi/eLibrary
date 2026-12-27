import Dexie from "dexie";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";

// Keep the v1 tables and IDs, including pre-sync quotations.
export const researchDB = new Dexie("riwaq-research");
researchDB.version(1).stores({ files: "hash", quotes: "++id" });
const table = researchDB.quotes;
function clean(row) {
  const string = (x, limit = 100000) => {
    if (typeof x !== "string" || x.length > limit)
      throw Error("Invalid quotation");
    return x;
  };
  const fields = {};
  for (const key of ["TY", "AU", "TI", "PY", "ET", "PB", "SN"]) {
    const v = row.fields?.[key];
    if (v != null)
      fields[key] = string(typeof v === "number" ? String(v) : v, 20000);
  }
  if (!row.quote?.trim() || !row.reference?.trim())
    throw Error("Empty quotation");
  return {
    quote: string(row.quote),
    reference: string(row.reference),
    library: string(row.library ?? "", 20000),
    fields,
  };
}
const key = (row) =>
  bytesToHex(sha256(new TextEncoder().encode(JSON.stringify(clean(row)))));
export const visibleQuotes = () =>
  table.filter((row) => !row.dismissed).toArray();
export async function quoteSnapshot() {
  return (await visibleQuotes()).map(clean);
}
export function validateQuotes(rows) {
  if (!Array.isArray(rows) || rows.length > 50000)
    throw Error("Invalid notebook");
  return rows.map(clean);
}
export function changedQuotes() {
  window.dispatchEvent(new Event("quotes-edited"));
}
export async function removeQuote(row) {
  // An incoming snapshot must not resurrect locally removed text.
  await table.put({ id: row.id, dismissed: key(row) });
  changedQuotes();
}
export async function mergeQuotes(input, alive, restore = false) {
  const rows = validateQuotes(input);
  return researchDB.transaction("rw", table, async () => {
    const local = await table.toArray(),
      seen = new Set(),
      dismissed = new Map();
    for (const row of local) {
      if (row.dismissed) dismissed.set(row.dismissed, row.id);
      else seen.add(key(row));
    }
    const additions = [];
    for (const row of rows) {
      const id = key(row);
      if (seen.has(id) || (!restore && dismissed.has(id))) continue;
      seen.add(id);
      additions.push(
        dismissed.has(id) ? { ...row, id: dismissed.get(id) } : row,
      );
    }
    if (!alive()) return 0;
    if (additions.length) await table.bulkPut(additions);
    if (!alive()) throw Error("Cancelled");
    return additions.length;
  });
}
