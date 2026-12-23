import { norm } from "./formats.js";
import { prefs } from "./preferences.js";

const key = "eLibrary.recent";
export function attachHistory(input, t, esc) {
  const panel = document.querySelector("#recent");
  const box = input.parentElement;
  let dirty = false,
    timer;
  const read = () => JSON.parse(localStorage.getItem(key) || "[]");
  const save = (rows) => {
    localStorage.setItem(key, JSON.stringify(rows.slice(0, 20)));
    window.dispatchEvent(new Event("settings-edited"));
  };
  const hide = () => {
    panel.hidden = true;
    input.setAttribute("aria-expanded", "false");
  };
  function remember() {
    const value = input.value.trim();
    if (dirty && value && prefs.history)
      save([value, ...read().filter((s) => norm(s) !== norm(value))]);
    dirty = false;
  }
  function draw() {
    const rows = read();
    if (!prefs.history || !rows.length) return hide();
    panel.innerHTML =
      `<div><b>${t("عمليات البحث الأخيرة|Recent searches")}</b><button data-clear>${t("مسح السجل|Clear history")}</button></div>` +
      rows
        .map(
          (s, i) =>
            `<div><button dir="auto" data-pick="${i}">${esc(s)}</button><button data-drop="${i}" aria-label="${t("حذف|Delete")} ${esc(s)}">×</button></div>`,
        )
        .join("");
    panel.hidden = false;
    input.setAttribute("aria-expanded", "true");
  }
  input.onhistorychange = () => {
    if (!panel.hidden) draw();
  };
  input.onfocus = input.onclick = draw;
  input.addEventListener("input", () => {
    dirty = true;
    clearTimeout(timer);
    timer = setTimeout(remember, 1500);
    hide();
  });
  input.onchange = remember;
  input.onkeydown = (e) => {
    if (e.key === "Enter" && !e.isComposing) {
      remember();
      hide();
    }
    if (e.key === "ArrowDown" && !panel.hidden) {
      e.preventDefault();
      panel.querySelector("[data-pick]").focus();
    }
  };
  box.onkeydown = (e) => {
    if (e.key === "Escape") {
      input.focus();
      hide();
    }
  };
  box.onfocusout = (e) => {
    if (!box.contains(e.relatedTarget)) {
      remember();
      hide();
    }
  };
  panel.onmousedown = (e) => e.preventDefault();
  panel.onclick = (e) => {
    const button = e.target.closest("button");
    if (!button) return;
    const rows = read();
    if (button.hasAttribute("data-clear")) {
      save([]);
      hide();
    } else if (button.dataset.drop !== undefined) {
      rows.splice(+button.dataset.drop, 1);
      save(rows);
      input.focus();
      draw();
    } else {
      input.value = rows[button.dataset.pick];
      input.dispatchEvent(new Event("input"));
      remember();
      input.focus();
      hide();
    }
  };
  window.onpagehide = remember;
}
