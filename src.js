import { stamp, schema, syncLibrary } from "./sync.js";
import { attachScanner } from "./scanner.js";
import {
  clean,
  lookup,
  choose,
  identity,
  eligible,
  additions,
  verifyCover,
  editionDetails,
} from "./metadata.js";
import "@fontsource-variable/noto-sans-arabic";
import "./style.css";
import { attachHistory } from "./history.js";
import { prefs, settings, apply, about } from "./preferences.js";
import "./prefs.css";
import { showTitle, initTitle } from "./title.js";
apply();
import Dexie from "dexie";
import {
  createIcons,
  Settings,
  BookOpen,
  MapPin,
  Languages,
  ArrowLeftRight,
  Plus,
  Search,
  LayoutGrid,
  List,
  SlidersHorizontal,
  Check,
  X,
  Camera,
  Trash2,
  Download,
  Star,
  LibraryBig,
  BookMarked,
  BookCheck,
  ArrowDownWideNarrow,
} from "lucide";
import {
  cell,
  detect,
  extract,
  transpose,
  autoMap,
  extraKeys,
  extraKey,
  fields,
  choices,
  norm,
  read,
  save,
  normalizeCopy,
} from "./formats";
const icons = () =>
  createIcons({
    icons: {
      Settings,
      BookOpen,
      MapPin,
      Languages,
      ArrowLeftRight,
      Plus,
      Search,
      LayoutGrid,
      List,
      SlidersHorizontal,
      Check,
      X,
      Camera,
      Trash2,
      Download,
      Star,
      LibraryBig,
      BookMarked,
      BookCheck,
      ArrowDownWideNarrow,
    },
  });
const icon = (name) => `<i data-lucide="${name}"></i>`;
const $ = (selector) => document.querySelector(selector);
const esc = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const db = new Dexie("eLibrary");
db.version(1).stores({ copies: "++id" });
schema(db);
await initTitle(db);
let en = localStorage.lang === "en",
  items = (await db.copies.reverse().toArray()).map(normalizeCopy),
  tab = 0,
  kind = "",
  place = "",
  query = "",
  order = prefs.order,
  list = prefs.view === "list";
const t = (s) => s.split("|")[+en];
const sync = syncLibrary(
  db,
  async () => {
    activeSearch?.abort();
    items = (await db.copies.reverse().toArray()).map(normalizeCopy);
    localStorage.started = "1";
    demo = false;
    const focus = document.activeElement?.id === "q";
    render();
    if (focus) $("#q").focus();
  },
  t,
);
const dialog = $("dialog");
const sample = [
  ["مقدمة ابن خلدون", "ابن خلدون", 2, 2],
  ["The Great Gatsby", "F. Scott Fitzgerald", 0, 1],
  ["الأيام", "طه حسين", 0, 0],
  ["فن الحرب", "سون تزو", 0, 2],
  ["ناشيونال جيوغرافيك", "العربية", 1, 0],
  ["حي بن يقظان", "ابن طفيل", 0, 1],
  ["العبرات", "مصطفى لطفي المنفلوطي", 0, 2],
  ["Pride and Prejudice", "Jane Austen", 0, 0],
].map(([title, author, type, status], art) => ({
  title,
  author,
  type: String(type),
  status: String(status),
  art,
  location: "رف " + ((art % 3) + 1),
}));
const extraFields = () => [
  ...new Set([
    ...JSON.parse(localStorage.extraFields || "[]"),
    ...extraKeys(items),
  ]),
];
let demo = !items.length && !localStorage.started;
const books = () => (demo ? sample : items);
const safeCover = (url) =>
  /^(https:\/\/|data:image\/(png|jpeg|webp|gif);base64,)/i.test(url || "");
function notify(msg) {
  const out = $("output");
  out.hidden = false;
  out.textContent = msg;
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => (out.hidden = true), 4000);
}
function openPanel(title, html) {
  dialog.innerHTML = `<div class="heading"><h2>${title}</h2><button id="close" aria-label="${t("إغلاق|Close")}">${icon("x")}</button></div>${html}<p class="error" role="alert"></p>`;
  $("#close").onclick = () => dialog.close();
  icons();
  dialog.showModal();
  dialog.scrollTop = 0;
}
async function refresh() {
  localStorage.started = "1";
  demo = false;
  items = (await db.copies.reverse().toArray()).map(normalizeCopy);
  query = place = kind = "";
  tab = 0;
  dialog.close();
  render();
}
window.addEventListener("settings-received", ({ detail: keys }) => {
  if (keys.every((k) => k === "recent")) {
    $("#q")?.onhistorychange?.();
    return;
  }
  if (
    keys.some((k) => ["automatic", "arabic", "archive", "google"].includes(k))
  ) {
    activeSearch?.abort();
    searchError = false;
    deferred.clear();
  }
  en = localStorage.lang === "en";
  list = prefs.view === "list";
  order = prefs.order;
  const focused = document.activeElement?.id === "q";
  render();
  if (focused) $("#q").focus();
  const panel = dialog.open && $("#prefs");
  if (panel) {
    for (const input of panel.querySelectorAll("[name]")) {
      const value = prefs[input.name];
      if (input.type === "radio") input.checked = input.value === value;
      else if (input.type === "checkbox") input.checked = value;
      else input.value = value;
    }
  }
});
function render() {
  document.documentElement.lang = en ? "en" : "ar";
  document.documentElement.dir = en ? "ltr" : "rtl";
  $("header").innerHTML =
    `<nav><strong dir="ltr"><img src="./logo.svg" width="39">eLibrary</strong><button id="transfer">${icon("arrow-left-right")}${t("استيراد وتصدير|Import & export")}</button><button id="settings" aria-label="${t("التضبيطات|Settings")}">${icon("settings")}<span>${t("التضبيطات|Settings")}</span></button><button id="lang">${icon("languages")}${en ? "العربية" : "English"}</button></nav>`;
  $("#lang").onclick = () => {
    en = !en;
    localStorage.lang = en ? "en" : "ar";
    window.dispatchEvent(new Event("settings-edited"));
    render();
  };
  $("#transfer").onclick = transfer;
  $("#settings").onclick = () => {
    activeSearch?.abort();
    settings(
      openPanel,
      t,
      () => {
        list = prefs.view === "list";
        order = prefs.order;
        $("#order").value = order;
        show();
        searchStatus();
      },
      sync.panel,
    );
  };
  const totals = [
    books().length,
    ...["2", "1", "0"].map(
      (n) => books().filter((b) => (b.status || "0") === n).length,
    ),
  ];
  $("main").innerHTML = `<section class="hero"><h1 class="libraryName"></h1>
 <div class="stats">${["إجمالي المقتنيات|Total items", "مقروء|Read", "قيد القراءة|Reading", "غير مقروء|Unread"].map((s, i) => `<button data-tab="${i}" aria-pressed="${i === tab}">${icon(["library-big", "book-check", "book-open", "book-marked"][i])}<b>${totals[i]}</b><small>${t(s)}</small></button>`).join("")}</div></section>
 <aside id="enrichment"></aside>
 <div class="bar"><div class="search">${icon("search")}<input id="q" autocomplete="off" aria-controls="recent" aria-expanded="false" value="${esc(query)}" type="search" placeholder="${t("ابحث بالعنوان، المؤلف، الرقم الدولي أو المكان…|Search title, author, ISBN or location…")}"><div id="recent" hidden></div></div>
 <button class="primary" id="add">${icon("plus")}${t("إضافة مقتنى|Add item")}</button></div>
 <div class="bar tools"><div class="tabs">${["الكل|All", "كتب|Books", "مجلات|Magazines", "مراجع|References"].map((s, i) => `<button data-kind="${i ? i - 1 : ""}">${t(s)}</button>`).join("")}</div>
 <button id="filters">${icon("sliders-horizontal")}${t("تصفية|Filter")}</button>
 <label class="sort">${icon("arrow-down-wide-narrow")}<select aria-label="${t("ترتيب|Sort")}" id="order">${["الأحدث إضافة|Newest", "الأقدم إضافة|Oldest", "العنوان|Title", "المؤلف|Author"].map((s, i) => `<option value="${i}" ${order == i ? "selected" : ""}>${t(s)}</option>`).join("")}</select></label>
 <div class="views"><button id="grid" aria-label="${t("شبكة|Grid")}">${icon("layout-grid")}</button><button id="list" aria-label="${t("قائمة|List")}">${icon("list")}</button></div></div>
 <div id="info"></div><div id="results"></div><footer>${t("تُحفظ مكتبتك في هذا المتصفح. احتفظ بنسخة احتياطية دورية.|Stored in this browser. Back up regularly.")} · <a href="https://openlibrary.org/">Open Library</a> · <a href="https://www.safahat.org/books/">صفحات</a><button id="about">${t("حول التطبيق|About")}</button></footer>`;
  showTitle(t);
  $("#about").onclick = () => about(openPanel, t);
  attachHistory($("#q"), t, esc);
  $("#add").onclick = () => edit();
  $("#q").oninput = (e) => {
    query = e.target.value;
    show();
  };
  $("#order").onchange = (e) => {
    order = prefs.order = e.target.value;
    apply();
    show();
  };
  $("#filters").onclick = filters;
  $("#list").onclick = () => {
    list = true;
    prefs.view = "list";
    apply();
    show();
  };
  $("#grid").onclick = () => {
    list = false;
    prefs.view = "grid";
    apply();
    show();
  };
  document.querySelectorAll("[data-tab]").forEach(
    (btn) =>
      (btn.onclick = () => {
        tab = tab === +btn.dataset.tab ? 0 : +btn.dataset.tab;
        show();
      }),
  );
  document.querySelectorAll("[data-kind]").forEach(
    (btn) =>
      (btn.onclick = () => {
        kind = btn.dataset.kind;
        show();
      }),
  );
  show();
  searchStatus();
  startSearch();
}
let detailsFilter = 0;
const detailOptions = [
  "الكل|All",
  "بحاجة إلى مراجعة|Review matches",
  "بلا غلاف|Missing cover",
  "بلا مؤلف ورقم ISBN|Missing both author and ISBN",
  "حُدّثت تلقائيًا|Automatically updated",
];
function filters() {
  const locations = [
    ...new Set(
      books()
        .map((b) => b.location)
        .filter(Boolean),
    ),
  ];
  openPanel(
    t("تصفية المكتبة|Filter library"),
    `<label>${t(fields.location)}<select id="location"><option value="">${t("كل الأماكن|All locations")}</option>${locations.map((s) => `<option ${place === s ? "selected" : ""}>${esc(s)}</option>`).join("")}</select></label>
 <label>${t(fields.status)}<select id="reading">${["الكل|All", ...choices.status.slice().reverse()].map((s, i) => `<option ${i === tab ? "selected" : ""}>${t(s)}</option>`).join("")}</select></label>
 <label>${t("الأغلفة والبيانات|Covers and details")}<select id="detailsFilter">${detailOptions.map((s, i) => `<option ${detailsFilter === i ? "selected" : ""}>${t(s)}</option>`).join("")}</select></label><button class="primary" id="apply">${t("تطبيق|Apply")}</button>`,
  );
  $("#apply").onclick = () => {
    place = $("#location").value;
    tab = $("#reading").selectedIndex;
    detailsFilter = $("#detailsFilter").selectedIndex;
    dialog.close();
    show();
  };
}
function show(keepPage = false) {
  document
    .querySelectorAll("[data-tab]")
    .forEach((btn) =>
      btn.setAttribute("aria-pressed", +btn.dataset.tab === tab),
    );
  document
    .querySelectorAll("[data-kind]")
    .forEach((btn) =>
      btn.classList.toggle("active", btn.dataset.kind === kind),
    );
  $("#filters").classList.toggle("active", !!(place || tab || detailsFilter));
  $("#list").classList.toggle("active", list);
  $("#grid").classList.toggle("active", !list);
  let rows = books().filter(
    (b) =>
      (!tab || (b.status || "0") === String(3 - tab)) &&
      (!place || place === b.location) &&
      [true, b.needsReview, !b.cover, !b.author && !b.isbn, b.autoUpdated][
        detailsFilter
      ] &&
      (!kind || (b.type || "0") === kind) &&
      norm(
        [
          b.title,
          b.author,
          b.location,
          b.isbn,
          b.barcode,
          b.publisher,
          b.language,
          b.serial,
          b.translator,
          ...Object.entries(b)
            .filter(([k]) => k.startsWith("extra:"))
            .map(([, v]) => v),
          b.contributors,
        ].join(" "),
      ).includes(norm(query)),
  );
  if (order == 1) rows.reverse();
  if (order >= 2) {
    const k = order == 2 ? "title" : "author";
    rows.sort((a, b) => norm(a[k]).localeCompare(norm(b[k]), en ? "en" : "ar"));
  }
  $("#info").innerHTML =
    (demo
      ? `<span>${t("مقتنيات تجريبية|Sample collection")}</span><button id="start">${t("بدء مكتبتي الفارغة|Start empty")}</button>`
      : "") +
    (place || tab || detailsFilter
      ? `<button id="clear">${detailsFilter ? t(detailOptions[detailsFilter]) : ""} ${esc(place)} ${tab ? t(choices.status[3 - tab]) : ""} ${icon("x")}</button>`
      : "");
  if ($("#start")) $("#start").onclick = refresh;
  if ($("#clear"))
    $("#clear").onclick = () => {
      place = "";
      detailsFilter = 0;
      tab = 0;
      show();
    };
  const el = $("#results");
  const limit = keepPage
    ? Math.max(80, el.querySelectorAll(".card").length)
    : 80;
  el.className = list ? "list" : "grid";
  el.innerHTML = "";
  let shown = 0;
  function more() {
    const first = shown;
    shown += first ? 80 : limit;
    const part = rows.slice(first, shown);
    const html =
      part
        .map(
          (b, i) =>
            `<button class="card" data-book="${b.id || 0}" data-row="${first + i}"><div class="stage"><div class="cover c${b.art ?? i % 8}"><b dir="auto">${esc(b.title)}</b><small dir="auto">${esc(b.author)}</small>${safeCover(b.cover) ? `<img loading="lazy" referrerpolicy="no-referrer" src="${esc(b.cover)}" alt="">` : ""}</div></div><div class="meta"><b dir="auto">${esc(b.title)}</b><span dir="auto">${esc(b.author) || "—"}</span>${ratingDisplay(b.rating)}<small class="reviewBook" ${b.needsReview ? "" : "hidden"}>${t("راجع المطابقات|Review matches")}</small></div><div class="bottom"><small class="s${b.status || 0}">${t(choices.status[b.status || 0])}</small><span>${icon("map-pin")}${esc(b.location) || "—"}</span></div></button>`,
        )
        .join("") ||
      `<p class="empty">${books().length ? t("لا توجد نتائج مطابقة|No matches") : t("أضف أول مقتنى أو استورد قائمة كتبك|Add your first item or import your collection")}</p>`;
    el.insertAdjacentHTML("beforeend", html);
    el.querySelectorAll("img").forEach(
      (img) => (img.onerror = () => img.remove()),
    );
    el.querySelectorAll(".card").forEach(
      (btn) => (btn.onclick = () => edit(rows[btn.dataset.row])),
    );
    if (shown < rows.length) {
      const button = document.createElement("button");
      button.className = "moreResults";
      button.textContent =
        t("عرض المزيد|Show more") + " (" + shown + " / " + rows.length + ")";
      button.onclick = () => {
        button.remove();
        more();
      };
      el.append(button);
    }
    icons();
  }
  more();
}
function mappingPanel(tables, preview, update) {
  const container = document.createElement("div");
  preview.before(container);
  for (const table of tables) {
    const section = document.createElement("section");
    section.className = "mapping";
    container.append(section);
    function draw(open = false) {
      section.innerHTML = `<label><input type="checkbox" class="include" ${table.enabled ? "checked" : ""}> ${esc(table.sheet)} · <strong></strong></label><div class="warning"></div>
 <details ${open ? "open" : ""}><summary>${t("مراجعة ربط الحقول|Review field mapping")}</summary>
 <div class="pair"><label>${t("مكان أسماء الحقول|Field labels")}<select class="axis">
 <option>${t("في صف|In a row")}</option><option ${table.vertical ? "selected" : ""}>${t("في عمود|In a column")}</option></select></label>
 <label>${t("الرقم (0 بلا أسماء)|Number (0 if none)")}<input type="number" class="offset" min="0" max="${table.rows.length}" value="${table.header + 1}"></label></div>
 <div class="columnMap"></div></details>`;
      const find = (s) => section.querySelector(s);
      const included = find(".include");
      const refresh = () => {
        const result = extract(table);
        table.result = result;
        find("strong").textContent =
          result.books.length + " " + t("سجل|records");
        find(".warning").textContent = !table.mapping.includes("title")
          ? t(
              "حدّد حقل العنوان لتضمين هذا الجدول.|Map the title to include this table.",
            )
          : result.flagged.length
            ? t("عنوان بقيمة صفر، راجع السطر|Zero title, check line") +
              " " +
              result.flagged.join(", ")
            : "";
      };
      refresh();
      included.onchange = () => {
        table.enabled = included.checked;
        update();
      };
      if (table.fixed) {
        find("details").remove();
        return;
      }
      function reset() {
        autoMap(table);
        table.enabled = table.mapping.includes("title");
        draw(true);
        update();
      }
      find(".axis").onchange = (e) => {
        table.vertical = !!e.target.selectedIndex;
        table.rows = table.vertical ? transpose(table.data) : table.data;
        table.header = 0;
        reset();
      };
      find(".offset").onchange = (e) => {
        table.header = Math.max(
          -1,
          Math.min(
            table.rows.length - 1,
            Math.floor(Number(e.target.value)) - 1,
          ),
        );
        reset();
      };
      const map = find(".columnMap");
      function columns() {
        map.innerHTML = table.mapping
          .map((key, i) => {
            const sample = table.rows
              .slice(table.header + 1, table.header + 30)
              .map((r) => cell(r[i]))
              .find(Boolean);
            const label = cell(table.rows[table.header]?.[i]);
            const custom = extraKey(label);
            const options = [
              ...new Set([...extraFields(), custom].filter(Boolean)),
            ];
            if (!sample && !label && !table.rows.some((r) => cell(r[i])))
              return "";
            return `<label><span>${i + 1}. ${esc(label.slice(0, 90))}<small dir="auto">${esc(sample?.slice(0, 64))}</small></span><select data-col="${i}"><option value="">${t("تجاهل|Ignore")}</option>${options.map((k) => `<option value="${esc(k)}" ${key === k ? "selected" : ""}>${t("حقل إضافي|Custom")} · ${esc(k.slice(6))}</option>`).join("")}${Object.keys(
              fields,
            )
              .map(
                (k) =>
                  `<option value="${k}" ${k === key ? "selected" : ""}>${t(fields[k])}</option>`,
              )
              .join("")}</select></label>`;
          })
          .join("");
      }
      find("details").ontoggle = (e) => {
        if (e.target.open && !map.childElementCount) columns();
      };
      if (open) columns();
      map.onchange = (e) => {
        const key = e.target.value;
        const previous = table.mapping.indexOf(key);
        if (key && previous >= 0) {
          table.mapping[previous] = "";
          map.querySelector('[data-col="' + previous + '"]').value = "";
        }
        table.mapping[Number(e.target.dataset.col)] = key;
        included.checked = table.enabled = table.mapping.includes("title");
        refresh();
        update();
      };
    }
    draw();
  }
  update();
}

function transfer() {
  openPanel(
    t("استيراد متعدد الأوراق|Multi-sheet import"),
    `<p>${t("اختر ملفًا لاكتشاف الحقول في كل جدول، ثم راجع الربط قبل الإضافة.|Choose a file to detect fields in each table, then review the mapping.")}</p>
 <input type="file" id="import" accept=".csv,.xlsx,.docx,.json"><div id="preview"></div><hr>
 <p>${t("تصدير مكتبتي|Export my library")} (${items.length})</p>
 <div class="formats">${["xlsx", "docx", "csv", "json"].map((f, i) => `<button data-format="${f}">${icon("download")}${["Excel", "Word", "CSV", "JSON"][i]}</button>`).join("")}</div><p>${t("يتضمن JSON صورك المرفوعة. صدّر ملف Excel فارغًا للحصول على نموذج الأعمدة.|JSON includes uploaded images. Export an empty Excel file for a template.")}</p>`,
  );
  const error = $(".error");
  document
    .querySelectorAll("[data-format]")
    .forEach(
      (btn) =>
        (btn.onclick = () =>
          save(items, btn.dataset.format, t, extraFields()).catch(
            () => (error.textContent = t("تعذّر التصدير|Export failed")),
          )),
    );
  $("#import").onchange = async (e) => {
    const preview = $("#preview");
    preview.parentElement.querySelector(".mapping")?.parentElement.remove();
    preview.textContent = t("جارٍ تحليل الملف…|Reading file…");
    error.textContent = "";
    const file = e.target.files[0];
    if (!file) {
      preview.textContent = "";
      return;
    }
    try {
      const tables = (await read(file))
        .filter((table) => table.data.length)
        .map(detect);
      if (e.target.files[0] !== file) return;
      if (!tables.length) throw Error();
      mappingPanel(tables, preview, () => {
        error.textContent = "";
        const selected = tables.filter((table) => table.enabled);
        const valid = selected.flatMap((table) => table.result.books);
        const missing = selected.reduce(
          (count, table) => count + table.result.missing,
          0,
        );
        const key = (b) =>
          norm(b.isbn || b.title + " " + (b.author || "")).replace(
            /[- ]/g,
            "",
          ) +
          "|" +
          norm(b.issue);
        const existing = new Set(items.map(key));
        const seen = new Set(existing);
        const duplicates = [];
        const unique = valid.filter((b) => {
          if (seen.has(key(b))) {
            duplicates.push(b);
            return false;
          }
          seen.add(key(b));
          return true;
        });
        const review = duplicates.length
          ? `<details class="duplicates"><summary>${t("مراجعة التكرار المحتمل|Review possible duplicates")}</summary><ol>${duplicates.map((b) => `<li>${esc([b.serial, b.title, b.author, b.edition, b.year].filter(Boolean).join(" · "))}</li>`).join("")}</ol></details>`
          : "";
        preview.innerHTML = `<p>${t("صالحة|Valid")} ${valid.length} · ${t("بلا عنوان|Missing title")} ${missing} · ${t("تكرار محتمل|Possible duplicates")} ${valid.length - unique.length}</p>${valid
          .slice(0, 3)
          .map((b) => esc(b.title))
          .join(
            " · ",
          )}${review}<label><input id="skip" type="checkbox" ${duplicates.some((b) => existing.has(key(b))) ? "checked" : ""}> ${t("تخطي التكرار المحتمل|Skip possible duplicates")}</label><label><input id="covers" type="checkbox" ${auto() ? "checked" : ""}> ${t("تفعيل البحث في المصادر المحددة بالتضبيطات لجميع المقتنيات برقم ISBN أو العنوان والمؤلف إن توفر|Enable lookup for all items using selected sources by ISBN or title and available author")}</label><button class="primary" id="confirm">${t("إضافة إلى مكتبتي|Add to library")}</button>`;
        const updateCount = () => {
          $("#confirm").textContent =
            t("إضافة إلى مكتبتي|Add to library") +
            " (" +
            ($("#skip").checked ? unique : valid).length +
            ")";
        };
        $("#skip").onchange = updateCount;
        updateCount();
        $("#confirm").disabled =
          !valid.length ||
          selected.some((table) => !table.mapping.includes("title"));
        $("#confirm").onclick = async (event) => {
          const rows = $("#skip").checked ? unique : valid;
          if (!rows.length) {
            error.textContent = t(
              "لا سجلات جديدة. راجع خيار تخطي التكرار.|No new records. Review duplicate settings.",
            );
            return;
          }
          const enableSearch = $("#covers").checked;
          event.target.disabled = true;
          try {
            const records = rows
              .slice()
              .reverse()
              .map((row) => stamp(row));
            await db.transaction("rw", db.copies, () =>
              db.copies.bulkAdd(records),
            );
            records.forEach(sync.publish);
            localStorage.extraFields = JSON.stringify([
              ...new Set([...extraFields(), ...extraKeys(rows)]),
            ]);
            localStorage.multiSourceBooks = enableSearch ? "on" : "off";
            window.dispatchEvent(new Event("settings-edited"));
            if (!enableSearch) activeSearch?.abort();
            await refresh();
            notify(t("تم الاستيراد|Imported"));
          } catch {
            error.textContent = t("تعذّر الحفظ|Save failed");
            event.target.disabled = false;
          }
        };
      });
    } catch {
      if (e.target.files[0] !== file) return;
      preview.textContent = "";
      error.textContent = t(
        "تحقق من التنسيق وعمود العنوان والحجم حتى 30 ميغابايت.|Check file format, Title column and 30 MB limit.",
      );
    }
  };
}
let activeSearch,
  searchError = false;
const deferred = new Set();
const signature = (b) =>
  JSON.stringify([2, prefs.arabic, prefs.archive, prefs.google, identity(b)]);
const auto = () => localStorage.multiSourceBooks === "on";
function pendingBook(b) {
  return eligible(b) && b.checkedBook !== signature(b);
}
function searchStatus() {
  const area = $("#enrichment");
  if (!area || !items.length) return;
  const remaining = items.filter(pendingBook).length;
  const checked = items.filter((b) => b.checkedBook && !pendingBook(b)).length;
  const reviewCount = items.filter((b) => b.needsReview).length;
  const unchanged = items.filter(
    (b) => b.checkedBook && !pendingBook(b) && !b.autoUpdated && !b.needsReview,
  ).length;
  const updated = items.filter((b) => b.autoUpdated).length;
  const needAuthor = items.filter((b) => !b.isbn && !b.author).length;
  const paused = remaining > 0 && auto() && (!navigator.onLine || searchError);
  const label = auto()
    ? t("إيقاف مؤقت|Pause")
    : checked
      ? t("استئناف البحث|Resume search")
      : t("بدء البحث التلقائي|Start automatic search");
  area.innerHTML = `<div><b>${t("الأغلفة والبيانات الناقصة|Covers and missing details")}</b>
 <small>${t("يُرسل رقم ISBN أو العنوان واسم المؤلف إن توفر إلى المصادر المحددة في التضبيطات. تُراجع النتائج الملتبسة يدويًا.|Selected sources receive ISBN or title and available author. Review uncertain matches manually.")}</small>
 <small>${t("بانتظار البحث|Pending")} ${remaining} · ${t("تم فحصها|Checked")} ${checked} · ${t("تم تحديثها|Updated")} ${updated} · ${t("للمراجعة|Review")} ${reviewCount} · ${t("دون تغيير|Unchanged")} ${unchanged} · ${t("بلا مؤلف أو ISBN|Missing both author and ISBN")} ${needAuthor}</small>
 ${auto() && !remaining ? `<small>${t("اكتمل فحص السجلات المؤهلة. البحث مفعّل للإضافات الجديدة.|Eligible items checked. Automatic search is on for new items.")}</small>` : ""}
 ${paused ? `<small>${t("تعذر الاتصال. سيُستأنف البحث تلقائيًا.|Connection unavailable. Search will resume automatically.")}</small>` : ""}
 </div><button id="automatic" aria-pressed="${auto()}">${label}</button>`;
  $("#automatic").onclick = () => {
    localStorage.multiSourceBooks = auto() ? "off" : "on";
    window.dispatchEvent(new Event("settings-edited"));
    if (!auto()) activeSearch?.abort();
    searchError = false;
    searchStatus();
    startSearch();
  };
}
function startSearch() {
  if (
    dialog.open ||
    activeSearch ||
    !auto() ||
    !navigator.onLine ||
    !items.some(pendingBook)
  )
    return;
  const controller = new AbortController();
  activeSearch = controller;
  runSearch(controller.signal)
    .catch(() => {
      if (!controller.signal.aborted) searchError = true;
    })
    .finally(() => {
      activeSearch = null;
      searchStatus();
      if (auto() && navigator.onLine && items.some(pendingBook))
        setTimeout(startSearch, searchError ? 60000 : 100);
    });
}
async function runSearch(stop) {
  while (auto() && !stop.aborted && navigator.onLine) {
    const book = items.find((b) => !deferred.has(b.id) && pendingBook(b));
    if (!book) {
      deferred.clear();
      items = (await db.copies.reverse().toArray()).map(normalizeCopy);
      show(true);
      if (items.some(pendingBook)) throw Error("Retry deferred lookups");
      return;
    }
    const request = new AbortController();
    const cancel = () => request.abort();
    stop.addEventListener("abort", cancel, { once: true });
    const timeout = setTimeout(cancel, 22000);
    const signal = request.signal;
    let patch, review;
    try {
      const results = await lookup(
        clean(book.isbn),
        book.title,
        book.author,
        signal,
        prefs,
      );
      let match = choose(book, results);
      if (match?.key) {
        const full = await editionDetails(match, book, signal).catch(
          () => match,
        );
        match = choose(book, [full]);
      }
      review = results.length > 0 && (!match || match.review === true);
      patch = additions(book, match);
      if (patch.cover) {
        const urls = match.covers || [patch.cover];
        delete patch.cover;
        for (const url of urls) {
          if (await verifyCover(url, signal)) {
            patch.cover = url;
            break;
          }
        }
      }
      signal.throwIfAborted();
    } catch (err) {
      if (!stop.aborted) deferred.add(book.id);
      throw err;
    } finally {
      clearTimeout(timeout);
      stop.removeEventListener("abort", cancel);
    }
    if (stop.aborted || !auto()) return;
    // Re-read inside the transaction so a pending request cannot undo user edits.
    const saved = await db.transaction("rw", db.copies, async () => {
      const current = await db.copies.get(book.id);
      if (!current || identity(current) !== identity(book)) return current;
      const changes = additions(current, patch);
      if (Object.keys(changes).length)
        Object.assign(current, stamp({ ...current, ...changes }, current));
      current.checkedBook = signature(current);
      current.autoUpdated ||= !!Object.keys(changes).length;
      if (Object.keys(changes).length)
        current.enrichedFields = Object.keys(changes);
      current.needsReview = review;
      await db.copies.put(current);
      return current;
    });
    const target = items.find((b) => b.id === book.id);
    if (target && saved) {
      if (target.rev !== saved.rev) sync.publish(saved);
      Object.assign(target, saved);
      if (saved.autoUpdated || saved.needsReview) show(true);
    } else if (!saved) items = items.filter((b) => b.id !== book.id);
    searchError = false;
    searchStatus();
  }
}
dialog.addEventListener("close", startSearch);
window.addEventListener("online", startSearch);
window.addEventListener("offline", searchStatus);
const stars = [1, 2, 3, 4, 5];
const starLabel = (n) => n + t(" من 5| out of 5");
function ratingDisplay(value) {
  if (!value) return "";
  return `<div class="rating" role="img" aria-label="${t(fields.rating)} ${starLabel(value)}">${stars.map((n) => `<span class="${n <= value ? "gold" : ""}">${icon("star")}</span>`).join("")}</div>`;
}
function ratingControl(value) {
  return `<fieldset class="score"><legend>${t(fields.rating)}</legend>
 <div class="stars">${stars.map((n) => `<label><input type="radio" name="rating" value="${n}" aria-label="${starLabel(n)}" ${n == value ? "checked" : ""}>${icon("star")}</label>`).join("")}</div>
 <button type="button" id="clearRating">${t("مسح التقييم|Clear rating")}</button></fieldset>`;
}
function edit(b = {}) {
  activeSearch?.abort();
  const input = (k) =>
    `<label>${t(fields[k])}${choices[k] ? `<select name="${k}">${choices[k].map((s, i) => `<option value="${i}" ${b[k] == i ? "selected" : ""}>${t(s)}</option>`).join("")}</select>` : `<input name="${k}" dir="auto" ${k === "title" ? "required" : ""} value="${esc(b[k])}">`}</label>`;
  openPanel(
    t(b.id ? "تعديل المقتنى|Edit item" : "إضافة مقتنى|Add item"),
    `<form>
 <div class="pair">${["isbn", "type", "title", "author"].map(input).join("")}</div>
 ${b.enrichedFields?.length ? `<small>${t("آخر حقول استُكملت تلقائيًا|Last fields filled automatically")} · ${b.enrichedFields.map((k) => t(fields[k])).join(" · ")}</small>` : ""}
 <div id="scanner"></div>
 <button id="lookup" type="button">${icon("search")}${t("استكمال البيانات والغلاف|Find details and cover")}</button><div id="matches"></div>
 <div class="upload"><img id="photo" hidden alt=""><label>${icon("camera")} ${t("رفع غلاف أو التقاط صورة|Upload or take a photo")}<input id="file" type="file" accept="image/*"></label><button type="button" id="remove">${icon("x")}</button></div>
 ${ratingControl(b.rating)}
 <div class="pair">${["status", "location", "publisher", "year", "edition", "pages", "issue", "language"].map(input).join("")}</div>
 <fieldset class="ownership"><legend>${t("بيانات الاقتناء|Acquisition details")}</legend>
 <div class="pair">${input("acquisition")}<label><span id="dateLabel"></span><input name="purchase" type="${b.purchase && !/^\d{4}-\d{2}-\d{2}$/.test(b.purchase) ? "text" : "date"}" value="${esc(b.purchase)}"></label></div>
 <div id="price" class="pair"><label>${t(fields.cost)}<input name="cost" dir="ltr" inputmode="decimal" placeholder="0.00" value="${esc(b.cost)}"></label>${input("currency")}</div>
 <div class="pair"><label><span id="sourceLabel"></span><input name="source" dir="auto" value="${esc(b.source)}"></label>${input("condition")}</div></fieldset>
 ${
   extraFields().length
     ? `<fieldset class="ownership extra"><legend>${t("حقول من ملفات الاستيراد|Imported fields")}</legend><div class="pair">${extraFields()
         .map(
           (k) =>
             `<label>${esc(k.slice(6))}<input name="${esc(k)}" dir="auto" value="${esc(b[k])}"></label>`,
         )
         .join("")}</div></fieldset>`
     : ""
 }
 <details class="more"><summary>${t("بيانات الفهرسة والنسخ|Catalog and copy details")}</summary>
 <div class="pair">${["serial", "translator", "contributors", "volumes", "copies", "original", "photocopy"].map(input).join("")}</div></details>
 ${input("notes")}
 <div class="actions"><button class="primary">${icon("check")}${t("حفظ في مكتبتي|Save to library")}</button>${b.id ? `<button type="button" id="delete">${icon("trash-2")}${t("حذف|Delete")}</button>` : ""}</div></form>`,
  );
  const form = $("form"),
    f = form.elements,
    photo = $("#photo"),
    matches = $("#matches"),
    error = $(".error");
  $("#clearRating").onclick = () => {
    for (const radio of f.rating) radio.checked = false;
    f.rating[0].focus();
  };
  function updateAcquisition() {
    const method = f.acquisition.value;
    const bought = method === "1";
    const showPrice = bought || method === "0";
    $("#price").hidden = !showPrice;
    f.cost.disabled = f.currency.disabled = !showPrice;
    $("#dateLabel").textContent = bought
      ? t("تاريخ الشراء|Purchase date")
      : t(fields.purchase);
    $("#sourceLabel").textContent = t(
      {
        1: "مكان الشراء|Seller",
        2: "هدية من|Gift from",
        3: "تبادل مع|Exchanged with",
        6: "كيف حصلت عليه؟|How did you get it?",
      }[method] || fields.source,
    );
  }
  f.acquisition.onchange = updateAcquisition;
  f.cost.oninput = () => {
    if (f.cost.value.trim() && f.acquisition.value === "0") {
      f.acquisition.value = "1";
      updateAcquisition();
    }
  };
  updateAcquisition();
  let removed = false;
  let cover = "",
    controller,
    pending;
  function setCover(url) {
    cover = safeCover(url) ? url : "";
    photo.hidden = !cover;
    $("#remove").hidden = !cover;
    if (cover) photo.src = cover;
    else photo.removeAttribute("src");
  }
  photo.onerror = () => {
    photo.hidden = true;
    if (!b.cover && cover === photo.getAttribute("src")) setCover("");
    matches.textContent = t(
      "الغلاف غير متاح، ارفع صورة.|Cover unavailable. Upload a photo.",
    );
  };
  setCover(b.cover);
  $("#remove").onclick = () => {
    removed = true;
    setCover("");
  };
  $("#file").onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const img = await createImageBitmap(file);
      const canvas = document.createElement("canvas"),
        scale = Math.min(1, 900 / Math.max(img.width, img.height));
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
      setCover(canvas.toDataURL("image/jpeg", 0.86));
      img.close();
    } catch {
      matches.textContent = t("تعذّر فتح الصورة|Cannot read image");
    }
  };
  async function find() {
    const isbn = clean(f.isbn.value),
      title = f.title.value.trim(),
      author = f.author.value.trim();
    if (!isbn && !title) {
      matches.textContent = t("أدخل العنوان أو ISBN|Enter title or ISBN");
      return;
    }
    controller?.abort();
    controller = new AbortController();
    const signal = controller.signal;
    const timeout = setTimeout(
      () => controller?.signal === signal && controller.abort(),
      12000,
    );
    matches.textContent = t("جارٍ البحث…|Searching…");
    function fill(data) {
      if (signal.aborted) return;
      for (const [k, v] of Object.entries(
        additions(Object.fromEntries(new FormData(form)), data),
      ))
        if (v && f[k] && !f[k].value.trim()) f[k].value = v;
      if (!cover && data.cover) setCover(data.cover);
      matches.textContent =
        (data.provider ? data.provider + " · " : "") +
        t("راجع بيانات الطبعة قبل الحفظ.|Check edition details before saving.");
    }
    try {
      const results = await lookup(isbn, title, author, signal, prefs);
      if (signal.aborted) return;
      if (!results.length) throw Error();
      const exact = choose(Object.fromEntries(new FormData(form)), results);
      if (exact && !exact.review && (results.length === 1 || isbn))
        fill(
          await editionDetails(
            exact,
            Object.fromEntries(new FormData(form)),
            signal,
          ),
        );
      else {
        matches.innerHTML = results
          .map(
            (d) =>
              `<button type="button">${safeCover(d.cover) ? `<img src="${esc(d.cover)}" width="45" referrerpolicy="no-referrer" alt="">` : ""}${esc([d.provider, d.title, d.author, d.publisher, d.year, d.isbn].filter(Boolean).join(" · "))}</button>${d.link ? `<a target="_blank" rel="noopener noreferrer" href="${esc(d.link)}">${esc(d.provider)} ↗</a>` : ""}`,
          )
          .join("");
        matches
          .querySelectorAll("button")
          .forEach((btn, i) => (btn.onclick = () => fill(results[i])));
      }
    } catch {
      matches.textContent = t(
        "تعذّر العثور على بيانات. جرّب العنوان وحده أو أدخلها يدويًا.|No data available. Try title alone or enter manually.",
      );
    } finally {
      clearTimeout(timeout);
    }
  }
  $("#lookup").onclick = () => (pending = find());
  attachScanner({
    form,
    t,
    setPhoto: (url) => {
      if (!cover) setCover(url);
    },
    search: () => (pending = find()),
    barcode: input("barcode"),
  });
  f.isbn.onchange = () => {
    if ([10, 13].includes(clean(f.isbn.value).length)) pending = find();
  };
  form.oninput = (e) => {
    if (["isbn", "title", "author"].includes(e.target.name)) {
      controller?.abort();
      matches.innerHTML = "";
    }
  };
  dialog.onclose = () => controller?.abort();
  if (b.id)
    $("#delete").onclick = async () => {
      if (confirm(t("حذف هذه النسخة؟|Delete this copy?"))) {
        if (!(await sync.save({ deleted: true }, b))) {
          error.textContent = t(
            "تغيّر السجل على جهاز آخر. أعد فتحه.|Item changed elsewhere. Reopen it.",
          );
          return;
        }
        await refresh();
      }
    };
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (form.dataset.busy) return;
    form.dataset.busy = 1;
    await pending;
    delete form.dataset.busy;
    if (!form.isConnected || !dialog.open) return;
    const data = Object.fromEntries(new FormData(form));
    if (data.cost?.trim()) {
      const amount = norm(data.cost).replace(/[٫,]/g, ".");
      if (!/^\d+(?:\.\d+)?$/.test(amount)) {
        error.textContent = t(
          "أدخل تكلفة موجبة أو صفرًا دون فواصل الآلاف.|Enter a non-negative price without thousands separators.",
        );
        f.cost.focus();
        return;
      }
      data.cost = amount;
    }
    data.title = data.title.trim();
    if (!data.title) {
      error.textContent = t("أدخل العنوان|Enter title");
      return;
    }
    if (
      data.isbn &&
      items.some(
        (item) => item.id !== b.id && clean(item.isbn) === clean(data.isbn),
      ) &&
      !confirm(
        t(
          "الرقم مسجل. إضافة نسخة أخرى؟|Already catalogued. Save another copy?",
        ),
      )
    )
      return;
    try {
      const record = { ...data, cover, ...(b.id ? { id: b.id } : {}) };
      if (b.checkedBook && signature(record) === b.checkedBook) {
        record.checkedBook = b.checkedBook;
        record.autoUpdated = b.autoUpdated;
        record.enrichedFields = b.enrichedFields;
        record.needsReview = b.needsReview;
      }
      if (removed && !cover) record.checkedBook = signature(record);
      if (!(await sync.save(record, b))) {
        error.textContent = t(
          "تغيّر السجل على جهاز آخر. أعد فتحه.|Item changed elsewhere. Reopen it.",
        );
        return;
      }
      await refresh();
      notify(t("تم الحفظ|Saved"));
    } catch {
      error.textContent = t(
        "تعذّر الحفظ. تحقق من المساحة.|Cannot save. Check available storage.",
      );
    }
  };
}
render();
if (location.pathname.endsWith("/import.html")) {
  transfer();
  history.replaceState(null, "", "./");
}

if (import.meta.env.PROD && "serviceWorker" in navigator)
  navigator.serviceWorker
    .register("./sw.js", { updateViaCache: "none" })
    .catch(console.warn);
