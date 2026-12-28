import { catalogKey } from "./script-search.js";
import { clearReading, states } from "./shelf-inventory.js";
import { duplicationIndex } from "./shelf-catalog.js";

// Repeated sightings within one sweep are tracked by liveShelf. Across
// restarts retain the candidate for review instead of dropping a real copy.
export function extendRows(base, books) {
  const prior = new Set(
    base.filter((r) => r.checked).map((r) => catalogKey(r.book.title)),
  );
  return base.concat(
    books.map(({ lines, reads }) => {
      const title = lines[0]?.title || "";
      const checked = clearReading(lines) && !prior.has(catalogKey(title));
      return {
        book: { title },
        reads,
        checked,
        uncertain: !checked,
        approved: false,
      };
    }),
  );
}
const key = (parts) => JSON.stringify(parts.map((v) => v.normalize("NFC")));
const path = (parts) => parts.filter(Boolean).join(" › ");
export function rounds({
  get,
  t,
  db,
  library,
  fields,
  parts,
  read,
  resume,
  clean,
  books,
  run,
  signal,
  history,
  compare,
}) {
  const host = get("roundHost"),
    live = get("roundLive"),
    base = duplicationIndex(books);
  const name = t("جرد مستمر|Continuous inventory"),
    shelf = t("رف|Shelf"),
    next = t("الرف التالي|Next shelf"),
    saved = t("حُفظت نسخة محلية|Local copy saved"),
    fail = t("تعذّر الحفظ|Save failed"),
    pause = t("إيقاف مؤقت|Pause"),
    finish = t("إتمام الجرد|Finish inventory");
  host.innerHTML =
    '<strong></strong><small></small><button type="button" id="roundStart"></button><section id="roundWork" hidden><select id="roundList"></select><button type="button" id="roundNext"></button><div class="pair"><button type="button" id="roundPause"></button><button type="button" id="roundFinish"></button></div><details id="roundReport"><summary></summary><pre></pre></details><button id="roundDownload" type="button"></button></section><button type="button" id="roundDelete" hidden></button><small role="status" id="roundStatus"></small>';
  host.querySelector("strong").textContent = name;
  host.querySelector("small").textContent = t(
    "حفظ تلقائي محلي للنص دون صور أو تشفير|Local autosave of text without photos or encryption",
  );
  const start = get("roundStart"),
    work = get("roundWork"),
    list = get("roundList"),
    status = get("roundStatus"),
    del = get("roundDelete"),
    report = get("roundReport"),
    download = get("roundDownload");
  list.setAttribute("aria-label", shelf);
  get("roundNext").textContent = next;
  get("roundPause").textContent = pause;
  get("roundFinish").textContent = finish;
  del.textContent = t("حذف|Delete") + " · " + name;
  download.textContent = "↓ " + name + " · TXT";
  live.textContent = next;
  let data = null,
    active = false,
    writing = Promise.resolve(),
    syncing = false,
    failed = false,
    priorText = "",
    ready = false,
    closing = false;
  const current = () => data.items[data.index];
  const rows = () => read().map(clean);
  const put = () => {
    if (failed) return writing;
    status.textContent = "";
    const copy = structuredClone(data);
    const version = copy.version;
    copy.version = data.version = crypto.randomUUID();
    const job = writing.then(() =>
      db.transaction("rw", db.rounds, async () => {
        const prev = await db.rounds.get(library);
        if (prev?.version !== version) throw Error("stale");
        await db.rounds.put(copy);
      }),
    );
    writing = job.then(
      () => {
        if (!failed && data?.version === copy.version)
          status.textContent = saved;
      },
      () => {
        failed = true;
        get("roundFinish").disabled = true;
        status.textContent = fail;
        live.textContent = fail;
      },
    );
    return writing;
  };
  function summary() {
    const totals = { new: 0, owned: 0, review: 0, repeat: 0 },
      seen = duplicationIndex([]);
    let count = 0;
    const lines = [name, new Date().toISOString()];
    const baselines = new Map(history().map((s) => [key(s.parts), s.books]));
    for (const item of data.items) {
      const observed = [];
      lines.push("", path(item.parts));
      for (const r of item.rows) {
        const valid = !!catalogKey(r.book.title);
        const state =
          !valid || r.uncertain
            ? "review"
            : seen.has(r.book)
              ? "repeat"
              : base.has(r.book)
                ? "owned"
                : "new";
        totals[state]++;
        if (valid && r.checked) {
          observed.push(r.book);
          seen.remember(r.book);
          count++;
        }
        lines.push(
          [
            t(states[state][2]),
            r.book.title || "—",
            r.checked && valid ? t("مضمّن|Included") : t("مستبعد|Excluded"),
            "×" + r.reads,
          ].join(" · "),
        );
      }
      const before = baselines.get(key(item.parts));
      if (before) {
        const diff = compare(before, observed);
        for (const b of diff.added) lines.push("+ " + b.title);
        for (const b of diff.missing)
          lines.push(t("لم يُرصد|Not observed") + " · " + b.title);
      } else lines.push(t("السابق|Previous") + " —");
    }
    const label =
      shelf +
      " × " +
      data.items.length +
      " · " +
      t("مضمّن|Included") +
      " " +
      count;
    report.querySelector("summary").textContent = label;
    lines.splice(
      2,
      0,
      label,
      ...Object.entries(totals).map(([k, v]) => t(states[k][2]) + " " + v),
    );
    const text = lines
      .map((line) => line.replace(/[\r\n\u202a-\u202e\u2066-\u2069]/gu, " "))
      .join("\n");
    report.querySelector("pre").textContent = text;
    return text;
  }
  host.append(report, download);
  let final = false;
  function show() {
    report.hidden = download.hidden = !active && !final;
    start.hidden = active;
    work.hidden = !active;
    del.hidden = active || !data;
    start.textContent = data
      ? t("استئناف|Resume") + " · " + path(current().parts)
      : name + " ＋";
    for (const f of fields) f.readOnly = active;
    for (const id of [
      "draftShelf",
      "finishShelf",
      "nextShelf",
      "resumeShelf",
      "keepWrap",
    ])
      get(id).classList.toggle("roundOff", active);
    if (active) {
      list.replaceChildren(
        ...data.items.map(
          (item, i) =>
            new Option(path(item.parts) + " · " + item.rows.length, i),
        ),
      );
      list.value = String(data.index);
      summary();
    }
  }
  function restore() {
    syncing = true;
    fields.forEach((f, i) => (f.value = current().parts[i]));
    resume(current().rows.map(clean));
    priorText = JSON.stringify(rows());
    syncing = false;
    show();
  }
  function changed() {
    if (
      !active ||
      syncing ||
      closing ||
      get("shelfLive").getAttribute("aria-pressed") === "true"
    )
      return;
    const now = rows(),
      text = JSON.stringify(now);
    if (text === priorText) return;
    priorText = text;
    current().rows = now;
    show();
    put();
  }
  async function load() {
    if (ready || active) return;
    data = await db.rounds.get(library);
    ready = true;
    show();
  }
  start.onclick = () => {
    if (!ready || closing || failed) return;
    final = false;
    if (data) {
      if (
        rows().length &&
        !confirm(t("استبدال المسودة المفتوحة؟|Replace the open draft?"))
      )
        return;
      active = true;
      restore();
    } else {
      const p = parts();
      if (!p[1] || !p[2]) {
        status.textContent = t("الخزانة|Cabinet") + " + " + shelf;
        fields[p[1] ? 2 : 1].focus();
        return;
      }
      data = { library, index: 0, items: [{ parts: p, rows: rows() }] };
      active = true;
      priorText = JSON.stringify(rows());
      show();
      put();
    }
  };
  function advance(value, inCamera = false) {
    if (
      !active ||
      closing ||
      failed ||
      !value?.trim() ||
      !current().rows.length
    )
      return false;
    const p = [...current().parts.slice(0, 2), value.trim().slice(0, 100)];
    if (data.items.some((i) => key(i.parts) === key(p))) {
      status.textContent = t("تكرارات محتملة|Possible duplicates");
      return false;
    }
    data.index = data.items.push({ parts: p, rows: [] }) - 1;
    if (!inCamera) restore();
    put();
    return true;
  }
  const ask = () => {
    if (!current().rows.length) {
      status.textContent = t("لا توجد نتائج|No results");
      return null;
    }
    const number = Number(current().parts[2]);
    const value = prompt(
      next,
      String(Number.isSafeInteger(number) ? number + 1 : data.items.length + 1),
    );
    return value;
  };
  get("roundNext").onclick = () => advance(ask());
  list.onchange = () => {
    if (!active || closing) return;
    data.index = Number(list.value);
    restore();
    put();
  };
  download.onclick = () => {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob(["\uFEFF", report.querySelector("pre").textContent], {
        type: "text/plain;charset=utf-8",
      }),
    );
    a.download = "riwaq-cabinet.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  };
  function lock(value) {
    closing = value;
    host.closest("#shelfImport").inert = value;
  }
  get("roundPause").onclick = async () => {
    if (closing) return;
    lock(true);
    await writing;
    if (!failed && !signal.aborted) {
      active = false;
      show();
      resume([]);
      status.textContent = saved;
    }
    lock(false);
  };
  del.onclick = async () => {
    if (
      active ||
      closing ||
      !confirm(
        t("حذف هذه النسخة؟|Delete this copy?") + " " + path(current().parts),
      )
    )
      return;
    await complete(false);
  };
  async function complete(save) {
    lock(true);
    await writing;
    try {
      if (failed || signal.aborted) throw Error();
      await db.transaction("rw", db.rounds, db.sessions, async () => {
        if ((await db.rounds.get(library))?.version !== data.version)
          throw Error();
        if (save)
          for (const item of data.items)
            await db.sessions.add({
              ...item,
              library,
              complete: true,
              time: Date.now(),
            });
        await db.rounds.delete(library);
      });
      active = false;
      final = save;
      data = null;
      show();
      if (save) resume([]);
      status.textContent = save ? saved : "";
    } catch {
      status.textContent = fail;
    } finally {
      lock(false);
    }
  }
  get("roundFinish").onclick = () => {
    if (!active || closing || failed) return;
    const empty = data.items.findIndex(
      (i) => !i.rows.some((r) => r.checked && catalogKey(r.book.title)),
    );
    if (empty >= 0 && !data.items[empty].rows.length && data.items.length > 1) {
      if (
        !confirm(t("حذف|Delete") + " · " + path(data.items[empty].parts) + "?")
      )
        return;
      data.items.splice(empty, 1);
      data.index = 0;
      restore();
      put();
      return;
    }
    if (empty >= 0) {
      status.textContent =
        t("مراجعة|Review") + " · " + path(data.items[empty].parts);
      return;
    }
    if (
      confirm(
        finish + " · " + report.querySelector("summary").textContent + "?",
      )
    )
      run(() => complete(true));
  };
  function capture() {
    if (!active) return null;
    let initial = current().rows;
    const refresh = () => {
      live.textContent = failed
        ? fail
        : path(current().parts) + " · " + current().rows.length + " · " + next;
    };
    refresh();
    return {
      refresh,
      names: initial
        .filter((r) => r.checked)
        .map((r) => catalogKey(r.book.title)),
      save(found) {
        current().rows = extendRows(initial, found);
        put();
        refresh();
      },
      next() {
        if (!advance(ask(), true)) return false;
        initial = [];
        refresh();
        return true;
      },
      stop() {
        restore();
      },
    };
  }
  return { load, changed, capture };
}
