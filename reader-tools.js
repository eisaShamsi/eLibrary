import { bookLibrary } from "./title.js";
import { pdfText } from "./passages.js";
import { marks, insert, remove } from "./reading-marks.js";
import { clock } from "./reading-life.js";
import "./reader-tools.css";
export function tools(dialog, b, t, doc, sections, current, go, limited) {
  const bar = document.createElement("div");
  bar.className = "readTools";
  const stage = dialog.querySelector(".readingPage");
  stage.before(bar);
  let scale = 100;
  function button(host, label, id, action) {
    const el = document.createElement("button");
    el.type = "button";
    el.textContent = label;
    if (id) el.id = id;
    el.onclick = action;
    host.append(el);
    return el;
  }
  function zoom(step) {
    scale = Math.max(75, Math.min(250, scale + step));
    stage.style.setProperty("--zoom", scale + "%");
    level.textContent = scale + "%";
  }
  button(bar, "−", "zoomOut", () => zoom(-25));
  const level = button(bar, "100%", "zoomReset", () => zoom(100 - scale));
  button(bar, "+", "zoomIn", () => zoom(25));
  for (const btn of bar.children)
    btn.setAttribute("aria-label", t("تكبير|Zoom") + " " + btn.textContent);
  if (limited) return;
  const time = document.createElement("bdi");
  time.id = "readClock";
  bar.append(time);
  const fail = () =>
    (dialog.querySelector("small").textContent = t("تعذّر الحفظ|Save failed"));
  const toggle = clock(dialog, bookLibrary(b), b.digital.hash, time, fail);
  const pause = button(bar, t("إيقاف مؤقت|Pause"), "readPause", () => {
    pause.textContent = t(toggle() ? "متابعة|Resume" : "إيقاف مؤقت|Pause");
  });
  const drawer = document.createElement("section");
  drawer.id = "readDrawer";
  drawer.hidden = true;
  stage.before(drawer);
  const state = document.createElement("div");
  state.setAttribute("role", "status");
  const text = document.createElement("p");
  text.id = "markText";
  text.dir = "auto";
  text.tabIndex = 0;
  const note = document.createElement("textarea");
  note.dir = "auto";
  note.maxLength = 3000;
  note.rows = 2;
  note.placeholder = t("ملاحظات|Notes");
  note.setAttribute("aria-label", note.placeholder);
  const list = document.createElement("div");
  list.id = "markList";
  const controls = document.createElement("div");
  controls.className = "readTools";
  drawer.append(state, text, note, controls, list);
  let selection,
    version = 0,
    page,
    raw = "",
    rows = [];
  const pageLabel = t("الصفحة|Page");
  function paint() {
    let end = 0;
    text.replaceChildren();
    for (const r of rows
      .filter((r) => r.page === page && r.quote)
      .sort((a, b) => a.start - b.start)) {
      if (
        r.start < end ||
        raw.slice(r.start, r.start + r.quote.length) !== r.quote
      )
        continue;
      const mark = document.createElement("mark");
      mark.textContent = r.quote;
      text.append(raw.slice(end, r.start), mark);
      end = r.start + r.quote.length;
    }
    text.append(raw.slice(end));
  }
  const highlight = button(
    controls,
    t("تظليل وتعليق|Highlight and annotate"),
    "keepMark",
    () => save(false),
  );
  const bookmark = button(
    controls,
    t("إشارة مرجعية|Bookmark"),
    "keepPlace",
    () => save(true),
  );
  function capture() {
    const s = window.getSelection();
    if (
      drawer.hidden ||
      !s?.rangeCount ||
      s.isCollapsed ||
      !text.contains(s.anchorNode) ||
      !text.contains(s.focusNode)
    )
      return;
    const range = s.getRangeAt(0),
      before = document.createRange();
    before.selectNodeContents(text);
    before.setEnd(range.startContainer, range.startOffset);
    const start = before.toString().length,
      quote = range.toString();
    if (quote.trim() && raw.slice(start, start + quote.length) === quote) {
      selection = { start, quote };
      highlight.disabled = false;
    }
  }
  document.addEventListener("selectionchange", capture);
  dialog.addEventListener(
    "close",
    () => {
      version++;
      document.removeEventListener("selectionchange", capture);
    },
    { once: true },
  );
  const drafts = new Map();
  note.oninput = () => drafts.set(page, note.value);
  async function save(place) {
    if (page !== current() || (!place && !selection)) return;
    const entry = {
      page,
      note: note.value,
      ...(place ? { start: 0, quote: "" } : selection),
    };
    if (
      rows.some(
        (r) =>
          r.page === page &&
          r.start === entry.start &&
          r.quote === entry.quote &&
          r.note === entry.note,
      )
    )
      return;
    const token = version;
    bookmark.disabled = highlight.disabled = true;
    try {
      await insert(b, entry);
      if (drafts.get(entry.page) === entry.note) drafts.delete(entry.page);
      if (token === version) await refresh();
    } catch {
      fail();
      bookmark.disabled = false;
      highlight.disabled = !selection;
    }
  }
  async function refresh() {
    if (drawer.hidden) return;
    const token = ++version;
    page = current();
    raw = "";
    selection = null;
    note.value = drafts.get(page) || "";
    text.replaceChildren();
    list.replaceChildren();
    bookmark.disabled = highlight.disabled = true;
    state.textContent = "…";
    try {
      const [body, records] = await Promise.all([
        doc ? pdfText(doc, page).catch(() => "") : sections[page - 1],
        marks(b),
      ]);
      if (token !== version || !dialog.open) return;
      rows = records;
      raw = body;
      paint();
      bookmark.disabled = false;
      state.textContent =
        pageLabel +
        " " +
        page +
        " · " +
        (raw.trim()
          ? t("حدّد نصًا|Select text")
          : t("صفحات بلا نص متاح|Pages without accessible text"));
      for (const r of rows) {
        const line = document.createElement("div");
        const jump = button(
          line,
          [pageLabel + " " + r.page, r.quote, r.note]
            .filter(Boolean)
            .join(" · "),
          "",
          () => {
            if (r.page !== page) go(r.page);
            else {
              text.focus();
              [...text.querySelectorAll("mark")]
                .find((m) => m.textContent === r.quote)
                ?.scrollIntoView({ block: "nearest" });
            }
          },
        );
        jump.dir = "auto";
        button(line, t("حذف|Delete"), "", async () => {
          if (!confirm(t("حذف|Delete") + "?")) return;
          try {
            await remove(r.id);
            await refresh();
          } catch {
            fail();
          }
        });
        list.append(line);
      }
    } catch {
      state.textContent = t("غير متاح|Unavailable");
    }
  }
  const show = button(
    bar,
    t("التظليل والإشارات|Highlights and bookmarks"),
    "readerNotes",
    () => {
      drawer.hidden = !drawer.hidden;
      show.setAttribute("aria-expanded", String(!drawer.hidden));
      if (!drawer.hidden) refresh();
    },
  );
  show.setAttribute("aria-expanded", "false");
  return refresh;
}
