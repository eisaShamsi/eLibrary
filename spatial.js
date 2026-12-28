import { rounds } from "./rounds.js";
import { storePhoto } from "./shelf-photo.js";
import { twin } from "./twin.js";
import { loadTwin } from "./twin-store.js";
import Dexie from "dexie";
import { catalogKey } from "./script-search.js";
import { isbnOf, bibliography } from "./shelf-catalog.js";

const path = (parts) => parts.filter(Boolean).join(" › ");
// Isolate mixed-script labels for display only, never in saved locations.
const displayPath = (parts) =>
  path(parts.map((p) => (p ? "\u2068" + p + "\u2069" : "")));
const key = (parts) => JSON.stringify(parts.map((p) => p.normalize("NFC")));
const observed = (s) =>
  s.rows
    .filter((r) => r.checked && catalogKey(r.book.title))
    .map((r) => r.book);
function clean(row) {
  const { cover, ...rest } = row.book;
  const book = bibliography(rest);
  return {
    book: { ...book, title: row.book.title },
    checked: !!row.checked,
    uncertain: !!row.uncertain,
    reads: row.reads || 1,
    approved: !!row.approved,
  };
}
// Match individual copies one-to-one. Reserve verified identifiers before
// considering title-only observations. Never pair two conflicting ISBNs.
export function compareShelf(before, after) {
  const unmatched = new Set(before.keys()),
    added = new Set(after.keys());
  const index = (fn) => {
    const m = new Map();
    for (const i of unmatched) {
      const value = fn(before[i]);
      if (!value) continue;
      if (!m.has(value)) m.set(value, []);
      m.get(value).push(i);
    }
    return m;
  };
  function pass(fn, eligible = () => true) {
    const pool = index(fn);
    for (const i of added) {
      if (!eligible(after[i])) continue;
      const j = pool.get(fn(after[i]))?.pop();
      if (j !== undefined) {
        unmatched.delete(j);
        added.delete(i);
      }
    }
  }
  const number = (b) => isbnOf(b.isbn),
    title = (b) => catalogKey(b.title);
  pass(number);
  pass((b) => (number(b) ? "" : title(b)), number);
  pass(title, (b) => !number(b));
  return {
    missing: Array.from(unmatched, (i) => before[i]),
    added: Array.from(added, (i) => after[i]),
  };
}
export function shelfHistory(sessions) {
  const latest = new Map(),
    previous = new Map();
  for (const s of sessions) {
    if (!s.complete) continue;
    const k = key(s.parts);
    if (latest.has(k)) previous.set(k, latest.get(k));
    latest.set(k, s);
  }
  return Array.from(latest, ([k, s]) => {
    const prior = previous.get(k),
      books = observed(s);
    const diff = prior ? compareShelf(observed(prior), books) : null;
    return { ...s, books, diff, prior };
  });
}
export function possibleMoves(shelves) {
  // Only suggest a destination when a single corresponding new sighting
  // occurred after the source baseline. No catalog item is moved.
  const candidates = new Map();
  for (const dest of shelves) {
    for (const book of dest.diff?.added || dest.books) {
      const target = { dest, book };
      for (const k of [catalogKey(book.title), isbnOf(book.isbn)].filter(
        Boolean,
      )) {
        if (!candidates.has(k)) candidates.set(k, new Set());
        candidates.get(k).add(target);
      }
    }
  }
  const proposals = new Map();
  for (const shelf of shelves) {
    for (const book of shelf.diff?.missing || []) {
      const pool = new Set();
      for (const k of [catalogKey(book.title), isbnOf(book.isbn)]) {
        for (const target of candidates.get(k) || []) {
          if (
            target.dest === shelf ||
            (target.dest.time ?? target.dest.id) <=
              (shelf.prior.time ?? shelf.prior.id)
          )
            continue;
          if (!compareShelf([book], [target.book]).missing.length)
            pool.add(target);
          if (pool.size > 1) break;
        }
      }
      if (pool.size !== 1) continue;
      const [target] = pool;
      proposals.set(
        target,
        proposals.has(target)
          ? null
          : { book, from: shelf.parts, to: target.dest.parts },
      );
    }
  }
  return Array.from(proposals.values()).filter(Boolean);
}
const db = new Dexie("riwaq-shelf-sessions");
db.version(1).stores({ sessions: "++id,library" });
db.version(2).stores({ cabinets: "++id,library" });
db.version(3).stores({ photos: "++id,[library+path],session" });
db.version(4).stores({ rounds: "library" });
function el(tag, text) {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  return n;
}
export function spatial(
  root,
  t,
  library,
  read,
  resume,
  update,
  signal,
  books = [],
  current,
  scanPhoto = () => null,
) {
  const get = (id) => root.querySelector("#" + id);
  const toggle = get("spatialToggle"),
    panel = get("spatialPanel"),
    place = get("spinePlace");
  const title = t("خريطة الرفوف|Shelf map");
  const draft = t("حفظ مسودة|Save draft"),
    finish = t("إتمام الجرد|Finish inventory");
  const absent = t("لم يُرصد|Not observed"),
    moved = t("انتقال محتمل|Possible move");
  const local = t("على هذا الجهاز فقط|On this device only");
  const note = t(
    "يُحفظ الجرد محليًا دون تشفير. حفظ صورة الرف اختياري. حدّد الكتب المرصودة قبل إتمام الجرد.|Inventory is stored locally without encryption. Saving the photo is optional. Check observed books before finishing.",
  );
  const histories = t("السجل|History");
  panel.innerHTML = `<div class="pair">
 <label>${t("الغرفة|Room")}<input id="sRoom" dir="auto" maxlength="100" list="rooms"></label>
 <label>${t("الخزانة|Cabinet")}<input id="sCase" dir="auto" maxlength="100" list="cases"></label></div>
 <datalist id="rooms"></datalist><datalist id="cases"></datalist><datalist id="shelves"></datalist>
 <section id="roundHost"></section>
 <section id="twinHost"></section><small>${note}</small>
 <label id="keepWrap" hidden><input type="checkbox" id="keepPhoto"> ${t("صورة الرف|Shelf photo")} · ${local}</label>
 <div class="pair"><button id="draftShelf">${draft}</button><button id="finishShelf">${finish}</button></div>
 <button id="nextShelf" type="button">＋ ${t("رف|Shelf")}</button>
 <small role="status" id="spatialMsg"></small>
 <div id="mapSection" hidden><label>${histories}<select id="sHistory"></select></label>
 <div class="pair"><button id="resumeShelf">${t("استئناف|Resume")}</button><button id="deleteShelf">${t("حذف|Delete")}</button></div>
 <h3>${title}</h3><label>${t("بحث|Search")}<input type="search" id="sSearch" dir="auto"></label><div id="sMap"></div></div>`;
  place.setAttribute("list", "shelves");
  const fields = [get("sRoom"), get("sCase"), place],
    parts = () => fields.map((f) => f.value.trim());
  const history = get("sHistory"),
    msg = get("spatialMsg"),
    map = get("sMap");
  let sessions = [],
    shelves = [],
    moves = [],
    loading = false,
    ready = false;
  const model = twin({
    host: get("twinHost"),
    t,
    db,
    library,
    parts,
    signal,
    run,
    current,
    books,
  });
  for (const field of fields.slice(0, 2))
    field.addEventListener("input", model.setup);
  const round = rounds({
    get,
    t,
    db,
    library,
    fields,
    parts,
    read,
    resume,
    clean,
    books,
    run,
    signal,
    history: () => shelves,
    compare: compareShelf,
  });
  function buttons() {
    round.changed();
    get("roundStart").disabled = loading || !ready || toggle.disabled;

    panel.setAttribute("aria-busy", String(loading));
    get("keepWrap").hidden = !scanPhoto();
    if (get("keepWrap").hidden) get("keepPhoto").checked = false;
    const locked = loading || !ready || toggle.disabled;
    get("draftShelf").disabled = get("finishShelf").disabled =
      locked || !place.value.trim();
    get("resumeShelf").disabled = get("deleteShelf").disabled =
      locked || !history.value;
    toggle.textContent = title + " · " + (displayPath(parts()) || local);
  }
  const date = (s) =>
    new Date(s.time).toLocaleString(document.documentElement.lang || "ar", {
      dateStyle: "medium",
      timeStyle: "short",
      numberingSystem: "latn",
    });
  function draw() {
    map.replaceChildren();
    const q = catalogKey(get("sSearch").value);
    const visible = (b) => !q || catalogKey(b.title).includes(q);
    const groups = new Map();
    for (const shelf of shelves) {
      const [room, cabinet, label] = shelf.parts;
      const books = shelf.books.filter(visible);
      const missing = shelf.diff?.missing.filter(visible) || [];
      if (q && !books.length && !missing.length) continue;
      const group = key([room, cabinet]);
      if (!groups.has(group)) {
        const section = el("section");
        section.className = "sCabinet";
        const head = el("b", displayPath([room, cabinet]) || t("الرف|Shelf"));

        section.append(head);
        groups.set(group, section);
        map.append(section);
      }
      const bar = el("button", label + " · " + books.length);
      bar.type = "button";
      bar.className = "sBar";
      bar.dir = "auto";
      const list = el("div");
      list.hidden = !q;
      bar.setAttribute("aria-expanded", String(!list.hidden));
      function fill() {
        if (list.childElementCount) return;
        list.append(el("small", date(shelf)));
        for (const b of books) {
          const item = el("div", b.title);
          item.dir = "auto";
          list.append(item);
        }
      }
      if (q) fill();
      bar.onclick = () => {
        fill();
        list.hidden = !list.hidden;
        bar.setAttribute("aria-expanded", String(!list.hidden));
      };
      groups.get(group).append(bar, list);
      if (shelf.diff) {
        const delta = el("div");
        delta.className = "sDelta";
        delta.append(
          el("small", t("السابق|Previous") + " · " + date(shelf.prior)),
        );
        for (const [items, name] of [
          [missing, absent],
          [shelf.diff.added.filter(visible), t("جديد|New")],
        ]) {
          if (items.length)
            delta.append(
              el(
                "div",
                name +
                  " (" +
                  items.length +
                  ") · " +
                  items.map((b) => b.title).join(" · "),
              ),
            );
        }
        groups.get(group).append(delta);
      }
    }
    for (const move of moves.filter((m) => visible(m.book))) {
      const line = el("div");
      line.append(
        el("b", moved + " · "),
        el("bdi", move.book.title),
        el("div", t("السابق|Previous") + " · " + displayPath(move.from)),
        el("div", t("الحالي|Current") + " · " + displayPath(move.to)),
      );
      line.className = "sMove";
      map.prepend(line);
    }
    if (!map.children.length)
      map.append(el("small", t("لا توجد نتائج|No results")));
  }
  function refresh() {
    history.replaceChildren();
    for (const s of sessions.slice().reverse())
      history.add(
        new Option(
          (s.complete ? "✓ " : "✎ ") +
            displayPath(s.parts) +
            " · " +
            date(s) +
            " · " +
            s.rows.filter((r) => r.checked).length +
            " #" +
            s.id,
          s.id,
        ),
      );
    get("mapSection").hidden = !sessions.length;
    for (const [i, id] of ["rooms", "cases", "shelves"].entries()) {
      const values = new Set(sessions.map((s) => s.parts[i]).filter(Boolean));
      get(id).replaceChildren(...Array.from(values, (v) => new Option(v, v)));
    }
    shelves = shelfHistory(sessions);
    moves = possibleMoves(shelves);
    draw();
  }
  async function run(action) {
    if (loading || signal.aborted) return;
    loading = true;
    buttons();
    msg.textContent = "";
    try {
      await action();
      const data = await loadTwin(db, library);
      sessions = data.sessions;
      if (signal.aborted) return;
      await round.load();
      ready = true;
      refresh();
      model.update(data, shelves);
    } catch {
      msg.textContent = t("تعذّر الحفظ|Save failed");
    } finally {
      loading = false;
      buttons();
    }
  }
  toggle.onclick = () => {
    panel.hidden = !panel.hidden;
    toggle.setAttribute("aria-expanded", String(!panel.hidden));
    if (!panel.hidden) run(() => {});
  };
  for (const f of fields) f.addEventListener("input", update);
  get("sSearch").oninput = draw;
  function save(complete) {
    const rows = read().map(clean);
    if (!place.value.trim() || (!complete && !rows.length)) {
      msg.textContent = t("لا توجد نتائج|No results");
      return;
    }
    const s = { parts: parts(), rows, library, complete, time: Date.now() };
    if (
      complete &&
      !confirm(
        finish +
          " · " +
          displayPath(s.parts) +
          " (" +
          observed(s).length +
          ")?",
      )
    )
      return;
    const photo = complete && get("keepPhoto").checked && scanPhoto();
    run(async () => {
      const data = photo ? await photo() : null;
      signal.throwIfAborted();
      await db.transaction("rw", db.sessions, db.photos, async () => {
        const id = await db.sessions.add(s);
        if (data) await storePhoto(db, { ...s, id }, data);
      });
      get("keepPhoto").checked = false;
      msg.textContent =
        t("حُفظت نسخة محلية|Local copy saved") + " · " + displayPath(s.parts);
    });
  }
  get("draftShelf").onclick = () => save(false);
  get("finishShelf").onclick = () => save(true);
  get("nextShelf").onclick = () => {
    if (
      read().length &&
      !confirm(t("استبدال المسودة المفتوحة؟|Replace the open draft?"))
    )
      return;
    place.value = "";
    resume([]);
    msg.textContent = "";
    place.focus();
  };
  get("resumeShelf").onclick = () => {
    const s = sessions.find((s) => s.id === Number(history.value));
    if (!s || toggle.disabled) return;
    if (
      read().length &&
      !confirm(t("استبدال المسودة المفتوحة؟|Replace the open draft?"))
    )
      return;
    fields.forEach((f, i) => (f.value = s.parts[i]));
    model.setup();
    resume(s.rows.map(clean));
    msg.textContent = t("استئناف|Resume") + " · " + displayPath(s.parts);
  };
  get("deleteShelf").onclick = () => {
    const id = Number(history.value);
    if (
      !confirm(
        t("حذف هذه النسخة؟|Delete this copy?") +
          " " +
          history.selectedOptions[0].text,
      )
    )
      return;
    run(() =>
      db.transaction("rw", db.sessions, db.photos, async () => {
        if ((await db.sessions.get(id))?.library !== library) return;
        await db.photos.where("session").equals(id).delete();
        await db.sessions.delete(id);
      }),
    );
  };
  return { buttons, capture: round.capture, location: () => path(parts()) };
}
