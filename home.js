import { illustration } from "./home-art.js";
import "./home.css";
import { countText } from "./regional.js";
import { section } from "./copy-medium.js";

const layoutKey = (mode) => "riwaq.home.v1." + mode;
const homeTools = [
  "everywhere",
  "discover",
  "publicDirectory",
  "fair",
  "moreDesk",
];
const welcomeKey = "riwaq.welcome.v1";
const symbols = {
  standard: "M4 4h4v16H4zM10 4h4v16h-4zM16 5l4-1 3 15-4 1z",
  junior: "M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z",
  research: "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6M7 9h6M7 12h4",
  student: "M2 8l10-5 10 5-10 5zM6 11v6q6 5 12 0v-6M22 8v9",
  curator: "M3 3h18v18H3zM3 12h18M7 6v4m4-4v4m4-4 2 4M8 16h8",
  simple: "M3 5q5-2 9 2 4-4 9-2v14q-5-2-9 2-4-4-9-2zM12 7v14",
  senior:
    "M2 14l2-9h3m15 9-2-9h-3M10 15a4 4 0 1 1-8 0 4 4 0 1 1 8 0m12 0a4 4 0 1 1-8 0 4 4 0 1 1 8 0M10 14q2-2 4 0",
};
const mark = (m) =>
  '<svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  symbols[m] +
  '"/></svg>';
const fixed = (mode, i) => mode === "junior" && i === 0;
function readLayout(mode, labels) {
  const order = labels.map((_, i) => i);
  try {
    const saved = JSON.parse(localStorage.getItem(layoutKey(mode)));
    if (
      Array.isArray(saved?.order) &&
      saved.order.length === order.length &&
      order.every((i) => saved.order.includes(i)) &&
      Array.isArray(saved.hidden)
    ) {
      const hidden = order.filter(
        (i) => !fixed(mode, i) && saved.hidden.includes(i),
      );
      if (hidden.length < order.length) return { order: saved.order, hidden };
    }
  } catch {}
  return { order, hidden: [] };
}
export function chooser(panel, t, modes, tasks) {
  const pick = panel.querySelector("#interfaceMode");
  const grid = panel.querySelector("#modeCards");
  const edit = panel.querySelector("#shortcutList");
  const preview = panel.querySelector("#taskPreview");
  const use = panel.querySelector("#useMode");
  let mode, layout;
  for (const [key, [label]] of Object.entries(modes)) {
    const b = document.createElement("button");
    b.type = "button";
    b.dataset.mode = key;
    b.innerHTML = mark(key);
    b.append(t(label));
    b.onclick = () => {
      if (pick.value !== key) {
        pick.value = key;
        pick.onchange();
      }
    };
    grid.append(b);
  }
  function draw() {
    const labels = tasks[mode];
    const active = layout.order.filter((i) => !layout.hidden.includes(i));
    preview.replaceChildren();
    edit.replaceChildren();
    for (const i of active) {
      const chip = document.createElement("span");
      chip.textContent = t(labels[i]);
      preview.append(chip);
    }
    for (const [idx, i] of layout.order.entries()) {
      const row = document.createElement("div"),
        label = document.createElement("label"),
        check = document.createElement("input");
      check.type = "checkbox";
      check.checked = active.includes(i);
      check.disabled = fixed(mode, i) || (check.checked && active.length === 1);
      check.onchange = () => {
        layout.hidden = check.checked
          ? layout.hidden.filter((n) => n !== i)
          : [...layout.hidden, i];
        draw();
        edit.children[idx].querySelector("input").focus();
      };
      label.append(check, t(labels[i]));
      row.append(label);
      for (const step of [-1, 1]) {
        const next = idx + step,
          b = document.createElement("button");
        b.type = "button";
        b.textContent = step < 0 ? "↑" : "↓";
        b.disabled = next < 0 || next >= labels.length;
        b.setAttribute(
          "aria-label",
          t(step < 0 ? "نقل لأعلى|Move up" : "نقل لأسفل|Move down") +
            " · " +
            t(labels[i]),
        );
        b.onclick = () => {
          layout.order.splice(idx, 1);
          layout.order.splice(next, 0, i);
          draw();
          const row = edit.children[next];
          row.querySelectorAll("button")[step < 0 ? 0 : 1].disabled
            ? row.querySelector("button:enabled").focus()
            : row.querySelectorAll("button")[step < 0 ? 0 : 1].focus();
        };
        row.append(b);
      }
      edit.append(row);
    }
    use.disabled =
      localStorage.getItem("riwaq.interface") === mode &&
      JSON.stringify(layout) === JSON.stringify(readLayout(mode, labels));
  }
  panel.querySelector("#shortcutReset").onclick = () => {
    layout = { order: tasks[mode].map((_, i) => i), hidden: [] };
    draw();
  };
  return {
    show(key) {
      mode = key;
      layout = readLayout(mode, tasks[mode]);
      for (const b of grid.children)
        b.setAttribute("aria-pressed", String(b.dataset.mode === mode));
      draw();
    },
    save() {
      localStorage.setItem(layoutKey(mode), JSON.stringify(layout));
      localStorage.setItem(welcomeKey, "1");
    },
  };
}
export function arrangeHome(mode, t, modes, tasks, demo, icon) {
  const $ = (id) => document.querySelector(id);
  const target =
    mode === "standard"
      ? $(".deskNav")
      : mode === "junior"
        ? $(".readingChoices")
        : $("#taskBar");
  const children =
    mode === "standard"
      ? homeTools.map((id) => $("#" + id))
      : [...target.children];
  const icons = {
    student: ["book-marked", "library-big", "book-open"],
    research: ["book-marked", "book-open", "search"],
    curator: ["library-big", "arrow-left-right", "book-check"],
    simple: ["search", "book-open", "book-marked"],
    senior: ["book-open", "search", "library-big"],
  };
  const layout = readLayout(mode, tasks[mode]);
  for (const i of layout.order) {
    const child = children[i];
    if (icons[mode])
      child.insertAdjacentHTML("afterbegin", icon(icons[mode][i]));
    child.classList.toggle("layoutOff", layout.hidden.includes(i));
    target.append(child);
  }
  target.dataset.columns = children.length - layout.hidden.length;
  if (mode === "junior") return;
  const hero = $("main .hero");
  const badge = document.createElement("button");
  badge.id = "homeMode";
  badge.innerHTML = mark(mode);
  badge.append(t(modes[mode][0]));
  badge.setAttribute(
    "aria-label",
    t("مستوى الواجهة|Interface mode") + " · " + t(modes[mode][0]),
  );
  const choose = () => {
    $("#settings").click();
    $("#interfaceMode")?.focus();
  };
  badge.onclick = choose;
  hero.prepend(badge);
  hero.insertAdjacentHTML("afterbegin", illustration(mode));
  if (mode !== "standard") {
    hero.after(target);
    if (["simple", "senior"].includes(mode))
      $(".bar.tools").before($(".deskNav"));
    else $("#researchHost").after($(".deskNav"));
  }
  if (["student", "research", "curator"].includes(mode)) {
    const meter = document.createElement("div");
    meter.id = "deskMeter";
    meter.innerHTML = "<span></span><progress></progress>";
    hero.querySelector("h1").after(meter);
  }
  if (
    demo &&
    mode === "standard" &&
    !localStorage.getItem(welcomeKey) &&
    !localStorage.getItem("riwaq.interface")
  ) {
    const welcome = document.createElement("aside");
    welcome.id = "welcomeHome";
    const open = document.createElement("button");
    open.innerHTML = mark("simple");
    open.append(
      t("مرحبًا بك في رِواق|Welcome to RIWAQ") +
        " · " +
        t("اختر واجهتك|Choose your layout"),
    );
    open.onclick = choose;
    const close = document.createElement("button");
    close.textContent = "×";
    close.setAttribute("aria-label", t("إغلاق|Close"));
    close.onclick = () => {
      localStorage.setItem(welcomeKey, "1");
      welcome.remove();
      badge.focus();
    };
    welcome.append(open, close);
    hero.before(welcome);
  }
}
export function fillMeter(mode, pool, counts, t) {
  const box = document.querySelector("#deskMeter");
  if (!box) return;
  const n =
    mode === "student"
      ? counts[1]
      : mode === "curator"
        ? pool.filter((b) => String(b.location || "").trim()).length
        : pool.filter((b) => section(b) === "digital").length;
  const label = t(
    mode === "student"
      ? "مقروء|Read"
      : mode === "curator"
        ? "مقتنيات محددة الموقع|Items with a location"
        : "المكتبة الرقمية|Digital library",
  );
  const meter = box.querySelector("progress");
  box.firstChild.textContent =
    label + " · " + countText(n) + " / " + countText(pool.length);
  meter.max = pool.length || 1;
  meter.value = n;
  meter.setAttribute("aria-label", box.firstChild.textContent);
}
