import {
  quoteSnapshot,
  validateQuotes,
  mergeQuotes,
  changedQuotes,
} from "./quotation-store.js";
import { countText } from "./regional.js";
export function backupPanel(host, t, load) {
  const box = document.createElement("details");
  box.id = "quoteBackup";
  box.innerHTML = `<summary>${t("نسخة مشفّرة للدفتر|Encrypted notebook backup")}</summary>
 <small>${t("احفظ كلمة المرور. الاستعادة تضيف الاقتباسات الناقصة فقط، بما فيها المحذوفة محلياً. لا تشمل الكتب أو الفهرس.|Keep your password. Restore adds missing quotations only, including locally deleted ones. Books and indexes are excluded.")}</small>
 <label>${t("كلمة مرور من 12 محرفاً على الأقل|Password of at least 12 characters")}<input type="password" autocomplete="new-password"></label>
 <button id="quoteDownload" type="button">${t("تنزيل النسخة المشفّرة|Download encrypted backup")}</button>
 <label>${t("اختيار نسخة الدفتر|Choose notebook backup")}<input type="file" accept=".riwaq"></label>
 <button type="button" id="quoteRead">${t("معاينة النسخة|Preview backup")}</button>
 <small role="status"></small><button type="button" id="quoteRestore" hidden>${t("إضافة الاقتباسات الناقصة|Add missing quotations")}</button>`;
  host.append(box);
  const [pass, file] = box.querySelectorAll("input"),
    [save, read, restore] = box.querySelectorAll("button"),
    status = box.querySelector("[role]");
  let preview;
  const active = () => box.isConnected && box.closest("dialog").open;
  function reset() {
    preview = null;
    restore.hidden = true;
    status.textContent = "";
  }
  box.oninput = reset;
  box.closest("dialog").addEventListener(
    "close",
    () => {
      reset();
      pass.value = "";
    },
    { once: true },
  );
  const run = (fn) => async () => {
    if (pass.value.length < 12) {
      pass.focus();
      status.textContent = t(
        "كلمة مرور من 12 محرفاً على الأقل|Password of at least 12 characters",
      );
      return;
    }
    const controls = [pass, file, save, read, restore];
    controls.forEach((el) => (el.disabled = true));
    try {
      await fn();
    } catch {
      reset();
      status.textContent = t(
        "تحقق من ملف الدفتر وكلمة المرور والمساحة.|Check the notebook file, password and storage.",
      );
    } finally {
      controls.forEach((el) => (el.disabled = false));
    }
  };
  save.onclick = run(async () => {
    reset();
    const { seal } = await import("./archive.js");
    const quotes = await quoteSnapshot();
    validateQuotes(quotes);
    const blob = await seal({ format: "riwaq-notebook-1", quotes }, pass.value);
    if (!active()) return;
    if (blob.size > 64 * 1024 ** 2) throw Error("size");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "Riwaq-notebook.riwaq";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    pass.value = "";
  });
  read.onclick = run(async () => {
    reset();
    const { unseal } = await import("./archive.js");
    if (!file.files[0] || file.files[0].size > 64 * 1024 ** 2)
      throw Error("file");
    const data = await unseal(file.files[0], pass.value);
    if (!active()) return;
    if (data.format !== "riwaq-notebook-1") throw Error("format");
    preview = validateQuotes(data.quotes);
    status.textContent =
      countText(preview.length) +
      " · " +
      (preview[0]?.reference || "").slice(0, 140);
    restore.hidden = !preview.length;
  });
  restore.onclick = run(async () => {
    const n = await mergeQuotes(preview, active, true);
    reset();
    pass.value = "";
    if (n) changedQuotes();
    await load();
    status.textContent = t("أضيف|Added") + " · " + countText(n);
  });
}
