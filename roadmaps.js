import { exportURL } from "./file-urls.js";
import { list, addPlan, update } from "./roadmap-store.js";
import { enabled } from "./sync-options.js";
import { catalogKey } from "./script-search.js";
import "./roadmaps.css";

// Roadmaps reference stable copy IDs. No writes or migrations in the library DB.
const heading = "مسارات القراءة|Reading roadmaps";
const kinds = [
  "القراءة|Reading",
  "مقال|Article",
  "بحث علمي|Research paper",
  "كتاب|Book",
];
const local = "على هذا الجهاز فقط|On this device only";
const entry = (ref) => ({
  ref,
  done: false,
  locator: "",
  note: "",
  section: "",
});
function create(library, name, kind = 0, topic = "", items = []) {
  return {
    library,
    name,
    kind,
    topic,
    items,
    id: crypto.randomUUID(),
    version: 1,
  };
}
function el(parent, tag, text, props = {}) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  Object.assign(node, props);
  parent.append(node);
  return node;
}
function controls(t, fail) {
  function button(parent, text, fn, id) {
    const btn = el(parent, "button", text, { type: "button", id: id || "" });
    btn.onclick = async () => {
      btn.disabled = true;
      try {
        await fn();
      } catch {
        fail();
      } finally {
        btn.disabled = false;
      }
    };
    return btn;
  }
  function input(parent, label, value = "", tag = "input") {
    const box = el(parent, "label", t(label));
    const field = el(box, tag, null, { value, dir: "auto" });
    if (tag === "input")
      field.onkeydown = (e) => {
        if (e.key === "Enter") e.preventDefault();
      };
    return field;
  }
  return { button, input };
}
export function linkRoadmap({ book, library, t, fail }) {
  const root = document.createElement("details");
  root.id = "linkRoadmap";
  root.className = "more";
  document.querySelector("#scanner").before(root);
  el(root, "summary", "+ " + t(heading));
  const { button, input } = controls(t, fail);
  root.ontoggle = async () => {
    if (!root.open) return;
    const body = document.createElement("div");
    root.querySelector("div")?.remove();
    root.append(body);
    try {
      const plans = await list(library);
      el(
        body,
        "small",
        t(
          enabled("roadmaps")
            ? "مسارات القراءة والملاحظات · إضافة نسخ فقط|Reading roadmaps and notes · add copies only"
            : local,
        ),
      );
      const pick = input(body, heading, "", "select");
      pick.setAttribute("aria-label", t(heading));
      el(pick, "option", "+ " + t("جديد|New"), { value: "" });
      for (const plan of plans)
        el(pick, "option", plan.name, {
          value: plan.id,
          disabled: plan.items.some((i) => i.ref === book.syncId),
        });
      const name = input(body, "الاسم|Name", book.title);
      pick.onchange = () => (name.parentNode.hidden = !!pick.value);
      const status = el(body, "p", "", { role: "status" });
      button(
        body,
        t("إضافة|Add"),
        async () => {
          const plan = plans.find((p) => p.id === pick.value);
          const item = entry(book.syncId);
          if (plan) await update(plan, (p) => p.items.push(item));
          else {
            if (!name.value.trim()) return name.focus();
            await addPlan(create(library, name.value.trim(), 0, "", [item]));
          }
          body.replaceChildren(status);
          status.textContent = "✓ " + (plan?.name || name.value.trim());
        },
        "attachRoadmap",
      );
    } catch {
      fail();
    }
  };
}
function download(text, ext) {
  const a = document.createElement("a");
  const url = exportURL(text, ext);
  try {
    a.href = url;
    a.download = "Riwaq." + ext;
    a.click();
  } finally {
    // Allow the browser to start the download before releasing the handle.
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  }
}
const fields = ["title", "author", "series", "contents", "publisher", "isbn"];
function indexBooks(books) {
  return books.map((book) => ({
    book,
    keys: fields.map((field) => catalogKey(book[field])),
  }));
}
function rank(index, query, selected) {
  const words = [
    ...new Set(
      catalogKey(query)
        .split(/[^\p{L}\p{N}\p{M}]+/u)
        .filter(Boolean),
    ),
  ];
  const results = [];
  for (const { book, keys } of index) {
    if (selected.has(book.syncId)) continue;
    let score = 0;
    const hits = new Set();
    for (const word of words) {
      const i = keys.findIndex((k) => k.includes(word));
      if (i >= 0) {
        hits.add(i);
        score += i === 0 ? 3 : 1;
      }
    }
    if (score || !words.length) results.push({ book, score, hits });
  }
  return results.sort((a, b) => b.score - a.score);
}
export function roadmaps({
  panel,
  t,
  current,
  openCopy,
  library,
  label,
  menu,
  fail,
}) {
  const { button, input } = controls(t, fail);
  const books = new Map(
    current()
      .filter((b) => b.syncId)
      .map((b) => [b.syncId, b]),
  );
  const index = indexBooks([...books.values()]);
  const describe = (b) =>
    [b.title, b.author, b.year, b.edition, b.location]
      .filter(Boolean)
      .join(" · ");
  const row = (parent) => el(parent, "div", null, { className: "rmRow" });
  function start() {
    panel(heading, '<div id="rm"></div>');
    const root = document.querySelector("#rm");
    el(
      root,
      "small",
      label +
        " · " +
        t(
          enabled("roadmaps")
            ? "مسارات القراءة والملاحظات · إضافة نسخ فقط|Reading roadmaps and notes · add copies only"
            : local,
        ),
    );
    return root;
  }
  const progress = (p) =>
    "\u2066" +
    p.items.filter((i) => i.done).length +
    " / " +
    p.items.length +
    "\u2069";
  async function home() {
    const root = start();
    button(
      root,
      t("خريطة قراءة ذكية|Smart reading map"),
      async () => {
        const { smartMap } = await import("./smart-map.js");
        smartMap({
          root: start(),
          el,
          t,
          button,
          input,
          home,
          books,
          create,
          entry,
          library,
          show,
          openCopy,
          update,
        });
      },
      "smartMap",
    );
    button(
      root,
      t("إدارة المراجع|Reference manager"),
      async () => {
        const { manager } = await import("./reference-manager.js");
        const folders = (await list(library)).filter((p) => p.folder);
        manager({
          folders,
          show,
          async saveFolder(name, refs) {
            const folder = {
              ...create(library, name, 2, "", refs.map(entry)),
              folder: true,
            };
            await addPlan(folder);
            show(folder);
          },
          root: start(),
          el,
          t,
          button,
          input,
          home,
          books,
          download,
          openCopy,
        });
      },
      "refManager",
    );
    button(root, "＋ " + t("جديد|New"), () => setup(), "newRoadmap");
    button(
      root,
      t("نسخة مشفّرة للمسارات|Encrypted roadmap backup"),
      async () => {
        const { backup } = await import("./planning.js");
        backup({ root: start(), t, el, button, input, home });
      },
      "rmBackup",
    );
    button(
      root,
      t("المسودة|Draft") +
        " · " +
        t("الباحث العلمي الشخصي|Personal research assistant"),
      async () => {
        const { drafts } = await import("./scholar.js");
        await drafts({
          root: start(),
          start,
          t,
          el,
          button,
          input,
          books,
          library,
          home,
          fail,
        });
      },
      "scDrafts",
    );
    const plans = await list(library);
    for (const plan of plans)
      button(
        root,
        [
          plan.name,
          plan.folder
            ? t("مجموعة مراجع|Reference collection")
            : t(kinds[plan.kind]),
          progress(plan),
        ].join(" · "),
        () => show(plan),
      ).className = "rmPlan";
    button(root, t("المزيد|More"), menu);
  }
  function setup(plan, copy = false) {
    const root = start();
    const name = input(root, "الاسم|Name", plan?.name || "");
    name.id = "rmName";
    const kind = input(root, "النوع|Type", "", "select");
    kind.id = "rmKind";
    kinds.forEach((s, i) => el(kind, "option", t(s), { value: i }));
    kind.selectedIndex = copy ? 1 : plan?.kind || 0;
    const topic = input(root, "الموضوع|Topic", plan?.topic);
    topic.id = "rmTopic";
    button(
      root,
      t("حفظ|Save"),
      async () => {
        if (!name.value.trim()) return name.focus();
        const args = [
          name.value.trim(),
          kind.selectedIndex,
          topic.value.trim(),
        ];
        if (!plan || copy) {
          const next = create(
            library,
            ...args,
            plan?.items.map((i) => ({ ...i, done: false })),
          );
          if (plan?.folder) next.folder = true;
          await addPlan(next);
          show(next);
        } else
          show(
            await update(plan, (p) => {
              [p.name, p.kind, p.topic] = args;
            }),
          );
      },
      "saveRoadmap",
    );
    button(root, t("إلغاء|Cancel"), () => (plan ? show(plan) : home()));
    if (plan && !copy)
      button(
        root,
        t("حذف|Delete"),
        async () => {
          if (
            confirm(
              t(heading) + " · " + plan.name + " — " + t("حذف|Delete") + "؟",
            )
          ) {
            await update(plan);
            await home();
          }
        },
        "deleteRoadmap",
      );
  }
  function show(plan, focus, filter = plan.topic) {
    const root = start();
    const { items, topic } = plan;
    const header = el(root, "section", null, { id: "rmHeader" });
    const nav = row(header);
    button(nav, t(heading), home);
    button(nav, t("تعديل|Edit"), () => setup(plan), "rmEdit");
    button(
      nav,
      t("إنشاء نسخة|Create a copy"),
      () => setup(plan, true),
      "rmCopy",
    );
    button(
      nav,
      t("تخطيط ذكي|Smart planning"),
      async () => {
        const { planner } = await import("./planning.js");
        planner({
          root: start(),
          t,
          el,
          button,
          input,
          books,
          plan,
          entry,
          show,
          download,
        });
      },
      "rmSmart",
    );
    for (const workspace of [true, false])
      button(
        nav,
        workspace
          ? t("مساحة البحث|Research workspace")
          : t("الباحث العلمي الشخصي|Personal research assistant"),
        async () => {
          const { scholar } = await import("./scholar.js");
          await scholar({
            workspace,
            root: start(),
            t,
            el,
            button,
            input,
            books,
            plan,
            show,
            fail,
          });
        },
        workspace ? "rmWorkspace" : "rmScholar",
      );
    el(header, "h3", plan.name, { dir: "auto" });
    el(header, "small", t(kinds[plan.kind]) + " · " + topic);
    el(header, "strong", t("التقدم|Progress") + " " + progress(plan));
    el(header, "progress", null, {
      max: items.length || 1,
      value: items.filter((i) => i.done).length,
    }).setAttribute("aria-label", t("التقدم|Progress"));
    if (items.length)
      button(
        header,
        t("خريطة القراءة|Reading map"),
        async () => {
          const { readingMap } = await import("./reading-map.js");
          readingMap({
            root: start(),
            t,
            el,
            button,
            input,
            plan,
            books,
            update,
            show,
            openCopy,
          });
        },
        "rmMap",
      );
    const next = items.find((i) => !i.done && books.has(i.ref));
    if (next)
      button(
        header,
        t("التالي|Next") + " · " + books.get(next.ref).title,
        () => openCopy(books.get(next.ref)),
        "rmNext",
      );
    if (items.length) {
      const exports = row(header);
      button(
        exports,
        "TXT · " + t("ملاحظات|Notes"),
        async () => {
          const { citation } = await import("./research.js");
          download(
            [
              plan.name,
              topic,
              ...items.map((item, i) =>
                [
                  String(i + 1) +
                    ". " +
                    (item.done ? "[x] " : "[ ] ") +
                    item.section,
                  books.has(item.ref)
                    ? citation(books.get(item.ref), item.locator)
                    : t("غير متاح|Unavailable"),
                  item.note,
                ].join("\n"),
              ),
            ].join("\n\n"),
            "txt",
          );
        },
        "rmText",
      );
      const available = items.filter((i) => books.has(i.ref));
      if (available.length)
        button(
          exports,
          "BibTeX",
          async () => {
            const { bibtex } = await import("./exchange.js");
            const { record } = await import("./scholar-citations.js");
            download(
              bibtex(available.map(({ ref }) => record(books.get(ref)))),
              "bib",
            );
          },
          "rmBib",
        );
      if (available.length)
        button(
          exports,
          "CSL JSON",
          async () => {
            const { record } = await import("./scholar-citations.js");
            download(
              JSON.stringify(
                available.map(({ ref }, i) => ({
                  ...record(books.get(ref)),
                  id: String(i + 1),
                })),
                null,
                2,
              ),
              "json",
            );
          },
          "rmCsl",
        );
      if (available.length)
        button(
          exports,
          t("تصدير المراجع RIS|Export references RIS") +
            " (" +
            available.length +
            ")",
          async () => {
            const { risExport } = await import("./critical-engine.js");
            download(
              risExport(
                available.map((i) => books.get(i.ref)),
                available.map((i) => i.locator),
              ),
              "ris",
            );
          },
          "rmRis",
        );
    }
    const picker = el(root, "details", null, {
      open: !items.length,
      id: "rmPicker",
    });
    el(picker, "summary", "＋ " + t("المكتبة الحالية|Current library"));
    const query = input(picker, "بحث|Search", filter);
    query.type = "search";
    const matches = el(picker, "div");
    const selected = new Set(items.map((i) => i.ref));
    function search() {
      matches.replaceChildren();
      const results = rank(index, query.value, selected);
      el(matches, "small", String(results.length), { role: "status" });
      let shown = 0;
      function more() {
        for (const { book, hits } of results.slice(shown, shown + 15)) {
          const labels = [
            "العنوان|Title",
            "المؤلف|Author",
            "السلسلة|Series",
            "المحتويات|Contents",
            "الناشر|Publisher",
            "الرقم الدولي|ISBN",
          ];
          const card = el(matches, "div", null, { className: "rmMatch" });
          el(card, "span", describe(book), { dir: "auto" });
          if (hits.size)
            el(card, "small", [...hits].map((i) => t(labels[i])).join(" · "));
          button(card, "＋ " + t("إضافة|Add"), async () => {
            const saved = await update(plan, (p) =>
              p.items.push(entry(book.syncId)),
            );
            show(saved, "rmPicker", query.value);
          }).setAttribute("aria-label", t("إضافة|Add") + " " + book.title);
        }
        shown += 15;
        if (shown < results.length) {
          const btn = button(matches, t("عرض المزيد|Show more"), () => {
            btn.remove();
            more();
          });
        }
      }
      more();
    }
    query.oninput = search;
    picker.ontoggle = () => {
      if (picker.open) search();
    };
    if (!items.length) search();
    function renderList(limit = 20) {
      root.querySelector("#rmList")?.remove();
      const list = el(root, "div", null, { id: "rmList" });
      items.slice(0, limit).forEach((item, i) => {
        const book = books.get(item.ref);
        const box = el(list, "section", null, {
          className: "rmItem",
          id: "step" + i,
          tabIndex: -1,
        });
        el(
          box,
          "strong",
          i + 1 + ". " + (book ? describe(book) : t("غير متاح|Unavailable")),
        );
        if (item.section) el(box, "small", item.section);
        const bar = row(box);
        const change = async (fn, j = i) =>
          show(await update(plan, (p) => fn(p.items)), "step" + j);
        const done = el(bar, "label", t("تم|Done"));
        const check = el(done, "input", null, {
          type: "checkbox",
          checked: item.done,
        });
        check.onchange = () =>
          change((a) => (a[i].done = check.checked)).catch(() => {
            check.checked = item.done;
            fail();
          });
        if (book) button(bar, t("فتح الكتاب|Open book"), () => openCopy(book));
        for (const d of [-1, 1]) {
          const j = i + d;
          const move = button(bar, d < 0 ? "↑" : "↓", () =>
            change((a) => a.splice(j, 0, ...a.splice(i, 1)), j),
          );
          move.disabled = !items[j];
          move.setAttribute(
            "aria-label",
            t(d < 0 ? "تحريك لأعلى|Move up" : "تحريك لأسفل|Move down"),
          );
        }
        button(bar, t("إزالة|Remove"), () => {
          if (confirm(t("إزالة|Remove") + " · " + (book?.title || i + 1) + "?"))
            return change(
              (a) => a.splice(i, 1),
              Math.max(0, Math.min(i, items.length - 2)),
            );
        });
        const note = el(box, "details");
        el(note, "summary", t("ملاحظات|Notes") + " · " + t("الصفحة|Page"));
        const section = input(note, "الفصل|Chapter", item.section);
        const locator = input(note, "الصفحة|Page", item.locator);
        const text = input(note, "ملاحظات|Notes", item.note, "textarea");
        button(note, t("حفظ|Save"), () =>
          change((a) =>
            Object.assign(a[i], {
              section: section.value,
              locator: locator.value,
              note: text.value,
            }),
          ),
        );
      });
      if (limit < items.length)
        button(list, t("عرض المزيد|Show more"), () => renderList(limit + 20));
    }
    renderList(
      focus?.startsWith("step") ? Math.max(20, Number(focus.slice(4)) + 1) : 20,
    );
    if (focus === "rmPicker") {
      picker.open = true;
      query.focus();
    } else if (focus) document.getElementById(focus)?.focus();
  }
  return home();
}
