import { numberLocale } from "./regional.js";
import { bookStore } from "./reading-store.js";
import { bookLibrary, libraryName } from "./title.js";
export { folderStore } from "./reading-store.js";

let current = () => null;
const option = (client) => "riwaq.files." + client.scope;
export const activeReading = () => {
  const c = current();
  return c && localStorage[option(c)] === "yes" ? c : null;
};
export function configureReading(get, items) {
  lookup = items;
  current = get;
}
export function remoteBook(client, d, signal) {
  return bookStore(client, d, () => {
    signal?.throwIfAborted();
    if (client !== activeReading()) throw Error("disconnected");
    if (
      localStorage[option(client) + ".unmetered"] === "yes" &&
      (navigator.connection?.saveData ||
        navigator.connection?.type === "cellular")
    )
      throw Error("metered");
  });
}
// Store only fingerprints for interrupted, explicitly approved transfers.
// The account, catalog, local bytes and permission are checked again on retry.
let lookup;
const uploading = new Set();
const uploadKey = (c, hash) => option(c) + ".upload." + hash;
function waiting(c) {
  const prefix = uploadKey(c, "");
  return Object.keys(localStorage)
    .filter((k) => k.startsWith(prefix))
    .map((k) => k.slice(prefix.length))
    .filter((hash) => /^[a-f0-9]{64}$/.test(hash));
}
export function cancelUpload(c, hash) {
  localStorage.removeItem(uploadKey(c, hash));
}
export async function uploadReading(c, d, file, progress, signal) {
  const key = uploadKey(c, d.hash);
  if (uploading.has(key) || c !== activeReading()) throw Error("busy");
  signal?.throwIfAborted();
  uploading.add(key);
  try {
    localStorage[key] = "pending";
    const remote = remoteBook(c, d, {
      throwIfAborted() {
        signal?.throwIfAborted();
        if (!localStorage[key])
          throw new DOMException("Cancelled", "AbortError");
      },
    });
    await remote.upload(file, progress);
    cancelUpload(c, d.hash);
  } catch (e) {
    if (signal?.aborted || e.message === "changed") cancelUpload(c, d.hash);
    throw e;
  } finally {
    uploading.delete(key);
  }
}
async function resumeTransfers(c) {
  const hashes = waiting(c);
  if (!hashes.length) return;
  const books = await lookup();
  const { readingFile } = await import("./digital.js");
  for (const hash of hashes) {
    if (c !== activeReading()) break;
    const d = books.find((b) => b.digital?.hash === hash)?.digital;
    if (!d) {
      cancelUpload(c, hash);
      continue;
    }
    const key = uploadKey(c, hash);
    if (uploading.has(key)) continue;
    try {
      const file = await readingFile(d, false);
      if (localStorage[key]) await uploadReading(c, d, file, () => {});
    } catch {
      /* Relink or retry from the card after a permissions or network error. */
    }
  }
}

const pending = new Map();
function positionKey(client, d) {
  return "riwaq.position." + (client?.scope || "local") + "." + d.hash;
}
function localPosition(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}
export async function position(client, d) {
  const key = positionKey(client, d);
  if (!client) return localPosition(key);
  if (pending.has(key)) await pending.get(key).catch(() => {});
  const local = localPosition(key);
  const task = remoteBook(client, d)
    .position(local)
    .then((value) => {
      if (
        value &&
        client === activeReading() &&
        (!localPosition(key) || value.time >= localPosition(key).time)
      ) {
        localStorage[key] = JSON.stringify(value);
        localStorage[positionKey(null, d)] = JSON.stringify(value);
      }
      return localPosition(key);
    });
  pending.set(key, task);
  try {
    return await task;
  } finally {
    if (pending.get(key) === task) pending.delete(key);
  }
}
export function mark(client, d, page) {
  const key = positionKey(client, d);
  localStorage[key] = JSON.stringify({
    page,
    time: Date.now(),
    bytes: d.bytes,
    dirty: true,
  });
  if (client) localStorage[positionKey(null, d)] = localStorage[key];
}
export function lastPage(client, d) {
  return localPosition(positionKey(client, d))?.page || 1;
}
export function retryMarks() {
  const client = activeReading();
  if (!client) return;
  resumeTransfers(client).catch(() => {});
  const pre = "riwaq.position." + client.scope + ".";
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(pre) && localPosition(key)?.dirty && !pending.has(key)) {
      const hash = key.slice(pre.length);
      if (/^[a-f0-9]{64}$/.test(hash))
        position(client, { hash, bytes: localPosition(key).bytes }).catch(
          () => {},
        );
    }
  }
}
window.addEventListener("online", retryMarks);
export const mb = (n) =>
  (n / 1048576).toLocaleString(numberLocale(), { maximumFractionDigits: 2 }) +
  " MB";
export function transferError(e, t) {
  if (e.message === "metered")
    return t("النقل متوقف لتوفير البيانات.|Transfer paused to save data.");
  if (e.message === "cloudkit")
    return t(
      "تحقّق من إعداد DigitalAsset في CloudKit ومن تسجيل الدخول.|Check the CloudKit DigitalAsset setup and sign-in.",
    );
  if (e.message === "missing")
    return t(
      "لا توجد نسخة سحابية مكتملة. أعد الربط أو ارفع الكتاب من جهازه الأصلي.|No completed cloud copy. Relink or upload from the original device.",
    );
  if (e.message === "integrity")
    return t(
      "لم تتطابق البصمة. أعد الرفع من الأصل.|Integrity check failed. Upload again from original.",
    );
  if (e.message === "401") return t("أعد تسجيل الدخول.|Sign in again.");
  if (e.name === "AbortError") return t("توقف النقل|Stopped");
  return t(
    "تعذّر النقل. راجع الاتصال والمساحة والإذن أو أعد ربط الملف ثم حاول مجددًا.|Transfer failed. Check connection, quota and permissions or relink and retry.",
  );
}
export function readingPanel(box, db, t) {
  if (!box) return;
  const c = current();
  box.innerHTML = "<legend>" + t("ملفات القراءة|Reading files") + "</legend>";
  if (!c) {
    box.append(
      t(
        "اربط حسابًا أو مجلدًا وفعّل مزامنة المقتنيات لإتاحة الكتب بين الأجهزة.|Connect an account or folder and enable item sync to access books across devices.",
      ),
    );
    return;
  }
  const label = document.createElement("label"),
    toggle = document.createElement("input"),
    body = document.createElement("div");
  toggle.type = "checkbox";
  toggle.id = "enableReading";
  toggle.checked = !!activeReading();
  label.append(
    toggle,
    t(
      "مزامنة الملفات المختارة وموضع القراءة|Sync selected files and reading position",
    ) +
      " · " +
      c.user,
  );
  box.append(label, body);
  toggle.onchange = () => {
    if (current() !== c) return;
    localStorage[option(c)] = toggle.checked ? "yes" : "no";
    if (toggle.checked) retryMarks();
    else for (const hash of waiting(c)) cancelUpload(c, hash);
    readingPanel(box, db, t);
  };
  if (!toggle.checked) return;
  body.innerHTML = `<small>${t("اختر ما يحق لك نسخه فقط. تُحفظ الملفات في مساحة المزامنة دون تشفير إضافي. يُزامَن موضع القراءة لكل ملف تفتحه. يُعاد الرفع المنقطع عند الاتصال. التعطيل لا يحذف النسخ.|Only upload files you may copy. Stored without extra encryption. Positions sync for files you read. Interrupted uploads retry on reconnect. Turning off keeps copies.")}</small>
  <details><summary>${t("اختيار الكتب للرفع|Select books to upload")}</summary>
  <select aria-label="${t("المكتبة|Library")}"><option value="">${t("كل المكتبات|All libraries")}</option></select>
  <label><input type="checkbox" id="allReading">${t("تحديد الكل|Select all")}</label>
  <div class="readingList"></div><small></small><button type="button" id="uploadBooks">${t("رفع أو استئناف|Upload or resume")}</button><p role="status"></p></details>`;
  const queued = waiting(c);
  if (queued.length) {
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.textContent =
      t("إلغاء الرفع المعلّق|Cancel pending uploads") + " · " + queued.length;
    cancel.onclick = () => {
      for (const hash of queued) cancelUpload(c, hash);
      cancel.remove();
    };
    body.append(cancel);
  }
  if (
    navigator.connection &&
    ("type" in navigator.connection || "saveData" in navigator.connection)
  ) {
    const limit = document.createElement("label"),
      input = document.createElement("input"),
      key = option(c) + ".unmetered";
    input.type = "checkbox";
    input.checked = localStorage[key] === "yes";
    input.onchange = () => (localStorage[key] = input.checked ? "yes" : "no");
    limit.append(
      input,
      t(
        "أوقف النقل عند رصد شبكة خلوية أو وضع توفير البيانات|Pause when cellular or data saver is detected",
      ),
    );
    body.querySelector("details").before(limit);
  }
  const details = body.querySelector("details"),
    filter = body.querySelector("select"),
    list = body.querySelector(".readingList"),
    all = body.querySelector("#allReading"),
    button = body.querySelector("button"),
    status = body.querySelector("p");
  let rows = [],
    selected = [],
    controller;
  function update() {
    selected = rows.filter((b, i) => list.children[i].firstChild.checked);
    const total = selected.reduce((n, b) => n + b.digital.bytes, 0);
    all.checked = !!rows.length && selected.length === rows.length;
    list.nextElementSibling.textContent =
      selected.length +
      " · " +
      mb(total) +
      (c.free == null ? "" : " · " + t("المتاح|Available") + " " + mb(c.free));
    button.disabled = !selected.length;
  }
  details.ontoggle = async () => {
    if (!details.open || details.dataset.loaded) return;
    details.dataset.loaded = "1";
    const books = (await db.copies.toArray()).filter((b) => b.digital?.hash);
    const cards = await db.cards.toArray();
    for (const id of new Set(books.map(bookLibrary)))
      filter.add(
        new Option(
          libraryName(cards.find((v) => v.id === id) || { id }, t),
          id,
        ),
      );
    filter.onchange = () => {
      const byHash = new Map();
      for (const b of books)
        if (!filter.value || String(bookLibrary(b)) === filter.value)
          byHash.set(b.digital.hash, b);
      rows = [...byHash.values()];
      list.replaceChildren();
      for (const b of rows) {
        const label = document.createElement("label"),
          input = document.createElement("input");
        input.type = "checkbox";
        input.onchange = update;
        label.append(input, b.title + " · " + mb(b.digital.bytes));
        list.append(label);
      }
      update();
    };
    filter.onchange();
  };
  all.onchange = () => {
    for (const input of list.querySelectorAll("input"))
      input.checked = all.checked;
    update();
  };
  button.onclick = async () => {
    if (controller) {
      controller.abort();
      return;
    }
    const batch = selected.slice();
    if (
      !batch.length ||
      !confirm(
        t(
          "أملك حق نسخ الملفات المحددة. متابعة الرفع؟|I have permission to copy these files. Continue?",
        ) +
          " " +
          list.nextElementSibling.textContent,
      )
    )
      return;
    controller = new AbortController();
    const panelDialog = box.closest("dialog");
    const stop = () => controller?.abort();
    panelDialog?.addEventListener("close", stop, { once: true });
    button.textContent = t("إيقاف|Stop");
    filter.disabled = all.disabled = true;
    list.inert = true;
    let ok = 0,
      fail = 0,
      last = "";
    try {
      const { readingFile } = await import("./digital.js");
      for (const b of batch) {
        if (
          controller.signal.aborted ||
          activeReading() !== c ||
          !body.isConnected
        )
          break;
        const progress = (i, n) =>
          (status.textContent = b.title + " · " + i + " / " + n);
        progress(0, Math.ceil(b.digital.bytes / 4194304));
        try {
          await uploadReading(
            c,
            b.digital,
            await readingFile(b.digital),
            progress,
            controller.signal,
          );
          ok++;
        } catch (e) {
          if (controller.signal.aborted) break;
          fail++;
          last = b.title + " · " + transferError(e, t);
        }
      }
    } finally {
      status.textContent =
        t("اكتمل|Completed") +
        " " +
        ok +
        " · " +
        t("تعذّر|Failed") +
        " " +
        fail +
        " · " +
        t("متبقٍ|Remaining") +
        " " +
        (batch.length - ok - fail) +
        " " +
        last;
      panelDialog?.removeEventListener("close", stop);
      controller = null;
      filter.disabled = all.disabled = list.inert = false;
      button.textContent = t("رفع أو استئناف|Upload or resume");
    }
  };
}
