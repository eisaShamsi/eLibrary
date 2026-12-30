import Dexie from "dexie";
import { countText, dateText, dateLocale } from "./regional.js";
import { catalogKey } from "./script-search.js";
import {
  codeKey,
  photoMatches,
  expected,
  auditRows,
  resumeMarks,
  dueDay,
} from "./audit-core.js";
import { read, lookupShelf } from "./home-shelves.js";
import { languagePicker } from "./ocr-languages.js";
import { planLayout } from "./audit-layout.js";
import { localDay } from "./reading-life.js";
import "./audit.css";

const db = new Dexie("riwaq-home-audits");
db.version(1).stores({ sessions: "++id,library", reports: "id" });
function el(host, tag, text, id) {
  const n = document.createElement(tag);
  if (text != null) n.textContent = text;
  if (id) n.id = id;
  host.append(n);
  return n;
}
export function audit({
  library,
  initial,
  pool,
  panel,
  t,
  list,
  copyCode,
  scanInput,
  readPhoto,
  batch,
  active,
  connection,
  fresh,
}) {
  panel("جرد الرفوف|Shelf inventory", '<div id="stocktake"></div>');
  const root = document.querySelector("#stocktake");
  const live = () =>
    root.isConnected && active() && root.closest("dialog").open;
  const status = el(root, "div", null, "auditStatus");
  status.setAttribute("role", "status");
  const fail = () => {
    if (live())
      status.textContent = t(
        "تعذّرت العملية. تحقق من المساحة وأعد فتح الأداة إذا تغيّرت البيانات.|Operation failed. Check storage and reopen if data changed.",
      );
  };
  function btn(host, text, fn, id) {
    const b = el(host, "button", text, id);
    b.type = "button";
    b.onclick = async () => {
      if (!live()) return;
      b.disabled = true;
      try {
        await fn();
      } catch {
        fail();
      } finally {
        b.disabled = false;
      }
    };
    return b;
  }
  const all = t("كل الرفوف|All shelves"),
    review = t("مراجعة|Review"),
    approve = t("اعتماد التقرير|Approve report"),
    draft = t("حفظ مسودة|Save draft");
  const names = {
    verified: t("تأكّد وجودها|Verified"),
    missing: t("مفقود بعد الفحص|Confirmed missing"),
    wrong: t("في غير موضعه|Misplaced"),
    unchecked: t("لم تُفحص|Unchecked"),
  };
  const select = el(
    el(root, "label", t("نطاق الجرد في المكتبة الحالية|Current library scope")),
    "select",
    null,
    "auditShelf",
  );
  select.add(new Option(all, ""));
  const paths = new Set(pool.map((b) => b.location).filter(Boolean));
  function locations() {
    for (const k of read(library).keys()) paths.add(k);
    const known = new Set([...select.options].map((o) => o.value));
    for (const path of paths)
      if (!known.has(path)) select.add(new Option(path, path));
  }
  if (initial) paths.add(initial);
  try {
    locations();
  } catch {
    fail();
  }
  select.value = initial || "";
  let scope = select.value,
    marks = new Map(),
    dirty = false,
    revision = 0,
    photoToken = 0;
  const progress = el(root, "div", null, "auditProgress");
  progress.setAttribute("role", "status");
  const meter = el(root, "progress");
  meter.setAttribute("aria-label", names.verified);
  const nav = el(root, "div");
  nav.className = "auditBar";
  const history = el(root, "details", null, "auditHistory");
  const historyLabel = el(history, "summary", t("جلسات|Sessions"));
  const archive = el(history, "div");
  const form = el(root, "form", null, "auditForm");
  const code = el(form, "input", null, "auditCode");
  code.placeholder = t("امسح الرمز أو أدخل العنوان|Scan code or enter title");
  code.setAttribute("aria-label", code.placeholder);
  code.dir = "auto";
  el(form, "button", t("تحقق|Check"));
  function upload(host, title, id) {
    const input = el(el(host, "label", title), "input", null, id);
    input.type = "file";
    input.accept = "image/*";
    return input;
  }
  const scan = upload(root, t("صورة الباركود|Barcode photo"), "scanAudit");
  const photos = el(root, "details");
  el(
    photos,
    "summary",
    t(
      "اقتراح عناوين من صورة رف واضحة · راجع قبل التأكيد|Suggest titles from a clear shelf photo · verify before marking",
    ),
  );
  const languages = languagePicker(photos, t);
  const image = upload(photos, t("صورة الرف|Shelf photo"), "spines");
  const msg = el(root, "p", null, "auditMsg");
  msg.setAttribute("role", "status");
  const match = el(root, "div", null, "auditMatch");
  const summary = el(root, "section", null, "auditSummary");
  summary.hidden = true;
  const syncBox = el(root, "details", null, "syncLayout");
  el(syncBox, "summary", t("مزامنة مخطط الرفوف|Sync shelf layout"));
  el(
    syncBox,
    "small",
    [
      t("مزامنة مشفّرة|Encrypted sync"),
      t("رفوف المنزل|Home shelves"),
      t("السعة بالبطاقات|Capacity in records"),
      "QR",
      t(
        "دمج بالإضافة فقط. قد تعود العناصر المحذوفة.|Additive merge. Deleted items may return.",
      ),
    ].join(" · "),
  );
  const password = el(syncBox, "input");
  password.type = "password";
  password.autocomplete = "new-password";
  password.placeholder = t(
    "كلمة مرور من 12 محرفاً على الأقل|Password of at least 12 characters",
  );
  password.setAttribute("aria-label", password.placeholder);
  const preview = el(syncBox, "div");
  const reset = () => preview.replaceChildren();
  password.oninput = reset;
  root.closest("dialog").addEventListener(
    "close",
    () => {
      password.value = "";
      reset();
    },
    { once: true },
  );
  const previewButton = btn(
    syncBox,
    t("معاينة النسخة|Preview backup"),
    async () => {
      reset();
      status.textContent = "";
      if (password.value.length < 12) return password.focus();
      const client = connection();
      if (!client) {
        status.textContent =
          t("ملفات القراءة|Reading files") + " · " + t("غير متاح|Unavailable");
        return;
      }
      const valid = () => live() && connection() === client;
      password.disabled = true;
      try {
        const plan = await planLayout(
          library,
          paths,
          client,
          password.value,
          valid,
        );
        if (!valid()) return;
        el(preview, "p", client.user || client.path || "");
        el(
          preview,
          "p",
          t("رفوف المنزل|Home shelves") +
            " · " +
            plan.local +
            " + " +
            plan.remote +
            " → " +
            plan.merged.size,
        );
        if (plan.conflicts.length)
          el(
            preview,
            "p",
            t(
              "تغيير الرمز يُبطل الملصق السابق|Changing a code invalidates the previous label",
            ),
          );
        const decisions = new Map();
        for (const { path, row, own } of plan.conflicts) {
          const choice = el(el(preview, "label", path), "select");
          choice.add(new Option(t("مراجعة التعارض|Review conflict"), ""));
          for (const [k, r, title] of [
            ["local", own, t("على هذا الجهاز فقط|On this device only")],
            ["remote", row, t("ملفات القراءة|Reading files")],
          ])
            choice.add(
              new Option(title + " · " + r.limit + " · " + r.code.slice(-6), k),
            );
          choice.onchange = () => decisions.set(path, choice.value);
        }
        btn(
          preview,
          t("مزامنة الآن|Sync now"),
          async () => {
            for (const choice of preview.querySelectorAll("select"))
              if (!choice.value) return choice.focus();
            if (
              !valid() ||
              !confirm(t("مزامنة مخطط الرفوف|Sync shelf layout") + "?")
            )
              return;
            reset();
            previewButton.disabled = password.disabled = true;
            try {
              await plan.apply(decisions);
              locations();
              password.value = "";
              status.textContent = "✓ " + t("تم الحفظ|Saved");
            } finally {
              previewButton.disabled = password.disabled = false;
            }
          },
          "applyLayout",
        );
      } finally {
        password.disabled = false;
      }
    },
    "previewLayout",
  );
  const unchecked = el(root, "div", null, "unchecked");
  const interval = el(
    el(nav, "label", t("تكرار الجرد بالأيام|Repeat every (days)")),
    "select",
    null,
    "auditDays",
  );
  for (const n of [0, 7, 30, 90, 365])
    interval.add(new Option(n ? String(n) : "—", n));
  const abandon = () =>
    !dirty || confirm(t("استبدال المسودة المفتوحة؟|Replace the open draft?"));
  function changed() {
    dirty = true;
    revision++;
    summary.hidden = true;
    status.textContent = "";
  }
  interval.onchange = changed;
  function redraw() {
    const expectedRows = pool.filter((b) => expected(b, scope));
    const left = expectedRows.filter((b) => !marks.has(b.syncId));
    const total = expectedRows.length,
      n = total - left.length;
    progress.textContent =
      t("تقدّم الجرد|Inventory progress") +
      " · " +
      countText(n) +
      " / " +
      countText(total) +
      " · " +
      (total ? Math.floor((n * 100) / total) : 0) +
      "%";
    meter.max = total || 1;
    meter.value = n;
    for (const [k, v] of Object.entries(names)) {
      const count =
        k === "unchecked"
          ? left.length
          : [...marks.values()].filter((x) => x === k).length;
      el(progress, "span", v + " " + countText(count));
    }
    list(unchecked, left, mark);
  }
  function mark(b) {
    if (!live()) return;
    const wrong = !expected(b, scope);
    if (
      wrong &&
      !confirm(
        names.wrong +
          " · " +
          b.title +
          " · " +
          (b.location || "—") +
          " → " +
          scope +
          "?",
      )
    )
      return;
    msg.textContent =
      (marks.has(b.syncId)
        ? t("فُحص مسبقًا|Already verified")
        : wrong
          ? names.wrong
          : names.verified) +
      " · " +
      b.title;
    marks.set(b.syncId, wrong ? "wrong" : "verified");
    changed();
    match.replaceChildren();
    redraw();
  }
  function change(path, saved) {
    if (!abandon()) {
      select.value = scope;
      return;
    }
    if (path && !paths.has(path)) {
      paths.add(path);
      locations();
    }
    scope = select.value = path;
    revision++;
    photoToken++;
    const result = saved ? resumeMarks(saved, pool) : { marks: new Map() };
    marks = result.marks;
    dirty = false;
    interval.value = String(saved?.days || 0);
    msg.textContent = "";
    status.textContent = result.changed
      ? t("مراجعة مطلوبة|Review needed") + " · " + result.changed
      : "";
    summary.hidden = true;
    history.open = false;
    match.replaceChildren();
    redraw();
  }
  select.onchange = () => change(select.value);
  function check(value) {
    if (!live()) return;
    photoToken++;
    match.replaceChildren();
    if (/^RQS-[a-f0-9-]{36}$/.test(value.trim())) {
      const path = lookupShelf(library, value.trim());
      if (!path) {
        msg.textContent = t("غير مسجل|Not found");
        return;
      }
      if (path !== scope) change(path);
      msg.textContent = scope || all;
      return;
    }
    const term = codeKey(value),
      key = catalogKey(value);
    if (!term || !key) return;
    const exact = pool.filter((b) =>
      [copyCode(b), b.barcode, b.serial, b.isbn].some(
        (v) => v && codeKey(v) === term,
      ),
    );
    const found = exact.length
      ? exact
      : pool.filter((b) => catalogKey(b.title).includes(key));
    if (exact.length === 1) return mark(found[0]);
    msg.textContent = found.length
      ? t("حدّد النسخة|Choose copy")
      : t("غير مسجل|Not found");
    if (found.length) list(match, found, mark);
  }
  form.onsubmit = (e) => {
    e.preventDefault();
    check(code.value);
    code.value = "";
    code.focus();
  };
  let scannedScope;
  scan.addEventListener("change", () => {
    scannedScope = scope;
  });
  scanInput(
    scan,
    (value) => {
      if (scope === scannedScope) check(value);
    },
    msg,
    true,
  );
  image.onchange = async () => {
    const file = image.files[0];
    if (!file) return;
    const token = ++photoToken;
    image.disabled = true;
    match.replaceChildren();
    msg.textContent = t("قراءة محلية…|Reading locally…");
    try {
      const { text } = await readPhoto(file, languages());
      if (!live() || photoToken !== token) return;
      const hits = photoMatches(pool, text);
      const show = () =>
        list(
          match,
          hits.filter((b) => !marks.has(b.syncId)),
          (b) => {
            mark(b);
            show();
          },
        );
      msg.textContent =
        t("اقتراحات · اضغط للتأكيد|Suggestions · tap to confirm") +
        " " +
        countText(hits.length);
      show();
    } catch {
      if (token === photoToken)
        msg.textContent = t("لم تُقرأ عناوين واضحة|No readable titles");
    } finally {
      image.value = "";
      image.disabled = false;
    }
  };
  function snapshot(approved) {
    const days = Number(interval.value);
    return {
      library,
      scope,
      days,
      approved,
      time: Date.now(),
      due: approved ? dueDay(new Date(), days) : "",
      rows: auditRows(pool, scope, marks),
    };
  }
  async function save(data) {
    const tag = revision;
    if (!live()) return;
    if (data.approved) {
      if (!confirm(approve + " · " + (scope || all) + "?")) return;
      const latest = await fresh();
      if (!live() || tag !== revision) return;
      if (
        resumeMarks(data, latest).changed ||
        latest.filter((b) => expected(b, scope)).length !==
          data.rows.filter((b) => b.state !== "wrong").length
      ) {
        status.textContent = t(
          "تغيّر السجل على جهاز آخر. أعد فتحه.|Item changed elsewhere. Reopen it.",
        );
        return;
      }
    }
    // Keep history browsing independent of the size of previous inventories.
    await db.transaction("rw", db.sessions, db.reports, async () => {
      const { rows, ...header } = data;
      const id = await db.sessions.add({ ...header, count: rows.length });
      await db.reports.add({ id, rows });
    });
    if (!live()) return;
    if (tag === revision) {
      dirty = false;
      summary.hidden = true;
      status.textContent =
        "✓ " +
        (data.approved ? t("معتمد|Approved") : t("حُفظ محليًا|Saved locally"));
    }
    await sessions();
  }
  function report(saved) {
    const tag = revision;
    summary.replaceChildren();
    summary.hidden = false;
    const data = saved || snapshot(true);
    el(
      summary,
      "h3",
      (saved ? t("معتمد|Approved") : review) + " · " + (data.scope || all),
    );
    el(
      summary,
      "small",
      t("على هذا الجهاز فقط|On this device only") +
        " · " +
        t("لا يغيّر التقرير مواقع الكتب|Reports do not move books"),
    );
    const byId = new Map(pool.map((b) => [b.syncId, b]));
    const fixes = new Set();
    const lines = [
      [
        t("العنوان|Title"),
        t("المؤلف|Author"),
        t("المكان|Location"),
        t("رف|Shelf"),
        t("الحالة|Status"),
      ],
    ];
    for (const state of ["wrong", "missing", "unchecked", "verified"]) {
      const group = data.rows.filter((r) => r.state === state);
      const section = el(summary, "details");
      section.open = group.length > 0 && state !== "verified";
      el(section, "summary", names[state] + " · " + countText(group.length));
      for (const r of group)
        lines.push([r.title, r.author, r.location, data.scope, names[state]]);
      let start = 0;
      function more() {
        const end = Math.min(group.length, start + 40);
        for (; start < end; start++) {
          const r = group[start];
          const row = el(section, "div");
          row.className = "stockRow";
          el(
            row,
            "b",
            [r.title, r.author, r.uid.slice(0, 8)].filter(Boolean).join(" · "),
          ).dir = "auto";
          el(
            row,
            "small",
            (r.location || "—") + (state === "wrong" ? " → " + data.scope : ""),
          ).dir = "auto";
          if (!saved) {
            btn(
              row,
              state === "unchecked" ? names.missing : t("تراجع|Undo"),
              () => {
                if (tag !== revision) return;
                if (state === "unchecked") marks.set(r.uid, "missing");
                else marks.delete(r.uid);
                changed();
                redraw();
                report();
              },
            );
          } else if (state === "wrong") {
            const b = byId.get(r.uid);
            if (
              b &&
              b.rev === r.rev &&
              (b.location || "") === r.location &&
              b.transfer?.mode !== "loan"
            ) {
              const box = el(
                el(row, "label", t("نقل المقتنى|Move item")),
                "input",
              );
              box.type = "checkbox";
              box.onchange = () =>
                box.checked ? fixes.add(b) : fixes.delete(b);
            } else el(row, "small", t("مراجعة مطلوبة|Review needed"));
          }
        }
        if (start < group.length) {
          const next = btn(section, t("عرض المزيد|Show more"), () => {
            next.remove();
            more();
          });
        }
      }
      more();
    }
    const bar = el(summary, "div");
    bar.className = "auditBar";
    btn(
      bar,
      "CSV",
      () => {
        const csv = lines
          .map((line) =>
            line
              .map((v) => {
                const s = String(v ?? "");
                return (
                  '"' +
                  (/^[\s\u0000-\u001f]*[=+@-]/.test(s) ? "'" : "") +
                  s.replaceAll('"', '""') +
                  '"'
                );
              })
              .join(","),
          )
          .join("\r\n");
        const a = document.createElement("a");
        a.href = URL.createObjectURL(
          new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" }),
        );
        a.download = "riwaq-inventory-" + data.time + ".csv";
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      },
      "auditCSV",
    );
    if (!saved)
      btn(bar, approve, () => tag === revision && save(data), "auditApprove");
    else if (data.rows.some((r) => r.state === "wrong"))
      btn(
        bar,
        t("نقل المقتنى|Move item"),
        async () => {
          if (
            !fixes.size ||
            !abandon() ||
            !confirm(
              t("نقل المقتنى|Move item") +
                " · " +
                fixes.size +
                " → " +
                data.scope +
                "?",
            )
          )
            return;
          await batch([...fixes].map((b) => [b, { location: data.scope }]));
        },
        "auditMove",
      );
    btn(bar, t("إغلاق|Close"), () => {
      summary.hidden = true;
    });
  }
  let seq = 0;
  async function sessions() {
    const token = ++seq;
    const saved = await db.sessions
      .where("library")
      .equals(library)
      .reverse()
      .toArray();
    if (!live() || token !== seq) return;
    archive.replaceChildren();
    const latest = new Set();
    let due = 0;
    for (const data of saved) {
      const line = el(archive, "div");
      line.className = "stockRow";
      const load = async () => ({
        ...data,
        rows: (await db.reports.get(data.id)).rows,
      });
      const title = data.approved ? t("معتمد|Approved") : t("مسودة|Draft");
      el(line, "b", title + " · " + (data.scope || all));
      el(
        line,
        "small",
        new Date(data.time).toLocaleString(dateLocale(), {
          numberingSystem: "latn",
        }) +
          " · " +
          countText(data.count),
      );
      if (data.approved && !latest.has(data.scope)) {
        latest.add(data.scope);
        if (data.due) {
          const overdue = data.due <= localDay();
          if (overdue) due++;
          el(
            line,
            "strong",
            (overdue ? t("متأخر|Overdue") : t("التالي|Next")) +
              " · " +
              dateText(data.due),
          );
        }
      }
      if (data.approved) {
        btn(line, review, async () => {
          const saved = await load();
          if (!live()) return;
          history.open = false;
          report(saved);
          summary.scrollIntoView({ block: "nearest" });
        });
        btn(line, t("جرد جديد|New inventory"), () => {
          change(data.scope);
          if (!history.open) interval.value = String(data.days);
        });
      } else
        btn(line, t("استئناف|Resume"), async () => {
          const saved = await load();
          if (live()) change(data.scope, saved);
        });
      btn(line, t("حذف|Delete"), async () => {
        if (!confirm(t("حذف|Delete") + " · " + title + "?")) return;
        await db.transaction("rw", db.sessions, db.reports, async () => {
          await db.sessions.delete(data.id);
          await db.reports.delete(data.id);
        });
        summary.hidden = true;
        await sessions();
      });
    }
    historyLabel.textContent =
      t("جلسات|Sessions") +
      " · " +
      countText(saved.length) +
      (due ? " · " + t("متأخر|Overdue") + " " + countText(due) : "");
  }
  btn(nav, draft, () => save(snapshot(false)), "auditDraft");
  btn(
    nav,
    review,
    () => {
      report();
      summary.scrollIntoView({ block: "nearest" });
    },
    "auditReview",
  );
  btn(nav, t("جرد جديد|New inventory"), () => change(scope), "auditNew");
  redraw();
  sessions().catch(fail);
}
