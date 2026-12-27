import "./access.css";
import { countText } from "./regional.js";
const storage = "riwaq.access.v1",
  lock = "riwaq.juniorLock";
const options = {
  contrast: "تباين عالٍ|High contrast",
  roomy: "تباعد أوسع|Extra spacing",
  still: "تقليل الحركة|Reduce motion",
};
const tools = {
  everywhere: "كل مكتباتي|All libraries",
  discover: "اكتشف|Discover",
  publicDirectory: "مكتبات الإمارات|UAE libraries",
  fair: "معرض الكتاب|Book fair",
  moreDesk: "المزيد|More",
  imageSearch: "بحث بالصورة|Search by image",
  enrichment: "صيانة المكتبة|Maintenance",
  transfer: "استيراد وتصدير|Import & export",
};
function prefs() {
  try {
    return JSON.parse(localStorage.getItem(storage)) || {};
  } catch {
    return {};
  }
}
export function applyAccess() {
  const root = document.documentElement,
    p = prefs();
  for (const key in options) root.toggleAttribute("data-" + key, !!p[key]);
  for (const id in tools)
    document.getElementById(id)?.classList.toggle("accessHidden", !!p[id]);
}
export function accessPanel(panel, t) {
  const p = prefs(),
    box = document.createElement("details");
  box.id = "accessPanel";
  const checks = (labels) =>
    Object.entries(labels)
      .map(
        ([key, label]) =>
          `<label><input type="checkbox" data-pref="${key}" ${p[key] ? "checked" : ""}>${t(label)}</label>`,
      )
      .join("");
  box.innerHTML = `<summary>${t("إتاحة الاستخدام · هذا الجهاز|Accessibility · This device")}</summary>
 <div class="accessChecks">${checks(options)}</div>
 <small>${t("استخدم Tab للتنقّل وEnter للاختيار وEscape لإغلاق النافذة.|Use Tab to navigate, Enter to select and Escape to close.")}</small>
 <details><summary>${t("إخفاء أدوات من الشاشة الرئيسية|Hide tools on the home screen")}</summary><div class="accessChecks">${checks(tools)}</div></details>
 <button type="button" id="resetAccess">${t("إعادة ضبط الإتاحة|Reset accessibility")}</button>
 <details><summary>${t("حماية تضبيطات القارئ الصغير|Young reader settings lock")}</summary>
 <p>${t("رمز محلي للتضبيطات فقط. لا يقيّد الكتب. احتفظ به، فلا يمكن استرجاعه. لا تمسح بيانات الموقع.|Local settings PIN only. Books remain accessible. Keep your PIN safe. It cannot be recovered. Do not clear site data.")}</p>
 <div class="pinBox"></div></details>`;
  panel.querySelector(".experience").after(box);
  const inputs = box.querySelectorAll("[data-pref]");
  function update() {
    localStorage.setItem(
      storage,
      JSON.stringify(
        Object.fromEntries(
          Array.from(inputs, (i) => [i.dataset.pref, i.checked]),
        ),
      ),
    );
    applyAccess();
  }
  for (const input of inputs) input.onchange = update;
  box.querySelector("#resetAccess").onclick = () => {
    inputs.forEach((i) => (i.checked = false));
    update();
  };
  const holder = box.querySelector(".pinBox");
  function paint() {
    const active = !!localStorage.getItem(lock);
    holder.innerHTML = active
      ? `<button type="button" id="removePin">${t("إلغاء الرمز|Remove PIN")}</button>`
      : `${pinField(t, false)}${pinField(t, true)}<button type="button" id="setPin">${t("تفعيل الرمز|Enable PIN")}</button><small role="alert"></small>`;
    const button = holder.querySelector("button");
    button.onclick = async () => {
      if (active) {
        localStorage.removeItem(lock);
        paint();
        return;
      }
      const [first, second] = holder.querySelectorAll("input");
      const warning = holder.querySelector("small");
      if (!/^[0-9]{4,8}$/.test(first.value) || first.value !== second.value) {
        warning.textContent = t(
          "أدخل الرمز نفسه مرتين باستخدام 4 إلى 8 أرقام.|Enter the same 4 to 8 digits twice.",
        );
        return;
      }
      button.disabled = true;
      try {
        const salt = crypto.randomUUID(),
          hash = await digest(first.value, salt);
        if (!holder.isConnected || !holder.closest("dialog").open) return;
        localStorage.setItem(lock, JSON.stringify({ salt, hash }));
        paint();
      } catch {
        warning.textContent = t("تعذر حفظ الرمز|Could not save PIN");
        button.disabled = false;
      }
    };
  }
  paint();
}
function pinField(t, repeat) {
  return `<label>${t(repeat ? "تأكيد الرمز|Confirm PIN" : "رمز من 4 إلى 8 أرقام|PIN of 4 to 8 digits")}<input type="password" inputmode="numeric" dir="ltr" autocomplete="off" maxlength="8" required></label>`;
}
async function digest(pin, salt) {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(pin),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      iterations: 600000,
      salt: enc.encode(salt),
    },
    key,
    256,
  );
  return btoa(String.fromCharCode(...new Uint8Array(bits)));
}
export function requestUnlock(open, t, proceed) {
  const saved = localStorage.getItem(lock);
  if (!saved) return proceed();
  open(
    t("حماية تضبيطات القارئ الصغير|Young reader settings lock"),
    `<form class="pinBox" id="unlock">${pinField(t, false)}<button class="primary">${t("فتح التضبيطات|Unlock settings")}</button><small role="alert"></small></form>`,
  );
  const form = document.querySelector("#unlock"),
    input = form.querySelector("input"),
    button = form.querySelector("button");
  input.focus();
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    try {
      const { salt, hash } = JSON.parse(saved);
      if (
        (await digest(input.value, salt)) === hash &&
        saved === localStorage.getItem(lock) &&
        form.isConnected &&
        form.closest("dialog").open
      ) {
        input.value = "";
        return proceed();
      }
    } catch {}
    form.querySelector("small").textContent = t(
      "تعذّر فتح التضبيطات. تحقق من الرمز.|Could not unlock settings. Check the PIN.",
    );
    input.value = "";
    button.disabled = false;
    input.focus();
  };
}
let announceTimer;
export function announceResults(count, t) {
  clearTimeout(announceTimer);
  announceTimer = setTimeout(() => {
    const status = document.querySelector("#resultStatus");
    if (status)
      status.textContent =
        t("عدد النتائج|Results count") + " · " + countText(count);
  }, 250);
}
export function installNavigation(t) {
  const main = document.querySelector("main");
  main.insertAdjacentHTML(
    "beforeend",
    '<div class="srOnly" id="resultStatus" role="status" aria-atomic="true"></div>',
  );
  const results = document.querySelector("#results");
  results.setAttribute("role", "region");
  results.tabIndex = -1;
  results.setAttribute("aria-label", t("المقتنيات|Items"));
  const skip = document.createElement("a");
  skip.href = "#results";
  skip.className = "skipShelf";
  skip.textContent = t("انتقل إلى الكتب|Skip to books");
  skip.onclick = (e) => {
    e.preventDefault();
    (results.querySelector("button") || results).focus();
  };
  document.querySelector("header").prepend(skip);
  document
    .querySelector("#q")
    .setAttribute("aria-label", t("البحث في المكتبة|Search library"));
  applyAccess();
}
