import { norm, fields } from "./formats.js";
const subjects = {
  ddc: {
    "000": "الحاسوب والمعلومات والمعارف العامة|Computing and general works",
    100: "الفلسفة وعلم النفس|Philosophy and psychology",
    200: "الدين|Religion",
    300: "العلوم الاجتماعية|Social sciences",
    400: "اللغات|Language",
    500: "العلوم|Science",
    600: "التكنولوجيا|Technology",
    700: "الفنون والترفيه|Arts and recreation",
    800: "الأدب|Literature",
    900: "التاريخ والجغرافيا|History and geography",
  },
  lcc: {
    A: "المعارف العامة|General works",
    B: "الفلسفة وعلم النفس والدين|Philosophy, psychology, religion",
    C: "العلوم المساعدة للتاريخ|Auxiliary sciences of history",
    D: "تاريخ العالم وأوروبا وآسيا وأفريقيا وأوقيانوسيا|World history",
    E: "تاريخ الأمريكتين|History of the Americas",
    F: "تاريخ الأمريكتين المحلي والإقليمي|Regional American history",
    G: "الجغرافيا والأنثروبولوجيا والترفيه|Geography, anthropology, recreation",
    H: "العلوم الاجتماعية|Social sciences",
    J: "العلوم السياسية|Political science",
    K: "القانون|Law",
    L: "التربية|Education",
    M: "الموسيقى|Music",
    N: "الفنون الجميلة|Fine arts",
    P: "اللغة والأدب|Language and literature",
    Q: "العلوم|Science",
    R: "الطب|Medicine",
    S: "الزراعة|Agriculture",
    T: "التكنولوجيا|Technology",
    U: "العلوم العسكرية|Military science",
    V: "العلوم البحرية|Naval science",
    Z: "الببليوغرافيا والمكتبات والمعلومات|Bibliography and library science",
  },
};
export function classOptions(t, selected = "") {
  return Object.entries(subjects)
    .map(
      ([system, entries]) =>
        `<optgroup label="${t(fields[system])}">${Object.keys(entries)
          .sort()
          .map(
            (code) =>
              `<option value="${system}:${code}" ${selected === system + ":" + code ? "selected" : ""}>${code} · ${t(entries[code])}</option>`,
          )
          .join("")}</optgroup>`,
    )
    .join("");
}
export function matchesClass(b, value) {
  if (!value) return true;
  if (value === "none") return !b.ddc && !b.lcc;
  const [system, code] = value.split(":");
  return norm(b[system]).toUpperCase().startsWith(code[0]);
}
export function catalogPanel(input, t) {
  return `<details class="more" id="catalog"><summary>${t("التصنيف ورقم الطلب|Classification and call number")}</summary>
 <label>${t("اختيار فئة رئيسية|Choose a main class")}<select id="mainClass"><option value="">${t("ديوي أو مكتبة الكونغرس|Dewey or Library of Congress")}</option>${classOptions(t)}</select></label>
 <small>${t("أدخل رمزًا أدق من فهرس الطبعة إن توفر. يمكنك حفظ الرمزين معًا.|Refine the class using the edition’s catalog record. Both codes can be saved.")}</small>
 <div class="pair">${input("ddc")}${input("lcc")}${input("callNumber")}${input("serial")}</div>
 <button type="button" id="assignCall">${t("اقتراح رقم طلب محلي|Suggest local call number")}</button>
 <small id="callHint" role="status">${t("يُضاف رقم متسلسل إلى رمز التصنيف، مع أولوية ديوي عند وجود الرمزين.|Adds a sequence number to the class code, preferring Dewey when both exist.")}</small></details>`;
}
export function bindCatalog(form, items, t) {
  const f = form.elements;
  form.querySelector("#mainClass").onchange = (e) => {
    if (!e.target.value) return;
    const [system, code] = e.target.value.split(":");
    if (
      !f[system].value ||
      confirm(t("استبدال رمز التصنيف المسجل؟|Replace existing class code?"))
    )
      f[system].value = code;
    e.target.value = "";
  };
  form.querySelector("#assignCall").onclick = () => {
    const prefix = f.ddc.value.trim() || f.lcc.value.trim();
    if (!prefix) {
      f.ddc.focus();
      form.querySelector("#callHint").textContent = t(
        "اختر الفئة أو أدخل رمز التصنيف أولًا.|Choose a class or enter a code first.",
      );
      return;
    }
    if (
      f.callNumber.value &&
      !confirm(t("استبدال رقم الطلب الحالي؟|Replace the current call number?"))
    )
      return;
    const used = new Set(items.map((b) => norm(b.callNumber)));
    let n = 1,
      result;
    do {
      result = prefix + " / " + String(n++).padStart(3, "0");
    } while (used.has(norm(result)));
    f.callNumber.value = result;
    form.querySelector("#callHint").textContent = result;
  };
}
export function sortCatalog(rows, key) {
  const collator = new Intl.Collator("en", {
    numeric: true,
    sensitivity: "base",
  });
  const compare = (a, b) =>
    key === "ddc"
      ? a.localeCompare(b, "en", { numeric: false })
      : collator.compare(a, b);
  rows.sort(
    (a, b) =>
      Number(!a[key]) - Number(!b[key]) ||
      compare(norm(a[key]), norm(b[key])) ||
      collator.compare(norm(a.callNumber), norm(b.callNumber)),
  );
}
