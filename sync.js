import { portableDigital } from "./digital-record.js";
import { validDue } from "./loans.js";
import { changedKeys } from "./vault.js";
import { migrateDesk, receiveDesk } from "./desk-sync.js";
import {
  syncKeys,
  enabled,
  snapshotSettings,
  receiveSettings,
  watchSettings,
  optionsPanel,
} from "./sync-options.js";
import { liveQuery } from "dexie";
import {
  setTitleCommit,
  applyCard,
  validateCard,
  validLibrary,
} from "./title.js";
import { cloudStorage } from "./cloud.js";
import { fields, choices } from "./formats.js";
const key = "elibrarySync",
  valid = /^[a-f0-9]{48}$/;
import { stamp } from "./revision.js";
export { stamp };
export function schema(db) {
  db.version(2)
    .stores({ copies: "++id,&syncId", deleted: "syncId", cloud: "id" })
    .upgrade((tx) =>
      tx
        .table("copies")
        .toCollection()
        .modify((row) => Object.assign(row, stamp(row))),
    );
  db.version(3).stores({ cards: "id" });
  db.version(4).stores({ journal: "++id,copy", desk: "id" });
  db.version(5).stores({ journal: "++id,copy,&after" }).upgrade(migrateDesk);
  db.version(6).stores({
    points: "++id,library",
    vault: "vaultKey",
    clashes: "id",
    devices: "id",
  });
}
export function sanitize(row) {
  const { syncId, rev } = row;
  if (!/^[a-f0-9-]{36}$/.test(syncId) || !/^\d{13}-[a-f0-9-]{36}$/.test(rev))
    throw Error("Invalid version");
  const copy = { syncId, rev };
  if (Array.isArray(row.ancestors))
    copy.ancestors = row.ancestors
      .slice(0, 24)
      .filter((r) => typeof r === "string" && /^\d{13}-[a-f0-9-]{36}$/.test(r));
  if (row.deleted === true) return { ...copy, deleted: true };
  if (Array.isArray(row.protectedFields))
    copy.protectedFields = row.protectedFields
      .filter((k) => Object.hasOwn(fields, k))
      .slice(0, 20);
  if (row.origins && typeof row.origins === "object") {
    copy.origins = {};
    for (const [k, v] of Object.entries(row.origins)) {
      if (
        Object.hasOwn(fields, k) &&
        typeof v?.provider === "string" &&
        Number.isSafeInteger(v.time) &&
        ["high", "medium", "review"].includes(v.level)
      )
        copy.origins[k] = {
          provider: v.provider.slice(0, 120),
          time: v.time,
          level: v.level,
          approved: v.approved === true,
        };
    }
  }
  for (const [k, v] of Object.entries(row)) {
    if (
      (Object.hasOwn(fields, k) || k.startsWith("extra:")) &&
      typeof v === "string"
    ) {
      if (Object.hasOwn(choices, k) && (!/^\d$/.test(v) || !choices[k][v]))
        continue;
      copy[k] = v;
    }
  }
  if (
    copy.cover &&
    Number.isSafeInteger(row.coverUpdatedAt) &&
    row.coverUpdatedAt > 0
  )
    copy.coverUpdatedAt = row.coverUpdatedAt;
  if (
    typeof row.workRef === "string" &&
    /^[a-f0-9-]{36}$/.test(row.workRef) &&
    row.workRef !== syncId
  )
    copy.workRef = row.workRef;
  const digital = portableDigital(row.digital);
  if (digital) copy.digital = digital;
  if (validLibrary(row.libraryId)) copy.libraryId = row.libraryId;
  const move = row.transfer;
  if (
    move &&
    (move.home === 1 || validLibrary(move.home)) &&
    ["loan", "permanent", "returned"].includes(move.mode) &&
    typeof move.shelf === "string" &&
    ["0", "1", "2"].includes(move.condition)
  ) {
    copy.transfer = {
      home: move.home,
      shelf: move.shelf,
      condition: move.condition,
      mode: move.mode,
      ...(move.mode === "loan" && validDue(move.due) ? { due: move.due } : {}),
    };
  }
  if (!copy.title) throw Error("Missing title");
  return copy;
}
export function syncLibrary(db, refresh, t) {
  let room,
    action,
    version = 0,
    timer,
    refreshTimer,
    status = "off",
    count = 0;
  const interests = new Map();
  const device = () => (localStorage.libraryDevice ||= crypto.randomUUID());
  async function observe(id, versions, kind) {
    if (
      !id ||
      id === device() ||
      typeof id !== "string" ||
      id.length > 100 ||
      !enabled("books")
    )
      return;
    await db.devices.put({
      id,
      kind,
      time: Date.now(),
      versions: versions
        .filter(
          (v) =>
            Array.isArray(v) &&
            typeof v[0] === "string" &&
            typeof v[1] === "string",
        )
        .map(([k, r]) => [k, r]),
    });
  }
  const live = new Map();
  let announceOptions;
  function canSend(id, k) {
    const scope = interests.get(id);
    return enabled(k) && (scope ? scope.has(k) : k === "books" || k === "card");
  }
  function broadcast(kind, data, except) {
    if (!action || !count || !localStorage[key]) return;
    for (const id of Object.keys(room.getPeers())) {
      if (id === except) continue;
      if (kind === "preferences") {
        const preferences = Object.fromEntries(
          Object.entries(data).filter(([k]) => canSend(id, k)),
        );
        if (Object.keys(preferences).length)
          action.send({ rows: [], preferences }, { target: id }).catch(fail);
      } else if (canSend(id, kind)) {
        action
          .send(
            kind === "card"
              ? data.id === 1
                ? { rows: [], card: data }
                : { rows: [], library: data }
              : { rows: data },
            {
              target: id,
            },
          )
          .catch(fail);
      }
    }
  }
  // Another tab can receive a newer card before this tab's sync completes.
  liveQuery(() => db.cards.toArray()).subscribe((cards) => {
    for (const card of cards) applyCard(card, t);
  });
  const labels = {
    off: "متوقفة|Off",
    waiting: "بانتظار جهاز آخر|Waiting for another device",
    connected: "أجهزة متصلة|Connected devices",
    error:
      "تعذّر التزامن. تحقّق من الاتصال والمساحة.|Sync failed. Check connection and storage.",
  };
  async function merge(rows, alive, incomingCard, libraries = [], desk) {
    const cards = [];
    const accepted = [];
    const deskCount = await db.transaction(
      "rw",
      db.copies,
      db.deleted,
      db.cards,
      db.desk,
      db.journal,
      db.clashes,
      async () => {
        for (const input of enabled("card")
          ? [...(incomingCard ? [incomingCard] : []), ...libraries]
          : []) {
          if (!alive()) throw Error("Disconnected");
          const next = validateCard(input);
          const old = await db.cards.get(next.id);
          if (!old || old.rev < next.rev) {
            await db.cards.put(next);
            cards.push(next);
          }
        }

        const journalIds = new Set(
          enabled("journal") && Array.isArray(desk?.journal)
            ? desk.journal.map((e) => e.after)
            : [],
        );
        for (const incoming of enabled("books") ? rows : []) {
          if (!alive()) throw Error("Disconnected");
          const row = sanitize(incoming);
          const old = await db.copies.where({ syncId: row.syncId }).first();
          const previous = old || (await db.deleted.get(row.syncId));
          if (previous && previous.rev !== row.rev) {
            const newer = row.rev > previous.rev ? row : previous,
              older = newer === row ? previous : row;
            if (
              newer.ancestors?.length &&
              (newer.ancestors.length < 24 ||
                older.rev > newer.ancestors.at(-1)) &&
              !newer.ancestors.includes(older.rev) &&
              changedKeys(older, newer).length
            ) {
              const id = [older.rev, newer.rev].join("/");
              if (!(await db.clashes.get(id)))
                await db.clashes.put({ id, older, newer, time: Date.now() });
            }
          }
          if (previous && previous.rev >= row.rev) continue;
          if (
            old &&
            !journalIds.has(row.rev) &&
            !(await db.journal.where("after").equals(row.rev).count()) &&
            !(await db.desk.get("removed:" + row.rev))
          )
            await archiveVersion(db, old, row, "sync");
          if (row.deleted) {
            if (old) await db.copies.delete(old.id);
            await db.deleted.put(row);
          } else {
            if (old) row.id = old.id;
            else await db.deleted.delete(row.syncId);
            await db.copies.put(row);
          }
          accepted.push(row);
        }
        return receiveDesk(db, desk, enabled, sanitize, alive);
      },
    );
    if (accepted.length) {
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(refresh, 100);
    }
    for (const card of cards) applyCard(card, t);
    return { accepted, cards, deskCount };
  }
  const cloud = cloudStorage(
    db,
    async (rows, alive, incomingCard, data, libraries, desk, source) => {
      const { accepted, cards, deskCount } = await merge(
        rows,
        alive,
        incomingCard,
        libraries,
        desk,
      );
      if (source)
        await observe(
          source,
          rows.map((r) => [r.syncId, r.rev]),
          "cloud",
        );
      if (deskCount) {
        cloud.changed();
        window.dispatchEvent(new Event("desk-received"));
      }
      cards.forEach(publishCard);
      accepted.forEach(publish);
      const changes = alive() ? receiveSettings(data) : {};
      broadcast("preferences", changes);
      return [
        ...accepted,
        ...cards,
        ...Object.values(changes),
        ...Array(deskCount),
      ];
    },
    t,
  );
  function reconfigure() {
    cloud.reconfigure();
    announceOptions?.().catch(fail);
  }
  watchSettings((data) => {
    cloud.changed();
    broadcast("preferences", data);
  }, reconfigure);
  function publishCard(card) {
    if (!enabled("card")) return;
    cloud.changed();
    broadcast("card", card);
  }
  setTitleCommit(async (draft, base) => {
    const card = await db.transaction("rw", db.cards, async () => {
      const old = await db.cards.get(draft.id);
      if (old?.rev !== base) return null;
      const next = validateCard({ ...draft, rev: stamp({}, old).rev });
      await db.cards.put(next);
      return next;
    });
    if (!card) return false;
    applyCard(card, t);
    publishCard(card);
    return true;
  });
  function update(state) {
    status = state;
    const el = document.querySelector("#syncStatus");
    if (el) el.textContent = t(labels[status]) + (count ? " · " + count : "");
  }
  function fail() {
    update("error");
  }
  async function connect() {
    const token = ++version,
      secret = localStorage[key];
    clearInterval(timer);
    const old = room;
    room = action = announceOptions = null;
    interests.clear();
    live.clear();
    count = 0;
    update(secret ? "waiting" : "off");
    await old?.leave();
    if (!valid.test(secret)) return;
    const { joinRoom } = await import("trystero");
    if (token !== version) return;
    const current = (room = joinRoom(
      { appId: "eisaShamsi/eLibrary/v1", password: secret },
      secret.slice(0, 16),
    ));
    const channel = (action = current.makeAction("library"));
    const alive = () => token === version && localStorage[key] === secret;
    const peers = () => {
      count = Object.keys(current.getPeers()).length;
      update(count ? "connected" : "waiting");
    };
    async function announce(target, request = false) {
      if (!alive() || !Object.keys(current.getPeers()).length) return;
      const summary = [];
      if (enabled("books"))
        await db.transaction("r", db.copies, db.deleted, async () => {
          for (const table of [db.copies, db.deleted])
            await table.each((r) => {
              summary.push([r.syncId, r.rev]);
            });
        });
      const cardRev = enabled("card")
        ? (await db.cards.get(1))?.rev || ""
        : undefined;
      const libraryRevs = enabled("card")
        ? Object.fromEntries(
            (await db.cards.toArray()).map((c) => [c.id, c.rev]),
          )
        : undefined;
      const settings = snapshotSettings();
      const versions = Object.fromEntries(
        Object.entries(settings).map(([k, r]) => [k, r.rev]),
      );
      if (alive())
        await channel.send(
          {
            device: enabled("books") ? device() : undefined,
            summary: enabled("books") ? summary : [],
            ...(cardRev === undefined ? {} : { cardRev }),
            libraryRevs,
            versions,
            scope: syncKeys(),
            request,
          },
          { target },
        );
    }
    announceOptions = () => announce(undefined, true);
    current.onPeerJoin(({ peerId }) => {
      peers();
      announce(peerId).catch(fail);
    });
    current.onPeerLeave(({ peerId }) => {
      interests.delete(peerId);
      live.delete(peerId);
      peers();
    });
    timer = setInterval(() => announce().catch(fail), 60000);
    channel.onMessage(async (msg, { peerId }) => {
      try {
        if (!alive()) return;
        if (msg.summary) {
          interests.set(
            peerId,
            new Set(Array.isArray(msg.scope) ? msg.scope : ["books", "card"]),
          );
          if (msg.request) await announce(peerId);
          const preferences = Object.fromEntries(
            Object.entries(snapshotSettings()).filter(
              ([k, r]) =>
                canSend(peerId, k) && r.rev > (msg.versions?.[k] || ""),
            ),
          );
          if (Object.keys(preferences).length && alive())
            await channel.send({ rows: [], preferences }, { target: peerId });
          if (canSend(peerId, "card") && typeof msg.cardRev === "string") {
            const local = await db.cards.get(1);
            if (
              local &&
              local.rev > msg.cardRev &&
              alive() &&
              canSend(peerId, "card")
            )
              await channel.send({ rows: [], card: local }, { target: peerId });
          }
          if (msg.libraryRevs && canSend(peerId, "card")) {
            for (const c of await db.cards.toArray())
              if (
                c.id !== 1 &&
                alive() &&
                canSend(peerId, "card") &&
                c.rev > (msg.libraryRevs[c.id] || "")
              )
                await channel.send(
                  { rows: [], library: c },
                  { target: peerId },
                );
          }
          if (!canSend(peerId, "books")) return;
          const who = typeof msg.device === "string" ? msg.device : peerId;
          live.set(peerId, who);
          await observe(who, msg.summary, "peer");
          const known = new Map(msg.summary);
          let batch = [],
            size = 0;
          async function flush() {
            if (batch.length && alive() && canSend(peerId, "books"))
              await channel.send({ rows: batch }, { target: peerId });
            batch = [];
            size = 0;
          }
          for (const table of [db.copies, db.deleted]) {
            const keys = await table.toCollection().primaryKeys();
            for (let i = 0; i < keys.length && alive(); i += 50) {
              for (const r of await table.bulkGet(keys.slice(i, i + 50))) {
                if (!r || known.get(r.syncId) >= r.rev) continue;
                batch.push(r);
                size += r.cover?.length || 0;
                if (batch.length >= 50 || size > 250000) await flush();
              }
            }
          }
          await flush();
          return;
        }
        const { accepted, cards } = await merge(
          msg.rows,
          alive,
          msg.card,
          msg.library ? [msg.library] : [],
        );
        if (!alive()) return;
        const changes = receiveSettings(msg.preferences);
        if (accepted.length || cards.length || Object.keys(changes).length)
          cloud.changed();
        for (const card of cards) broadcast("card", card, peerId);
        if (accepted.length) broadcast("books", accepted, peerId);
        broadcast("preferences", changes, peerId);
        peers();
      } catch {
        if (alive()) fail();
      }
    });
  }
  window.addEventListener("storage", (e) => {
    if (e.key === key || e.key === null) connect().catch(fail);
  });
  connect().catch(fail);
  function publish(row) {
    if (!enabled("books")) {
      if (enabled("journal")) cloud.changed();
      return;
    }
    cloud.changed();
    broadcast("books", [row]);
  }
  async function save(row, old, kind = "edit") {
    if (old && !row.deleted) {
      if (old.digital && !row.digital) row.digital = old.digital;
      if (!row.origins && old.origins)
        row.origins = Object.fromEntries(
          Object.entries(old.origins).filter(([k]) => row[k] === old[k]),
        );
      if (!row.protectedFields && old.protectedFields)
        row.protectedFields = old.protectedFields.filter((k) => !row[k]);
    }
    const record = stamp(row, old);
    const success = await db.transaction(
      "rw",
      db.copies,
      db.deleted,
      db.journal,
      async () => {
        if (old?.deleted) {
          if (
            (await db.deleted.get(old.syncId))?.rev !== old.rev ||
            record.deleted
          )
            return false;
          await db.deleted.delete(old.syncId);
        }
        if (old?.id && !old.deleted) {
          const before = await db.copies.get(old.id);
          if (before?.rev !== old.rev) return false;
          await archiveVersion(db, before, record, kind);
        }
        if (record.deleted) {
          await db.copies.delete(old.id);
          await db.deleted.put(record);
        } else await db.copies.put(record);
        return true;
      },
    );
    if (success) publish(record);
    return success;
  }
  function panel(el) {
    optionsPanel(document.querySelector("#syncOptions"), t, reconfigure);
    cloud.panel(document.querySelector("#cloudPanel"));
    const enabled = !!localStorage[key];
    el.onchange = (e) => e.stopPropagation();
    el.innerHTML = `<legend>${t("المزامنة الفورية بين الأجهزة|Live device sync")}</legend>
 <b id="syncStatus" role="status"></b>
 <small>${t("افتح التطبيق على الجهازين. الاتصال المباشر مشفّر عبر WebRTC ويستخدم خوادم عامة لاكتشاف الأجهزة. قد تمنعه بعض الشبكات. لا توجد نسخة سحابية.|Keep both apps open. Encrypted WebRTC uses public discovery servers. Some networks may block it. No cloud backup.")}</small>
 <small>${t("من يملك الرمز يستطيع قراءة البيانات المحددة وتعديلها وحذفها. عند مزامنة المقتنيات قد تتكرر النسخ المستوردة سابقًا. يُفضّل البدء بجهاز ثانٍ فارغ. يسود آخر تعديل للمقتنى بحسب ساعة الجهاز.|Code holders can read, edit and delete selected data. Start with an empty second device to avoid duplicate imports. Latest device timestamp wins per item.")}</small>
 <label>${t("رمز الربط الخاص|Private pairing code")}<input type="password" dir="ltr" autocomplete="off" id="pairKey" ${enabled ? "readonly" : ""}></label>
 <div class="pair">${enabled ? `<button id="copyKey">${t("نسخ الرمز|Copy code")}</button><button id="disableSync">${t("إيقاف ونسيان الرمز|Disable and forget code")}</button>` : `<button id="newSync">${t("إنشاء رمز وتفعيل|Create code and enable")}</button><button id="joinSync">${t("ربط بالرمز وتفعيل|Pair and enable")}</button>`}</div>`;
    update(status);
    const input = el.querySelector("input");
    function change(code) {
      if (code && !valid.test(code)) {
        input.setCustomValidity(t("تحقق من رمز الربط|Check pairing code"));
        input.reportValidity();
        return;
      }
      localStorage[key] = code;
      connect().catch(fail);
      panel(el);
    }
    if (enabled) {
      input.value = localStorage[key];
      el.querySelector("#copyKey").onclick = async (e) => {
        const button = e.currentTarget;
        try {
          await navigator.clipboard.writeText(input.value);
          button.textContent = t("تم النسخ|Copied");
        } catch {
          input.type = "text";
          input.select();
        }
      };
      el.querySelector("#disableSync").onclick = () => change("");
    } else {
      input.oninput = () => input.setCustomValidity("");
      el.querySelector("#newSync").onclick = () =>
        change(
          Array.from(crypto.getRandomValues(new Uint8Array(24)), (v) =>
            v.toString(16).padStart(2, "0"),
          ).join(""),
        );
      el.querySelector("#joinSync").onclick = () =>
        change(input.value.trim() || "invalid");
    }
  }
  return {
    inventoryClient:cloud.inventoryClient,
    publish,
    publishCard,
    connected: () => new Set(live.values()),
    device,
    save,
    panel,
    deskChanged(...keys) {
      if (keys.some(enabled)) cloud.changed();
    },
  };
}

export async function archiveVersion(db, before, next, kind = "edit") {
  await db.journal.add({
    copy: before.syncId,
    kind,
    keys: changedKeys(before, next),
    before,
    after: next.rev,
    removed: !!next.deleted,
    time: Date.now(),
  });
}
