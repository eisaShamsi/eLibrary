import Dexie from "dexie";
const db = new Dexie("riwaq-local-embeddings");
db.version(1).stores({ entries: "id,saved" });
export async function vectorId(text) {
  const bytes = new TextEncoder().encode(
    "e5-761b726d-q8-mean-v1:passage: " + text,
  );
  return Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
}
export async function reuseVector(text, encode, table = db.entries) {
  const id = await vectorId(text);
  const prior = await table.get(id);
  if (
    prior?.vector instanceof Float32Array &&
    prior.vector.length === 384 &&
    prior.vector.every(Number.isFinite)
  )
    return prior.vector;
  const vector = await encode();
  await table.put({ id, vector, saved: Date.now() });
  return vector;
}
export async function trimIndex() {
  const n = await db.entries.count();
  if (n > 25000)
    await db.entries
      .orderBy("saved")
      .limit(n - 24000)
      .delete();
}
export async function clearIndex() {
  await db.entries.clear();
}
