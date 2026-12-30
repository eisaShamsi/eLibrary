import { audioFormats, textFormats, medium } from "./copy-medium.js";
import { listen } from "./listening.js";
import { accountCaption } from "./store-profiles.js";
import { ocrPanel } from "./digital-ocr.js";
import Dexie from "dexie";
import { bookURL } from "./digital-record.js";
import { readBook } from "./reading-view.js";
import {
  activeReading,
  uploadReading,
  cancelUpload,
  remoteBook,
  mb,
  transferError,
} from "./reading-cloud.js";
import { digest, extractDigital } from "./digital-read.js";
import { details, platformKey } from "./platforms.js";
import { platformPanel } from "./platform-panel.js";

const local = new Dexie("riwaq-local-files");
local.version(1).stores({ files: "hash" });
local.version(2).stores({ parts: "[hash+index],hash" });
const session = new Map();
// Some WebKit profiles cannot persist File objects. Keep binary chunks in
// the same transaction as their manifest so partial copies never appear.
async function saveChunks(file, hash, name, signal) {
  const size = 4 * 1024 * 1024;
  await local.transaction("rw", local.files, local.parts, async () => {
    await local.parts.where("hash").equals(hash).delete();
    for (let i = 0; i < file.size; i += size) {
      signal?.throwIfAborted();
      const bytes = await Dexie.waitFor(file.slice(i, i + size).arrayBuffer());
      await local.parts.put({ hash, index: i / size, bytes });
    }
    signal?.throwIfAborted();
    await local.files.put({ hash, name, chunked: true });
  });
}
async function storedFile(hash) {
  const manual = await local.files.get(hash);
  if (manual || !localStorage.riwaqFolders) return manual;
  return (await import("./folder-store.js")).folderFile(hash);
}
async function localFile(item) {
  if (item?.chunked) {
    const chunks = await local.parts.where("hash").equals(item.hash).toArray();
    return new Blob(
      chunks.sort((a, b) => a.index - b.index).map((c) => c.bytes),
    );
  }
  return item?.file || (await item?.handle?.getFile());
}

async function link(file, handle, hash, copy) {
  const name = file.webkitRelativePath || file.name;
  const old = await local.files.get(hash);
  if (old?.file || old?.chunked) return false;
  if (copy || handle) {
    try {
      await local.files.put(
        copy ? { hash, name, file } : { hash, name, handle },
      );
    } catch (error) {
      if (!copy || !["UnknownError", "DataCloneError"].includes(error.name))
        throw error;
      await saveChunks(file, hash, name);
    }
    session.delete(hash);
  } else session.set(hash, file);
  return true;
}
async function* walk(dir) {
  for await (const entry of dir.values()) {
    if (entry.kind === "directory") yield* walk(entry);
    else yield entry;
  }
}
export function digitalImport({
  audio = false,
  t,
  esc,
  openPanel,
  label,
  existing,
  save,
  done,
}) {
  const formats = audio ? audioFormats : textFormats;
  const accept = formats.map((x) => "." + x.toLowerCase()).join(",");
  openPanel(
    t(audio ? "الكتب المسموعة|Audiobooks" : "المكتبة الرقمية|Digital library"),
    `<section id="digitalPanel">
 <b>${t("إضافة إلى|Add to")} · ${esc(label)}</b>
 <p>${t(`اختر ملفات ${formats.join("، ")}، أو افحص مجلدًا بمجلداته الفرعية، حتى 300 ميغابايت للملف. نتخطى الملفات المتطابقة ونحتفظ بالأصول دون تعديل.|Select ${formats.join(", ")} files, or scan a folder and its subfolders, up to 300 MiB per file. Identical files are skipped. Originals stay unchanged.`)}</p>
 <fieldset id="digitalChoices">
 <div class="digitalActions"><button id="pickFiles" class="primary">${t("إضافة ملفات|Add files")}</button><button id="pickFolder">${t("فحص مجلد|Scan folder")}</button><button id="pickLink">${t("رابط كتاب|Book link")}</button><button id="pickPlatform">${t("مكتبات ومنصات|Libraries & platforms")}</button></div>
 <input type="file" id="digitalFiles" multiple accept="${accept}" hidden><input type="file" id="digitalFolder" multiple webkitdirectory hidden>
 <label class="digitalCheck"><input type="checkbox" id="digitalCopy">${t("حفظ نسخة للقراءة في هذا المتصفح|Keep a reading copy in this browser")}</label>
 <small>${t("تُزامَن البطاقات والأغلفة وفق تضبيطاتك. تبقى الملفات محلية وقد يلزم اختيارها مجددًا. تُستخدم بيانات الفهرسة في الصيانة المفعّلة.|Cards and covers follow sync settings. Files stay local and may need reselecting. Enabled maintenance uses catalog data.")}</small>
 </fieldset>
 <fieldset id="platformBox" hidden></fieldset>
 <form id="digitalLink" hidden>
 <p>${t("ألصق رابط صفحة الكتاب العام فقط. تجنّب روابط الدخول الخاصة.|Paste only a public book page. Avoid private access links.")}</p>
 <label>${t("رابط الكتاب|Book URL")}<input required type="url" dir="ltr" id="digitalURL" placeholder="https://shamela.ws/book/2"></label>
 <label>${t("العنوان|Title")}<input required id="digitalTitle"></label>
 <label>${t("المؤلف|Author")}<input id="digitalAuthor"></label>
 <label>${t("المصدر|Source")}<input id="digitalSource" list="platforms"></label>
 <datalist id="platforms">${["نيل وفرات", "المكتبة الشاملة", "Apple Books", "Kindle", "Kobo", "Google Play Books"].map((s) => "<option>" + s + "</option>").join("")}</datalist>
 <button class="primary">${t("حفظ الرابط|Save link")}</button>
 </form>
 <p role="status" id="digitalStatus"></p><progress hidden id="digitalProgress"></progress>
 <details hidden id="digitalIssues"><summary>${t("ملفات للمراجعة|Files to review")}</summary><ul></ul></details>
 <button hidden id="digitalStop">${t("التوقف بعد هذا الملف|Stop after this file")}</button>
 <button hidden class="primary" id="digitalDone">${t(audio ? "عرض الكتب المسموعة|View audiobooks" : "عرض المكتبة الرقمية|View digital library")}</button>
 </section>`,
  );
  const root = document.querySelector("#digitalPanel"),
    q = (s) => root.querySelector(s),
    dialog = root.closest("dialog");
  const status = q("#digitalStatus"),
    progress = q("progress"),
    stop = q("#digitalStop"),
    linkForm = q("form"),
    issues = q("details");
  const controller = new AbortController();
  let canceled = false,
    added = 0;
  const known = new Set(
    existing
      .filter((b) => b.digital)
      .map((b) => b.digital.hash || b.digital.url),
  );
  dialog.addEventListener(
    "close",
    () => {
      controller.abort();
      if (added) done();
    },
    { once: true },
  );
  q("#digitalDone").onclick = () => dialog.close();
  stop.onclick = () => {
    canceled = true;
    stop.disabled = true;
  };
  function failure() {
    status.textContent = t(
      "تعذّر الوصول أو الحفظ. تحقّق من الإذن ومساحة التخزين.|Access or save failed. Check permissions and storage.",
    );
  }
  function finish() {
    q("#digitalDone").hidden = false;
    progress.hidden = stop.hidden = true;
  }
  async function scan(entries) {
    q("fieldset").disabled = true;
    const close = dialog.querySelector("#close");
    close.disabled = true;
    const cancel = (e) => {
      e.preventDefault();
      stop.click();
    };
    dialog.addEventListener("cancel", cancel);
    linkForm.hidden = true;
    platforms.hidden = true;
    const copy = q("#digitalCopy").checked;
    progress.hidden = stop.hidden = false;
    let skipped = 0,
      errors = 0;
    const files = [];
    try {
      status.textContent = t("جارٍ حصر الملفات…|Finding files…");
      for await (const entry of entries) {
        if (canceled || controller.signal.aborted) break;
        if (
          entry.name.includes(".") &&
          formats.includes(entry.name.split(".").pop().toUpperCase())
        )
          files.push(entry);
      }
      progress.max = files.length || 1;
      for (const entry of files) {
        if (canceled || controller.signal.aborted) break;
        status.textContent = `${progress.value + 1} / ${files.length} · ${entry.name}`;
        try {
          const handle = entry.kind === "file" ? entry : null;
          const file = handle ? await handle.getFile() : entry;
          const format = file.name.split(".").pop().toUpperCase();
          if (!file.size || file.size > 300 * 1024 ** 2) throw Error("size");
          const hash = await digest(file, controller.signal);
          const duplicate = known.has(hash);
          const book = duplicate ? null : await extractDigital(file, format);
          if (controller.signal.aborted) return;
          await link(file, handle, hash, copy);
          if (duplicate) skipped++;
          else {
            if (
              await save({
                ...book,
                digital: { format, hash, bytes: file.size },
              })
            )
              added++;
            else skipped++;
            known.add(hash);
          }
        } catch (e) {
          if (controller.signal.aborted) return;
          errors++;
          issues.hidden = false;
          const li = document.createElement("li");
          li.textContent =
            entry.name +
            " · " +
            t(
              e.name === "PasswordException"
                ? "محمي بكلمة مرور|Password protected"
                : e.message === "size"
                  ? "حجم غير مدعوم أو ملف فارغ|Unsupported size or empty file"
                  : e.name === "QuotaExceededError"
                    ? "مساحة غير كافية|Storage full"
                    : "تعذّرت القراءة أو الإضافة|Unable to read or add",
            );
          q("ul").append(li);
        }
        progress.value++;
      }
      status.textContent = [
        canceled ? t("توقف الفحص|Stopped") : t("اكتمل الفحص|Scan complete"),
        t("أضيف|Added") + " " + added,
        t("مكرر|Duplicates") + " " + skipped,
        t("تعذّر|Failed") + " " + errors,
      ].join(" · ");
    } catch {
      failure();
    } finally {
      close.disabled = false;
      dialog.removeEventListener("cancel", cancel);
      finish();
    }
  }
  for (const folder of [true, false]) {
    const input = q(folder ? "#digitalFolder" : "#digitalFiles");
    input.onchange = () => scan(input.files);
    q(folder ? "#pickFolder" : "#pickFiles").onclick = async () => {
      try {
        if (folder && window.showDirectoryPicker)
          return await scan(
            walk(await window.showDirectoryPicker({ mode: "read" })),
          );
        if (!folder && window.showOpenFilePicker)
          return await scan(
            await window.showOpenFilePicker({
              multiple: true,
              types: [
                {
                  description: formats.join(", "),
                  accept: audio
                    ? {
                        "audio/mpeg": [".mp3"],
                        "audio/mp4": [".m4a", ".m4b"],
                        "audio/wav": [".wav"],
                        "audio/ogg": [".ogg"],
                      }
                    : {
                        "application/pdf": [".pdf"],
                        "application/epub+zip": [".epub"],
                        "text/plain": [".txt"],
                      },
                },
              ],
            }),
          );
        input.click();
      } catch (e) {
        if (e.name !== "AbortError") input.click();
      }
    };
  }
  const platforms = q("#platformBox");
  q("#pickPlatform").onclick = () => {
    linkForm.hidden = true;
    platforms.hidden = !platforms.hidden;
    if (!platforms.childElementCount)
      platformPanel(platforms, {
        audio,
        t,
        esc,
        existing,
        signal: controller.signal,
        save: async (row) => {
          if (await save(row)) {
            added++;
            return true;
          }
          return false;
        },
        finish: () => {
          q("#digitalChoices").disabled = true;
          finish();
        },
      });
    if (!platforms.hidden) platforms.scrollIntoView({ block: "nearest" });
  };
  q("#pickLink").onclick = () => {
    platforms.hidden = true;
    linkForm.hidden = !linkForm.hidden;
    if (!linkForm.hidden) q("#digitalURL").focus();
  };
  const url = q("#digitalURL"),
    title = q("#digitalTitle"),
    author = q("#digitalAuthor"),
    source = q("#digitalSource");
  url.oninput = () => {
    const href = bookURL(url.value);
    const info = details(href, t);
    for (const [input, value] of [
      [title, info.title],
      [author, info.author],
      [source, info.source],
    ]) {
      if (!input.value || input.value === input.dataset.auto)
        input.value = input.dataset.auto = value || "";
    }
  };
  linkForm.onsubmit = async (e) => {
    e.preventDefault();
    const href = bookURL(url.value);
    if (!href || !title.value.trim()) {
      status.textContent = t(
        "أدخل عنوانًا ورابط HTTPS صالحًا|Enter a title and valid HTTPS URL",
      );
      return;
    }
    q("fieldset").disabled = q("form button").disabled = true;
    try {
      if (
        !existing.some(
          (b) =>
            b.digital?.url && platformKey(b.digital.url) === platformKey(href),
        ) &&
        (await save({
          ...details(href, t),
          title: title.value.trim(),
          author: author.value.trim(),
          source: source.value.trim(),
          digital: { format: "Web", url: href },
        }))
      ) {
        added++;
        dialog.close();
      } else
        status.textContent = t("الرابط موجود في المكتبة|Already catalogued");
    } catch {
      failure();
    } finally {
      q("fieldset").disabled = q("form button").disabled = false;
    }
  };
}

export function digitalAccess(b, t, area, references, readingOnly = false) {
  const d = b.digital;
  if (!area || !d) return;
  if (d.url) {
    const a = document.createElement("a");
    a.href = bookURL(d.url);
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent =
      t(d.search ? "البحث عن الكتاب عبر|Find book via" : "فتح لدى|Open at") +
      " " +
      new URL(a.href).hostname +
      " ↗";
    area.append(a);
    if (accountCaption(d))
      area.append(document.createTextNode(" · " + accountCaption(d)));
    return;
  }
  area.innerHTML = `<div class="digitalActions"><button type="button" class="primary" id="digitalOpen">${t(medium(b) === "2" ? "استماع|Listen" : "فتح الكتاب|Open book")} · ${d.format}</button><button type="button" id="digitalRelink">${t("إعادة الربط|Relink")}</button></div><input type="file" hidden accept=".${d.format.toLowerCase()}"><small role="status"></small>`;
  const input = area.querySelector("input"),
    status = area.querySelector("small");
  let stored = storedFile(d.hash).catch(() => null);
  const forget = document.createElement("button");
  forget.type = "button";
  forget.textContent = t("فصل الملف المحلي|Forget local file");
  forget.hidden = true;
  area.append(forget);
  forget.onclick = async () => {
    if (
      !confirm(
        t(
          "إزالة الربط ونسخة المتصفح لهذا الملف من جميع مكتبات هذا الجهاز؟ تبقى البطاقات والملف الأصلي.|Remove this file’s local access and browser copy for all libraries here? Catalog entries and original remain.",
        ),
      )
    )
      return;
    try {
      await local.transaction("rw", local.files, local.parts, async () => {
        await local.parts.where("hash").equals(d.hash).delete();
        await local.files.delete(d.hash);
      });
      if (localStorage.riwaqFolders)
        await (await import("./folder-store.js")).forgetFolderFile(d.hash);
      session.delete(d.hash);
      stored = Promise.resolve(null);
      forget.hidden = true;
      status.textContent = t("تم فصل الملف|File disconnected");
    } catch {
      status.textContent = t("تعذّر الفصل|Could not disconnect");
    }
  };
  stored.then((item) => {
    forget.hidden = !item && !session.has(d.hash);
    if (!status.textContent)
      status.textContent =
        session.get(d.hash)?.name ||
        item?.name ||
        t(
          "اختر الملف الأصلي على هذا الجهاز|Select the original file on this device",
        );
  });
  const keep = document.createElement("button");
  keep.type = "button";
  keep.id = "keepOriginal";
  keep.textContent = t("حفظ نسخة محلية|Save local copy");
  area.querySelector(".digitalActions").append(keep);
  let copyNext = false;
  keep.onclick = () => {
    if (!confirm(copyNotice(t))) return;
    copyNext = true;
    input.click();
  };
  area.querySelector("#digitalRelink").onclick = async () => {
    copyNext = false;
    if (!window.showOpenFilePicker) return input.click();
    try {
      const [handle] = await window.showOpenFilePicker();
      await relink(await handle.getFile(), handle);
    } catch (e) {
      if (e.name !== "AbortError") input.click();
    }
  };
  input.onchange = () => {
    relink(input.files[0], null, copyNext);
    copyNext = false;
    input.value = "";
  };
  async function relink(file, handle, copy) {
    if (!file) return;
    try {
      if (file.size !== d.bytes || (await digest(file)) !== d.hash) {
        status.textContent = t("محتوى الملف مختلف|File contents differ");
        return;
      }
      if (copy) await keepCopy(file, d.hash, controller.signal);
      else await link(file, handle, d.hash, false);
      stored = storedFile(d.hash).catch(() => null);
      forget.hidden = false;
      status.textContent = copy
        ? t("حُفظت نسخة محلية|Local copy saved")
        : file.name;
    } catch {
      if (copy) {
        status.textContent = copyFailure(t);
        return;
      }
      status.textContent = t("تعذرت القراءة|Read failed");
    }
  }
  async function verified() {
    const item = await stored;
    if (item?.handle && !session.has(d.hash))
      await item.handle.requestPermission({ mode: "read" });
    const file = session.get(d.hash) || (await localFile(item));
    if (!file || (await digest(file)) !== d.hash) throw Error();
    return file;
  }
  if (d.format === "PDF") {
    if (!readingOnly && area.isConnected) ocrPanel(area, verified, t);
  }
  const client = activeReading();
  const open = area.querySelector("#digitalOpen");
  const controller = new AbortController();
  area
    .closest("dialog")
    ?.addEventListener("close", () => controller.abort(), { once: true });
  let remote;
  const progress = (i, n) =>
    (status.textContent = t("نقل|Transfer") + " " + i + " / " + n);
  if (client) {
    remote = remoteBook(client, d, controller.signal);
    const group = document.createElement("div");
    group.className = "digitalActions";
    const action = (text, id, run) => {
      const button = document.createElement("button");
      button.type = "button";
      button.id = id;
      button.textContent = t(text);
      button.onclick = async () => {
        if (client !== activeReading()) return;
        group.inert = open.disabled = true;
        try {
          await run();
        } catch (e) {
          status.textContent = transferError(e, t);
        } finally {
          group.inert = open.disabled = false;
        }
      };
      group.append(button);
      return button;
    };
    const info = document.createElement("small");
    area.append(info, group);
    const ready = () =>
      (info.textContent =
        t("متاح سحابيًا|Available in cloud") + " · " + mb(d.bytes));
    remote
      .manifest()
      .then((m) => {
        if (m) ready();
        else if (!info.textContent)
          info.textContent = t("لم يُرفع|Not uploaded");
      })
      .catch((e) => (info.textContent = transferError(e, t)));
    action("رفع أو استئناف|Upload or resume", "uploadReading", async () => {
      if (
        !confirm(
          t(
            "أملك حق نسخ الملف إلى حسابي. متابعة؟|I have permission to upload this file. Continue?",
          ) +
            " " +
            client.user +
            " · " +
            mb(d.bytes),
        )
      )
        return;
      await uploadReading(
        client,
        d,
        await verified(),
        progress,
        controller.signal,
      );
      ready();
      status.textContent = t("اكتمل الرفع والتحقق|Upload verified");
    });
    action("حفظ دون اتصال|Keep offline", "keepReading", async () => {
      const file = await remote.download(progress);
      await link(file, null, d.hash, true);
      stored = storedFile(d.hash);
      forget.hidden = false;
      status.textContent = t("متاح دون اتصال|Available offline");
    });
    action(
      "حذف النسخة السحابية|Delete cloud copy",
      "removeReading",
      async () => {
        const titles = await references(d.hash);
        if (
          !confirm(
            t(
              "حذف الملف السحابي المشترك بين هذه البطاقات؟ تبقى النسخ المحلية والموضع والبطاقات.|Delete cloud file shared by these entries? Local files, position and cards remain.",
            ) +
              "\n" +
              titles.join("\n"),
          )
        )
          return;
        cancelUpload(client, d.hash);
        await remote.remove();
        info.textContent = t("لم يُرفع|Not uploaded");
        status.textContent = t("حُذفت النسخة السحابية|Cloud copy deleted");
      },
    );
  }
  if (readingOnly) area.replaceChildren(open, status);
  open.onclick = async () => {
    open.disabled = true;
    try {
      let file;
      try {
        file = await verified();
      } catch (e) {
        if (!remote) throw e;
        file = await remote.download(progress);
      }
      if (!area.closest("dialog")?.open) return;
      status.textContent = "";
      if (medium(b) === "2") listen(file, b, t, client);
      else await readBook(file, b, t, area, client, null, readingOnly);
    } catch (e) {
      status.textContent = remote
        ? transferError(e, t)
        : t(
            "تعذّر الفتح. وصّل القرص أو أعد ربط الملف الأصلي.|Unable to open. Connect the drive or relink the original.",
          );
    } finally {
      open.disabled = false;
    }
  };
}
export async function readingFile(d, interactive = true) {
  const item = await storedFile(d.hash);
  if (interactive && item?.handle && !session.has(d.hash))
    await item.handle.requestPermission({ mode: "read" });
  const file = session.get(d.hash) || (await localFile(item));
  if (!file) throw Error("absent");
  return file;
}
export async function checkFile(d, signal) {
  try {
    const stored = await storedFile(d.hash);
    let file = session.get(d.hash);
    if (
      !file &&
      stored?.handle &&
      (await stored.handle.queryPermission({ mode: "read" })) !== "granted"
    )
      return "permission";
    file ||= await localFile(stored);
    if (!file) return "absent";
    if (file.size !== d.bytes || (await digest(file, signal)) !== d.hash)
      return "changed";
    return "ok";
  } catch (e) {
    if (e.name === "NotAllowedError") return "permission";
    return "unavailable";
  }
}

export const copyNotice = (t) =>
  t(
    "تُحفظ نسخة غير مشفّرة في هذا المتصفح دون مزامنة تلقائية. استخدم جهازًا موثوقًا. مسح بيانات الموقع يزيلها. هل تريد المتابعة؟|Save an unencrypted copy in this browser without automatic sync? Use a trusted device. Clearing site data removes it.",
  );
export const copyFailure = (t) =>
  t(
    "تعذّر الحفظ. تحقق من المساحة وأذونات المتصفح.|Cannot save. Check storage and browser permissions.",
  );
export const temporaryFile = (hash) => session.get(hash);
async function keepCopy(file, hash, signal) {
  // Commit a self-contained snapshot, never a reference to the selected path.
  await saveChunks(file, hash, file.name, signal);
  session.delete(hash);
}
export async function relinkOriginal(entry, targets, signal, mode) {
  const file = mode === "handle" ? await entry.getFile() : entry;
  const hash = await digest(file, signal);
  signal.throwIfAborted();
  if (targets.get(hash)?.digital.bytes !== file.size) return;
  if (mode === "copy") await keepCopy(file, hash, signal);
  else if (mode === "handle") {
    if (
      !(await link(file, entry, hash, false)) &&
      (await checkFile(targets.get(hash).digital, signal)) !== "ok"
    )
      throw Error("unavailable");
  } else session.set(hash, file);
  return hash;
}
