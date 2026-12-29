// Optional catalog extensions. A reference type is independent of the physical medium.
const key = (name) => "extra:RIWAQ " + name;
const fields = {
  container: ["المصدر|Source", "container-title", "T2"],
  volume: ["المجلد|Volume", "volume", "VL"],
  page: ["الصفحات|Pages", "page", "SP"],
  editor: ["المحرر|Editor", "editor", "A2"],
  genre: ["النوع|Type", "genre", "M3"],
  number: ["الرقم|Number", "number", "M1"],
  event: ["المؤتمر|Conference", "event-title", "T2"],
  DOI: ["DOI", "DOI", "DO"],
  URL: ["URL", "URL", "UR"],
};
export const types = {
  book: ["كتاب|Book", "BOOK", "editor volume"],
  chapter: ["فصل|Chapter", "CHAP", "container editor volume page"],
  "article-journal": [
    "مقال دورية|Journal article",
    "JOUR",
    "container volume page",
  ],
  "article-newspaper": [
    "مقال صحفي|Newspaper article",
    "NEWS",
    "container page",
  ],
  "paper-conference": [
    "ورقة مؤتمر|Conference paper",
    "CPAPER",
    "event container editor page",
  ],
  thesis: ["رسالة جامعية|Thesis", "THES", "genre"],
  report: ["تقرير|Report", "RPRT", "genre number"],
  webpage: ["صفحة ويب|Web page", "ELEC", "container"],
  manuscript: ["مخطوط|Manuscript", "MANSCPT", "genre number"],
  dataset: ["مجموعة بيانات|Dataset", "DATA", "number"],
  patent: ["براءة اختراع|Patent", "PAT", "number"],
  standard: ["مواصفة قياسية|Standard", "STAND", "number"],
};
const typeKey = key("CSL type");
export const referenceKeys = new Set([
  typeKey,
  ...Object.keys(fields).map(key),
]);
export function bindReferences(form, b, t) {
  const box = document.createElement("details");
  box.id = "referenceBox";
  form.querySelector("#scanner").before(box);
  const summary = document.createElement("summary");
  summary.textContent = t("نوع المرجع|Reference type");
  box.append(summary);
  const grid = document.createElement("div");
  grid.className = "pair";
  box.append(grid);
  function field(label, tag, id) {
    const wrapper = document.createElement("label");
    wrapper.textContent = label;
    const node = document.createElement(tag);
    node.id = "ref-" + id;
    node.dir = "auto";
    wrapper.append(node);
    grid.append(wrapper);
    return node;
  }
  const select = field(summary.textContent, "select", "type");
  select.add(new Option(t("تلقائي|Automatic"), ""));
  for (const [type, [label]] of Object.entries(types))
    select.add(new Option(t(label), type));
  if (b[typeKey] && !Object.hasOwn(types, b[typeKey]))
    select.add(new Option(b[typeKey], b[typeKey]));
  select.value = b[typeKey] || "";
  const controls = Object.entries(fields).map(([name, [label]]) => {
    const node = field(label.includes("|") ? t(label) : label, "input", name);
    node.value = b[key(name)] || "";
    return { node, name };
  });
  function refresh() {
    const active = Object.hasOwn(types, select.value)
      ? types[select.value][2].split(" ")
      : [];
    for (const { node, name } of controls)
      node.parentNode.hidden =
        !active.includes(name) && !["URL", "DOI"].includes(name) && !node.value;
    summary.textContent =
      t("نوع المرجع|Reference type") +
      (select.value ? " · " + select.selectedOptions[0].text : "");
  }
  select.onchange = refresh;
  refresh();
  return () => {
    const data = {};
    if (select.value) data[typeKey] = select.value;
    for (const { node, name } of controls)
      if (node.value.trim()) data[key(name)] = node.value;
    return data;
  };
}
export function reference(b) {
  const type = b[typeKey];
  const explicit = Object.hasOwn(types, type);
  const journal = explicit ? type === "article-journal" : b.type === "1";
  const csl = { type: explicit ? type : journal ? "periodical" : "book" };
  const ris = { TY: explicit ? types[type][1] : journal ? "JOUR" : "BOOK" };
  if (journal && b.issue) {
    csl.issue = b.issue;
    ris.IS = b.issue;
  }
  for (const name of [
    ...(explicit ? types[type][2].split(" ") : []),
    "DOI",
    "URL",
  ]) {
    const [, property, tag] = fields[name];
    const value = b[key(name)] || (name === "DOI" && (b.doi || b["extra:DOI"]));
    if (!value) continue;
    csl[property] = value;
    if (name === "page") {
      const parts = value.split(/\s*[-–—]\s*/);
      if (parts.length === 2) {
        ris.SP = parts[0];
        ris.EP = parts[1];
        continue;
      }
    }
    ris[name === "event" ? "T3" : tag] = value;
  }
  return { csl, ris };
}
