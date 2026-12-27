import { matcher, pageMatches, pdfText, excerpt } from "./passages.js";
import { pages, readBook } from "./reading-view.js";
import { digest, pdfTask, readText } from "./digital-read.js";
import { readingFile } from "./digital.js";
import { textFormats } from "./copy-medium.js";
import { countText } from "./regional.js";
import "./library-search.css";

async function verified(d, signal) {
  const file = await readingFile(d, false);
  if (file.size !== d.bytes || (await digest(file, signal)) !== d.hash)
    throw Error("unavailable");
  return file;
}
const pause = () => new Promise((resolve) => setTimeout(resolve, 0));
export function searchLibrary(open, t, books, libraryName) {
  open(
    t("بحث داخل الكتب والمراجع|Search inside books and references"),
    `
  <section id="passages">
    <small>${t("يقتصر البحث على النتائج الحالية في هذا الجهاز. لا تُرفع النصوص ولا يُحفظ البحث.|Search runs on this device within the current results. Text is not uploaded and searches are not saved.")}</small>
    <form>
    <label>${t("كلمة أو عبارة|Word or phrase")}<input type="search" required maxlength="200" dir="auto" autocomplete="off" id="passageQuery"></label>
    <label>${t("نطاق البحث|Search scope")}<select id="passageScope">
    <option value="all">${t("الملفات والفهارس والملاحظات|Files, contents and notes")}</option>
    <option value="file">PDF · EPUB · TXT</option>
    <option value="contents">${t("فهرس المحتويات|Contents")}</option>
    <option value="notes">${t("ملاحظات|Notes")}</option></select></label>
    <div><label><input type="checkbox" checked>${t("مرن|Flexible")}</label>
    <label><input type="checkbox">${t("كلمات كاملة|Whole words")}</label></div>
    <small>${t("يتجاهل البحث المرن التشكيل العربي وحالة الأحرف واللكنات اللاتينية.|Flexible search ignores Arabic vowel marks, letter case and Latin accents.")}</small>
    <button class="primary">${t("بحث|Find")}</button>
    <button type="button" hidden>${t("إيقاف البحث|Stop search")}</button>
    </form>
    <div role="status" aria-atomic="true"></div>
    <small class="limitations"></small>
    <ol></ol>
  </section>`,
  );
  const root = document.querySelector("#passages"),
    dialog = root.closest("dialog"),
    form = root.querySelector("form"),
    [input, flex, whole] = form.querySelectorAll("input"),
    scope = form.querySelector("select"),
    [submit, stop] = form.querySelectorAll("button"),
    status = root.querySelector("[role=status]"),
    list = root.querySelector("ol"),
    limitations = root.querySelector(".limitations");
  const fileLabel = t(
    "تعذّرت قراءة الملف. تحقق من ربط النسخة الأصلية.|Cannot read file. Check the original file link.",
  );
  let controller;
  function candidates() {
    return books.filter(
      (b) =>
        (["all", "file"].includes(scope.value) &&
          textFormats.includes(b.digital?.format)) ||
        (["all", "contents"].includes(scope.value) && b.contents) ||
        (["all", "notes"].includes(scope.value) && b.notes),
    );
  }
  function reset() {
    controller?.abort();
    controller = null;
    list.replaceChildren();
    limitations.textContent = "";
    status.textContent =
      t("مقتنيات ضمن النطاق|Items in scope") +
      " · " +
      countText(candidates().length);
    submit.disabled = false;
    stop.hidden = true;
  }
  reset();
  input.focus();
  form.oninput = reset;
  dialog.addEventListener("close", () => controller?.abort(), { once: true });
  stop.onclick = () => controller?.abort();
  function result(b, label, text, hit) {
    const li = document.createElement("li"),
      title = document.createElement("strong"),
      info = document.createElement("small"),
      sample = document.createElement("p");
    title.dir = sample.dir = info.dir = "auto";
    title.textContent = b.title;
    info.textContent = [b.author, libraryName(b), label]
      .filter(Boolean)
      .join(" · ");
    excerpt(sample, text, hit.from, hit.to);
    li.append(title, info, sample);
    if (hit.page) {
      const button = document.createElement("button");
      button.textContent =
        t("معاينة الصفحة|Preview page") + " " + countText(hit.page);
      button.onclick = async () => {
        button.disabled = true;
        try {
          const file = await verified(b.digital);
          if (button.isConnected && dialog.open)
            await readBook(file, b, t, button, null, hit);
        } catch {
          button.textContent = fileLabel;
        } finally {
          button.disabled = false;
        }
      };
      li.append(button);
    }
    list.append(li);
  }
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (submit.disabled) return;
    reset();
    const matches = matcher(input.value, flex.checked, whole.checked);
    if (!matches) {
      input.focus();
      return;
    }
    const batch = candidates(),
      source = scope.value;
    controller = new AbortController();
    const { signal } = controller;
    const active = () => !signal.aborted && root.isConnected && dialog.open;
    submit.disabled = true;
    stop.hidden = false;
    let total = 0,
      done = 0,
      unavailable = 0,
      blank = 0,
      capped = false,
      inBook = 0;
    function update(detail = "") {
      if (controller?.signal !== signal) return;
      status.textContent = [
        t("النتائج|Results") + " " + countText(total),
        t("المقتنيات|Items") +
          " " +
          countText(done) +
          " / " +
          countText(batch.length),
        detail,
      ]
        .filter(Boolean)
        .join(" · ");
      limitations.textContent = [
        unavailable
          ? t("ملفات أو صفحات تعذّرت قراءتها|Unreadable files or pages") +
            " " +
            countText(unavailable)
          : "",
        blank
          ? t(
              "صفحات بلا نص. قد تحتاج للتعرّف الضوئي.|Pages without text. OCR may be needed.",
            ) +
            " " +
            countText(blank)
          : "",
        capped
          ? t(
              "حد العرض 25 نتيجة للمقتنى و300 للبحث. حدّد نطاقاً أضيق.|Limit of 25 matches per item and 300 per search. Narrow your scope.",
            )
          : "",
      ]
        .filter(Boolean)
        .join(" · ");
    }
    function scan(b, label, text, page, sections) {
      const hits = sections
        ? pageMatches(matches, sections, page)
        : matches(text);
      for (const hit of hits) {
        result(b, label, hit.text ?? text, {
          from: hit.from,
          to: hit.to,
          page,
        });
        total++;
        inBook++;
        if (total >= 300 || inBook >= 25) {
          capped = true;
          break;
        }
      }
    }
    try {
      for (const b of batch) {
        if (!active() || total >= 300) break;
        inBook = 0;
        update(b.title);
        if (done % 8 === 0) await pause();
        if (!active()) break;
        for (const field of ["contents", "notes"]) {
          if (
            (source === "all" || source === field) &&
            b[field] &&
            inBook < 25 &&
            total < 300
          )
            scan(
              b,
              field === "notes"
                ? t("ملاحظات|Notes")
                : t("فهرس المحتويات|Contents"),
              String(b[field]),
            );
        }
        const d = b.digital;
        if (
          (source === "all" || source === "file") &&
          textFormats.includes(d?.format) &&
          inBook < 25 &&
          total < 300
        ) {
          let task;
          const cancel = () => task?.destroy().catch(() => {});
          try {
            const file = await verified(d, signal);
            if (!active()) break;
            let doc, sections;
            if (d.format === "PDF") {
              task = await pdfTask(file);
              if (!active()) break;
              signal.addEventListener("abort", cancel, { once: true });
              doc = await task.promise;
            } else sections = pages(await readText(file, d.format));
            const count = doc?.numPages ?? sections.length;
            if (!count) unavailable++;
            for (
              let page = 1;
              active() && page <= count && inBook < 25 && total < 300;
              page++
            ) {
              if (page % 10 === 0) {
                update(
                  b.title + " · " + countText(page) + "/" + countText(count),
                );
                await pause();
              }
              if (!active()) break;
              try {
                const text = doc
                  ? await pdfText(doc, page)
                  : sections[page - 1];
                if (!active()) break;
                if (text.trim()) scan(b, d.format, text, page, sections);
                else blank++;
              } catch {
                if (active()) unavailable++;
              }
            }
          } catch {
            if (active()) unavailable++;
          } finally {
            signal.removeEventListener("abort", cancel);
            await task?.destroy().catch(() => {});
          }
        }
        if (active()) done++;
      }
    } finally {
      if (controller?.signal === signal) {
        update(
          signal.aborted
            ? t("توقف البحث|Search stopped")
            : !total
              ? t("لا نتائج في النص المتاح|No matches in available text")
              : "",
        );
        submit.disabled = false;
        stop.hidden = true;
      }
    }
  };
}
