// Search-only folding. Never use these forms to merge records or identify a person.
const special = /[۰-۹٠-٩०-९০-৯௦-௯൦-൯๐-๙０-９]/g;
export function westernDigits(text) {
  return text.replace(special, (c) => {
    const n = c.charCodeAt(0);
    return String((n - (n >= 0x966 && n < 0xe50 ? 6 : 0)) % 16);
  });
}
const variants = {
  ک: "ك",
  ی: "ي",
  ے: "ي",
  ى: "ي",
  ٱ: "ا",
  ß: "ss",
  ς: "σ",
  œ: "oe",
  æ: "ae",
  ł: "l",
  ø: "o",
  đ: "d",
  ı: "i",
};
export function foldScript(text) {
  return westernDigits(text).replace(
    /[کیےىٱßςœæłøđı\u200c\u200d\u05b0-\u05bd\u05bf\u05c1\u05c2\u05c7\u30a1-\u30f6]/gu,
    (c) =>
      variants[c] ??
      (c >= "ァ" && c <= "ヶ" ? String.fromCharCode(c.charCodeAt(0) - 96) : ""),
  );
}
export function catalogKey(text) {
  return foldScript(
    String(text ?? "")
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[آأإ]/g, "ا")
      .replace(/[\u064b-\u065f\u0670ـ]/gu, "")
      .replace(/\p{Script=Latin}\p{M}*/gu, (c) =>
        c.normalize("NFD").replace(/\p{M}/gu, ""),
      )
      .replace(/[’‘ʼ]/g, "'")
      .replace(/\s+/gu, " ")
      .trim(),
  );
}
