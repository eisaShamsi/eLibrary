import {bindHoldings,template as copyTemplate} from "./holdings.js";
import { activeReading as goalConnection } from "./reading-cloud.js";
import "./daily.css";
import { mountDaily, reward } from "./daily.js";
import { bindReferences, referenceKeys } from "./references.js";
import {catalogKey} from "./script-search.js";
import {followUp} from "./dialogue.js";
import {inferSearch} from "./search-intent.js";
import { installNavigation, announceResults, requestUnlock } from "./access.js";
import { countText } from "./regional.js";
import {
  medium,
  section,
  copyLabel,
  audioFormats,
  textFormats,
} from "./copy-medium.js";
import { accountCaption, selectedProfile } from "./store-profiles.js";
import { enrichDigital } from "./digital-enrich.js";
import "./digital.css";
import { bindCurrency, currencyField } from "./currency.js";
import { dueState, dueText, validDue } from "./loans.js";
import { brand } from "./brand.js";
import { automatic, checkpoint } from "./vault.js";
import {
  remoteMaintenance,
  remoteRunning,
  remoteEnabled,
  remoteStatus,
  setRemote,
  remoteKey,
} from "./remote.js";
import { background, allowed } from "./background.js";
import {
  fingerprint,
  coverFingerprint,
  exclusive,
  processBook,
} from "./maintenance.js";
import { studio, moreFields, copyCode, contentLine } from "./studio.js";
import { webStatus, webEnabled } from "./web-covers.js";
import {
  safeCover,
  hasCover,
  failedLinks,
  obtainCover,
  reviewPanel,
  catalogLinks,
} from "./covers.js";
import { orders, sortBooks } from "./ordering.js";
import {
  classOptions,
  digitalSubject,
  topicOptions,
  matchesClass,
  catalogPanel,
  bindCatalog,
} from "./classification.js";
import { layoutShelves } from "./shelves.js";
import { stamp, schema, syncLibrary } from "./sync.js";
import { attachScanner } from "./scanner.js";
import {
  clean,
  lookup,
  choose,
  identity,
  eligible,
  blank,
  catalogFields,
  additions,
  editionDetails,
} from "./metadata.js";
import "@fontsource-variable/noto-sans-arabic";
import "@fontsource-variable/noto-sans-devanagari";
import "./style.css";
import { attachHistory } from "./history.js";
import { prefs, settings, apply, about } from "./preferences.js";
import "./prefs.css";
import {
  showTitle,
  initTitle,
  editTitle,
  rememberLibraries,
  selectLibrary,
  currentLibrary,
  bookLibrary,
} from "./title.js";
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
automatic(db);
let loans = [],
  collection = [],
  across = false,
  maintenance = false,
  visibleRows = [];
const libraryLabel = (id) =>
  Array.from($("#libraryPicker").options).find((o) => o.value === String(id))
    ?.text || "—";
async function loadLibrary(initial = false) {
  const all = (collection = (await db.copies.reverse().toArray()).map(
    normalizeCopy,
  ));
  rememberLibraries(all);
  if (initial) selectLibrary(localStorage.activeLibrary || 1);
  loans = all.filter(
    (b) => b.transfer?.mode === "loan" && b.transfer.home === currentLibrary(),
  );
  return all.filter((b) => bookLibrary(b) === currentLibrary());
}
function inLibrary(row, destination = currentLibrary()) {
  const next = { ...row };
  delete next.libraryId;
  if (destination !== 1) next.libraryId = destination;
  return next;
}
function switchLibrary(id) {
  across = false;
  activeSearch?.abort();
  deferred.clear();

  searchError = false;
  selectLibrary(id);
  readRounds();
  detailsFilter = 0;
  return refresh();
}
import {
  language,
  translator,
  applyLocale,
  prepareInterface,
  localePanel,
  setLanguage,
} from "./locale.js";
import { juniorHeader, youngShelf } from "./junior.js";
import { archivePanel } from "./archive.js";
import { applyCard } from "./title.js";
await prepareInterface();
let en = language() !== "ar",
  items = await loadLibrary(true),
  tab = 0,
  kind = "",
  digitalFilter = "",
  digitalTopic = "",
  digitalSystem = localStorage.digitalSystem === "lcc" ? "lcc" : "ddc",
  place = "",
  query = "",
  order = prefs.order,
  shelfPage = 0;
let translate = translator(language());
const t = (s) => translate(s);
const sync = syncLibrary(
  db,
  async () => {
    activeSearch?.abort();
    items = await loadLibrary();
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
function notify(msg) {
  const out = $("output");
  out.hidden = false;
  out.textContent = msg;
  clearTimeout(notify.timer);
  notify.timer = setTimeout(() => (out.hidden = true), 4000);
}
function openPanel(title, html) {
  dialog.innerHTML = `<div class="heading"><h2 id="panelTitle">${title}</h2><button id="close" aria-label="${t("إغلاق|Close")}">${icon("x")}</button></div>${html}<p class="error" role="alert"></p>`;
  $("#close").onclick = () => dialog.close();
  icons();
  dialog.setAttribute("aria-labelledby", "panelTitle");
  dialog.showModal();
  dialog.scrollTop = 0;
}
async function refresh(digital = false) {
  localStorage.started = "1";
  demo = false;
  items = await loadLibrary();
  query = place = kind = subject = digitalFilter = digitalTopic = "";
  if (digital === true) kind = "digital";
  if (digital === "audio") kind = "audio";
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
    keys.some((k) =>
      [
        "automatic",
        "arabic",
        "archive",
        "google",
        "appleBooks",
        "shamela",
      ].includes(k),
    )
  ) {
    activeSearch?.abort();
    searchError = false;
    deferred.clear();
  }
  en = language() !== "ar";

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
      else {
        input.value = value;
        if (input.name === "defaultCurrency")
          bindCurrency(input.closest(".currencyField"), value, t);
      }
    }
  }
});
async function openCopy(row) {
  if (row.id && bookLibrary(row) !== currentLibrary()) {
    await switchLibrary(bookLibrary(row));
    const target = items.find((b) => b.id === row.id);
    if (target) edit(target);
  } else edit(row);
}
const desk = studio({
  eye: importShelf,
  db,
  t,
  esc,
  openPanel,
  openCopy,
  edit,
  refresh,
  sync,
  libraryLabel,
  rows: () => collection,
  current: () => items,
  visible: () => visibleRows,
  stop: () => activeSearch?.abort(),
});
import {fillMeter} from "./home.js";
import { setupHome, taskBar, experience, modeControls, bindMode, scopes } from "./experience.js";
import { directory } from "./public-libraries.js";
let scope = "";
function changeMode() {
  scope = query = place = subject = kind = digitalFilter = digitalTopic = "";
  detailsFilter = tab = 0;
  across = false;
  render();
}
function youngCard(b) {
  openPanel(
    t("كتابي|My book"),
    `<section class="youngCard">
 ${safeCover(b.cover) ? `<img alt="" referrerpolicy="no-referrer" src="${esc(b.cover)}">` : ""}
 <h2 dir="auto">${esc(b.title)}</h2><p dir="auto">${esc(b.author)}</p>
 <b>${esc(b.temporary || b.location)}</b>
 <div id="youngAccess"></div><button id="goBack">${t("عودة إلى كتبي|Back to my books")}</button></section>`,
  );
  $("#goBack").onclick = () => dialog.close();
  reward($("#goBack"), demo ? "demo" : currentLibrary(), t);
  const area = $("#youngAccess");
  if (b.digital?.hash && !b.digital.url)
    import("./digital.js").then(({ digitalAccess }) => {
      if (area.isConnected) digitalAccess(b, t, area, null, true);
    });
  else if (b.digital?.url)
    area.textContent = t(
      "اطلب المساعدة لفتح هذا الكتاب على منصته.|Ask for help opening this book on its website.",
    );
}
function render() {
  const mode = experience(),
    junior = mode === "junior",
    research = mode === "research";
  document.documentElement.dataset.experience = mode;
  if (localStorage.riwaqFolders || watching)
    watchFolders()
      .then((watch) => watch.changed())
      .catch(() => {});
  if (!research) scope = "";
  translate = translator(language());
  en = language() !== "ar";
  applyLocale();
  $("header").innerHTML =
    `<nav>${brand}<button id="transfer">${icon("arrow-left-right")}${t("استيراد وتصدير|Import & export")}</button><button id="settings" aria-label="${t("التضبيطات|Settings")}">${icon("settings")}<span>${t("التضبيطات|Settings")}</span></button><button id="lang">${icon("languages")}${en ? "العربية" : "English"}</button></nav>`;
  $("#lang").onclick = () => {
    setLanguage(en ? "ar" : "en");
    render();
  };
  $("#transfer").onclick = transfer;
  $("#settings").onclick = () => {
    activeSearch?.abort();
    if (junior) {
      requestUnlock(openPanel, t, () => {
        openPanel(t("التضبيطات|Settings"), modeControls(t));
        bindMode(dialog, t, changeMode);
        localePanel(dialog, t, render);
      });
      return;
    }
    settings(
      openPanel,
      t,
      () => {
        order = prefs.order;
        $("#order").value = order;
        show();
        searchStatus();
      },
      (el) => {
        sync.panel(el);
        remote.panel($("#remotePanel"));
      },
      changeMode,
    );
    const backup = document.createElement("button");
    backup.id = "portableBackups";
    backup.textContent = t("النسخ والاسترجاع|Backups & restore");
    $("#prefs").prepend(backup);
    backup.onclick = () =>
      archivePanel(
        db,
        t,
        openPanel,
        () => desk.health(true),
        async (plan) => {
          for (const card of plan.cards) applyCard(card, t);
          await refresh();
          notify(
            t("أضيفت مكتبات منفصلة|Added separate libraries") +
              " · " +
              plan.cards.length,
          );
          // Notify sync only after all stores have committed.
          plan.cards.forEach(sync.publishCard);
          plan.books.forEach(sync.publish);
          sync.deskChanged("shelfPhotos", "shelfPins");
        },
      );
    localePanel(dialog, t, render);
  };

  $("main").innerHTML =
    `<div class="libraryBar"><label>${icon("library-big")}<select id="libraryPicker" aria-label="${t("المكتبة الحالية|Current library")}"></select></label><button id="editLibrary">${t("تعديل|Edit")}</button><button id="newLibrary">${icon("plus")}${t("مكتبة جديدة|New library")}</button></div><section class="hero"><h1 class="libraryName"></h1>
 <div class="stats">${["إجمالي المقتنيات|Total items", "مقروء|Read", "قيد القراءة|Reading", "غير مقروء|Unread"].map((s, i) => `<button data-tab="${i}" aria-pressed="${i === tab}">${icon(["library-big", "book-check", "book-open", "book-marked"][i])}<b></b><small>${t(s)}</small></button>`).join("")}</div></section>
 <div class="deskNav"><button id="everywhere" aria-pressed="${across}">${icon("library-big")}${t("كل مكتباتي|All libraries")}</button><button id="discover">${icon("book-open")}${t("اكتشف|Discover")}</button><button id="publicDirectory">${icon("library-big")}${t("مكتبات الإمارات|UAE libraries")}</button><button id="fair">${icon("book-marked")}${t("معرض الكتاب|Book fair")}</button><button id="moreDesk">${icon("list")}${t("المزيد|More")}</button></div>
 ${junior ? juniorHeader(t) : taskBar(mode,t)}
 <div class="researchBar"><label>${t("البحث في|Search in")}<select id="scope">${Object.entries(
   scopes,
 )
   .map(
     ([id, label]) =>
       `<option value="${id}" ${scope === id ? "selected" : ""}>${t(label)}</option>`,
   )
   .join(
     "",
   )}</select></label><button id="smartDesk">${t("رفوف ذكية|Smart shelves")}</button><button id="qualityDesk">${t("جودة الفهرس|Catalog quality")}</button></div>
 <aside id="enrichment"></aside>
 <div class="searchActions"><label for="q">${t("ابحث عن مقتنى أو اطرح سؤالًا|Find an item or ask a question")}</label><button class="primary" id="add">${icon("plus")}${t("إضافة مقتنى|Add item")}</button></div>
 <div class="bar"><div class="search">${icon("search")}<input id="q" autocomplete="off" aria-controls="recent" aria-expanded="false" type="search" placeholder="${t("ابحث بالعنوان، المؤلف، الرقم الدولي أو المكان…|Search title, author, ISBN or location…")}"><div id="recent" hidden></div></div>
 <button id="imageSearch" aria-label="${t("بحث بالصورة|Search by image")}" title="${t("بحث بالصورة|Search by image")}">${icon("camera")}</button><button class="primary" id="runSearch">${t("أبحث|Search")}</button></div>
 <div id="researchHost"></div>
 ${junior?"":'<details id="daily"></details>'}
 <button id="searchBooks" hidden>${icon("search")}${t("بحث داخل الكتب والمراجع|Search inside books and references")}</button>
 <div class="bar tools"><div class="tabs">${["الكل|All", "كتب ورقية|Print books", "مجلات|Magazines", "مراجع|References"].map((s, i) => `<button data-kind="${i ? i - 1 : ""}">${t(s)}<small></small></button>`).join("")}<button data-kind="digital">${t("المكتبة الرقمية|Digital library")}<small></small></button><button data-kind="audio">${t("كتب مسموعة|Audiobooks")}<small></small></button></div>
 <button id="filters" >${icon("sliders-horizontal")}${t("تصفية|Filter")}</button>
 <label class="sort">${icon("arrow-down-wide-narrow")}<select aria-label="${t("ترتيب|Sort")}" id="order">${orders.map((s, i) => `<option value="${i}" ${order == i ? "selected" : ""}>${t(s)}</option>`).join("")}</select></label>
 <div class="views"><button id="shelves" aria-label="${t("أرفف|Shelves")}" title="${t("أرفف|Shelves")}">${icon("library-big")}</button><button id="grid" aria-label="${t("شبكة|Grid")}">${icon("layout-grid")}</button><button id="list" aria-label="${t("قائمة|List")}">${icon("list")}</button></div></div>
 <section id="digitalTools" hidden><label>${t("المصدر|Source")}<select id="digitalFilter"></select></label><label>${t("التصنيف|System")}<select id="digitalSystem"><option value="ddc">${t("ديوي|Dewey")}</option><option value="lcc">${t("مكتبة الكونغرس|Library of Congress")}</option></select></label>
 <label>${t("الموضوع|Topic")}<select id="digitalTopic"></select></label>
 <button id="digitalEnrich">${t("استكمال البيانات والأغلفة|Find metadata & covers")}</button>
 <button id="linkedFolders" hidden>${t("المجلدات المرتبطة|Linked folders")}</button>
 <button id="indexLibrary" hidden>${t("فهرسة المكتبة الحالية|Index current library")}</button>
 <button id="digitalAdd" class="primary">${icon("plus")}${t("إضافة رقمية|Add digital")}</button></section>
 <div id="info"></div><div id="results"></div><footer>${t("تُحفظ مكتبتك في هذا المتصفح. احتفظ بنسخة احتياطية دورية.|Stored in this browser. Back up regularly.")} · <a href="https://openlibrary.org/">Open Library</a> · <a href="https://www.safahat.org/books/">صفحات</a> · <a href="./guide/${t("|en/")}Riwaq-User-Guide.pdf" target="_blank" rel="noopener">${t("دليل المستخدم|User guide")}</a><button id="about">${t("حول التطبيق|About")}</button></footer>`;
  $("#q").value = query;
  setupHome(mode,t,demo,icon);
  if (!junior) mountDaily({
    id: demo ? "demo" : currentLibrary(),
    t, books, normalize: catalogKey, connection: goalConnection, open: openCopy, esc, status: choices.status,
  });
  if (!junior) {
    const memory = document.createElement("button");
    memory.id = "knowledgeNotebook";
    memory.type = "button";
    memory.textContent = t("دفتر المعرفة|Knowledge notebook");
    $("#daily .readingDesk").before(memory);
    memory.onclick = async () => {
      const { notebook } = await import("./memory.js");
      if (memory.isConnected) await notebook({
        t, id: demo ? "demo" : currentLibrary(), library: k => libraryLabel(k === "demo" ? currentLibrary() : k),
        collection: demo ? books() : collection, openPanel, openCopy, connection: goalConnection,
      });
    };
  }
  installNavigation(t);
  showTitle(t);
  $("#everywhere").onclick = () => {
    across = !across;
    place = "";
    show();
  };
  $("#publicDirectory").onclick = () => directory(openPanel, t);
  $("#smartDesk").onclick = desk.librarian;
  $("#qualityDesk").onclick = () => {
    desk.menu();
    $("#health").click();
  };
  const describeSearch = () => {
    if (research)
      $("#q").placeholder = t("بحث · |Search · ") + t(scopes[scope]);
  };
  describeSearch();
  $("#scope").onchange = (e) => {
    scope = e.target.value;
    describeSearch();
    show();
  };
  for (const btn of document.querySelectorAll("[data-choice]"))
    btn.onclick = () => {
      kind = btn.dataset.choice;
      digitalTopic = digitalFilter = query = $("#q").value = "";
      show();
    };
  if (junior) $("#q").placeholder = t("ابحث عن كتاب|Find a book");
  $("#discover").onclick = desk.discover;
  $("#searchBooks").onclick = async (e) => {
    const button = e.currentTarget;
    const { searchLibrary } = await import("./library-search.js");
    if (button.isConnected && !dialog.open)
      searchLibrary(openPanel, t, visibleRows.slice(), (b) => libraryLabel(bookLibrary(b)));
  };
  $("#moreDesk").onclick = desk.menu;
  for(const item of document.querySelectorAll("#taskBar [data-task]")){
    const id=item.dataset.task;
    item.onclick=()=>{
      if(id==="q"||id==="scope")return $("#"+id).focus();
      if(id==="smartDesk")return desk.librarian();
      if(id==="researchStorage")$("#settings").click();
      else desk.menu();
      $("#"+id)?.click();
    };
  }
  $("#fair").onclick = desk.fair;
  $("#libraryPicker").onchange = (e) =>
    switchLibrary(e.target.value === "1" ? 1 : e.target.value);
  const manage = (create) => {
    activeSearch?.abort();
    editTitle(
      openPanel,
      t,
      () => dialog.close(),
      create ? switchLibrary : undefined,
    );
  };
  $("#newLibrary").onclick = () => manage(true);
  $("#editLibrary").onclick = () => manage(false);
  $("#about").onclick = () => about(openPanel, t);
  if (!junior) attachHistory($("#q"), t, esc);
  $("#add").onclick = () =>
    edit({
      medium: kind === "audio" ? "2" : kind === "digital" ? "1" : "0",
      type: ["1", "2"].includes(kind) ? kind : "0",
    });
  $("#linkedFolders").onclick = async () => {
    const watch = await watchFolders();
    if (!dialog.open && experience() !== "junior")
      watch.open(openPanel, t, libraryLabel(currentLibrary()));
  };
  $("#indexLibrary").onclick = async (e) => {
    const button = e.currentTarget;
    const { startBatch } = await import("./research.js");
    if (button.isConnected && !dialog.open && !demo)
      startBatch(openPanel, t, books().slice());
  };
  $("#digitalAdd").onclick = async () => {
    const id = currentLibrary();
    const { digitalImport } = await import("./digital.js");
    if (currentLibrary() !== id) return;
    activeSearch?.abort();
    let snapshot = false;
    const addedSections = new Set();
    digitalImport({
      audio: kind === "audio",
      t,
      esc,
      openPanel,
      label: libraryLabel(id),
      existing: items,
      async save(row) {
        const key = row.digital.hash || row.digital.url;
        if (
          items.some(
            (b) =>
              b.digital &&
              (b.digital.hash || b.digital.url) === key &&
              b.digital.profile === row.digital.profile,
          )
        )
          return false;
        if (!snapshot && items.length) {
          await checkpoint(db, id, "import");
          snapshot = true;
        }
        if (kind === "audio" && row.digital.url) row.medium = "2";
        const record = stamp(inLibrary(row, id));
        addedSections.add(section(record));
        await db.copies.add(record);
        sync.publish(record);
        return true;
      },
      done: () => {
        detailsFilter = 0;
        across = false;
        return refresh(
          addedSections.size > 1
            ? false
            : addedSections.has("audio")
              ? "audio"
              : true,
        );
      },
    });
  };
  $("#digitalSystem").value = digitalSystem;
  $("#digitalSystem").onchange = (e) => {
    digitalSystem = localStorage.digitalSystem = e.target.value;
    digitalTopic = "";
    show();
  };
  $("#digitalTopic").onchange = (e) => {
    digitalTopic = e.target.value;
    show();
  };
  $("#digitalEnrich").onclick = () => {
    activeSearch?.abort();
    enrichDigital({
      db,
      rows: visibleRows,
      t,
      openPanel,
      publish: sync.publish,
      job: scanJob(),
      reload: async () => {
        items = await loadLibrary();
        show(true);
        searchStatus();
      },
    });
  };
  $("#digitalFilter").onchange = (e) => {
    digitalTopic = "";
    digitalFilter = e.target.value;
    show();
  };
  $("#imageSearch").onclick = photoSearch;
  const searchField = $("#q");
  const host = $("#researchHost");
  let previous, request=0;
  function leaveResearch(){
    previous=undefined;
    searchField.value="";
    searchField.dispatchEvent(new Event("input"));
    searchField.focus();
  }
  $("#runSearch").onclick = async () => {
    const initial = searchField.value.trim();
    const pool = across && !demo ? collection : books();
    if (!initial) {
      searchField.focus();
      return;
    }
    const turn=followUp(initial,previous);
    const ticket=++request;
    host.replaceChildren();
    if (!turn && !inferSearch(initial, pool, demo ? !!$(".card") : visibleRows.length > 0)) {
      previous=undefined;
      searchField.rememberLookup?.();
      query = searchField.value;
      show();
      return;
    }
    const { assistant } = await import("./assistant.js");
    if (ticket!==request || !searchField.isConnected || initial !== searchField.value.trim()) return;
    activeSearch?.abort();
    const inline=document.createElement("section");
    inline.id="homeAsk";
    host.append(inline);
    assistant({
      inline,turn,leaveResearch,
      remember: (topic,ids,selected=[])=>{previous={topic,ids,selected};},
      setField: value=>{query=searchField.value=value;},
      t,
      all: across && !demo ? collection : books(),
      libraryLabel,
      openCopy,
      discover: desk.discover,
      initial,
      insights: () => {
        desk.discover();
        $("#openInsights").click();
      },
    });
  };
  searchField.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.isComposing) {
      e.preventDefault();
      $("#runSearch").click();
    }
  });
  $("#q").oninput = (e) => {
    request++;
    host.replaceChildren();
    if (!e.target.value.trim()) previous=undefined;
    query = e.target.value;
    show(false, true);
  };
  $("#order").onchange = (e) => {
    order = prefs.order = e.target.value;
    apply();
    show();
  };
  $("#filters").onclick = filters;
  for (const mode of ["list", "grid", "shelves"])
    $("#" + mode).onclick = () => {
      prefs.view = mode;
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
        digitalTopic = digitalFilter = "";
        show();
      }),
  );
  show();
  searchStatus();
  startSearch();
}
let detailsFilter = 0,
  subject = "";
const missingKeys = [...catalogFields, "location", "purchase", "cost"];
const missingLabel = (k) =>
  "ينقصه " + fields[k].split("|")[0] + "|Missing " + fields[k].split("|")[1];
const detailOptions = [
  "الكل|All",
  "بحاجة إلى مراجعة|Review matches",
  "بلا غلاف|Missing cover",
  "بلا مؤلف ورقم ISBN|Missing both author and ISBN",
  "حُدّثت تلقائيًا|Automatically updated",
  "غلاف محفوظ محليًا|Stored cover",
  "تعذّر تحميل الغلاف|Failed cover",
  "أغلفة مقترحة|Cover suggestions",
  ...missingKeys.map(missingLabel),
];
const gapOffset = detailOptions.length - missingKeys.length;
function filters() {
  const locations = [
    ...new Set(
      (across && !demo ? collection : books())
        .map((b) => b.location)
        .filter(Boolean),
    ),
  ];
  openPanel(
    t("تصفية المكتبة|Filter library"),
    `<label>${t("التصنيف|Classification")}<select id="subject"><option value="">${t("كل الفئات|All classes")}</option><option value="none" ${subject === "none" ? "selected" : ""}>${t("غير مصنّف|Unclassified")}</option>${classOptions(t, subject)}</select></label><label>${t(fields.location)}<select id="location"><option value="">${t("كل الأماكن|All locations")}</option>${locations.map((s) => `<option ${place === s ? "selected" : ""}>${esc(s)}</option>`).join("")}</select></label>
 <label>${t(fields.status)}<select id="reading">${["الكل|All", ...choices.status.slice().reverse()].map((s, i) => `<option ${i === tab ? "selected" : ""}>${t(s)}</option>`).join("")}</select></label>
 <label>${t("الأغلفة والبيانات|Covers and details")}<select id="detailsFilter">${detailOptions.map((s, i) => `<option ${detailsFilter === i ? "selected" : ""}>${t(s)}</option>`).join("")}</select></label><button class="primary" id="apply">${t("تطبيق|Apply")}</button>`,
  );
  $("#apply").onclick = () => {
    subject = $("#subject").value;
    place = $("#location").value;
    tab = $("#reading").selectedIndex;
    detailsFilter = $("#detailsFilter").selectedIndex;
    dialog.close();
    show();
  };
}
function photoSearch() {
  activeSearch?.abort();
  openPanel(
    t("البحث بالصورة|Search by image"),
    `<button class="primary" id="importShelf">${icon("camera")}${t("استيراد من صورة رف|Import from shelf photo")}</button>
 <form id="photoSearch">
 <div id="scanner"></div>
 <label>${t("العنوان أو المؤلف أو الرقم الدولي|Title, author or ISBN")}<input id="photoQuery" dir="auto" type="search" required></label>
 <div class="actions"><button class="primary" id="findLocal">${t("بحث في المكتبة|Search library")}</button>
 <button type="button" id="findOnline">${t("بحث عبر الإنترنت|Search online")}</button></div>
 <small>${t("البحث عبر الإنترنت يرسل النص المعروض فقط إلى مصادر الكتب.|Online lookup sends only the displayed text to book sources.")}</small></form>`,
  );
  $("#importShelf").onclick=importShelf;
  const form = $("#photoSearch"),
    input = $("#photoQuery");
  attachScanner({
    form,
    t,
    onText: (text) => {
      input.value = text;
    },
  });
  form.onsubmit = (e) => {
    e.preventDefault();
    if (!input.value.trim()) return;
    query = input.value.trim();
    kind = place = subject = "";
    tab = detailsFilter = 0;
    dialog.close();
    $("#q").value = query;
    show();
  };
  $("#findOnline").onclick = () => {
    const text = input.value.trim();
    if (!text) {
      input.reportValidity();
      return;
    }
    dialog.close();
    // Let the previous dialog's close handlers finish before opening the editor.
    setTimeout(() => {
      edit(
        /^(?:[0-9]{9}[0-9X]|[0-9]{13})$/.test(clean(text))
          ? { isbn: clean(text) }
          : { title: text },
      );
      $("#lookup").click();
    }, 0);
  };
}
const digitalSource = (b) =>
  !b.digital
    ? t("دون ملف|No file")
    : b.digital.url
      ? [b.source || new URL(b.digital.url).hostname, accountCaption(b.digital)]
          .filter(Boolean)
          .join(" · ")
      : b.digital.format;
// Reuse normalized strings only during consecutive keystrokes. Any library,
// language, filter or data refresh goes through show() and discards the cache.
let typingCache;
function searchText(b) {
  const cached = typingCache?.get(b);
  if (cached !== undefined) return cached;
  const value = catalogKey(
    [
      b.title,
      b.author,
      b.location,
      b.isbn,
      b.barcode,
      b.publisher,
      b.language,
      b.ddc,
      b.lcc,
      b.callNumber,
      b.serial,
      b.translator,
      b.digital?.format,
      b.digital && b.source,
      ...Object.entries(b)
        .filter(([k]) => k.startsWith("extra:"))
        .map(([, v]) => v),
      b.contributors,
      b.work,
      b.series,
      b.part,
      b.issue,
      b.contents,
      b.visual,
      b.authority,
      b.temporary,
      b.notes,
      copyCode(b),
      across ? libraryLabel(bookLibrary(b)) : "",
    ]
      .join(" ")
      .normalize("NFC"),
  );
  typingCache?.set(b, value);
  return value;
}
function show(keepPage = false, typing = false) {
  if (!typing || !query || scope) typingCache = null;
  else typingCache ??= new WeakMap();
  document
    .querySelectorAll("[data-tab]")
    .forEach((btn) =>
      btn.setAttribute("aria-pressed", +btn.dataset.tab === tab),
    );
  document.querySelectorAll("[data-kind]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.kind === kind);
    btn.setAttribute("aria-pressed", String(btn.dataset.kind === kind));
  });
  document
    .querySelectorAll("[data-gap]")
    .forEach((btn) =>
      btn.setAttribute(
        "aria-pressed",
        String(detailsFilter === gapOffset + Number(btn.dataset.gap)),
      ),
    );
  $("#filters").classList.toggle(
    "active",
    !!(place || tab || detailsFilter || subject),
  );
  const mode = document.documentElement.dataset.experience;
  const junior = mode === "junior";
  const view = junior ? "grid" : mode === "senior" ? "list" : prefs.view;
  for (const btn of document.querySelectorAll("[data-choice]"))
    btn.setAttribute("aria-pressed", btn.dataset.choice === kind);
  const shelves = view === "shelves";
  for (const mode of ["list", "grid", "shelves"]) {
    const selected = view === mode;
    $("#" + mode).classList.toggle("active", selected);
    $("#" + mode).setAttribute("aria-pressed", String(selected));
  }
  $("#everywhere").setAttribute("aria-pressed", String(across));
  $("#enrichment").hidden = across;
  $("#add").title =
    t("إضافة إلى|Add to") + " " + libraryLabel(currentLibrary());
  const pool = across && !demo ? collection : books();
  const mediaTab = kind === "digital" || kind === "audio";
  $("#digitalTools").hidden = !mediaTab;
  $("#linkedFolders").hidden = junior || kind !== "digital" || across;
  $("#indexLibrary").hidden = junior || demo || kind !== "digital" || across;
  if (mediaTab) {
    const mediaPool = pool.filter((b) => section(b) === kind);
    $("#digitalAdd").lastChild.textContent = t(
      kind === "audio"
        ? "إضافة مسموعة|Add audiobook"
        : "إضافة رقمية|Add digital",
    );
    const pick = $("#digitalFilter");
    const sources = [
      ...new Set(
        mediaPool.filter((b) => !b.digital || b.digital.url).map(digitalSource),
      ),
    ];
    pick.replaceChildren(
      new Option(t("جميع المصادر|All sources"), ""),
      ...[...(kind === "audio" ? audioFormats : textFormats), ...sources].map(
        (name) => new Option(name, name),
      ),
    );
    pick.value = digitalFilter;
    if (pick.selectedIndex < 0) {
      digitalFilter = "";
      pick.value = "";
    }
    digitalTopic = topicOptions(
      $("#digitalTopic"),
      mediaPool.filter(
        (b) => !digitalFilter || digitalSource(b) === digitalFilter,
      ),
      digitalSystem,
      digitalTopic,
      t,
    );
  }
  const counts = [pool.length, 0, 0, 0];
  for (const b of pool) counts[3 - Number(b.status || 0)]++;
  fillMeter(mode,pool,counts,t);
  document
    .querySelectorAll("[data-tab]")
    .forEach(
      (btn) =>
        (btn.querySelector("b").textContent = countText(
          counts[btn.dataset.tab],
        )),
    );
  const term = catalogKey(query),
    code = clean(query);
  let rows = pool.filter(
    (b) =>
      (!tab || (b.status || "0") === String(3 - tab)) &&
      matchesClass(b, subject) &&
      (!place || place === b.location) &&
      (!detailsFilter ||
        (detailsFilter >= gapOffset
          ? blank(b[missingKeys[detailsFilter - gapOffset]])
          : [
              true,
              b.needsReview,
              !hasCover(b),
              !b.author && !b.isbn,
              b.autoUpdated,
              b.cover?.startsWith("data:"),
              b.coverFailed || failedLinks.has(b.cover),
              b.coverOptions?.length,
            ][detailsFilter])) &&
      (!term ||
        (scope
          ? (scope === "isbn" && code && clean(b.isbn) === code) ||
            catalogKey(scope==="author"?[b.author,b.authority].join(" "):b[scope]).includes(term)
          : (!!code && [b.isbn, b.barcode].some((v) => clean(v) === code)) ||
            searchText(b).includes(term))),
  );
  let selectedRows = rows;
  const matchesMedia = (b) =>
    (!digitalFilter || digitalSource(b) === digitalFilter) &&
    (!digitalTopic ||
      (digitalSubject(b, digitalSystem) || "none") === digitalTopic);
  const groups = new Map([["", rows]]);
  for (const book of rows) {
    const type = section(book);
    if (mediaTab && type === kind && !matchesMedia(book)) continue;
    if (!groups.has(type)) groups.set(type, []);
    groups.get(type).push(book);
  }
  for (const btn of document.querySelectorAll("[data-kind]")) {
    const type = btn.dataset.kind;
    const matched = groups.get(type) || [];
    btn.querySelector("small").textContent = countText(matched.length);
    btn.setAttribute("aria-pressed", type === kind);
    if (type === kind) selectedRows = matched;
  }
  rows = selectedRows;
  announceResults(rows.length, t);
  sortBooks(rows, order, en, hasCover, language());
  visibleRows = demo ? [] : rows;
  $("#searchBooks").hidden = junior || !visibleRows.some(
    (b) => b.contents || b.notes || textFormats.includes(b.digital?.format),
  );
  $("#digitalEnrich").disabled = !visibleRows.length;
  const info = $("#info");
  info.replaceChildren();
  if (demo) {
    const label = document.createElement("span");
    label.textContent = t("مقتنيات تجريبية|Sample collection");
    const start = document.createElement("button");
    start.id = "start";
    start.textContent = t("بدء مكتبتي الفارغة|Start empty");
    info.append(label, start);
  }
  if (place || tab || detailsFilter || subject) {
    const clear = document.createElement("button");
    clear.id = "clear";
    clear.textContent = [
      subject === "none" ? t("غير مصنّف|Unclassified") : subject.toUpperCase(),
      detailsFilter ? t(detailOptions[detailsFilter]) : "",
      place,
      tab ? t(choices.status[3 - tab]) : "",
    ].filter(Boolean).join(" ") + " ";
    clear.insertAdjacentHTML("beforeend", icon("x"));
    info.append(clear);
  }
  if (across)
    $("#info").insertAdjacentHTML(
      "afterbegin",
      `<button id="localOnly">${t("جميع المكتبات|All libraries")} · ${countText(rows.length)} ×</button>`,
    );
  if ($("#localOnly")) $("#localOnly").onclick = () => $("#everywhere").click();
  if (loans.length && !across) {
    const late = loans.filter((b) => dueState(b) === "late").length;
    $("#info").insertAdjacentHTML(
      "beforeend",
      `<details><summary>${t("كتب مُعارة لمكتبات أخرى|Books on loan elsewhere")} (${countText(loans.length)})${late ? " · " + t("متأخرة|Overdue") + " " + countText(late) : ""}</summary>${loans.map((b, i) => `<button data-loan="${i}">${esc(b.title)} · ${esc(b.transfer.shelf)} ← ${esc(libraryLabel(bookLibrary(b)))} · ${esc(b.location)} · ${dueText(b, t)}</button>`).join("")}</details>`,
    );
    document.querySelectorAll("[data-loan]").forEach(
      (btn) =>
        (btn.onclick = async () => {
          const loan = loans[btn.dataset.loan];
          await switchLibrary(bookLibrary(loan));
          const item = items.find((x) => x.id === loan.id);
          if (item) edit(item);
        }),
    );
  }
  if ($("#start")) $("#start").onclick = refresh;
  if ($("#clear"))
    $("#clear").onclick = () => {
      place = subject = "";
      detailsFilter = 0;
      tab = 0;
      show();
    };
  const el = $("#results");
  const limit = keepPage
    ? Math.max(80, el.querySelectorAll(".card").length)
    : 80;
  el.className = view;
  if (junior) {
    youngShelf(el, rows, t, youngCard, safeCover);
    icons();
    return;
  }
  const capacity = Number(prefs.shelfRows) * Number(prefs.shelfColumns);
  const pages = Math.ceil(rows.length / capacity);
  shelfPage =
    keepPage && shelves ? Math.min(shelfPage, Math.max(0, pages - 1)) : 0;
  el.innerHTML = "";
  let shown = shelfPage * capacity;
  function more() {
    const first = shown;
    shown += shelves ? capacity : first ? 80 : limit;
    const part = rows.slice(first, shown);
    const html =
      part
        .map(
          (b, i) =>
            `<button class="card" data-book="${b.id || 0}" data-row="${first + i}"><div class="stage"><small class="digitalTag" data-medium="${medium(b)}">${esc(copyLabel(b, t))}</small>${b.transfer?.mode === "loan" ? `<span class="loanBadge">${t("مُعار|On loan")}</span>` : ""}<div class="cover c${b.art ?? i % 8}"><b dir="auto">${esc(b.title)}</b><small dir="auto">${esc(b.author)}</small>${safeCover(b.cover) ? `<img loading="lazy" referrerpolicy="no-referrer" src="${esc(b.cover)}" alt="">` : ""}</div></div><div class="meta"><b dir="auto">${esc(b.title)}</b><span dir="auto">${esc(b.author) || "—"}</span>${across ? `<small class="siteTag">${esc(libraryLabel(bookLibrary(b)))}</small>` : ""}${mode === "research" ? `<small dir="auto">${esc([b.publisher, b.year, b.edition, b.isbn].filter(Boolean).join(" · "))}</small>` : ""}${contentLine(b, query, esc)}${b.callNumber || b.ddc || b.lcc ? `<small class="callNumber" dir="ltr">${esc(b.callNumber || b.ddc || b.lcc)}</small>` : ""}${ratingDisplay(b.rating)}<small class="reviewBook" ${b.needsReview ? "" : "hidden"}>${t("راجع المطابقات|Review matches")}</small></div><div class="bottom"><small class="s${b.status || 0}">${t(choices.status[b.status || 0])}</small><span>${icon("map-pin")}${esc(b.temporary || b.location) || "—"}</span></div></button>`,
        )
        .join("") ||
      `<p class="empty">${books().length ? t("لا توجد نتائج مطابقة|No matches") : t("أضف أول مقتنى أو استورد قائمة كتبك|Add your first item or import your collection")}</p>`;
    el.insertAdjacentHTML("beforeend", html);
    el.querySelectorAll("img").forEach((img) => {
      img.onerror = () => {
        if (
          img.isConnected &&
          img.src.startsWith("https:") &&
          !failedLinks.has(img.getAttribute("src"))
        ) {
          failedLinks.add(img.getAttribute("src"));
          searchStatus();
        }
        img.remove();
      };
      img.onload = () => {
        if (failedLinks.delete(img.getAttribute("src"))) searchStatus();
      };
    });
    el.querySelectorAll(".card").forEach(
      (btn) =>
        (btn.onclick = () =>
          (junior ? youngCard : openCopy)(rows[btn.dataset.row])),
    );
    if (shelves)
      layoutShelves(
        el,
        prefs,
        shelfPage,
        pages,
        (n) => {
          shelfPage = n;
          show(true);
        },
        t,
      );
    else if (shown < rows.length) {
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

async function importShelf(initial){
 const destination=currentLibrary(), trigger=Array.isArray(initial)?$("#rackEye"):$("#importShelf");
 const {shelfImport,reviewBooks}=await import("./shelf-import.js");
 if(destination!==currentLibrary()||!dialog.open||!trigger.isConnected)return;
 shelfImport(openPanel,t,libraryLabel(destination),items,async(drafts,skip,location,signal)=>{
  if(destination!==currentLibrary())throw Error();
  if(items.length)await checkpoint(db,destination,"import");
  const records=await db.transaction("rw",db.copies,async()=>{
    const current=(await db.copies.toArray()).filter(b=>bookLibrary(b)===destination);
    const {books}=reviewBooks(drafts,current,skip);
    if(!books.length||signal.aborted||currentLibrary()!==destination)throw Error();
    const rows=books.reverse().map(book=>stamp(inLibrary({...book,location,type:"0"},destination)));
    await db.copies.bulkAdd(rows);
    return rows;
  });
  records.forEach(sync.publish);
  await refresh();
  notify(t("تم الاستيراد|Imported")+" · "+records.length);
 },{initialShelf:Array.isArray(initial)?initial:null,inventoryClient:sync.inventoryClient,libraryId:destination,google:prefs.google,shamela:prefs.shamela});
}
function transfer() {
  openPanel(
    t("استيراد متعدد الأوراق|Multi-sheet import"),
    `<p>${t("اختر ملفًا لاكتشاف الحقول في كل جدول، ثم راجع الربط قبل الإضافة.|Choose a file to detect fields in each table, then review the mapping.")}</p>
 <button id="importShelf">${icon("camera")}${t("استيراد من صورة رف|Import from shelf photo")}</button>
 <label>RIS · BibTeX · CSL JSON · Excel · Word · CSV<input type="file" id="import" accept=".csv,.xlsx,.docx,.json,.ris,.bib,.bibtex"></label><div id="preview"></div><hr>
 <p>${t("تصدير مكتبتي|Export my library")} (${countText(items.length)})</p>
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
  $("#importShelf").onclick=importShelf;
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
        const references = selected.some(table=>table.references);
        const key = (b) =>
          norm(b.isbn || b.title + " " + (b.author || "")).replace(
            /[- ]/g,
            "",
          ) +
          "|" +
          norm(b.issue);
        const existing = new Set(items.map(key));
        const seen = new Set(existing);
        const doi = (b) => String(b["extra:RIWAQ DOI"] || b["extra:DOI"] || b.doi || "").trim().toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//,"");
        const ids = new Set(items.map(doi).filter(Boolean));
        const duplicates = [];
        const unique = valid.filter((b) => {
          const id = references && doi(b);
          if (id ? ids.has(id) : seen.has(key(b))) {
            duplicates.push(b);
            return false;
          }
          if (id) ids.add(id);
          seen.add(key(b));
          return true;
        });
        const review = duplicates.length
          ? `<details class="duplicates"><summary>${t("مراجعة التكرار المحتمل|Review possible duplicates")}</summary><ol>${duplicates.map((b) => `<li>${esc([b.serial, b.title, b.author, b.edition, b.year].filter(Boolean).join(" · "))}</li>`).join("")}</ol></details>`
          : "";
        preview.innerHTML = `<p>${t("صالحة|Valid")} ${countText(valid.length)} · ${t("بلا عنوان|Missing title")} ${countText(missing)} · ${t("تكرار محتمل|Possible duplicates")} ${countText(valid.length - unique.length)}</p>${valid
          .slice(0, 3)
          .map((b) => esc(b.title))
          .join(
            " · ",
          )}${review}<label><input id="skip" type="checkbox" ${references || duplicates.some((b) => existing.has(key(b))) ? "checked" : ""}> ${t("تخطي التكرار المحتمل|Skip possible duplicates")}</label><label><input id="covers" type="checkbox" ${!references && auto() ? "checked" : ""}> ${t("تفعيل البحث في المصادر المحددة بالتضبيطات لجميع المقتنيات برقم ISBN أو العنوان والمؤلف إن توفر|Enable lookup for all items using selected sources by ISBN or title and available author")}</label><button class="primary" id="confirm">${t("إضافة إلى مكتبتي|Add to library")}</button>`;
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
            if (items.length) await checkpoint(db, currentLibrary(), "import");
            const records = rows
              .slice()
              .reverse()
              .map((row) => stamp(inLibrary(row)));
            await db.transaction("rw", db.copies, () =>
              db.copies.bulkAdd(records),
            );
            records.forEach(sync.publish);
            localStorage.extraFields = JSON.stringify([
              ...new Set([...extraFields(), ...extraKeys(rows)]),
            ]);
            localStorage.removeItem(scopeKey());
            if (remoteEnabled(currentLibrary()))
              setRemote(currentLibrary(), enableSearch ? "on" : "paused");
            else localStorage.multiSourceBooks = enableSearch ? "on" : "off";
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
const roundKey = (only) =>
  "eLibrary.scanRound." + currentLibrary() + (only ? ".covers" : ".all");
let fullRound = "",
  coverRound = "";
function readRounds() {
  fullRound = localStorage.getItem(roundKey(false)) || "";
  coverRound = localStorage.getItem(roundKey(true)) || "";
}
function newRound(only) {
  localStorage.setItem(roundKey(only), crypto.randomUUID());
  readRounds();
}
readRounds();
const signature = (b) => fingerprint(b, prefs, fullRound);
const scopeKey = () => "eLibrary.coverScope." + currentLibrary();
const coversOnly = () => !!localStorage.getItem(scopeKey());
const coverSignature = (b) => coverFingerprint(b, prefs, coverRound);
const checkedFor = (b) => (coversOnly() ? b.coverChecked : b.checkedBook);

const auto = () =>
  remoteEnabled(currentLibrary())
    ? remoteRunning(currentLibrary())
    : coversOnly()
      ? localStorage.getItem(scopeKey()) === "covers"
      : localStorage.multiSourceBooks === "on";
function pendingBook(b) {
  if (coversOnly())
    return (
      !hasCover(b) &&
      (b.retryCoverInPage || b.coverChecked !== coverSignature(b))
    );
  return (
    eligible(b) &&
    ((b.retryCoverInPage && !hasCover(b)) || b.checkedBook !== signature(b))
  );
}
function searchStatus() {
  const area = $("#enrichment");
  if (!area || !items.length) return;
  const remaining = items.filter(pendingBook).length;
  const checked = items.filter((b) => checkedFor(b) && !pendingBook(b)).length;
  const reviewCount = items.filter((b) => b.needsReview).length;
  const unchanged = items.filter(
    (b) => checkedFor(b) && !pendingBook(b) && !b.autoUpdated && !b.needsReview,
  ).length;
  const updated = items.filter((b) => b.autoUpdated).length;
  const local = items.filter(
    (b) => hasCover(b) && b.cover.startsWith("data:"),
  ).length;
  const linkedCovers = items.filter(
    (b) => hasCover(b) && b.cover.startsWith("https:"),
  ).length;
  const failed = items.filter(
    (b) => b.coverFailed || failedLinks.has(b.cover),
  ).length;
  const proposed = items.filter((b) => b.coverOptions?.length).length;
  const missing = items.length - local - linkedCovers;
  const needAuthor = items.filter((b) => !b.isbn && !b.author).length;
  const counts = maintenance
    ? missingKeys.map((k, i) => {
        const n = items.filter((b) => blank(b[k])).length;
        return n
          ? `<button data-gap="${i}" aria-pressed="${detailsFilter === i + gapOffset}">${t(fields[k])} · ${countText(n)}</button>`
          : "";
      })
    : [];
  const paused = remaining > 0 && auto() && (!navigator.onLine || searchError);
  const running = auto() && remaining > 0;
  const label = running
    ? t("إيقاف مؤقت|Pause")
    : checked ||
        coversOnly() ||
        auto() ||
        localStorage.multiSourceBooks === "off"
      ? t("استئناف البحث|Resume search")
      : t("بدء البحث التلقائي|Start automatic search");
  area.classList.toggle("compact", !maintenance);
  area.innerHTML = `<button id="maintenance" aria-expanded="${maintenance}">${maintenance ? "−" : "+"} ${t("صيانة المكتبة|Maintenance")} · ${running ? t("متبقٍ|Pending") + " " + countText(remaining) : t("بلا غلاف|Missing covers") + " " + countText(missing)}</button><div class="report"><b>${t("الأغلفة والبيانات الناقصة|Covers and missing details")}</b>
 <small>${t("يُرسل رقم ISBN أو العنوان واسم المؤلف إن توفر إلى المصادر المحددة في التضبيطات. تُراجع النتائج الملتبسة يدويًا.|Selected sources receive ISBN or title and available author. Review uncertain matches manually.")}</small>
 ${
   maintenance
     ? `<div id="missingFields"><small>${t("اختر حقلًا لعرض الكتب التي ينقصها. تُحفظ البيانات المطابقة فور العثور عليها، وتُستكمل بيانات السلسلة والمساهمين والترجمة عند توفرها.|Select a field to see missing entries. Matching details are saved as found, including series, contributors and translators when available.")}</small>
 ${counts.slice(0, catalogFields.length).join("") || t("اكتملت بيانات الفهرسة|Catalog fields complete")}
 <small>${t("بيانات شخصية تُستكمل يدويًا عند الحاجة|Personal details to enter manually where applicable")}</small>
 ${counts.slice(catalogFields.length).join("") || "—"}
 </div>`
     : ""
 }
 ${webEnabled() ? `<small id="webBudget">${webStatus(t)}</small>` : ""}
 ${remoteEnabled(currentLibrary()) ? '<small id="remoteSummary">' + remoteStatus(currentLibrary(), t) + '</small><button id="monitorOpen">' + t("مراقبة الصيانة السحابية|Cloud dashboard") + "</button>" : ""}
 <label ${remoteEnabled(currentLibrary()) ? "hidden" : ""}><input type="checkbox" id="backgroundMaintenance" ${allowed() ? "checked" : ""}> ${t("متابعة البحث بعد إغلاق التطبيق عندما يسمح النظام|Continue after closing when the system allows")}</label>
 <small ${remoteEnabled(currentLibrary()) ? 'style="display:none"' : ""}>${t("يُحفظ التقدّم على هذا الجهاز. قد يوقف النظام العمل في الخلفية، خصوصًا على آيفون وآيباد. يُستأنف البحث النشط تلقائيًا عند العودة.|Progress is saved on this device. Background work may be suspended, especially on iPhone and iPad. Active searches resume automatically when you return.")}</small>
 <small id="coverStats">${t("صور محفوظة على الجهاز|Stored images")} ${countText(local)} · ${t("روابط خارجية|External links")} ${countText(linkedCovers)} · ${t("بلا غلاف|Missing cover")} ${countText(missing)} · ${t("تعذّر التحميل|Failed downloads")} ${failed} · ${t("مقتنيات لها مقترحات|Items with suggestions")} ${proposed}</small>
 <small>${t("بانتظار البحث|Pending")} ${countText(remaining)} · ${t("تم فحصها|Checked")} ${countText(checked)} · ${t("حُدّثت تلقائيًا بأي حقل|Any field updated")} ${countText(updated)} · ${t("للمراجعة|Review")} ${countText(reviewCount)} · ${t("دون تغيير|Unchanged")} ${unchanged} · ${t("بلا مؤلف أو ISBN|Missing both author and ISBN")} ${needAuthor}</small>
 ${auto() && !remaining ? `<small>${t("اكتمل الفحص. استأنف لإعادة البحث عن النواقص. تُفحص الإضافات الجديدة تلقائيًا.|Finished. Resume to retry missing details. New items are checked automatically.")}</small>` : ""}
 ${paused ? `<small>${t("تعذر الاتصال. سيُستأنف البحث تلقائيًا.|Connection unavailable. Search will resume automatically.")}</small>` : ""}
 </div><div class="coverNav"><button id="reviewCovers" ${missing || proposed || reviewCount ? "" : "disabled"}>${t("مراجعة الأغلفة|Review covers")}</button>
 ${linkedCovers ? `<button id="cacheLinks">${t("حفظ الأغلفة المرتبطة|Save linked covers")}</button>` : ""}
 <button id="coverScope">${coversOnly() ? t("العودة للبحث الشامل|Return to full lookup") : t("بحث الأغلفة الناقصة فقط|Find missing covers only")}</button>
 <button id="automatic" aria-pressed="${running}">${label}</button></div>${coversOnly() ? `<small>${t("وضع الأغلفة فقط · لا تتغير بيانات الكتب|Covers only · metadata stays unchanged")}</small>` : ""}`;
  $("#backgroundMaintenance").onchange = (e) => {
    localStorage.backgroundMaintenance = e.target.checked ? "on" : "off";
    startSearch();
  };
  $("#monitorOpen")?.addEventListener("click", () => {
    openPanel(
      t("الصيانة السحابية|Cloud maintenance"),
      '<section id="remoteMonitor"></section>',
    );
    remote.dashboard($("#remoteMonitor"));
  });
  $("#maintenance").onclick = () => {
    maintenance = !maintenance;
    searchStatus();
  };
  area.querySelectorAll("[data-gap]").forEach(
    (btn) =>
      (btn.onclick = () => {
        const n = gapOffset + Number(btn.dataset.gap);
        detailsFilter = detailsFilter === n ? 0 : n;
        place = kind = subject = query = $("#q").value = "";
        tab = 0;
        show();
        searchStatus();
      }),
  );
  if ($("#cacheLinks"))
    $("#cacheLinks").onclick = async () => {
      activeSearch?.abort();
      const controller = new AbortController(),
        signal = controller.signal;
      const links = items.filter(
        (b) => safeCover(b.cover) && b.cover.startsWith("https:"),
      );
      openPanel(
        t("حفظ الأغلفة على الجهاز|Store covers locally"),
        `<p id="cacheStatus" role="status"></p><small>${t("أغلق النافذة للتوقف. تبقى الروابط إذا لم يسمح المصدر بتنزيل الصورة.|Close to stop. Links are retained when downloading is unavailable.")}</small>`,
      );
      dialog.addEventListener("close", () => controller.abort(), {
        once: true,
      });
      const state = $("#cacheStatus");
      let count = 0,
        done = 0;
      function progress() {
        state.textContent =
          done + " / " + links.length + " · " + t("محفوظة|Saved") + " " + count;
      }
      progress();
      try {
        for (const b of links) {
          const value = await obtainCover(b.cover, signal);
          signal.throwIfAborted();
          if (value) failedLinks.delete(b.cover);
          else failedLinks.add(b.cover);
          if (value.startsWith("data:")) {
            const row = { ...b, cover: value, coverFailed: false };
            if (b.checkedBook === signature(b))
              row.checkedBook = signature(row);
            if (await sync.save(row, b)) count++;
          }
          done++;
          progress();
        }
      } catch {
        if (!signal.aborted)
          state.textContent = t(
            "تعذر الحفظ. تحقق من المساحة.|Check available storage.",
          );
      } finally {
        items = await loadLibrary();
        show(true);
        searchStatus();
      }
    };
  $("#coverScope").onclick = () => {
    activeSearch?.abort();
    deferred.clear();

    searchError = false;
    if (coversOnly()) localStorage.removeItem(scopeKey());
    else {
      localStorage.setItem(scopeKey(), "covers");
      newRound(true);
    }
    searchStatus();
    startSearch();
  };
  $("#reviewCovers").onclick = () => {
    activeSearch?.abort();
    reviewPanel({
      items,
      t,
      esc,
      openPanel,
      prefs,
      edit,
      save: async (b, cover) => {
        const row = {
          ...b,
          cover,
          coverUpdatedAt: Date.now(),
          coverOptions: [],
          coverFailed: false,
          needsReview: false,
        };
        if (b.checkedBook === signature(b)) row.checkedBook = signature(row);
        delete row.retryCoverInPage;
        if (!(await sync.save(row, b))) return false;
        failedLinks.delete(cover);

        items = await loadLibrary();
        show(true);
        searchStatus();
        return true;
      },
    });
  };
  $("#automatic").onclick = () => {
    if (!remaining) {
      newRound(coversOnly());
      deferred.clear();
    }
    if (remoteEnabled(currentLibrary()))
      setRemote(currentLibrary(), running ? "paused" : "on");
    else if (coversOnly())
      localStorage.setItem(scopeKey(), running ? "paused" : "covers");
    else {
      localStorage.multiSourceBooks = running ? "off" : "on";
      window.dispatchEvent(new Event("settings-edited"));
    }
    if (!auto()) activeSearch?.abort();
    searchError = false;
    searchStatus();
    startSearch();
  };
}
function scanJob() {
  const only = coversOnly();
  const { arabic, archive, google, shamela, appleBooks } = prefs;
  return {
    library: currentLibrary(),
    only,
    round: only ? coverRound : fullRound,
    prefs: {
      arabic,
      archive,
      google,
      shamela,
      appleBooks,
      appleMarket: selectedProfile("apple").market,
    },
  };
}
const remote = remoteMaintenance({
  db,
  t,
  scanJob,
  rows: () => items,
  pending: pendingBook,
  refresh: async () => {
    items = await loadLibrary();
    show(true);
    searchStatus();
  },
  publish: (b) => sync.publish(b),
  notify: () => {
    activeSearch?.abort();
    if (remoteRunning(currentLibrary()) && !items.some(pendingBook))
      newRound(coversOnly());
    searchStatus();
    startSearch();
  },
});
const configure = background(
  db,
  () => activeSearch?.abort(),
  async () => {
    const previous = new Map(items.map((b) => [b.id, b.rev]));
    items = await loadLibrary();
    for (const b of items)
      if (previous.has(b.id) && previous.get(b.id) !== b.rev) sync.publish(b);
    deferred.clear();
    show(true);
    searchStatus();
    startSearch();
  },
);
window.addEventListener("storage", (e) => {
  if (
    [
      "multiSourceBooks",
      "backgroundMaintenance",
      remoteKey(currentLibrary()),
      scopeKey(),
      roundKey(false),
      roundKey(true),
    ].includes(e.key)
  ) {
    activeSearch?.abort();
    readRounds();
    deferred.clear();
    searchStatus();
    startSearch();
  }
});
function startSearch() {
  remote.run();
  if (remoteEnabled(currentLibrary())) {
    configure(scanJob(), false);
    return;
  }
  const pending = auto() && items.some(pendingBook);
  if (configure(scanJob(), pending)) return;
  if (dialog.open || activeSearch || !pending || !navigator.onLine) return;
  const controller = new AbortController();
  activeSearch = controller;
  exclusive(async () => {
    const latest = await loadLibrary();
    if (controller.signal.aborted) return;
    items = latest;
    return runSearch(controller.signal);
  }, controller.signal)
    .catch(() => {
      if (!controller.signal.aborted) searchError = true;
    })
    .finally(() => {
      activeSearch = null;
      configure(
        scanJob(),
        !remoteEnabled(currentLibrary()) && auto() && items.some(pendingBook),
      );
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
      const latest = await loadLibrary();
      if (stop.aborted) return;
      items = latest;
      show(true);
      if (items.some(pendingBook)) throw Error("Retry deferred lookups");
      return;
    }
    try {
      const result = await processBook(
        db,
        book,
        scanJob(),
        stop,
        obtainCover,
        (saved) => {
          sync.publish(saved);
          if (!stop.aborted) {
            show(true);
            searchStatus();
          }
        },
      );
      if (result && result.rev !== book.rev) sync.publish(result);
      if (stop.aborted) return;
      if (result) Object.assign(book, result);
      else items = await loadLibrary();
      if (
        !result ||
        book.autoUpdated ||
        book.needsReview ||
        detailsFilter ||
        book.coverOptions?.length
      )
        show(true);
      searchError = false;
      searchStatus();
    } catch {
      if (stop.aborted) return;
      deferred.add(book.id);
    }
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
  const prior = b.transfer,
    loan = prior?.mode === "loan";
  const origin = (id, shelf, condition) =>
    [
      libraryLabel(id),
      shelf || "—",
      t(choices.condition[condition] || choices.condition[0]),
    ]
      .map(esc)
      .join(" · ");

  activeSearch?.abort();
  const input = (k) =>
    `<label>${k === "location" ? t("مكان الكتاب داخل المكتبة (مثال: رف تاريخ 15)|Shelf or location within library") : t(fields[k])}${choices[k] ? `<select name="${k}">${choices[k].map((s, i) => `<option value="${i}" ${b[k] == i ? "selected" : ""}>${t(s)}</option>`).join("")}</select>` : `<input name="${k}" dir="auto" ${k === "title" ? "required" : ""} value="${esc(b[k])}">`}</label>`;
  openPanel(
    t(b.id ? "تعديل المقتنى|Edit item" : "إضافة مقتنى|Add item"),
    `${b.digital ? '<section id="digitalAccess"></section>' : ""}<form>
 <div class="pair">${["isbn", "type", "title", "author"].map(input).join("")}</div>
 <label>${t(fields.medium)}<select name="medium">${choices.medium.map((label, i) => ((b.digital?.hash && String(i) !== medium(b)) || (b.digital?.url && i === 0) ? "" : `<option value="${i}" ${String(i) === medium(b) ? "selected" : ""}>${t(label)}</option>`)).join("")}</select></label>
 ${b.enrichedFields?.length ? `<small>${t("آخر حقول استُكملت تلقائيًا|Last fields filled automatically")} · ${b.enrichedFields.map((k) => t(fields[k])).join(" · ")}</small>` : ""}
 <div class="pair">${["location","status"].map(input).join("")}</div>
 <div id="itemQuality" aria-live="polite"></div>
 <div id="scanner"></div>
 <button id="lookup" type="button">${icon("search")}${t("استكمال البيانات والغلاف|Find details and cover")}</button><div id="matches"></div>${b.title ? `<p class="coverLinks">${catalogLinks(b, t)}</p>` : ""}
 <fieldset class="ownership holding"><legend>${t("الطبعة|Edition")} · ${t("النسخ|Copies")}</legend>
 <div class="pair">${["publisher","year","edition","copies","part","totalParts","volumes","ownedVolumes"].map(input).join("")}</div>
 <div id="volumeState" role="status"></div></fieldset>
 <div class="pair">${["pages","issue","language","publicationCountry","readingFinished"].map(input).join("")}</div>
 <div class="upload"><img id="photo" hidden alt=""><label>${icon("camera")} ${t("رفع غلاف أو التقاط صورة|Upload or take a photo")}<input id="file" type="file" accept="image/*"></label><button type="button" id="remove">${icon("x")}</button></div>
 ${ratingControl(b.rating)}
 ${moreFields(b, input, t, esc)}
 ${catalogPanel(input, t)}
 ${prior ? `<p id="originalShelf"><b>${t(loan ? "إعارة مؤقتة|Temporary loan" : prior.mode === "returned" ? "أُعيد إلى مكتبتِه|Returned" : "نقل دائم|Permanent transfer")}</b> · ${t("المكتبة والرف وحالة النسخة عند النقل|Original library, shelf and condition")}<br>${origin(prior.home, prior.shelf, prior.condition)}</p>` : ""}
 ${
   !loan && b.id && $("#libraryPicker").options.length > 1
     ? `<label>${t("المكتبة · تغييرها ينقل المقتنى|Library · change to move this item")}<select id="bookLibrary"></select></label>
 <fieldset class="ownership" hidden id="moveBox"><legend>${t("نقل المقتنى|Move item")}</legend>${t("الموقع الأصلي|Original location")} · ${origin(currentLibrary(), b.location, b.condition)}
 <label>${t("نوع النقل|Transfer type")}<select id="moveMode"><option value="permanent">${t("تثبيت في المكتبة الجديدة|Permanent move")}</option><option value="loan">${t("إعارة مؤقتة|Temporary loan")}</option></select></label>
 <label>${t("حالة الكتاب عند النقل|Condition at transfer")}<select id="moveCondition">${choices.condition.map((name, i) => `<option value="${i}">${t(name)}</option>`).join("")}</select></label></fieldset>`
     : ""
 }
 <fieldset class="ownership"><legend>${t("بيانات الاقتناء|Acquisition details")}</legend>
 <div class="pair">${input("acquisition")}<label><span id="dateLabel"></span><input name="purchase" type="${b.purchase && !/^\d{4}-\d{2}-\d{2}$/.test(b.purchase) ? "text" : "date"}" value="${esc(b.purchase)}"></label></div>
 <div id="price" class="pair"><label>${t(fields.cost)}<input name="cost" dir="ltr" inputmode="decimal" placeholder="0.00" value="${esc(b.cost)}"></label>${currencyField(t, fields.currency)}</div>
 <div class="pair"><label><span id="sourceLabel"></span><input name="source" dir="auto" value="${esc(b.source)}"></label>${input("condition")}</div></fieldset>
 ${
   extraFields().some(k=>!referenceKeys.has(k))
     ? `<fieldset class="ownership extra"><legend>${t("حقول من ملفات الاستيراد|Imported fields")}</legend><div class="pair">${extraFields().filter(k=>!referenceKeys.has(k))
         .map(
           (k) =>
             `<label>${esc(k.slice(6))}<input name="${esc(k)}" dir="auto" value="${esc(b[k])}"></label>`,
         )
         .join("")}</div></fieldset>`
     : ""
 }
 <details class="more"><summary>${t("بيانات الفهرسة والنسخ|Catalog and copy details")}</summary>
 <div class="pair">${["translator", "contributors", "original", "photocopy"].map(input).join("")}</div></details>
 ${input("notes")}
 <div class="actions"><button class="primary">${icon("check")}${t("حفظ في مكتبتي|Save to library")}</button>${b.id ? `<button type="button" id="delete">${icon("trash-2")}${t("حذف|Delete")}</button>` : ""}</div>${!loan&&!b.digital?`<div class="nextCopy"><button id="nextCopy" type="submit">${t("حفظ وإضافة نسخة|Save and add copy")}</button><button id="nextEdition" type="submit">${t("حفظ وإضافة طبعة|Save and add edition")}</button></div>`:""}${loan ? `<div class="actions"><button type="submit" id="returnLoan">${t("إرجاع إلى الرف الأصلي|Return to original shelf")}</button><button type="submit" id="keepLoan">${t("تثبيت في هذه المكتبة|Keep in this library")}</button></div>` : ""}</form>`,
  );
  const access = $("#digitalAccess");
  if (access)
    import("./digital.js").then(({ digitalAccess }) =>
      digitalAccess(b, t, access, async (hash) =>
        (await db.copies.toArray())
          .filter((row) => row.digital?.hash === hash)
          .map((row) => libraryLabel(bookLibrary(row)) + " · " + row.title),
      ),
    );
  desk.bind(b);
  const form = $("dialog form"),
    f = form.elements,
    photo = $("#photo"),
    matches = $("#matches"),
    error = $(".error");
  bindCurrency(
    form.querySelector(".currencyField"),
    b.id || b.currency ? b.currency : prefs.defaultCurrency,
    t,
  );
  bindCatalog(form, items, t);
  const inspectHolding = bindHoldings(form,b,items,t,esc);
  const referenceData = bindReferences(form, b, t);
  if (loan || $("#moveBox")) {
    const label = document.createElement("label");
    label.innerHTML =
      t("موعد الإرجاع (اختياري)|Return date (optional)") +
      '<input type="date" id="loanDue" min="1000-01-01" max="9999-12-31">';
    if (loan) {
      $("#originalShelf").after(label);
      if (validDue(prior.due)) $("#loanDue").value = prior.due;
    } else {
      $("#moveBox").append(label);
      const mode = $("#moveMode");
      mode.onchange = () => {
        label.hidden = $("#loanDue").disabled = mode.value !== "loan";
      };
      mode.onchange();
    }
  }
  const destination = $("#bookLibrary");
  if (destination) {
    destination.replaceChildren(
      ...Array.from(
        $("#libraryPicker").options,
        (opt) => new Option(opt.text, opt.value),
      ),
    );
    destination.value = String(currentLibrary());
    let originalShelf = b.location || "",
      newShelf = "";
    destination.onchange = () => {
      const moving = destination.value !== String(currentLibrary());
      if (moving === $("#moveBox").hidden) {
        if (moving) {
          originalShelf = f.location.value;
          f.location.value = newShelf;
          $("#moveCondition").value = f.condition.value;
        } else {
          newShelf = f.location.value;
          f.location.value = originalShelf;
        }
      }
      $("#moveBox").hidden = !moving;
      $("#loanDue").disabled = !moving || $("#moveMode").value !== "loan";
    };
    $("#moveCondition").onchange = (e) => (f.condition.value = e.target.value);
    f.condition.onchange = (e) => ($("#moveCondition").value = e.target.value);
  }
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
      inspectHolding();
      if (!cover && data.cover) setCover(data.cover);
      matches.textContent =
        (data.provider ? data.provider + " · " : "") +
        t("راجع بيانات الطبعة قبل الحفظ.|Check edition details before saving.");
    }
    try {
      const results = await lookup(isbn, title, author, signal, {
        ...prefs,
        appleMarket:
          b?.digital?.platform === "apple"
            ? b.digital.market
            : selectedProfile("apple").market,
      });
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
    const data = {...Object.fromEntries(new FormData(form)), ...referenceData()};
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
    const returning = loan && e.submitter?.id === "returnLoan";
    const keeping = loan && e.submitter?.id === "keepLoan";
    if (
      (keeping || returning) &&
      !confirm(
        t(
          keeping
            ? "تثبيت الكتاب هنا وإنهاء الإعارة؟|Keep here and end the loan?"
            : "إرجاع الكتاب إلى موقعه الأصلي؟|Return to its original location?",
        ),
      )
    )
      return;
    if (returning) data.location = prior.shelf;
    const targetLibrary = returning
      ? prior.home
      : destination
        ? destination.value === "1"
          ? 1
          : destination.value
        : currentLibrary();
    const moving = targetLibrary !== currentLibrary();
    const candidates = moving
      ? await db.copies
          .filter((row) => bookLibrary(row) === targetLibrary)
          .toArray()
      : items;
    if (
      data.callNumber?.trim() &&
      (moving || data.callNumber !== b.callNumber) &&
      candidates.some(
        (x) => x.id !== b.id && norm(x.callNumber) === norm(data.callNumber),
      ) &&
      !confirm(
        t(
          "رقم الطلب مستخدم في هذه المكتبة. حفظه رغم التكرار؟|Call number in use in this library. Save anyway?",
        ),
      )
    )
      return;
    if (
      data.isbn &&
      candidates.some(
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
      const record = inLibrary(
        {
          ...data,
          cover,
          ...(b.id ? { id: b.id } : {}),
        },
        targetLibrary,
      );
      if (cover && cover !== b.cover && cover.startsWith("https:")) {
        const original = cover;
        const stored = await obtainCover(cover, new AbortController().signal);
        if (!form.isConnected || !dialog.open || cover !== original) return;
        if (!stored) {
          error.textContent = t(
            "تعذر تحميل الغلاف. أزله أو اختر صورة أخرى.|Image unavailable. Remove or choose another cover.",
          );
          return;
        }
        record.cover = stored;
      }
      if (record.cover && record.cover !== b.cover)
        record.coverUpdatedAt = Date.now();
      else if (record.cover && b.coverUpdatedAt)
        record.coverUpdatedAt = b.coverUpdatedAt;
      if (
        record.cover === b.cover &&
        b.title === record.title &&
        b.author === record.author
      ) {
        for (const key of ["coverChecked", "coverFailed", "coverOptions"])
          if (b[key] != null) record[key] = b[key];
      }
      if (returning || keeping)
        record.transfer = {
          ...prior,
          mode: returning ? "returned" : "permanent",
        };
      else if (moving)
        record.transfer = {
          home: currentLibrary(),
          shelf: b.location || "",
          condition: data.condition || "0",
          mode: $("#moveMode").value,
        };
      else if (prior) record.transfer = { ...prior };
      if (record.transfer) {
        if (record.transfer.mode === "loan" && validDue($("#loanDue").value))
          record.transfer.due = $("#loanDue").value;
        else delete record.transfer.due;
      }
      if (b.checkedBook && signature(record) === b.checkedBook) {
        record.checkedBook = b.checkedBook;
        record.autoUpdated = b.autoUpdated;
        record.enrichedFields = b.enrichedFields;
        record.needsReview = b.needsReview;
      }
      if (
        removed &&
        !cover &&
        identity({ ...record, cover: b.cover }) === identity(b)
      )
        record.checkedBook = signature(record);
      if (!(await sync.save(record, b))) {
        error.textContent = t(
          "تغيّر السجل على جهاز آخر. أعد فتحه.|Item changed elsewhere. Reopen it.",
        );
        return;
      }
      const next = section({ ...record, digital: b.digital });
      await refresh(
        kind === "audio" || kind === "digital"
          ? next === "audio"
            ? "audio"
            : next === "digital"
          : false,
      );
      if (["nextCopy","nextEdition"].includes(e.submitter?.id)) {
        edit(copyTemplate(record,e.submitter.id==="nextEdition"));
        $(e.submitter.id==="nextEdition"?"[name=edition]":"[name=location]").focus();
      }
      notify(
        record.transfer?.mode === "loan" && moving
          ? t("تمت الإعارة|Loan saved")
          : moving
            ? t("تم نقل المقتنى|Item moved")
            : t("تم الحفظ|Saved"),
      );
    } catch {
      error.textContent = t(
        "تعذّر الحفظ. تحقق من المساحة.|Cannot save. Check available storage.",
      );
    }
  };
}
let watching;
function watchFolders() {
  return (watching ??= import("./folder-watch.js").then(({ folderWatch }) => {
    let snapshot, added, total;
    return folderWatch({
      current: currentLibrary,
      allowed: () => experience() !== "junior",
      async load(id) {
        added = false;
        const hashes = new Set();
        total = 0;
        await db.copies.each((b) => {
          total++;
          if (bookLibrary(b) === id && b.digital?.hash)
            hashes.add(b.digital.hash);
        });
        snapshot = !total;
        return hashes;
      },
      async save(id, row, guard) {
        if (!snapshot) {
          await checkpoint(db, id, "import");
          snapshot = true;
        }
        const record = stamp(inLibrary(row, id));
        const inserted = await db.transaction("rw", db.copies, async () => {
          guard();
          const count = await db.copies.count();
          if (
            count !== total &&
            (await db.copies
              .filter(
                (b) =>
                  bookLibrary(b) === id && b.digital?.hash === row.digital.hash,
              )
              .first())
          )
            return false;
          guard();
          await db.copies.add(record);
          total = count + 1;
          return true;
        });
        if (inserted) {
          added = true;
          sync.publish(record);
        }
        return inserted;
      },
      async finish(id) {
        if (!added || id !== currentLibrary()) return;
        const rows = await loadLibrary();
        if (id !== currentLibrary()) return;
        items = rows;
        localStorage.started = "1";
        demo = false;
        show(true);
      },
    });
  }));
}

render();
if (location.pathname.endsWith("/import.html")) {
  if (experience() !== "junior") transfer();
  history.replaceState(null, "", "./");
}
