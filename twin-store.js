import { bibliography } from "./shelf-catalog.js";

const format = "riwaq-inventory-1";
const limit = 32 * 1024 * 1024;
export const defaults = {
  width: 90,
  height: 180,
  depth: 30,
  count: 5,
  thickness: 25,
};
export const bounds = {
  width: [5, 1000],
  height: [5, 1000],
  depth: [1, 300],
  count: [1, 50],
  thickness: [1, 300],
};
export const cabinetKey = (parts) =>
  JSON.stringify(parts.slice(0, 2).map((x) => x.normalize("NFC")));
export function capacity(settings, n) {
  const total = Math.floor((settings.width * 10) / settings.thickness);
  return {
    free: Math.max(0, total - n),
    overflow: n > total,
    remaining: Math.max(0, settings.width * 10 - n * settings.thickness),
  };
}
function check(v) {
  if (!v) throw Error("invalid inventory");
}
function base(s, size) {
  check(
    Number.isSafeInteger(s.time) &&
      s.time > 0 &&
      s.time <= 8640000000000000 &&
      Array.isArray(s.parts) &&
      s.parts.length === size &&
      s.parts.every((p) => typeof p === "string" && p.length <= 30000),
  );
  return { time: s.time, parts: s.parts };
}
export function dimensions(s) {
  const data = base(s, 2);
  for (const [key, [min, max]] of Object.entries(bounds)) {
    const n = s[key];
    check(Number.isInteger(n) && n >= min && n <= max);
    data[key] = n;
  }
  return data;
}
function observation(s) {
  const data = base(s, 3);
  check(
    s.parts[2].trim() &&
      typeof s.complete === "boolean" &&
      Array.isArray(s.rows),
  );
  return {
    ...data,
    complete: s.complete,
    rows: s.rows.map((r) => {
      const { title } = r.book;
      check(
        typeof title === "string" &&
          title.length <= 30000 &&
          typeof r.checked === "boolean" &&
          Number.isSafeInteger(r.reads) &&
          r.reads >= 1,
      );
      const book = bibliography({ ...r.book, cover: null });
      return {
        book: { ...book, title },
        checked: r.checked,
        reads: r.reads,
        uncertain: !!r.uncertain,
        approved: !!r.approved,
      };
    }),
  };
}
function normalized(payload, library) {
  check(
    payload.format === format &&
      payload.library === library &&
      Array.isArray(payload.sessions) &&
      Array.isArray(payload.cabinets),
  );
  return {
    format,
    library,
    sessions: payload.sessions.map(observation),
    cabinets: payload.cabinets.map(dimensions),
  };
}
export function union(local, incoming) {
  const result = normalized(local, local.library),
    other = normalized(incoming, local.library);
  for (const table of ["sessions", "cabinets"]) {
    const records = new Map();
    for (const row of [...result[table], ...other[table]])
      records.set(JSON.stringify(row), row);
    result[table] = Array.from(records.values()).sort(
      (a, b) => a.time - b.time,
    );
  }
  return result;
}
export async function loadTwin(db, library) {
  const read = (table) => table.where("library").equals(library).sortBy("time");
  return db.transaction("r", db.sessions, db.cabinets, async () => ({
    format,
    library,
    sessions: await read(db.sessions),
    cabinets: await read(db.cabinets),
  }));
}
export async function addTwin(db, library, payload, signal) {
  const data = normalized(payload, library);
  await db.transaction("rw", db.sessions, db.cabinets, async () => {
    const current = normalized(await loadTwin(db, library), library);
    const merged = union(current, data);
    for (const table of ["sessions", "cabinets"]) {
      const have = new Set(current[table].map((x) => JSON.stringify(x)));
      const pending = merged[table].filter((x) => !have.has(JSON.stringify(x)));
      signal.throwIfAborted();
      if (pending.length)
        await db[table].bulkAdd(pending.map((s) => ({ ...s, library })));
    }
    signal.throwIfAborted();
  });
}
export async function encodeTwin(snapshot, password) {
  check(password.length >= 10);
  const { seal } = await import("./archive-codec.js");
  const blob = await seal(normalized(snapshot, snapshot.library), password);
  check(blob.size <= limit);
  return blob;
}
export async function decodeTwin(blob, password, library) {
  check(blob.size <= limit && password.length >= 10);
  const { unseal } = await import("./archive-codec.js");
  return normalized(await unseal(blob, password), library);
}
export async function syncTwin({
  snapshot,
  password,
  client,
  current,
  signal,
  approve,
}) {
  const guard = () => {
    signal.throwIfAborted();
    check(client && client === current());
  };
  guard();
  const name = "riwaq-inventory-" + snapshot.library;
  const old = await client.asset(name);
  guard();
  let data = snapshot;
  if (old) {
    check(old.size <= limit);
    const remote = await decodeTwin(
      await old.read(),
      password,
      snapshot.library,
    );
    data = union(snapshot, remote);
  }
  guard();
  if (!approve(data)) return;
  const blob = await encodeTwin(data, password);
  guard();
  await client.putAsset(new File([blob], name, { type: blob.type }), old);
  guard();
  return data;
}
