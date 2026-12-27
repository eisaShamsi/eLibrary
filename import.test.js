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

import { choose, additions } from "./metadata.js";
const original = {
  title: "عنوان",
  author: "مؤلف",
  year: "2010",
  cover: "data:image/jpeg;base64,xyz",
  location: "A",
};
const suggestion = {
  ...original,
  authors: ["مؤلف"],
  cover: "https://example.org/cover",
  pages: 111,
  location: "B",
};
assert.deepEqual(additions(original, suggestion), { pages: "111" });
assert.equal(choose(original, [suggestion, suggestion]), undefined);
assert.equal(choose(original, [{ ...suggestion, year: "2011" }]), undefined);
assert.equal(
  choose(original, [{ ...suggestion, title: "عنوان آخر" }]),
  undefined,
);
assert.equal(
  choose({ title: "عنوان", author: "مؤلف" }, [
    { ...suggestion, multiple: true },
  ]).pages,
  undefined,
);

import { eligible } from "./metadata.js";
assert(eligible({ title: "عنوان" }));
assert.equal(choose({ title: "عنوان" }, [suggestion]), undefined);
assert.equal(
  choose({ title: "عنوان", year: "2010" }, [suggestion]).author,
  "مؤلف",
);
assert.equal(
  choose({ title: "عنوان", year: "2010" }, [{ ...suggestion, manual: true }]),
  undefined,
);
const combined = choose({ isbn: "0-306-40615-2" }, [
  { exactISBN: true, title: "Book", cover: "https://example.org/a" },
  { isbn: "9780306406157", pages: 245, cover: "https://example.org/b" },
  { isbn: "9780140328721", year: "2001" },
]);
assert.equal(combined.pages, "245");
assert.equal(combined.year, undefined);
assert.equal(combined.covers.length, 2);

const conflict = choose({ isbn: "9780306406157" }, [
  { exactISBN: true, year: "2010", publisher: "دار", pages: 101 },
  { isbn: "0-306-40615-2", year: "2010-02-01", pages: 120, edition: "1" },
]);
assert.equal(conflict.pages, undefined);
assert.equal(conflict.review, true);
assert.equal(conflict.year, "2010");
assert.equal(conflict.edition, "1");
assert.deepEqual(
  additions(
    { author: "  ", publisher: "دار" },
    {
      author: "مؤلف",
      publisher: "جهة أخرى",
      year: " ",
      pages: -2,
      location: "رف",
      purchase: "2020",
      cost: 12,
      notes: "ملاحظات",
      rating: "5",
    },
  ),
  { author: "مؤلف" },
);

for (const label of [
  "الأجزاء",
  "Volumes",
  "عدد المجلدات",
  "Number of volumes",
  "Volume count",
]) {
  const table = detect({
    sheet: "Test",
    data: [
      ["Title", label, "Copies"],
      ["Test", "٣ + ملحق", 2],
    ],
  });
  const [row] = extract(table).books;
  assert.equal(row.volumes, "٣ + ملحق");
  assert.equal(row.copies, "2");
}
const overlapping = extract(
  detect({
    sheet: "Test",
    data: [
      ["Title", "عدد المجلدات", "الأجزاء"],
      ["Test", 4, "1–3"],
    ],
  }),
).books[0];
assert.equal(overlapping.volumes, "4");
assert.equal(overlapping["extra:الأجزاء"], "1–3");
