import assert from "node:assert/strict";
import { detect, extract } from "./formats.js";
const sheets = [
  {
    sheet: "كتب عربية",
    data: [
      ["فهرس"],
      [],
      [
        "القيمة",
        "الناشر",
        "عنوان الكتاب",
        "مترجم الكتاب",
        "عدد النسخ",
        "مؤلف الكتاب",
        "تاريخ الشراء",
        "نسخة أصلية",
      ],
      ["٤٥٫٥٠", "دار مثال", "ألف", "س", "2", "ع", new Date("2024-03-05"), "ü"],
      ["القيمة", "الناشر", "عنوان الكتاب"],
      [null, null, null, null, null, null, null, "ü"],
    ],
  },
  {
    sheet: "English",
    data: [
      ["Info", "Book Title", "Beta", "Gamma"],
      ["", "Puplisher", "House", "Press"],
      ["", "Price", "USD 15", ""],
      ["", "Vendor", "Shop", "Gift from a friend"],
      ["", "Copy", 2, "X"],
    ],
  },
].map(detect);
assert.equal(sheets[0].header, 2);
assert.equal(sheets[1].vertical, true);
assert.equal(sheets[1].header, 1);
const [a, b, c] = sheets.flatMap((table) => extract(table).books);
assert.equal(a.purchase, "2024-03-05");
assert.equal(a.author, "ع");
assert.equal(a.original, "✓");
assert.equal(a.cost, "45.50");
assert.equal(a.translator, "س");
assert.equal(b.title, "Beta");
assert.equal(b.copies, "2");
assert.equal(b.publisher, "House");
assert.equal(b.currency, "USD");
assert.equal(c.acquisition, "2");
assert.equal(c.photocopy, "✓");
console.log("Import detection passed");
