import {
  checkFile,
  relinkOriginal,
  temporaryFile,
  copyNotice,
  copyFailure,
} from "./digital.js";
import { researchDB as db } from "./quotation-store.js";

export function indexAudit(t, number, selection, task, run) {
  const ui = document.createElement("section");
  ui.className = "indexAudit";
  ui.innerHTML = `<button type="button" id="auditIndex">${t("فحص جاهزية الملفات|Check file readiness")}</button>
 <small>${t("فحص اختياري يقرأ الملفات محليًا للتحقق من محتواها. قد يستغرق وقتًا.|This optional check reads files locally to verify their contents. It can take time.")}</small>
 <small aria-live="polite"></small>
 <div hidden><strong></strong><details><summary>${t("حالة كل ملف|File details")}</summary><ol></ol><button type="button">${t("عرض المزيد|Show more")}</button></details>
 <div><small>${t("تطابق رِواق محتوى الملفات حتى لو تغيّرت أسماؤها. قد يطلب المتصفح تجديد إذن قراءة الأصل.|Riwaq matches content even after renaming. Your browser may ask to renew read access.")}</small>
 <input hidden multiple type="file" accept=".txt,.pdf,.epub" id="auditFiles">
 <button type="button" id="keepIndex">${t("إعادة الربط وحفظ نسخ محلية|Relink and save local copies")}</button>
 <button type="button" id="linkIndex">${t("ربط الأصول دون نسخ|Link originals without copying")}</button>
 <button type="button" id="relinkIndex">${t("ربط لهذه الجلسة فقط|Link for this session only")}</button></div>
 <button type="button" id="saveSession">${t("حفظ نسخ من ملفات الجلسة|Save copies of session files")}</button>
 <button type="button" id="readyIndex">${t("فهرسة الملفات المتاحة فقط|Index available files only")}</button></div>`;
  const [check, more, keep, handles, relink, promote, ready] =
      ui.querySelectorAll("button"),
    picker = ui.querySelector("input"),
    msg = ui.querySelector("[aria-live]"),
    result = ui.querySelector("div"),
    summary = ui.querySelector("strong"),
    list = ui.querySelector("ol");
  const labels = {
    ok: t("متاح|Available"),
    permission: t("يتطلب إذنًا|Permission needed"),
    changed: t("تغيّر المحتوى|Changed content"),
    absent: t("غير مرتبط بهذا الجهاز|Not linked here"),
    unavailable: t("تعذّرت القراءة|Cannot read"),
  };
  const good = new Set(),
    missing = new Map();
  let rows = [];
  function reset() {
    rows = [];
    good.clear();
    missing.clear();
    list.replaceChildren();
    msg.textContent = "";
    result.hidden = true;
  }
  more.onclick = () => {
    for (const line of rows.slice(
      list.childElementCount,
      list.childElementCount + 30,
    )) {
      const li = document.createElement("li");
      li.textContent = line;
      list.append(li);
    }
    more.hidden = list.childElementCount >= rows.length;
  };
  const scan = async (signal, originals, mode, targets = missing) => {
    const files = selection();
    let matched = 0,
      errors = 0;
    const progress = (i, n) =>
      (msg.textContent = number(i) + " / " + number(n));
    try {
      if (originals) {
        for (const [i, file] of originals.entries()) {
          signal.throwIfAborted();
          progress(i + 1, originals.length);
          try {
            const hash = await relinkOriginal(file, targets, signal, mode);
            if (hash) {
              targets.delete(hash);
              missing.delete(hash);
              good.add(hash);
              matched++;
            }
          } catch (e) {
            signal.throwIfAborted();
            errors++;
            if (e.name === "QuotaExceededError") break;
          }
        }
      } else {
        reset();
        for (const [i, b] of files.entries()) {
          signal.throwIfAborted();
          progress(i + 1, files.length);
          const state = await checkFile(b.digital, signal);
          signal.throwIfAborted();
          if (state === "ok") good.add(b.digital.hash);
          else missing.set(b.digital.hash, b);
          bState.set(b.digital.hash, state);
        }
      }
      const keys = new Set(await db.files.toCollection().primaryKeys());
      signal.throwIfAborted();
      const items = [
        ...missing.values(),
        ...files.filter((b) => good.has(b.digital.hash)),
      ];
      rows = items.map(({ title, digital: d }) =>
        [
          title,
          d.format,
          good.has(d.hash) && temporaryFile(d.hash)
            ? t("لهذه الجلسة فقط|Session only")
            : labels[good.has(d.hash) ? "ok" : bState.get(d.hash)],
          keys.has(d.hash)
            ? t("له فهرس محلي|Local index present")
            : t("بلا فهرس محلي|Without a local index"),
        ].join(" · "),
      );
      list.replaceChildren();
      more.onclick();
      summary.textContent = [
        labels.ok + " " + number(good.size),
        t("غير متاح|Unavailable") + " " + number(missing.size),
        t("غير متاح وله فهرس محلي|Unavailable with a local index") +
          " " +
          number([...missing.keys()].filter((h) => keys.has(h)).length),
      ].join(" · ");
      msg.textContent = originals
        ? (mode === "copy"
            ? t("حُفظت نسخ محلية|Local copies saved")
            : t("أُعيد ربطه|Relinked")) +
          " " +
          number(matched) +
          " / " +
          number(originals.length)
        : "";
      if (errors)
        msg.textContent +=
          " · " + (mode === "copy" ? copyFailure(t) : labels.unavailable);
      const temps = new Map(
        files
          .filter(
            (b) => good.has(b.digital.hash) && temporaryFile(b.digital.hash),
          )
          .map((b) => [b.digital.hash, b]),
      );
      promote.hidden = !temps.size;
      promote.onclick = () => {
        if (confirm(copyNotice(t)))
          task((signal) =>
            scan(
              signal,
              Array.from(temps.keys(), temporaryFile),
              "copy",
              temps,
            ),
          );
      };
      result.hidden = false;
      relink.parentElement.hidden = !missing.size;
      ready.hidden = !good.size;
    } catch {
      reset();
      msg.textContent = signal.aborted
        ? t("توقّف|Stopped")
        : t("تعذّر الفحص. أعد المحاولة.|Check failed. Try again.");
    }
  };
  const bState = new Map();
  check.onclick = () => {
    bState.clear();
    task((signal) => scan(signal));
  };
  handles.hidden = typeof window.showOpenFilePicker !== "function";
  handles.onclick = async () => {
    try {
      const entries = await window.showOpenFilePicker({ multiple: true });
      if (ui.isConnected && entries.length)
        task((signal) => scan(signal, entries, "handle"));
    } catch (e) {
      if (e.name !== "AbortError") msg.textContent = labels.unavailable;
    }
  };
  let choice;
  keep.onclick = () => {
    choice = "copy";
    picker.click();
  };
  relink.onclick = () => {
    choice = "session";
    picker.click();
  };
  picker.onchange = () => {
    const files = Array.from(picker.files);
    picker.value = "";
    const mode = choice;
    if (files.length && (mode !== "copy" || confirm(copyNotice(t))))
      task((signal) => scan(signal, files, mode));
  };
  ready.onclick = () => run(new Set(good));
  return { ui, reset };
}
