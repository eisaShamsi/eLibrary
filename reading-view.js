import { pdfURL } from "./file-urls.js";
import { tools } from "./reader-tools.js";
import { countText } from "./regional.js";
import { findInBook } from "./reader-search.js";
import { readText, pdfTask } from "./digital-read.js";
import { position, mark, lastPage, activeReading } from "./reading-cloud.js";

export function pages(text) {
  const result = [];
  for (let i = 0; i < text.length;) {
    let end = Math.min(text.length, i + 1400);
    if (end < text.length) {
      const space = text.lastIndexOf(" ", end);
      if (space > i + 1050) end = space + 1;
      if (/[\uD800-\uDBFF]/.test(text[end - 1])) end--;
    }
    result.push(text.slice(i, end));
    i = end;
  }
  return result;
}
export async function readBook(file, b, t, area, client, preview, limited=false) {
  let pageChanged;
  const d = b.digital,
    isPDF = d.format === "PDF";
  const dialog = document.createElement("dialog");
  dialog.className = "digitalReader";
  dialog.innerHTML = `<header><button>${t("إغلاق|Close")}</button><b></b></header><div class="readingPage"></div>
 <footer><button id="prevPage">${t("السابق|Previous")}</button><input aria-label="${t("الصفحة|Page")}" min="1" type="number"><span></span><button id="nextPage">${t("التالي|Next")}</button></footer><small role="status"></small>`;
  const q = (s) => dialog.querySelector(s),
    stage = q(".readingPage"),
    number = q("input"),
    notice = q("small");
  q("b").textContent = b.title;
  q("button").onclick = () => dialog.close();
  let task,
    doc,
    url,
    sections,
    count,
    current = 0,
    sequence = 0,
    timer;
  function flush() {
    clearTimeout(timer);
    timer = null;
    if (!client) return;
    const p = current;
    position(client, d)
      .then((value) => {
        if (current === p)
          notice.textContent =
            value?.page === p
              ? t("تمت مزامنة الموضع|Position synced")
              : t(
                  "يوجد موضع أحدث. أعد فتح الكتاب.|Newer position available. Reopen the book.",
                );
      })
      .catch(
        () =>
          (notice.textContent = t(
            "حُفظ محليًا. أعد الاتصال للمزامنة.|Saved locally. Reconnect to sync.",
          )),
      );
  }
  function cleanup() {
    if (url) URL.revokeObjectURL(url);
    task?.destroy().catch(() => {});
    dialog.remove();
  }
  async function go(page, save = true) {
    if (
      !Number.isInteger(page) ||
      page < 1 ||
      page > count ||
      page === current
    ) {
      number.value = current;
      return;
    }
    const id = ++sequence;
    let content;
    if (isPDF) {
      const pdfPage = await doc.getPage(page);
      const { width, height } = pdfPage.getViewport({ scale: 1 });
      const viewport = pdfPage.getViewport({
        scale: 2200 / Math.max(width, height),
      });
      content = document.createElement("canvas");
      content.width = Math.ceil(viewport.width);
      content.height = Math.ceil(viewport.height);
      await pdfPage.render({
        canvasContext: content.getContext("2d"),
        viewport,
      }).promise;
    } else {
      content = document.createElement("article");
      content.dir = "auto";
      content.textContent = sections[page - 1];
    }
    if (id !== sequence) return;
    stage.replaceChildren(content);
    stage.scrollTop = 0;
    current = page;
    pageChanged?.();
    number.value = page;
    q("#prevPage").disabled = page === 1;
    q("#nextPage").disabled = page === count;
    if (save && !preview) {
      mark(client, d, page);
      notice.textContent = t("حُفظ الموضع على الجهاز|Position saved on device");
      clearTimeout(timer);
      timer = setTimeout(flush, 600);
    }
  }
  try {
    const initial = preview
      ? Promise.resolve()
      : position(client, d).catch(() => {
          notice.textContent = t(
            "تعذّرت المزامنة. يُستخدم الموضع المحلي.|Sync unavailable. Using local position.",
          );
        });
    if (isPDF) {
      task = await pdfTask(file);
      doc = await task.promise;
      count = doc.numPages;
      if (!Number.isSafeInteger(count) || count < 1) throw Error("Invalid PDF");
      url = pdfURL(file);
      const a = document.createElement("a");
      a.href = url;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = t(
        "فتح خارجي دون تتبّع ↗|Open externally without tracking ↗",
      );
      q("header").append(a);
    } else {
      sections = pages(await readText(file, d.format));
      count = sections.length;
      if (!count) throw Error("empty");
    }
    number.max = count;
    q("span").textContent = "/ " + countText(count);
    await Promise.race([
      initial,
      new Promise((resolve) => setTimeout(resolve, 4500)),
    ]);
    await go(Math.min(count, preview?.page ?? lastPage(client, d)), false);
    if (
      !area.closest("dialog")?.open ||
      (!preview && client !== activeReading())
    )
      return cleanup();
    const navigate = (n) =>
      go(n).catch(() => {
        notice.textContent = t("تعذّر عرض الصفحة|Page unavailable");
      });
    q("#prevPage").onclick = () => navigate(current - 1);
    q("#nextPage").onclick = () => navigate(current + 1);
    number.onchange = () => navigate(+number.value);
    number.onkeydown = (e) => {
      if (e.key === "Enter") number.blur();
    };
    const saveBeforeHide = () => {
      if (document.hidden && timer) flush();
    };
    document.addEventListener("visibilitychange", saveBeforeHide);
    dialog.onclose = () => {
      document.removeEventListener("visibilitychange", saveBeforeHide);
      sequence++;
      if (timer) flush();
      cleanup();
    };
    document.body.append(dialog);
    dialog.showModal();
    if (preview) {
      notice.textContent = t(
        "معاينة · موضع القراءة محفوظ|Preview · Reading position unchanged",
      );
      const article = q("article");
      if (article) {
        const text = article.textContent;
        const mark = document.createElement("mark");
        mark.textContent = text.slice(preview.from, preview.to);
        article.replaceChildren(
          text.slice(0, preview.from),
          mark,
          text.slice(preview.to),
        );
        mark.scrollIntoView({ block: "center" });
      }
    }
    if(!preview)pageChanged=tools(dialog,b,t,doc,sections,()=>current,navigate,limited);
    findInBook(dialog, t, count, doc, sections, () => current, navigate);
  } catch (e) {
    cleanup();
    throw e;
  }
}
