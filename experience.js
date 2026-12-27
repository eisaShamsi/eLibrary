import "./experience.css";
import { accessPanel } from "./access.js";
const modes = {
  standard: [
    "الكاملة|Full",
    "جميع أدوات المكتبة والإدارة كما اعتدت عليها.|All the familiar collection and management tools.",
  ],
  junior: [
    "القارئ الصغير|Young reader",
    "أغلفة كبيرة وبطاقات للقراءة والاستماع دون تحرير. تبسيط للعرض فقط، يمكن تغييره ولا يقيّد المحتوى.|Large covers and reading cards without editing. This can be switched and does not restrict content.",
  ],
  simple: [
    "المبسّطة|Simple",
    "خط وأزرار أكبر للبحث والإضافة والتصفح مع إخفاء أدوات الصيانة.|Large controls for finding, adding and browsing books. Maintenance tools are out of view.",
  ],
  senior: [
    "كبار السن|Older readers",
    "نص كبير وأزرار واضحة وقائمة كتب سهلة التصفح.|Large text, clear buttons and a simple book list.",
  ],
  research: [
    "الباحث|Researcher",
    "بحث بحقول محددة، وبيانات الطبعات واختصارات الرفوف الذكية وجودة الفهرس.|Search by field, see edition details and access smart shelves and catalog quality.",
  ],
};
const key = "riwaq.interface";
export function experience() {
  const v = localStorage.getItem(key);
  return Object.hasOwn(modes, v) ? v : "standard";
}
export function modeControls(t) {
  return `<fieldset class="ownership experience"><legend>${t("مستوى الواجهة · هذا الجهاز|Interface mode · This device")}</legend>
 <select id="interfaceMode" aria-label="${t("مستوى الواجهة|Interface mode")}">${Object.entries(
   modes,
 )
   .map(
     ([id, [label]]) =>
       `<option value="${id}" ${id === experience() ? "selected" : ""}>${t(label)}</option>`,
   )
   .join("")}</select>
 <small role="status"></small><button type="button" id="useMode" class="primary">${t("تطبيق الواجهة|Apply mode")}</button></fieldset>`;
}
export function bindMode(panel, t, change) {
  accessPanel(panel, t);
  const pick = panel.querySelector("#interfaceMode"),
    button = panel.querySelector("#useMode");
  pick.onchange = () => {
    pick.nextElementSibling.textContent = t(modes[pick.value][1]);
    button.disabled = pick.value === experience();
  };
  pick.onchange();
  button.onclick = () => {
    localStorage.setItem(key, pick.value);
    panel.closest("dialog").close();
    change();
    document.querySelector("#settings")?.focus();
  };
}
export const scopes = {
  "": "كل الحقول|All fields",
  title: "العنوان|Title",
  author: "المؤلف|Author",
  translator: "المترجم|Translator",
  contributors: "المساهمون|Contributors",
  publisher: "الناشر|Publisher",
  year: "سنة النشر|Publication year",
  isbn: "الرقم الدولي|ISBN",
  contents: "المحتويات|Contents",
  notes: "ملاحظاتي|Notes",
};
