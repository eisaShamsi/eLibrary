import { exclusive, processBook } from "./maintenance.js";
import { eligible } from "./metadata.js";
import { hasCover, obtainCover } from "./covers.js";
import { bookLibrary } from "./title.js";

export function enrichDigital({
  db,
  rows,
  t,
  openPanel,
  publish,
  job,
  reload,
}) {
  const queue = rows.filter((b) => b.digital && (eligible(b) || !hasCover(b)));
  openPanel(
    t("استكمال المراجع الرقمية|Complete digital records"),
    `
 <section id="digitalRun"><p>${t("يشمل كل النتائج الرقمية المطابقة للبحث والتصفية، عبر كل الصفحات.|Includes matching digital results on all pages.")}</p>
 <b>${t("للفحص|To check")} · ${queue.length} — ${t("بلا غلاف|Without cover")} · ${queue.filter((b) => !hasCover(b)).length}</b>
 <p>${t("يُرسل الرقم الدولي أو العنوان والمؤلف إلى مصادر البحث المفعّلة. تبقى الملفات على جهازك. تُحفظ الحقول الناقصة عند ثبوت المطابقة وتُحال الأغلفة المحتملة للمراجعة.|Sends ISBN or title and author to enabled sources. Files stay local. Confident matches fill gaps and uncertain covers go to review.")}</p>
 <progress max="${queue.length || 1}" value="0"></progress><p role="status"></p>
 <button class="primary" ${queue.length ? "" : "disabled"}>${t("بدء الفحص|Start check")}</button></section>`,
  );
  const root = document.querySelector("#digitalRun"),
    button = root.querySelector("button"),
    bar = root.querySelector("progress"),
    status = root.querySelector("[role=status]"),
    dialog = root.closest("dialog");
  const controller = new AbortController(),
    signal = controller.signal;
  dialog.addEventListener("close", () => controller.abort(), { once: true });
  button.onclick = async () => {
    button.textContent = t("إيقاف|Stop");
    button.onclick = () => controller.abort();
    let updates = 0,
      review = 0,
      errors = 0;
    try {
      await exclusive(async () => {
        for (const entry of queue) {
          if (signal.aborted) break;
          const book = { ...entry };
          status.textContent =
            bar.value + " / " + queue.length + " · " + book.title;
          try {
            const result = await processBook(
              db,
              book,
              { ...job, only: false, library: bookLibrary(book) },
              signal,
              obtainCover,
              publish,
            );
            if (!result) {
              if (!signal.aborted) errors++;
              continue;
            }
            if (result.rev !== book.rev) publish(result);
            if (result.rev !== entry.rev) updates++;
            if (result.needsReview) review++;
          } catch {
            if (!signal.aborted) errors++;
          } finally {
            if (!signal.aborted) bar.value++;
          }
        }
      }, signal);
    } catch {
      if (!signal.aborted) errors++;
    }
    status.textContent = [
      signal.aborted ? t("توقف الفحص|Stopped") : t("اكتمل الفحص|Complete"),
      t("تحديث|Updated") + " " + updates,
      t("للمراجعة|Review") + " " + review,
      t("تعذّر|Failed") + " " + errors,
    ].join(" · ");
    button.textContent = t("تم|Done");
    button.onclick = () => dialog.close();
    await reload();
  };
}
