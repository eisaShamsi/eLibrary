export const models = {
  ara: "العربية",
  eng: "English",
  fra: "Français",
  spa: "Español",
  deu: "Deutsch",
  ita: "Italiano",
  por: "Português",
  rus: "Русский",
  hin: "हिन्दी",
  urd: "اردو",
  fas: "فارسی",
  tur: "Türkçe",
  chi_sim: "简体中文",
  jpn: "日本語",
  kor: "한국어",
  heb: "עברית",
  ben: "বাংলা",
  ind: "Bahasa Indonesia",
};
export function languagePicker(host, t) {
  const row = document.createElement("div");
  row.className = "ocrLanguages";
  row.innerHTML = `<label>${t("لغة النص|Text language")}<select dir="auto"></select></label><label>${t("لغة ثانية اختيارية|Optional second language")}<select dir="auto"></select></label>
  <small>${t("يعمل التعرّف على جهازك. قد يلزم اتصال لتنزيل حزمة اللغة أول مرة. راجع النص قبل الاستشهاد به.|Recognition runs locally. First use may require a language download. Verify text before citing.")}</small>`;
  const [first, second] = row.querySelectorAll("select");
  second.add(new Option("—", ""));
  for (const [key, name] of Object.entries(models)) {
    for (const el of [first, second]) el.add(new Option(name, key));
  }
  first.value = "ara";
  second.value = "eng";
  host.append(row);
  return () => [...new Set([first.value, second.value].filter(Boolean))];
}
export async function startOCR(languages) {
  const base = new URL("./scan/", document.baseURI).href;
  const { createWorker } = await import("tesseract.js");
  // Some worker versions signal language-load failures only through errorHandler.
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(Error("OCR timeout")), 90000);
    createWorker(languages, 1, {
      workerPath: base + "worker.min.js",
      corePath: base + "tesseract-core-lstm.wasm.js",
      langPath: base,
      workerBlobURL: false,
      errorHandler: reject,
    })
      .then(resolve, reject)
      .finally(() => clearTimeout(timeout));
  });
}
