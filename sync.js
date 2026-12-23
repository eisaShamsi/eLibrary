import { liveQuery } from "dexie";
import { setTitleCommit, applyCard, validateCard } from "./title.js";
import { cloudStorage } from "./cloud.js";
import { fields, choices } from "./formats.js";
const key = "elibrarySync",
  valid = /^[a-f0-9]{48}$/;
const uuid = () => crypto.randomUUID();
export function stamp(row, old) {
  return {
    ...row,
    syncId: old?.syncId || uuid(),
    rev: Math.max(Date.now(), (parseInt(old?.rev) || 0) + 1) + "-" + uuid(),
  };
}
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
}
function sanitize(row) {
  const { syncId, rev } = row;
  if (!/^[a-f0-9-]{36}$/.test(syncId) || !/^\d{13}-[a-f0-9-]{36}$/.test(rev))
    throw Error("Invalid version");
  if (row.deleted === true) return { syncId, rev, deleted: true };
  const copy = { syncId, rev };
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
  // Another tab can receive a newer card before this tab's sync completes.
  liveQuery(() => db.cards.get(1)).subscribe((card) => {
    if (card) applyCard(card, t);
  });
  const labels = {
    off: "متوقفة|Off",
    waiting: "بانتظار جهاز آخر|Waiting for another device",
    connected: "أجهزة متصلة|Connected devices",
    error:
      "تعذّر التزامن. تحقّق من الاتصال والمساحة.|Sync failed. Check connection and storage.",
  };
  async function merge(rows, alive, incomingCard) {
    let card;
    const accepted = [];
    await db.transaction("rw", db.copies, db.deleted, db.cards, async () => {
      if (incomingCard !== undefined) {
        if (!alive()) throw Error("Disconnected");
        const next = validateCard(incomingCard);
        const old = await db.cards.get(1);
        if (!old || old.rev < next.rev) {
          await db.cards.put(next);
          card = next;
        }
      }

      for (const incoming of rows) {
        if (!alive()) throw Error("Disconnected");
        const row = sanitize(incoming);
        const old = await db.copies.where({ syncId: row.syncId }).first();
        const previous = old || (await db.deleted.get(row.syncId));
        if (previous && previous.rev >= row.rev) continue;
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
    });
    if (accepted.length) {
      clearTimeout(refreshTimer);
      refreshTimer = setTimeout(refresh, 100);
    }
    if (card) applyCard(card, t);
    return { accepted, card };
  }
  const cloud = cloudStorage(
    db,
    async (rows, alive, incomingCard) => {
      const { accepted, card } = await merge(rows, alive, incomingCard);
      if (card) publishCard(card);
      accepted.forEach(publish);
      return card ? [...accepted, card] : accepted;
    },
    t,
  );
  function publishCard(card) {
    cloud.changed();
    if (action && count && localStorage[key])
      action.send({ rows: [], card }).catch(fail);
  }
  setTitleCommit(async (draft, base) => {
    const card = await db.transaction("rw", db.cards, async () => {
      const old = await db.cards.get(1);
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
    room = action = null;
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
    async function announce(target) {
      if (!alive() || !Object.keys(current.getPeers()).length) return;
      const summary = [];
      await db.transaction("r", db.copies, db.deleted, async () => {
        for (const table of [db.copies, db.deleted])
          await table.each((r) => {
            summary.push([r.syncId, r.rev]);
          });
      });
      const cardRev = (await db.cards.get(1))?.rev || "";
      if (alive()) await channel.send({ summary, cardRev }, { target });
    }
    current.onPeerJoin(({ peerId }) => {
      peers();
      announce(peerId).catch(fail);
    });
    current.onPeerLeave(peers);
    timer = setInterval(() => announce().catch(fail), 60000);
    channel.onMessage(async (msg, { peerId }) => {
      try {
        if (!alive()) return;
        if (msg.summary) {
          if (typeof msg.cardRev === "string") {
            const local = await db.cards.get(1);
            if (local && local.rev > msg.cardRev && alive())
              await channel.send({ rows: [], card: local }, { target: peerId });
          }
          const known = new Map(msg.summary);
          let batch = [],
            size = 0;
          async function flush() {
            if (batch.length && alive())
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
        const { accepted, card } = await merge(msg.rows, alive, msg.card);
        if (accepted.length || card) {
          cloud.changed();
          const others = Object.keys(current.getPeers()).filter(
            (id) => id !== peerId,
          );
          if (others.length && alive())
            await channel.send(
              card ? { rows: accepted, card } : { rows: accepted },
              { target: others },
            );
        }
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
    cloud.changed();
    if (action && count && localStorage[key])
      action.send({ rows: [row] }).catch(fail);
  }
  async function save(row, old) {
    const record = stamp(row, old);
    const success = await db.transaction(
      "rw",
      db.copies,
      db.deleted,
      async () => {
        if (old?.id && (await db.copies.get(old.id))?.rev !== old.rev)
          return false;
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
    cloud.panel(document.querySelector("#cloudPanel"));
    const enabled = !!localStorage[key];
    el.onchange = (e) => e.stopPropagation();
    el.innerHTML = `<legend>${t("المزامنة الفورية بين الأجهزة|Live device sync")}</legend>
 <b id="syncStatus" role="status"></b>
 <small>${t("افتح التطبيق على الجهازين. الاتصال المباشر مشفّر عبر WebRTC ويستخدم خوادم عامة لاكتشاف الأجهزة. قد تمنعه بعض الشبكات. لا توجد نسخة سحابية.|Keep both apps open. Encrypted WebRTC uses public discovery servers. Some networks may block it. No cloud backup.")}</small>
 <small>${t("من يملك الرمز يستطيع قراءة مكتبتك وتعديلها وحذفها. تُدمج المكتبتان بما فيهما بطاقة العنوان وخلفيتها والصور والتكاليف، وقد تتكرر النسخ المستوردة سابقًا. يُفضّل البدء بجهاز ثانٍ فارغ. يسود آخر تعديل للمقتنى بحسب ساعة الجهاز.|Code holders can read, edit and delete your collection. Libraries merge, including title cards, backgrounds, photos and costs. Start with an empty second device to avoid duplicate imports. Latest device timestamp wins per item.")}</small>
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
  return { publish, save, panel };
}
