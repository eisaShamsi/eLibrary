import { insertSource } from "./manuscript.js";

const stance = ["سياق|Context", "يؤيد|Supports", "يعارض|Challenges"];
const year = (e) =>
  Number(String(e.book?.year || "").match(/[0-9]{4}/)?.[0]) || Infinity;
const title = (e, t) =>
  [
    e.book?.title || t("غير متاح|Unavailable"),
    e.book?.author,
    e.book?.year,
    e.card.locator,
  ]
    .filter(Boolean)
    .join(" · ");

export function comparison({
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
  close,
}) {
  const bar = el(view, "div", null, { className: "rmRow" });
  const tabs = [
    "مصفوفة الأدلة|Evidence matrix",
    "التسلسل الزمني|Timeline",
    "خريطة المفاهيم|Concept map",
    "فجوات محتملة|Possible gaps",
  ];
  state.mode ??= 0;
  tabs.forEach((label, i) => {
    const b = button(
      bar,
      t(label),
      () => {
        state.mode = i;
        draw();
        view.querySelector("#cmp" + i).focus();
      },
      "cmp" + i,
    );
    b.setAttribute("aria-pressed", String(state.mode === i));
  });
  const sections = data.chapters.flatMap((ch) => ch.sections);
  const scope = el(view, "select", null, { id: "cmpScope" });
  scope.setAttribute("aria-label", t("الفكرة|Claim"));
  el(scope, "option", t("كل المصادر|All sources"), { value: "" });
  for (const [i, s] of sections.entries())
    el(scope, "option", i + 1 + " · " + s.title, { value: String(i) });
  if (!sections.includes(state.scope)) state.scope = null;
  scope.value = state.scope ? String(sections.indexOf(state.scope)) : "";
  scope.onchange = () => {
    state.scope = scope.value ? sections[Number(scope.value)] : null;
    draw();
    view.querySelector("#cmpScope").focus();
  };
  const list = entries.filter((e) => !state.scope || e.s === state.scope);
  const grouped = new Map();
  for (const e of list) {
    if (!grouped.has(e.s)) grouped.set(e.s, []);
    grouped.get(e.s).push(e);
  }
  const verified = new Set();
  const stats = new Map();
  for (const s of sections) {
    const a = analyse(s, books);
    if (!state.scope || s === state.scope) stats.set(s, a);
    for (const card of a.verified) verified.add(card);
  }
  const body = el(view, "div", null, { id: "cmpBody" });
  function link(parent, e) {
    const b = button(parent, title(e, t), () => go(e));
    b.dir = "auto";
  }
  if (state.mode >= 2) {
    for (const [s, a] of stats) {
      const group = grouped.get(s) || [];
      const flags = [];
      if (!a.level) flags.push(t("بحاجة إلى دليل|Needs evidence"));
      if (a.level === 1) flags.push(t("مصدر واحد|Single source"));
      if (a.verified.length < group.length)
        flags.push(
          t("مراجعة|Review") + " · " + (group.length - a.verified.length),
        );
      if (state.mode === 3 && !flags.length) continue;
      const node = el(body, "section", null, { className: "cmpTree" });
      const i = data.chapters.findIndex((ch) => ch.sections.includes(s));
      button(node, s.title || data.chapters[i].title, () =>
        go({ i, j: data.chapters[i].sections.indexOf(s), offset: 0 }),
      );
      if (state.mode === 3) {
        el(node, "strong", flags.join(" · "));
        continue;
      }
      const result = [];
      if (a.yes >= 2 || a.no >= 2)
        result.push(t("اتفاق محتمل|Possible agreement"));
      if (a.level >= 2 && a.yes && a.no)
        result.push(t("تعارض محتمل|Possible disagreement"));
      el(node, "b", result.join(" · ") || t("مراجعة|Review"));
      const branches = el(node, "div", null, { className: "cmpBranches" });
      for (const pos of [1, 2, 0, 3]) {
        const matches = group.filter(
          (e) => (verified.has(e.card) ? e.card.position : 3) === pos,
        );
        if (!matches.length) continue;
        const branch = el(branches, "div", null, {
          className: "cmpBranch side" + pos,
        });
        el(
          branch,
          "strong",
          t(stance[pos] || "مراجعة|Review") + " · " + matches.length,
        );
        for (const e of matches) link(branch, e);
      }
    }
  } else {
    if (state.mode === 1) list.sort((a, b) => year(a) - year(b));
    let last;
    for (const e of list) {
      const c = e.card;
      if (state.mode === 1 && last !== year(e)) {
        last = year(e);
        el(
          body,
          "h3",
          last === Infinity ? t("غير متاح|Unavailable") : String(last),
        );
      }
      const row = el(body, "div", null, {
        className: "cmpRow side" + c.position,
      });
      const info = el(row, "div");
      el(info, "b", e.s.title, { dir: "auto" });
      link(info, e);
      for (const [label, txt] of [
        ["اقتباس|Quotation", c.quote],
        ["ملاحظات|Notes", c.note],
      ]) {
        const part = el(row, "div");
        el(part, "strong", t(label));
        el(part, "p", txt || "—", { dir: "auto" });
      }
      const side = el(row, "div");
      el(side, "b", t(stance[c.position]));
      el(
        side,
        "small",
        t(
          verified.has(c)
            ? "راجعت الأصل|Checked against original"
            : "مراجعة|Review",
        ),
      );
      const label = el(
        side,
        "label",
        t("اختيار للمقارنة والمراجع|Select for comparison and references"),
      );
      const check = el(label, "input", null, {
        type: "checkbox",
        className: "cmpCheck",
        checked: state.selected.has(c),
        disabled: !e.book,
      });
      check.onchange = () => {
        if (check.checked) state.selected.add(c);
        else state.selected.delete(c);
        update();
      };
    }
  }
  if (!body.childElementCount) el(body, "p", t("لا نتائج|No results"));
  const compose = el(view, "section", null, { id: "cmpCompose" });
  const selected = el(compose, "div", null, { className: "rmRow" });
  const label = el(
    compose,
    "label",
    t("خلاصة المقارنة|Comparative synthesis") +
      " → " +
      t("المسودة|Draft") +
      " · " +
      current().title,
  );
  const text = el(label, "textarea", null, {
    id: "cmpText",
    dir: "auto",
    value: current().synthesis || "",
  });
  text.oninput = () => {
    current().synthesis = text.value;
    markDirty();
    update();
  };
  const add = button(
    compose,
    t("إدراج استشهاد|Insert citation"),
    () => {
      const field = root.querySelector("#scText");
      let at = field.selectionEnd;
      const token = field.value.lastIndexOf("⟦", at - 1);
      if (
        at > 0 &&
        token >= 0 &&
        at < token + 14 &&
        /^⟦[0-9a-f]{12}⟧/.test(field.value.slice(token))
      )
        at = token + 14;
      field.setRangeText(
        (at ? "\n" : "") + text.value.trim() + " ",
        at,
        at,
        "end",
      );
      const cards = chosen();
      close();
      for (const e of cards) insertSource(field, e.card);
      delete current().synthesis;
      state.selected.clear();
      field.scrollIntoView({ block: "center" });
    },
    "cmpInsert",
  );
  function chosen() {
    return entries.filter((e) => e.book && state.selected.has(e.card));
  }
  function update() {
    selected.replaceChildren();
    const cards = chosen();
    for (const e of cards)
      button(
        selected,
        "× " +
          title(e, t) +
          (verified.has(e.card) ? " ✓" : " · " + t("مراجعة|Review")),
        () => {
          state.selected.delete(e.card);
          draw();
        },
      );
    add.disabled = cards.length < 2 || !text.value.trim();
    add.textContent =
      t("إدراج استشهاد|Insert citation") + " · " + cards.length + " / 2+";
  }
  update();
}
