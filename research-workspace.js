import "./inference.css";
import { reasoning, analysisPanel } from "./inference.js";
import { comparison } from "./comparison.js";
import { review } from "./research-review.js";
import "./research-workspace.css";

const folder = "مجلد|Folder",
  source = "المصدر|Source",
  claim = "الفكرة|Claim",
  missing = "غير متاح|Unavailable";
const colors = ["#ffe49e", "#a8e2cb", "#ffbcb6", "#bfdcff"];
const meanings = [
  "سياق|Context",
  "يؤيد|Supports",
  "يعارض|Challenges",
  "للمراجعة|Review",
];
export function organize({ box, card, input, el, button, changed, t }) {
  const controls = el(box, "div", null, { className: "wsTools" });
  const path = input(controls, folder, card.path || "");
  path.className = "wsPath";
  path.maxLength = 400;
  path.placeholder = t(folder) + " / " + t("مجلد فرعي|Subfolder");
  path.oninput = () => {
    card.path = path.value;
    changed();
  };
  const swatches = el(controls, "div", null, { className: "wsColors" });
  const reader = box.querySelector(".paperReader");
  function paint() {
    const active = card.tint || 0;
    for (const [i, b] of [...swatches.children].entries())
      b.setAttribute("aria-pressed", String(i === active));
    for (const node of [reader, box])
      node?.style.setProperty("--tint", colors[active]);
  }
  colors.forEach((color, i) => {
    const b = button(swatches, t(meanings[i]), () => {
      card.tint = i;
      paint();
      changed();
    });
    b.style.setProperty("--dot", color);
  });
  box.querySelector("strong").after(controls);
  paint();
}
export function desk({ area, el, button, input, t, s, books, active, choose }) {
  const boxes = [...area.querySelectorAll(".scCard")];
  const paper = el(area, "section", null, { id: "wsReader" });
  el(paper, "h3", t(source));
  const pick = input(paper, "المراجع|References", "", "select");
  pick.id = "wsPick";
  const empty = el(paper, "p", t("غير متاح|Unavailable") + " · PDF");
  const readers = boxes.map((box, i) => {
    const card = s.cards[i];
    el(
      pick,
      "option",
      i + 1 + " · " + (books.get(card.ref)?.title || t("غير متاح|Unavailable")),
      { value: i },
    );
    const view = box.querySelector(".paperReader");
    if (view) {
      view.querySelector("summary").append(" · " + pick.options[i].textContent);
      view.querySelector(":scope > button")?.addEventListener(
        "click",
        () => {
          if (i !== pick.selectedIndex) {
            pair.value = String(pick.selectedIndex);
            display(i);
          }
        },
        true,
      );
      paper.append(view);
    }
    return view;
  });
  const notes = el(area, "section", null, { id: "wsNotes" });
  el(notes, "h3", t("ملاحظات|Notes"));
  for (const box of boxes) notes.append(box);
  if (!boxes.length)
    button(notes, "＋ " + t(source), () =>
      area.querySelector("#scAdd").click(),
    );
  const pair = input(paper, "قراءة متوازية|Parallel reading", "", "select");
  pair.id = "wsParallel";
  pair.parentElement.hidden = readers.filter(Boolean).length < 2;
  el(pair, "option", "—", { value: "" });
  readers.forEach((r, n) => {
    if (r)
      el(pair, "option", pick.options[n].textContent, { value: String(n) });
  });
  const panes = el(paper, "div", null, { className: "wsPanes" });
  for (const r of readers) if (r) panes.append(r);
  pair.onchange = () => display(pick.selectedIndex);
  function display(i) {
    for (const option of pair.options)
      option.disabled = option.value === String(i);
    if (pair.value === String(i) || !readers[i]) pair.value = "";
    area.classList.toggle("wsDual", !!pair.value);
    pair.disabled = !readers[i];
    pick.selectedIndex = i;
    choose(s.cards[i]);
    boxes.forEach((box, n) => (box.hidden = n !== i));
    readers.forEach((r, n) => {
      if (r) {
        r.hidden = n !== i && String(n) !== pair.value;
        r.style.order = n === i ? "0" : "1";
        if (!r.hidden) r.open = true;
      }
    });
    empty.hidden = !!readers[i];
  }
  pick.onchange = () => display(pick.selectedIndex);
  display(Math.max(0, s.cards.indexOf(active)));
  const outline = area.querySelector("#scOutline");
  outline.prepend(
    el(document.createDocumentFragment(), "h3", t("المسودة|Draft")),
  );
}
export function navigatorPanel({
  read,
  add,
  stage,
  markDirty,
  analyse,
  current,
  root,
  data,
  books,
  t,
  el,
  button,
  go,
}) {
  const panel = el(root, "section", null, { id: "wsPanel" });
  const nav = el(panel, "div", null, { className: "rmRow" });
  const view = el(panel, "div", null, { id: "wsView" });
  let mode = -1;
  const state = { selected: new Set() };
  const tabs = [
    folder,
    "خريطة المفاهيم|Concept map",
    "مراجعة الاستشهادات|Citation review",
    "مقارنة الأدلة|Compare evidence",
    reasoning,
  ];
  const buttons = tabs.map((label, i) =>
    button(
      nav,
      t(label),
      () => {
        mode = mode === i ? -1 : i;
        draw();
      },
      "wsTab" + i,
    ),
  );
  function draw() {
    buttons.forEach((b, i) => {
      b.setAttribute("aria-expanded", String(mode === i));
      b.setAttribute("aria-pressed", String(mode === i));
    });
    view.replaceChildren();
    view.hidden = mode < 0;
    if (mode < 0) return;
    const { entries, problems } = review(data, books, t);
    if (mode === 4)
      return analysisPanel({
        view,
        entries,
        books,
        current,
        analyse,
        t,
        button,
        el,
        go,
        read,
        add,
        stage,
      });
    if (mode === 3)
      return comparison({
        view,
        root,
        state,
        entries,
        data,
        books,
        markDirty,
        analyse,
        current,
        t,
        el,
        button,
        go,
        draw,
        close: () => {
          mode = -1;
          draw();
        },
      });
    if (mode === 2) {
      el(
        view,
        "small",
        t("مراجعة|Review") +
          " · " +
          problems.length +
          " · " +
          t("راجعت الأصل|Checked against original") +
          " " +
          entries.filter((x) => x.card.checked).length +
          " / " +
          entries.length,
      );
      for (const p of problems) {
        const b = button(view, "", () => go(p));
        b.className = "wsIssue";
        el(b, "b", p.label);
        el(b, "span", p.text, { dir: "auto" });
      }
      return;
    }
    if (!entries.length) el(view, "small", t("لا نتائج|No results"));
    if (mode === 0) {
      const nodes = new Map([["", view]]);
      for (const e of entries) {
        let key = "",
          parent = view;
        for (const name of (e.card.path || "")
          .split("/")
          .map((x) => x.trim())
          .filter(Boolean)) {
          key += "/" + name;
          if (!nodes.has(key)) {
            const dir = el(parent, "details", null, { open: true });
            el(dir, "summary", name, { dir: "auto" });
            nodes.set(key, dir);
          }
          parent = nodes.get(key);
        }
        button(parent, e.book?.title || t(missing), () => go(e));
      }
      return;
    }
    const header = el(view, "div", null, { className: "wsLink wsHeader" });
    for (const text of [claim, "اقتباس|Quotation", source])
      el(header, "b", t(text));
    for (const e of entries) {
      const line = el(view, "div", null, { className: "wsLink" });
      line.style.setProperty("--tint", colors[e.card.tint || 0]);
      const a = button(line, e.s.title || e.ch.title, () =>
        go({ ...e, offset: 0 }),
      );
      a.title = e.ch.title;
      const mid = button(line, "", () => go(e));
      el(mid, "b", t(meanings[e.card.tint || 0]));
      el(mid, "span", e.card.quote || e.card.note || "—", { dir: "auto" });
      button(
        line,
        [e.book?.title || t(missing), e.card.locator]
          .filter(Boolean)
          .join(" · "),
        () => go(e),
      );
    }
  }
  draw();
  return {
    openAudit: () => {
      mode = 2;
      draw();
    },
    close: () => {
      mode = -1;
      draw();
    },
    refresh: () => {
      if (mode >= 0) draw();
    },
  };
}
