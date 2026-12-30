import { medium, mediumLabels } from "./copy-medium.js";
import Papa from "papaparse";
import { zipSync, unzipSync, strToU8, strFromU8 } from "fflate";

export const fields = {
  title:
    "العنوان|Title|اسم الكتاب|عنوان الكتاب|اسم المقتنى|عنوان|Book title|Book name|اسم المرجع|اسم المجلة|العنوان الرئيسي",
  author:
    "المؤلف|Author|الكاتب|Authors|مؤلف الكتاب|اسم المؤلف|اسم الكاتب|المؤلفون|Writer|Author name|Book author",
  type: "النوع|Type",
  medium: "نوع النسخة|Copy format|صيغة النسخة|Medium",
  isbn: "الرقم الدولي|ISBN|ISBN13|ISSN",
  barcode: "الباركود|Barcode|رمز شريطي",
  publisher: "الناشر|Publisher|دار النشر|Puplisher|Publishing house|اسم الناشر",
  year: "تاريخ النشر|Published|Year|سنة النشر|سنة الإصدار|تاريخ الإصدار|عام النشر|Publication year|Publication date|Year published",
  edition: "الطبعة|Edition|الإصدار",
  issue: "رقم العدد|Issue",
  pages: "عدد الصفحات|Pages",
  publicationCountry: "بلد النشر|Publication country|Country of publication|دولة النشر|Pays de publication|País de publicación",
  readingFinished: "تاريخ إتمام القراءة|Date read|Reading completion date|Finished reading|تاريخ انتهاء القراءة|تاريخ القراءة|Date de fin de lecture|Fecha de lectura",
  language: "اللغة|Language",
  location: "المكان|Location|الرف|الموقع",
  status: "حالة القراءة|Status|مقروء",
  rating: "التقييم|Rating|النجوم|Stars",
  acquisition: "طريقة الحصول|Acquisition method|طريقة الاقتناء|Acquisition",
  purchase:
    "تاريخ الحصول|Acquisition date|تاريخ الشراء|Purchase date|Date purchased|تاريخ الاقتناء",
  cost: "سعر الكتاب|Book price|تكلفة الشراء|Purchase cost|السعر|سعر|Cost price|قيمة الكتاب|سعر المقتنى|Price|التكلفة|سعر الشراء|القيمة|الثمن|Amount",
  currency: "العملة|Currency",
  source:
    "مصدر الاقتناء|Source|المصدر|مصدر الشراء|مكان الشراء|البائع|Vendor|Seller|Purchased from",
  condition: "حالة النسخة|Condition",
  notes: "ملاحظات|Notes|الملاحظات|Remarks|Comments",
  ddc: "تصنيف ديوي|Dewey Decimal|DDC|Dewey|رقم ديوي|ديوي|تصنيف ديوي العشري|Dewey Decimal Classification",
  lcc: "تصنيف مكتبة الكونغرس|Library of Congress Classification|LCC|LC Classification|تصنيف الكونجرس|تصنيف الكونغرس",
  callNumber: "رقم الطلب|Call number|رقم الاستدعاء|رقم النداء|رمز الاستدعاء",
  serial: "الرقم التسلسلي|Serial number|ت|م|S|No|الرقم|رقم الكتاب|Sequence|ID",
  translator: "المترجم|Translator|مترجم الكتاب|ترجمة|Translated by",
  contributors:
    "المساهمون|Contributors|تحقيق، جمع، تحرير، إشراف، مراجعة، تقديم|تحقيق|المحقق|المحرر|Editor|Edited by",
  volumes:
    "عدد المجلدات|Number of volumes|الأجزاء|Volumes|عدد الأجزاء|المجلدات|الجزء|Volume|عدد المجلدات والأجزاء|Volume count|Total volumes|No. of volumes",
  copies: "عدد النسخ|Copies|Quantity|Qty|Number of copies",
  original: "نسخة أصلية|Original|أصلية",
  photocopy: "نسخة مصورة|Photocopy|مصورة|Copy",
  work: "عنوان العمل الموحد|Uniform title",
  authority: "أسماء أخرى للمؤلف|Author aliases",
  series: "المجموعة أو الدورية|Series",
  part: "رقم الجزء|Part number",
  totalParts: "إجمالي الأجزاء|Total parts",
  contents: "فهرس المحتويات|Contents",
  visual: "علامات بصرية|Visual clues",
  temporary: "الموقع المؤقت|Temporary location",
  bequest: "وصية المقتنى|Bequest",
  cover: "رابط الغلاف|Cover URL",
  ownedVolumes: "المجلدات الموجودة|Volumes held|Owned volumes|المجلدات المتوفرة",
};
export const choices = {
  acquisition: [
    "غير محدد|Unknown",
    "شراء|Purchase|Purchased|شراء شخصي",
    "هدية|Gift",
    "تبادل|Exchange",
    "إرث|Inheritance|ميراث",
    "تبرع|Donation",
    "أخرى|Other",
  ],
  medium: mediumLabels,
  type: ["كتاب|Book", "مجلة|Magazine", "مرجع|Reference"],
  status: [
    "غير مقروء|Unread|لا|No",
    "قيد القراءة|Reading",
    "مقروء|Read|نعم|Yes",
  ],
  condition: ["غير محدد|Unknown", "جديد|New", "مستعمل|Used"],
};
const keys = Object.keys(fields);
export const norm = (s) =>
  String(s ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\u064b-\u065fـ]/g, "")
    .replace(/[آأإ]/g, "ا")
    .replace(/[٠-٩]/g, (n) => n.charCodeAt(0) - 1632);
export function normalizeCopy(b) {
  // Older records only had a purchase date.
  if (
    (!b.acquisition && b.purchase) ||
    ((!b.acquisition || b.acquisition === "0") && b.cost)
  )
    b.acquisition = "1";
  if (b.rating) b.rating = /^[1-5]$/.test(norm(b.rating)) ? norm(b.rating) : "";
  return b;
}
const matches = (labels, s) =>
  labels.split("|").some((x) => norm(x) === norm(s));
const xml = (s) =>
  String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const w = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
export function extraKeys(items) {
  return [
    ...new Set(
      items.flatMap((b) =>
        Object.keys(b).filter((k) => k.startsWith("extra:") && k.length > 6),
      ),
    ),
  ];
}
export function extraKey(header) {
  const label = cell(header).replace(/\s+/g, " ");
  return label ? "extra:" + label : "";
}
function word(rows, ar) {
  const table = rows
    .map(
      (row) =>
        "<w:tr>" +
        row
          .map(
            (cell) =>
              `<w:tc><w:p>${ar ? "<w:pPr><w:bidi/></w:pPr>" : ""}<w:r><w:t>${xml(cell)}</w:t></w:r></w:p></w:tc>`,
          )
          .join("") +
        "</w:tr>",
    )
    .join("");
  return wordPackage(      `<w:document xmlns:w="${w}"><w:body><w:tbl><w:tblPr>${ar ? "<w:bidiVisual/>" : ""}<w:tblW w:w="5000" w:type="pct"/></w:tblPr><w:tblGrid>${rows[0].map(() => '<w:gridCol w:w="790"/>').join("")}</w:tblGrid>${table}</w:tbl><w:sectPr><w:pgSz w:w="23812" w:h="16838" w:orient="landscape"/><w:pgMar w:left="720" w:right="720" w:top="720" w:bottom="720"/></w:sectPr></w:body></w:document>`);
}
export function wordPackage(documentXml){
  return zipSync({
    "[Content_Types].xml": strToU8(
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    ),
    "_rels/.rels": strToU8(
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    ),
    "word/document.xml": strToU8(
documentXml,
    ),
  });
}
export async function save(
  items,
  format,
  t,
  extras = extraKeys(items),
  filename = "eLibrary",
) {
  // Preserve the bilingual import contract regardless of the display pack.
  if(t("ar|en")==="en") t=label=>label.split("|")[1];
  const columns = [...keys, ...extras];
  const rows = [
    columns.map((k) => (k.startsWith("extra:") ? k.slice(6) : t(fields[k]))),
    ...items.map((b) =>
      columns.map((k) =>
        choices[k]
          ? t(choices[k][k === "medium" ? medium(b) : b[k] || 0])
          : k === "cover" && !b.cover?.startsWith("https:")
            ? ""
            : String(b[k] ?? ""),
      ),
    ),
  ];
  let data;
  if (format === "xlsx") {
    const write = (await import("write-excel-file/browser")).default;
    data = await write(
      rows.map((row) => row.map((value) => ({ value, type: String }))),
      { columns: columns.map(() => ({ width: 22 })) },
    ).toBlob();
  } else if (format === "docx") data = word(rows, t("ar|en") === "ar");
  else if (format === "csv")
    data = "\ufeff" + Papa.unparse(rows, { escapeFormulae: true });
  else data = JSON.stringify(items);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data]));
  a.download = filename + "." + format;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export async function read(file) {
  const ext = file.name.split(".").pop().toLowerCase();
  if (ext !== "json" && file.size > 30000000) throw Error();
  if (ext === "xlsx")
    return (await import("read-excel-file/browser")).default(file);
  if (ext === "docx") {
    const doc = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: (f) =>
        f.name === "word/document.xml" && f.originalSize < 30000000,
    });
    const root = new DOMParser().parseFromString(
      strFromU8(doc["word/document.xml"]),
      "application/xml",
    );
    const nodes = (el, key) => Array.from(el.getElementsByTagNameNS(w, key));
    return nodes(root, "tbl").map((table, index) => ({
      sheet: String(index + 1),
      data: nodes(table, "tr").map((row) =>
        nodes(row, "tc").map((cell) =>
          nodes(cell, "t")
            .map((n) => n.textContent)
            .join(""),
        ),
      ),
    }));
  } else if (["json","ris","bib","bibtex"].includes(ext)) {
    let data = ext==="json"?JSON.parse(await file.text()):await file.text();
    const references = ext !== "json" || (Array.isArray(data) && data.length > 0 &&
      data.every(r => !r?.syncId && /^[a-z][a-z_-]*$/.test(r?.type || "")) &&
      data.some(r => Array.isArray(r.author) || r.issued || r.DOI || r.id !== undefined || !("medium" in r || "status" in r)));
    if(references){
      const {parseReferences}=await import("./exchange.js");
      data=parseReferences(data,ext);
    }
    const columns = [...keys, ...extraKeys(data)];
    return [
      {
        sheet: references ? (ext==="json"?"CSL JSON":ext.toUpperCase()):"JSON",
        references,
        data: [columns, ...data.map((b) => columns.map((k) => b[k]))],
        fixed: true,
      },
    ];
  }
  const text = await file.text();
  let result = Papa.parse(text);
  if (result.errors.some((e) => e.code === "UndetectableDelimiter")) {
    const line = text
      .split(/\r?\n/)
      .slice(0, 100)
      .sort((a, b) => b.split(/[,;\t]/).length - a.split(/[,;\t]/).length)[0];
    result = Papa.parse(text, { delimiter: Papa.parse(line).meta.delimiter });
  }
  return [{ sheet: "CSV", data: result.data }];
}

const headerText = (s) => norm(s).replace(/[^\p{L}\p{N}]/gu, "");
const aliases = new Map();
for (const key of keys) {
  for (const name of [key, ...fields[key].split("|")])
    aliases.set(headerText(name), key);
}
function fieldFor(value) {
  if (typeof value !== "string") return "";
  const match = aliases.get(headerText(value));
  if (match) return match;
  for (const part of value.split(/[\/|()\n]/)) {
    const key = aliases.get(headerText(part));
    if (key) return key;
  }
  return "";
}
export function transpose(rows) {
  const width = rows.reduce((n, row) => Math.max(n, row.length), 0);
  return Array.from({ length: width }, (_, i) => rows.map((row) => row[i]));
}
export function detect(table) {
  let best = { score: 0, header: 0, vertical: false };
  function consider(row, header, vertical) {
    const known = new Set(row.map(fieldFor).filter(Boolean));
    const score = known.size + (known.has("title") ? keys.length : 0);
    if (score > best.score) best = { score, header, vertical };
  }
  table.data.forEach((row, i) => consider(row, i, false));
  if (!table.fixed) {
    const width = table.data.reduce((n, row) => Math.max(n, row.length), 0);
    for (let i = 0; i < width; i++)
      consider(
        table.data.map((row) => row[i]),
        i,
        true,
      );
  }
  table.rows = best.vertical ? transpose(table.data) : table.data;
  table.vertical = best.vertical;
  table.header = best.score ? best.header : -1;
  autoMap(table);
  table.enabled = table.mapping.includes("title");
  return table;
}
export function autoMap(table) {
  const width = table.rows.reduce((n, r) => Math.max(n, r.length), 0);
  const seen = new Set();
  table.mapping = Array.from({ length: width }, (_, i) => {
    const raw = table.rows[table.header]?.[i];
    const field = table.fixed ? raw : fieldFor(raw) || extraKey(raw);
    if (seen.has(field)) {
      if (!["volumes","publicationCountry","readingFinished"].includes(field) || seen.has(extraKey(raw))) return "";
      seen.add(extraKey(raw));
      return extraKey(raw);
    }
    seen.add(field);
    return field;
  });
}
export const cell = (v) =>
  v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? "").trim();
function prepare(b, language, sourceLabel) {
  if (!b.language && language) b.language = language;
  if (b.cost) {
    const price = b.cost
      .replace(/[٠-٩]/g, (n) => n.charCodeAt(0) - 1632)
      .replace("٫", ".")
      .match(/^([^\d.,+-]*?)\s*(\d+(?:\.\d+)?)\s*([^\d.,+-]*)$/u);
    if (price && (!price[1] || !price[3])) {
      b.cost = price[2];
      if (!b.currency) b.currency = (price[1] || price[3]).trim();
    } else if (!/^\d+(\.\d+)?$/.test(b.cost)) {
      b.notes = [b.notes, "قيمة الشراء / Price: " + b.cost]
        .filter(Boolean)
        .join(" · ");
      b.cost = "";
    }
  }
  if (
    !b.acquisition &&
    !b.cost &&
    /^(اهداء|هديه|هدية|gift)\s*(من|from|$)/i.test(norm(b.source || b.notes))
  )
    b.acquisition = "2";
  if (
    !b.acquisition &&
    b.source &&
    /^(مصدرالشراء|مكانالشراء|البائع|vendor|seller|purchasedfrom)$/.test(
      sourceLabel,
    )
  )
    b.acquisition = "1";
  return normalizeCopy(b);
}
export function extract(table) {
  const name = norm(table.sheet);
  const language = /عربي|arabic/.test(name)
    ? "العربية"
    : /انجليز|انكليز|english/.test(name)
      ? "English"
      : "";
  const result = { books: [], missing: 0, flagged: [] };
  if (!table.mapping.includes("title")) return result;
  const sourceLabel = headerText(
    table.rows[table.header]?.[table.mapping.indexOf("source")],
  );
  for (let i = table.header + 1; i < table.rows.length; i++) {
    const row = table.rows[i],
      b = {};
    if (
      !table.fixed &&
      fieldFor(row[table.mapping.indexOf("title")]) === "title" &&
      row.filter((v, j) => fieldFor(v) && fieldFor(v) === table.mapping[j])
        .length >= 2
    )
      continue;
    table.mapping.forEach((key, j) => {
      if (!key) return;
      const v = cell(row[j]);
      if (!v && !key.startsWith("extra:")) return;
      if (choices[key]) {
        const index = choices[key].findIndex(
          (label, n) => matches(label, v) || String(n) === norm(v),
        );
        b[key] = String(Math.max(0, index));
      } else b[key] = v;
    });
    if (!b.title) {
      if (
        Object.keys(b).some(
          (k) => !["serial", "original", "photocopy"].includes(k),
        )
      )
        result.missing++;
      continue;
    }
    if (table.fixed) {
      result.books.push(normalizeCopy(b));
      continue;
    }
    if (norm(b.title) === "0") result.flagged.push(i + 1);
    if (
      !table.fixed &&
      b.photocopy &&
      /^\d+$/.test(norm(b.photocopy)) &&
      !b.copies &&
      headerText(
        table.rows[table.header]?.[table.mapping.indexOf("photocopy")],
      ) === "copy"
    ) {
      b.copies = b.photocopy;
      delete b.photocopy;
    }
    for (const k of ["original", "photocopy"])
      if (/^[ü✓✔☑x]$/i.test(b[k])) b[k] = "✓";
    result.books.push(prepare(b, language, sourceLabel));
  }
  return result;
}

export function reportWord(lines) {
  const paragraphs = lines.flatMap((line)=>line.split("\n")).map((line,i)=>{
    const rtl=/[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(line.match(/\p{L}/u)?.[0]||"");
    return `<w:p><w:pPr>${rtl?"<w:bidi/>":""}<w:spacing w:after="180"/></w:pPr><w:r><w:rPr>${i?"":"<w:b/><w:bCs/><w:color w:val='10584F'/>"}<w:sz w:val="${i?24:36}"/><w:szCs w:val="${i?26:36}"/>${rtl?"<w:rtl/>":""}</w:rPr><w:t xml:space="preserve">${xml(line.replace(/[\u0000-\u0008\u000b-\u001f]/g,""))}</w:t></w:r></w:p>`;
  }).join("");
  return wordPackage(`<w:document xmlns:w="${w}"><w:body>${paragraphs}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>`);
}
