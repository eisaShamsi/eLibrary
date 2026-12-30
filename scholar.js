import { desk, navigatorPanel, organize } from "./research-workspace.js";
import { liveDraft, insertSource } from "./manuscript.js";
import { reader } from "./paper-reader.js";
import { vault } from "./project-vault.js";
import Dexie from "dexie";
import { cached } from "./research.js";
import { propose } from "./planning-engine.js";
import { catalogKey } from "./script-search.js";
import "./scholar.css";

// Writing drafts and excerpts never enter the roadmap or its sync snapshot.
const db = new Dexie("riwaq-writing");
db.version(1).stores({ drafts: "[library+id]" });
const assistant = "الباحث العلمي الشخصي|Personal research assistant",
  matrix = "مصفوفة الأدلة|Evidence matrix",
  idea = "الفكرة|Claim",
  source = "المصدر|Source",
  section = "المبحث|Section",
  chapter = "الفصل|Chapter",
  quote = "اقتباس|Quotation",
  note = "ملاحظات|Notes",
  draft = "المسودة|Draft",
  verify = "راجعت الأصل|Checked against original",
  save = "حفظ|Save",
  review = "مراجعة|Review",
  unavailable = "غير متاح|Unavailable",
  stance = ["سياق|Context", "يؤيد|Supports", "يعارض|Challenges"],
  strength = [
    "بحاجة إلى دليل|Needs evidence",
    "مصدر واحد|Single source",
    "مصادر متعددة|Multiple sources",
  ];
const styles = ["APA 7", "Chicago 18 · Author–Date", "MLA 9", "IEEE", "Nature"];
function initial(plan, books, t) {
  const chapters = [];
  for (const item of plan.items) {
    const title = item.section || plan.topic || plan.name;
    let ch = chapters.find((c) => c.title === title);
    if (!ch) {
      ch = { title, sections: [] };
      chapters.push(ch);
    }
    const book = books.get(item.ref);
    ch.sections.push({
      title: book?.title || t(unavailable),
      text: "",
      cards: [
        {
          ref: item.ref,
          locator: item.locator,
          quote: "",
          note: item.note,
          position: 0,
          checked: false,
        },
      ],
    });
  }
  if (!chapters.length)
    for (const step of [
      "مدخل|Introduction",
      "تطبيقات|Applications",
      "دراسات متخصصة|Specialist studies",
    ])
      chapters.push({
        title: t(step) + " — " + (plan.topic || plan.name),
        sections: [{ title: plan.topic || plan.name, text: "", cards: [] }],
      });
  return {
    id: plan.id,
    library: plan.library,
    revision: 0,
    chapters,
    style: 0,
  };
}
function analyse(s, books) {
  const verified = s.cards.filter(
    (c) =>
      c.checked &&
      c.quote.trim() &&
      c.locator.trim() &&
      books.has(c.ref) &&
      (!c.hash ||
        (c.pdf && !books.get(c.ref).digital?.hash) ||
        books.get(c.ref).digital?.hash === c.hash),
  );
  const distinct = (list) =>
    new Set(
      list.map((c) => {
        const b = books.get(c.ref);
        return catalogKey(b.author || b.work || b.title);
      }),
    ).size;
  const yes = verified.filter((c) => c.position === 1),
    no = verified.filter((c) => c.position === 2);
  return {
    verified,
    level: Math.min(2, distinct([...yes, ...no])),
    yes: distinct(yes),
    no: distinct(no),
  };
}
function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export async function scholar({
  workspace = false,
  root,
  t,
  el,
  button,
  input,
  books,
  plan,
  show,
  fail,
}) {
  const key = [plan.library, plan.id];
  const data = (await db.drafts.get(key)) || initial(plan, books, t);
  if (!root.isConnected) return;
  root.id = "rm";
  root.classList.add("scholar");
  if (workspace) root.classList.add("workspace");
  let active, navigator;
  let ci = 0,
    si = 0,
    dirty = false,
    busy = false;
  data.name = plan.name;
  data.topic = plan.topic;
  const title = el(root, "section", null, { id: "scHead" });
  el(
    title,
    "h3",
    workspace
      ? t("مساحة البحث|Research workspace") + " · " + plan.name
      : t(assistant),
  );
  el(
    title,
    "small",
    (workspace ? "" : plan.name + " · ") +
      t("على هذا الجهاز فقط|On this device only"),
  );
  const bar = el(title, "div", null, { className: "rmRow" });
  const status = el(title, "small", "", { role: "status" });
  const close = () => {
    if (!dirty || confirm(t("تجاهل التغييرات؟|Discard changes?"))) show(plan);
  };
  button(bar, "↩ " + t("مسارات القراءة|Reading roadmaps"), close);
  const dialog = root.closest("dialog");
  const guard = (e) => {
    if (
      root.isConnected &&
      dirty &&
      !confirm(t("تجاهل التغييرات؟|Discard changes?"))
    ) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  };
  const beforeLeave = (e) => {
    if (dirty || busy) {
      e.preventDefault();
      e.returnValue = true;
    }
  };
  window.addEventListener("beforeunload", beforeLeave);
  const x = dialog.querySelector("#close");
  x.addEventListener("click", guard, true);
  dialog.addEventListener("cancel", guard);
  function detach() {
    x.removeEventListener("click", guard, true);
    dialog.removeEventListener("cancel", guard);
    dialog.removeEventListener("close", detach);
    observer.disconnect();
    window.removeEventListener("beforeunload", beforeLeave);
  }
  dialog.addEventListener("close", detach);
  const observer = new MutationObserver(() => {
    if (!root.isConnected) {
      detach();
      observer.disconnect();
    }
  });
  observer.observe(dialog, { childList: true });
  function changed() {
    updatePaper();
    navigator?.refresh();
    markDirty();
  }
  function markDirty() {
    dirty = true;
    status.textContent = "● " + t(draft);
    report.replaceChildren();
  }
  button(
    bar,
    t(save),
    async () => {
      if (busy) return;
      busy = true;
      const copy = structuredClone(data);
      dirty = false;
      try {
        await db.transaction("rw", db.drafts, async () => {
          const old = await db.drafts.get(key);
          if ((old?.revision || 0) !== copy.revision) throw Error("Stale");
          copy.revision = crypto.randomUUID();
          await db.drafts.put(copy);
        });
        data.revision = copy.revision;
        if (!dirty) status.textContent = "✓ " + t(save);
      } catch {
        dirty = true;
        fail();
      } finally {
        busy = false;
      }
    },
    "scSave",
  );
  button(bar, t(matrix), () => renderReport(false), "scMatrix");
  button(
    bar,
    t("المراجعة النقدية|Critical review"),
    async () => {
      const { critical } = await import("./critical.js");
      const jump = (i, j, k) => {
        ci = i;
        si = j;
        active = data.chapters[i].sections[j].cards[k];
        render();
        const node = area.querySelectorAll(".scCard")[k] || area;
        node.scrollIntoView({ block: "center" });
        node.querySelector("textarea")?.focus({ preventScroll: true });
      };
      await critical({
        root,
        report,
        data,
        books,
        t,
        el,
        input,
        button,
        stance,
        markDirty,
        analyse,
        edited: () => {
          dirty = true;
          status.textContent = "● " + t(draft);
        },
        download,
        jump,
        add: (i, j, card) => {
          const cards = data.chapters[i].sections[j].cards;
          cards.push(card);
          changed();
          jump(i, j, cards.length - 1);
        },
      });
    },
    "scCritical",
  );
  vault({
    root: title,
    t,
    el,
    button,
    input,
    db,
    library: plan.library,
    data,
    download,
  });
  button(bar, "Word ↓", () => renderReport(true), "scWord");
  if (workspace)
    navigator = navigatorPanel({
      read: cached,
      add(card) {
        const section = data.chapters[ci].sections[si];
        const index = section.cards.findIndex(
          (c) =>
            c.ref === card.ref &&
            c.page === card.page &&
            c.quote === card.quote,
        );
        navigator.close();
        if (index < 0) {
          section.cards.push(card);
          markDirty();
        }
        active = index < 0 ? card : section.cards[index];
        render();
        updatePaper();
        area.querySelector(".scCard:not([hidden]) textarea")?.focus();
      },
      stage(rows) {
        const field = area.querySelector("#scText");
        if (
          !confirm(
            t("خلاصة البحث|Research brief") +
              " → " +
              t(draft) +
              " · " +
              rows.length +
              "?",
          )
        )
          return;
        navigator.close();
        field.setSelectionRange(field.value.length, field.value.length);
        for (const row of rows) {
          const at = field.value.length;
          field.setRangeText((at ? "\n" : "") + row.text + " ", at, at, "end");
          insertSource(field, row.card);
        }
        updatePaper(true);
      },
      markDirty,
      analyse,
      current: () => data.chapters[ci].sections[si],
      root,
      data,
      books,
      t,
      el,
      button,
      go({ i, j, k, offset }) {
        const section = data.chapters[i].sections[j];
        if (ci !== i || si !== j) {
          ci = i;
          si = j;
          active = section.cards[k];
          render();
        } else if (k != null) {
          const picker = area.querySelector("#wsPick");
          picker.selectedIndex = k;
          picker.onchange();
        }
        navigator.close();
        const node =
          offset != null
            ? area.querySelector("#scText")
            : area.querySelector(".scCard:not([hidden]) textarea");
        if (node) {
          node.focus();
          if (offset != null) node.setSelectionRange(offset, offset);
          node.scrollIntoView({ block: "center" });
        }
      },
    });
  const area = el(root, "div", null, { id: "scArea" }),
    report = el(root, "div", null, { id: "scReport" });
  const row = (p) => el(p, "div", null, { className: "rmRow" });
  const updatePaper = liveDraft({
    root: title,
    navigator,
    el,
    button,
    t,
    books,
    data,
    download,
  });
  function text(p, label, obj, k, tag = "input") {
    const field = input(p, label, obj[k], tag);
    field.oninput = () => {
      obj[k] = field.value;
      changed();
    };
    return field;
  }
  function select(p, label, labels, idx, fn) {
    const field = input(p, label, "", "select");
    labels.forEach((v, i) => el(field, "option", v, { value: i }));
    field.selectedIndex = idx;
    field.onchange = () => fn(field.selectedIndex);
    return field;
  }
  function structure(parent, label, arr, i, set, blank) {
    const nav = row(parent);
    select(
      nav,
      label,
      arr.map((a, j) => j + 1 + ". " + a.title),
      i,
      (j) => {
        set(j);
        render();
      },
    );
    button(nav, "＋ " + t(label), () => {
      arr.push(blank());
      set(arr.length - 1);
      changed();
      render();
    });
    for (const d of [-1, 1]) {
      const move = button(nav, d < 0 ? "↑" : "↓", () => {
        arr.splice(i + d, 0, ...arr.splice(i, 1));
        set(i + d);
        changed();
        render();
      });
      move.disabled = !arr[i + d];
      move.setAttribute(
        "aria-label",
        t(d < 0 ? "تحريك لأعلى|Move up" : "تحريك لأسفل|Move down") +
          " · " +
          t(label),
      );
    }
    if (arr.length > 1)
      button(nav, t("إزالة|Remove"), () => {
        if (confirm(t("إزالة|Remove") + " · " + arr[i].title + "?")) {
          arr.splice(i, 1);
          set(0);
          changed();
          render();
        }
      });
    const f = text(
      parent,
      label === chapter ? "العنوان|Title" : idea,
      arr[i],
      "title",
    );
    f.oninput = () => {
      arr[i].title = f.value;
      if (label === section) {
        for (const card of arr[i].cards) card.checked = false;
        for (const check of area.querySelectorAll(
          ".scCard input[type=checkbox]",
        ))
          check.checked = false;
      }
      nav.querySelector("select").options[i].textContent =
        i + 1 + ". " + f.value;
      changed();
    };
  }
  const empty = () => ({ title: "", text: "", cards: [] });
  function render() {
    area.replaceChildren();
    const outline = el(area, "section", null, { id: "scOutline" });
    structure(
      outline,
      chapter,
      data.chapters,
      ci,
      (i) => {
        ci = i;
        si = 0;
      },
      () => ({ title: "", sections: [empty()] }),
    );
    const ch = data.chapters[ci];
    structure(outline, section, ch.sections, si, (i) => (si = i), empty);
    const s = ch.sections[si];
    const editor = text(outline, draft, s, "text", "textarea");
    editor.id = "scText";
    const search = el(area, "section", null, { id: "scSearch" });
    const q = input(search, "بحث|Search", plan.topic || s.title);
    const actions = row(search);
    const manual = () => ({
      ref: "",
      locator: "",
      quote: "",
      note: "",
      position: 0,
      checked: false,
    });
    function add(card) {
      s.cards.push(card);
      active = card;
      changed();
      render();
      area
        .querySelector(".scCard:last-child")
        .scrollIntoView({ block: "center" });
    }
    button(actions, "＋ " + t(source), () => add(manual()), "scAdd");
    const results = el(search, "div");
    button(actions,t("التظليل والإشارات|Highlights and bookmarks"),async()=>{
      const {projectMarks}=await import("./reading-marks.js");
      const rows=await projectMarks(books);
      if(!search.isConnected)return;
      results.replaceChildren();
      if(!rows.length)el(results,"p",t("لا نتائج|No results"));
      for(const {b,r} of rows){
        const item=el(results,"div");
        el(item,"strong",b.title+" · "+r.page);
        el(item,"blockquote",r.quote,{dir:"auto"});
        if(r.note)el(item,"p",r.note,{dir:"auto"});
        button(item,"＋ "+t(source),()=>add({
          ...manual(),ref:b.syncId,locator:String(r.page),page:r.page,
          quote:r.quote,note:r.note,hash:b.digital.hash,pdf:b.digital.format==="PDF"
        }));
      }
    },"importHighlights");
    button(
      actions,
      t("بحث|Search"),
      async () => {
        if (!q.value.trim()) return q.focus();
        const alive = () => search.isConnected && dialog.open;
        results.replaceChildren();
        const state = el(results, "small", "…", { role: "status" });
        const found = await propose(
          q.value,
          books,
          cached,
          alive,
          (n) => (state.textContent = n + " / " + books.size),
        );
        if (!found || !alive()) return;
        state.textContent =
          t("مفهرس|Indexed") + " " + found.indexed + " · " + found.hits.length;
        let cursor = 0;
        function more() {
          for (const h of found.hits.slice(cursor, cursor + 10)) {
            const line = el(results, "section");
            el(line, "strong", h.b.title);
            el(
              line,
              "small",
              h.page
                ? (h.b.digital.format === "PDF"
                    ? t("الصفحة|Page")
                    : t(section)) +
                    " " +
                    h.page +
                    (h.ocr ? " · OCR" : "")
                : t("بيانات البطاقة|Catalog data"),
            );
            el(line, "blockquote", h.snippet, { dir: "auto" });
            button(line, "＋ " + t(source), () =>
              add({
                ...manual(),
                ref: h.b.syncId,
                ...(h.page
                  ? {
                      locator: String(h.page),
                      hash: h.b.digital.hash,
                      page: h.page,
                      quote: h.snippet,
                      ocr: h.ocr,
                    }
                  : {}),
              }),
            );
          }
          cursor += 10;
          if (cursor < found.hits.length) {
            const btn = button(results, t("عرض المزيد|Show more"), () => {
              btn.remove();
              more();
            });
          }
        }
        more();
      },
      "scFind",
    );
    for (const c of s.cards) {
      const box = el(area, "section", null, { className: "scCard" });
      const book = books.get(c.ref);
      el(
        box,
        "strong",
        book
          ? [book.title, book.author].filter(Boolean).join(" · ")
          : t(unavailable),
      );
      if (book)
        button(box, t("إدراج استشهاد|Insert citation"), () => {
          insertSource(editor, c);
          updatePaper(true);
        }).className = "insertCite";
      const picker = input(
        box,
        "البحث بالعنوان أو المؤلف أو الرقم الدولي|Search by title, author or ISBN",
      );
      const choices = el(box, "div");
      picker.oninput = () => {
        choices.replaceChildren();
        const phrase = catalogKey(picker.value);
        if (!phrase) return;
        let count = 0;
        for (const b of books.values()) {
          if (
            !catalogKey([b.title, b.author, b.isbn].join(" ")).includes(phrase)
          )
            continue;
          button(
            choices,
            [b.title, b.author, b.year].filter(Boolean).join(" · "),
            () => {
              if (
                c.ref &&
                c.ref !== b.syncId &&
                (c.quote || c.locator) &&
                !confirm(t("تجاهل التغييرات؟|Discard changes?"))
              )
                return;
              if (c.ref !== b.syncId) {
                Object.assign(c, manual(), { ref: b.syncId, note: c.note });
                delete c.pdf;
                delete c.hash;
                delete c.page;
                delete c.ocr;
                changed();
              }
              render();
            },
          );
          if (++count === 12) break;
        }
      };
      if (c.hash && !c.pdf) {
        const full = el(box, "div");
        button(
          box,
          t("الأصل|Original") + " · " + c.page + (c.ocr ? " OCR" : ""),
          async () => {
            const row =
              book?.digital?.hash === c.hash && (await cached(book.digital));
            full.textContent = row?.sections?.[c.page - 1] || t(unavailable);
          },
        );
      }
      const locator = text(
        box,
        c.hash && !c.pdf && book?.digital?.format !== "PDF"
          ? "القسم|Section"
          : "الصفحة|Page",
        c,
        "locator",
      );
      const excerpt = text(box, quote, c, "quote", "textarea");
      if (book && (!book.digital?.hash || book.digital.format === "PDF"))
        reader({
          box,
          el,
          input,
          button,
          t,
          card: c,
          book,
          locator,
          quote: excerpt,
          changed,
        });
      text(box, note, c, "note", "textarea");
      select(
        box,
        "الاتفاق والاختلاف|Agreements and differences",
        stance.map(t),
        c.position,
        (i) => {
          c.position = i;
          changed();
        },
      );
      const checked = el(el(box, "label", t(verify)), "input", null, {
        type: "checkbox",
        checked: c.checked,
      });
      const reset = () => {
        checked.checked = c.checked = false;
      };
      locator.addEventListener("input", reset);
      excerpt.addEventListener("input", reset);
      checked.onchange = () => {
        c.checked = checked.checked;
        changed();
      };
      if (workspace) organize({ box, card: c, input, el, button, changed, t });
      button(box, t("إزالة|Remove"), () => {
        if (confirm(t("إزالة|Remove") + "?")) {
          s.cards.splice(s.cards.indexOf(c), 1);
          changed();
          render();
        }
      });
    }
    if (workspace)
      desk({
        area,
        el,
        button,
        input,
        t,
        s,
        books,
        active,
        choose: (c) => (active = c),
      });
    navigator?.refresh();
  }
  select(title, "المراجع|References", styles, data.style, (i) => {
    data.style = i;
    changed();
  });
  el(title, "small", "citeproc-js © Frank Bennett · CSL CC BY-SA 3.0");
  render();
  async function renderReport(word) {
    const { citations, documentFile } = await import("./scholar-citations.js");
    const cards = data.chapters.flatMap((ch) =>
      ch.sections.flatMap((s) => s.cards),
    );
    const { cites, bibliography } = citations(cards, books, data.style);
    const lines = [[plan.name, 38], [plan.topic], [styles[data.style]]];
    report.replaceChildren();
    for (const [i, ch] of data.chapters.entries()) {
      const panel = el(report, "section");
      const name = i + 1 + ". " + ch.title;
      el(panel, "h3", name);
      lines.push([name, 32]);
      for (const [j, s] of ch.sections.entries()) {
        const group = el(panel, "div", null, { className: "scGroup" });
        const sub = i + 1 + "." + (j + 1) + " " + s.title;
        el(group, "strong", sub);
        lines.push([sub, 28], [s.text]);
        const stats = analyse(s, books);
        const summary = [
          t(strength[stats.level]),
          t(stance[1]) + " " + stats.yes,
          t(stance[2]) + " " + stats.no,
          t(verify) + " " + stats.verified.length + " / " + s.cards.length,
        ].join(" · ");
        el(group, "small", summary);
        lines.push([summary]);
        const sides = [1, 2].map((position) => [
          ...new Set(
            stats.verified
              .filter((c) => c.position === position)
              .map((c) => books.get(c.ref).author || books.get(c.ref).title),
          ),
        ]);
        if (
          sides.some((side) => side.length > 1) ||
          sides.every((side) => side.length)
        ) {
          const relation =
            t("الاتفاق والاختلاف|Agreements and differences") +
            " · " +
            sides
              .map((side, k) =>
                side.length
                  ? t(stance[k + 1]) + " [" + side.join("، ") + "]"
                  : "",
              )
              .filter(Boolean)
              .join(" ↔ ");
          el(group, "p", relation);
          lines.push([relation]);
        }
        for (const c of s.cards) {
          const b = books.get(c.ref);
          const evidence = [
            stats.verified.includes(c) ? "✓" : t(review),
            t(stance[c.position]),
            b?.title || t(unavailable),
            c.locator,
            c.ocr ? "OCR" : "",
            cites.get(c),
          ]
            .filter(Boolean)
            .join(" · ");
          el(group, "p", evidence);
          lines.push([evidence]);
          if (c.quote) {
            el(group, "blockquote", c.quote, { dir: "auto" });
            lines.push(["«" + c.quote + "»"]);
          }
          if (c.note) lines.push([t(note) + " — " + c.note]);
        }
      }
    }
    const end = el(report, "section");
    el(end, "h3", t("المراجع|References"));
    lines.push([t("المراجع|References"), 32]);
    for (const line of bibliography) {
      el(end, "p", line, { dir: "auto" });
      lines.push([line]);
    }
    if (word) download(documentFile(lines), "Riwaq-research.docx");
    else report.scrollIntoView({ block: "start" });
  }
}

export async function drafts(opts) {
  const { root, start, t, button, el, library, home } = opts;
  button(root, "↩ " + t("مسارات القراءة|Reading roadmaps"), home);
  vault({ ...opts, db });
  const rows = await db.drafts
    .where("[library+id]")
    .between([library, Dexie.minKey], [library, Dexie.maxKey])
    .toArray();
  el(root, "strong", t(draft) + " · " + rows.length);
  for (const saved of rows) {
    const line = el(root, "div", null, { className: "rmRow" });
    button(line, saved.name, () =>
      scholar({
        ...opts,
        root: start(),
        plan: {
          library,
          id: saved.id,
          name: saved.name,
          topic: saved.topic,
          items: [],
        },
        show: home,
      }),
    );
    button(line, t("حذف|Delete"), async () => {
      if (!confirm(t("حذف|Delete") + " · " + saved.name + "?")) return;
      await db.transaction("rw", db.drafts, async () => {
        const key = [library, saved.id];
        if ((await db.drafts.get(key))?.revision !== saved.revision)
          throw Error("Stale");
        await db.drafts.delete(key);
      });
      await home();
    });
  }
}
