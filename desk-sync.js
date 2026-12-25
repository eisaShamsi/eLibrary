import { fields } from "./formats.js";
// Local Dexie row ids never cross devices. Photo revisions identify the
// coordinate system, while individual pins are merged independently.
export const deskScopes = {
  shelfPhotos: "صور الرفوف الفعلية|Physical shelf photos",
  shelfPins: "مواضع النسخ على الرفوف|Book positions on shelves",
  wishes: "قائمة الرغبات وإزالتها|Wish list and removals",
  smart: "الأرفف الذكية المحفوظة|Saved smart shelves",
  journal:
    "سجل الاسترجاع والمحذوفات ومسح السجل|Recovery history, trash and clearing history",
};
const prefixes = { wishes: "wish:", smart: "query:" };
const revision = /^\d{13}-[a-f0-9-]{36}$/;
const uuid = /^[a-f0-9-]{36}$/;
const valid = (test) => {
  if (!test) throw Error("Invalid library tool data");
};
const newer = (last) =>
  Math.max(Date.now(), (parseInt(last) || 0) + 1) + "-" + crypto.randomUUID();
export function migrateDesk(tx) {
  return tx
    .table("desk")
    .toCollection()
    .modify((row) => {
      const rev = "0000000000001-" + crypto.randomUUID();
      if (row.id.startsWith("shelf:")) {
        row.photoRev = row.base = rev;
        for (const pin of Object.values(row.points)) pin.rev = rev;
      } else row.rev = rev;
    });
}
export async function editDesk(db, id, change) {
  await db.transaction("rw", db.desk, async () => {
    const old = await db.desk.get(id);
    let row;
    if (change.pin) {
      if (!old?.photo || old.photoRev !== change.base)
        throw Error("Shelf changed");
      const points = old.base === old.photoRev ? old.points : {};
      points[change.pin] = {
        ...change.pos,
        rev: newer(points[change.pin]?.rev),
      };
      row = { ...old, base: old.photoRev, points };
    } else if (id.startsWith("shelf:")) {
      const rev = newer(
        [old?.photoRev, old?.base].filter(Boolean).sort().at(-1),
      );
      row = {
        id,
        photo: change.photo || null,
        photoRev: rev,
        base: rev,
        points: {},
      };
    } else row = { id, rev: newer(old?.rev), ...change };
    await db.desk.put(row);
  });
}
export async function clearJournal(db) {
  await db.transaction("rw", db.journal, db.desk, async () => {
    const ids = await db.journal.orderBy("after").keys();
    await db.desk.bulkPut(ids.map((after) => ({ id: "removed:" + after })));
    await db.journal.clear();
  });
}
export async function deskSnapshot(db, enabled) {
  const out = {};
  for (const [scope, prefix] of Object.entries(prefixes)) {
    if (enabled(scope))
      out[scope] = await db.desk.where("id").startsWith(prefix).toArray();
  }
  if (enabled("shelfPhotos") || enabled("shelfPins")) {
    const shelves = await db.desk.where("id").startsWith("shelf:").toArray();
    if (enabled("shelfPhotos"))
      out.shelfPhotos = shelves
        .filter((s) => s.photoRev)
        .map(({ id, photo, photoRev }) => ({ id, photo, photoRev }));
    if (enabled("shelfPins"))
      out.shelfPins = shelves
        .filter((s) => s.base)
        .map(({ id, points, base }) => ({ id, points, base }));
  }
  if (enabled("journal")) {
    out.journal = (await db.journal.toArray()).map(
      ({
        copy,
        time,
        after,
        removed,
        kind,
        keys,
        before: { id, ...before },
      }) => ({
        copy,
        kind,
        keys,
        time,
        after,
        removed,
        before,
      }),
    );
    out.cleared = (
      await db.desk.where("id").startsWith("removed:").primaryKeys()
    ).map((k) => k.slice(8));
  }
  return Object.keys(out).length ? out : undefined;
}
export async function receiveDesk(db, data, enabled, sanitize, alive) {
  if (!data) return 0;
  let changed = 0;
  for (const [scope, prefix] of Object.entries(prefixes)) {
    if (!enabled(scope)) continue;
    for (const { id, rev, deleted, text } of data[scope] || []) {
      valid(
        typeof id === "string" &&
          id.startsWith(prefix) &&
          revision.test(rev) &&
          (deleted === true || typeof text === "string"),
      );
      const old = await db.desk.get(id);
      if (!old || rev > old.rev) {
        await db.desk.put(
          deleted ? { id, rev, deleted: true } : { id, rev, text },
        );
        changed++;
      }
    }
  }
  for (const scope of ["shelfPhotos", "shelfPins"]) {
    if (!enabled(scope)) continue;
    for (const { id, photo, photoRev, points, base } of data[scope] || []) {
      valid(typeof id === "string" && /^shelf:(1|[a-f0-9-]{36}):.+/s.test(id));
      const old = (await db.desk.get(id)) || { id, points: {} };
      if (scope === "shelfPhotos") {
        valid(
          revision.test(photoRev) &&
            (photo === null ||
              (typeof photo === "string" &&
                /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(photo))),
        );
        if (photoRev > (old.photoRev || "")) {
          await db.desk.put({ ...old, photoRev, photo });
          changed++;
        }
      } else {
        valid(
          revision.test(base) &&
            points &&
            typeof points === "object" &&
            !Array.isArray(points),
        );
        if (base < (old.base || "")) continue;
        let dirty = base !== old.base;
        const next = dirty ? {} : old.points;
        for (const [copy, { x, y, rev }] of Object.entries(points)) {
          valid(
            uuid.test(copy) &&
              revision.test(rev) &&
              [x, y].every((n) => Number.isFinite(n) && n >= 0 && n <= 100),
          );
          if (!next[copy] || rev > next[copy].rev) {
            next[copy] = { x, y, rev };
            dirty = true;
          }
        }
        if (dirty) {
          await db.desk.put({ ...old, base, points: next });
          changed++;
        }
      }
    }
  }
  if (enabled("journal") && (data.cleared || data.journal)) {
    const cleared = new Set(
      await db.desk.where("id").startsWith("removed:").primaryKeys(),
    );
    for (const after of data.cleared || []) {
      valid(revision.test(after));
      const id = "removed:" + after;
      if (cleared.has(id)) continue;
      await db.desk.put({ id });
      cleared.add(id);
      changed++;
      await db.journal.where("after").equals(after).delete();
    }
    const known = new Set(await db.journal.orderBy("after").keys());
    const add = [];
    for (const {
      copy,
      after,
      time,
      removed,
      before,
      kind,
      keys,
    } of data.journal || []) {
      valid(
        revision.test(after) &&
          uuid.test(copy) &&
          Number.isSafeInteger(time) &&
          before?.syncId === copy &&
          !before.deleted,
      );
      if (known.has(after) || cleared.has("removed:" + after)) continue;
      add.push({
        copy,
        after,
        time,
        removed: !!removed,
        kind: [
          "auto",
          "edit",
          "sync",
          "restore",
          "bulk",
          "approve",
          "undo",
          "resolve",
        ].includes(kind)
          ? kind
          : "edit",
        keys: Array.isArray(keys)
          ? keys
              .filter(
                (k) =>
                  typeof k === "string" &&
                  (Object.hasOwn(fields, k) ||
                    k.startsWith("extra:") ||
                    ["transfer", "libraryId", "deleted"].includes(k)),
              )
              .slice(0, 100)
          : undefined,
        before: sanitize(before),
      });
      known.add(after);
    }
    if (add.length) {
      await db.journal.bulkAdd(add);
      changed += add.length;
    }
  }
  if (!alive()) throw Error("Disconnected");
  return changed;
}
