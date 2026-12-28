import { shelfPictures } from "./shelf-photo.js";
import { catalogKey, westernDigits } from "./script-search.js";
import { isbnOf, bibliography } from "./shelf-catalog.js";
import {
  capacity,
  defaults,
  bounds,
  dimensions,
  cabinetKey,
  loadTwin,
  addTwin,
  encodeTwin,
  decodeTwin,
  syncTwin,
} from "./twin-store.js";

function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}
const palettes = [
  "#174e4b",
  "#783644",
  "#294360",
  "#825120",
  "#423763",
  "#325937",
];
function bookButton(book, i, cover) {
  const button = el("button", null, "tBook");
  button.type = "button";
  button.title = book.title;
  button.setAttribute("aria-label", book.title);
  button.style.setProperty("--cloth", palettes[i % palettes.length]);
  if (cover) {
    const img = el("img");
    img.alt = book.title;
    img.src = cover;
    img.loading = "lazy";
    button.append(img);
  } else {
    const span = el("bdi", book.title);
    button.append(span);
  }
  return button;
}
function localCovers(books) {
  const index = new Map();
  for (const book of books) {
    const id = isbnOf(book.isbn),
      name = catalogKey(book.title);
    for (const k of [id && "i" + id, name && "t" + name].filter(Boolean)) {
      index.set(k, index.has(k) ? null : book);
    }
  }
  const cache = new WeakMap();
  return (book) => {
    const id = isbnOf(book.isbn),
      found = index.get(id ? "i" + id : "t" + catalogKey(book.title));
    if (!found) return;
    if (!cache.has(found)) cache.set(found, bibliography(found).cover);
    return cache.get(found);
  };
}
export function twin({
  host,
  t,
  db,
  library,
  parts,
  signal,
  run,
  current,
  books,
}) {
  const title = t("التوأم الرقمي|Digital twin");
  const specs = {
    width: t("عرض الرف الداخلي|Usable shelf width"),
    height: t("الارتفاع|Height"),
    depth: t("العمق|Depth"),
    count: t("عدد الرفوف|Shelf count"),
    thickness: t("متوسط سُمك الكتاب|Average book thickness"),
  };
  const get = (id) => host.querySelector("#" + id);
  const protect = t("النسخ الاحتياطية والاستعادة|Backups & restore");
  host.innerHTML = `<button type="button" id="openTwin" aria-expanded="false" aria-controls="tView">${title}</button>
 <section id="tView" hidden>
 <div class="pair"><button id="tConfigure">${t("الخزانة|Cabinet")} ⚙</button><button id="tProtect">${protect}</button></div>
 <section id="tSettings" hidden><b id="tName" dir="auto"></b><div class="tDimensions"></div><button id="tSave">${t("حفظ الآن|Save now")}</button></section>
 <section id="tBackup" hidden>
 <small>${t("المكتبة الحالية|Current library")} · ${t("احفظها في مكان آمن. لا يمكن استعادتها.|Keep it safe. A lost password cannot be recovered.")}</small>
 <label>${t("كلمة مرور النسخة · 10 أحرف على الأقل|Backup password · 10 or more characters")}<input type="password" id="tPass" autocomplete="new-password"></label>
 <label>${t("أعد كتابة كلمة المرور|Repeat password")}<input type="password" id="tRepeat" autocomplete="new-password"></label>
 <button id="tExport">${t("تنزيل النسخة المشفّرة|Download encrypted backup")}</button>
 <label>${t("ملف النسخة الاحتياطية|Backup file")}<input type="file" id="tFile" accept=".riwaq"></label><button id="tRestore">${t("استعادة|Restore")}</button>
 <small>${t("دمج مشفّر للجرد فقط. قد تعود الجلسات المحذوفة محليًا.|Encrypted inventory merge only. Locally deleted sessions may return.")}</small>
 <button id="tSync">${t("مزامنة الآن|Sync now")}</button>
 </section>
 <small role="status" id="tStatus"></small>
 <label>${t("بحث|Search")}<input id="tQuery" type="search" dir="auto"></label>
 <label><input type="checkbox" id="tCovers"> ${t("الأغلفة|Covers")}</label>
 <details id="tMap"><summary>${t("خريطة الرفوف|Shelf map")}</summary>
 <label>${t("سُمك الكتاب|Book thickness")} (mm)<input id="tNeed" type="number" min="1" max="1000" step="1" placeholder="25"></label>
 <div id="tJumps"></div></details>
 <div id="tCases"></div></section>`;
  let cover;
  const inputs = {};
  for (const k of Object.keys(specs)) {
    const unit = k === "count" ? "" : k === "thickness" ? " · mm" : " · cm";
    const label = el("label", specs[k] + unit);
    const field = (inputs[k] = el("input"));
    field.id = "t-" + k;
    field.type = "text";
    field.inputMode = "numeric";
    field.maxLength = 4;
    const [min, max] = bounds[k];
    field.placeholder = min + "–" + max;
    label.append(field);
    host.querySelector(".tDimensions").append(label);
  }
  let cabinets = new Map(),
    shelves = [],
    busy = false;
  const settings = get("tSettings"),
    view = get("tView"),
    backup = get("tBackup"),
    msg = get("tStatus"),
    cases = get("tCases");
  const pass = get("tPass"),
    repeat = get("tRepeat"),
    file = get("tFile");
  const clear = () => {
    pass.value = repeat.value = file.value = "";
  };
  signal.addEventListener("abort", clear, { once: true });
  function setup() {
    const selected = parts().slice(0, 2),
      config = cabinets.get(cabinetKey(selected)) || defaults;
    get("tName").textContent =
      selected.filter(Boolean).join(" · ") || t("الخزانة|Cabinet");
    for (const k in inputs) inputs[k].value = config[k];
  }
  function draw() {
    if (view.hidden) return;
    cases.replaceChildren();
    const jumps = get("tJumps"),
      need = get("tNeed");
    jumps.replaceChildren();
    need.oninput = () => {
      for (const level of cases.querySelectorAll(".tLevel")) level.plan?.();
    };
    const groups = new Map();
    for (const [k, c] of cabinets)
      groups.set(k, { config: c, rows: [], parts: c.parts });
    for (const shelf of shelves) {
      const k = cabinetKey(shelf.parts);
      if (!groups.has(k))
        groups.set(k, { parts: shelf.parts.slice(0, 2), rows: [] });
      groups.get(k).rows.push(shelf);
    }
    cover ??= localCovers(books);
    const q = catalogKey(get("tQuery").value),
      covers = get("tCovers").checked;
    const hit = (b) =>
      q && [b.title, b.author, b.isbn].some((x) => catalogKey(x).includes(q));
    for (const group of groups.values()) {
      const { config, rows } = group;
      const cabinet = el("section", null, "tCabinet");
      const name = el(
        "strong",
        group.parts.filter(Boolean).join(" · ") || t("رف|Shelf"),
      );
      name.dir = "auto";
      cabinet.append(name);
      if (config) {
        cabinet.append(
          el(
            "small",
            [config.width, config.height, config.depth].join(" × ") +
              " cm · " +
              config.thickness +
              " mm",
          ),
        );
        cabinet.lastElementChild.dir = "ltr";
        const names = new Set(rows.map((r) => westernDigits(r.parts[2])));
        for (let n = 1; rows.length < config.count; n++)
          if (!names.has(String(n)))
            rows.push({ parts: [...group.parts, String(n)] });
      }
      rows.sort((a, b) =>
        westernDigits(a.parts[2]).localeCompare(
          westernDigits(b.parts[2]),
          undefined,
          { numeric: true },
        ),
      );
      for (const shelf of rows) {
        const { books } = shelf;
        if (q && !books?.some(hit)) continue;
        const level = el("div", null, "tLevel"),
          label = el("div", null, "tLabel");
        label.append(el("bdi", t("رف|Shelf") + " " + shelf.parts[2]));
        if (books) {
          label.append(el("span", t("المقتنيات|Items") + " " + books.length));
          if (config) {
            const { free, overflow, remaining } = capacity(
              config,
              books.length,
            );
            const remainingLabel = el(
              "span",
              "≈ " + t("المساحة المتبقية|Free space") + " ",
            );
            const amount = el(
              "bdi",
              remaining / 10 + " cm · +" + free + (overflow ? " ⚠" : ""),
            );
            amount.dir = "ltr";
            remainingLabel.className = "tCapacity";
            remainingLabel.append(amount);
            label.append(remainingLabel);
          }
        } else label.append(el("small", t("لم يُرصد|Not observed")));
        level.append(label);
        const rail = el("div", null, "tRail");
        if (config)
          rail.style.setProperty(
            "--spine",
            Math.max(36, Math.min(64, config.thickness * 1.6)) + "px",
          );
        if (books) {
          const picked = el("output", null, "tPicked");
          let first,
            chosen = null;
          books.forEach((book, i) => {
            const b = bookButton(book, i, covers && cover(book));
            if (hit(book)) {
              b.classList.add("tHit");
              first ??= b;
            }
            b.onclick = () => {
              cases.querySelector(".liveLocator button")?.click();
              chosen = i;
              level.refreshPhoto?.();
              for (const btn of rail.children)
                btn.classList.toggle("tChosen", btn === b);
              picked.textContent = [book.title, book.author, book.isbn]
                .filter(Boolean)
                .join(" · ");
              picked.dir = "auto";
            };
            rail.append(b);
          });
          if (first) {
            first.click();
            chosen = null;
            requestAnimationFrame(() => {
              if (rail.isConnected)
                rail.scrollLeft +=
                  first.getBoundingClientRect().left -
                  rail.getBoundingClientRect().left -
                  rail.clientWidth / 2 +
                  first.clientWidth / 2;
            });
          }
          level.append(rail, picked);
          shelfPictures({
            db,
            shelf,
            level,
            rail,
            t,
            signal,
            hit,
            config,
            selected: () => chosen,
          });
        } else level.append(rail);
        const jump = el(
          "button",
          [...shelf.parts.slice(0, 2), t("رف|Shelf") + " " + shelf.parts[2]]
            .filter(Boolean)
            .join(" › "),
        );
        jump.type = "button";
        jump.onclick = () => {
          level.tabIndex = -1;
          level.focus({ preventScroll: true });
          level.scrollIntoView({ block: "center" });
        };
        jumps.append(jump);
        level.jump = jump;
        level.need = need;
        cabinet.append(level);
      }
      if (cabinet.querySelector(".tLevel")) cases.append(cabinet);
    }
    if (!cases.children.length)
      cases.append(el("small", t("لا توجد نتائج|No results")));
  }
  get("openTwin").onclick = (e) => {
    view.hidden = !view.hidden;
    e.currentTarget.setAttribute("aria-expanded", String(!view.hidden));
    clear();
    draw();
  };
  get("tConfigure").onclick = () => {
    settings.hidden = !settings.hidden;
    backup.hidden = true;
    clear();
    setup();
  };
  get("tProtect").onclick = () => {
    backup.hidden = !backup.hidden;
    settings.hidden = true;
    clear();
  };
  get("tQuery").oninput = get("tCovers").onchange = draw;
  get("tSave").onclick = () => {
    const c = { parts: parts().slice(0, 2), time: Date.now() };
    for (const [k, input] of Object.entries(inputs)) {
      const v = westernDigits(input.value.trim()),
        [lo, hi] = bounds[k];
      if (!/^\d+$/.test(v) || Number(v) < lo || Number(v) > hi) {
        input.focus();
        msg.textContent = specs[k] + " · " + lo + "–" + hi;
        return;
      }
      c[k] = Number(v);
    }
    run(async () => {
      await db.cabinets.add({ ...dimensions(c), library });
      msg.textContent = t("حُفظت نسخة محلية|Local copy saved");
      settings.hidden = true;
    });
  };
  async function transfer(mode) {
    if (busy) return;
    const password = pass.value;
    if (password.length < 10 || password !== repeat.value) {
      msg.textContent =
        password.length < 10
          ? t(
              "كلمة مرور النسخة · 10 أحرف على الأقل|Backup password · 10 or more characters",
            )
          : t("كلمتا المرور مختلفتان|Passwords do not match");
      return;
    }
    const input = file.files[0],
      client = current?.();
    if (mode === "sync" && !client) {
      msg.textContent = t(
        "اربط حسابًا أو مجلدًا وفعّل مزامنة المقتنيات للوصول إلى الكتب عبر الأجهزة.|Connect an account or folder and enable item sync to access books across devices.",
      );
      return;
    }
    if (
      mode === "sync" &&
      !confirm(
        [get("tSync").textContent, client.path, client.user, title]
          .filter(Boolean)
          .join(" · "),
      )
    )
      return;
    clear();
    busy = true;
    msg.textContent = "…";
    const approve = (data) =>
      !signal.aborted &&
      confirm(
        [
          mode === "sync"
            ? get("tSync").textContent + "?"
            : t(
                "تأكيد استعادة المكتبة الحالية؟|Confirm restore of current library?",
              ),
          title,
          t("السجل|History") + " " + data.sessions.length,
          t("الخزانة|Cabinet") +
            " " +
            new Set(data.cabinets.map((c) => cabinetKey(c.parts))).size,
        ].join("\n"),
      );
    try {
      const snapshot = await loadTwin(db, library);
      if (mode === "export") {
        const blob = await encodeTwin(snapshot, password);
        signal.throwIfAborted();
        const a = el("a");
        a.download = "riwaq-inventory.riwaq";
        a.href = URL.createObjectURL(blob);
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
        msg.textContent = a.download;
      } else {
        const data =
          mode === "sync"
            ? await syncTwin({
                snapshot,
                password,
                client,
                current,
                signal,
                approve,
              })
            : await decodeTwin(input, password, library);
        if (!data || (mode === "restore" && !approve(data))) {
          msg.textContent = "";
          return;
        }
        await addTwin(db, library, data, signal);
        msg.textContent =
          mode === "sync"
            ? t("تمت المزامنة|Synced")
            : t("تم الاستيراد|Imported");
        await run(() => {});
      }
    } catch {
      msg.textContent = t(
        "تعذّر إكمال العملية. تحقق من كلمة المرور وسلامة الملف والمساحة المتاحة.|Operation failed. Check password, file integrity and free storage.",
      );
    } finally {
      busy = false;
    }
  }
  for (const mode of ["Export", "Restore", "Sync"])
    get("t" + mode).onclick = () => transfer(mode.toLowerCase());
  return {
    update(data, history) {
      shelves = history;
      cabinets = new Map(data.cabinets.map((c) => [cabinetKey(c.parts), c]));
      draw();
    },
    setup,
  };
}
