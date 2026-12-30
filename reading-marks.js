import Dexie from "dexie";
import { bookLibrary } from "./title.js";
const db = new Dexie("riwaq-page-notes");
db.version(1).stores({ entries: "++id,source" });
const source = (b) => bookLibrary(b) + ":" + b.digital.hash;
export const marks = (b) =>
  db.entries.where("source").equals(source(b)).toArray();
export const insert = (b, entry) =>
  db.entries.add({ ...entry, source: source(b) });
export const remove = (id) => db.entries.delete(id);
export async function projectMarks(books) {
  const bySource = new Map();
  for (const b of books.values()) {
    if (!b.digital?.hash || !b.syncId) continue;
    const k = source(b);
    if (!bySource.has(k)) bySource.set(k, []);
    bySource.get(k).push(b);
  }
  const rows = await db.entries
    .where("source")
    .anyOf([...bySource.keys()])
    .toArray();
  return rows
    .filter((r) => r.quote)
    .flatMap((r) => bySource.get(r.source).map((b) => ({ b, r })));
}

export function libraryMarks(library) {
  return db.entries.where("source").startsWith(library+":").toArray();
}
// Preserve the existing auto-increment IDs. Never import a remote row ID.
export const markKey = r => JSON.stringify([r.source,r.page,r.start,r.quote,r.note]);
export async function addMissingMarks(library, incoming, active) {
  return db.transaction("rw",db.entries,async()=>{
    const known=new Set((await libraryMarks(library)).map(markKey));
    const additions=[];
    for(const r of incoming){
      const key=markKey(r);
      if(!known.has(key)){additions.push(r);known.add(key)}
    }
    if(!active())throw Error("Disconnected");
    if(additions.length)await db.entries.bulkAdd(additions);
    if(!active())throw Error("Disconnected");
  });
}
