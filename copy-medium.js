// The bibliographic type (book, magazine, reference) is independent of its carrier.
export const audioFormats = ["MP3", "M4A", "M4B", "WAV", "OGG"];
export const textFormats = ["PDF", "EPUB", "TXT"];
export const mediumLabels = [
  "ورقية|Print|ورقي|Paper|Printed",
  "رقمية|Digital|رقمي|إلكترونية|إلكتروني|Ebook|E-book",
  "مسموعة|Audio|مسموع|صوتية|صوتي|كتاب مسموع|Audiobook|Audio book",
];
export function medium(b) {
  const d = b.digital;
  if (d?.hash) return audioFormats.includes(d.format) ? "2" : "1";
  if (b.medium === "2" || b.medium === "1") return b.medium;
  if (d?.url) {
    try {
      const u = new URL(d.url);
      if (
        /(^|\.)audible\.(com|co\.uk|com\.au|ca|fr|de|it|es|in|co\.jp|com\.br)$/i.test(
          u.hostname,
        ) ||
        /\.(mp3|m4a|m4b|wav|ogg)$/i.test(u.pathname) ||
        (u.hostname === "books.apple.com" && /\/audiobook\//i.test(u.pathname))
      )
        return "2";
    } catch {}
    return "1";
  }
  return "0";
}
export function section(b) {
  const m = medium(b);
  if (m === "2") return "audio";
  if (m === "1") return "digital";
  return ["1", "2"].includes(String(b.type)) ? String(b.type) : "0";
}
export function copyLabel(b, t) {
  const label = t(mediumLabels[medium(b)]);
  return b.digital?.format && b.digital.format !== "Web"
    ? label + " · " + b.digital.format
    : label;
}
