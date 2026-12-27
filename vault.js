import { stamp } from "./revision.js";
import { bookLibrary, validateCard } from "./title.js";
import { fields } from "./formats.js";
export const changedKeys = (a, b) =>
  [...new Set([...Object.keys(a), ...Object.keys(b)])].filter(
    (k) =>
      (Object.hasOwn(fields, k) ||
        k.startsWith("extra:") ||
        ["transfer", "libraryId", "deleted", "workRef"].includes(k)) &&
      JSON.stringify(a[k] ?? "") !== JSON.stringify(b[k] ?? ""),
  );
export const shelfKey = (id) => "shelf:" + id + ":";
const tables = (db) => [db.copies, db.cards, db.desk, db.points, db.vault];
const key = (b) => b.syncId + "/" + b.rev;
const versions = (rows) => rows.map(key);
async function capture(db, id, reason, books) {
  const shelves = await db.desk.where("id").startsWith(shelfKey(id)).toArray();
  const card = await db.cards.get(id);
  const points = await db.points
    .where("library")
    .equals(id)
    .reverse()
    .sortBy("id");
  const refs = versions(books);
  const mark = JSON.stringify([
    refs,
    card?.rev,
    shelves.map((s) => [s.id, s.photoRev, s.points]),
  ]);
  const time = Date.now();
  if (
    reason === "auto" &&
    (points[0]?.mark === mark ||
      (!books.length && !points.length && !card && !shelves.length))
  )
    return;
  const known = new Set(points.flatMap((p) => p.refs));
  const additions = books.filter((b) => !known.has(key(b)));
  if (additions.length)
    await db.vault.bulkPut(
      additions.map((book) => ({ vaultKey: key(book), book })),
    );
  const next = { time, library: id, refs, reason, card, shelves, mark };
  next.id = await db.points.add(next);
  const drop = points.filter(
    (p, i) =>
      i >= 9 ||
      (reason === "auto" &&
        p.reason === "auto" &&
        Math.floor(time / 3600000) === Math.floor(p.time / 3600000) &&
        i !== points.length - 1),
  );
  if (drop.length) {
    const keep = new Set([
      ...refs,
      ...points.filter((p) => !drop.includes(p)).flatMap((p) => p.refs),
    ]);
    await db.points.bulkDelete(drop.map((p) => p.id));
    await db.vault.bulkDelete(
      drop.flatMap((p) => p.refs).filter((r) => !keep.has(r)),
    );
  }
  return next;
}
export function checkpoint(db, id, reason) {
  return db.transaction("rw", tables(db), async () =>
    capture(
      db,
      id,
      reason,
      await db.copies.filter((b) => bookLibrary(b) === id).toArray(),
    ),
  );
}
export function automatic(db) {
  let timer,
    last = Date.now();
  async function run() {
    clearTimeout(timer);
    last = Date.now();
    try {
      await db.transaction("rw", tables(db), async () => {
        const groups = new Map();
        await db.copies.each((b) => {
          const id = bookLibrary(b);
          if (!groups.has(id)) groups.set(id, []);
          groups.get(id).push(b);
        });
        for (const id of [
          ...(await db.cards.toCollection().primaryKeys()),
          ...(await db.points.orderBy("library").uniqueKeys()),
        ])
          if (!groups.has(id)) groups.set(id, []);
        for (const [id, books] of groups) await capture(db, id, "auto", books);
      });
      localStorage.removeItem("vaultError");
    } catch {
      localStorage.vaultError = "1";
    }
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(
      run,
      Math.max(0, Math.min(4000, 60000 - (Date.now() - last))),
    );
  }
  for (const table of [db.copies, db.cards, db.desk])
    for (const type of ["creating", "updating", "deleting"])
      table.hook(type, () => {
        schedule();
      });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) run();
  });
  run();
}
export async function previewPoint(db, point) {
  const before = (await db.vault.bulkGet(point.refs)).map((r) => r?.book);
  if (
    before.some(
      (b, i) =>
        !b || bookLibrary(b) !== point.library || key(b) !== point.refs[i],
    ) ||
    new Set(before.map((b) => b.syncId)).size !== before.length
  )
    throw Error();
  const all = await db.copies.toArray(),
    live = all.filter((b) => bookLibrary(b) === point.library);
  const wanted = new Map(before.map((b) => [b.syncId, b]));
  const here = new Map(live.map((b) => [b.syncId, b]));
  const moved = new Set(
    all
      .filter((b) => bookLibrary(b) !== point.library && wanted.has(b.syncId))
      .map((b) => b.syncId),
  );
  const deleted = await db.deleted.bulkGet([...wanted.keys()]);
  const card = await db.cards.get(point.library);
  const shelves = await db.desk
    .where("id")
    .startsWith(shelfKey(point.library))
    .toArray();
  return {
    live,
    card,
    shelves,
    moved,
    deleted,
    add: before.filter((b) => !here.has(b.syncId) && !moved.has(b.syncId)),
    remove: live.filter((b) => !wanted.has(b.syncId)),
    update: before.filter(
      (b) => here.has(b.syncId) && here.get(b.syncId).rev !== b.rev,
    ),
    here,
  };
}
export function restorePoint(db, p, preview) {
  return db.transaction(
    "rw",
    ...tables(db),
    db.deleted,
    db.journal,
    async () => {
      if (!(await db.points.get(p.id))) throw Error();
      const now = await previewPoint(db, p);
      const signature = (x) =>
        JSON.stringify([
          versions(x.live),
          x.card?.rev,
          x.shelves.map((s) => [s.id, s.photoRev, s.points]),
          [...x.moved],
          x.deleted.map((d) => d?.rev),
        ]);
      if (signature(now) !== signature(preview)) throw Error();
      await capture(db, p.library, "guard", now.live);
      const changes = [];
      const tombstones = new Map(
        now.deleted.filter(Boolean).map((b) => [b.syncId, b]),
      );
      for (const b of [...now.add, ...now.update, ...now.remove]) {
        const old = now.here.get(b.syncId);
        const remove = old === b;
        const next = stamp(
          remove ? { deleted: true } : { ...b },
          old || tombstones.get(b.syncId) || b,
        );
        if (old)
          await db.journal.add({
            copy: b.syncId,
            before: old,
            after: next.rev,
            removed: remove,
            time: Date.now(),
            kind: "restore",
            keys: changedKeys(old, next),
          });
        if (remove) {
          await db.copies.delete(old.id);
          await db.deleted.put(next);
        } else {
          if (old) next.id = old.id;
          else delete next.id;
          await db.deleted.delete(b.syncId);
          await db.copies.put(next);
        }
        changes.push(next);
      }
      let card;
      if (now.card || p.card) {
        card = validateCard({
          ...(p.card || {
            id: p.library,
            name: "",
            palette: 0,
            theme: "shelf",
            photo: "",
            position: 50,
          }),
          rev: stamp({}, now.card).rev,
        });
        await db.cards.put(card);
      }
      const shelves = new Map(p.shelves.map((s) => [s.id, s]));
      for (const key of new Set([
        ...shelves.keys(),
        ...now.shelves.map((s) => s.id),
      ])) {
        const s = shelves.get(key),
          old = now.shelves.find((x) => x.id === key);
        const rev = stamp(
          {},
          { rev: [old?.base, old?.photoRev].filter(Boolean).sort().at(-1) },
        ).rev;
        await db.desk.put({
          id: key,
          photo: s?.photo || null,
          photoRev: rev,
          base: rev,
          points: s?.base === s?.photoRev ? s?.points || {} : {},
        });
      }
      return { changes, card };
    },
  );
}
