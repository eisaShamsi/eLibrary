// Keep the existing ar/en sync protocol. Preview packs and regional formats stay local.
const packs = {
  ar: { name: "العربية", direction: "rtl" },
  en: { name: "English", direction: "ltr" },
};
for (const [path, data] of Object.entries(
  import.meta.glob("./locales/*.json", { eager: true, import: "default" }),
)) {
  const tag = Intl.getCanonicalLocales(path.split("/").pop().slice(0, -5))[0];
  packs[tag] = data;
}
const choice = "riwaq.localLanguage",
  numberKey = "riwaq.numberLocale";
export function language() {
  const tag = localStorage.getItem(choice);
  return Object.hasOwn(packs, tag)
    ? tag
    : localStorage.lang === "en"
      ? "en"
      : "ar";
}
export function setLanguage(tag) {
  if (!Object.hasOwn(packs, tag)) return;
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
    if (tag === "ar") return ar;
    const key = en === "Read" && ar === "مقروء" ? "Finished" : en;
    return pack.messages && Object.hasOwn(pack.messages, key)
      ? pack.messages[key]
      : (en ?? ar);
  };
}
export function applyLocale() {
  const tag = language();
  document.documentElement.lang = tag;
  document.documentElement.dir = packs[tag].direction;
}
export function numberLocale() {
  const v = localStorage.getItem(numberKey);
  try {
    if (v && Intl.NumberFormat.supportedLocalesOf(v).length) return v;
  } catch {}
  return language() === "ar" ? "ar-AE" : language();
}
export const release = __RIWAQ_RELEASE__;
export function buildLabel(t) {
  return `<small class="buildLabel">${t("الإصدار|Version")} <bdi dir="ltr">${release.version}</bdi> · ${t("البناء|Build")} <bdi dir="ltr">${release.build}</bdi> · <bdi>${release.builtAt.slice(0, 10)}</bdi></small>`;
}
export function localePanel(panel, t, rerender) {
  const box = document.createElement("fieldset");
  box.className = "ownership localeOptions";
  box.innerHTML = `<legend>${t("لغة الواجهة|Interface language")}</legend>
 <div class="pair"><select id="interfaceLanguage" aria-label="${t("لغة الواجهة|Interface language")}"></select>
 <label>${t("تنسيق الأعداد|Number format")}<input id="numberLocale" dir="ltr" maxlength="48" placeholder="${t("حسب الواجهة|Same as interface")}" list="localeTags"></label></div>
 <datalist id="localeTags"></datalist>
 <small role="status"></small><button type="button">${t("تطبيق اللغة|Apply language")}</button>${buildLabel(t)}`;
  panel.querySelector(".experience").after(box);
  const select = box.querySelector("select"),
    numbers = box.querySelector("input"),
    hint = box.querySelector("[role=status]");
  for (const [tag, pack] of Object.entries(packs))
    select.add(new Option(pack.name + (pack.messages ? " · β" : ""), tag));
  select.value = language();
  numbers.value = localStorage.getItem(numberKey) || "";
  for (const tag of new Set([
    ...navigator.languages,
    "ar-AE",
    "ar-EG",
    "en-US",
    "fr-FR",
    "es-ES",
    "hi-IN",
    "ja-JP",
    "fa-IR",
    "zh-Hans",
    "bn-BD",
    "de-DE",
  ]))
    box.querySelector("datalist").append(new Option("", tag));
  function preview() {
    const tag = select.value;
    const code = numbers.value.trim();
    try {
      if (code && !Intl.NumberFormat.supportedLocalesOf(code).length)
        throw Error();
      hint.textContent =
        (packs[tag].messages
          ? translator(tag)(
              "ترجمة جزئية، تظهر النصوص المتبقية بالإنجليزية.|Partial translation · Missing text appears in English.",
            ) + " "
          : "") +
        new Intl.NumberFormat(code || (tag === "ar" ? "ar-AE" : tag)).format(
          12345.67,
        ) +
        " · BCP 47 (ar-AE, en-US, hi-IN…)";
      box.querySelector("button").disabled = false;
    } catch {
      hint.textContent = t(
        "رمز غير مدعوم. مثال ar-AE|Unsupported locale. Example en-US",
      );
      box.querySelector("button").disabled = true;
    }
  }
  numbers.oninput = select.onchange = preview;
  preview();
  box.querySelector("button").onclick = () => {
    localStorage.setItem(numberKey, numbers.value.trim());
    if (language() !== select.value) setLanguage(select.value);
    panel.closest("dialog").close();
    rerender();
  };
}
