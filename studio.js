import {homeShelves,suggestShelves,lookupShelf} from "./home-shelves.js";
import { roadmaps, linkRoadmap } from "./roadmaps.js";
import {collectionIndex,isbnKey,wishItem} from "./growth-match.js";
import {dateLocale,countText} from "./regional.js";
import { copyLabel } from "./copy-medium.js";
import { valuePanel } from "./value-panel.js";
import { dueState, dueText, dueLabels, validDue, calendar } from "./loans.js";
import { healthCenter } from "./health.js";
import { changedKeys } from "./vault.js";
import { compare, compareIntent, description, similarity } from "./analysis.js";
import { enabled } from "./sync-options.js";
import { editDesk, clearJournal } from "./desk-sync.js";
import { norm, fields, choices, save } from "./formats.js";
import { stamp, archiveVersion } from "./sync.js";
import { bookLibrary, currentLibrary } from "./title.js";
import { decode, snapshot } from "./scanner.js";
import "./studio.css";

const $ = (s) => document.querySelector(s);
const key = (s) =>
  norm(s)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
export const copyCode = (b) =>
  b.syncId
    ? "EL" + b.syncId.replaceAll("-", "").slice(0, 14).toUpperCase()
    : "";
export function contentLine(b, q, esc) {
  const line =
    norm(q) && b.contents?.split("\n").find((v) => norm(v).includes(norm(q)));
  return line ? `<small class="siteTag">${esc(line)}</small>` : "";
}
export function moreFields(b, input, t, esc) {
  return `<details class="more"><summary>${t("النسخة والمجموعة وفهرس المحتويات|Copy, series and contents")}</summary>
 ${b.id ? `<p dir="ltr">${esc(copyCode(b))}</p>` : ""}
 <div class="pair">${["work", "authority", "series", "temporary", "visual", "bequest"].map(input).join("")}</div>
 <label>${t(fields.contents)}<textarea rows="5" name="contents" placeholder="${t("عنوان الفصل ورقم الصفحة في كل سطر|One chapter and page number per line")}">${esc(b.contents)}</textarea></label>
 <label>${t("قراءة صورة فهرس على الجهاز ثم مراجعتها|Read a contents photo locally, then review")}<input id="tocPhoto" type="file" accept="image/*"></label><small id="tocState" role="status"></small></details>`;
}
export function groups(rows, get) {
  const map = new Map();
  for (const b of rows) {
    const k = get(b);
    if (!k) continue;
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(b);
  }
  return [...map.values()];
}
export function gaps(rows) {
  const found = new Set(
    rows
      .map((b) => Number(norm(b.part || b.issue)))
      .filter((n) => Number.isInteger(n) && n > 0),
  );
  let last = 0;
  for (const b of rows) last = Math.max(last, Number(norm(b.totalParts)) || 0);
  for (const n of found) last = Math.max(last, n);
  if (!found.size || !Number.isInteger(last) || last > 2000) return [];
  return Array.from({ length: last }, (_, i) => i + 1).filter(
    (i) => !found.has(i),
  );
}
const workKey = (b) => JSON.stringify([key(b.work || b.title), key(b.author)]);
const editionKey = (b) =>
  JSON.stringify([
    norm(b.isbn).replace(/[- ]/g, ""),
    ...[
      "publisher",
      "year",
      "edition",
      "translator",
      "language",
      "issue",
      "part",
    ].map((k) => key(b[k])),
  ]);

export function studio({
  eye,
  db,
  t,
  esc,
  openPanel,
  openCopy,
  edit,
  refresh,
  sync,
  libraryLabel,
  rows,
  current,
  visible,
  stop,
}) {
  const local = (k) =>
    enabled(k)
      ? t("محدد للمزامنة السحابية|Selected for cloud sync")
      : t("على هذا الجهاز فقط|On this device only");
  async function write(id, change, ...scopes) {
    await editDesk(db, id, change);
    sync.deskChanged(...scopes);
  }
  function watch(el, redraw) {
    const handle = () => {
      if (el.isConnected && $("dialog").open) redraw().catch(fail);
    };
    window.addEventListener("desk-received", handle);
    $("dialog").addEventListener(
      "close",
      () => window.removeEventListener("desk-received", handle),
      { once: true },
    );
  }
  const fail = () => {
    if ($("dialog .error"))
      $("dialog .error").textContent = t(
        "تعذّرت العملية. تحقق من المساحة وأعد فتح الأداة إذا تغيّرت البيانات.|Operation failed. Check storage and reopen if data changed.",
      );
  };
  const panel = (title, html) => {
    stop();
    openPanel(t(title), `<div class="studio">${html}</div>`);
  };
  const action = (id, label, fn) => {
    const el = document.createElement("button");
    el.id = id;
    el.textContent = t(label);
    el.onclick = () => Promise.resolve(fn()).catch(fail);
    $(".studio").append(el);
  };
  const location = (b) =>
    [
      libraryLabel(bookLibrary(b)),
      b.location,
      b.temporary && "↳ " + b.temporary,
    ]
      .filter(Boolean)
      .join(" · ");
  const list = (el, books, choose = openCopy, detail) => {
    el.replaceChildren();
    let i = 0;
    function more() {
      const end = Math.min(i + 50, books.length);
      for (; i < end; i++) {
        const b = books[i],
          btn = document.createElement("button");
        btn.type = "button";
        btn.className = "deskRow";
        btn.innerHTML = `<b dir="auto">${esc(b.title)}</b><small>${esc([b.author, b.translator, b.publisher, b.year, b.edition, b.part || b.issue, location(b), copyCode(b)].filter(Boolean).join(" · "))}</small>`;
        if (detail) {
          const line = document.createElement("strong");
          line.textContent = detail(b);
          btn.append(line);
        }
        btn.onclick = () => choose(b);
        el.append(btn);
      }
      if (i < books.length) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.textContent = t("المزيد|More");
        btn.onclick = () => {
          btn.remove();
          more();
        };
        el.append(btn);
      }
    }
    more();
    if (!i) el.textContent = t("لا توجد نتائج|No results");
  };
  async function readPhoto(file) {
    const bitmap = await createImageBitmap(file);
    let worker;
    try {
      const { createWorker } = await import("tesseract.js");
      const base = new URL("./scan/", document.baseURI).href;
      worker = await createWorker(["ara", "eng"], 1, {
        workerPath: base + "worker.min.js",
        corePath: base + "tesseract-core-lstm.wasm.js",
        langPath: base,
        workerBlobURL: false,
      });
      const { data } = await worker.recognize(snapshot(bitmap, 2200));
      if (!data.text.trim()) throw Error();
      return data;
    } finally {
      bitmap.close();
      worker?.terminate();
    }
  }
  const format = (b) => copyLabel(b, t);
  function bind(book) {
    suggestShelves($("dialog form"),current(),currentLibrary());
    if (book.id) {
      if (book.syncId) linkRoadmap({ book, library: bookLibrary(book), t, fail });
      const box = document.createElement("details");
      box.className = "more";
      box.id = "relatedCopies";
      box.innerHTML = `<summary>${t("ربط النسخ والطبعات|Link copies and editions")}</summary>
      <small>${t("اختر بطاقة للعمل نفسه من أي مكتبة، ثم احفظ. تبقى الأسعار والمواقع مستقلة.|Choose another copy in any library, then save. Prices and locations remain separate.")}</small>
      <input type="hidden" name="workRef">
      <p id="relatedCurrent"></p>
      <button type="button" id="unlinkCopy">${t("فك الربط|Unlink")}</button>
      <label>${t("البحث بالعنوان أو المؤلف أو الرقم الدولي|Search by title, author or ISBN")}<input id="relatedQuery" type="search"></label>
      <div id="relatedResults"></div>`;
      document.querySelector("#scanner").before(box);
      const all = rows(),
        ref = box.querySelector("[name=workRef]"),
        search = $("#relatedQuery");
      ref.value = book.workRef || "";
      const describe = (b) =>
        [
          b.title,
          b.author,
          format(b),
          b.edition,
          b.part,
          location(b),
          copyCode(b),
        ]
          .filter(Boolean)
          .join(" · ");
      const incoming = all.filter((b) => b.workRef === book.syncId);
      function update() {
        const target = all.find((x) => x.syncId === ref.value);
        $("#relatedCurrent").textContent = [
          target
            ? describe(target)
            : ref.value
              ? t("البطاقة المرتبطة غير متاحة|Linked record unavailable")
              : "",
          ...incoming.map((b) => t("مرتبطة من |Linked from ") + describe(b)),
        ]
          .filter(Boolean)
          .join(" • ");
        $("#unlinkCopy").hidden = !ref.value;
        const q = norm(search.value);
        const matches = all.filter(
          (b) =>
            b.syncId !== book.syncId &&
            b.syncId !== ref.value &&
            b.workRef !== book.syncId &&
            (q
              ? norm(
                  [b.title, b.author, b.isbn, b.work, b.series].join(" "),
                ).includes(q)
              : (book.isbn && book.isbn === b.isbn) ||
                key(book.title) === key(b.title)),
        );
        list(
          $("#relatedResults"),
          matches,
          (b) => {
            ref.value = b.syncId;
            update();
          },
          format,
        );
      }
      $("#unlinkCopy").onclick = () => {
        ref.value = "";
        update();
      };
      search.oninput = update;
      box.ontoggle = () => {
        if (box.open) update();
      };
    }
    const file = $("#tocPhoto"),
      state = $("#tocState"),
      area = $('[name="contents"]');
    file.onchange = async () => {
      if (!file.files[0]) return;
      file.disabled = true;
      state.textContent = t("جارٍ التعرّف على النص…|Reading text…");
      try {
        const data = await readPhoto(file.files[0]);
        area.value = [area.value, data.text.trim()].filter(Boolean).join("\n");
        state.textContent = t(
          "راجع النص والأرقام قبل الحفظ|Check text and page numbers before saving",
        );
      } catch {
        state.textContent = t(
          "تعذّرت القراءة. أدخل النص يدويًا.|Could not read. Enter text manually.",
        );
      } finally {
        file.disabled = false;
        file.value = "";
      }
    };
  }
  function discover() {
    const all = rows();
    // Stable links survive edits, translations and moves between libraries.
    const neighbors = new Map();
    function edge(a, b) {
      if (!neighbors.has(a)) neighbors.set(a, []);
      neighbors.get(a).push(b);
    }
    for (const b of all)
      if (b.workRef) {
        edge(b.syncId, b.workRef);
        edge(b.workRef, b.syncId);
      }
    const connected = new Map();
    for (const id of neighbors.keys()) {
      if (connected.has(id)) continue;
      const pending = [id];
      while (pending.length) {
        const node = pending.pop();
        if (connected.has(node)) continue;
        connected.set(node, id);
        for (const next of neighbors.get(node)) pending.push(next);
      }
    }
    const ordered = (g) =>
      g.slice().sort(
        (a, b) =>
          norm(a.edition).localeCompare(norm(b.edition), undefined, {
            numeric: true,
          }) ||
          norm(a.part || a.issue).localeCompare(
            norm(b.part || b.issue),
            undefined,
            { numeric: true },
          ),
      );
    const linked = groups(all, (b) => connected.get(b.syncId)).filter(
      (g) => g.length > 1,
    );
    const works = groups(all, workKey).filter((g) => g.length > 1);
    const similar = groups(all, (b) => workKey(b) + editionKey(b)).filter(
      (g) => g.length > 1,
    );
    const series = groups(all, (b) => {
      const title = key(
        b.series ||
          (b.type === "1" ? b.title : b.part ? b.work || b.title : ""),
      );
      return title && JSON.stringify([title, key(b.edition), key(b.publisher)]);
    }).map(ordered);
    const sets = series
      .map((g) => [g, gaps(g)])
      .filter(([, missing]) => missing.length);
    const unread = all
      .filter((b) => (!b.status || b.status === "0") && b.purchase)
      .sort((a, b) => a.purchase.localeCompare(b.purchase));
    panel(
      "اكتشف|Discover",
      `<p>${t("في جميع المكتبات · تطابق البيانات لا يثبت تكرار النسخة. لا دمج تلقائيًا.|All libraries · Matching details may describe separate copies. No automatic merge.")}</p><button class="primary" id="openKnowledge">${t("دليل المعرفة والبحث العالمي|Knowledge directory and global search")}</button><button id="askLibrary">${t("اسأل رِواق|Ask Riwaq")}</button><button id="openInsights">${t("تحليل المكتبة|Library insights")}</button><button id="openGrowth">${t("تنمية المكتبة|Grow my library")}</button><div id="ideas"></div><div id="suggestions"></div>`,
    );
    $("#askLibrary").onclick = async ({ currentTarget }) => {
      const { assistant } = await import("./assistant.js");
      if (currentTarget.isConnected && currentTarget.closest("dialog").open)
        assistant({ panel, t, all, libraryLabel, openCopy, discover, insights: () => {
          discover();
          $("#openInsights").click();
        } });
    };
    $("#openInsights").onclick = async (event) => {
      const trigger = event.currentTarget;
      const { insights } = await import("./insights.js");
      if (trigger.isConnected && trigger.closest("dialog").open)
        insights({panel, t, all, libraryLabel, list, openCopy, discover});
    };
    $("#openGrowth").onclick = async (event) => {
      const trigger = event.currentTarget;
      const { growth } = await import("./growth.js");
      if (trigger.isConnected && trigger.closest("dialog").open)
        await growth({panel,rows,sets,t,db,write,fair,discover,openCopy,location,initial:trigger.dataset.term});
    };
    $("#openKnowledge").onclick = async (event) => {
      const trigger = event.currentTarget;
      const { knowledge } = await import("./knowledge.js");
      if (trigger.isConnected && trigger.closest("dialog").open)
        knowledge({ panel, openPanel, all, t, list, openCopy, connected, location, back: discover });
    };
    const ideas = $("#ideas"),
      out = $("#suggestions");
    function option(label, n, fn) {
      const btn = document.createElement("button");
      btn.textContent = t(label) + " · " + n;
      btn.onclick = fn;
      ideas.append(btn);
    }
    function grouped(data) {
      out.replaceChildren();
      if (!data.length)
        out.textContent = t("لا توجد مجموعات مطابقة|No matching groups");
      for (const g of data) {
        const d = document.createElement("details");
        d.innerHTML = `<summary>${esc(g[0].work || g[0].title)} · ${g.length}</summary>`;
        for (const ed of groups(ordered(g), editionKey)) {
          const div = document.createElement("div");
          const p = document.createElement("p");
          p.textContent =
            t(
              "بيانات طبعة متطابقة · نسخ محتملة|Matching edition details · possible copies",
            ) +
            " " +
            ed.length;
          d.append(p, div);
          list(div, ed, openCopy, format);
        }
        out.append(d);
      }
    }
    option(
      "أعمال بطبعات أو نسخ متعددة|Works with editions or copies",
      works.length,
      () => grouped(works),
    );
    option("تكرار محتمل|Possible duplicates", similar.length, () =>
      grouped(similar),
    );
    option("فجوات الأجزاء والأعداد|Series gaps", sets.length, () => {
      out.textContent = t(
        "تقدير من الترقيم المتسلسل بدءًا من ١ حتى آخر رقم أو الإجمالي المدوّن.|Assumes numbering from 1 to the last issue or declared total.",
      );
      for (const [g, gap] of sets) {
        const d = document.createElement("details");
        d.innerHTML = `<summary>${esc([g[0].series || g[0].work || g[0].title, g[0].edition, g[0].publisher].filter(Boolean).join(" · "))} · ${t("ينقص|Missing")} ${gap.join("، ")}</summary><div></div>`;
        out.append(d);
        list(d.lastChild, g);
      }
    });
    option("بانتظار القراءة منذ فترة|Longest waiting", unread.length, () =>
      list(out, unread),
    );
    const loans = all.filter((b) => b.transfer?.mode === "loan" || b.temporary);
    option("خارج رفّه|Away from shelf", loans.length, () => list(out, loans));
    option("بدون موقع|Unplaced", all.filter((b) => !b.location).length, () =>
      list(
        out,
        all.filter((b) => !b.location),
      ),
    );
    option("النسخ المرتبطة|Linked copies", linked.length, () =>
      grouped(linked),
    );
    option("المجموعات حسب الطبعة|Series by edition", series.length, () => {
      out.replaceChildren();
      if (!series.length)
        out.textContent = t(
          "أدخل المجموعة والجزء في بطاقة المقتنى|Set the series and part in an item record",
        );
      for (const g of series) {
        const first = g[0],
          missing = gaps(g),
          d = document.createElement("details");
        d.innerHTML = `<summary>${esc([first.series || first.work || first.title, first.edition, first.publisher, missing.length ? t("ينقص |Missing ") + missing.join(", ") : ""].filter(Boolean).join(" · "))}</summary><div></div>`;
        out.append(d);
        list(d.lastChild, g, openCopy, (b) =>
          [format(b), b.part || b.issue].filter(Boolean).join(" · "),
        );
      }
    });
    if (unread.length) {
      out.textContent = t(
        "الأقدم اقتناءً من غير المقروء بتاريخ مسجّل|Earliest dated unread items",
      );
      const div = document.createElement("div");
      out.append(div);
      list(div, unread.slice(0, 3));
    }
  }
  async function fair(initial) {
    panel(
      "معرض الكتاب|Book fair",
      `<label>${t("هل أملكه؟ ابحث في كل المكتبات|Do I own it? Search all libraries")}<input id="fairQuery" type="search" placeholder="${t("عنوان أو مؤلف أو باركود|Title, author or barcode")}"></label>
 <label>${t("قراءة باركود من صورة|Scan barcode from photo")}<input type="file" id="fairScan" accept="image/*"></label><p id="fairState"></p><div id="owned"></div>
 <button id="wish">${t("أضف البحث إلى قائمة الرغبات|Add search to wish list")}</button><button id="acquire">${t("إضافة إلى المكتبة الحالية|Add to current library")}</button>
 <button id="fairGrowth">${t("تنمية المكتبة|Grow my library")}</button><h3>${t("قائمة الرغبات|Wish list")}</h3><small>${local("wishes")}</small><div id="wishes"></div>`,
    );
    $("#fairGrowth").onclick = () => {
      const term = q.value.trim();
      discover();
      $("#openGrowth").dataset.term = term;
      $("#openGrowth").click();
    };
    let selected;
    function chooseWish(w) {
      selected = w.id.startsWith("wish:plan:") ? wishItem(w) : undefined;
      q.value = selected?.title || selected?.isbn || w.text;
      search();
      q.focus();
    }
    const q = $("#fairQuery"),
      out = $("#owned"),
      box = $("#wishes"),
      state = $("#fairState");
    function search() {
      const term = key(q.value),
        s = norm(q.value).replace(/[- ]/g, "");
      out.replaceChildren();
      if (!term) {
        state.textContent = "";
        return;
      }
      const code = isbnKey(q.value);
      const found = selected ? collectionIndex(rows())(selected).matches : rows().filter(
        (b) =>
          (code && isbnKey(b.isbn) === code) ||
          key(
            [b.title, b.author, b.work, b.authority, b.series].join(" "),
          ).includes(term) ||
          [b.isbn, b.barcode, copyCode(b)].some(
            (n) => norm(n).replace(/[- ]/g, "") === s,
          ),
      );
      state.textContent = found.length
        ? t("مقتنيات مطابقة|Matches") + " " + found.length
        : t(
            "لا تطابق مباشر. جرّب العنوان أيضًا.|No direct match. Try the title too.",
          );
      if (found.length) list(out, found);
    }
    q.oninput = () => { selected = undefined; search(); };
    scanInput(
      $("#fairScan"),
      (v) => {
        selected=undefined;
        q.value = v;
        search();
      },
      state,
    );
    async function draw() {
      const wishes = await db.desk.where("id").startsWith("wish:").toArray();
      box.replaceChildren();
      for (const w of wishes) {
        if (w.deleted) continue;
        const div = document.createElement("div"),
          btn = document.createElement("button"),
          remove = document.createElement("button");
        btn.textContent = w.text.split("\n").slice(0,3).filter(Boolean).join(" · ");
        btn.onclick = () => chooseWish(w);
        remove.textContent = t("إزالة|Remove");
        remove.onclick = () =>
          write(w.id, { deleted: true }, "wishes").then(draw).catch(fail);
        div.append(btn, remove);
        box.append(div);
      }
    }
    $("#wish").onclick = () => {
      if (key(q.value))
        write("wish:" + key(q.value), { text: q.value.trim() }, "wishes")
          .then(draw)
          .catch(fail);
    };
    $("#acquire").onclick = () => {
      const v = q.value.trim();
      const candidate = selected || (isbnKey(v) || /^([0-9-]{10,17}X?)$/i.test(v) ? {isbn:v} : {title:v});
      if (collectionIndex(rows())(candidate).matches.length &&
          !confirm(t("لديك مقتنيات مطابقة. هل ترغب في نسخة إضافية؟|Matching items found. Do you want another copy?"))) return;
      edit(Object.fromEntries(Object.entries(candidate).filter(([k,x]) => x && k!=="relatedIds")));
    };
    watch(box, draw);
    await draw();
    if (initial && q.isConnected) chooseWish(initial);
  }
  function scanInput(input, accept, state, qr=false) {
    input.onchange = async () => {
      if (!input.files[0]) return;
      let bitmap;
      try {
        bitmap = await createImageBitmap(input.files[0]);
        const v = await decode(snapshot(bitmap, 2000),qr);
        if(!input.isConnected)return;
        if (!v) throw Error();
        accept(v);
      } catch {
        state.textContent = t("تعذّرت قراءة الرمز|Could not read barcode");
      } finally {
        bitmap?.close();
        input.value = "";
      }
    };
  }
  async function batch(changes) {
    const updated = await db.transaction(
      "rw",
      db.copies,
      db.journal,
      async () => {
        const old = await db.copies.bulkGet(changes.map(([b]) => b.id));
        const next = changes.map(([b, patch], i) => {
          if (!old[i] || old[i].rev !== b.rev || old[i].syncId !== b.syncId)
            throw Error();
          const record = stamp(
            { ...old[i], ...patch, origins: { ...old[i].origins } },
            old[i],
          );
          if (record.origins)
            for (const k of changedKeys(old[i], record))
              delete record.origins[k];
          return record;
        });
        await db.journal.bulkAdd(
          old.map((before, i) => ({
            copy: before.syncId,
            before,
            after: next[i].rev,
            kind: "bulk",
            keys: changedKeys(before, next[i]),
            time: Date.now(),
          })),
        );
        await db.copies.bulkPut(next);
        return next;
      },
    );
    updated.forEach(sync.publish);
    await refresh();
  }
  function bulk() {
    const pool = visible().slice();
    panel(
      "تعديل نتائج العرض|Edit displayed results",
      `<p>${t("تشمل كل النتائج المطابقة حتى خارج الصفحة الحالية. حدّد النسخ بعناية.|Includes matches on every page. Select copies carefully.")}</p><select id="bulkKey">${["location", "temporary", "status", "series", "work", "ddc", "lcc", "visual", "bequest", "publisher", "year", "edition","language"].map((k) => `<option value="${k}">${t(fields[k])}</option>`).join("")}</select><div id="valueBox"></div><label><input type="checkbox" id="emptyOnly">${t("تعبئة الحقول الفارغة فقط|Fill empty fields only")}</label><div id="bulkPreview" aria-live="polite"></div><label><input type="checkbox" id="selectAll">${t("تحديد الكل|Select all")} (${pool.length})</label><div class="pickList">${pool.map((b, i) => `<label><input type="checkbox" value="${i}"><span>${esc(b.title)} · ${esc(location(b))} · ${copyCode(b)}</span></label>`).join("")}</div><button class="primary" id="applyBatch"></button>`,
    );
    const field = $("#bulkKey"),
      apply = $("#applyBatch");
    const selected = () =>
      [...document.querySelectorAll(".pickList input:checked")].map(
        (e) => pool[e.value],
      ).filter(b=>!$("#emptyOnly").checked||!String(b[field.value]??"").trim());
    const count = () => {
      const rows = selected(), n = rows.length, k=field.value;
      const show=v=>esc(choices[k]?.[v]?t(choices[k][v]):v||"—");
      $("#bulkPreview").innerHTML=rows.slice(0,5).map(b=>"<div>"+esc(b.title)+" · <del>"+show(b[k])+"</del> → <strong>"+show($("#bulkValue").value.trim())+"</strong></div>").join("")+(n>5?"… "+n:"");
      apply.disabled = !n;
      apply.textContent = t("تطبيق على|Apply to") + " " + n;
    };
    field.onchange = () => {
      $("#valueBox").innerHTML =
        field.value === "status"
          ? `<select id="bulkValue">${choices.status.map((s, i) => `<option value="${i}">${t(s)}</option>`).join("")}</select>`
          : `<input id="bulkValue" aria-label="${t(fields[field.value])}" placeholder="${t("القيمة الجديدة|New value")}">`;
      $("#bulkValue").oninput=count;
      count();
    };
    $("#emptyOnly").onchange=count;
    field.onchange();
    $("#selectAll").onchange = (e) => {
      document
        .querySelectorAll(".pickList input")
        .forEach((c) => (c.checked = e.target.checked));
      count();
    };
    $(".pickList").onchange = count;
    apply.onclick = () => {
      const k = field.value,
        v = $("#bulkValue").value.trim(),
        books = selected();
      if(!books.length)return;
      if (!v && k !== "temporary") {
        $("#bulkValue").focus();
        return;
      }
      if (
        confirm(
          t("استبدال الحقل للنسخ المحددة؟|Replace field on selected copies?") +
            " " +
            books.length +
            " · " +
            t(fields[k]) +
            " ← " +
            (choices[k] ? t(choices[k][v]) : v || "—"),
        )
      ) {
        apply.disabled = true;
        batch(books.map((b) => [b, { [k]: v }])).catch(() => {
          fail();
          count();
        });
      }
    };
  }
  async function history(trashOnly = false) {
    panel(
      "السجل والمحذوفات|History and trash",
      `<small>${local("journal")} · ${t("التعديلات اليدوية والآلية والحذف. الاسترجاع يُزامَن عند تفعيل مزامنة الكتب.|Manual and automatic edits and deletions. Restores sync when book sync is enabled.")}</small><div id="versions"></div>`,
    );
    const el = $("#versions");
    watch(el, () => history(trashOnly));
    const entries = (await db.journal.toArray()).sort(
      (a, b) => b.time - a.time,
    );
    const active = new Map(rows().map((b) => [b.syncId, b])),
      deleted = new Map((await db.deleted.toArray()).map((b) => [b.syncId, b]));
    for (const versions of groups(entries, (e) => e.copy)) {
      const entry = versions[0];
      const { before: b, copy, time } = entry,
        live = active.get(copy),
        last = live || deleted.get(copy);

      if (trashOnly && (live || !last)) continue;
      const d = document.createElement("details");
      d.innerHTML = `<summary>${live ? t("تعديل|Edit") : last ? t("محذوف|Deleted") : t("نسخة سابقة|Previous copy")} · ${esc(b.title)} · ${new Date(time).toLocaleString(dateLocale())}</summary>`;
      el.append(d);
      for (const version of versions) {
        const prev = version.before,
          btn = document.createElement("button");
        btn.type = "button";
        btn.className = "deskRow";
        btn.textContent =
          t("استرجاع|Restore") +
          " · " +
          new Date(version.time).toLocaleString(dateLocale()) +
          " · " +
          prev.title +
          " · " +
          location(prev);
        btn.onclick = async () => {
          if (
            !confirm(
              t(
                "استرجاع بيانات النسخة السابقة؟|Restore previous copy details?",
              ),
            )
          )
            return;
          try {
            const restored = await db.transaction(
              "rw",
              db.copies,
              db.deleted,
              db.journal,
              async () => {
                const existing = await db.copies
                    .where({ syncId: copy })
                    .first(),
                  now = existing || (await db.deleted.get(copy));
                if (
                  now?.rev !== last?.rev ||
                  !(await db.journal
                    .where("after")
                    .equals(version.after)
                    .count())
                )
                  throw Error();
                const next = stamp(
                  prev,
                  now || { syncId: copy, rev: version.after },
                );
                if (existing) {
                  next.id = existing.id;
                  await archiveVersion(db, existing, next);
                } else {
                  delete next.id;
                  await db.deleted.delete(copy);
                }
                await db.copies.put(next);
                return next;
              },
            );
            sync.publish(restored);
            await refresh();
          } catch {
            fail();
          }
        };
        d.append(btn);
      }
    }
    if (!el.children.length) el.textContent = t("السجل فارغ|No history");
    if (trashOnly) {
      action("showHistory", "عرض السجل كاملًا|Show full history", () =>
        history(),
      );
      return;
    }
    action(
      "clearHistory",
      "مسح السجل والمحذوفات نهائيًا|Permanently clear history and trash",
      async () => {
        if (
          confirm(
            t(
              "تبقى النسخ الاحتياطية المحلية. مسح السجل نهائي وينتقل للأجهزة الأخرى عند مزامنة السجل. متابعة؟|Local backups remain. Clearing is permanent and propagates when history sync is enabled. Continue?",
            ),
          )
        ) {
          await clearJournal(db);
          sync.deskChanged("journal");
          await history();
        }
      },
    );
  }
  function inventory(initial) {
    const pool = current().slice();
    panel(
      "جرد الرفوف|Shelf inventory",
      `<label>${t("نطاق الجرد في المكتبة الحالية|Current library scope")}<select id="auditShelf"><option value="">${t("كل الرفوف|All shelves")}</option>${[...new Set(pool.map((b) => b.location).filter(Boolean))].map((v) => `<option value="${esc(v)}">${esc(v)}</option>`).join("")}</select></label>
 <form id="auditForm"><input id="auditCode" placeholder="${t("امسح الرمز أو أدخل العنوان|Scan code or enter title")}"><button>${t("تحقق|Check")}</button></form>
 <label>${t("صورة الباركود|Barcode photo")}<input type="file" id="scanAudit" accept="image/*"></label>
 <label>${t("اقتراح عناوين من صورة رف واضحة · راجع قبل التأكيد|Suggest titles from a clear shelf photo · verify before marking")}<input type="file" id="spines" accept="image/*"></label><p id="auditMsg" role="status"></p><div id="auditMatch"></div><div id="auditProgress"></div>
 <small>${t("اضغط على النسخة لتأكيد وجودها. يبقى الجرد حتى إغلاق النافذة ولا يغيّر موقع أي كتاب.|Tap a copy to confirm. This session ends on close and never moves books.")}</small><div id="unchecked"></div>`,
    );
    const shelf = $("#auditShelf"),
      msg = $("#auditMsg"),
      match = $("#auditMatch"),
      seen = new Set();
    const choosePath=path=>{
      if(![...shelf.options].some(o=>o.value===path))shelf.append(new Option(path,path));
      shelf.value=path;
    };
    if(initial)choosePath(initial);
    const scope = () =>
      pool.filter((b) => !shelf.value || b.location === shelf.value);
    function redraw() {
      const expected = scope(),
        left = expected.filter((b) => !seen.has(b.syncId));
      $("#auditProgress").textContent =
        t("تأكّد وجودها|Verified") +
        " " +
        (expected.length - left.length) +
        " / " +
        expected.length +
        " · " +
        t("لم تُفحص|Unchecked") +
        " " +
        left.length;
      list($("#unchecked"), left, mark);
    }
    function mark(b) {
      if (!scope().includes(b)) {
        msg.textContent = t("متوقع في|Expected at") + " " + location(b);
        return;
      }
      msg.textContent =
        (seen.has(b.syncId)
          ? t("فُحص مسبقًا|Already verified")
          : t("تم الجرد|Verified")) +
        " · " +
        b.title;
      seen.add(b.syncId);
      match.replaceChildren();
      redraw();
    }
    function check(value) {
      match.replaceChildren();
      if(/^RQS-[a-f0-9-]{36}$/.test(value.trim())){
        const path=lookupShelf(currentLibrary(),value.trim());
        if(!path){msg.textContent=t("غير مسجل|Not found");return;}
        if(shelf.value!==path){
          if(seen.size&&!confirm(t("جرد الرفوف|Shelf inventory")+" · "+path+"?"))return;
          choosePath(path);
          shelf.onchange();
        }
        msg.textContent=path;
        return;
      }
      const term = norm(value).replace(/[ -]/g, "");
      if (!term) return;
      const exact = rows().filter((b) =>
        [copyCode(b), b.isbn, b.barcode, b.serial].some(
          (v) => norm(v).replace(/[ -]/g, "") === term,
        ),
      );
      const found = exact.length
        ? exact
        : rows().filter((b) => norm(b.title).includes(norm(value)));
      if (exact.length === 1) return mark(found[0]);
      msg.textContent = found.length
        ? t("حدّد النسخة|Choose copy")
        : t("غير مسجل|Not found");
      if (found.length) list(match, found, mark);
    }
    $("#auditForm").onsubmit = (e) => {
      e.preventDefault();
      check($("#auditCode").value);
      $("#auditCode").value = "";
      $("#auditCode").focus();
    };
    scanInput($("#scanAudit"), check, msg,true);
    $("#spines").onchange = async (e) => {
      const input = e.target;
      if (!input.files[0]) return;
      input.disabled = true;
      match.replaceChildren();
      msg.textContent = t("قراءة محلية…|Reading locally…");
      try {
        const text = " " + key((await readPhoto(input.files[0])).text) + " ";
        const matches = rows().filter((b) => {
          const title = key(b.title);
          return title.length >= 4 && text.includes(" " + title + " ");
        });
        msg.textContent =
          t("اقتراحات · اضغط للتأكيد|Suggestions · tap to confirm") +
          " " +
          matches.length;
        function renderMatches() {
          list(
            match,
            matches.filter((b) => !seen.has(b.syncId)),
            (b) => {
              mark(b);
              renderMatches();
            },
          );
        }
        renderMatches();
      } catch {
        msg.textContent = t("لم تُقرأ عناوين واضحة|No readable titles");
      } finally {
        input.disabled = false;
        input.value = "";
      }
    };

    shelf.onchange = () => {
      seen.clear();
      msg.textContent = "";
      match.replaceChildren();
      redraw();
    };
    redraw();
  }
  async function labels() {
    const pool = visible().slice();
    panel(
      "ملصقات النسخ|Copy labels",
      `<p>${t("رمز داخلي لكل سجل في نتائج العرض|Internal code per matching record")} · ${pool.length}</p><button id="printLabels">${t("طباعة|Print")}</button><div id="labels"></div>`,
    );
    const box = $("#labels"),
      button = $("#printLabels");
    button.disabled = true;
    const { default: barcode } = await import("jsbarcode");
    for (const b of pool) {
      const div = document.createElement("div");
      div.innerHTML = `<b>${esc(b.title)}</b><div>${esc(b.callNumber || b.location)}</div><svg></svg>`;
      barcode(div.lastChild, copyCode(b), {
        format: "CODE128",
        height: 56,
        fontSize: 24,
      });
      box.append(div);
    }
    button.disabled = !pool.length;
    button.onclick = () => window.print();
  }
  function mapShelf() {
    const pool = current().slice(),
      lib = currentLibrary();
    const locations = [...new Set(pool.map((b) => b.location).filter(Boolean))];
    panel(
      "ذاكرة الرف|Shelf memory",
      `<small>${local("shelfPhotos")} · ${t("المواضع|Positions")} · ${local("shelfPins")}</small><p>${t("اختر رفًا، أضف صورة ثم حدّد كتابًا والمس موضعه في الصورة. تُرتّب الجيرة من اليمين إلى اليسار.|Choose a shelf, add a photo, select a book and tap its position. Neighbors run right to left.")}</p>${!locations.length ? t("سجّل موقع كتاب أولًا|Set a book location first") : `<select id="shelfName">${locations.map((s) => `<option>${esc(s)}</option>`).join("")}</select><div id="shelfEditor"></div>`}`,
    );
    const pick = $("#shelfName");
    if (!pick) return;
    const editor = $("#shelfEditor");
    let stream;
    function shut() {
      stream?.getTracks().forEach((track) => track.stop());
      stream = null;
    }
    $("dialog").addEventListener("close", shut, { once: true });
    const observer = new MutationObserver(() => {
      if (!editor.isConnected) {
        shut();
        observer.disconnect();
      }
    });
    observer.observe($("dialog"), { childList: true });

    async function draw() {
      shut();
      const name = pick.value,
        id = "shelf:" + lib + ":" + name;
      const books = pool.filter((b) => b.location === name);
      const model = (await db.desk.get(id)) || { id, points: {} };
      if (name !== pick.value) return;
      editor.innerHTML = `<label>${t("صورة الرف|Shelf photo")}<input type="file" id="wallPhoto" accept="image/*"></label><select id="pinBook">${books.map((b, i) => `<option value="${i}">${esc(b.title)} · ${copyCode(b).slice(-5)}</option>`).join("")}</select><div class="wall"></div><p id="neighbors"></p><div id="ordered"></div>`;
      const wall = editor.querySelector(".wall"),
        sel = editor.querySelector("select");
      editor.querySelector("input").onchange = async (e) => {
        const f = e.target.files[0];
        if (!f) return;
        if (
          model.photo &&
          !confirm(
            t(
              "استبدال الصورة وإعادة تعيين مواضعها؟|Replace photo and reset positions?",
            ),
          )
        )
          return;
        try {
          const bmp = await createImageBitmap(f);
          const photo = snapshot(bmp, 1800).toDataURL("image/jpeg", 0.82);
          bmp.close();
          await write(id, { photo }, "shelfPhotos", "shelfPins");
          await draw();
        } catch {
          fail();
        }
      };
      if (!model.photo || model.base !== model.photoRev) {
        const ordered = books
          .filter((b) => model.points[b.syncId])
          .sort((a, b) => model.points[a.syncId].x - model.points[b.syncId].x);
        if (ordered.length) {
          editor.querySelector("#neighbors").textContent = t(
            "ترتيب المواضع من اليسار إلى اليمين. فعّل مزامنة الصورة المطابقة لعرض العلامات.|Left-to-right positions. Sync the matching photo to see pins.",
          );
          list(editor.querySelector("#ordered"), ordered);
        }
        if (!model.photo) return;
        model.points = {};
      }
      const img = new Image();
      img.src = model.photo;
      wall.append(img);
      const align = document.createElement("button");
      const video = document.createElement("video");
      video.muted = true;
      video.playsInline = true;
      const caption = t(
        "مطابقة يدوية بالكاميرا · حاذِ الرف مع الصورة|Live guide · align shelf with photo",
      );
      align.textContent = caption;
      wall.after(align);
      align.onclick = async () => {
        if (stream) {
          shut();
          video.remove();
          align.textContent = caption;
          return;
        }
        align.disabled = true;
        try {
          const next = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: "environment" } },
            audio: false,
          });
          if (!align.isConnected || !$("dialog").open) {
            next.getTracks().forEach((track) => track.stop());
            return;
          }
          stream = next;
          video.srcObject = stream;
          wall.append(video);
          await video.play();
          align.textContent = t("إيقاف الكاميرا|Stop camera");
        } catch {
          shut();
          video.remove();
          align.textContent = t(
            "تعذّر تشغيل الكاميرا · إعادة المحاولة|Camera unavailable · Retry",
          );
        } finally {
          align.disabled = false;
        }
      };

      const sorted = books
        .filter((b) => model.points[b.syncId])
        .sort((a, b) => model.points[b.syncId].x - model.points[a.syncId].x);
      function neighbors() {
        const i = sorted.indexOf(books[sel.value]);
        editor.querySelector("#neighbors").textContent =
          i < 0
            ? t("المس موضع النسخة|Tap the copy position")
            : t("يمينًا|Right") +
              " · " +
              (sorted[i + 1]?.title || "—") +
              " / " +
              t("يسارًا|Left") +
              " · " +
              (sorted[i - 1]?.title || "—");
        wall
          .querySelectorAll("button")
          .forEach((btn) =>
            btn.classList.toggle(
              "chosen",
              btn.dataset.copy === books[sel.value].syncId,
            ),
          );
      }
      for (const [i, b] of sorted.entries()) {
        const pos = model.points[b.syncId],
          pin = document.createElement("button");
        pin.textContent = i + 1;
        pin.title = b.title;
        pin.dataset.copy = b.syncId;
        pin.style.left = pos.x + "%";
        pin.style.top = pos.y + "%";
        pin.onclick = () => {
          sel.value = books.indexOf(b);
          neighbors();
        };
        wall.append(pin);
      }
      img.onclick = async (e) => {
        if (stream) return;
        const rect = img.getBoundingClientRect(),
          index = sel.value;
        model.points[books[index].syncId] = {
          x: ((e.clientX - rect.left) * 100) / rect.width,
          y: ((e.clientY - rect.top) * 100) / rect.height,
        };
        try {
          const pin = books[index].syncId;
          await write(
            id,
            { pin, base: model.photoRev, pos: model.points[pin] },
            "shelfPins",
          );
          await draw();
          if (pick.value === name) {
            editor.querySelector("select").value = index;
            editor.querySelector("select").onchange();
          }
        } catch {
          fail();
        }
      };
      sel.onchange = neighbors;
      neighbors();
      list(editor.querySelector("#ordered"), sorted);
      const remove = document.createElement("button");
      remove.textContent = t("إزالة صورة الرف|Remove shelf photo");
      remove.onclick = async () => {
        if (confirm(remove.textContent + "؟")) {
          await write(id, { photo: null }, "shelfPhotos", "shelfPins");
          await draw();
        }
      };
      editor.append(remove);
    }
    watch(editor, draw);
    pick.onchange = () => draw().catch(fail);
    draw().catch(fail);
  }
  function librarian() {
    panel(
      "اسأل أمين المكتبة|Ask the librarian",
      `<p>${t("بحث محلي في كل المكتبات. اجمع بين حالة القراءة والسنة وكلمات تصف الكتاب أو غلافه.|Search all libraries locally. Combine reading status, year and words describing the book or cover.")}</p>
    <input type="search" id="ask" placeholder="${t("مثال · كتب غير مقروءة عن عمان|Example · unread books about Oman")}">
    <div id="prompts"></div>
    <details class="deepOptions"><summary>${t("تحليل المعنى بالذكاء الاصطناعي|AI semantic analysis")}</summary>
    <p>${t("يعمل النموذج على جهازك. عند التشغيل الأول تُنزّل ملفات نموذج متعدد اللغات من Hugging Face ومحرّك التشغيل (نحو ١٥٠ ميغابايت). لا نرسل بيانات مكتبتك إلى النموذج عبر الإنترنت. قد يستغرق التحليل عدة دقائق.|Runs locally. First use downloads a multilingual model from Hugging Face and its runtime (about 150 MB). No library data is sent to the model provider. Analysis may take several minutes.")}</p>
    <button id="deep"></button><small id="thinking" role="status"></small></details><button id="saveQuery">${t("حفظ كرف ذكي|Save smart shelf")}</button><small>${local("smart")}</small><div id="smart"></div><p id="answer"></p><div id="hits"></div>`,
    );
    const q = $("#ask"),
      hits = $("#hits"),
      answer = $("#answer"),
      stored = $("#smart");
    const deep = $("#deep"),
      progress = $("#thinking");
    let worker,
      busy = false,
      debounce;
    function cancel() {
      worker?.terminate();
      worker = null;
      busy = false;
      progress.textContent = "";
      deep.textContent = t("تحليل دلالي على الجهاز|Analyze meaning locally");
    }
    $("dialog").addEventListener(
      "close",
      () => {
        clearTimeout(debounce);
        cancel();
      },
      { once: true },
    );
    function pairs(pool, vectors) {
      const result = compare(pool, vectors, q.value);
      hits.replaceChildren();
      answer.textContent =
        t("المقتنيات بالعربية|Arabic titles") +
        " " +
        result.ar +
        t(" · بالإنجليزية | · English titles ") +
        result.en +
        ". " +
        (!result.en || !result.ar
          ? t("تحقق من حقل اللغة في المقتنيات.|Check book language fields.")
          : !result.pairs.length
            ? t(
                "لم أجد دليلًا كافيًا للربط. أضف تصنيفًا أو فهرسًا، أو جرّب التحليل الدلالي.|Insufficient evidence. Add classification or contents, or try semantic analysis.",
              )
            : t(
                "أقترح مقارنة الأزواج التالية حسب الموضوع. التشابه لا يثبت أنها ترجمات. أعرض حتى نتيجتين لكل عنوان إنجليزي.|These pairs share subject matter. They may not be translations. Up to two matches per English title.",
              ) +
              " (" +
              result.pairs.length +
              ")");
      if (result.leading.length) {
        const summary = document.createElement("p");
        summary.textContent =
          t(
            "أبرز الموضوعات المشتركة وعدد الأزواج · |Shared topics by pair count · ",
          ) +
          result.leading
            .map(([topic, n]) => t(topic) + " (" + n + ")")
            .join(" · ");
        hits.append(summary);
      }
      let offset = 0;
      function more() {
        for (const pair of result.pairs.slice(offset, offset + 12)) {
          const el = document.createElement("section");
          el.className = "bookPair";
          const reasons = [
            pair.sameWork ? t("عنوان موحّد|Uniform title") : "",
            pair.code,
            ...pair.shared.slice(0, 4).map(t),
            pair.sim >= 0.56
              ? t(
                  "تقارب دلالي في العنوان أو الفهرس|Semantic similarity in title or contents",
                )
              : "",
          ].filter(Boolean);
          const why = document.createElement("p");
          why.textContent = t("سبب الربط · |Evidence · ") + reasons.join(" · ");
          const group = document.createElement("div");
          list(group, [pair.en, pair.ar]);
          el.append(group, why);
          hits.append(el);
        }
        offset += 12;
        if (offset < result.pairs.length) {
          const button = document.createElement("button");
          button.textContent = t("مزيد من المقارنات|More pairs");
          button.onclick = () => {
            button.remove();
            more();
          };
          hits.append(button);
        }
      }
      more();
    }
    cancel();
    deep.onclick = () => {
      if (busy) {
        cancel();
        return;
      }
      if (!q.value.trim())
        q.value = t(
          "قارن الكتب العربية والإنجليزية حسب الموضوع|Compare Arabic and English books by topic",
        );
      const pool = rows().slice(),
        question = q.value,
        matching = compareIntent(question);
      if (!pool.length) {
        progress.textContent = t("أضف مقتنيات أولًا|Add items first");
        return;
      }
      clearTimeout(debounce);
      const failed = () => {
        cancel();
        run();
        progress.textContent = t(
          "تعذّر تحميل النموذج أو تشغيله. أعرض نتائج البحث الأساسي.|Model unavailable. Showing basic results.",
        );
      };
      try {
        worker ||= new Worker(new URL("./meaning.worker.js", import.meta.url), {
          type: "module",
        });
        busy = true;
        deep.textContent = t("إلغاء التحليل|Cancel analysis");
        progress.textContent = t("تهيئة النموذج…|Preparing model…");
        worker.onerror = failed;
        worker.onmessage = ({ data }) => {
          if (data.failed) return failed();
          if (data.loading !== undefined) {
            progress.textContent =
              t("تنزيل ملفات النموذج · |Downloading model · ") +
              data.loading +
              "%";
            return;
          }
          if (!data.vectors) {
            progress.textContent =
              t("تحليل الكتب · |Analyzing books · ") +
              data.ready +
              " / " +
              data.total;
            return;
          }
          busy = false;
          deep.textContent = t(
            "تحليل دلالي على الجهاز|Analyze meaning locally",
          );
          progress.textContent = t(
            "اكتمل التحليل محليًا|Local analysis complete",
          );
          if (matching) pairs(pool, data.vectors);
          else {
            const query = data.vectors.pop();
            const sorted = pool
              .map((book, i) => ({
                book,
                score: similarity(data.vectors[i], query),
              }))
              .filter((x) => x.score >= 0.34)
              .sort((a, b) => b.score - a.score);
            answer.textContent =
              t(
                "الأقرب لمعنى السؤال وفق العناوين والفهارس · |Closest by title and contents · ",
              ) + sorted.length;
            list(
              hits,
              sorted.map((x) => x.book),
            );
          }
        };
        const texts = pool.map(description);
        if (!matching) texts.push(question.slice(0, 420));
        worker.postMessage({ texts });
      } catch {
        failed();
      }
    };
    function run() {
      clearTimeout(debounce);
      if (busy) cancel();
      progress.textContent = "";

      let text = " " + key(q.value) + " ";
      hits.replaceChildren();
      answer.textContent = "";
      if (!text.trim()) return;
      if (compareIntent(text)) {
        pairs(rows());
        return;
      }
      const filters = [];
      const rules = [
        [
          / (غير مقروءة?|لم اقراها|لم اقراه|unread) /,
          (b) => !b.status || b.status === "0",
        ],
        [/ (قيد القراءة|reading) /, (b) => b.status === "1"],
        [/ (مقروءة?|قراتها|read) /, (b) => b.status === "2"],
        [/ (معارة?|on loan) /, (b) => b.transfer?.mode === "loan"],
        [/ (هدايا|هدية|gifts?) /, (b) => b.acquisition === "2"],
        [/ (بلا موقع|unplaced) /, (b) => !b.location],
        [/ (بلا غلاف|without cover) /, (b) => !b.cover],
        [/ (مجلات|magazines) /, (b) => b.type === "1"],
        [/ (مراجع|references) /, (b) => b.type === "2"],
        [/ (كتب|books) /, (b) => !b.type || b.type === "0"],
      ];
      for (const [pattern, test] of rules)
        if (pattern.test(text)) {
          filters.push(test);
          text = text.replace(pattern, " ");
        }
      text = text.replace(
        / (اشتريتها|اقتنيتها|acquired) (?:في |عام |in )?([0-9]{4}) /,
        (_, word, year) => {
          filters.push(
            (b) =>
              norm(b.purchase).includes(year) &&
              (word !== "اشتريتها" || b.acquisition === "1"),
          );
          return " ";
        },
      );
      const tokens = text
        .trim()
        .split(/ +/)
        .filter(
          (x) =>
            ![
              "عن",
              "في",
              "اين",
              "ابحث",
              "كتاب",
              "غلافه",
              "لدي",
              "about",
              "where",
              "is",
              "the",
              "book",
              "in",
            ].includes(x),
        );
      const found = rows().filter((b) => {
        if (!filters.every((f) => f(b))) return false;
        const hay = key(
          [
            b.title,
            b.author,
            b.authority,
            b.work,
            b.visual,
            b.series,
            b.contents,
            b.notes,
            b.publisher,
            b.year,
            b.purchase,
            b.isbn,
            b.translator,
            b.contributors,
            b.temporary,
            location(b),
          ].join(" "),
        );
        return tokens.every((word) => hay.includes(word));
      });
      answer.textContent = t("عدد النتائج|Matches") + " · " + found.length;
      list(hits, found);
    }
    q.oninput = () => {
      clearTimeout(debounce);
      if (busy) cancel();
      if (compareIntent(q.value)) debounce = setTimeout(run, 300);
      else run();
    };
    q.onkeydown = (e) => {
      if (e.key === "Enter") run();
    };
    for (const example of [
      "قارن الكتب العربية والإنجليزية حسب الموضوع|Compare Arabic and English books by topic",
      "كتب غير مقروءة|Unread books",
      "هدايا|Gifts",
      "بلا موقع|Unplaced",
      "مجلات بلا غلاف|Magazines without cover",
      "اقتنيتها في 2024|Acquired in 2024",
    ]) {
      const btn = document.createElement("button");
      btn.textContent = t(example);
      btn.onclick = () => {
        q.value = t(example);
        run();
      };
      $("#prompts").append(btn);
    }
    async function draw() {
      const queries = await db.desk.where("id").startsWith("query:").toArray();
      stored.replaceChildren();
      for (const item of queries) {
        if (item.deleted) continue;
        const div = document.createElement("div"),
          btn = document.createElement("button"),
          remove = document.createElement("button");
        btn.textContent = item.text;
        btn.onclick = () => {
          q.value = item.text;
          run();
        };
        remove.textContent = t("إزالة|Remove");
        remove.onclick = () =>
          write(item.id, { deleted: true }, "smart").then(draw).catch(fail);
        div.append(btn, remove);
        stored.append(div);
      }
    }
    $("#saveQuery").onclick = () => {
      if (key(q.value))
        write("query:" + key(q.value), { text: q.value.trim() }, "smart")
          .then(draw)
          .catch(fail);
    };
    watch(stored, draw);
    return draw();
  }
  function loanPanel() {
    const active = rows()
      .filter((b) => b.transfer?.mode === "loan")
      .sort((a, b) =>
        (a.transfer.due || "~").localeCompare(b.transfer.due || "~"),
      );
    panel(
      "الإعارات بين المكتبات|Interlibrary loans",
      `<p>${t("جميع المكتبات · اختر كتابًا لتعديل موعده أو إرجاعه.|All libraries · Select a book to change its due date or return it.")}</p>
       <div id="dueFilters"></div><div id="dueBooks" aria-live="polite"></div>`,
    );
    const filters = $("#dueFilters");
    for (const [state, label] of Object.entries({
      all: "الكل|All",
      ...dueLabels,
    })) {
      const group =
        state === "all" ? active : active.filter((b) => dueState(b) === state);
      if (!group.length && state !== "all") continue;
      const btn = document.createElement("button");
      btn.dataset.due = state;
      btn.textContent = t(label) + " · " + countText(group.length);
      filters.append(btn);
      btn.onclick = () => {
        for (const child of filters.children)
          child.setAttribute("aria-pressed", String(child === btn));
        list(
          $("#dueBooks"),
          group,
          openCopy,
          (b) =>
            dueText(b, t) +
            " · " +
            t("يُعاد إلى |Return to ") +
            [libraryLabel(b.transfer.home), b.transfer.shelf]
              .filter(Boolean)
              .join(" · "),
        );
      };
    }
    filters.firstChild.click();
    if (active.some((b) => validDue(b.transfer.due))) {
      action(
        "loanCalendar",
        "تنزيل كل مواعيد الإرجاع للتقويم|Download all due dates for calendar",
        () => {
          const link = document.createElement("a");
          link.href = URL.createObjectURL(
            new Blob([calendar(active, t, libraryLabel)], {
              type: "text/calendar;charset=utf-8",
            }),
          );
          link.download = "RIWAQ-loans.ics";
          link.click();
          setTimeout(() => URL.revokeObjectURL(link.href), 30000);
        },
      );
      $(".studio").insertAdjacentHTML(
        "beforeend",
        `<small>${t("استورد الملف في تقويمك للتذكير قبل الموعد بيوم. المواعيد المستوردة لا تتحدّث تلقائيًا.|Import into your calendar for a reminder the day before. Imported dates do not update automatically.")}</small>`,
      );
    }
    action("backToTools", "العودة للمزيد|Back to More", menu);
  }
  const health = (localPoints = false) =>
    healthCenter({
      localPoints,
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
    });
  function menu() {
    panel(
      "المزيد|More",
      `<p>${t("المكتبة الحالية|Current library")} · ${esc(libraryLabel(currentLibrary()))} · ${countText(current().length)}</p>`,
    );
    action(
      "librarian",
      "اسأل أمين المكتبة · رفوف ذكية|Ask the librarian · Smart shelves",
      librarian,
    );
    action("roadmaps", "مسارات القراءة|Reading roadmaps", () => roadmaps({ panel, t, current, openCopy, library: currentLibrary(), label: libraryLabel(currentLibrary()), menu, fail }));
    action("collectionValue", "قيمة المقتنيات|Collection value", () =>
      valuePanel({ panel, t, esc, rows, openCopy, menu, fail }),
    );
    action("loanPanel", "الإعارات بين المكتبات|Interlibrary loans", loanPanel);
    action("homeRacks","رفوف المنزل|Home shelves",()=>{
      const id=currentLibrary();
      homeShelves({id,library:libraryLabel(id),rows:current().slice(),panel,t,openCopy,batch,inventory,eye,fail,menu,active:()=>currentLibrary()===id&&$("dialog").open});
    });
    action("inventory", "جرد الرفوف|Shelf inventory", inventory);
    action("mapShelf", "ذاكرة الرف بالصور|Shelf memory", mapShelf);
    action("bulk", "تعديل جماعي لنتائج العرض|Bulk edit results", bulk);
    action("codes", "طباعة باركود النتائج|Print copy labels", labels);
    action(
      "health",
      "سلامة البيانات وجودة الفهرسة|Data safety & catalog quality",
      () => health(),
    );
    action("journal", "السجل والمحذوفات|History and trash", history);
    action(
      "backup",
      "تصدير مقتنيات المكتبة الحالية مع التاريخ|Dated export of current library items",
      () =>
        save(
          current(),
          "json",
          t,
          undefined,
          "eLibrary-" + new Date().toISOString().replace(/:/g, "-"),
        ),
    );
    action("maintain", "صيانة المكتبة|Maintenance", () => {
      $("dialog").close();
      if ($("#enrichment").hidden) $("#everywhere").click();
      if ($("#maintenance")?.getAttribute("aria-expanded") === "false")
        $("#maintenance").click();
      $("#enrichment").scrollIntoView();
    });
    action("preferences", "التضبيطات والمزامنة|Settings and sync", () =>
      $("#settings").click(),
    );
  }
  return {
    bind,
    menu,
    discover,
    librarian,
    health,
    fair: () => fair().catch(fail),
  };
}
