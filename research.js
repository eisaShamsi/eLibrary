import { indexAudit } from "./index-audit.js";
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
import {
  planIndex,
  languagesFor,
  reusable,
  exclusiveIndex,
} from "./batch-index.js";
import {
  clearProgress,
  discardProgress,
  resumePages,
  reserve,
} from "./index-progress.js";
import { languagePicker, startOCR } from "./ocr-languages.js";
import { pdfText, searchKey } from "./passages.js";
import { countText } from "./regional.js";

export async function verified(d, signal) {
  const file = await readingFile(d, false).catch(() => {
    throw Error("unavailable");
  });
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
async function buildFile(d, langs, signal, progress, getWorker, previous) {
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
      if (doc.numPages > 10000) throw RangeError("size");
      const flush = await resumePages(
        d,
        langs,
        doc.numPages,
        sections,
        ocr,
        append,
      );
      try {
        for (let i = sections.length + 1; i <= doc.numPages; i++) {
          signal.throwIfAborted();
          progress(i, doc.numPages);
          let text = await pdfText(doc, i);
          if (!text.trim() && langs.length) {
            const worker = await getWorker(langs);
            signal.throwIfAborted();
            const canvas = await pageCanvas(doc, i);
            signal.throwIfAborted();
            try {
              text = (await worker.recognize(canvas)).data.text.trim();
            } finally {
              canvas.width = canvas.height = 0;
            }
            if (!text && previous?.ocr?.includes(i))
              text = previous.sections[i - 1];
            if (text) ocr.push(i);
          }
          append(text);
          if (i % 16 === 0 || ocr.at(-1) === i) await flush();
          if (i % 8 === 0) await new Promise((r) => setTimeout(r, 0));
        }
      } finally {
        if (signal.aborted) await flush();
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
  if (!sections.some((x) => x.trim())) {
    if (d.format === "PDF") await discardProgress(d.hash);
    throw Error("empty");
  }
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
  await reserve(length);
  signal.throwIfAborted();
  await db.files.put(row);
  if (d.format === "PDF") await discardProgress(d.hash);
  return row;
}
export async function indexDiscovered(d, signal) {
  const acquired = await exclusiveIndex(async () => {
    if (!(await cached(d))) await buildFile(d, [], signal, () => {});
  });
  if (!acquired) throw Error("busy");
}
export function startBatch(open, t, books) {
  open(
    t("فهرسة المكتبة الحالية|Index current library"),
    '<section id="passages" data-batch="1"><form hidden></form></section>',
  );
  const root = document.querySelector("#passages");
  indexPanel(
    root,
    t,
    () => books,
    () => {},
  );
  root.querySelector("details").open = true;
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
  const locked = t(
    "الفهرسة جارية في نافذة أخرى|Indexing is active in another window",
  );
  const direct = !!root.dataset.batch;
  if (direct) build.classList.add("primary");
  const manage = !direct && root.querySelector("form").hidden;
  const queue = document.createElement("section");
  queue.className = "indexQueue";
  queue.innerHTML = `<label>${t("صيغة الملفات|File format")}<select id="indexFormat"><option value="">PDF · EPUB · TXT</option><option>PDF</option><option>EPUB</option><option>TXT</option></select></label>
  <label>${t("عدد الملفات في الدفعة|Batch size")}<select id="indexLimit"><option value="0">${t("كل الملفات المتبقية|All remaining files")}</option><option>10</option><option>25</option><option>50</option><option>100</option></select></label>
  <small class="indexPlan"></small>`;
  const autoLabel = document.createElement("label");
  autoLabel.innerHTML = `<input type="checkbox" id="indexAutoLang">${t("استخدم لغة كل بطاقة إن عُرفت، وإلا استخدم الاختيار أعلاه|Use each record’s language when recognized, otherwise use the selection above")}`;
  picker.append(autoLabel);
  const auto = autoLabel.firstElementChild;
  const format = queue.querySelector("#indexFormat"),
    limit = queue.querySelector("#indexLimit"),
    plan = queue.querySelector(".indexPlan");
  const bar = document.createElement("progress"),
    log = document.createElement("div"),
    hint = document.createElement("small");
  bar.hidden = true;
  bar.setAttribute("aria-label", t("تقدّم الفهرسة|Indexing progress"));
  log.className = "indexLog";
  hint.textContent = t(
    "اترك النافذة مفتوحة. للمتابعة شغّل الفهرسة بالإعدادات نفسها. تُحفظ مراحل PDF محليًا دون تشفير، ولا تظهر في البحث حتى يكتمل الملف.|Keep this window open. Run again with the same settings to resume. PDF checkpoints stay local and unencrypted until completion and are excluded from search.",
  );
  if (!manage) {
    check.parentElement.before(queue);
    build.before(hint);
    status.after(bar, log);
  }
  const retry = document.createElement("button");
  retry.type = "button";
  retry.id = "retryIndex";
  retry.hidden = true;
  const audit = direct
    ? indexAudit(
        t,
        countText,
        () => planIndex(selected(), format.value).files,
        async (work) => {
          if (controller) return;
          controller = new AbortController();
          const controls = [
            ...panel.querySelectorAll(
              "button:enabled,select:enabled,input:enabled",
            ),
          ].filter((el) => el !== stop);
          for (const el of controls) el.disabled = true;
          stop.hidden = stop.disabled = false;
          stop.textContent = t("إيقاف الفحص|Stop check");
          try {
            await work(controller.signal);
          } finally {
            controller = null;
            for (const el of controls) el.disabled = false;
            stop.hidden = true;
            stop.textContent = t(
              "إيقاف بعد الصفحة الحالية|Stop after current page",
            );
            refresh();
          }
        },
        (subset) => runBatch(subset),
      )
    : null;
  if (audit) {
    queue.after(audit.ui);
    build.after(retry);
  }
  let previewId = 0;
  const refresh = async () => {
    const revision = ++previewId;
    const { files, missing, duplicates } = planIndex(selected(), format.value);
    plan.textContent = [
      t("ملفات فريدة|Unique files") + " " + countText(files.length),
      t("نسخ مكررة|Duplicate copies") + " " + countText(duplicates),
      t("بلا ملف مدعوم مرتبط|No supported file linked") +
        " " +
        countText(missing),
    ].join(" · ");
    build.disabled = !files.length;
    if (audit) {
      audit.ui.hidden = !files.length;
      const n = files.filter((b) => failedHashes.has(b.digital.hash)).length;
      retry.hidden = !n;
      retry.textContent =
        t("إعادة محاولة المتعذّر فقط|Retry failed files only") +
        " (" +
        countText(n) +
        ")";
    }
    if (!files.length) {
      plan.textContent +=
        " · " +
        t(
          "أضف ملفات PDF أو EPUB أو TXT إلى المكتبة أولًا.|Add PDF, EPUB or TXT files to the library first.",
        );
      return;
    }
    try {
      const keys = new Set(await db.files.toCollection().primaryKeys());
      if (revision === previewId && root.isConnected && !controller) {
        plan.textContent +=
          " · " +
          t("بلا فهرس محلي|Without a local index") +
          " " +
          countText(files.filter((b) => !keys.has(b.digital.hash)).length);
      }
    } catch {
      /* The batch still checks each file before indexing. */
    }
  };
  panel.ontoggle = () => {
    if (panel.open && !controller && !manage) refresh();
  };
  format.onchange = () => {
    audit?.reset();
    refresh();
  };
  root.querySelector("form").addEventListener("input", () => {
    if (panel.open && !controller) refresh();
  });
  const failedHashes = new Set();
  stop.onclick = () => {
    stop.disabled = true;
    controller?.abort();
  };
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
      if (
        !(await exclusiveIndex(async () => {
          await clearProgress();
          await db.files.clear();
          audit?.reset();
          log.replaceChildren();
          if (!manage) refresh();
          bar.hidden = true;
          status.textContent = t("حُذف الفهرس|Index cleared");
        }))
      )
        status.textContent = locked;
    } catch {
      status.textContent = failure;
    }
  };
  build.onclick = () => runBatch();
  retry.onclick = () => runBatch(new Set(failedHashes));
  const runBatch = async (subset) => {
    if (controller) return;
    onReset();
    audit?.reset();
    const { files: all } = planIndex(selected(), format.value);
    const files = subset ? all.filter((b) => subset.has(b.digital.hash)) : all;
    const defaults = check.checked ? languages() : [],
      guess = auto.checked,
      cap = Number(limit.value) || Infinity;
    // Group language pairs to avoid reloading OCR workers for every book.
    const groups = new Map(
      files.map((b) => [b, languagesFor(b, defaults, guess).join("+")]),
    );
    files.sort(
      (a, b) =>
        Number(failedHashes.has(a.digital.hash)) -
          Number(failedHashes.has(b.digital.hash)) ||
        groups.get(a).localeCompare(groups.get(b)),
    );
    controller = new AbortController();
    const { signal } = controller;
    let worker,
      model = "",
      done = 0,
      failed = 0,
      recognized = 0,
      reused = 0,
      blank = 0,
      attempts = 0,
      quota = false;
    const controls = [
      build,
      retry,
      ...(audit ? audit.ui.querySelectorAll("button,input") : []),
      clear,
      check,
      ...picker.querySelectorAll("select,input"),
      format,
      limit,
    ];
    for (const el of controls) el.disabled = true;
    stop.hidden = stop.disabled = false;
    log.replaceChildren();
    bar.max = files.length || 1;
    bar.value = 0;
    bar.hidden = false;
    const getWorker = async (langs) => {
      const key = langs.join("+");
      if (worker && model !== key) {
        await worker.terminate();
        worker = null;
      }
      model = key;
      return (worker ??= await startOCR(langs));
    };
    const totals = () =>
      [
        t("مفهرس|Indexed") +
          " " +
          countText(done) +
          "/" +
          countText(files.length),
        t("أعيد استخدامه|Reused") + " " + countText(reused),
        "OCR " + countText(recognized),
        t("صفحات بلا نص|Pages without text") + " " + countText(blank),
        t("تعذّر|Failed") + " " + countText(failed),
        t("متبقٍ|Remaining") + " " + countText(files.length - done - failed),
      ].join(" · ");
    const issue = (book, reason) => {
      const line = document.createElement("p");
      line.dir = "auto";
      line.textContent = book.title + " · " + reason;
      log.append(line);
    };
    try {
      if (
        !(await exclusiveIndex(async () => {
          status.textContent = totals();
          // Read only file keys for the untouched tail of a limited batch.
          const indexed = new Set(await db.files.toCollection().primaryKeys());
          for (const b of files) {
            if (signal.aborted || !root.isConnected) break;
            const d = b.digital,
              langs = languagesFor(b, defaults, guess);
            const progress = (i, n) => {
              status.textContent =
                totals() +
                " · " +
                b.title +
                (n ? " " + countText(i) + "/" + countText(n) : "") +
                (langs.length ? " · " + langs.join("+") : "");
            };
            if (attempts >= cap && !indexed.has(d.hash)) continue;
            progress(0, 0);
            try {
              let row = indexed.has(d.hash) ? await cached(d) : undefined;
              if (signal.aborted) break;
              if (reusable(row, d, langs)) reused++;
              else {
                if (attempts >= cap) continue;
                attempts++;
                row = await buildFile(
                  d,
                  langs,
                  signal,
                  progress,
                  getWorker,
                  row,
                );
              }
              done++;
              failedHashes.delete(d.hash);
              recognized += row.ocr.length;
              if (d.format === "PDF") {
                const gaps = row.sections.filter((s) => !s.trim()).length;
                blank += gaps;
                if (gaps)
                  issue(
                    b,
                    t("صفحات بلا نص|Pages without text") +
                      " " +
                      countText(gaps),
                  );
              }
            } catch (e) {
              if (signal.aborted) break;
              failed++;
              failedHashes.add(d.hash);
              quota = e.name === "QuotaExceededError";
              issue(
                b,
                quota
                  ? failure
                  : e.message === "unavailable"
                    ? t(
                        "تحقق من ربط الملف الأصلي وإذن قراءته|Check original file link and read access",
                      )
                    : e.message === "empty"
                      ? t(
                          "لا يوجد نص قابل للبحث. راجع إعدادات OCR.|No searchable text. Check OCR settings.",
                        )
                      : e.message === "size"
                        ? t(
                            "تجاوز الملف حد الفهرسة|File exceeds indexing limit",
                          )
                        : t(
                            "تحقق من الملف والحجم والمساحة وحزم اللغات.|Check file access, size, storage and language packs.",
                          ),
              );
              if (quota) break;
            }
            bar.value = done + failed;
          }
          status.textContent =
            totals() +
            (signal.aborted ? " · " + t("توقّف|Stopped") : "") +
            (quota ? " · " + failure : "");
        }))
      )
        status.textContent = locked;
    } catch {
      status.textContent = failure;
    } finally {
      worker?.terminate();
      controller = null;
      for (const el of controls) el.disabled = false;
      stop.hidden = true;
      refresh();
      build.textContent = t("فهرسة الملفات المحددة|Index selected files");
      if (done + failed < files.length || failed)
        build.textContent = t("متابعة الفهرسة|Resume indexing");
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
export function ris(q) {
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
