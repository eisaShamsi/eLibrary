import { numberLocale, dateLocale } from "./regional.js";
import { retryMarks } from "./reading-cloud.js";
import { registrations } from "./provider-config.js";
import {
  saveSession,
  restoreSession,
  currentSession,
  configured,
  publicId,
  forget,
  finishLogin,
  login,
  appleLogin,
  callbackURL,
} from "./account-auth.js";
import { stores, appleStore } from "./account-stores.js";
const providers = {
  local: "محلي فقط (دون حساب)|Local only (no account)",
  google: "Google Drive",
  microsoft: "Microsoft OneDrive",
  apple: "Apple iCloud · CloudKit",
};
// Persist only a known preference key, never the input from a session or the DOM.
function rememberProvider(value) {
  const key = Object.keys(providers).find((name) => name === value);
  if (key) localStorage.setItem("accountProvider", key);
  else localStorage.removeItem("accountProvider");
  return key || "local";
}
const keys = {
  google: "OAuth Client ID",
  microsoft: "Application (client) ID",
  apple: "Container ID",
  appleToken: "CloudKit Web API Token",
};
const modes = {
  live: "عند التغيير|On change",
  open: "عند فتح التطبيق|On launch",
  manual: "يدوي|Manual",
};
const format = (n) =>
  n == null
    ? "—"
    : (n / 1048576).toLocaleString(numberLocale(), {
        maximumFractionDigits: 1,
      }) + " MB";
export function accountSync({ snapshot, read, t, folderLinked, redraw }) {
  if (!Object.hasOwn(providers, localStorage.accountProvider))
    localStorage.removeItem("accountProvider");
  localStorage.removeItem("eLibrary.evernoteClient");
  localStorage.removeItem("eLibrary.public.dropbox");
  let provider = localStorage.accountProvider || "local",
    mode = localStorage.accountMode || "live";
  let paused = localStorage.pauseCloud === "yes",
    store,
    abort,
    notice = "",
    devices = [],
    last = "",
    busy = false,
    dirty = true,
    schedule,
    generation = 0,
    runId = 0;
  const seen = new Map();
  const linked = () => !!store || !!currentSession();
  const draw = () => {
    const el = document.querySelector("#accountPanel");
    if (el) panel(el);
  };
  const state = () => {
    const el = document.querySelector("#accountState");
    if (el) el.textContent = notice;
  };
  function failure(e) {
    notice =
      e.message === "401" || e.message === "auth"
        ? t(
            "انتهت الجلسة أو لم يكتمل التفويض. أعد تسجيل الدخول.|Session expired or authorization incomplete. Sign in again.",
          )
        : e.message === "duplicates"
          ? t(
              "توجد ملفات أو مجلدات متكررة. راجع النسخ في حسابك.|Duplicate files or folders. Check your account.",
            )
          : e.message === "429"
            ? t("بلغت حد الطلبات. حاول لاحقًا.|Rate limited. Try again later.")
            : e.message === "config"
              ? t(
                  "يلزم إعداد معرّف التطبيق أولًا.|Register the application first.",
                )
              : t(
                  "تعذّر الاتصال أو نقل الملف. تحقّق من الشبكة والأذونات وإعداد الخدمة ومساحة التخزين.|Could not connect or transfer data. Check connectivity, permissions, service setup and quota.",
                ) + (/^\d{3}$/.test(e.message) ? " (" + e.message + ")" : "");
    state();
  }
  function disconnect() {
    generation++;
    runId++;
    clearTimeout(schedule);
    schedule = null;
    abort?.abort();
    forget();
    const old = store;
    store = null;
    devices = [];
    seen.clear();
    busy = false;
    last = "";
    dirty = true;
    notice = t(
      "تم الفصل. تبقى النسخ في حسابك.|Disconnected. Cloud copies remain.",
    );
    old?.disconnect?.();
    draw();
    redraw();
  }
  function changed() {
    dirty = true;
    if (store && !paused && mode === "live" && !schedule) {
      schedule = setTimeout(() => {
        schedule = null;
        run();
      }, 1000);
    }
  }
  async function run() {
    if (busy || paused || !store || folderLinked()) return;
    const id = ++runId,
      client = store,
      alive = () => id === runId && store === client;
    busy = true;
    notice = t("جارٍ المزامنة…|Syncing…");
    state();
    try {
      if (currentSession()?.expires <= Date.now()) throw Error("401");
      const files = await client.list();
      if (!alive()) return;
      if (new Set(files.map((f) => f.name)).size !== files.length)
        throw Error("duplicates");
      for (const file of files) {
        if (!alive()) return;
        if (file.version != null && seen.get(file.name) === file.version)
          continue;
        const blob = await file.read();
        if (!alive()) return;
        await read(blob, alive);
        seen.set(file.name, file.version);
      }
      if (!alive()) return;
      if (dirty) {
        dirty = false;
        const file = await snapshot(),
          old = files.find((f) => f.name === file.name);
        if (!alive()) return;
        await client.write(file, old);
        if (!alive()) return;
        if (!old) files.push({ name: file.name });
      }
      devices = files.map((f) => f.name.slice(9, 17));
      localStorage.lastLibrarySync = Date.now();
      last = new Date().toLocaleString(dateLocale());
      notice = t("تمت المزامنة|Synced");
    } catch (e) {
      if (!alive()) return;
      dirty = true;
      failure(e);
      if (e.message === "401") {
        forget();
        store = null;
        redraw();
      }
    } finally {
      if (alive() || id === runId) {
        busy = false;
        draw();
      }
    }
  }
  async function connect(session, restoring = false) {
    const token = ++generation;
    abort = new AbortController();
    provider = rememberProvider(session.provider);
    if (folderLinked()) {
      forget();
      throw Error("folder");
    }
    try {
      const account =
        provider === "apple"
          ? await appleStore(await appleLogin(), abort.signal)
          : await stores[provider](session.access, abort.signal);
      if (token !== generation || folderLinked()) {
        account.disconnect?.();
        return;
      }
      if (
        !restoring &&
        !confirm(
          t(
            "ربط هذا الحساب ومزامنة العناصر المحددة بما فيها التعديلات والحذف؟|Link this account and sync selected data including changes and deletions?",
          ) +
            "\n" +
            account.user +
            "\n" +
            account.path,
        )
      ) {
        notice = t("لم يتم الربط|Connection cancelled");
        account.disconnect?.();
        forget();
        return;
      }
      if (provider !== "apple" && !restoring) {
        await saveSession(session);
        if (token !== generation || folderLinked()) {
          account.disconnect?.();
          forget();
          return;
        }
      }
      account.scope = provider + ":" + account.identity;
      store = account;
      retryMarks();
      dirty = true;
      seen.clear();
      notice = paused
        ? t("المزامنة متوقفة مؤقتًا|Sync paused")
        : t("تم الربط|Connected");
      draw();
      redraw();
      if (mode !== "manual") await run();
    } catch (e) {
      if (token === generation) {
        forget();
        failure(e);
      }
    } finally {
      if (token === generation) {
        draw();
        redraw();
      }
    }
  }
  async function start() {
    try {
      const returned = await finishLogin(),
        session = returned || (await restoreSession());
      if (returned)
        setTimeout(() => {
          document.querySelector("#settings")?.click();
          document.querySelector("#accountPanel")?.scrollIntoView();
        }, 0);
      if (!session) return;
      if (!Object.hasOwn(stores, session.provider)) {
        forget();
        return;
      }
      if (session.expires <= Date.now()) {
        forget();
        throw Error("auth");
      }
      await connect(session, !returned);
    } catch (e) {
      failure(e);
      if (e.message === "auth")
        setTimeout(() => {
          document.querySelector("#settings")?.click();
          document.querySelector("#accountPanel")?.scrollIntoView();
        }, 0);
      draw();
    }
  }
  setInterval(() => {
    if (store && !document.hidden && mode === "live") run();
  }, 30000);
  window.addEventListener("online", () => {
    if (mode === "live") run();
  });
  function panel(el) {
    const remote = provider !== "local",
      connected = !!store,
      apple = provider === "apple",
      blocked = folderLinked();
    const configKeys = (apple ? ["apple", "appleToken"] : [provider]).filter(
      (k) => keys[k] && !registrations[k],
    );
    el.onchange = (e) => e.stopPropagation();
    el.innerHTML = `<legend>${t("المزامنة بحساب سحابي|Cloud account sync")}</legend>
 <label>${t("موقع التخزين|Storage location")}<select id="accountProvider" ${linked() ? "disabled" : ""}>${Object.entries(
   providers,
 )
   .map(
     ([k, v]) =>
       `<option value="${k}" ${k === provider ? "selected" : ""}>${k === "local" ? t(v) : v}</option>`,
   )
   .join("")}</select></label>
 <small>${t("اختيار الخدمة لا يرفع بياناتك. بعد الموافقة تُدمج العناصر المحددة مع حسابك داخل مساحة التطبيق، دون تشفير إضافي للملف. استخدم الحساب نفسه على أجهزتك.|Selecting a service does not upload data. After consent, selected data merges in dedicated app storage without additional file encryption. Use the same account on your devices.")}</small>
 ${
   remote
     ? `<label>${t("توقيت المزامنة|Sync schedule")}<select id="accountMode">${Object.entries(
         modes,
       )
         .map(
           ([k, v]) =>
             `<option value="${k}" ${mode === k ? "selected" : ""}>${t(v)}</option>`,
         )
         .join("")}</select></label>
 <small>${t("عند التغيير يُرسل الحفظ خلال ثانية وتُفحص التعديلات كل ٣٠ ثانية والتطبيق ظاهر. تنتهي الجلسة بإغلاق التبويب أو انتهاء التفويض. قد تحتاج إلى تسجيل الدخول مجددًا.|On change, saves are queued within a second and checked every 30 seconds while visible. Sign in again after authorization expires or the tab closes.")}</small>
 ${apple ? `<small>${t("تُستخدم قاعدة CloudKit الخاصة. أعد الدخول بعد إعادة التحميل.|Uses the private CloudKit database. Sign back in after a reload.")}</small>` : ""}
 ${
   blocked
     ? `<p>${t("افصل مجلد المزامنة أولًا.|Disconnect the synced folder first.")}</p>`
     : connected
       ? `
 <label><input type="checkbox" id="accountEnabled" ${paused ? "" : "checked"}> ${t("تفعيل مزامنة الحساب|Enable account sync")}</label> <p id="accountInfo"></p><small id="accountUsage"></small><small id="accountDevices"></small><small id="lastSync"></small>
 <div class="pair"><button id="syncAccountNow">${t("مزامنة الآن|Sync now")}</button><button id="unlinkAccount">${t("فصل الحساب|Disconnect")}</button></div>`
       : `
 ${
   configKeys.length
     ? `<details ${!configured(provider) ? "open" : ""}><summary>${t("إعداد المطوّر|Developer setup")}</summary>
 <small>${t("استخدم المعرّفات العامة فقط. لا تدخل كلمة مرور أو سرّ التطبيق. تُحفظ على هذا الجهاز.|Use public IDs only. Never enter a password or client secret. Stored on this device.")}</small>
 ${configKeys.map((k) => `<label>${keys[k]}<input dir="ltr" data-public="${k}" autocomplete="off"></label>`).join("")}
 <small dir="ltr">${provider === "google" ? "Authorized JavaScript origins · " + location.origin : apple ? "Allowed Origins · " + location.hostname : "Redirect URI · " + callbackURL}</small></details>`
     : ""
 }
 <a href="https://github.com/eisaShamsi/eLibrary/blob/main/CLOUD.ar.md" target="_blank" rel="noopener noreferrer">${t("دليل التسجيل والربط|Registration guide")}</a>
 <button class="primary" id="accountLogin">${t("تسجيل الدخول|Sign in")} · ${providers[provider]}</button>`
 }
 <div id="apple-sign-in-button"></div><div id="apple-sign-out-button" hidden></div>`
     : ""
 }
 <small role="status" id="accountState"></small>`;
    const $ = (s) => el.querySelector(s);
    $("#accountProvider").onchange = (e) => {
      provider = rememberProvider(e.target.value);
      notice = "";
      draw();
    };
    if ($("#accountMode"))
      $("#accountMode").onchange = (e) => {
        mode = e.target.value;
        localStorage.accountMode = mode;
        clearTimeout(schedule);
        schedule = null;
        if (mode === "live") changed();
      };
    if (connected && !blocked) {
      $("#accountInfo").textContent = store.user + " · " + store.path;
      $("#accountUsage").textContent =
        t("المساحة المتاحة|Free space") + " · " + format(store.free);
      $("#accountDevices").textContent =
        t("الأجهزة ذات النسخ المحفوظة|Devices with saved copies") +
        " · " +
        (devices.join(" · ") || "—");
      $("#lastSync").textContent =
        t("آخر مزامنة في الجلسة|Last sync this session") +
        " · " +
        (last || "—");
      $("#syncAccountNow").disabled = paused;
      $("#accountEnabled").onchange = (e) => {
        paused = !e.target.checked;
        redraw();
        localStorage.pauseCloud = paused ? "yes" : "no";
        notice = paused
          ? t("المزامنة متوقفة مؤقتًا|Sync paused")
          : t("تم الربط|Connected");
        if (paused) {
          runId++;
          busy = false;
          clearTimeout(schedule);
          schedule = null;
        } else if (mode !== "manual") run();
        draw();
      };
      $("#syncAccountNow").onclick = run;
      $("#unlinkAccount").onclick = disconnect;
    } else if ($("#accountLogin")) {
      const btn = $("#accountLogin");
      for (const input of el.querySelectorAll("[data-public]")) {
        const k = input.dataset.public;
        input.value = publicId(k);
        input.oninput = () => {
          localStorage.setItem("eLibrary.public." + k, input.value.trim());
          btn.disabled = !configured(provider);
        };
      }
      btn.disabled = !configured(provider);
      btn.onclick = async () => {
        $("#accountProvider").disabled = true;
        for (const input of el.querySelectorAll("[data-public]"))
          input.disabled = true;
        btn.disabled = true;
        notice = t("جارٍ الاتصال…|Connecting…");
        state();
        try {
          if (apple) await connect({ provider });
          else {
            const session = await login(provider);
            if (session) await connect(session);
          }
        } catch (e) {
          failure(e);
        } finally {
          if (el.contains(btn)) {
            $("#accountProvider").disabled = false;
            for (const input of el.querySelectorAll("[data-public]"))
              input.disabled = false;
            btn.disabled = false;
          }
        }
      };
    }
    state();
  }
  return {
    start,
    panel,
    changed,
    linked,
    reading: () => (!paused && store?.identity ? store : null),
    reconfigure() {
      runId++;
      busy = false;
      seen.clear();
      changed();
    },
  };
}
