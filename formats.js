import Papa from "papaparse";
import { zipSync, unzipSync, strToU8, strFromU8 } from "fflate";

export const fields = {
  title: "العنوان|Title|اسم الكتاب|عنوان الكتاب",
  author: "المؤلف|Author|الكاتب|Authors",
  type: "النوع|Type",
  isbn: "الرقم الدولي|ISBN|ISBN13|ISSN",
  publisher: "الناشر|Publisher|دار النشر",
  year: "تاريخ النشر|Published|Year|سنة النشر",
  edition: "الطبعة|Edition|الإصدار",
  issue: "رقم العدد|Issue",
  pages: "عدد الصفحات|Pages",
  language: "اللغة|Language",
  location: "المكان|Location|الرف|الموقع",
  status: "حالة القراءة|Status|مقروء",
  rating: "التقييم|Rating|النجوم|Stars",
  acquisition: "طريقة الحصول|Acquisition method|طريقة الاقتناء|Acquisition",
  purchase: "تاريخ الحصول|Acquisition date|تاريخ الشراء|Purchase date",
  cost: "تكلفة الشراء|Purchase cost|السعر|Price|التكلفة|سعر الشراء",
  currency: "العملة|Currency",
  source: "مصدر الاقتناء|Source|المصدر",
  condition: "حالة النسخة|Condition",
  notes: "ملاحظات|Notes",
  cover: "رابط الغلاف|Cover URL",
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
  if (!b.acquisition && (b.purchase || b.cost)) b.acquisition = "1";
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
  return zipSync({
    "[Content_Types].xml": strToU8(
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    ),
    "_rels/.rels": strToU8(
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    ),
    "word/document.xml": strToU8(
      `<w:document xmlns:w="${w}"><w:body><w:tbl><w:tblPr>${ar ? "<w:bidiVisual/>" : ""}<w:tblW w:w="5000" w:type="pct"/></w:tblPr><w:tblGrid>${keys.map(() => '<w:gridCol w:w="1060"/>').join("")}</w:tblGrid>${table}</w:tbl><w:sectPr><w:pgSz w:w="23812" w:h="16838" w:orient="landscape"/><w:pgMar w:left="720" w:right="720" w:top="720" w:bottom="720"/></w:sectPr></w:body></w:document>`,
    ),
  });
}
export async function save(items, format, t) {
  const rows = [
    keys.map((k) => t(fields[k])),
    ...items.map((b) =>
      keys.map((k) =>
        choices[k]
          ? t(choices[k][b[k] || 0])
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
      { columns: keys.map(() => ({ width: 22 })) },
    ).toBlob();
  } else if (format === "docx") data = word(rows, t("ar|en") === "ar");
  else if (format === "csv")
    data = "\ufeff" + Papa.unparse(rows, { escapeFormulae: true });
  else data = JSON.stringify(items);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([data]));
  a.download = "eLibrary." + format;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export async function read(file) {
  const ext = file.name.split(".").pop().toLowerCase();
  if (ext !== "json" && file.size > 30000000) throw Error();
  let rows;
  if (ext === "xlsx")
    rows = await (await import("read-excel-file/browser")).readSheet(file);
  else if (ext === "docx") {
    const doc = unzipSync(new Uint8Array(await file.arrayBuffer()), {
      filter: (f) =>
        f.name === "word/document.xml" && f.originalSize < 30000000,
    });
    const root = new DOMParser().parseFromString(
      strFromU8(doc["word/document.xml"]),
      "application/xml",
    );
    const nodes = (el, key) => Array.from(el.getElementsByTagNameNS(w, key));
    rows = nodes(nodes(root, "tbl")[0], "tr").map((row) =>
      nodes(row, "tc").map((cell) =>
        nodes(cell, "t")
          .map((n) => n.textContent)
          .join(""),
      ),
    );
  } else if (ext === "json") {
    const data = JSON.parse(await file.text());
    rows = [keys, ...data.map((b) => keys.map((k) => b[k]))];
  } else
    rows = Papa.parse(await file.text(), { skipEmptyLines: "greedy" }).data;
  const headers = rows
    .shift()
    .map((h) => keys.find((k) => matches(fields[k] + "|" + k, h)));
  if (!headers.includes("title")) throw Error();
  return rows.map((row) => {
    const b = {};
    headers.forEach((k, i) => {
      if (!k) return;
      const v =
        row[i] instanceof Date
          ? row[i].toISOString().slice(0, 10)
          : String(row[i] ?? "").trim();
      if (choices[k]) {
        const n = choices[k].findIndex(
          (label, j) => matches(label, v) || String(j) === v,
        );
        b[k] = String(Math.max(0, n));
      } else b[k] = v;
    });
    return normalizeCopy(b);
  });
}
