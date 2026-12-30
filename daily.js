import { countText } from "./regional.js";

import { localDay, habitPanel, historyRank } from "./reading-life.js";
import { goalButtons } from "./goal-sync.js";
export { localDay };
const limit = 9999999;
const amount = (n) => (Number.isSafeInteger(n) && n >= 0 && n <= limit ? n : 0);
export function progress(state, day) {
  const year = day.slice(0, 4);
  return {
    day,
    year,
    today: state?.day === day ? amount(state.today) : 0,
    before:
      state?.year === year
        ? amount(state.before) + (state.day === day ? 0 : amount(state.today))
        : 0,
    daily: amount(state?.daily),
    annual: amount(state?.annual),
    topic: typeof state?.topic === "string" ? state.topic.slice(0, 80) : "",
  };
}
export function shortlist(pool, topic, normalize, day, score) {
  const term = normalize(topic.trim());
  if (!pool.length) return [];
  const start = Number(day.replaceAll("-", "")) % pool.length;
  const groups = [[], [], []];
  for (let i = 0; i < pool.length; i++) {
    const b = pool[(start + i) % pool.length];
    const status = Number(b.status || 0);
    if (status === 2 && !term) continue;
    if (
      term &&
      ![b.title, b.author, b.subject, b.tags, b.series].some(
        (v) => v && normalize(String(v)).includes(term),
      )
    )
      continue;
    groups[status === 1 ? 0 : status === 2 ? 2 : 1].push(b);
  }
  if (score)
    for (const group of groups) {
      const weights = new Map(group.map((b) => [b, score(b)]));
      group.sort((a, b) => weights.get(b) - weights.get(a));
    }
  return groups.flat().slice(0, 12);
}
function read(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}
export function reward(box, id, t) {
  const key = "riwaq.star.v1." + id;
  const star = document.createElement("button");
  star.id = "dailyStar";
  star.setAttribute("aria-live", "polite");
  star.type = "button";
  const draw = () => {
    const earned = read(key) === localDay();
    star.textContent = (earned ? "🌟 " : "☆ ") + t("قرأت اليوم|I read today");
    star.disabled = earned;
  };
  star.onclick = () => {
    try {
      localStorage.setItem(key, JSON.stringify(localDay()));
      draw();
    } catch {
      star.textContent = t("تعذّر الحفظ|Save failed");
    }
  };
  draw();
  box.before(star);
}
export function mountDaily({
  id,
  t,
  books,
  normalize,
  open,
  esc,
  status,
  connection,
}) {
  const key = "riwaq.daily.v1." + id;
  const host = document.querySelector("#daily");
  const label = t("ماذا أقرأ اليوم؟|What should I read today?");
  const fields = [
    ["topic", t("اهتماماتي|My interests")],
    ["today", t("صفحات قرأتها اليوم|Pages read today")],
    ["daily", t("هدف اليوم بالصفحات|Daily page goal")],
    ["annual", t("هدف السنة بالصفحات|Annual page goal")],
  ];
  const save = t("حفظ|Save");
  const next = t("التالي|Next"),
    prev = t("السابق|Previous");
  let day,
    state,
    index = 0;
  host.innerHTML = `<summary><span>✦ ${label}</span><small></small></summary>
 <div class="readingDesk">
 <div class="dailyList"><div class="dailyNav"><button type="button">${prev}</button><bdi></bdi><button type="button">${next}</button></div>
 <div class="dailyPick" aria-live="polite"></div><div class="dailyMeters"></div></div>
 <form><small>${t("على هذا الجهاز فقط|On this device only")}</small>
 ${fields.map(([k, name]) => `<label>${name}<input name="${k}" dir="auto" autocomplete="off" ${k === "topic" ? 'type="text" maxlength="80"' : 'type="number" min="0" step="1" max="' + (k === "annual" ? limit : 9999) + '"'}></label>`).join("")}
 <button class="primary">${save}</button><span role="status"></span></form></div>`;
  const form = host.querySelector("form"),
    summary = host.querySelector("summary small");
  const [back, forward] = host.querySelectorAll(".dailyNav button");
  const message = form.querySelector("[role=status]");
  function load() {
    day = localDay();
    state = progress(read(key), day);
    for (const [k] of fields) form.elements.namedItem(k).value = state[k] || "";
    index = 0;
    summary.textContent = state.daily
      ? countText(state.today) + " / " + countText(state.daily)
      : "";
  }
  function draw() {
    const pool = books(),
      rows = history();
    const list = shortlist(
      pool,
      state.topic,
      normalize,
      day,
      rows.length ? historyRank(pool, rows, normalize) : null,
    );
    const pick = host.querySelector(".dailyPick");
    const page = host.querySelector(".dailyNav bdi");
    function display() {
      const b = list[index];
      pick.replaceChildren();
      back.disabled = index === 0;
      forward.disabled = index >= list.length - 1;
      page.textContent = b ? index + 1 + " / " + list.length : "—";
      if (!b) {
        pick.textContent = t("لا نتائج|No results");
        return;
      }
      const btn = document.createElement("button");
      btn.type = "button";
      btn.innerHTML = `<span class="dailyJacket" aria-hidden="true">${esc(b.title)}</span><span><small>${esc(t(Number(b.status) === 2 ? "مقروء|Finished" : status[b.status || 0]))}</small><strong dir="auto">${esc(b.title)}</strong><bdi>${esc(b.author)}</bdi></span>`;
      btn.onclick = () => open(b);
      pick.append(btn);
    }
    back.onclick = () => {
      index--;
      display();
    };
    forward.onclick = () => {
      index++;
      display();
    };
    display();
    host.querySelector(".dailyMeters").innerHTML = [
      [t("اليوم|Today"), state.today, state.daily],
      [state.year, state.before + state.today, state.annual],
    ]
      .map(
        ([name, value, goal]) =>
          `<label>${name} · <bdi>${countText(value)}${goal ? " / " + countText(goal) : ""}</bdi> ${t("صفحات|Pages")} ${goal && value >= goal ? "★" : ""}${goal ? `<progress max="${goal}" value="${Math.min(goal, value)}"></progress>` : ""}</label>`,
      )
      .join("");
  }
  function refresh() {
    load();
    message.textContent = "";
    if (host.open) draw();
  }
  // The toggle event can run after typing starts. Read saved values before
  // the summary opens, and only render suggestions in the delayed callback.
  host.querySelector("summary").addEventListener("click", () => {
    if (!host.open) refresh();
  });
  const history = habitPanel(host, id, t, () => {
    index = 0;
    draw();
  });
  if (id !== "demo")
    goalButtons(
      host,
      id,
      t,
      connection,
      () => {
        if (
          !form.checkValidity() ||
          fields.some(
            ([k]) =>
              form.elements.namedItem(k).value !== String(state[k] || ""),
          )
        )
          return null;
        return state;
      },
      (targets) => {
        if (
          day !== localDay() ||
          JSON.stringify(progress(read(key), day)) !== JSON.stringify(state)
        )
          throw Error("changed");
        localStorage.setItem(key, JSON.stringify({ ...state, ...targets }));
        refresh();
      },
    );
  host.ontoggle = () => {
    if (host.open) draw();
  };
  form.onsubmit = (e) => {
    e.preventDefault();
    if (
      day !== localDay() ||
      JSON.stringify(progress(read(key), day)) !== JSON.stringify(state)
    ) {
      refresh();
      message.textContent = t("تعذّر الحفظ|Save failed");
      return;
    }
    const next = { ...state };
    for (const [k] of fields) {
      const v = form.elements.namedItem(k).value.trim();
      next[k] = k === "topic" ? v : Number(v);
    }
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      message.textContent = t("تعذّر الحفظ|Save failed");
      return;
    }
    refresh();
    message.textContent = "✓ " + t("حُفظ محليًا|Saved locally");
  };
  form.oninput = () => (message.textContent = "");

  load();
}
