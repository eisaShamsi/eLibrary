import { languagePicker, startOCR } from "./ocr-languages.js";
import { catalogKey } from "./script-search.js";

export function reviewTitles(text, existing, skip) {
  const seen = new Set(existing.map((b) => catalogKey(b.title)));
  const titles = [],
    duplicates = [];
  for (const line of text.split(/\r?\n/)) {
    const title = line.trim(),
      key = catalogKey(title);
    if (!key) continue;
    if (seen.has(key)) {
      duplicates.push(title);
      if (skip) continue;
    }
    seen.add(key);
    titles.push(title);
  }
  return { titles, duplicates };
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
async function recognise(file, languages, signal, progress, preview) {
  const image = await createImageBitmap(file);
  const scale = Math.min(2, 2600 / Math.max(image.width, image.height));
  const w = Math.max(1, Math.round(image.width * scale)),
    h = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement("canvas"),
    lines = [];
  let worker;
  try {
    signal.throwIfAborted();
    worker = await startOCR(languages);
    signal.throwIfAborted();
    await worker.setParameters({ tessedit_pageseg_mode: "11" });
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
      if (!turn) {
        preview.width = w;
        preview.height = h;
        preview.getContext("2d").drawImage(canvas, 0, 0);
        preview.hidden = false;
      }
      if (turn) spineContrast(ctx, canvas.width, canvas.height);
      const { data } = await worker.recognize(
        canvas,
        {},
        { text: true, blocks: true },
      );
      for (const block of data.blocks || [])
        for (const paragraph of block.paragraphs)
          for (const line of paragraph.lines) {
            const title = line.text.trim().replace(/\s+/gu, " ");
            if (
              line.confidence >= 45 &&
              /\p{L}/u.test(title) &&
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
    return result
      .sort((a, b) => a.box[0] - b.box[0] || a.box[1] - b.box[1])
      .map((r) => r.title);
  } finally {
    image.close();
    await worker?.terminate();
  }
}

export function shelfImport(panel, t, library, existing, save) {
  panel(
    t("استيراد من صورة رف|Import from shelf photo"),
    `
 <div id="shelfImport">
 <strong dir="auto"></strong><div id="spineLang"></div>
 <div class="pair">
 <button class="primary" id="shelfCamera">${t("التقاط صورة|Take a photo")}</button>
 <button id="shelfChoose">${t("اختيار صورة محفوظة|Choose saved image")}</button>
 </div>
 <input hidden id="takeShelf" type="file" accept="image/*" capture="environment">
 <input hidden multiple id="shelfUpload" type="file" accept="image/*">
 <small role="status"></small>
 <canvas hidden></canvas>
 <label>${t("راجع المقترحات قبل الحفظ. اكتب عنوانًا واحدًا في كل سطر واحذف الأسطر الخاطئة.|Review before saving. Keep one title per line and remove incorrect lines.")}
 <textarea dir="auto" rows="6" maxlength="30000" id="spineTitles"></textarea></label>
 <label>${t("المكان والرف|Location and shelf")}<input dir="auto" id="spinePlace"></label>
 <label><input type="checkbox" checked>${t("تخطي التكرار المحتمل|Skip possible duplicates")}</label>
 <details hidden><summary></summary><ul></ul></details>
 <button id="saveShelf" class="primary" disabled></button>
 </div>`,
  );
  const root = document.querySelector("#shelfImport"),
    find = (s) => root.querySelector(s);
  find("strong").textContent = library;
  find("#shelfCamera").onclick = () => find("#takeShelf").click();
  find("#shelfChoose").onclick = () => find("#shelfUpload").click();
  const languages = languagePicker(find("#spineLang"), t);
  const text = find("textarea"),
    skip = find("[type=checkbox]"),
    status = find("small[role]"),
    add = find("#saveShelf"),
    detail = find("details");
  const controller = new AbortController();
  const dialog = root.closest("dialog");
  dialog.addEventListener(
    "close",
    () => {
      controller.abort();
      find("canvas").width = 0;
      root.replaceChildren();
    },
    { once: true },
  );
  let busy = false;
  function update() {
    const { titles, duplicates } = reviewTitles(
      text.value,
      existing,
      skip.checked,
    );
    detail.hidden = !duplicates.length;
    find("summary").textContent =
      t("مراجعة التكرار المحتمل|Review possible duplicates") +
      " (" +
      duplicates.length +
      ")";
    find("ul").replaceChildren(
      ...duplicates.map((title) => {
        const li = document.createElement("li");
        li.textContent = title;
        return li;
      }),
    );
    add.textContent =
      t("إضافة إلى مكتبتي|Add to library") + " (" + titles.length + ")";
    add.disabled = busy || !titles.length;
  }
  function lock(value) {
    busy = value;
    root
      .querySelectorAll("input,select,textarea,button")
      .forEach((el) => (el.disabled = value));
    update();
  }
  text.oninput = skip.onchange = update;
  update();
  for (const input of root.querySelectorAll("[type=file]"))
    input.onchange = async () => {
      const files = Array.from(input.files);
      if (!files.length || busy) return;
      find("canvas").hidden = true;
      input.value = "";
      lock(true);
      let total = 0,
        failed = 0;
      try {
        for (const [index, file] of files.entries()) {
          if (controller.signal.aborted) return;
          const progress = (n) =>
            (status.textContent =
              t("قراءة محلية…|Reading locally…") +
              " " +
              (index + 1) +
              " / " +
              files.length +
              " · " +
              n +
              " / 3");
          progress(0);
          try {
            const titles = await recognise(
              file,
              languages(),
              controller.signal,
              progress,
              find("canvas"),
            );
            if (controller.signal.aborted) return;
            if (!titles.length) {
              failed++;
              continue;
            }
            text.value = [text.value.trim(), ...titles]
              .filter(Boolean)
              .join("\n");
            total += titles.length;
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
      await save(
        text.value,
        skip.checked,
        find("#spinePlace").value.trim(),
        controller.signal,
      );
    } catch {
      if (controller.signal.aborted) return;
      status.textContent = t("تعذّر الحفظ|Save failed");
      lock(false);
    }
  };
}
