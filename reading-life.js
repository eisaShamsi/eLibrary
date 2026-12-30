export function localDay(d = new Date()) {
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()]
    .map((n) => String(n).padStart(2, "0"))
    .join("-");
}

const key = (id) => "riwaq.sessions.v1." + id;
export function recentDays(now = new Date()) {
  return Array.from({ length: 28 }, (_, i) =>
    localDay(
      new Date(now.getFullYear(), now.getMonth(), now.getDate() - 27 + i, 12),
    ),
  );
}
export function sessions(id) {
  try {
    const rows = JSON.parse(localStorage.getItem(key(id)));
    if (Array.isArray(rows)) {
      const start = recentDays()[0];
      return rows.filter(
        (r) =>
          r?.day >= start &&
          r.day <= localDay() &&
          Number.isSafeInteger(r.ms) &&
          r.ms > 0 &&
          typeof r.hash === "string",
      );
    }
  } catch {}
  return [];
}
export const duration = (ms) =>
  [
    Math.floor(ms / 3600000),
    Math.floor(ms / 60000) % 60,
    Math.floor(ms / 1000) % 60,
  ]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
export function clock(dialog, id, hash, display, fail) {
  let last = Date.now(),
    active = last,
    total = 0,
    stored = 0,
    paused = false,
    visible = !document.hidden;
  const uid = crypto.randomUUID();
  function tick() {
    const now = Date.now();
    if (visible && !paused)
      total += Math.max(0, Math.min(now, active + 120000) - last);
    last = now;
    display.textContent = duration(total);
  }
  function flush() {
    tick();
    if (total <= stored) return;
    const rows = sessions(id),
      day = localDay();
    let row = rows.find((r) => r.uid === uid && r.day === day);
    if (!row) {
      row = { uid, day, hash, ms: 0 };
      rows.push(row);
    }
    row.ms += total - stored;
    try {
      localStorage.setItem(key(id), JSON.stringify(rows.slice(-3000)));
      stored = total;
    } catch {
      fail();
    }
  }
  function wake() {
    tick();
    active = last;
  }
  function visibility() {
    flush();
    visible = !document.hidden;
    active = last;
  }
  const events = ["pointerdown", "keydown", "scroll", "touchstart"];
  events.forEach((e) => dialog.addEventListener(e, wake, true));
  document.addEventListener("visibilitychange", visibility);
  window.addEventListener("pagehide", flush);
  const counter = setInterval(tick, 1000),
    save = setInterval(flush, 15000);
  dialog.addEventListener(
    "close",
    () => {
      clearInterval(counter);
      clearInterval(save);
      flush();
      document.removeEventListener("visibilitychange", visibility);
      window.removeEventListener("pagehide", flush);
      events.forEach((e) => dialog.removeEventListener(e, wake, true));
    },
    { once: true },
  );
  tick();
  return () => {
    flush();
    paused = !paused;
    active = last;
    return paused;
  };
}
export function historyRank(books, rows, normalize) {
  const minutes = new Map();
  for (const r of rows) minutes.set(r.hash, (minutes.get(r.hash) || 0) + r.ms);
  const weights = new Map();
  const segmenter =
    typeof Intl.Segmenter === "function"
      ? new Intl.Segmenter(undefined, { granularity: "word" })
      : null;
  function features(b) {
    const tokens = new Set();
    for (const x of [
      b.subject,
      b.tags,
      b.series,
      b.author,
      b.title,
      b.contents,
      b.description,
      b.digital?.topic,
    ]) {
      if (!x) continue;
      const text = normalize(String(x).slice(0, 1500));
      if (
        segmenter &&
        /[\p{Script=Han}\p{Script=Thai}\p{Script=Hiragana}\p{Script=Hangul}]/u.test(
          text,
        )
      ) {
        for (const part of segmenter.segment(text))
          if (part.isWordLike) tokens.add(part.segment);
        continue;
      }
      for (const term of text.match(/[\p{L}\p{M}\p{N}]{3,}/gu) || [])
        tokens.add(term);
    }
    return tokens;
  }
  for (const b of books) {
    const time = minutes.get(b.digital?.hash);
    if (!time) continue;
    for (const word of features(b))
      weights.set(word, (weights.get(word) || 0) + Math.log1p(time / 1000));
  }
  if (!weights.size) return;
  return (b) => {
    let score = 0;
    for (const word of features(b)) score += weights.get(word) || 0;
    return score;
  };
}
export function habitPanel(host, id, t, redraw) {
  const panel = document.createElement("details");
  panel.id = "habitPanel";
  const consent = "riwaq.personal.v1." + id;
  panel.innerHTML = `<summary>${t("تقويم القراءة|Reading calendar")}</summary><div class="habitBody"><small>${t("على هذا الجهاز فقط|On this device only")}</small><div class="habitGrid"></div><bdi role="status"></bdi><label><input type="checkbox"> ${t("استخدم سجل القراءة للترشيحات|Use reading history for suggestions")}</label><button type="button">${t("مسح السجل|Clear history")}</button></div>`;
  const grid = panel.querySelector(".habitGrid"),
    label = panel.querySelector("bdi"),
    box = panel.querySelector("input");
  function render() {
    const rows = sessions(id);
    grid.replaceChildren();
    const days = recentDays();
    for (const day of days) {
      const entries = rows.filter((r) => r.day === day);
      const ms = entries.reduce((n, r) => n + r.ms, 0);
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = day.slice(-2);
      btn.dataset.heat = ms >= 1800000 ? 3 : ms >= 600000 ? 2 : ms ? 1 : 0;
      const detail =
        day +
        " · " +
        duration(ms) +
        " · " +
        t("جلسات|Sessions") +
        " " +
        entries.length;
      btn.title = detail;
      btn.setAttribute("aria-label", detail);
      btn.onclick = () => {
        label.textContent = detail;
        for (const b of grid.children)
          b.setAttribute("aria-pressed", String(b === btn));
      };
      grid.append(btn);
    }
    grid.lastChild.click();
  }
  box.checked = localStorage.getItem(consent) === "yes";
  box.onchange = () => {
    localStorage.setItem(consent, box.checked ? "yes" : "no");
    redraw();
  };
  panel.querySelector(".habitBody>button").onclick = () => {
    if (!confirm(t("مسح السجل|Clear history") + "؟")) return;
    localStorage.removeItem(key(id));
    render();
    redraw();
  };
  panel.ontoggle = () => {
    if (panel.open) render();
  };
  host.append(panel);
  return () => (box.checked ? sessions(id) : []);
}

export function mergeSessions(id,incoming){
 const map=new Map();
 for(const row of [...sessions(id),...incoming]){
 const k=row.day+":"+row.uid;
 if(!map.has(k)||map.get(k).ms<row.ms)map.set(k,row);
 }
 const next=[...map.values()];
 if(next.length>3000)throw Error("Session limit");
 localStorage.setItem(key(id),JSON.stringify(next.sort((a,b)=>a.day.localeCompare(b.day))));
}
