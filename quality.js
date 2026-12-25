import { clean, blank } from "./metadata.js";
import { hasCover, safeCover } from "./covers.js";
export function validISBN(value) {
  const s = clean(value);
  if (/^\d{9}[\dX]$/.test(s))
    return (
      [...s].reduce((n, x, i) => n + (10 - i) * (x === "X" ? 10 : +x), 0) %
        11 ===
      0
    );
  return (
    /^97[89]\d{10}$/.test(s) &&
    [...s].reduce((n, x, i) => n + (i % 2 ? 3 : 1) * Number(x), 0) % 10 === 0
  );
}
export const core = ["title", "author", "publisher", "year", "language"];
export function measures(b, bad = new Set()) {
  return [
    core.filter((k) => !blank(b[k])).length / core.length,
    Number(hasCover(b) && !bad.has(b.cover)),
    blank(b.isbn) ? null : Number(validISBN(b.isbn)),
    Number([b.ddc, b.lcc, b.callNumber].some((v) => !blank(v))),
    Number(!blank(b.location)),
  ];
}
export const percent = (values) => {
  const usable = values.filter((v) => v != null);
  return usable.length
    ? Math.round((100 * usable.reduce((a, b) => a + b, 0)) / usable.length)
    : null;
};
export async function inspectImage(url) {
  if (!safeCover(url)) return false;
  const img = new Image();
  img.referrerPolicy = "no-referrer";
  return new Promise((resolve) => {
    const done = (ok) => {
      clearTimeout(timer);
      img.onload = img.onerror = null;
      img.removeAttribute("src");
      resolve(ok);
    };
    const timer = setTimeout(() => done(false), 7000);
    img.onerror = () => done(false);
    img.onload = () => done(img.naturalWidth > 1 && img.naturalHeight > 1);
    img.src = url;
  });
}
