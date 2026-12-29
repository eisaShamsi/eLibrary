import { currencyCodes } from "./currency.js";
import { deskScopes } from "./desk-sync.js";
import { orders } from "./ordering.js";
import { shelfOptions, shelfLabels } from "./shelves.js";
import { prefs, defaults, apply } from "./preferences.js";

const scopeKey = "eLibrary.syncChoices",
  versionsKey = "eLibrary.settingVersions",
  historyKey = "eLibrary.recent";
const labels = {
  defaultCurrency: "العملة الافتراضية|Default currency",
  ...deskScopes,
  identities:
    "الهويات المعتمدة · إضافة الناقص فقط، فك الربط محلي|Confirmed identities · additions only, unlink locally",
  projects: "مشروعات مشفّرة|Encrypted projects",
  roadmaps:
    "مسارات القراءة والملاحظات · إضافة نسخ فقط|Reading roadmaps and notes · add copies only",
  quotes:
    "دفتر الاقتباسات · السحابة وملف المزامنة، إضافات فقط دون الفهرس|Quotation notebook · cloud and sync file, additions only, no index",
  ...shelfLabels,
  books:
    "مقتنيات جميع المكتبات والأغلفة والحذف|All libraries’ items, covers and deletions",
  card: "أسماء المكتبات ومواقعها وبطاقاتها وخلفياتها|Library names, locations, cards and backgrounds",
  lang: "لغة الواجهة|Interface language",
  font: "نوع الخط|Font family",
  size: "حجم الخط|Text size",
  theme: "ثيم التطبيق|App theme",
  view: "شكل العرض|Layout",
  cover: "حجم الأغلفة|Cover size",
  order: "ترتيب المقتنيات|Sort order",
  wide: "العناوين الكاملة|Full titles",
  rating: "عرض التقييم|Show ratings",
  location: "عرض الموقع|Show location",
  history: "خيار حفظ سجل البحث|Remember searches setting",
  recent: "عبارات البحث الأخيرة ومسحها|Recent searches and deletions",
  arabic: "مصدر صفحات|Safahat source",
  google: "مصدر كتب Google|Google Books source",
  shamela: "المكتبة الشاملة|Shamela",
  appleBooks: "أغلفة Apple Books|Apple Books covers",
  archive: "مصدر أرشيف الإنترنت|Internet Archive source",
  automatic: "تشغيل البحث التلقائي وإيقافه|Automatic lookup on or off",
};
const choices = {
  defaultCurrency: currencyCodes,
  lang: ["ar", "en"],
  font: ["noto", "cairo", "amiri", "system"],
  size: ["90", "100", "110", "120", "135"],
  theme: ["light", "sand", "mint", "night"],
  view: ["grid", "list", "shelves"],
  ...Object.fromEntries(
    Object.entries(shelfOptions).map(([k, v]) => [k, Object.keys(v)]),
  ),
  cover: ["small", "normal", "large"],
  order: orders.map((_, i) => String(i)),
};
const keys = Object.keys(labels);
const fields = keys.filter(
  (k) =>
    k !== "identities" &&
    k !== "projects" &&
    k !== "roadmaps" &&
    k !== "quotes" &&
    k !== "books" &&
    k !== "card" &&
    !Object.hasOwn(deskScopes, k),
);
const initial = { ...defaults, lang: "ar", recent: [], automatic: false };
const get = (key, fallback) =>
  JSON.parse(localStorage.getItem(key) || JSON.stringify(fallback));
const readScope = () =>
  new Set(get(scopeKey, ["books", "card"]).filter((k) => keys.includes(k)));
let selected = readScope();
export const enabled = (k) => selected.has(k);
function current() {
  return {
    ...prefs,
    lang: localStorage.lang === "en" ? "en" : "ar",
    recent: get(historyKey, []),
    automatic: localStorage.multiSourceBooks === "on",
  };
}
function valid(k, v) {
  if (k === "recent")
    return (
      Array.isArray(v) &&
      v.length <= 20 &&
      v.every((x) => typeof x === "string" && x.length <= 4096)
    );
  return choices[k] ? choices[k].includes(v) : typeof v === "boolean";
}
const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
let previous = current();
const revisions = get(versionsKey, {});
for (const k of fields) {
  if (!revisions[k])
    revisions[k] = equal(previous[k], initial[k])
      ? "0000000000000-00000000-0000-0000-0000-000000000000"
      : "0000000000001-" + crypto.randomUUID();
}
const persist = () =>
  localStorage.setItem(versionsKey, JSON.stringify(revisions));
persist();

export function snapshotSettings() {
  const data = current();
  return Object.fromEntries(
    fields
      .filter((k) => enabled(k) && revisions[k] && valid(k, data[k]))
      .map((k) => [k, { value: data[k], rev: revisions[k] }]),
  );
}
export function receiveSettings(data) {
  const changed = {};
  for (const k of fields) {
    const record = data?.[k];
    if (
      !enabled(k) ||
      !record ||
      !valid(k, record.value) ||
      typeof record.rev !== "string" ||
      !/^\d{13}-[0-9a-f-]{36}$/.test(record.rev) ||
      record.rev <= (revisions[k] || "")
    )
      continue;
    const { value, rev } = record;
    changed[k] = { value, rev };
    revisions[k] = rev;
    if (k === "lang") localStorage.lang = value;
    else if (k === "automatic")
      localStorage.multiSourceBooks = value ? "on" : "off";
    else if (k === "recent")
      localStorage.setItem(historyKey, JSON.stringify(value));
    else prefs[k] = value;
  }
  if (Object.keys(changed).length) {
    previous = current();
    apply(false);
    persist();
    window.dispatchEvent(
      new CustomEvent("settings-received", { detail: Object.keys(changed) }),
    );
  }
  return changed;
}
export function watchSettings(send, reconfigure) {
  window.addEventListener("settings-edited", () => {
    const next = current(),
      changed = [];
    for (const k of fields)
      if (!equal(previous[k], next[k])) {
        revisions[k] =
          Math.max(Date.now(), (parseInt(revisions[k]) || 0) + 1) +
          "-" +
          crypto.randomUUID();
        if (enabled(k)) changed.push(k);
      }
    previous = next;
    persist();
    if (changed.length) {
      const snapshot = snapshotSettings();
      send(
        Object.fromEntries(
          changed.filter((k) => snapshot[k]).map((k) => [k, snapshot[k]]),
        ),
      );
    }
  });
  window.addEventListener("storage", (e) => {
    if (e.key === scopeKey) {
      selected = readScope();
      reconfigure();
      reflect();
    }
    if (e.key === versionsKey) {
      Object.assign(revisions, get(versionsKey, {}));
      Object.assign(prefs, get("elibraryPrefs", {}));
      previous = current();
      apply(false);
      window.dispatchEvent(
        new CustomEvent("settings-received", { detail: fields }),
      );
    }
  });
}
function reflect() {
  for (const input of document.querySelectorAll("[data-sync-option]"))
    input.checked = enabled(input.dataset.syncOption);
}
export function optionsPanel(el, t, reconfigure) {
  el.innerHTML = `<legend>${t("ما الذي تريد مزامنته؟|Choose what to sync")}</legend>
 <small>${t("حدّد العناصر على كل جهاز للإرسال والاستقبال عبر الربط المباشر والملفات. تبقى خيارات المزامنة ورمز الربط وأذونات المجلد محلية.|Choose items on each device for sending and receiving via pairing and files. Sync choices, pairing codes and folder permissions stay local.")}</small>
 <small>${t("خيارات الرفوف الفعلية والرغبات والأرفف الذكية والاسترجاع تخص السحابة وملفات المزامنة. فعّل المقتنيات على الجهازين لمطابقة النسخ. قد يتضمن السجل بيانات الكتب السابقة وصورها حتى عند تعطيل المقتنيات. مسح السجل ينتقل للأجهزة المشاركة.|Physical shelves, wishes, smart shelves and recovery use cloud or sync files. Enable books on both devices to match copies. History can include old book data and covers even when books are off. Clearing history propagates to participating devices.")}</small>
 <div class="scopeButtons"><button id="syncAll">${t("تحديد الكل|Select all")}</button><button id="syncNone">${t("إلغاء التحديد|Clear selection")}</button></div>
 <div class="scopeGrid">${keys.map((k) => `<label><input type="checkbox" data-sync-option="${k}">${t(labels[k])}</label>`).join("")}</div>
 <small>${t("يتضمن السجل آخر ٢٠ عبارة. تعتمد المزامنة أحدث نسخة للسجل بما فيها الحذف. قد يرسل البحث التلقائي عناوين الكتب إلى المصادر المحددة. إلغاء التحديد لا يمحو النسخ السابقة.|The latest history of 20 searches wins, including deletions. Automatic lookup can send titles to selected sources. Deselecting does not erase earlier copies.")}</small>`;
  function select(next) {
    selected = next;
    localStorage.setItem(scopeKey, JSON.stringify([...selected]));
    reflect();
    reconfigure();
  }
  el.onchange = (e) => {
    e.stopPropagation();
    const next = new Set(selected),
      k = e.target.dataset.syncOption;
    if (e.target.checked) next.add(k);
    else next.delete(k);
    select(next);
  };
  el.querySelector("#syncAll").onclick = () => select(new Set(keys));
  el.querySelector("#syncNone").onclick = () => select(new Set());
  reflect();
}
export const syncKeys = () =>
  [...selected].filter(
    (k) =>
      k !== "identities" &&
      k !== "projects" &&
      k !== "roadmaps" &&
      k !== "quotes" &&
      !Object.hasOwn(deskScopes, k),
  );
