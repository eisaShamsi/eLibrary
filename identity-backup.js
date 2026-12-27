import {
  snapshotLinks,
  validateLinks,
  mergeLinks,
  linksChanged,
} from "./identity-store.js";
import { countText } from "./regional.js";

export function identityBackup(host, all, t) {
  const box = document.createElement("details");
  box.id = "identityBackup";
  box.innerHTML = `<summary>${t("نسخة مشفّرة للهويات|Encrypted identity backup")}</summary>
 <small>${t("استعد الكتب أولاً. تضيف الاستعادة الروابط الناقصة فقط، بما فيها المفكوكة محلياً، وتتجاوز التعارضات.|Restore books first. Restore adds missing links including locally unlinked ones and skips conflicts.")}</small>
 <label>${t("كلمة مرور من 12 محرفاً على الأقل|Password of at least 12 characters")}<input type="password" autocomplete="new-password"></label>
 <button id="saveLinks">${t("تنزيل النسخة المشفّرة|Download encrypted backup")}</button>
 <label>${t("ملف الهويات|Identity file")}<input type="file" accept=".riwaq"></label>
 <button id="readLinks">${t("معاينة النسخة|Preview backup")}</button>
 <small role="status"></small><button id="restoreLinks" hidden>${t("إضافة الروابط الناقصة|Add missing links")}</button>`;
  host.append(box);
  const [pass, file] = box.querySelectorAll("input"),
    [save, read, restore] = box.querySelectorAll("button"),
    status = box.querySelector("small[role]");
  let preview;
  const active = () => box.isConnected && box.closest("dialog").open;
  function clear() {
    preview = null;
    restore.hidden = true;
    status.textContent = "";
  }
  box.oninput = clear;
  box.closest("dialog").addEventListener(
    "close",
    () => {
      pass.value = "";
      clear();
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
      await fn(await import("./archive.js"));
    } catch {
      clear();
      status.textContent = t(
        "تحقق من ملف الهويات وكلمة المرور والمساحة.|Check the identity file, password and storage.",
      );
    } finally {
      controls.forEach((el) => (el.disabled = false));
    }
  };
  const format = "riwaq-identities-1",
    max = 64 * 1024 ** 2;
  save.onclick = run(async ({ seal }) => {
    clear();
    const links = await snapshotLinks(all);
    const blob = await seal({ format, links }, pass.value);
    if (!active()) return;
    if (blob.size > max) throw Error();
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "Riwaq-identities.riwaq";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    pass.value = "";
    status.textContent = countText(links.length);
  });
  read.onclick = run(async ({ unseal }) => {
    clear();
    if (!file.files[0] || file.files[0].size > max) throw Error();
    const data = await unseal(file.files[0], pass.value);
    if (!active()) return;
    if (data.format !== format) throw Error();
    preview = validateLinks(data.links);
    status.textContent = [
      countText(preview.length),
      ...preview
        .slice(0, 3)
        .map((r) => r.name + " · " + r.source + " " + r.value),
    ].join(" — ");
    restore.hidden = !preview.length;
  });
  restore.onclick = run(async () => {
    const total = preview.length,
      n = await mergeLinks(preview, all, active, true);
    clear();
    pass.value = "";
    if (n) linksChanged();
    status.textContent =
      t("أضيف|Added") + " · " + countText(n) + " / " + countText(total);
    host.querySelector("#localBrowse").click();
  });
}
