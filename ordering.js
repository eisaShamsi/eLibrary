import { norm } from "./formats.js";
import { sortCatalog } from "./classification.js";
// The first seven positions are persisted in existing profiles.
export const orders = [
  "الأحدث إضافة|Newest added",
  "الأقدم إضافة|Oldest added",
  "العنوان أ ← ي|Title A–Z",
  "المؤلف أ ← ي|Author A–Z",
  "ديوي|Dewey",
  "الكونغرس|LCC",
  "رقم الطلب|Call number",
  "العنوان ي ← أ|Title Z–A",
  "المؤلف ي ← أ|Author Z–A",
  "الأحدث حصولًا|Acquired newest",
  "الأقدم حصولًا|Acquired oldest",
  "أحدث تحديث للغلاف|Recently updated covers",
  "الأغلفة المتوفرة أولًا|With covers first",
  "بلا غلاف أولًا|Missing covers first",
  "الأعلى تقييمًا|Highest rated",
  "الأحدث نشرًا|Newest publication",
  "الأقدم نشرًا|Oldest publication",
  "المكان والرف|Location and shelf",
  "حالة القراءة|Reading status",
  "الناشر|Publisher",
  "الرقم التسلسلي|Serial number",
  "آخر تعديل|Last modified",
];
function dateKey(value) {
  const s = norm(value);
  const iso = s.match(/^(\d{4})(?:[-/.](\d{1,2})[-/.](\d{1,2}))?(?:t.*)?$/);
  const local = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (!iso && !local) return;
  const [y, m, d] = iso
    ? [+iso[1], +(iso[2] || 1), +(iso[3] || 1)]
    : [+local[3], +local[2], +local[1]];
  const stamp = Date.UTC(y, m - 1, d);
  return new Date(stamp).getUTCMonth() === m - 1 && d >= 1 ? stamp : undefined;
}
export function sortBooks(rows, mode, en, hasCover, locale) {
  const n = Number(mode);
  if (!n) return;
  if (n === 1) {
    rows.reverse();
    return;
  }
  if (n >= 4 && n <= 6) {
    sortCatalog(rows, ["ddc", "lcc", "callNumber"][n - 4]);
    return;
  }
  const collator = new Intl.Collator(locale || (en ? "en" : "ar"), {
    numeric: true,
    sensitivity: "base",
  });
  const key = (b) => {
    switch (n) {
      case 2:
      case 7:
        return norm(b.title);
      case 3:
      case 8:
        return norm(b.author);
      case 9:
      case 10:
        return dateKey(b.purchase);
      case 11:
        return hasCover(b) ? b.coverUpdatedAt || 0 : undefined;
      case 12:
      case 13:
        return Number(hasCover(b));
      case 14:
        return Number(b.rating) || undefined;
      case 15:
      case 16:
        return Number(norm(b.year).match(/\d{4}/)?.[0]) || undefined;
      case 17:
        return norm(b.location);
      case 18:
        return Number(b.status || 0);
      case 19:
        return norm(b.publisher);
      case 20:
        return norm(b.serial);
      case 21:
        return parseInt(b.rev) || undefined;
    }
  };
  const values = new Map(rows.map((b) => [b, key(b)]));
  const direction = [7, 8, 9, 11, 12, 14, 15, 21].includes(n) ? -1 : 1;
  const missing = (v) => v == null || v === "";
  rows.sort((a, b) => {
    const x = values.get(a),
      y = values.get(b);
    if (missing(x) || missing(y))
      return Number(missing(x)) - Number(missing(y));
    return direction * (typeof x === "number" ? x - y : collator.compare(x, y));
  });
}
