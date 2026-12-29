import { chooser, arrangeHome } from "./home.js";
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
  student: ["الطالب|Student", "مسارات القراءة|Reading roadmaps"],
  curator: ["أمين المكتبة|Library manager", "جرد الرفوف|Shelf inventory"],
  research: [
    "الباحث|Researcher",
    "بحث بحقول محددة، وبيانات الطبعات واختصارات الرفوف الذكية وجودة الفهرس.|Search by field, see edition details and access smart shelves and catalog quality.",
  ],
};
const tasks = {
  standard: [
    "كل مكتباتي|All libraries",
    "اكتشف|Discover",
    "مكتبات الإمارات|UAE libraries",
    "معرض الكتاب|Book fair",
    "المزيد|More",
  ],
  junior: ["كتبي|My books", "أقرأ|Read", "أستمع|Listen"],
  simple: ["بحث|Search", "قيد القراءة|Reading", "غير مقروء|Unread"],
  senior: ["قيد القراءة|Reading", "بحث|Search", "إجمالي المقتنيات|Total items"],
  student: [
    "مسارات القراءة|Reading roadmaps",
    "رفوف ذكية|Smart shelves",
    "قيد القراءة|Reading",
  ],
  research: [
    "مسارات القراءة|Reading roadmaps",
    "الفهرس ودفتر الاقتباسات|Index and quotation notebook",
    "البحث في|Search in",
  ],
  curator: [
    "جرد الرفوف|Shelf inventory",
    "الإعارات بين المكتبات|Interlibrary loans",
    "جودة الفهرس|Catalog quality",
  ],
};
export function setupHome(mode, t, demo, icon) {
  arrangeHome(mode, t, modes, tasks, demo, icon);
}
export function taskBar(mode, t) {
  const actions = {
    student: ["roadmaps", "smartDesk", 2],
    research: ["roadmaps", "researchStorage", "scope"],
    curator: ["inventory", "loanPanel", "health"],
    simple: ["q", 2, 3],
    senior: [2, "q", 0],
  }[mode];
  if (!actions) return "";
  return (
    '<div id="taskBar">' +
    actions
      .map((a, i) =>
        typeof a === "number"
          ? '<button data-tab="' +
            a +
            '">' +
            t(tasks[mode][i]) +
            " <b></b></button>"
          : '<button data-task="' + a + '">' + t(tasks[mode][i]) + "</button>",
      )
      .join("") +
    "</div>"
  );
}
const key = "riwaq.interface";
export function experience() {
  const v = localStorage.getItem(key);
  return Object.hasOwn(modes, v) ? v : "standard";
}
export function modeControls(t) {
  return `<fieldset class="ownership experience"><legend>${t("مستوى الواجهة · هذا الجهاز|Interface mode · This device")}</legend>
 <div id="modeCards"></div><select id="interfaceMode" aria-label="${t("مستوى الواجهة|Interface mode")}">${Object.entries(
   modes,
 )
   .map(
     ([id, [label]]) =>
       `<option value="${id}" ${id === experience() ? "selected" : ""}>${t(label)}</option>`,
   )
   .join("")}</select>
 <small role="status"></small><div id="taskPreview" aria-live="polite"></div><details id="shortcuts"><summary>${t("ترتيب الاختصارات وإخفاؤها|Arrange and hide shortcuts")}</summary><div id="shortcutList"></div><button type="button" id="shortcutReset">${t("إعادة ضبط|Reset")}</button></details><button type="button" id="useMode" class="primary">${t("تطبيق الواجهة|Apply mode")}</button></fieldset>`;
}
export function bindMode(panel, t, change) {
  accessPanel(panel, t);
  const pick = panel.querySelector("#interfaceMode"),
    button = panel.querySelector("#useMode");
  const layout = chooser(panel, t, modes, tasks);
  pick.onchange = () => {
    pick.nextElementSibling.textContent = t(modes[pick.value][1]);
    layout.show(pick.value);
  };
  pick.onchange();
  button.onclick = () => {
    layout.save();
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
