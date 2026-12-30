import Dexie from "dexie";
import { libraryMarks, markKey, addMissingMarks } from "./reading-marks.js";
import { sessions, mergeSessions, recentDays } from "./reading-life.js";
import { seal, unseal, requireValid as check } from "./archive-codec.js";

const db = new Dexie("riwaq-memory");
db.version(1).stores({ notes: "uid,library", cards: "uid,library" });
export const notes = (id) => db.notes.where("library").equals(id).toArray();
export const addNote = (row) =>
  db.notes.add({ ...row, created: Date.now(), uid: crypto.randomUUID() });
export const deleteNote = (uid) => db.notes.delete(uid);
export const cards = (id) => db.cards.where("library").equals(id).toArray();
export const saveCard = (row) => db.cards.put(row);
export const deleteCard = (uid) => db.cards.delete(uid);
const max = 16 * 1024 * 1024;
function string(v, n = 10000) {
  check(typeof v === "string" && v.length <= n);
  return v;
}
function int(v, lo = 0, hi = 1e8) {
  check(Number.isSafeInteger(v) && v >= lo && v <= hi);
  return v;
}
function uuid(s) {
  check(typeof s === "string" && /^[a-f0-9-]{36}$/.test(s));
  return s;
}
function hash(s) {
  check(typeof s === "string" && /^[a-f0-9]{64}$/.test(s));
  return s;
}
function validate(data, id) {
  check(data?.format === "riwaq-memory-1" && data.library === id);
  for (const a of [data.notes, data.marks, data.sessions])
    check(Array.isArray(a) && a.length <= 50000);
  const days = new Set(recentDays());
  return {
    format: data.format,
    library: id,
    notes: data.notes.map((r) => ({
      uid: uuid(r.uid),
      created: int(r.created, 0, Number.MAX_SAFE_INTEGER),
      library: id,
      book: string(r.book, 128),
      title: string(r.title, 20000),
      author: string(r.author, 20000),
      note: string(r.note),
    })),
    marks: data.marks.map((r) => {
      const src = string(r.source, 110);
      check(src.startsWith(id + ":"));
      hash(src.slice(String(id).length + 1));
      return {
        source: src,
        page: int(r.page, 1),
        start: int(r.start),
        quote: string(r.quote, 100000),
        note: string(r.note, 3000),
      };
    }),
    sessions: data.sessions
      .map((r) => ({
        uid: uuid(r.uid),
        day: string(r.day, 10),
        ms: int(r.ms, 1),
        hash: hash(r.hash),
      }))
      .filter((r) => days.has(r.day)),
  };
}
function union(a, b, id) {
  const combine = (rows, key) => {
    const map = new Map();
    for (const row of rows) {
      const k = key(row),
        old = map.get(k);
      if (old && row.ms) {
        check(old.hash === row.hash);
        if (row.ms <= old.ms) continue;
      } else if (old) check(JSON.stringify(row) === JSON.stringify(old));
      map.set(k, row);
    }
    return [...map.values()];
  };
  const result = {
    format: "riwaq-memory-1",
    library: id,
    notes: combine([...a.notes, ...b.notes], (r) => r.uid),
    marks: combine([...a.marks, ...b.marks], markKey),
    sessions: combine(
      [...a.sessions, ...b.sessions],
      (r) => r.uid + ":" + r.day,
    ),
  };
  check(result.sessions.length <= 3000);
  return validate(result, id);
}
export async function prepare(id, client, password, active) {
  check(password.length >= 12 && active());
  const name = "riwaq-memory-v1-" + id;
  const local = validate(
    {
      library: id,
      format: "riwaq-memory-1",
      notes: await notes(id),
      marks: await libraryMarks(id),
      sessions: sessions(id),
    },
    id,
  );
  check(active());
  const old = await client.asset(name);
  check(active());
  let original = null,
    other = { notes: [], marks: [], sessions: [] };
  if (old) {
    int(old.size, 1, max);
    original = await old.read();
    check(original.size <= max);
    other = validate(await unseal(original, password), id);
  }
  const merged = union(local, other, id);
  const sealed = await seal(merged, password);
  check(sealed.size <= max && active());
  return {
    local,
    other,
    merged,
    async apply() {
      check(active());
      const latest = await client.asset(name);
      check(!!latest === !!old && active());
      if (latest) {
        int(latest.size, 1, max);
        const bytes = new Uint8Array(await (await latest.read()).arrayBuffer());
        const prior = new Uint8Array(await original.arrayBuffer());
        check(
          bytes.length === prior.length &&
            bytes.every((v, i) => v === prior[i]),
        );
      }
      check(active());
      await client.putAsset(
        new File([sealed], name, { type: "application/octet-stream" }),
        latest,
      );
      check(active());
      await db.transaction("rw", db.notes, async () => {
        const known = await db.notes.bulkGet(merged.notes.map((r) => r.uid));
        const missing = merged.notes.filter((r, i) => !known[i]);
        if (missing.length) await db.notes.bulkAdd(missing);
        check(active());
      });
      await addMissingMarks(id, merged.marks, active);
      check(active());
      mergeSessions(id, merged.sessions);
    },
  };
}
