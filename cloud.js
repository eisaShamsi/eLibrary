import { dateLocale } from "./regional.js";
import {
  configureReading,
  folderStore,
  readingPanel,
  retryMarks,
} from "./reading-cloud.js";
import { brandName } from "./brand.js";
import { deskSnapshot } from "./desk-sync.js";
import { accountSync } from "./accounts.js";
import { enabled, snapshotSettings } from "./sync-options.js";
// One writer per file. A cloud client may deliver older snapshots out of order.
const providers = ["iCloud Drive", "Microsoft OneDrive", "Google Drive"];
const filePattern = /^eLibrary-[a-f0-9-]{36}\.sync\.json$/;
const permission = { mode: "readwrite" };
export function cloudStorage(db, merge, t) {
  let folder,
    active = false,
    dirty = true,
    scopeVersion = 0,
    working = false,
    seen = new Map(),
    timer,
    notice = "",
    provider = Number(localStorage.cloudProvider) || 0;
  if (!providers[provider]) {
    provider = 0;
    localStorage.removeItem("cloudProvider");
  }
  const accounts = accountSync({
    snapshot,
    read,
    t,
    folderLinked: () => !!folder,
    redraw,
  });
  let directory;
  configureReading(
    () =>
      enabled("books")
        ? folder
          ? active && directory
          : accounts.reading()
        : null,
    () => db.copies.toArray(),
  );
  const display = () => {
    const area = document.querySelector("#cloudState");
    if (area) area.textContent = notice;
  };
  function report(label) {
    notice = t(label);
    display();
  }
  function failure(e) {
    if (e.name !== "AbortError")
      report(
        "تعذّرت المزامنة. تحقق من الأذونات والملف والمساحة ثم أعد المحاولة.|Sync failed. Check permissions, file and space, then retry.",
      );
  }
  window.addEventListener("projects-edited", () => {
    if (enabled("projects")) changed();
  });
  window.addEventListener("roadmaps-edited", () => {
    if (enabled("roadmaps")) changed();
  });
  window.addEventListener("quotes-edited", () => {
    if (enabled("quotes")) changed();
  });
  window.addEventListener("identities-edited", () => {
    if (enabled("identities")) changed();
  });
  async function snapshot() {
    const identities = enabled("identities")
      ? await (
          await import("./identity-store.js")
        ).snapshotLinks(await db.copies.toArray())
      : undefined;
    const projects = enabled("projects")
      ? await (await import("./project-vault.js")).snapshot()
      : undefined;
    const roadmaps = enabled("roadmaps")
      ? await (await import("./roadmap-store.js")).planSnapshot()
      : undefined;
    const quotes = enabled("quotes")
      ? await (await import("./quotation-store.js")).quoteSnapshot()
      : undefined;
    return db.transaction(
      "r",
      db.copies,
      db.deleted,
      db.cards,
      db.desk,
      db.journal,
      async () => {
        const rows = enabled("books")
          ? [...(await db.copies.toArray()), ...(await db.deleted.toArray())]
          : [];
        return new File(
          [
            JSON.stringify({
              format: "eLibrary-1",
              device: enabled("books")
                ? (localStorage.libraryDevice ||= crypto.randomUUID())
                : undefined,
              card: enabled("card") ? await db.cards.get(1) : undefined,
              libraries: enabled("card")
                ? (await db.cards.toArray()).filter((c) => c.id !== 1)
                : undefined,
              identities: enabled("identities") ? identities : undefined,
              projects: enabled("projects") ? projects : undefined,
              roadmaps: enabled("roadmaps") ? roadmaps : undefined,
              quotes: enabled("quotes") ? quotes : undefined,
              preferences: snapshotSettings(),
              desk: await deskSnapshot(db, enabled),
              rows: rows.map(({ id, ...r }) => r),
            }),
          ],
          "eLibrary-" +
            (localStorage.libraryDevice ||= crypto.randomUUID()) +
            ".sync.json",
          { type: "application/json" },
        );
      },
    );
  }
  async function read(file, check) {
    const data = JSON.parse(await file.text());
    if (data?.format !== "eLibrary-1" || !Array.isArray(data.rows))
      throw Error("Invalid snapshot");
    const projects = enabled("projects") && data.projects
      ? (await import("./project-vault.js")).packets(data.projects)
      : null;
    const plans = enabled("roadmaps") && data.roadmaps
      ? (await import("./roadmap-store.js")).validatePlans(data.roadmaps)
      : null;
    const linkData =
      enabled("identities") && data.identities
        ? (await import("./identity-store.js")).validateLinks(data.identities)
        : null;
    const applied = await merge(
      data.rows,
      check,
      data.card,
      data.preferences,
      data.libraries,
      data.desk,
      data.device,
    );
    if (projects && enabled("projects") && check()) {
      const count = await (await import("./project-vault.js")).receive(projects, () => enabled("projects") && check());
      if (count) {applied.length += count;changed();}
    }
    if (plans && enabled("roadmaps") && check()) {
      const { mergePlans } = await import("./roadmap-store.js");
      const count = await mergePlans(plans, () => enabled("roadmaps") && check());
      if (count) {
        applied.length += count;
        changed();
      }
    }
    if (enabled("quotes") && data.quotes && check()) {
      const { mergeQuotes } = await import("./quotation-store.js");
      const count = await mergeQuotes(
        data.quotes,
        () => enabled("quotes") && check(),
      );
      if (count) {
        window.dispatchEvent(new Event("quotes-received"));
        changed();
        applied.length += count;
      }
    }
    if (linkData && enabled("identities") && check()) {
      const { mergeLinks } = await import("./identity-store.js");
      const n = await mergeLinks(
        linkData,
        await db.copies.toArray(),
        () => enabled("identities") && check(),
      );
      if (n) {
        changed();
        applied.length += n;
      }
    }
    return applied;
  }
  function changed() {
    accounts.changed();
    dirty = true;
    if (active && !timer)
      timer = setTimeout(() => {
        timer = null;
        run();
      }, 850);
  }
  async function run() {
    if (!active || working) return;
    working = true;
    const root = folder,
      version = scopeVersion;
    const alive = () => active && folder === root && version === scopeVersion;
    try {
      if ((await root.queryPermission(permission)) !== "granted") {
        active = false;
        report(
          "أعد منح المجلد إذن القراءة والكتابة.|Grant folder access again.",
        );
        redraw();
        return;
      }
      for await (const [name, entry] of root.entries()) {
        if (!alive()) return;
        if (entry.kind !== "file" || !filePattern.test(name)) continue;
        const file = await entry.getFile();
        const version = file.lastModified + "-" + file.size;
        if (seen.get(name) === version) continue;
        await read(file, alive);
        seen.set(name, version);
      }
      if (alive() && dirty) {
        dirty = false;
        const file = await snapshot();
        if (!alive()) return;
        const handle = await root.getFileHandle(file.name, { create: true });
        const stream = await handle.createWritable();
        try {
          await stream.write(file);
          if (!alive()) {
            await stream.abort();
            return;
          }
          await stream.close();
        } catch (e) {
          await stream.abort().catch(() => {});
          throw e;
        }
      }
      if (alive()) {
        localStorage.lastLibrarySync = Date.now();
        notice =
          t("آخر مزامنة مع المجلد|Last folder sync") +
          " · " +
          new Date().toLocaleTimeString(dateLocale());
        display();
      }
    } catch (e) {
      dirty = true;
      if (alive()) failure(e);
    } finally {
      working = false;
    }
  }
  setInterval(() => {
    if (active && !document.hidden) run();
  }, 10000);
  window.addEventListener("focus", () => run());
  function redraw() {
    const box = document.querySelector("#cloudPanel");
    if (box) panel(box);
  }
  async function link(handle) {
    if ((await handle.requestPermission(permission)) !== "granted")
      throw Error("Permission");
    const scope =
      handle === folder && directory
        ? directory.scope
        : "folder:" + crypto.randomUUID();
    await db.cloud.put({ id: 1, handle, provider, scope });
    directory = folderStore(handle, scope);
    folder = handle;
    active = true;
    retryMarks();
    dirty = true;
    seen.clear();
    redraw();
    await run();
  }
  db.cloud
    .get(1)
    .then(async (saved) => {
      if (!saved) return;
      if (!providers[saved.provider]) {
        await db.cloud.delete(1);
        return;
      }
      provider = saved.provider;
      folder = saved.handle;
      if (!saved.scope) {
        saved.scope = "folder:" + crypto.randomUUID();
        await db.cloud.put(saved);
      }
      directory = folderStore(folder, saved.scope);
      active = (await folder.queryPermission(permission)) === "granted";
      retryMarks();
      if (!active) report("يلزم تجديد إذن المجلد.|Renew folder permission.");
      redraw();
      run();
    })
    .catch(failure)
    .finally(() => accounts.start());
  function panel(box) {
    accounts.panel(document.querySelector("#accountPanel"));
    readingPanel(document.querySelector("#readingCloud"), db, t);
    box.onchange = (e) => e.stopPropagation();
    box.innerHTML = `<legend>${t("مجلد متزامن أو نقل يدوي|Synced folder or manual transfer")}</legend>
 <label>${t("وجهة ملفات المزامنة|Sync file destination")}<select id="cloudService" ${folder ? "disabled" : ""}>${providers.map((p, i) => `<option value="${i}" ${i === provider ? "selected" : ""}>${p}</option>`).join("")}</select></label>
 <small>${t("ملف المزامنة غير مشفّر. قد يشمل السجل وصور المكتبة والأسعار والحذف حسب اختياراتك. استخدم مجلدًا خاصًا ومصدرًا موثوقًا. تُدمج التعديلات وفق أحدث توقيت لكل مقتنى. هذا الخيار يستخدم تطبيق الملفات.|Sync files are unencrypted and may include history, images, prices and deletions depending on your choices. Use a private folder and trusted files. Latest timestamp wins per item. This option uses the file manager.")}</small>
 <small>${t("اختر مجلدًا مخصصًا داخل الخدمة نفسها على كل جهاز، أو احفظ الملف وادمجه يدويًا من تطبيق الملفات. تعتمد سرعة النقل على الخدمة.|Choose the same dedicated synced folder on each device, or save and merge manually via Files. Transfer time depends on the provider.")}</small>
 ${window.showDirectoryPicker && !accounts.linked() ? `<button id="linkFolder">${active ? t("مزامنة الآن|Sync now") : folder ? t("تجديد إذن المجلد|Renew permission") : t("ربط مجلد للمزامنة التلقائية|Connect folder for automatic sync")}</button>${folder ? `<b id="folderName"></b><button id="unlinkFolder">${t("فصل المجلد|Disconnect folder")}</button>` : ""}` : accounts.linked() ? "" : `<small>${t("يدعم هذا المتصفح النقل اليدوي فقط.|This browser only supports manual file transfer.")}</small>`}
 <div class="pair"><button id="shareCloud">${t("حفظ أو مشاركة الملف|Save or share file")}</button><button id="mergeCloud">${t("دمج ملف مزامنة|Merge sync file")}</button></div>
 <input hidden type="file" accept=".json" id="cloudFile"><small id="cloudState" role="status"></small>`;
    const $ = (s) => box.querySelector(s);
    display();
    $("#cloudService").onchange = (e) => {
      provider = +e.target.value;
      localStorage.cloudProvider = provider;
      notice = "";
      panel(box);
    };
    if ($("#linkFolder"))
      $("#linkFolder").onclick = async () => {
        try {
          if (active) return run();
          if (
            !confirm(
              t(
                "سيُقرأ مجلد المزامنة وتُدمج ملفاته بما فيها عمليات الحذف، وستُحفظ مكتبتك فيه. متابعة؟|Merge files including deletions and save your library in this folder?",
              ),
            )
          )
            return;
          await link(folder || (await window.showDirectoryPicker(permission)));
        } catch (e) {
          failure(e);
        }
      };
    if ($("#unlinkFolder")) {
      $("#folderName").textContent = folder.name;
      $("#unlinkFolder").onclick = async () => {
        active = false;
        folder = null;
        await db.cloud.delete(1);
        notice = "";
        panel(box);
      };
    }
    $("#shareCloud").onclick = async () => {
      try {
        const file = await snapshot();
        if (navigator.canShare?.({ files: [file] }))
          await navigator.share({ files: [file], title: brandName });
        else {
          const url = URL.createObjectURL(file);
          const a = document.createElement("a");
          a.href = url;
          a.download = file.name;
          a.click();
          setTimeout(() => URL.revokeObjectURL(url), 30000);
        }
      } catch (e) {
        failure(e);
      }
    };
    $("#mergeCloud").onclick = () => $("#cloudFile").click();
    $("#cloudFile").onchange = async (e) => {
      const file = e.target.files[0];
      e.target.value = "";
      if (
        !file ||
        !confirm(
          t(
            "دمج التغييرات وعمليات الحذف من هذا الملف؟|Merge changes and deletions from this file?",
          ),
        )
      )
        return;
      try {
        const rows = await read(file, () => true);
        notice =
          t("عدد التغييرات المطبقة|Changes applied") + " · " + rows.length;
        display();
        if (rows.length) changed();
      } catch (e) {
        failure(e);
      }
    };
  }
  return {
    inventoryClient:()=>enabled("books")?(folder?(active?directory:null):accounts.reading()):null,
    panel,
    changed,
    reconfigure() {
      accounts.reconfigure();
      readingPanel(document.querySelector("#readingCloud"), db, t);
      scopeVersion++;
      seen.clear();
      changed();
    },
  };
}
