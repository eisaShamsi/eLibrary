import { checkFile, relinkForSession } from "./digital.js";
import { researchDB as db } from "./quotation-store.js";

export function indexAudit(t, number, selection, task, run) {
  const ui = document.createElement("section");
  ui.className = "indexAudit";
  ui.innerHTML = `<button type="button" id="auditIndex">${t("فحص جاهزية الملفات|Check file readiness")}</button>
 <small>${t("فحص اختياري يقرأ الملفات محليًا للتحقق من محتواها. قد يستغرق وقتًا.|This optional check reads files locally to verify their contents. It can take time.")}</small>
 <small aria-live="polite"></small>
 <div hidden><strong></strong><details><summary>${t("حالة كل ملف|File details")}</summary><ol></ol><button type="button">${t("عرض المزيد|Show more")}</button></details>
 <div><small>${t("اختر الملفات الأصلية من جهازك. يُعاد ربط المحتوى المطابق لهذه الجلسة فقط، حتى لو تغيّر اسم الملف.|Choose originals on this device. Matching content is linked for this session only, even if renamed.")}</small>
 <input hidden multiple type="file" accept=".txt,.pdf,.epub" id="auditFiles"><button type="button" id="relinkIndex">${t("إعادة ربط الملفات|Relink files")}</button></div>
 <button type="button" id="readyIndex">${t("فهرسة الملفات المتاحة فقط|Index available files only")}</button></div>`;
  const [check, more, relink, ready] = ui.querySelectorAll("button"),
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
  const scan = async (signal, originals) => {
    const files = selection();
    let matched = 0;
    const progress = (i, n) =>
      (msg.textContent = number(i) + " / " + number(n));
    try {
      if (originals) {
        for (const [i, file] of originals.entries()) {
          signal.throwIfAborted();
          progress(i + 1, originals.length);
          try {
            const hash = await relinkForSession(file, missing, signal);
            if (hash) {
              missing.delete(hash);
              good.add(hash);
              matched++;
            }
          } catch {
            signal.throwIfAborted();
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
          labels[good.has(d.hash) ? "ok" : bState.get(d.hash)],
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
        ? t("أُعيد ربطه|Relinked") +
          " " +
          number(matched) +
          " / " +
          number(originals.length)
        : "";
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
  relink.onclick = () => picker.click();
  picker.onchange = () => {
    const files = Array.from(picker.files);
    picker.value = "";
    if (files.length) task((signal) => scan(signal, files));
  };
  ready.onclick = () => run(new Set(good));
  return { ui, reset };
}
