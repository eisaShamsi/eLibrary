import { bindCurrency, currencyField } from "./currency.js";
import { brand, brandName, officialSite } from "./brand.js";
import uaeFlag from "./uae.png";
import { webSettings, forgetWeb } from "./web-covers.js";
import { shelfOptions, shelfLabels } from "./shelves.js";
import { editTitle } from "./title.js";
import "@fontsource/amiri/arabic-400.css";
import "@fontsource/amiri/arabic-700.css";
import "@fontsource-variable/cairo";
export const defaults = {
  defaultCurrency: "AED",
  history: true,
  theme: "light",
  font: "noto",
  size: "100",
  cover: "normal",
  view: "grid",
  shelfRows: "3",
  shelfColumns: "4",
  shelfStyle: "classic",
  shelfTone: "walnut",
  shelfSize: "regular",
  order: "0",
  location: true,
  rating: true,
  wide: false,
  archive: true,
  shamela: true,
  appleBooks: false,
  google: true,
  arabic: true,
};
export const prefs = {
  ...defaults,
  ...JSON.parse(localStorage.elibraryPrefs || "{}"),
};
export function apply(notify = true) {
  const root = document.documentElement;
  for (const k of ["font", "theme", "cover", "location", "rating", "wide"])
    root.dataset[k] = prefs[k];
  root.style.setProperty("--scale", Number(prefs.size) / 100);
  localStorage.elibraryPrefs = JSON.stringify(prefs);
  if (notify) window.dispatchEvent(new Event("settings-edited"));
}
import { modeControls, bindMode } from "./experience.js";
export function settings(open, t, changed, syncPanel, changeMode) {
  const select = (k, label, options) =>
    `<label>${t(label)}<select name="${k}">${Object.entries(options)
      .map(
        ([value, name]) =>
          `<option value="${value}" ${prefs[k] === value ? "selected" : ""}>${t(name)}</option>`,
      )
      .join("")}</select></label>`;
  const toggle = (k, label) =>
    `<label><input type="checkbox" name="${k}" ${prefs[k] ? "checked" : ""}> ${t(label)}</label>`;
  open(
    t("التضبيطات|Settings"),
    `<div id="prefs">${modeControls(t)}<button id="researchStorage">${t("الفهرس ودفتر الاقتباسات|Index and quotation notebook")}</button><button id="customTitle">${t("تخصيص بطاقة عنوان المكتبة|Customize library title card")}</button>
 <div class="schemes">${Object.entries({
   light: "فاتح|Light",
   sand: "ورقي|Paper",
   mint: "نعناعي|Mint",
   night: "داكن|Dark",
 })
   .map(
     ([key, name]) =>
       `<label><input type="radio" name="theme" value="${key}" ${prefs.theme === key ? "checked" : ""}><span>${t(name)}</span></label>`,
   )
   .join("")}</div>
 <div class="pair">
 ${select("font", "نوع الخط|Font", { noto: "نوتو|Noto Sans", cairo: "القاهرة|Cairo", amiri: "أميري|Amiri", system: "خط الجهاز|System" })}
 ${select("size", "حجم الخط|Text size", Object.fromEntries([90, 100, 110, 120, 135].map((n) => [n, n + "%|" + n + "%"])))}
 ${select("view", "شكل العرض|Layout", { grid: "شبكة|Grid", list: "قائمة|List", shelves: "أرفف|Shelves" })}
 ${select("cover", "حجم الغلاف|Cover size", { small: "صغير|Small", normal: "متوسط|Medium", large: "كبير|Large" })}
 </div>
 ${currencyField(t, "العملة الافتراضية|Default currency", "defaultCurrency")}
 <small>${t("تُطبّق على المقتنيات الجديدة فقط. يمكنك اختيار عملة أخرى لكل مقتنى.|Applies only to new items. You can choose another currency per item.")}</small>
 <fieldset class="ownership" id="shelfPrefs"><legend>${t("تخصيص الأرفف|Customize shelves")}</legend><div class="pair">${Object.keys(
   shelfLabels,
 )
   .map((k) => select(k, shelfLabels[k], shelfOptions[k]))
   .join(
     "",
   )}</div><small>${t("إذا ضاق العرض، مرّر الرف أفقيًا لرؤية بقية الكتب.|On narrow screens, swipe across the shelf to see more books.")}</small></fieldset>
 <div class="specimen"><img src="./riwaq-192.png" alt=""><div><b>${t("معاينة عنوان الكتاب|Sample book title")}</b><br>${t("اسم المؤلف|Author")}</div></div>
 <div class="toggles">${toggle("history", "حفظ سجل البحث|Save search history")}${toggle("rating", "عرض التقييم|Show ratings")}${toggle("location", "عرض الموقع|Show location")}${toggle("wide", "العناوين الكاملة|Full titles")}</div>
 <fieldset class="ownership"><legend>${t("مصادر البحث مع Open Library|Search alongside Open Library")}</legend>
 ${toggle("arabic", "صفحات · أغلفة هنداوي|Safahat · Hindawi covers")}
 ${toggle("shamela", "المكتبة الشاملة · فهرس محلي|Shamela · local catalog")}
 ${toggle("appleBooks", "أغلفة Apple Books · بحسب المتجر المختار|Apple Books covers · selected storefront")}
 ${toggle("archive", "أرشيف الإنترنت|Internet Archive")}
 ${toggle("google", "كتب Google|Google Books")}
 <small>${t("تتلقى المصادر الخارجية رقم ISBN أو العنوان واسم المؤلف المتاح. يُبحث في فهرسَي صفحات والشاملة على الجهاز.|External sources receive the ISBN or title and available author. Safahat and Shamela are searched locally.")}</small></fieldset>
 <fieldset class="ownership" id="webImages"></fieldset><fieldset class="ownership" id="remotePanel"></fieldset><fieldset class="ownership" id="syncOptions"></fieldset><fieldset class="ownership" id="accountPanel"></fieldset><fieldset class="ownership" id="readingCloud"></fieldset><fieldset class="ownership" id="cloudPanel"></fieldset><fieldset class="ownership" id="syncPanel"></fieldset> <button id="aboutPrefs">${t("حول التطبيق|About")}</button><div class="actions"><button id="done" class="primary">${t("تم|Done")}</button><button id="defaults">${t("استعادة الافتراضي|Reset defaults")}</button></div></div>`,
  );
  const panel = document.querySelector("#prefs");
  panel.querySelector("#researchStorage").onclick = async () => {
    const { manageResearch } = await import("./research.js");
    if (panel.isConnected && panel.closest("dialog").open)
      manageResearch(open, t);
  };
  bindMode(panel, t, changeMode);
  bindCurrency(panel.querySelector(".currencyField"), prefs.defaultCurrency, t);
  webSettings(panel.querySelector("#webImages"), t, changed);
  panel.querySelector("#customTitle").onclick = () =>
    editTitle(open, t, () => settings(open, t, changed, syncPanel, changeMode));
  syncPanel(panel.querySelector("#syncPanel"));
  panel.querySelector("#aboutPrefs").onclick = () => about(open, t);
  panel.onchange = ({ target }) => {
    if (!target.name) return;
    prefs[target.name] =
      target.type === "checkbox" ? target.checked : target.value;
    apply();
    changed();
  };
  panel.querySelector("#done").onclick = () => panel.closest("dialog").close();
  panel.querySelector("#defaults").onclick = () => {
    forgetWeb();
    Object.assign(prefs, defaults);
    apply();
    changed();
    settings(open, t, changed, syncPanel, changeMode);
  };
}

import { buildLabel } from "./locale.js";
export function about(open, t) {
  open(
    t("حول التطبيق|About"),
    `<section class="about">
 ${brand}<span class="riwaqLatin" dir="ltr">RIWAQ</span>${buildLabel(t)}
 <img class="uae" src="${uaeFlag}" width="108" height="54" alt="${t("علم دولة الإمارات العربية المتحدة|Flag of the United Arab Emirates")}">
 <p>${t("طُوِّر في دولة الإمارات العربية المتحدة بواسطة|Developed in the United Arab Emirates by")} <b>${t("عيسى بن راشد الحصان الشامسي|Eisa Rashid ALSHAMSI")}</b>
 <a dir="ltr" href="mailto:eisa.alshamsi@gmail.com">eisa.alshamsi@gmail.com</a></p>
 <a href="${officialSite}" dir="ltr" target="_blank" rel="noopener">riwaqelibrary.ae</a>
 <button type="button" id="shareSite">${t("مشاركة رابط رِواق|Share RIWAQ link")}</button>
 ${(t("ar|en") === "ar" ? ["ar", "en"] : ["en", "ar"])
   .map(
     (lang) => `
 <div class="guideLinks" lang="${lang}" dir="${lang === "ar" ? "rtl" : "ltr"}">
 <strong>${lang === "ar" ? "دليل المستخدم بالعربية" : "English user guide"}</strong>
 ${["PDF", "Word", "Markdown"].map((label, index) => `<a href="./guide/${lang === "ar" ? "" : "en/"}Riwaq-User-Guide.${["pdf", "docx", "md"][index]}" hreflang="${lang}" ${index ? "download" : 'target="_blank" rel="noopener"'}>${label}</a>`).join(" ")}
 </div>`,
   )
   .join("")}
 </section>`,
  );
  const share = document.querySelector("#shareSite");
  share.onclick = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: brandName, url: officialSite });
        return;
      } catch (error) {
        if (error.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(officialSite);
      share.textContent = t("نُسخ رابط رِواق|RIWAQ link copied");
    } catch {
      window.prompt(t("انسخ رابط رِواق|Copy RIWAQ link"), officialSite);
    }
  };
}
