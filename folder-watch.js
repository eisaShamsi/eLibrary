import { folders, unlink } from "./folder-store.js";
import { digest, extractDigital } from "./digital-read.js";
import { textFormats } from "./copy-medium.js";
import { countText, dateLocale } from "./regional.js";

async function* walk(dir, signal, prefix = "") {
  for await (const entry of dir.values()) {
    signal.throwIfAborted();
    const path = prefix + entry.name;
    if (entry.kind === "directory") yield* walk(entry, signal, path + "/");
    else {
      const format = entry.name.split(".").pop().toUpperCase();
      if (textFormats.includes(format)) yield { entry, path, format };
    }
  }
}

export function folderWatch({ current, allowed, load, save, finish }) {
  let controller,
    redraw = () => {},
    running,
    active,
    lastScope,
    progress;
  const scoped = (id) => allowed() && current() === id && !document.hidden;
  const stop = () => controller?.abort();
  async function scan(root, known, signal) {
    const { id: folder, library, handle } = root;
    const stats = {
      added: 0,
      indexed: 0,
      failed: 0,
      changed: 0,
      missing: 0,
      issues: [],
      checked: 0,
    };
    const guard = () => {
      if (!scoped(library)) stop();
      signal.throwIfAborted();
    };
    const issue = (name) => {
      if (stats.issues.length < 20) stats.issues.push(name);
    };
    try {
      guard();
      if ((await handle.queryPermission({ mode: "read" })) !== "granted") {
        stats.permission = true;
        return;
      }
      const seen = new Set(),
        remaining = new Map();
      await folders.entries
        .where("folder")
        .equals(folder)
        .each((row) => {
          seen.add(row.hash);
          remaining.set(row.path, row);
        });
      for await (const { entry, path, format } of walk(handle, signal)) {
        guard();
        stats.checked++;
        progress?.(handle.name, stats.checked);
        const prior = remaining.get(path);
        remaining.delete(path);
        try {
          const file = await entry.getFile();
          if (!file.size || file.size > 300 * 1024 ** 2) throw Error("size");

          const same =
            prior &&
            prior.bytes === file.size &&
            prior.modified === file.lastModified;
          if (same && !prior.pending && !prior.unavailable) {
            if (prior.needsReview) {
              stats.failed++;
              issue(entry.name);
            }
            continue;
          }
          const hash = await digest(file, signal);
          guard();
          if (prior && prior.hash !== hash) {
            if (!prior.unavailable)
              await folders.entries.update([folder, path], {
                unavailable: true,
              });
            stats.changed++;
            issue(entry.name);
            continue;
          }
          const digital = { hash, bytes: file.size, format };
          const record = {
            folder,
            path,
            hash,
            bytes: file.size,
            modified: file.lastModified,
            name: entry.name,
            handle: entry,
            pending: true,
          };
          if (prior && !prior.handle) continue;
          if (!known.has(hash)) {
            // A moved or deleted card must not reappear at the next scan.
            if (seen.has(hash)) continue;
            const data = await extractDigital(file, format);
            guard();
            if (await save(library, { ...data, digital }, guard)) stats.added++;
            known.add(hash);
          }
          guard();
          await folders.transaction(
            "rw",
            folders.roots,
            folders.entries,
            async () => {
              const latest = await folders.roots.get(folder);
              guard();
              if (!latest || latest.paused) {
                stop();
                guard();
              }
              await folders.entries.put(record);
            },
          );
          seen.add(hash);
          if (!prior || prior.pending) {
            const { indexDiscovered } = await import("./research.js");
            guard();
            try {
              await indexDiscovered(digital, signal);
              stats.indexed++;
            } catch (e) {
              if (["empty", "size"].includes(e.message))
                await folders.entries.update([folder, path], {
                  pending: false,
                  needsReview: true,
                });
              throw e;
            }
          }
          await folders.entries.update([folder, path], { pending: false });
        } catch (e) {
          guard();
          stats.failed++;
          issue(entry.name);
          if (e.name === "QuotaExceededError") break;
        }
      }
      for (const [path, row] of remaining) {
        guard();
        stats.missing++;
        issue(row.name);
        if (!row.unavailable)
          await folders.entries.update([folder, path], { unavailable: true });
      }
    } catch (e) {
      if (signal.aborted) return;
      if (e.name === "NotAllowedError") stats.permission = true;
      else stats.failed++;
    } finally {
      if (!signal.aborted)
        await folders.roots.update(folder, { stats, at: Date.now() });
    }
  }
  async function run(only) {
    const id = current();
    if (!scoped(id) || running) return;
    controller = new AbortController();
    const signal = controller.signal;
    running = true;
    active = id;
    redraw();
    try {
      await navigator.locks.request(
        "riwaq-folder-scan",
        { ifAvailable: true },
        async (lock) => {
          if (!lock || signal.aborted) return;
          const roots = (
            await folders.roots.where("library").equals(id).toArray()
          ).filter((r) => !r.paused && (!only || r.id === only));
          if (!roots.length) return;
          const known = await load(id);
          try {
            for (const root of roots) {
              if (signal.aborted || !scoped(id)) break;
              await scan(root, known, signal);
            }
          } finally {
            await finish(id);
          }
        },
      );
    } finally {
      running = false;
      controller = null;
      redraw();
      if (current() !== id) tick();
    }
  }
  const tick = () => {
    if (localStorage.riwaqFolders && navigator.locks) run().catch(() => {});
  };
  function changed() {
    const next = scoped(current()) ? current() : null;
    if (next === lastScope) return;
    lastScope = next;
    if (running && !scoped(active)) stop();
    if (!running) tick();
  }
  document.addEventListener("visibilitychange", changed);
  window.addEventListener("pagehide", stop);
  setInterval(tick, 300000);
  function open(openPanel, t, label) {
    const library = current();
    openPanel(
      t("المجلدات المرتبطة|Linked folders"),
      `<section id="folderWatch"><b></b><p></p><button type="button" class="primary" id="addFolder"></button><small role="status"></small><div></div></section>`,
    );
    const area = document.querySelector("#folderWatch"),
      add = area.querySelector("button"),
      list = area.querySelector("div"),
      status = area.querySelector("small");
    area.querySelector("b").textContent = label;
    const supported = !!(window.showDirectoryPicker && navigator.locks);
    add.hidden = !supported;
    add.textContent = t("ربط مجلد|Link folder");
    area.querySelector("p").textContent = supported
      ? t(
          "قراءة فقط. نضيف ملفات PDF وEPUB وTXT من المجلد ومجلداته الفرعية عند فتح المكتبة والعودة إليها وكل 5 دقائق أثناء ظهور التطبيق. يبقى الربط والفهرس غير المشفّر هنا. تتبع البطاقات والأغلفة إعدادات المزامنة والصيانة.|Read only. PDF, EPUB and TXT files in this folder and subfolders are added on opening or returning to the library and every 5 minutes while visible. Links and unencrypted indexes stay here. Cards and covers follow sync and maintenance settings.",
        )
      : t(
          "الربط المستمر غير مدعوم هنا. استخدم إضافة رقمية ثم فحص مجلد أو اختر الملفات يدويًا.|Persistent folders are unsupported here. Use Add digital then Scan folder or select files manually.",
        );
    const failure = t(
      "تعذّر الوصول. تحقق من الإذن والمساحة.|Access failed. Check permissions and storage.",
    );
    const safe = (fn) => async () => {
      try {
        await fn();
      } catch (e) {
        if (e.name !== "AbortError") status.textContent = failure;
      }
    };
    progress = (name, n) => {
      if (n === 1 || n % 10 === 0)
        status.textContent =
          t("جارٍ فحص المجلدات…|Scanning folders…") +
          " " +
          name +
          " · " +
          countText(n);
    };
    let revision = 0;
    redraw = safe(async () => {
      const seq = ++revision;
      const rows = await folders.roots
        .where("library")
        .equals(library)
        .toArray();
      if (seq !== revision || !area.isConnected) return;
      add.disabled = !!running;
      status.textContent = running
        ? t("جارٍ فحص المجلدات…|Scanning folders…")
        : "";
      list.replaceChildren();
      for (const r of rows) {
        const box = document.createElement("section");
        list.append(box);
        function line(tag, value) {
          const el = document.createElement(tag);
          el.textContent = value;
          box.append(el);
          return el;
        }
        line("b", r.handle.name);
        if (r.at)
          line(
            "small",
            new Intl.DateTimeFormat(dateLocale(), {
              dateStyle: "medium",
              timeStyle: "short",
              numberingSystem: "latn",
            }).format(r.at),
          );
        const s = r.stats;
        if (r.paused) line("p", t("متوقف مؤقتًا|Paused"));
        if (s?.permission) line("p", t("يتطلب إذنًا|Permission needed"));
        else if (s) {
          line(
            "p",
            [
              [t("فُحص|Checked"), s.checked],
              [t("أُضيف|Added"), s.added],
              [t("فُهرس|Indexed"), s.indexed],
              [t("تغيّر المحتوى|Changed content"), s.changed],
              [t("تعذّر|Failed"), s.failed],
              [t("مفقود|Missing"), s.missing],
            ]
              .map(([k, v]) => k + " " + countText(v))
              .join(" · "),
          );
          if (s.issues.length) line("small", s.issues.join(" · "));
        }
        function action(title, fn, disabled = running) {
          const btn = line("button", title);
          btn.type = "button";
          btn.disabled = !!disabled;
          btn.onclick = safe(fn);
        }
        if (!r.paused)
          action(
            s?.permission
              ? t("تجديد الإذن|Renew permission")
              : t("فحص الآن|Scan now"),
            async () => {
              if (
                (await r.handle.requestPermission({ mode: "read" })) !==
                "granted"
              )
                throw Error();
              await run(r.id);
            },
          );
        action(
          r.paused ? t("استئناف|Resume") : t("إيقاف مؤقت|Pause"),
          async () => {
            stop();
            await folders.roots.update(r.id, { paused: !r.paused });
            await redraw();
            if (r.paused) await run(r.id);
          },
          false,
        );
        action(t("فصل المجلد|Unlink folder"), async () => {
          if (
            !confirm(
              t(
                "فصل المجلد وإزالة روابطه المحلية؟ تبقى الملفات والبطاقات والفهارس.|Unlink this folder and remove its local links? Files, cards and indexes remain.",
              ),
            )
          )
            return;
          await navigator.locks.request("riwaq-folder-scan", () =>
            unlink(r.id),
          );
          await redraw();
        });
      }
    });
    add.onclick = safe(async () => {
      const handle = await window.showDirectoryPicker({ mode: "read" });
      if (!area.closest("dialog[open]") || current() !== library) return;
      for (const r of await folders.roots.toArray())
        if (await handle.isSameEntry(r.handle)) {
          status.textContent = t(
            "هذا المجلد مرتبط بالفعل.|This folder is already linked.",
          );
          return;
        }
      if (
        !confirm(
          t(
            "إضافة الكتب الحالية والجديدة تلقائيًا إلى هذه المكتبة؟|Automatically add existing and new books to this library?",
          ) +
            "\n" +
            handle.name +
            " → " +
            label,
        )
      )
        return;
      const id = crypto.randomUUID();
      localStorage.riwaqFolders = "1";
      await folders.roots.add({ id, library, handle, paused: false });
      await run(id);
      await redraw();
    });
    area.closest("dialog").addEventListener(
      "close",
      () => {
        progress = null;
        redraw = () => {};
      },
      { once: true },
    );
    redraw();
  }
  return { open, changed };
}
