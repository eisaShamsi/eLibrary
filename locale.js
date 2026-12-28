import { interfaceDigits, validPack } from "./translation-pack.js";
// Keep the existing ar/en sync protocol. Preview packs and regional formats stay local.
export const packs = {
  ar: { name: "العربية", direction: "rtl" },
  en: { name: "English", direction: "ltr" },
};
const load = import.meta.glob("./locales/*.json", { import: "default" });
Object.assign(packs, __RIWAQ_LANGUAGES__);
export async function prepareLanguage(tag) {
  const pack = packs[tag];
  if (!pack) return false;
  if (!pack.stage || pack.messages) return true;
  try {
    const data = await load["./locales/" + tag + ".json"]();
    if (!validPack(data) || data.direction !== pack.direction) return false;
    pack.messages = data.messages;
    return true;
  } catch {
    return false;
  }
}
let unavailable;
export async function prepareInterface() {
  const tag = language();
  if (!(await prepareLanguage(tag))) unavailable = tag;
}
const choice = "riwaq.localLanguage",
  numberKey = "riwaq.numberLocale";
export function language() {
  const tag = localStorage.getItem(choice);
  return tag !== unavailable && Object.hasOwn(packs, tag)
    ? tag
    : localStorage.lang === "en"
      ? "en"
      : "ar";
}
export function setLanguage(tag) {
  if (!Object.hasOwn(packs, tag)) return;
  unavailable = undefined;
  if (packs[tag].messages) localStorage.setItem(choice, tag);
  else {
    localStorage.removeItem(choice);
    localStorage.lang = tag;
    window.dispatchEvent(new Event("settings-edited"));
  }
}
export function translator(tag) {
  const pack = packs[tag] || packs.en;
  return (label) => {
    const [ar, en] = label.split("|");
    if (tag === "ar") return interfaceDigits(ar);
    const key = en === "Read" && ar === "مقروء" ? "Finished" : en;
    return pack.messages && Object.hasOwn(pack.messages, key)
      ? interfaceDigits(pack.messages[key])
      : interfaceDigits(en ?? ar);
  };
}
export function applyLocale() {
  const tag = language();
  document.documentElement.lang = tag;
  document.documentElement.dir = packs[tag].direction;
}
export { numberLocale } from "./regional.js";
import { region, dateText } from "./regional.js";
export const release = __RIWAQ_RELEASE__;
export function buildLabel(t) {
  return `<small class="buildLabel">${t("الإصدار|Version")} <bdi dir="ltr">${release.version}</bdi> · ${t("البناء|Build")} <bdi dir="ltr">${release.build}</bdi> · <bdi>${dateText(release.builtAt.slice(0, 10))}</bdi></small>`;
}
export function localePanel(panel, t, rerender) {
  const box = document.createElement("fieldset");
  box.className = "ownership localeOptions";
  box.innerHTML = `<legend>${t("لغة الواجهة|Interface language")}</legend>
 <select id="interfaceLanguage" aria-label="${t("لغة الواجهة|Interface language")}"></select>
 <div class="pair">${["number", "date"].map((type) => `<label>${t(type === "date" ? "تنسيق التواريخ|Date format" : "تنسيق الأعداد|Number format")}<input id="${type}Locale" dir="ltr" maxlength="80" spellcheck="false" placeholder="${t("حسب الواجهة|Same as interface")}" list="localeTags"></label>`).join("")}</div>
 <datalist id="localeTags"></datalist>
 <small>${t("اختر منطقة أو أدخل رمز لغة ومنطقة مثل ar-EG أو en-GB. اترك الحقل فارغاً ليتبع اللغة. يخصّ التنسيق هذا الجهاز فقط.|Choose or enter a locale such as ar-EG or en-GB. Leave blank to follow the language. Formats apply on this device only.")}</small>
 <small>${t("تُعرض الأرقام دائماً من 0 إلى 9 مع فواصل المنطقة المختارة.|Digits always use 0–9 with regional separators.")}</small>
 <div class="formatExample" role="status"></div>
 <small dir="auto" class="languageNote"></small>
 <button type="button">${t("تطبيق اللغة|Apply language")}</button>${buildLabel(t)}`;
  panel.querySelector(".experience").after(box);
  const select = box.querySelector("select"),
    numbers = box.querySelector("#numberLocale"),
    dates = box.querySelector("#dateLocale"),
    hint = box.querySelector(".formatExample"),
    apply = box.querySelector("button");
  for (const [tag, pack] of Object.entries(packs)) {
    const option = new Option(pack.name, tag);
    option.lang = tag;
    option.dir = pack.direction;
    select.add(option);
  }
  select.value = language();
  numbers.value = localStorage.getItem(numberKey) || "";
  dates.value = localStorage.getItem("riwaq.dateLocale") || "";
  const names = new Intl.DisplayNames(language(), { type: "language" });
  for (const tag of new Set([
    ...navigator.languages,
    ...Object.keys(packs),
    "ar-AE",
    "ar-EG",
    "ar-SA",
    "ar-SA-u-ca-islamic-umalqura",
    "en-US",
    "en-GB",
    "fr-FR",
    "fr-CA",
    "es-ES",
    "es-MX",
    "hi-IN",
    "ja-JP",
    "fa-IR",
    "zh-Hans",
    "bn-BD",
    "de-DE",
    "pt-BR",
    "th-TH",
    "tr-TR",
    "ur-PK",
    "ur-IN",
  ])) {
    box
      .querySelector("datalist")
      .append(
        new Option(
          names.of(tag.split("-u-")[0]) +
            (tag.includes("umalqura") ? " · " + t("أم القرى|Umm al-Qura") : ""),
          tag,
        ),
      );
  }
  function preview() {
    const tag = select.value;
    const note = box.querySelector(".languageNote");
    note.lang = select.lang = tag;
    note.dir = select.dir = packs[tag].direction;
    hint.lang = tag;
    hint.dir = packs[tag].direction;
    note.textContent = packs[tag].stage === "preview" ? packs[tag].note : "";
    apply.disabled = false;
    hint.replaceChildren();
    for (const [type, input] of [
      ["number", numbers],
      ["date", dates],
    ]) {
      const example = document.createElement("bdi");
      try {
        const code = region(input.value.trim(), type, tag);
        example.textContent =
          type === "number"
            ? new Intl.NumberFormat(code).format(12345.67)
            : new Intl.DateTimeFormat(code, {
                dateStyle: "medium",
                timeZone: "UTC",
              }).format(Date.UTC(2026, 11, 27));
        input.removeAttribute("aria-invalid");
      } catch {
        apply.disabled = true;
        input.setAttribute("aria-invalid", "true");
        example.textContent = t(
          "رمز غير مدعوم. مثال ar-AE|Unsupported locale. Example en-US",
        );
      }
      hint.append(example);
    }
  }
  numbers.oninput = dates.oninput = select.onchange = preview;
  preview();
  apply.onclick = async () => {
    preview();
    if (apply.disabled) return;
    const tag = select.value;
    apply.disabled = select.disabled = numbers.disabled = dates.disabled = true;
    const ok = await prepareLanguage(tag);
    apply.disabled =
      select.disabled =
      numbers.disabled =
      dates.disabled =
        false;
    if (!apply.closest("dialog[open]")) return;
    if (!ok) {
      hint.textContent = t(
        "تعذّر تحميل اللغة. تحقق من الاتصال وأعد المحاولة.|Cannot load language. Check your connection and try again.",
      );
      return;
    }
    localStorage.setItem(numberKey, numbers.value.trim());
    localStorage.setItem("riwaq.dateLocale", dates.value.trim());
    if (language() !== select.value) setLanguage(select.value);
    panel.closest("dialog").close();
    rerender();
  };
}
