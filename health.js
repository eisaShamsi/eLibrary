import { countText, dateLocale } from "./regional.js";
import { currentLibrary, bookLibrary } from "./title.js";
import { fields, save, norm } from "./formats.js";
import { safeCover } from "./covers.js";
import {
  backupPolicy,
  savePolicy,
  checkpoint,
  previewPoint,
  restorePoint,
  changedKeys,
  shelfKey,
} from "./vault.js";
import { core, measures, percent, inspectImage } from "./quality.js";

import "./health.css";

const labels = [
  "اكتمال البيانات|Completeness",
  "الأغلفة|Covers",
  "صحة ISBN|Valid ISBN",
  "التصنيف|Classification",
  "الموقع|Location",
];
const kinds = {
  auto: "صيانة آلية|Automatic",
  edit: "تعديل|Edit",
  sync: "مزامنة|Sync",
  restore: "استرجاع|Restore",
  bulk: "تعديل جماعي|Bulk edit",
  approve: "اعتماد|Approval",
  undo: "تراجع|Undo",
  resolve: "حل تعارض|Resolution",
};
export async function healthCenter({
  db,
  t,
  esc,
  panel,
  openCopy,
  refresh,
  sync,
  history,
  libraryLabel,
  fail,
  menu,
  localPoints = false,
}) {
  const id = currentLibrary(),
    bad = new Set();
  const when = (n) => (n ? new Date(+n).toLocaleString(dateLocale()) : "—");
  const label = (k) =>
    k === "workRef"
      ? t("ربط النسخ|Linked copy")
      : Object.hasOwn(fields, k)
        ? t(fields[k])
        : k === "libraryId"
          ? t("المكتبة|Library")
          : k === "transfer"
            ? t("النقل|Transfer")
            : k === "deleted"
              ? t("الحذف|Deletion")
              : k.replace(/^extra:/, "");
  const pct = (n) => (n == null ? "—" : n + "%");
  const value = (b, k) =>
    k === "cover" && safeCover(b[k])
      ? '<img referrerpolicy="no-referrer" loading="lazy" width="52" alt="' +
        t("غلاف|Cover") +
        '" src="' +
        esc(b[k]) +
        '">'
      : esc(
          k === "libraryId"
            ? libraryLabel(bookLibrary(b))
            : typeof b[k] === "object"
              ? JSON.stringify(b[k])
              : String(b[k] || "—"),
        );
  let books, root, points;
  const $ = (s) => root.querySelector(s);
  function draw(title, html) {
    panel(
      title,
      '<div class="health"><div class="hNav"><button id="hBack">‹ ' +
        t("رجوع|Back") +
        "</button><b>" +
        esc(libraryLabel(id)) +
        "</b></div>" +
        html +
        "</div>",
    );
    root = document.querySelector(".health");
    bind("#hBack", home);
  }
  function bind(sel, fn) {
    const btn = $(sel);
    btn.onclick = async () => {
      if (btn.disabled) return;
      btn.disabled = true;
      try {
        await fn();
      } catch (e) {
        fail();
      } finally {
        btn.disabled = false;
      }
    };
  }
  async function reload() {
    books = await db.copies.filter((b) => bookLibrary(b) === id).toArray();
    points = await db.points.where("library").equals(id).reverse().sortBy("id");
  }
  async function finish(tab = home) {
    await refresh();
    await reload();
    await tab();
  }
  function link(sel, title, detail = "") {
    return (
      '<button class="hLink" id="' +
      sel +
      '"><b>' +
      t(title) +
      "</b><small>" +
      esc(String(detail)) +
      "</small></button>"
    );
  }
  function listing(rows, html, fn) {
    const box = $("#hList");
    box.replaceChildren();
    let i = 0;
    function more() {
      for (const row of rows.slice(i, i + 30)) {
        const btn = document.createElement("button");
        btn.className = "hLink";
        btn.innerHTML = html(row);
        btn.onclick = () => Promise.resolve(fn(row)).catch(fail);
        box.append(btn);
      }
      i += 30;
      if (i < rows.length) {
        const btn = document.createElement("button");
        btn.textContent = t("المزيد|More");
        btn.onclick = () => {
          btn.remove();
          more();
        };
        box.append(btn);
      }
    }
    more();
    if (!rows.length) box.textContent = t("لا توجد نتائج|No results");
  }
  const metrics = (b) => measures(b, bad);
  const score = (b) => percent(metrics(b));
  async function home() {
    await reload();
    const pending = books.filter((b) =>
      Object.values(b.origins || {}).some((x) => !x.approved),
    ).length;
    const conflicts = (await db.clashes.toArray()).filter(
      (x) => x.older,
    ).length;
    draw(
      "سلامة البيانات وجودة الفهرسة|Data safety & catalog quality",
      `
 <div class="hCards"><button id="quality"><strong>${pct(books.length ? Math.round(books.reduce((sum, b) => sum + score(b), 0) / books.length) : null)}</strong>${t("جودة الفهرسة|Catalog quality")}</button><button id="backups"><strong>${points.length}</strong>${t("نسخ محلية|Local backups")}</button></div>
 <small>${localStorage.vaultError ? t("تعذّر النسخ التلقائي. تحقق من المساحة وصدّر نسخة خارجية.|Automatic backup failed. Check storage and export a copy.") : points.length ? t("آخر نسخة محلية · |Last local backup · ") + when(points[0].time) : t("تُنشأ نسخة تلقائيًا عند وجود بيانات.|Automatic backups start when data is available.")}</small>
 ${link("origins", "مراجعة الحقول الآلية|Review automatic fields", pending)}
 ${link("digitalHealth", "سلامة الملفات الرقمية|Digital file health", books.filter((b) => b.digital).length)}
 ${link("integrity", "فحص السجلات والصور|Check records & images", books.length)}
 ${link("syncHealth", "الأجهزة وتعارضات المزامنة|Devices & sync conflicts", t("كل المكتبات · |All libraries · ") + conflicts)}
 ${link("audit", "سجل التعديلات|Change log")}
 ${link("trash", "سلة المحذوفات والاسترجاع|Trash & recovery", t("كل المكتبات|All libraries"))}`,
    );
    bind("#hBack", menu);
    for (const [k, fn] of Object.entries({
      quality,
      backups,
      origins: () => quality(6),
      digitalHealth,
      integrity,
      syncHealth,
      audit,
      trash: () => history(true),
    }))
      bind("#" + k, fn);
  }
  function quality(filter = -1) {
    const totals = labels.map((_, i) =>
      percent(books.map((b) => metrics(b)[i])),
    );
    draw(
      "جودة الفهرسة|Catalog quality",
      `<div class="hBars">${labels.map((name, i) => `<button id="metric${i}" aria-pressed="${i === filter}"><span>${t(name)}</span><progress max="100" value="${totals[i] || 0}"></progress><b>${pct(totals[i])}</b></button>`).join("")}</div>
 <small>${t("اختر مؤشرًا لعرض نواقصه. اكتمال البيانات يشمل العنوان والمؤلف والناشر والسنة واللغة. النتيجة متوسط المؤشرات المتاحة لكل مقتنى. نفحص صيغة ISBN ورقم التحقق ونستثني الأرقام الغائبة. يقيس الغلاف وجود صورة أو رابط حتى إجراء الفحص.|Choose a metric to see gaps. Completeness covers title, author, publisher, year and language. Scores average available metrics per book. ISBN format and checksum exclude missing numbers. Cover presence includes links until checked.")}</small>
 <div class="hNav"><button id="allBooks">${t("الكل|All")}</button><button id="missingISBN"> ${t("دون ISBN|No ISBN")}</button><button id="autoFields">${t("حقول آلية|Automatic fields")}</button></div>
 <input id="findHealth" placeholder="${t("بحث بالعنوان أو المؤلف|Title or author")}"><b id="hCount"></b><div id="hList"></div>`,
    );
    labels.forEach((_, i) => bind("#metric" + i, () => quality(i)));
    bind("#allBooks", () => quality());
    bind("#missingISBN", () => quality(5));
    bind("#autoFields", () => quality(6));
    const scores = new Map(books.map((b) => [b, score(b)]));
    const selected = books
      .filter(
        (b) =>
          filter < 0 ||
          (filter === 6
            ? Object.keys(b.origins || {}).length || b.protectedFields?.length
            : filter === 5
              ? !b.isbn?.trim()
              : metrics(b)[filter] === 0 ||
                (filter === 0 && metrics(b)[0] < 1)),
      )
      .sort((a, b) =>
        filter === 6
          ? Number(Object.values(b.origins || {}).some((x) => !x.approved)) -
            Number(Object.values(a.origins || {}).some((x) => !x.approved))
          : scores.get(a) - scores.get(b),
      );
    const run = () => {
      const q = norm($("#findHealth").value);
      const rows = selected.filter((b) =>
        norm([b.title, b.author, b.isbn].join(" ")).includes(q),
      );
      $("#hCount").textContent =
        (filter >= 0 && filter < 5
          ? t(labels[filter])
          : filter === 5
            ? t("دون ISBN|No ISBN")
            : filter === 6
              ? t("حقول آلية|Automatic fields")
              : t("الكل|All")) +
        " · " +
        rows.length;
      listing(
        rows,
        (b) => "<span>" + esc(b.title) + "</span><b>" + pct(score(b)) + "</b>",
        (b) => detail(b, filter),
      );
    };
    $("#findHealth").oninput = run;
    run();
  }
  function detail(b, filter) {
    const names = Object.keys(b.origins || {});
    draw(
      "تقرير المقتنى|Item report",
      `<h3>${esc(b.title)} · ${pct(score(b))}</h3>
 ${labels.map((name, i) => `<div class="hNav">${t(name)}<b>${pct(metrics(b)[i] == null ? null : Math.round(metrics(b)[i] * 100))}</b></div>`).join("")}
 <small>${core
   .filter((k) => !b[k]?.trim())
   .map(label)
   .join(" · ")}</small>
 <button id="editHealth">${t("تعديل المقتنى|Edit item")}</button>
 ${names.length ? "<h3>" + t("مصادر الحقول الآلية|Automatic field sources") + "</h3>" : ""}
 ${names
   .map((k, i) => {
     const x = b.origins[k];
     return `<div class="hItem"><b>${label(k)}</b><div>${value(b, k)}</div><small>${esc(x.provider)} · ${when(x.time)} · ${t(x.level === "high" ? "ثقة عالية · ISBN|High · ISBN" : x.level === "review" ? "بحاجة لمراجعة|Review needed" : "ثقة متوسطة · مطابقة وصفية|Medium · catalog match")}</small>
 <div class="hNav">${x.approved ? t("معتمد|Approved") : '<button id="accept' + i + '">' + t("اعتماد|Approve") + "</button>"}<button id="undo${i}">${t("تراجع عن الحقل|Undo field")}</button></div></div>`;
   })
   .join("")}
 ${(b.protectedFields || []).map((k, i) => `<button id="allow${i}">${t("السماح مجددًا باستكمال|Allow lookup again")} · ${label(k)}</button>`).join("")}`,
    );
    bind("#hBack", () => quality(filter));
    bind("#editHealth", () => openCopy(b));
    async function commit(row, kind) {
      if (!(await sync.save(row, b, kind))) throw Error();
      await refresh();
      await reload();
      detail(
        books.find((x) => x.id === b.id),
        filter,
      );
    }
    names.forEach((k, i) => {
      if (!b.origins[k].approved)
        bind("#accept" + i, () =>
          commit(
            {
              ...b,
              origins: {
                ...b.origins,
                [k]: { ...b.origins[k], approved: true },
              },
            },
            "approve",
          ),
        );
      bind("#undo" + i, async () => {
        const entries = await db.journal
          .where("copy")
          .equals(b.syncId)
          .toArray();
        const before = entries.find(
          (e) =>
            e.time === b.origins[k].time &&
            e.kind === "auto" &&
            e.keys?.includes(k),
        )?.before;
        if (!before) {
          document.querySelector("dialog .error").textContent = t(
            "النسخة السابقة غير متوفرة على هذا الجهاز. راجع سجل الاسترجاع.|Previous value unavailable here. Check recovery history.",
          );
          return;
        }
        if (
          !confirm(
            t(
              "استرجاع هذا الحقل ومنع إعادة تعبئته تلقائيًا؟|Restore this field and block automatic refill?",
            ) +
              " " +
              label(k),
          )
        )
          return;
        const row = structuredClone(b);
        row[k] = before[k] || "";
        if (k === "cover") {
          row.coverUpdatedAt = before.coverUpdatedAt;
          delete row.coverOptions;
        }
        delete row.origins[k];
        row.enrichedFields = row.enrichedFields?.filter((x) => x !== k);
        row.protectedFields = [...new Set([...(row.protectedFields || []), k])];
        await commit(row, "undo");
      });
    });
    (b.protectedFields || []).forEach((k, i) =>
      bind("#allow" + i, () =>
        commit(
          {
            ...b,
            protectedFields: b.protectedFields.filter((x) => x !== k),
            checkedBook: null,
            coverChecked: null,
          },
          "edit",
        ),
      ),
    );
  }
  async function backups() {
    await reload();
    const free = await navigator.storage?.estimate?.().catch(() => null);
    draw(
      "النسخ والاسترجاع|Backups & restore",
      `
 <details id="policy"><summary>${t("النسخ الدوري والاحتفاظ على هذا الجهاز|Periodic backups and retention on this device")}</summary>
 <p>${t("يحفظ رِواق التغييرات تلقائياً، ويجمع النقاط التلقائية ضمن الفترة المحددة. يعيد الفحص دورياً أثناء فتح التطبيق وعند العودة إليه. لا تُنشأ نسخة مطابقة.|Changes save automatically. Automatic points roll forward within each interval. Checks repeat while open and on return, skipping unchanged data.")}</p>
 <label>${t("فترة الفحص|Check interval")}<select id="interval">${[
   [15, "١٥ دقيقة|15 minutes"],
   [60, "ساعة|1 hour"],
   [360, "٦ ساعات|6 hours"],
   [1440, "يوم|1 day"],
 ]
   .map(
     ([n, label]) =>
       `<option value="${n}" ${n === backupPolicy().interval ? "selected" : ""}>${t(label)}</option>`,
   )
   .join("")}</select></label>
 <label>${t("الحد لكل مكتبة دون المثبّتة|Points per library excluding pinned points")}<select id="limit">${[10, 20, 30].map((n) => `<option ${n === backupPolicy().limit ? "selected" : ""}>${n}</option>`).join("")}</select></label>
 <small>${t("تسري السياسة على كل المكتبات هنا. عند الحفظ التالي تُحذف أقدم النقاط الزائدة غير المثبّتة. ثبّت النقاط المهمة من المعاينة.|Applies to all libraries here. Oldest excess unpinned points expire on the next save. Pin important points in preview.")}</small>
 <button id="savePolicy">${t("حفظ السياسة|Save policy")}</button><span role="status"></span></details>
 <small>${t("تشمل النقاط المحلية الفهرس وبطاقة المكتبة وصور الرفوف ومواضع الكتب. احفظ ملفات القراءة والصوت منفصلة.|Local points include catalog, library card, shelf photos and positions. Keep book and audio files separately.")}</small>
 ${localStorage.vaultError ? `<strong role="alert">${t("تعذر الحفظ التلقائي. تحقق من مساحة الجهاز واحفظ نسخة خارجية.|Automatic save failed. Check storage and make an external backup.")}</strong>` : ""}
 <div class="hNav"><button id="makePoint">${t("احفظ الآن|Save now")}</button><button id="exportBooks">${t("تصدير المقتنيات|Export books")}</button></div>
 <small>${t("مسح بيانات المتصفح يزيل النسخ المحلية. احتفظ بملف خارجي أيضًا.|Clearing browser data removes local backups. Keep an external file too.")} ${free ? t("المتاح تقريبًا |Approx. free ") + Math.max(0, Math.round((free.quota - free.usage) / 1048576)) + " MB" : ""}</small><div id="hList"></div>`,
    );
    bind("#savePolicy", () => {
      if (
        +$("#limit").value < backupPolicy().limit &&
        !confirm(
          t(
            "تقليل الحد لجميع المكتبات؟ قد تفقد نقاطاً قديمة غير مثبّتة عند الحفظ التالي.|Lower retention for all libraries? Older unpinned points may expire on the next save.",
          ),
        )
      )
        return;
      savePolicy($("#interval").value, $("#limit").value);
      $("#policy span").textContent = t("تم الحفظ|Saved");
    });
    bind("#makePoint", async () => {
      await checkpoint(db, id, "manual");
      await backups();
    });
    bind("#exportBooks", () =>
      save(books, "json", t, undefined, "eLibrary-" + Date.now()),
    );
    listing(
      points,
      (p) =>
        `<span>${p.pinned ? t("مثبّتة · |Pinned · ") : ""}${when(p.time)}<small>${t({ auto: "تلقائية|Automatic", manual: "يدوية|Manual", guard: "قبل الاسترجاع|Before restore", import: "قبل الاستيراد|Before import" }[p.reason])}</small></span><b>${countText(p.refs.length)}</b>`,
      async (p) => {
        const plan = await previewPoint(db, p);
        draw(
          "معاينة الاسترجاع|Restore preview",
          `<div class="hNav"><b>${when(p.time)}</b><button id="pinPoint">${t(p.pinned ? "إلغاء التثبيت|Unpin" : "تثبيت النقطة|Pin point")}</button></div>
          <div id="selectRecovery"></div>
 ${[
   [plan.add, "إعادة|Restore"],
   [plan.update, "تعديل|Change"],
   [plan.remove, "نقل إلى المحذوفات|Move to trash"],
 ]
   .map(
     ([rs, k]) =>
       `<details><summary>${t(k)} · ${countText(rs.length)}</summary>${rs.map((r) => esc(r.title)).join(" • ")}</details>`,
   )
   .join("")}
 <small>${t("مقتنيات انتقلت إلى مكتبات أخرى وستبقى هناك|Moved items kept in other libraries")} · ${countText(plan.moved.size)}</small>
 <p>${t("ستعود البطاقة والرفوف والمقتنيات إلى هذه النقطة. ستُحفظ نسخة أمان أولًا. تنتقل التغييرات للأجهزة الأخرى وفق خيارات المزامنة.|Restore this card, shelves and books. A safety point is saved first. Changes propagate according to sync settings.")}</p><button id="restorePoint">${t("استرجاع هذه النسخة|Restore this version")}</button>`,
        );
        bind("#hBack", backups);
        bind("#pinPoint", async () => {
          if (!(await db.points.update(p.id, { pinned: !p.pinned })))
            throw Error();
          await backups();
        });
        const candidates = [...plan.add, ...plan.update];
        if (candidates.length) {
          $("#selectRecovery").innerHTML =
            `<details><summary>${t("استرجاع مقتنيات محددة|Restore selected items")} · ${countText(candidates.length)}</summary>
          <p>${t("تُعاد المقتنيات المحذوفة أو تُستبدل بيانات المحددة بنسختها القديمة. ستبقى بقية المقتنيات والبطاقة والرفوف كما هي. تُحفظ نقطة أمان وقد تتزامن التغييرات.|Recover missing items or replace selected records with older versions. Other items, card and shelves stay unchanged. A safety point is saved and changes may sync.")}</p>
          <label>${t("العنوان أو المؤلف أو الرقم الدولي|Title, author or ISBN")}<input id="pointQuery" type="search"></label>
          <div id="pointRows"></div><button id="morePoints">${t("عرض المزيد|Show more")}</button>
          <button id="recoverItems" disabled></button></details>`;
          const chosen = new Set();
          const count = () => {
            $("#recoverItems").disabled = !chosen.size;
            $("#recoverItems").textContent =
              t("استرجاع المحدد|Restore selected") +
              " · " +
              countText(chosen.size);
            $("#restorePoint").disabled = !!chosen.size;
          };
          let rows, index;
          function more() {
            for (const b of rows.slice(index, index + 30)) {
              const label = document.createElement("label");
              label.className = "pointRow";
              const box = document.createElement("input");
              box.type = "checkbox";
              box.checked = chosen.has(b.syncId);
              box.onchange = () => {
                if (box.checked) chosen.add(b.syncId);
                else chosen.delete(b.syncId);
                count();
              };
              label.append(
                box,
                [
                  t(
                    plan.here.has(b.syncId)
                      ? "استبدال|Replace"
                      : "إعادة|Recover",
                  ),
                  b.title,
                  b.author,
                  b.isbn,
                  b.location,
                ]
                  .filter(Boolean)
                  .join(" · "),
              );
              $("#pointRows").append(label);
            }
            index += 30;
            $("#morePoints").hidden = index >= rows.length;
          }
          function search() {
            const term = norm($("#pointQuery").value);
            rows = candidates.filter((b) =>
              norm([b.title, b.author, b.isbn].join(" ")).includes(term),
            );
            index = 0;
            $("#pointRows").textContent = rows.length
              ? ""
              : t("لا نتائج|No matches");
            more();
          }
          $("#pointQuery").oninput = search;
          $("#morePoints").onclick = more;
          search();
          count();
          bind("#recoverItems", async () => {
            if (
              !chosen.size ||
              !confirm(
                t("استرجاع المحدد فقط؟|Restore only selected items?") +
                  " " +
                  chosen.size,
              )
            )
              return;
            const { changes } = await restorePoint(
              db,
              p,
              plan,
              new Set(chosen),
            );
            changes.forEach(sync.publish);
            await finish(backups);
          });
        }
        bind("#restorePoint", async () => {
          if (
            !confirm(
              t(
                "تأكيد استرجاع المكتبة الحالية؟|Confirm restore of current library?",
              ),
            )
          )
            return;
          const { changes, card } = await restorePoint(db, p, plan);
          changes.forEach(sync.publish);
          if (card) sync.publishCard(card);
          sync.deskChanged("shelfPhotos", "shelfPins");
          await finish(backups);
        });
      },
    );
  }
  async function digitalHealth() {
    const digital = books.filter((b) => b.digital);
    const files = digital.filter((b) => b.digital.hash);
    const distinct = new Map(
      files.map((b) => [b.digital.hash, b.digital.bytes]),
    );
    const size = [...distinct.values()].reduce((a, v) => a + v, 0);
    draw(
      "سلامة الملفات الرقمية|Digital file health",
      `
    <div class="hCards"><div class="hItem">${t("ملفات فريدة|Unique files")} · ${distinct.size}</div><div class="hItem" dir="ltr">${(size / 1048576).toFixed(2)} MiB</div></div>
    <small>${t("الحجم المفهرس دون التكرار. تُفحص بصمة الملف على هذا الجهاز. لا تُفتح روابط المنصات.|Catalog size excludes duplicates. File contents are checked against their fingerprint on this device. Web links are not visited.")}</small>
    <button id="verifyFiles">${t("فحص الملفات|Verify files")}</button>
    <button id="stopVerify" hidden>${t("إيقاف|Stop")}</button>
    <small id="fileProgress" role="status"></small>
    <select id="fileFilter" aria-label="${t("حالة الملف|File status")}"></select><div id="hList"></div>`,
    );
    const names = {
      all: "الكل|All",
      ok: "مطابق|Verified",
      absent: "غير مرتبط بهذا الجهاز|Not linked here",
      permission: "يتطلب إذنًا|Permission needed",
      unavailable: "تعذّر الوصول|Unavailable",
      changed: "تغيّر المحتوى|Changed content",
      duplicate: "بصمة مكررة|Duplicate fingerprint",
      web: "رابط منصة|Web link",
      pending: "لم يُفحص|Unchecked",
    };
    const counts = new Map();
    for (const { digital: d } of files)
      counts.set(d.hash, (counts.get(d.hash) || 0) + 1);
    const results = new Map();
    const state = (b) =>
      b.digital.url ? "web" : results.get(b.digital.hash) || "pending";
    const pick = $("#fileFilter"),
      progress = $("#fileProgress"),
      stop = $("#stopVerify"),
      start = $("#verifyFiles");
    function display() {
      const chosen = pick.value || "all";
      const subset = (k) =>
        digital.filter(
          (b) =>
            k === "all" ||
            (k === "duplicate"
              ? counts.get(b.digital.hash) > 1
              : state(b) === k),
        );
      pick.replaceChildren(
        ...Object.entries(names).map(
          ([k, v]) => new Option(t(v) + " · " + subset(k).length, k),
        ),
      );
      pick.value = chosen;
      listing(
        subset(chosen),
        (b) =>
          `<b>${esc(b.title)}</b><small>${esc(b.digital.format)} · ${t(names[state(b)])}</small>`,
        openCopy,
      );
    }
    pick.onchange = display;
    display();
    start.disabled = !files.length;
    bind("#verifyFiles", async () => {
      const controller = new AbortController();
      const cancel = () => controller.abort();
      const dialog = pick.closest("dialog");
      dialog.addEventListener("close", cancel, { once: true });
      stop.hidden = false;
      stop.onclick = cancel;
      results.clear();
      display();
      progress.textContent = "0 / " + distinct.size;
      try {
        const { checkFile } = await import("./digital.js");
        for (const { digital: d } of files) {
          if (!pick.isConnected || controller.signal.aborted) break;
          if (results.has(d.hash)) continue;
          const result = await checkFile(d, controller.signal);
          if (controller.signal.aborted) break;
          results.set(d.hash, result);
          progress.textContent = results.size + " / " + distinct.size;
        }
        if (pick.isConnected) {
          display();
          progress.textContent =
            t(
              controller.signal.aborted
                ? "توقف الفحص|Stopped"
                : "اكتمل الفحص|Check complete",
            ) +
            " · " +
            results.size +
            "/" +
            distinct.size;
        }
      } finally {
        dialog.removeEventListener("close", cancel);
        stop.hidden = true;
      }
    });
  }
  async function integrity() {
    draw(
      "سلامة البيانات|Data integrity",
      `<small>${t("يشمل الفحص المقتنيات والصور المحفوظة وصور الرفوف والبطاقة ومراجع النسخ. فحص الروابط يطلب الصور من مواقعها.|Checks items, embedded covers, shelf photos, card and backup references. Checking links contacts their hosts.")}</small>
 <label><input type="checkbox" id="verifyLinks"> ${t("فحص روابط الأغلفة الخارجية|Test external covers")}</label>
 <button id="inspect">${t("بدء الفحص|Start check")}</button><progress id="inspectProgress" value="0"></progress><b role="status" id="checkCount"></b><div id="hList"></div>`,
    );
    bind("#inspect", async () => {
      const area = root;
      const external = $("#verifyLinks").checked;
      const progress = $("#inspectProgress");
      const status = $("#checkCount");
      const issues = [],
        images = new Map();
      function issue(b, msg) {
        issues.push({ b, msg: t(msg) });
      }
      function add(url, b) {
        if (!url || (!external && /^https:\/\//i.test(url))) return;
        if (!images.has(url)) images.set(url, []);
        images.get(url).push(b);
      }
      const dead = new Set(await db.deleted.toCollection().primaryKeys()),
        ids = new Set();
      for (const b of books) {
        if (
          !b.title?.trim() ||
          !b.syncId ||
          !b.rev ||
          ids.has(b.syncId) ||
          dead.has(b.syncId)
        )
          issue(b, "سجل غير متسق|Inconsistent record");
        ids.add(b.syncId);
        if (metrics(b)[2] === 0) issue(b, "رقم ISBN غير صحيح|Invalid ISBN");
        add(b.cover, b);
      }
      const keys = new Set(await db.vault.toCollection().primaryKeys());
      for (const p of points)
        if (p.refs.some((r) => !keys.has(r)))
          issue(null, "نسخة ناقصة|Incomplete backup");
      add((await db.cards.get(id))?.photo, null);
      for (const shelf of await db.desk
        .where("id")
        .startsWith(shelfKey(id))
        .toArray()) {
        add(shelf.photo, null);
        if (
          shelf.base === shelf.photoRev &&
          Object.keys(shelf.points || {}).some((k) => !ids.has(k))
        )
          issue(
            null,
            "موضع على رف لمقتنى غير موجود|Shelf position without item",
          );
      }
      let n = 0;
      const queue = [...images];
      progress.max = queue.length || 1;
      await Promise.all(
        Array.from({ length: 4 }, async () => {
          while (
            queue.length &&
            area.isConnected &&
            area.closest("dialog").open
          ) {
            const [url, rows] = queue.pop();
            if (!(await inspectImage(url))) {
              bad.add(url);
              for (const b of rows)
                issue(b, "تعذّر فتح الصورة|Image unavailable");
            } else bad.delete(url);
            progress.value = ++n;
            status.textContent = n + " / " + images.size;
          }
        }),
      );
      if (area !== root || !area.isConnected) return;
      progress.value = progress.max;
      status.textContent =
        t("صور فُحصت|Images checked") +
        " " +
        n +
        " · " +
        t("ملاحظات|Issues") +
        " " +
        issues.length;
      listing(
        issues,
        (x) => esc(x.b?.title || libraryLabel(id)) + " · " + x.msg,
        (x) => (x.b ? openCopy(x.b) : home()),
      );
    });
  }
  async function audit() {
    const log = (await db.journal.reverse().toArray())
      .filter((e) => bookLibrary(e.before) === id)
      .sort((a, b) => b.time - a.time);
    draw(
      "سجل التعديلات|Change log",
      `<small>${t("تعديلات المقتنيات في هذه المكتبة. الاسترجاع الكامل من السجل والمحذوفات.|Item edits in this library. Use History and trash for full recovery.")}</small><input id="auditSearch" placeholder="${t("بحث بالعنوان|Search title")}"><div id="hList"></div>`,
    );
    const run = () =>
      listing(
        log.filter((e) =>
          norm(e.before.title).includes(norm($("#auditSearch").value)),
        ),
        (e) =>
          `<span>${esc(e.before.title)}<small>${when(e.time)}</small></span><b>${e.removed ? t("حذف|Delete") : t(kinds[e.kind] || kinds.edit)}</b>`,
        (e) => {
          const next =
            log.find((v) => v.before.rev === e.after)?.before ||
            books.find((b) => b.rev === e.after);
          draw(
            "تفاصيل التغيير|Change details",
            `<b>${esc(e.before.title)}</b><small>${when(e.time)}</small>${next ? diff(e.before, next, e.keys) : t("النسخة التالية غير متاحة هنا. راجع السجل.|Next version unavailable here. Check history.")}<button id="openHistory">${t("السجل والمحذوفات|History and trash")}</button>`,
          );
          bind("#hBack", audit);
          bind("#openHistory", history);
        },
      );
    $("#auditSearch").oninput = run;
    run();
  }
  function diff(a, b, keys) {
    return (
      (keys || changedKeys(a, b))
        .map(
          (k) =>
            `<div class="hItem"><b>${esc(label(k))}</b><div class="hNav"><span>${value(a, k)}</span> ← <span>${value(b, k)}</span></div></div>`,
        )
        .join("") ||
      t("تغيّر الاعتماد أو حالة السجل|Approval or record status changed")
    );
  }
  async function syncHealth() {
    const devices = await db.devices.toArray(),
      clashes = (await db.clashes.toArray()).filter((x) => x.older);
    const all = [
      ...(await db.copies.toArray()),
      ...(await db.deleted.toArray()),
    ];
    const records = new Map(all.map((b) => [b.syncId, b]));
    draw(
      "الأجهزة والتعارضات|Devices & conflicts",
      `<b>${t("جميع المكتبات · هذا الجهاز|All libraries · This device")} ${esc(sync.device().slice(0, 8))}</b>
 <small>${t("آخر مزامنة حساب أو مجلد|Last account or folder sync")} · ${when(localStorage.lastLibrarySync)}</small>
 <small>${t("تُقارن آخر نسخة مُستلمة بالبيانات المحلية. حالة الاتصال اللحظية متاحة للربط المباشر فقط.|Last received snapshots compared to local data. Live presence requires direct pairing.")}</small>
 <div id="devices"></div><button id="checkDevices">${t("تحديث|Refresh")}</button><b>${t("تعارضات تحتاج مراجعة|Conflicts to review")} · ${clashes.length}</b><div id="hList"></div>`,
    );
    bind("#checkDevices", syncHealth);
    for (const d of devices) {
      const remote = new Map(d.versions);
      const data = [...new Set([...records.keys(), ...remote.keys()])].filter(
        (k) => remote.get(k) !== records.get(k)?.rev,
      );
      const el = document.createElement("details");
      el.innerHTML = `<summary>${esc(d.id.slice(0, 8))} · ${sync.connected().has(d.id) ? t("متصل|Connected") : t(d.kind === "cloud" ? "نسخة مستلمة · الاتصال غير معلوم|Received · presence unknown" : "غير متصل|Disconnected")} · ${when(d.time)}</summary>
 <small>${t("فروق|Differences")} · ${data.length}</small>${data.map((k) => `<p>${esc(records.get(k)?.title || k.slice(0, 8))} · ${t(!remote.has(k) ? "محلي فقط|Local only" : !records.has(k) ? "على الجهاز الآخر فقط|Remote only" : remote.get(k) > records.get(k).rev ? "أحدث على الجهاز الآخر|Newer there" : "أحدث هنا|Newer here")}</p>`).join("")}`;
      $("#devices").append(el);
    }
    if (!devices.length)
      $("#devices").textContent = t(
        "لم تصل نسخة من جهاز آخر بعد.|No other device received yet.",
      );
    listing(
      clashes,
      (x) => esc(x.older.title || x.newer.title) + " · " + when(x.time),
      (x) => {
        const live = records.get(x.older.syncId);
        if (!live) throw Error();
        const alt = x.older;
        draw(
          "مراجعة التعارض|Review conflict",
          `<b>${esc(live.title || alt.title || x.newer.title)}</b><small>${t("النسخة الحالية ثم البديلة. يُستخدم الأحدث مبدئيًا.|Current then alternate. Newest used initially.")}</small>${diff(live, alt)}
 <button id="keepCurrent">${t("الاحتفاظ بالحالية|Keep current")}</button><button id="chooseOther">${t("اعتماد البديلة|Apply alternative")}</button>`,
        );
        bind("#hBack", syncHealth);
        const resolved = async () => {
          await db.clashes.put({ id: x.id });
          await finish(syncHealth);
        };
        bind("#keepCurrent", resolved);
        bind("#chooseOther", async () => {
          if (
            !confirm(
              t(
                "تطبيق النسخة البديلة ومزامنتها حسب التضبيطات؟|Use alternative and sync according to settings?",
              ),
            )
          )
            return;
          const row = { ...alt };
          delete row.id;
          if (live.id && !row.deleted) row.id = live.id;
          if (!(await sync.save(row, live, "resolve"))) throw Error();
          await resolved();
        });
      },
    );
  }
  if (localPoints) await backups();
  else await home();
}
