import { countText } from "./regional.js";
import "./junior.css";

// A single shelf with four large targets, independent of the grown-up layout.
const cat = `<svg class="readingCat" viewBox="0 0 178 128" aria-hidden="true">
<path fill="#fff" d="M15 86a13 13 0 0 1 1-26 22 22 0 0 1 42-3 15 15 0 1 1 4 29Z"/>
<g stroke="#4c3044" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
<path fill="#ffa950" d="M62 70Q46 58 56 38L58 9Q60 3 82 23Q98 18 114 23Q135 3 137 10L139 41Q150 69 126 79Z"/>
<path stroke="none" fill="#f67f79" d="m63 18 11 9-12 8m69-17-11 9 12 8"/>
<path fill="#fff3ce" stroke="none" d="M62 62Q61 45 82 52L98 58L115 52Q137 46 133 66L94 96Z"/>
<path d="M78 44v4m38-4v4" stroke-width="6"/>
<path d="m94 52 4 3 3-3Zm4 3q-4 9-9 3m9-3q4 9 9 3M56 53l-12-2m12 8-11 3m93-9 12-3m-12 10 12 3" fill="none"/>
<path fill="#31b5ab" d="M32 67q36-8 66 13 32-22 64-13v49q-30-5-64 9-36-13-66-9Z"/>
<path fill="#fcf7dc" d="M38 60Q71 55 98 76q24-21 58-16v48q-31-4-58 12-27-16-60-12Z"/>
<path d="M98 77v42M55 80l23 5m-23 5 23 5m39-11 20-4m-20 14 15-3" stroke="#d29a59"/>
<ellipse fill="#ffb858" cx="35" cy="88" rx="10" ry="13"/><ellipse fill="#ffb858" cx="160" cy="88" rx="10" ry="13"/>
</g><path fill="#ffb12c" d="m23 9 4 10 10 4-10 4-4 10-4-10-10-4 10-4Z"/></svg>`;
const icons = [
  '<path fill="#ff8c87" d="M5 8h10v28H5z"/><path fill="#57dfbb" d="M16 4h10v32H16z"/><path fill="#ffe079" d="m26 10 8-2 6 26-8 2z"/><path d="M8 14h4m7 15h4"/>',
  '<path fill="#fff9ed" d="M3 8q10-3 18 4 9-7 18-4v26q-10-3-18 3-10-6-18-3Z"/><path d="M21 12v24m-12-20 6 2m12 0 6-2m-24 7 6 2m12 0 6-2"/>',
  '<path d="M6 23V19a15 15 0 1 1 30 0v4" fill="none" stroke-width="4"/><rect fill="#ffc562" x="2" y="19" width="11" height="17" rx="5"/><rect fill="#ffc562" x="29" y="19" width="11" height="17" rx="5"/>',
];
export function juniorHeader(t) {
  return `<div class="juniorWelcome">${cat}<strong>${t("اختر كتاباً|Choose a book")}</strong><button id="storyStar" type="button" aria-label="${t("اختر لي كتابًا|Pick a book for me")}"><span aria-hidden="true">★</span></button></div>
 <div class="readingChoices">${[
   ["", "كتبي|My books"],
   ["digital", "أقرأ|Read"],
   ["audio", "أستمع|Listen"],
 ]
   .map(
     ([key, label], i) =>
       `<button data-choice="${key}"><svg viewBox="0 0 42 42" aria-hidden="true" stroke="#273057" stroke-linecap="round" stroke-linejoin="round" stroke-width="2.5">${icons[i]}</svg>${t(label)}</button>`,
   )
   .join("")}</div>`;
}
export function youngShelf(el, rows, t, open, safeCover) {
  const surprise = document.getElementById("storyStar");
  surprise.disabled = !rows.length;
  surprise.title = surprise.getAttribute("aria-label");
  surprise.onclick = () => {
    if (rows.length) open(rows[Math.floor(Math.random() * rows.length)]);
  };
  let start = 0;
  function draw() {
    el.replaceChildren();
    const size = 4;
    const visible = rows.slice(start, start + size);
    if (!visible.length) {
      const msg = document.createElement("p");
      msg.className = "juniorEmpty";
      msg.textContent = t("لا كتب هنا بعد|No books here yet");
      el.append(msg);
      const all = document.querySelector('[data-choice=""]');
      if (all?.getAttribute("aria-pressed") === "false") {
        const back = document.createElement("button");
        back.className = "juniorEmpty";
        back.textContent = t("عودة إلى كتبي|Back to my books");
        back.onclick = () => {
          all.click();
          all.focus();
        };
        el.append(back);
      }
      return;
    }
    for (const [i, b] of visible.entries()) {
      const button = document.createElement("button");
      button.className = "card juniorBook";
      button.dataset.book = b.id || 0;
      button.setAttribute(
        "aria-label",
        [b.title, b.author].filter(Boolean).join(" · "),
      );
      button.innerHTML = `<span class="jacket"><span aria-hidden="true">${["☀", "★", "☁", "☾"][i]}</span></span><strong dir="auto"></strong>`;
      button.querySelector("strong").textContent = b.title;
      if (safeCover(b.cover)) {
        const img = new Image();
        img.alt = "";
        img.referrerPolicy = "no-referrer";
        img.onerror = () => img.remove();
        img.src = b.cover;
        button.firstChild.append(img);
      }
      button.onclick = () => open(b);
      el.append(button);
    }
    if (rows.length <= size) return;
    const pager = document.createElement("div");
    pager.className = "juniorPager";
    const rtl = document.documentElement.dir === "rtl";
    for (const step of [-1, 1]) {
      const btn = document.createElement("button");
      btn.disabled = step < 0 ? !start : start + size >= rows.length;
      btn.setAttribute(
        "aria-label",
        t(step < 0 ? "السابق|Previous" : "التالي|Next"),
      );
      btn.textContent = step < 0 !== rtl ? "←" : "→";
      btn.title = btn.getAttribute("aria-label");
      btn.onclick = () => {
        start += step * size;
        draw();
        el.scrollIntoView({ block: "nearest" });
        el.querySelector("button").focus({ preventScroll: true });
      };
      pager.append(btn);
    }
    const pos = document.createElement("bdi");
    pos.dir = "ltr";
    pos.setAttribute("aria-live", "polite");
    pos.textContent =
      countText(1 + start / size) +
      " / " +
      countText(Math.ceil(rows.length / size));
    pager.firstChild.after(pos);
    el.append(pager);
  }
  draw();
}
