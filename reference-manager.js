import { sourceTools } from "./academic-sources.js";
import { reference, types } from "./references.js";
import { catalogKey } from "./script-search.js";
import { citations, record, documentFile } from "./scholar-citations.js";
import { risExport } from "./critical-engine.js";

export function manager({
  root,
  el,
  t,
  button,
  input,
  home,
  books,
  download,
  openCopy,
  folders,
  show,
  saveFolder,
}) {
  const filters = el(root, "section", null, { id: "refFilter" });
  button(filters, "↩ " + t("مسارات القراءة|Reading roadmaps"), home);
  el(filters, "h3", t("إدارة المراجع|Reference manager"));
  const tools = el(filters, "div", null, { id: "academicTools" });
  el(tools, "a", t("إضافة المتصفح|Browser extension") + " · Chrome / Edge ↓", {
    href: new URL("./riwaq-clipper.zip", document.baseURI).href,
    download: "riwaq-clipper.zip",
    id: "clipperZip",
  });
  sourceTools({ books, el, input, t, button, openCopy }, tools);
  const collection = "مجموعة مراجع|Reference collection";
  const folderLabel = t(collection);
  const folder = el(tools, "details", null, { id: "refFolders" });
  el(folder, "summary", folderLabel + " · " + folders.length);
  const name = input(folder, "الاسم|Name");
  const saveFolderButton = button(
    folder,
    t("حفظ|Save"),
    async () => {
      if (!name.value.trim()) return name.focus();
      if (selected.size)
        await saveFolder(
          name.value.trim(),
          [...selected].map((b) => b.syncId),
        );
    },
    "saveCollection",
  );
  for (const f of folders) {
    const line = el(folder, "div", null, { className: "rmRow" });
    button(line, f.name + " · " + f.items.length, () => show(f));
    button(line, t("تحديد الكل|Select all"), () => {
      selected.clear();
      for (const i of f.items)
        if (books.has(i.ref)) selected.add(books.get(i.ref));
      query.value = type.value = "";
      filter();
    });
  }
  const query = input(filters, "بحث|Search");
  query.id = "refQuery";
  const pair = el(filters, "div", null, { className: "pair" });
  const type = input(pair, "نوع المرجع|Reference type", "", "select");
  el(type, "option", t("الكل|All"), { value: "" });
  const entries = [...books.values()].map((b) => {
    const { csl } = reference(b);
    return {
      b,
      type: csl.type,
      key: catalogKey(
        [
          b.title,
          b.author,
          b.isbn,
          b.year,
          b.publisher,
          csl.DOI,
          csl["container-title"],
        ]
          .filter(Boolean)
          .join(" "),
      ),
    };
  });
  for (const kind of new Set(entries.map((e) => e.type)))
    el(type, "option", Object.hasOwn(types, kind) ? t(types[kind][0]) : kind, {
      value: kind,
    });
  const style = input(pair, "نمط الاستشهاد|Citation style", "", "select");
  for (const v of ["APA", "Chicago", "MLA", "IEEE", "Nature"])
    el(style, "option", v);
  const selected = new Set();
  const bar = el(filters, "div", null, { className: "rmRow" });
  const status = el(filters, "small", null, { role: "status" });
  const panel = el(root, "section", null, { id: "refResults" });
  const list = el(root, "div", null, { id: "refList" });
  const load = button(root, t("عرض المزيد|Show more"), more);
  let filtered = [],
    shown = 0;
  function more() {
    for (const { b } of filtered.slice(shown, shown + 25)) {
      const row = el(list, "div", null, { className: "rmRow" });
      const label = el(
        row,
        "label",
        [b.title, b.author, b.year].filter(Boolean).join(" · "),
        { className: "smartTitle" },
      );
      const check = el(label, "input", null, {
        type: "checkbox",
        checked: selected.has(b),
      });
      check.onchange = () => {
        if (check.checked) selected.add(b);
        else selected.delete(b);
        refresh();
      };
      button(row, t("فتح الكتاب|Open book"), () => openCopy(b));
    }
    shown += 25;
    load.hidden = shown >= filtered.length;
  }
  function refresh() {
    panel.replaceChildren();
    panel.hidden = !selected.size;
    saveFolderButton.disabled = !selected.size;
    saveFolderButton.textContent =
      t("حفظ|Save") + " · " + folderLabel + " (" + selected.size + ")";
    status.textContent =
      t("بحث|Search") +
      " · " +
      filtered.length +
      " / " +
      books.size +
      " · " +
      t("المراجع|References") +
      " · " +
      selected.size;
    if (!selected.size) return;
    const rows = [...selected];
    const records = () =>
      rows.map((b, i) => ({ ...record(b), id: String(i + 1) }));
    const files = el(panel, "div", null, { className: "rmRow" });
    button(files, "RIS", () => download(risExport(rows), "ris"), "refsRis");
    button(
      files,
      "CSL JSON",
      () => download(JSON.stringify(records(), null, 2), "json"),
      "refsCsl",
    );
    button(
      files,
      "BibTeX",
      async () =>
        download((await import("./exchange.js")).bibtex(records()), "bib"),
      "refsBib",
    );
    const cards = rows.map((b) => ({ ref: b.syncId }));
    const preview = cards.slice(0, 40);
    if (cards.length > preview.length)
      el(panel, "small", t("مراجعة|Review") + " · 40 / " + cards.length);
    const { cites, bibliography } = citations(
      preview,
      books,
      style.selectedIndex,
    );
    const inline = preview.map((c, i) => rows[i].title + " · " + cites.get(c));
    const heading = t("قائمة المراجع|Bibliography");
    button(
      files,
      "Word",
      () =>
        download(
          documentFile([
            [heading + " · " + style.value, 36],
            ...(cards.length > 40
              ? citations(cards, books, style.selectedIndex, false).bibliography
              : bibliography
            ).map((v) => [v]),
          ]),
          "docx",
        ),
      "refsDoc",
    );
    const detail = el(panel, "details");
    el(detail, "summary", t("الاستشهادات|Citations"));
    el(detail, "pre", inline.join("\n"), { dir: "auto" });
    el(panel, "strong", heading + " · " + style.value);
    el(panel, "pre", bibliography.join("\n\n"), { dir: "auto" });
  }
  function filter() {
    const q = catalogKey(query.value);
    filtered = entries.filter(
      (e) => (!type.value || type.value === e.type) && e.key.includes(q),
    );
    list.replaceChildren();
    shown = 0;
    more();
    refresh();
  }
  button(
    bar,
    t("تحديد الكل|Select all"),
    () => {
      for (const { b } of filtered) selected.add(b);
      filter();
    },
    "refsAll",
  );
  button(bar, t("إلغاء التحديد|Clear selection"), () => {
    selected.clear();
    filter();
  });
  query.oninput = type.onchange = filter;
  style.onchange = refresh;
  filter();
}
