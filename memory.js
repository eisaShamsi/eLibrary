import "./memory.css";
import { search, network, schedule, extract } from "./memory-core.js";
import {
  notes,
  addNote,
  deleteNote,
  cards,
  saveCard,
  deleteCard,
  prepare,
} from "./memory-store.js";
import { libraryMarks } from "./reading-marks.js";
import { visibleQuotes } from "./quotation-store.js";
import { bookLibrary } from "./title.js";
import { localDay } from "./reading-life.js";
import { countText } from "./regional.js";
import { catalogKey } from "./script-search.js";

function el(host, tag, value, cls) {
  const n = document.createElement(tag);
  if (value != null) n.textContent = value;
  if (cls) n.className = cls;
  host.append(n);
  return n;
}
export function notebook({
  t,
  id,
  library,
  collection,
  openPanel,
  openCopy,
  connection,
}) {
  openPanel(
    t("دفتر المعرفة|Knowledge notebook"),
    '<section id="memory"></section>',
  );
  const root = document.querySelector("#memory"),
    dialog = root.closest("dialog");
  const active = () => root.isConnected && dialog.open;
  const warn = () => {
    if (active()) msg.textContent = t("تعذّر الحفظ|Save failed");
  };
  function btn(host, title, run, key) {
    const b = el(host, "button", title);
    b.type = "button";
    if (key) b.id = key;
    b.onclick = async () => {
      b.disabled = true;
      try {
        await run();
      } catch {
        warn();
      } finally {
        b.disabled = false;
      }
    };
    return b;
  }
  const tabs = el(root, "div", null, "memTabs"),
    bar = el(root, "div", null, "memBar");
  const msg = el(root, "div");
  msg.setAttribute("role", "status");
  const body = el(root, "div");
  body.id = "memBody";
  const names = [
    t("ملاحظات|Notes"),
    t("خريطة الأفكار|Idea map"),
    t("ملخص موثّق|Cited digest"),
    t("مراجعة متباعدة|Spaced review"),
    t("مزامنة مشفّرة|Encrypted sync"),
  ];
  let tab = 0,
    entries = [],
    generation = 0;
  const input = el(bar, "input");
  input.type = "search";
  input.placeholder = t("بحث|Search");
  input.setAttribute("aria-label", input.placeholder);
  input.dir = "auto";
  input.maxLength = 200;
  function check(label, on) {
    const line = el(bar, "label"),
      box = el(line, "input");
    box.type = "checkbox";
    box.checked = on;
    line.append(label);
    return box;
  }
  const semantic = check(
    t("بحث دلالي بمفاهيم مترابطة|Semantic search with related concepts"),
    true,
  );
  const all = check(t("كل مكتباتي|All libraries"), false);
  if (id === "demo") all.parentElement.hidden = true;
  const lib = (b) => (id === "demo" ? id : bookLibrary(b));
  const bookId = (b, i) => String(b.syncId || b.id || i);
  const pool = collection.filter((b) => lib(b) === id);
  async function load() {
    const token = ++generation;
    const books = all.checked ? collection : pool;
    const ids = new Set([id, ...books.map(lib)]);
    const data = [];
    const byHash = new Map(),
      byId = new Map();
    for (const [i, b] of books.entries()) {
      const bookKey = lib(b) + ":" + bookId(b, i);
      const base = {
        b,
        title: b.title,
        author: b.author,
        bookKey,
        ref: library(lib(b)),
      };
      byId.set(bookKey, base);
      if (b.digital?.hash) byHash.set(lib(b) + ":" + b.digital.hash, base);
      if (b.notes?.trim?.()) data.push({ ...base, note: b.notes });
    }
    for (const k of ids) {
      for (const n of (await notes(k)).sort((a, b) => a.created - b.created))
        data.push({
          ...(byId.get(k + ":" + n.book) || {
            title: n.title,
            author: n.author,
            bookKey: k + ":" + n.book,
            ref: library(k),
          }),
          note: n.note,
          uid: n.uid,
        });
      if (k === "demo") continue;
      for (const m of await libraryMarks(k)) {
        const base = byHash.get(m.source);
        if (!base) continue;
        data.push({
          ...base,
          quote: m.quote,
          note: m.note,
          ref:
            base.ref +
            " · " +
            t("الصفحة|Page") +
            " " +
            m.page +
            (m.quote ? "" : " · " + t("إشارة مرجعية|Bookmark")),
        });
      }
    }
    if (id !== "demo") {
      const duplicateName = collection.some(
        (b) => lib(b) !== id && library(lib(b)) === library(id),
      );
      for (const q of await visibleQuotes()) {
        if (!all.checked && (q.library !== library(id) || duplicateName))
          continue;
        const title = q.fields?.TI || q.reference;
        data.push({
          title,
          author: q.fields?.AU,
          ref: [q.reference, q.library].filter(Boolean).join(" · "),
          quote: q.quote,
          bookKey: "q:" + title,
        });
      }
    }
    if (token !== generation || !active()) return;
    entries = data.reverse();
    render();
  }
  function source(host, r) {
    const line = el(host, "div", null, "memSource");
    if (r.b) btn(line, r.title, () => openCopy(r.b)).dir = "auto";
    else el(line, "strong", r.title).dir = "auto";
    el(line, "small", [r.author, r.ref].filter(Boolean).join(" · ")).dir =
      "auto";
  }
  function cardEditor(host, r) {
    const form = el(host, "div", null, "memEdit");
    const prompt = el(form, "input");
    prompt.placeholder = t("سؤال المراجعة|Review question");
    prompt.maxLength = 500;
    prompt.dir = "auto";
    prompt.setAttribute("aria-label", prompt.placeholder);
    const answer = el(form, "textarea");
    answer.value = [r.quote, r.note].filter(Boolean).join("\n");
    answer.dir = "auto";
    answer.maxLength = 10000;
    answer.setAttribute("aria-label", t("إظهار الإجابة|Show answer"));
    btn(
      form,
      t("حفظ|Save"),
      async () => {
        if (!prompt.value.trim()) return prompt.focus();
        if (!answer.value.trim()) return answer.focus();
        await saveCard({
          library: id,
          uid: crypto.randomUUID(),
          prompt: prompt.value.trim(),
          answer: answer.value,
          title: r.title,
          author: r.author,
          ref: r.ref,
          due: localDay(),
          step: 0,
        });
        form.replaceChildren();
        el(form, "small", "✓ " + t("حُفظ محليًا|Saved locally"));
      },
      "memSaveCard",
    );
    prompt.focus();
  }
  function list(host, rows, digest = false) {
    if (!rows.length) {
      el(host, "p", t("لا نتائج|No results"));
      return;
    }
    let index = 0;
    function more() {
      const end = Math.min(rows.length, index + 20);
      for (; index < end; index++) {
        const r = rows[index],
          item = el(host, "section", null, "memItem");
        if (digest) {
          const cite = el(item, "strong", "[" + countText(index + 1) + "]");
          cite.dir = "ltr";
          const summary = extract(r.quote || r.note, input.value);
          el(item, "p", summary + (summary ? "" : "—")).dir = "auto";
          el(item, "small", t(r.quote ? "اقتباس|Quotation" : "ملاحظات|Notes"));
        } else {
          if (r.quote) el(item, "blockquote", r.quote).dir = "auto";
          if (r.note) el(item, "p", r.note).dir = "auto";
        }
        source(item, r);
        if (digest) {
          const full = el(item, "details");
          el(full, "summary", t("المصدر|Source"));
          el(full, "p", [r.quote, r.note].filter(Boolean).join("\n")).dir =
            "auto";
        } else {
          const actions = el(item, "div", null, "memActions");
          if (!all.checked && (r.quote || r.note))
            btn(actions, "＋ " + names[3], () => {
              if (!item.querySelector(".memEdit")) cardEditor(item, r);
            });
          if (r.uid)
            btn(actions, t("حذف|Delete"), async () => {
              if (confirm(t("حذف|Delete") + "?")) {
                await deleteNote(r.uid);
                await load();
              }
            });
        }
      }
      if (index < rows.length) {
        const next = btn(host, t("عرض المزيد|Show more"), () => {
          next.remove();
          more();
        });
      }
    }
    more();
  }
  function compose() {
    const form = el(body, "details", null, "memEdit");
    el(form, "summary", "＋ " + t("ملاحظات|Notes"));
    const find = el(form, "input");
    find.placeholder = t("بحث|Search");
    find.setAttribute("aria-label", find.placeholder);
    find.dir = "auto";
    const select = el(form, "select");
    select.setAttribute("aria-label", t("كتاب|Book"));
    let choices = [];
    function filter() {
      const key = catalogKey(find.value);
      choices = pool
        .map((b, i) => ({ b, i }))
        .filter(({ b }) =>
          catalogKey([b.title, b.author, b.isbn].join(" ")).includes(key),
        )
        .slice(0, 100);
      select.replaceChildren();
      for (const { b } of choices)
        el(
          select,
          "option",
          [b.title, b.author, b.year, b.location].filter(Boolean).join(" · "),
        ).dir = "auto";
    }
    find.oninput = filter;
    filter();
    const area = el(form, "textarea");
    area.dir = "auto";
    area.maxLength = 10000;
    area.setAttribute("aria-label", names[0]);
    btn(
      form,
      t("حفظ|Save"),
      async () => {
        if (!area.value.trim()) return area.focus();
        if (select.selectedIndex < 0) return find.focus();
        const { b, i } = choices[select.selectedIndex];
        await addNote({
          library: id,
          book: bookId(b, i),
          title: String(b.title || ""),
          author: String(b.author || ""),
          note: area.value.trim(),
        });
        input.value = "";
        await load();
      },
      "memSave",
    );
  }
  function graph(rows) {
    const groups = network(rows);
    if (!groups.length) {
      list(body, []);
      return;
    }
    const select = el(body, "select");
    select.setAttribute("aria-label", names[1]);
    for (const [i, g] of groups.entries()) {
      const option = el(
        select,
        "option",
        g.name + " · " + countText(g.books.size),
      );
      option.value = i;
      option.dir = "auto";
    }
    const canvas = el(body, "div", null, "memMap"),
      links = el(body, "div");
    function show() {
      const g = groups[select.selectedIndex];
      canvas.replaceChildren();
      links.replaceChildren();
      const center = el(canvas, "strong", g.name);
      center.dir = "auto";
      const branch = el(canvas, "div", null, "memBranches");
      const unique = new Map(g.items.map((r) => [r.bookKey, r]));
      const showAll = () => {
        links.replaceChildren();
        list(links, g.items);
      };
      for (const [k, r] of [...unique].slice(0, 12)) {
        const node = btn(branch, r.title, () => {
          for (const child of branch.children)
            child.setAttribute("aria-pressed", String(child === node));
          links.replaceChildren();
          list(
            links,
            g.items.filter((row) => row.bookKey === k),
          );
        });
        node.dir = "auto";
      }
      btn(canvas, t("الكل|All") + " · " + countText(g.items.length), () => {
        for (const child of branch.children)
          child.removeAttribute("aria-pressed");
        showAll();
      });
      showAll();
    }
    select.onchange = show;
    show();
  }
  async function review() {
    const token = generation;
    const deck = (await cards(id)).sort((a, b) => a.due.localeCompare(b.due));
    if (!active() || token !== generation || tab !== 3) return;
    const due = deck.filter((r) => r.due <= localDay());
    el(
      body,
      "p",
      t("اليوم|Today") +
        " · " +
        countText(due.length) +
        " / " +
        countText(deck.length),
    );
    if (!deck.length) {
      el(body, "p", names[0] + " → ＋ " + names[3]);
      return;
    }
    const item = el(body, "section", null, "memItem"),
      r = deck[0];
    el(item, "h3", r.prompt).dir = "auto";
    if (!due.length) el(item, "bdi", r.due);
    const reveal = btn(
      item,
      t("إظهار الإجابة|Show answer"),
      () => {
        reveal.remove();
        el(item, "p", r.answer).dir = "auto";
        source(item, r);
        const actions = el(item, "div", null, "memActions");
        if (due.length)
          for (const yes of [false, true])
            btn(
              actions,
              t(yes ? "تذكّرت|Recalled" : "أعد المحاولة|Try again"),
              async () => {
                await saveCard(schedule(r, yes));
                render();
              },
            );
        btn(actions, t("حذف|Delete"), async () => {
          if (confirm(t("حذف|Delete") + "?")) {
            await deleteCard(r.uid);
            render();
          }
        });
      },
      "memReveal",
    );
  }
  function sync() {
    const info = el(body, "section", null, "memItem");
    el(info, "strong", library(id));
    el(
      info,
      "p",
      t(
        "دمج بالإضافة فقط. قد تعود العناصر المحذوفة.|Additive merge. Deleted items may return.",
      ),
    );
    el(
      info,
      "p",
      [
        names[0],
        t("التظليل والإشارات|Highlights and bookmarks"),
        t("جلسات|Sessions"),
      ].join(" · "),
    );
    const password = el(info, "input");
    password.type = "password";
    password.autocomplete = "new-password";
    password.placeholder = t(
      "كلمة مرور من 12 محرفاً على الأقل|Password of at least 12 characters",
    );
    password.setAttribute("aria-label", password.placeholder);
    const preview = el(info, "div");
    const reset = () => preview.replaceChildren();
    password.oninput = reset;
    dialog.addEventListener(
      "close",
      () => {
        password.value = "";
        reset();
      },
      { once: true },
    );
    btn(
      info,
      t("معاينة النسخة|Preview backup"),
      async () => {
        reset();
        msg.textContent = "";
        if (password.value.length < 12) return password.focus();
        const client = connection(),
          token = generation;
        if (!client || id === "demo") {
          msg.textContent =
            t("ملفات القراءة|Reading files") +
            " · " +
            t("غير متاح|Unavailable");
          return;
        }
        const live = () =>
          active() &&
          token === generation &&
          client === connection() &&
          preview.isConnected;
        password.disabled = true;
        try {
          const plan = await prepare(id, client, password.value, live);
          if (!live()) return;
          el(preview, "p", client.user || client.path);
          for (const [label, k] of [
            [names[0], "notes"],
            [t("التظليل والإشارات|Highlights and bookmarks"), "marks"],
            [t("جلسات|Sessions"), "sessions"],
          ]) {
            el(
              preview,
              "p",
              label +
                " · " +
                plan.local[k].length +
                " + " +
                plan.other[k].length +
                " → " +
                plan.merged[k].length,
            );
          }
          btn(
            preview,
            t("مزامنة الآن|Sync now"),
            async () => {
              if (!live() || !confirm(names[4] + " · " + library(id) + "?"))
                return;
              reset();
              password.disabled = true;
              const trigger = info.querySelector("#memPreview");
              trigger.disabled = true;
              try {
                await plan.apply();
              } finally {
                password.disabled = false;
                trigger.disabled = false;
              }
              password.value = "";
              msg.textContent = "✓ " + t("تم الحفظ|Saved");
              await load();
            },
            "memSync",
          );
        } finally {
          password.disabled = false;
        }
      },
      "memPreview",
    );
  }
  function render() {
    body.replaceChildren();
    bar.hidden = tab >= 3;
    for (const [i, b] of [...tabs.children].entries())
      b.setAttribute("aria-pressed", String(i === tab));
    if (tab === 4) return sync();
    if (tab === 3) return review().catch(warn);
    const matches = search(entries, input.value.trim(), semantic.checked);
    if (tab === 0) {
      if (!all.checked && pool.length) compose();
      list(body, matches);
    }
    if (tab === 1) graph(matches);
    if (tab === 2)
      list(
        body,
        matches.filter((r) => r.note || r.quote),
        true,
      );
  }
  if (id === "demo") names.pop();
  names.forEach((name, i) =>
    btn(
      tabs,
      name,
      () => {
        tab = i;
        msg.textContent = "";
        render();
      },
      "memTab" + i,
    ),
  );
  input.oninput = semantic.onchange = render;
  all.onchange = () => load().catch(warn);
  return load().catch(warn);
}
