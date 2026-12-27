import { countText, dateLocale } from "./regional.js";
import { stamp } from "./revision.js";
import {
  bookLibrary,
  validLibrary,
  validateCard,
  libraryName,
} from "./title.js";
import { sanitize } from "./sync.js";
import { release } from "./locale.js";
import { shelfKey } from "./vault.js";
import { fields } from "./formats.js";

const encoder = new TextEncoder();
const magic = encoder.encode("RIWAQ01");
const requireValid = (value) => {
  if (!value) throw Error("Invalid RIWAQ archive");
};
// Binary v1: signature, salt (16 bytes), nonce (12), authenticated JSON including GCM tag.
async function archiveKey(password, salt) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: 600000 },
    key,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
export async function seal(data, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: magic },
    await archiveKey(password, salt),
    encoder.encode(JSON.stringify(data)),
  );
  return new Blob([magic, salt, iv, encrypted], {
    type: "application/octet-stream",
  });
}
export async function unseal(file, password) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  requireValid(bytes.length > 51 && magic.every((v, i) => bytes[i] === v));
  const raw = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: bytes.subarray(23, 35), additionalData: magic },
    await archiveKey(password, bytes.subarray(7, 23)),
    bytes.subarray(35),
  );
  return JSON.parse(new TextDecoder().decode(raw));
}
function cleanBook(row) {
  requireValid(
    !row.deleted &&
      typeof row.title === "string" &&
      validLibrary(row.syncId) &&
      (row.libraryId == null ||
        row.libraryId === 1 ||
        validLibrary(row.libraryId)),
  );
  const book = sanitize(row);
  for (const k of Object.keys(row)) {
    if (
      (Object.hasOwn(fields, k) || k.startsWith("extra:")) &&
      row[k] !== undefined &&
      row[k] !== ""
    )
      requireValid(book[k] === row[k]);
  }
  requireValid(!row.digital || book.digital);
  requireValid(!row.transfer || book.transfer);
  delete book.ancestors;
  return book;
}
async function snapshot(db) {
  return db.transaction("r", db.cards, db.copies, db.desk, async () => {
    const books = (await db.copies.toArray()).map(cleanBook);
    const cards = await db.cards.toArray();
    const shelves = await db.desk.where("id").startsWith("shelf:").toArray();
    return { schema: 1, time: Date.now(), release, books, cards, shelves };
  });
}
function prepare(data, t) {
  requireValid(
    data.schema === 1 &&
      Number.isSafeInteger(data.time) &&
      Number.isFinite(new Date(data.time).valueOf()),
  );
  for (const v of [data.cards, data.books, data.shelves])
    requireValid(Array.isArray(v));
  const cards = new Map(),
    ids = new Map(),
    counts = new Map(),
    links = new Map();
  function include(id) {
    requireValid(id === 1 || validLibrary(id));
    if (!ids.has(id)) ids.set(id, crypto.randomUUID());
    return ids.get(id);
  }
  for (const c of data.cards) {
    requireValid(!cards.has(c.id));
    include(c.id);
    cards.set(c.id, validateCard(c));
  }
  const books = data.books.map((row) => {
    const b = cleanBook(row),
      id = bookLibrary(b);
    requireValid(!links.has(b.syncId));
    links.set(b.syncId, crypto.randomUUID());
    counts.set(id, (counts.get(id) || 0) + 1);
    b.libraryId = include(id);
    if (b.transfer) b.transfer.home = include(b.transfer.home);
    return b;
  });
  for (const b of books) {
    b.syncId = links.get(b.syncId);
    b.rev = stamp({}).rev;
    if (b.workRef) {
      if (links.has(b.workRef)) b.workRef = links.get(b.workRef);
      else delete b.workRef;
    }
  }
  const shelves = data.shelves.map((s) => {
    const match = /^shelf:(1|[a-f0-9-]{36}):(.+)$/s.exec(s.id);
    requireValid(
      match &&
        (!s.photo ||
          (typeof s.photo === "string" &&
            /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(s.photo))),
    );
    const id = include(match[1] === "1" ? 1 : match[1]);
    const rev = stamp({}).rev,
      points = {};
    if (s.base === s.photoRev)
      for (const [key, pin] of Object.entries(s.points || {})) {
        if (!links.has(key)) continue;
        const { x, y } = pin;
        requireValid(
          [x, y].every((v) => Number.isFinite(v) && v >= 0 && v <= 100),
        );
        points[links.get(key)] = { x, y, rev };
      }
    return {
      id: shelfKey(id) + match[2],
      photo: s.photo || null,
      photoRev: rev,
      base: rev,
      points,
    };
  });
  requireValid(
    ids.size > 0 && new Set(shelves.map((s) => s.id)).size === shelves.length,
  );
  const labels = [];
  const restored = Array.from(ids, ([old, id]) => {
    const card = cards.get(old) || {
      id: old,
      name: "",
      palette: 0,
      theme: "shelf",
      photo: "",
      position: 50,
    };
    const name = libraryName(card, t);
    labels.push(name + " · " + countText(counts.get(old) || 0));
    return validateCard({
      ...card,
      id,
      name: (t("مستعادة · |Restored · ") + name).slice(0, 120),
      rev: stamp({}).rev,
    });
  });
  return { books, cards: restored, shelves, labels };
}
async function addCopies(db, plan) {
  // Only insert into new namespaces. A constraint or quota error rolls back all stores.
  await db.transaction("rw", db.copies, db.cards, db.desk, async () => {
    await db.cards.bulkAdd(plan.cards);
    await db.copies.bulkAdd(plan.books);
    await db.desk.bulkAdd(plan.shelves);
  });
}
export function archivePanel(db, t, open, local, finish) {
  open(
    t("النسخ والاسترجاع|Backups & restore"),
    `<div class="archivePanel">
 <button id="localPoints">${t("نقاط الاستعادة المحلية للمكتبة الحالية|Local recovery points for this library")}</button>
 <h3>${t("ملف مشفّر لجميع المكتبات|Encrypted file for all libraries")}</h3>
 <small>${t("يشمل الفهرس والأغلفة المحفوظة وبطاقات المكتبات وصور الرفوف. احتفظ بملفات القراءة والصوت الأصلية منفصلة. لا يشمل الحسابات أو التضبيطات أو سجل التغييرات.|Includes catalog, saved covers, library cards and shelf photos. Keep original books and audio files separately. Accounts, settings and history are excluded.")}</small>
 <label>${t("كلمة مرور النسخة · ١٠ أحرف على الأقل|Backup password · 10 or more characters")}<input type="password" autocomplete="off" id="backupPass"></label>
 <small>${t("احفظها في مكان آمن. لا يمكن استعادتها.|Keep it safe. A lost password cannot be recovered.")}</small>
 <details><summary>${t("إنشاء نسخة خارجية|Create external backup")}</summary>
 <label>${t("أعد كتابة كلمة المرور|Repeat password")}<input id="repeatPass" type="password" autocomplete="off"></label>
 <button id="archiveSave">${t("تنزيل النسخة المشفّرة|Download encrypted backup")}</button></details>
 <details><summary>${t("تحقق من ملف أو استعد نسخة|Verify or restore a file")}</summary>
 <input id="archiveFile" type="file" accept=".riwaq" aria-label="${t("ملف النسخة|Backup file")}">
 <button id="archiveCheck">${t("فحص ومعاينة|Verify and preview")}</button></details>
 <p role="status"></p><div id="archivePreview" hidden><strong></strong><ul></ul>
 <p>${t("ستُضاف مكتبات منفصلة حتى لو تكررت الأسماء. ستبقى مكتباتك الحالية كما هي. قد تتزامن الإضافات مع أجهزتك وفق إعداداتك.|Separate libraries will be added even if names match. Existing libraries stay unchanged. Additions may sync to your devices according to your settings.")}</p>
 <button class="primary" id="archiveRestore">${t("استعادة كمكتبات جديدة|Restore as new libraries")}</button></div></div>`,
  );
  const panel = document.querySelector(".archivePanel"),
    q = (s) => panel.querySelector(s);
  const pass = q("#backupPass"),
    repeat = q("#repeatPass"),
    file = q("#archiveFile"),
    out = q('[role="status"]'),
    preview = q("#archivePreview");
  let plan;
  function reset() {
    plan = null;
    preview.hidden = true;
    out.textContent = "";
    q("ul").replaceChildren();
  }
  panel.oninput = reset;
  q("#localPoints").onclick = local;
  const active = () => panel.isConnected && panel.closest("dialog").open;
  function action(selector, fn) {
    q(selector).onclick = async () => {
      if (panel.inert) return;
      if (pass.value.length < 10) {
        out.textContent = t(
          "أدخل عشرة أحرف على الأقل|Enter at least 10 characters",
        );
        return;
      }
      panel.inert = true;
      out.textContent = t("جارٍ التنفيذ…|Working…");
      try {
        await fn();
      } catch {
        reset();
        out.textContent = t(
          "تعذّر إكمال العملية. تحقق من كلمة المرور وسلامة الملف والمساحة المتاحة.|Operation failed. Check password, file integrity and free storage.",
        );
      } finally {
        panel.inert = false;
      }
    };
  }
  action("#archiveSave", async () => {
    if (pass.value !== repeat.value) {
      out.textContent = t("كلمتا المرور مختلفتان|Passwords do not match");
      return;
    }
    const data = await snapshot(db);
    if (!data.books.length && !data.cards.length && !data.shelves.length) {
      out.textContent = t("لا توجد مكتبات محفوظة|No saved libraries");
      return;
    }
    const blob = await seal(data, pass.value);
    prepare(await unseal(blob, pass.value), t);
    if (!active()) return;
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download =
      "RIWAQ-" +
      new Date(data.time).toISOString().replaceAll(":", "-") +
      ".riwaq";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    pass.value = repeat.value = "";
    reset();
    out.textContent =
      t(
        "تم فحص النسخة وطلب تنزيلها. المقتنيات|Verified and requested download. Items",
      ) +
      " · " +
      countText(data.books.length);
  });
  action("#archiveCheck", async () => {
    if (!file.files.length) {
      out.textContent = t("اختر ملفاً أولاً|Choose a file first");
      return;
    }
    const data = await unseal(file.files[0], pass.value);
    plan = prepare(data, t);
    if (!active()) return;
    preview.hidden = false;
    q("strong").textContent =
      new Date(data.time).toLocaleString(dateLocale()) +
      " · " +
      t("المقتنيات|Items") +
      " " +
      countText(plan.books.length);
    q("ul").replaceChildren(
      ...plan.labels.map((label) => {
        const li = document.createElement("li");
        li.dir = "auto";
        li.textContent = label;
        return li;
      }),
    );
    out.textContent = t(
      "نسخة سليمة. لم تتغير البيانات.|Verified. No data changed.",
    );
  });
  action("#archiveRestore", async () => {
    if (
      !plan ||
      !confirm(
        t(
          "إضافة المكتبات المعروضة كنسخ جديدة؟|Add the listed libraries as new copies?",
        ),
      )
    ) {
      out.textContent = "";
      return;
    }
    const next = plan;
    reset();
    await addCopies(db, next);
    pass.value = repeat.value = "";
    try {
      await finish(next);
    } catch {
      alert(
        t(
          "تمت الاستعادة. أعد تحميل الصفحة للتحقق من العرض والمزامنة قبل أي محاولة أخرى.|Restored. Reload to check the view and sync before trying again.",
        ),
      );
    }
  });
}
