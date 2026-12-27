import { project, sources, filterResults } from "./service/protocol.js";
import { processBook } from "./maintenance.js";
import { monitor } from "./monitor.js";
import { missingMask } from "./service/stats.js";
import { officialSite } from "./brand.js";
import { hasCover, obtainCover } from "./covers.js";
import { blank, catalogFields, identity } from "./metadata.js";
const id = (lib) => "maintenance-api-" + lib;
const mode = (lib) => localStorage.getItem(id(lib));
export const remoteEnabled = (lib) => ["on", "paused"].includes(mode(lib));
export const remoteRunning = (lib) => mode(lib) === "on";
export const setRemote = (lib, state) => localStorage.setItem(id(lib), state);
export const remoteKey = id;
const message = new Map();
const issue =
  "تعذّر الاتصال بالخدمة. تحقق من الرابط والمفتاح. سيُعاد الاتصال تلقائيًا.|Service unavailable. Check the URL and key. Retrying automatically.";
export const remoteStatus = (lib, t) =>
  t(message.get(lib) || "بانتظار الاتصال بالخدمة|Waiting for service");
async function request(config, path, method = "GET", body) {
  const res = await fetch(config.url + path, {
    method,
    body: body && JSON.stringify(body),
    headers: {
      Authorization: "Bearer " + config.key,
      "Content-Type": "application/json",
    },
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
    signal: AbortSignal.timeout(30000),
  });
  if (res.status === 404 && method === "GET") return null;
  if (!res.ok) throw Error("Service error");
  return res.json();
}
export function remoteMaintenance({
  db,
  t,
  scanJob,
  rows,
  pending,
  refresh,
  notify,
  publish,
}) {
  const busy = new Set();
  let timer;
  const status = (lib, value) => {
    message.set(lib, value);
    if (lib === scanJob().library) {
      const out = document.querySelector("#remoteState");
      if (out) out.textContent = t(value);
      const small = document.querySelector("#remoteSummary");
      if (small) small.textContent = t(value);
    }
  };
  function dashboard(host, lib = scanJob().library) {
    monitor(
      host,
      t,
      async () => {
        const c = await db.cloud.get(id(lib));
        if (!c) return null;
        if (!c.batch) {
          if (c.report?.shared) {
            const info = await request(c, "/jobs/" + c.report.id + "/status");
            return {
              ...c.report,
              ...info,
              shared: !!info?.shared,
              local: true,
            };
          }
          return c.report;
        }
        const info = await request(c, "/jobs/" + c.batch.uuid + "/status");
        return info && { ...info, id: c.batch.uuid, saved: c.batch.saved };
      },
      async (uuid, remove) => {
        const c = await db.cloud.get(id(lib));
        if (!uuid || uuid !== (c.batch?.uuid ?? c.report?.id)) throw Error();
        const result = await request(
          c,
          "/jobs/" + uuid + "/share",
          remove ? "DELETE" : "PUT",
        );
        if (remove) return;
        if (!result.viewer) throw Error();
        const link = new URL("./watch.html", location.origin === "https://eisashamsi.github.io" ? officialSite : location.href);
        if (t("0|1") === "1") link.search = "?lang="+document.documentElement.lang;
        link.hash = new URL(c.url).host + "/" + uuid + "/" + result.viewer;
        return link.href;
      },
    );
  }
  async function cancel(config, collected = false) {
    if (config?.batch) {
      const saved = config.batch.saved;
      await request(
        config,
        "/jobs/" +
          config.batch.uuid +
          (collected
            ? "?collected=1&fields=" +
              (saved?.fields || 0) +
              "&covers=" +
              (saved?.covers || 0)
            : ""),
        "DELETE",
      );
      delete config.batch;
      await db.cloud.put(config);
    }
  }
  async function tick(job) {
    const lib = job.library;
    const config = await db.cloud.get(id(lib));
    if (!config) return;
    const signature = JSON.stringify(job);
    const active = () =>
      remoteRunning(lib) && signature === JSON.stringify(scanJob());
    if (!remoteRunning(lib) || config.batch?.signature !== signature)
      await cancel(config);
    if (mode(lib) === "remove") {
      if (config.report?.shared)
        await request(config, "/jobs/" + config.report.id, "DELETE");
      await db.cloud.delete(id(lib));
      localStorage.removeItem(id(lib));
      status(lib, "حُذفت المهمة وبيانات الاتصال|Task and connection removed");
      return;
    }
    if (!active()) {
      status(lib, "أُوقفت المهمة السحابية|Cloud task paused");
      return;
    }
    if (!config.batch) {
      const books = rows().filter(pending).slice(0, 10000);
      if (!books.length) {
        status(lib, "اكتملت الصيانة السحابية|Cloud maintenance complete");
        return;
      }
      status(
        lib,
        "جارٍ إرسال قائمة البحث. انتظر التأكيد قبل الإغلاق.|Submitting searches. Wait for confirmation before closing.",
      );
      config.batch = {
        uuid: crypto.randomUUID(),
        signature,
        cursor: 0,
        refs: books.map((b) => [b.id, b.syncId, b.rev, identity(b)]),
        books: books.map(project),
        masks: books.map((b) =>
          missingMask(hasCover(b) ? b : { ...b, cover: "" }, job.only),
        ),
        saved: { fields: 0, covers: 0 },
      };
      await db.cloud.put(config);
    }
    const batch = config.batch;
    const path = "/jobs/" + batch.uuid;
    if (!active()) return;
    if (batch.books) {
      const response = await request(config, path, "PUT", {
        books: batch.books,
        masks: batch.masks,
        prefs: sources(job.prefs),
      });
      if (response.total !== batch.refs.length)
        throw Error("Incomplete upload");
      delete batch.books;
      delete batch.masks;
      await db.cloud.put(config);
    }
    if (!active()) return;
    const data = await request(config, path + "?from=" + batch.cursor);
    if (!data) {
      delete config.batch;
      await db.cloud.put(config);
      return 1000;
    }
    const progress = data.done + " / " + batch.refs.length;
    const submitted = new Set(batch.refs.map((ref) => ref[0]));
    const extra = rows().some((b) => pending(b) && !submitted.has(b.id));
    status(
      lib,
      extra
        ? "استلم الخادم الدفعة الحالية فقط. تنتظر كتب أخرى إرسالها عند اكتمال الدفعة.|Only the current batch is on the server. More books await submission when it finishes."
        : "استلم الخادم القائمة. يمكنك إغلاق التطبيق. تم فحص " +
            progress +
            "|Queue confirmed. You may close the app. Checked " +
            progress,
    );
    if (data.total !== batch.refs.length || !Array.isArray(data.results))
      throw Error("Unexpected results");
    for (const result of data.results) {
      if (!active()) return;
      const [key, uid, rev, original] = batch.refs[batch.cursor];
      const b = await db.copies.get(key);
      if (
        result &&
        b &&
        b.rev === rev &&
        b.syncId === uid &&
        identity(b) === original &&
        active() &&
        pending(b)
      ) {
        const missing = catalogFields.filter((k) => blank(b[k])),
          noCover = !hasCover(b);
        const saved = await processBook(
          db,
          b,
          job,
          new AbortController().signal,
          obtainCover,
          publish,
          false,
          filterResults(result),
        );
        if (saved) {
          batch.saved ??= { fields: 0, covers: 0 };
          batch.saved.fields += missing.filter((k) => !blank(saved[k])).length;
          if (noCover && hasCover(saved)) batch.saved.covers++;
        }
        if (saved && saved.rev !== b.rev) publish(saved);
      }
      batch.cursor++;
    }
    if (data.results.length) {
      await db.cloud.put(config);
      if (lib === scanJob().library) await refresh();
    }
    if (batch.cursor === batch.refs.length) {
      if (data.stats)
        config.report = {
          ...data.stats,
          id: batch.uuid,
          applied: batch.saved,
          local: true,
        };
      await cancel(config, true);
      if (active() && rows().some(pending)) return 5000;
      status(lib, "اكتملت الصيانة السحابية|Cloud maintenance complete");
      return;
    }
    return batch.cursor < data.done ? 100 : 15000;
  }
  function run() {
    const job = scanJob(),
      lib = job.library;
    if (busy.has(lib)) return;
    clearTimeout(timer);
    if (!mode(lib)) return;
    busy.add(lib);
    const runningAtStart = mode(lib);
    let delay;
    const execute = async () => {
      delay = await tick(job);
    };
    const work = navigator.locks
      ? navigator.locks.request(id(lib), execute)
      : execute();
    work
      .catch(() => {
        status(
          lib,
          remoteRunning(lib)
            ? issue
            : "لم يؤكد الخادم إلغاء المهمة بعد. أعد الاتصال لإكمال الإلغاء.|Cancellation unconfirmed. Reconnect to finish.",
        );
        delay = 30000;
      })
      .finally(() => {
        busy.delete(lib);
        if (lib !== scanJob().library) return;
        if (
          mode(lib) !== runningAtStart ||
          JSON.stringify(job) !== JSON.stringify(scanJob())
        )
          delay = 50;
        if (delay) timer = setTimeout(run, delay);
      });
  }
  async function panel(el) {
    const lib = scanJob().library;
    el.onchange = (e) => e.stopPropagation();
    const config = await db.cloud.get(id(lib));
    if (!el.isConnected) return;
    el.innerHTML = `<legend>${t("صيانة سحابية اختيارية|Optional cloud maintenance")}</legend>
 <small>${t("للمكتبة الحالية على هذا الجهاز. يستمر الخادم بعد إطفاء الجهاز. تُرسل العناوين والمؤلفون وأرقام ISBN والناشر والسنة والطبعة واللغة إلى خادمك للبحث في المصادر المختارة. تُرسل أيضًا مؤشرات الحقول الناقصة. تُحذف بيانات الكتب عند استلام النتائج أو بعد ٧ أيام. عند مشاركة المتابعة تبقى الإحصاءات حتى نهاية المهلة. يُحفظ مفتاح الخدمة محليًا.|For this library on this device. Your server runs while the device is off. Titles, authors, ISBNs, publisher, year, edition and language are sent to your server for lookup using selected sources. Missing field flags are also sent. Book data is deleted on collection or after 7 days. Shared statistics remain until expiry. The key stays on this device.")}</small>
 <a href="https://github.com/eisaShamsi/eLibrary/blob/main/service/README.md" target="_blank" rel="noopener">${t("إعداد خادم Cloudflare الشخصي|Set up your Cloudflare server")}</a>
 ${
   config
     ? ""
     : `<label>${t("رابط الخدمة|Service URL")}<input dir="ltr" id="remoteUrl" type="url" placeholder="https://elibrary-maintenance.example.workers.dev"></label>
 <label>${t("مفتاح الخدمة|Service key")}<input type="password" dir="ltr" autocomplete="off" id="remoteToken"></label>`
 }
 <button type="button" id="remoteToggle">${config ? t("تعطيل الخدمة وحذف المهمة|Disable and delete task") : t("تفعيل الصيانة السحابية|Enable cloud maintenance")}</button>
 <output role="status" id="remoteState"></output><section id="remoteMonitor"></section>`;
    if (config) dashboard(el.querySelector("#remoteMonitor"), lib);
    const output = el.querySelector("output");
    if (config) output.textContent = remoteStatus(lib, t);
    if (config && mode(lib) === "remove") {
      const forget = document.createElement("button");
      forget.type = "button";
      forget.textContent = t(
        "نسيان المفتاح محليًا دون تأكيد الحذف من الخادم|Forget key locally without confirmed server deletion",
      );
      forget.onclick = async () => {
        if (busy.has(lib)) return;
        await db.cloud.delete(id(lib));
        localStorage.removeItem(id(lib));
        await panel(el);
      };
      el.append(forget);
    }
    const button = el.querySelector("#remoteToggle");
    button.onclick = async () => {
      button.disabled = true;
      try {
        if (config) {
          setRemote(lib, "remove");
          status(lib, "جارٍ حذف المهمة|Deleting task");
        } else {
          const url = el
            .querySelector("#remoteUrl")
            .value.trim()
            .replace(/\/$/, "");
          const key = el.querySelector("#remoteToken").value.trim();
          if (
            !/^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(url) ||
            !/^[!-~]{32,256}$/.test(key)
          )
            throw Error();
          const next = { id: id(lib), url, key };
          if (
            (await request(next, "/check"))?.version !== 1 ||
            !el.isConnected ||
            lib !== scanJob().library
          )
            throw Error();
          await db.cloud.put(next);
          setRemote(lib, "on");
          el.querySelector("#remoteToken").value = "";
        }
        notify();
        run();
        if (config) {
          while (busy.has(lib) && el.isConnected)
            await new Promise((resolve) => setTimeout(resolve, 200));
        }
        await panel(el);
      } catch {
        output.textContent = t(
          "تعذّر التفعيل. تحقق من رابط workers.dev ومفتاح الخدمة (٣٢ محرفًا على الأقل).|Check your workers.dev URL and service key (at least 32 characters).",
        );
        button.disabled = false;
      }
    };
  }
  return { panel, run, dashboard };
}
