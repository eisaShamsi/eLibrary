import { stopGuide } from "./visual-guide.js";
import { boundsOf, preparePhoto } from "./shelf-photo.js";
import { spatial } from "./spatial.js";
import {
  states,
  clearReading,
  mergeReadings,
  inventory,
  inventoryPanel,
} from "./shelf-inventory.js";
import { liveShelf } from "./live-shelf.js";
import { shelfLayout, cropSpine } from "./spine-detection.js";
import { languagePicker, startOCR } from "./ocr-languages.js";
import { catalogKey } from "./script-search.js";

import { isbnOf, duplicationIndex, reviewBooks } from "./shelf-catalog.js";
import { editionPanel } from "./shelf-review.js";
export { reviewBooks };
const manualRows = (text) =>
  text
    .split(/\r?\n/)
    .map((line) => ({ title: line.trim() }))
    .filter((b) => b.title);
export function reviewTitles(text, existing, skip) {
  const { books, duplicates } = reviewBooks(manualRows(text), existing, skip);
  return { titles: books.map((b) => b.title), duplicates };
}

// Map each OCR box back to the unrotated canvas before comparing passes.
function bounds({ x0, y0, x1, y1 }, turn, w, h) {
  if (turn === 1) return [y0, h - x1, y1, h - x0];
  if (turn === -1) return [w - y1, x0, w - y0, x1];
  return [x0, y0, x1, y1];
}
function overlaps([a, b, c, d], [x, y, u, v]) {
  const area =
    Math.max(0, Math.min(c, u) - Math.max(a, x)) *
    Math.max(0, Math.min(d, v) - Math.max(b, y));
  return area > 0.6 * Math.min((c - a) * (d - b), (u - x) * (v - y));
}
// In a rotated shelf, neighboring rows can have opposite text polarities.
// Estimate each background from a narrow horizontal band, ignoring ink.
function spineContrast(ctx, w, h) {
  const image = ctx.getImageData(0, 0, w, h),
    pixels = image.data;
  const band = Math.max(2, Math.round(w / 220));
  for (let y = 0; y < h; y += band) {
    const samples = [];
    for (let x = 0; x < w; x += Math.max(1, Math.floor(w / 120))) {
      const i = 4 * (y * w + x);
      samples.push((pixels[i] * 3 + pixels[i + 1] * 6 + pixels[i + 2]) / 10);
    }
    const edges = [...samples.slice(0, 12), ...samples.slice(-12)].sort(
      (a, b) => a - b,
    );
    const bg = edges[Math.floor(edges.length / 2)];
    if (
      edges[Math.floor(edges.length * 0.75)] -
        edges[Math.floor(edges.length * 0.25)] >
      75
    )
      continue;
    for (let i = y * w * 4; i < Math.min(y + band, h) * w * 4; i += 4) {
      const gray = (pixels[i] * 3 + pixels[i + 1] * 6 + pixels[i + 2]) / 10;
      const contrast = bg < 128 ? gray - bg : bg - gray;
      pixels[i] =
        pixels[i + 1] =
        pixels[i + 2] =
          255 - Math.max(0, contrast - 10) * 1.8;
    }
  }
  ctx.putImageData(image, 0, 0);
}
async function readLines(
  image,
  worker,
  signal,
  progress,
  spine = false,
  retry = false,
) {
  const w = image.width,
    h = image.height;
  const canvas = document.createElement("canvas"),
    lines = [];
  for (const [index, turn] of [0, 1, -1].entries()) {
    signal.throwIfAborted();
    progress(index + 1);
    canvas.width = turn ? h : w;
    canvas.height = turn ? w : h;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((turn * Math.PI) / 2);
    ctx.drawImage(image, -w / 2, -h / 2, w, h);
    if (turn && !retry) spineContrast(ctx, canvas.width, canvas.height);
    const { data } = await worker.recognize(
      canvas,
      {},
      { text: true, blocks: true },
    );
    for (const block of data.blocks || [])
      for (const paragraph of block.paragraphs)
        for (const line of paragraph.lines) {
          // Decorative bands are often read as bars around a rotated title.
          const raw = spine
            ? line.text.replace(/^[\s|│┃]+|[\s|│┃]+$/gu, "")
            : line.text;
          const title = raw.trim().replace(/\s+/gu, " ");
          if (
            line.confidence >= 45 &&
            (/\p{L}/u.test(title) || (spine && isbnOf(title))) &&
            title.length >= 2
          )
            lines.push({
              title,
              box: bounds(line.bbox, turn, w, h),
              confidence: line.confidence,
              turn,
            });
        }
  }
  const result = [];
  for (const row of lines.sort((a, b) => b.confidence - a.confidence)) {
    if (
      !result.some(
        (other) => other.turn !== row.turn && overlaps(row.box, other.box),
      )
    )
      result.push(row);
  }
  return result;
}
async function readSpine(
  crop,
  worker,
  signal,
  progress = () => {},
  arabic = false,
) {
  let lines = await readLines(crop, worker, signal, progress, true);
  // Preserve small Arabic dots and ligatures with an enlarged, padded pass
  // that does not suppress low contrast strokes.
  if (!clearReading(lines) || (arabic && lines[0]?.confidence < 85)) {
    const enhanced = document.createElement("canvas");
    const scale = Math.min(2, 2300 / crop.height);
    enhanced.width = Math.ceil(crop.width * scale) + 32;
    enhanced.height = Math.ceil(crop.height * scale) + 32;
    const ctx = enhanced.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, enhanced.width, enhanced.height);
    ctx.filter = "grayscale(1) contrast(135%)";
    ctx.drawImage(crop, 16, 16, crop.width * scale, crop.height * scale);
    const extra = await readLines(
      enhanced,
      worker,
      signal,
      () => {},
      true,
      true,
    );
    for (const line of extra) line.box = line.box.map((v) => (v - 16) / scale);
    lines = mergeReadings(lines, extra);
    enhanced.width = 0;
  }
  // Use the most legible substantial line, retaining alternatives for review.
  const rank = (l) =>
    isbnOf(l.title)
      ? 0
      : l.confidence +
        Math.min(15, l.title.length) +
        Math.min(
          15,
          ((l.box[3] - l.box[1] + l.box[2] - l.box[0]) / crop.height) * 18,
        );
  lines.sort((a, b) => rank(b) - rank(a));
  return lines;
}
async function recognise(
  file,
  languages,
  signal,
  progress,
  preview,
  split,
  render,
) {
  const image = await createImageBitmap(file);
  const scale = Math.min(2, 2600 / Math.max(image.width, image.height));
  const w = (preview.width = Math.max(1, Math.round(image.width * scale))),
    h = (preview.height = Math.max(1, Math.round(image.height * scale)));
  const ctx = preview.getContext("2d", { willReadFrequently: true });
  let worker;
  try {
    signal.throwIfAborted();
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(image, 0, 0, w, h);
    preview.hidden = false;
    const { boxes, source } = split
      ? shelfLayout(preview, document.createElement("canvas"))
      : { boxes: [] };
    worker = await startOCR(languages);
    signal.throwIfAborted();
    await worker.setParameters({ tessedit_pageseg_mode: "11" });
    if (boxes.length) {
      const results = [];
      for (const [i, box] of boxes.entries()) {
        signal.throwIfAborted();
        const crop = cropSpine(source, box);
        const lines = await readSpine(
          crop,
          worker,
          signal,
          (n) => progress(3 * i + n, boxes.length * 3),
          languages.includes("ara"),
        );
        results.push({ box, lines });
        crop.width = 0;
      }
      signal.throwIfAborted();
      render(results, source);
      preview.hidden = true;
      return { count: results.filter((r) => r.lines.length).length };
    }
    const lines = await readLines(preview, worker, signal, progress);
    const titles = lines
      .sort((a, b) => a.box[0] - b.box[0] || a.box[1] - b.box[1])
      .map((r) => r.title);
    return { titles, count: titles.length };
  } finally {
    image.close();
    await worker?.terminate();
  }
}

export function shelfImport(panel, t, library, existing, save, options = {}) {
  panel(
    t("استيراد من صورة رف|Import from shelf photo"),
    `
 <div id="shelfImport">
 <strong dir="auto"></strong><div id="spineLang"></div>
 <label>${t("المكان والرف|Location and shelf")}<input dir="auto" id="spinePlace"></label>
 <button type="button" id="spatialToggle" aria-controls="spatialPanel" aria-expanded="false"></button>
 <section id="spatialPanel" hidden></section>
 <button id="shelfLive" class="primary" aria-pressed="false">${t("مسح بالكاميرا|Scan with camera")}</button>
 <section id="liveReader" hidden>
 <button id="roundLive" hidden type="button"></button>
 <div class="liveFrame"><video id="shelfVideo" muted playsinline></video><canvas id="liveBoxes" aria-hidden="true"></canvas></div>
 <small>${t("ثبّت الهاتف أمام صف واحد حتى تظهر العلامات، ثم تحرّك ببطء. أوقف الكاميرا لمراجعة النتائج.|Hold still on one row until marked, then pan slowly. Stop the camera to review.")}</small>
 <b id="roundCounts" dir="ltr"></b><small class="inventoryKey"></small><b id="liveTitle" dir="auto"></b>
 </section><small id="liveStatus" role="status"></small>
 <label><input type="checkbox" id="splitSpines" checked> ${t("فصل كعوب الكتب تلقائيًا|Automatically separate book spines")}</label>
 <div class="pair">
 <button class="primary" id="shelfCamera">${t("التقاط صورة|Take a photo")}</button>
 <button id="shelfChoose">${t("اختيار صورة محفوظة|Choose saved image")}</button>
 </div>
 <input hidden id="takeShelf" type="file" accept="image/*" capture="environment">
 <input hidden multiple id="shelfUpload" type="file" accept="image/*">
 <small id="stillStatus" role="status"></small>
 <canvas id="stillPreview" hidden></canvas>
 <section id="visualInventory" hidden></section><div id="spineGroups"></div>
 <label>${t("راجع المقترحات قبل الحفظ. اكتب عنوانًا واحدًا في كل سطر واحذف الأسطر الخاطئة.|Review before saving. Keep one title per line and remove incorrect lines.")}
 <textarea dir="auto" rows="6" maxlength="30000" id="spineTitles"></textarea></label>
 <button id="prepareTitles">${t("مراجعة المطابقات|Review matches")}</button>

 <label><input type="checkbox" id="skipShelf" checked>${t("تخطي التكرار المحتمل|Skip possible duplicates")}</label>
 <details id="shelfDuplicates" hidden><summary></summary><ul></ul></details>
 <button id="saveShelf" class="primary" disabled></button>
 </div>`,
  );
  const root = document.querySelector("#shelfImport"),
    find = (s) => root.querySelector(s);
  find("strong").textContent = library;
  find(".inventoryKey").textContent = Object.values(states)
    .map(([symbol, , label]) => symbol + " " + t(label))
    .join("  ·  ");
  find("#shelfCamera").onclick = () => find("#takeShelf").click();
  find("#shelfChoose").onclick = () => find("#shelfUpload").click();
  const languages = languagePicker(find("#spineLang"), t);
  root.spineReader = () => ({ languages: languages(), read: readSpine });
  const text = find("textarea"),
    skip = find("#skipShelf"),
    status = find("#stillStatus"),
    add = find("#saveShelf"),
    detail = find("#shelfDuplicates");
  const controller = new AbortController();
  const dialog = root.closest("dialog");
  dialog.addEventListener(
    "close",
    () => {
      controller.abort();
      find("#stillPreview").width = 0;
      entries.length = 0;
      root.replaceChildren();
    },
    { once: true },
  );
  let busy = false;
  const entries = [];
  const base = duplicationIndex(existing);
  const report = inventoryPanel(find("#visualInventory"), t, library);
  const known = new Set(existing.map((b) => catalogKey(b.title)));
  const space = spatial(
    root,
    t,
    options.libraryId,
    () => [
      ...entries.map((e) => ({
        book: e.record || { title: e.input.value.trim() },
        checked: e.pick.checked,
        uncertain: e.uncertain,
        reads: e.reads,
        approved: !!e.record,
      })),
      ...manualRows(text.value).map((book) => ({ book, checked: true })),
    ],
    (rows) => {
      entries.length = 0;
      find("#spineGroups").replaceChildren();
      text.value = "";
      skip.checked = true;
      status.textContent = "";
      find("#liveStatus").textContent = "";
      find("#stillPreview").hidden = true;
      find("#stillPreview").width = 0;
      render(
        rows.map((saved) => ({
          lines: [{ title: saved.book.title, confidence: 100 }],
          reads: saved.reads,
          saved,
        })),
        null,
      );
      update();
    },
    update,
    controller.signal,
    existing,
    options.inventoryClient,
    () => {
      const rows = entries.filter(
        (e) => e.pick.checked && catalogKey(e.input.value),
      );
      if (
        !rows.length ||
        !rows[0].source ||
        text.value.trim() ||
        rows.some((e) => e.source !== rows[0].source)
      )
        return null;
      return () =>
        preparePhoto(
          rows[0].source,
          rows.map((e) => e.span),
        );
    },
  );
  if(options.initialShelf){
    ["#sRoom","#sCase","#spinePlace"].forEach((sel,i)=>{find(sel).value=options.initialShelf[i]});
    find("#spatialToggle").click();
  }

  function selected() {
    return [
      ...entries
        .filter((e) => e.pick.checked)
        .map((e) => e.record || { title: e.input.value.trim() }),
      ...manualRows(text.value),
    ];
  }
  function render(results, original = find("#stillPreview")) {
    const group = document.createElement("section");
    group.className = "spineGroup";

    let frame, photo, ctx;
    if (original) {
      photo = document.createElement("canvas");
      photo.width = Math.min(original.width, 900);
      photo.height = Math.max(
        1,
        Math.round((original.height * photo.width) / original.width),
      );
      ctx = photo.getContext("2d");
      ctx.drawImage(original, 0, 0, photo.width, photo.height);
      frame = document.createElement("div");
      frame.className = "spineFrame";
      frame.append(photo);
      group.append(frame);
    }
    // Keep an unmarked, session-only copy for an explicit photo save.
    const source = photo?.cloneNode();
    if (source) source.getContext("2d").drawImage(photo, 0, 0);
    results.forEach(({ box, lines, reads = 1, saved }) => {
      const n = String(entries.length + 1),
        label = t("العنوان|Title") + " " + n;
      const flag = document.createElement("button");
      flag.type = "button";
      flag.textContent = n;
      flag.setAttribute("aria-label", label);
      if (box)
        flag.style.left =
          ((box.top[0] + box.top[1]) * 50) / original.width + "%";
      const row = document.createElement("div");
      row.className = "spineRow";
      const pick = document.createElement("input");
      pick.type = "checkbox";
      pick.checked = saved?.checked ?? clearReading(lines);
      pick.setAttribute(
        "aria-label",
        t("إضافة إلى مكتبتي|Add to library") + " " + n,
      );
      const input = document.createElement("input");
      input.type = "text";
      input.dir = "auto";
      input.maxLength = 1000;
      input.value = lines[0]?.title || "";
      input.placeholder = t("العنوان|Title");
      input.setAttribute("aria-label", label);
      const badge = document.createElement("small");
      const index = document.createElement("b");
      index.textContent = n;
      row.append(index, pick, input, badge);
      const readings = [...new Set(lines.map((l) => l.title))];
      if (readings.length > 1) {
        const alternatives = document.createElement("details");
        const summary = document.createElement("summary");
        summary.textContent = t("مراجعة|Review") + " (" + readings.length + ")";
        alternatives.append(summary);
        for (const option of readings) {
          const btn = document.createElement("button");
          btn.textContent = option;
          btn.dir = "auto";
          btn.onclick = () => {
            input.value = option;
            input.dispatchEvent(new Event("input"));
            alternatives.open = false;
          };
          alternatives.append(btn);
        }
        row.append(alternatives);
      }
      flag.onclick = () => {
        input.focus();
        input.scrollIntoView({ block: "center" });
      };
      input.oninput = () => {
        entry.uncertain = false;
        pick.checked = !!input.value.trim();
        update();
      };
      pick.onchange = () => {
        if (pick.checked) entry.uncertain = false;
        update();
      };
      const entry = {
        input,
        pick,
        badge,
        row,
        flag,
        reads,
        source: box ? source : null,
        span: box ? boundsOf(box, original.width) : null,
        uncertain: saved?.uncertain ?? !pick.checked,
        record: saved?.approved ? saved.book : null,
      };
      entries.push(entry);
      editionPanel(entry, lines, {
        t,
        existing,
        signal: controller.signal,
        options,
        update,
      });
      if (box) {
        const ratio = photo.width / original.width;
        ctx.beginPath();
        ctx.moveTo(box.top[0] * ratio, 0);
        ctx.lineTo(box.top[1] * ratio, 0);
        ctx.lineTo(box.bottom[1] * ratio, photo.height);
        ctx.lineTo(box.bottom[0] * ratio, photo.height);
        ctx.closePath();
        ctx.strokeStyle = "#f9de87";
        ctx.lineWidth = 3;
        ctx.stroke();
        frame.append(flag);
      }
      group.append(row);
    });
    find("#spineGroups").append(group);
  }
  function update() {
    const rows = inventory(
      [
        ...entries.map((e) => ({
          book: e.record || { title: e.input.value.trim() },
          checked: e.pick.checked,
          uncertain: e.uncertain && !e.record,
          reads: e.reads,
        })),
        ...manualRows(text.value).map((book) => ({ book, checked: true })),
      ],
      base,
      skip.checked,
    );
    space.buttons();
    report(rows, space.location());
    entries.forEach(({ row, flag, badge, reads }, i) => {
      const { state, included } = rows[i];
      const [symbol, color, label] = states[state];
      row.dataset.state = flag.dataset.state = state;
      row.style.setProperty("--inventory", color);
      badge.textContent =
        symbol +
        " " +
        t(label) +
        (reads > 1 ? " ×" + reads : "") +
        (included ? "" : " · " + t("مستبعد|Excluded"));
      flag.setAttribute(
        "aria-label",
        t("العنوان|Title") + " " + (i + 1) + " · " + badge.textContent,
      );
    });
    const { books, duplicates } = reviewBooks(
      selected(),
      [],
      skip.checked,
      base,
    );
    find("#prepareTitles").hidden = !text.value.trim();
    detail.hidden = !duplicates.length;
    detail.querySelector("summary").textContent =
      t("مراجعة التكرار المحتمل|Review possible duplicates") +
      " (" +
      duplicates.length +
      ")";
    detail.querySelector("ul").replaceChildren(
      ...duplicates.map((title) => {
        const li = document.createElement("li");
        li.textContent = title;
        return li;
      }),
    );
    add.textContent =
      t("إضافة إلى مكتبتي|Add to library") + " (" + books.length + ")";
    add.disabled = busy || !books.length;
  }
  function lock(value) {
    if (value) stopGuide();
    busy = value;
    root
      .querySelectorAll("input,select,textarea,button")
      .forEach((el) => (el.disabled = value));
    update();
  }
  liveShelf({
    capture: space.capture,
    root,
    t,
    languages,
    signal: controller.signal,
    read: (crop, worker, signal) =>
      readSpine(crop, worker, signal, undefined, languages().includes("ara")),
    existing: known,
    commit(rows, snapshot) {
      render(rows, snapshot);
      update();
    },
    lock(value) {
      lock(value);
      root.classList.toggle("scanningShelf", value);
      if (value) status.textContent = "";
    },
  });
  find("#prepareTitles").onclick = () => {
    const rows = manualRows(text.value);
    if (!rows.length || busy) return;
    render(
      rows.map((b) => ({ lines: [{ title: b.title, confidence: 100 }] })),
      null,
    );
    text.value = "";
    update();
    entries.at(-rows.length).row.scrollIntoView({ block: "center" });
  };
  text.oninput = skip.onchange = update;
  update();
  for (const input of root.querySelectorAll("#takeShelf,#shelfUpload"))
    input.onchange = async () => {
      const files = Array.from(input.files);
      if (!files.length || busy) return;
      find("#stillPreview").hidden = true;
      input.value = "";
      lock(true);
      let total = 0,
        failed = 0;
      try {
        for (const [index, file] of files.entries()) {
          if (controller.signal.aborted) return;
          const progress = (n, steps = 3) =>
            (status.textContent =
              t("قراءة محلية…|Reading locally…") +
              " " +
              (index + 1) +
              " / " +
              files.length +
              " · " +
              n +
              " / " +
              steps);
          progress(0);
          try {
            const { titles, count } = await recognise(
              file,
              languages(),
              controller.signal,
              progress,
              find("#stillPreview"),
              find("#splitSpines").checked,
              render,
            );
            if (controller.signal.aborted) return;
            if (!count) {
              failed++;
              continue;
            }
            if (titles)
              text.value = [text.value.trim(), ...titles]
                .filter(Boolean)
                .join("\n");
            total += count;
          } catch {
            failed++;
          }
        }
        if (controller.signal.aborted) return;
        status.textContent = [
          t("العنوان|Title") + " · " + total,
          failed
            ? t("لم تُقرأ عناوين واضحة|No readable titles") + " · " + failed
            : "",
        ]
          .filter(Boolean)
          .join(" · ");
      } finally {
        if (!controller.signal.aborted) lock(false);
      }
    };
  add.onclick = async () => {
    if (busy) return;
    lock(true);
    try {
      await save(selected(), skip.checked, space.location(), controller.signal);
    } catch {
      if (controller.signal.aborted) return;
      status.textContent = t("تعذّر الحفظ|Save failed");
      lock(false);
    }
  };
}
