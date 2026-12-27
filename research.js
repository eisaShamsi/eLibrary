import "./library-search.css";
import {
  researchDB as db,
  visibleQuotes,
  removeQuote,
  changedQuotes,
} from "./quotation-store.js";
import { backupPanel } from "./quote-backup.js";
import { digest, pageCanvas, pdfTask, readText } from "./digital-read.js";
import { readingFile } from "./digital.js";
import { pages } from "./reading-view.js";
import { textFormats } from "./copy-medium.js";
import { languagePicker, startOCR } from "./ocr-languages.js";
import { pdfText, searchKey } from "./passages.js";
import { countText } from "./regional.js";

export async function verified(d, signal) {
  const file = await readingFile(d, false);
  if (file.size !== d.bytes || (await digest(file, signal)) !== d.hash)
    throw Error("unavailable");
  return file;
}
export async function cached(d) {
  try {
    const row = await db.files.get(d.hash);
    if (row?.format === d.format && row.bytes === d.bytes && row.version === 1)
      return row;
  } catch {
    /* Search can still read the original if storage is unavailable. */
  }
}
async function buildFile(d, langs, signal, progress, getWorker) {
  const file = await verified(d, signal);
  signal.throwIfAborted();
  const sections = [],
    keys = [],
    ocr = [];
  let length = 0;
  function append(text) {
    length += text.length;
    if (length > 6000000 || sections.length >= 10000) throw RangeError("size");
    sections.push(text);
    keys.push(searchKey(text));
  }
  if (d.format === "PDF") {
    const task = await pdfTask(file);
    try {
      const doc = await task.promise;
      for (let i = 1; i <= doc.numPages; i++) {
        signal.throwIfAborted();
        progress(i, doc.numPages);
        let text = await pdfText(doc, i);
        if (!text.trim() && langs.length) {
          const worker = await getWorker();
          signal.throwIfAborted();
          const canvas = await pageCanvas(doc, i);
          signal.throwIfAborted();
          const { data } = await worker.recognize(canvas);
          canvas.width = canvas.height = 0;
          text = data.text.trim();
          if (text) ocr.push(i);
        }
        append(text);
        if (i % 8 === 0) await new Promise((r) => setTimeout(r, 0));
      }
    } finally {
      await task.destroy();
    }
  } else {
    const all = pages(await readText(file, d.format));
    for (const [i, text] of all.entries()) {
      signal.throwIfAborted();
      append(text);
      if (i % 40 === 0) {
        progress(i + 1, all.length);
        await new Promise((r) => setTimeout(r, 0));
      }
    }
  }
  signal.throwIfAborted();
  if (!sections.some((x) => x.trim())) throw Error("empty");
  const row = {
    hash: d.hash,
    bytes: d.bytes,
    format: d.format,
    version: 1,
    sections,
    keys,
    ocr,
    models: langs.join("+"),
  };
  // Leave headroom for book edits and recovery points on constrained devices.
  const space = await navigator.storage?.estimate?.().catch(() => null);
  if (space?.quota && space.quota - space.usage < 16 * 1024 ** 2 + 5 * length)
    throw new DOMException("Reserve storage", "QuotaExceededError");
  signal.throwIfAborted();
  await db.files.put(row);
  return row;
}
export function manageResearch(open, t) {
  open(
    t("الفهرس ودفتر الاقتباسات|Index and quotation notebook"),
    '<section id="passages"><form hidden></form></section>',
  );
  const root = document.querySelector("#passages");
  indexPanel(
    root,
    t,
    () => [],
    () => {},
  );
  for (const el of root.querySelectorAll("#textIndex label,#buildIndex"))
    el.hidden = true;
  notebook(root, t);
  root.querySelector("#quotes").open = true;
}
export function indexPanel(root, t, selected, onReset) {
  const panel = document.createElement("details");
  panel.id = "textIndex";
  panel.innerHTML = `<summary>${t("الفهرسة المحلية والتعرّف الضوئي|Local index and OCR")}</summary>
 <small>${t("تُحفظ نسخة نصية غير مشفّرة في المتصفح لكل ملف متاح ضمن التحديد، حتى بعد فصله. لا تُزامَن. احذف الفهرس لتحرير المساحة.|An unencrypted text copy of each available selected file stays in this browser even after unlinking. It is not synced. Clear the index to free space.")}</small>
 <label><input type="checkbox">${t("التعرّف الضوئي على صفحات PDF الخالية من النص (أبطأ)|Run OCR on PDF pages without text (slower)")}</label>
 <div hidden></div>
 <button type="button" id="buildIndex">${t("فهرسة الملفات المحددة|Index selected files")}</button>
 <button type="button" id="stopIndex" hidden>${t("إيقاف بعد الصفحة الحالية|Stop after current page")}</button>
 <button type="button" id="clearIndex">${t("حذف فهرس الجهاز|Clear device index")}</button>
 <small role="status"></small>`;
  root.querySelector("form").after(panel);
  const [build, stop, clear] = panel.querySelectorAll("button"),
    check = panel.querySelector("input"),
    picker = panel.querySelector("div"),
    languages = languagePicker(picker, t),
    status = panel.querySelector("small[role]");
  check.onchange = () => (picker.hidden = !check.checked);
  const failure = t(
    "تعذّر الحفظ. تحقق من المساحة وأذونات المتصفح.|Cannot save. Check storage and browser permissions.",
  );
  let controller;
  root
    .closest("dialog")
    .addEventListener("close", () => controller?.abort(), { once: true });
  stop.onclick = () => controller?.abort();
  clear.onclick = async () => {
    if (
      !confirm(
        t(
          "حذف جميع الفهارس النصية المحلية مع إبقاء الكتب والاقتباسات؟|Clear all local indexes and keep books and quotations?",
        ),
      )
    )
      return;
    onReset();
    try {
      await db.files.clear();
      status.textContent = t("حُذف الفهرس|Index cleared");
    } catch {
      status.textContent = failure;
    }
  };
  build.onclick = async () => {
    onReset();
    const files = new Map();
    for (const b of selected())
      if (textFormats.includes(b.digital?.format) && b.digital.hash)
        files.set(b.digital.hash, b);
    const langs = check.checked ? languages() : [];
    controller = new AbortController();
    const { signal } = controller;
    let worker,
      done = 0,
      failed = 0,
      recognized = 0;
    build.disabled = clear.disabled = check.disabled = true;
    for (const el of picker.querySelectorAll("select")) el.disabled = true;
    stop.hidden = false;
    const getWorker = async () => (worker ??= await startOCR(langs));
    const totals = () =>
      [
        t("مفهرس|Indexed") +
          " " +
          countText(done) +
          "/" +
          countText(files.size),
        "OCR " + countText(recognized),
        t("تعذّر|Failed") + " " + countText(failed),
      ].join(" · ");
    try {
      for (const b of files.values()) {
        if (signal.aborted || !root.isConnected) break;
        const d = b.digital;
        const progress = (i, n) =>
          (status.textContent = totals() + " · " + b.title + " " + i + "/" + n);
        progress(0, 0);
        try {
          let row = await cached(d);
          if (
            !row ||
            (d.format === "PDF" &&
              langs.length &&
              row.models !== langs.join("+"))
          )
            row = await buildFile(d, langs, signal, progress, getWorker);
          done++;
          recognized += row.ocr.length;
        } catch (e) {
          if (signal.aborted) break;
          failed++;
          if (e.name === "QuotaExceededError") break;
        }
      }
    } finally {
      worker?.terminate();
      build.disabled = clear.disabled = check.disabled = false;
      for (const el of picker.querySelectorAll("select")) el.disabled = false;
      stop.hidden = true;
      status.textContent =
        totals() +
        (signal.aborted ? " · " + t("توقّف|Stopped") : "") +
        (failed
          ? " · " +
            t(
              "تحقق من الملف والحجم والمساحة وحزم اللغات.|Check file access, size, storage and language packs.",
            )
          : "");
    }
  };
}
export function citation(b, locator) {
  return [
    b.author,
    b.year && "(" + b.year + ")",
    b.title,
    b.edition,
    b.publisher,
    b.isbn && "ISBN " + b.isbn,
    locator,
  ]
    .filter(Boolean)
    .join(". ");
}
function ris(q) {
  // Keep user text on one line per RIS field.
  return (
    Object.entries({ ...q.fields, N1: q.reference, N2: q.quote })
      .filter(([, value]) => value)
      .map(
        ([tag, value]) => tag + "  - " + String(value).replace(/[\r\n]+/g, " "),
      )
      .join("\r\n") + "\r\nER  -"
  );
}
export function notebook(root, t) {
  const book = document.createElement("details");
  book.id = "quotes";
  book.innerHTML = `<summary>${t("دفتر الاقتباسات|Quotation notebook")}</summary><small>${t("المزامنة اختيارية من التضبيطات. الحذف محلي فقط. للدفتر نسخة مشفّرة مستقلة.|Sync is optional in Settings. Deletion is local only. The notebook has its own encrypted backup.")}</small><button type="button">${t("تصدير الاقتباسات TXT|Export quotations TXT")}</button><button type="button" id="saveRIS">${t("تصدير المراجع RIS|Export references RIS")}</button><div></div>`;
  root.querySelector("#textIndex").after(book);
  const out = book.querySelector("div"),
    exports = book.querySelectorAll("button");
  const failure = t("تعذّر الوصول إلى التخزين المحلي|Local storage unavailable");
  const display = (q) => q.quote + "\n" + q.reference + "\n" + q.library;
  async function load() {
    try {
      const rows = (await visibleQuotes()).reverse();
      out.replaceChildren();
      for (const row of rows) {
        const p = document.createElement("p"),
          remove = document.createElement("button");
        p.dir = "auto";
        p.textContent = display(row);
        remove.textContent = t("حذف الاقتباس|Delete quotation");
        remove.onclick = async () => {
          if (!confirm(remove.textContent + "?")) return;
          try {
            await removeQuote(row);
            await load();
          } catch {
            remove.textContent = failure;
          }
        };
        out.append(p, remove);
      }
      for (const button of exports) button.disabled = !rows.length;
    } catch {
      out.textContent = failure;
    }
  }
  backupPanel(book, t, load);
  const refresh = () => {
    if (book.open && book.isConnected) load();
  };
  window.addEventListener("quotes-received", refresh);
  root
    .closest("dialog")
    .addEventListener(
      "close",
      () => window.removeEventListener("quotes-received", refresh),
      { once: true },
    );
  book.ontoggle = () => {
    if (book.open) load();
  };
  for (const button of exports)
    button.onclick = async () => {
      const asRis = button.id === "saveRIS";
      try {
        const rows = await visibleQuotes(),
          a = document.createElement("a");
        a.href = URL.createObjectURL(
          new Blob(
            asRis
              ? [rows.map(ris).join("\r\n") + "\r\n"]
              : ["\ufeff", rows.map(display).join("\n\n")],
            {
              type: "text/plain;charset=utf-8",
            },
          ),
        );
        a.download = asRis ? "Riwaq-references.ris" : "Riwaq-quotes.txt";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
      } catch {
        out.textContent = failure;
      }
    };
  return (li, b, library, locator, sample) => {
    const details = document.createElement("details");
    details.innerHTML = `<summary>${t("حفظ اقتباس ومرجع|Save quotation and reference")}</summary><label>${t("الاقتباس|Quotation")}<textarea dir="auto" rows="3"></textarea></label><label>${t("المرجع|Reference")}<textarea dir="auto" rows="2"></textarea></label><button type="button">${t("حفظ في الدفتر|Save to notebook")}</button><small role="status"></small>`;
    const [quote, ref] = details.querySelectorAll("textarea"),
      save = details.querySelector("button"),
      msg = details.querySelector("small");
    quote.value = sample.textContent;
    ref.value = citation(b, locator);
    save.onclick = async () => {
      if (!quote.value.trim() || !ref.value.trim()) return;
      save.disabled = true;
      try {
        await db.quotes.add({
          fields: {
            TY: b.type === "1" ? "JOUR" : "BOOK",
            AU: b.author,
            TI: b.title,
            PY: b.year,
            ET: b.edition,
            PB: b.publisher,
            SN: b.isbn,
          },
          quote: quote.value,
          reference: ref.value,
          library,
        });
        changedQuotes();
        msg.textContent = t("تم الحفظ|Saved");
        if (book.open) load();
      } catch {
        msg.textContent = failure;
        save.disabled = false;
      }
    };
    li.append(details);
  };
}
