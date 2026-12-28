import { catalogKey } from "./script-search.js";
import { cropSpine, shelfLayout } from "./spine-detection.js";
import { startOCR } from "./ocr-languages.js";

function similarity(a, b) {
  if (a === b) return 1;
  if (Math.min(a.length, b.length) < 5) return 0;
  const row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0];
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const old = row[j];
      row[j] = Math.min(
        old + 1,
        row[j - 1] + 1,
        prev + Number(a[i - 1] !== b[j - 1]),
      );
      prev = old;
    }
  }
  return 1 - row[b.length] / Math.max(a.length, b.length);
}
export function rankSpines(title, rows) {
  const key = catalogKey(title);
  if (!key) return null;
  const results = [];
  for (const { box, lines, appearance } of rows) {
    let best;
    for (const line of lines) {
      const read = catalogKey(line.title);
      if (!read || line.confidence < 45) continue;
      const text = similarity(key, read);
      if (text < 0.76 || (text < 1 && appearance < 0.48)) continue;
      const score =
        0.56 * text +
        (0.2 * Math.min(100, line.confidence)) / 100 +
        0.24 * appearance;
      if (score >= 0.73 && (!best || score > best.score))
        best = { box, score, line };
    }
    if (best) results.push(best);
  }
  results.sort((a, b) => b.score - a.score);
  if (results.length > 1 && results[0].score - results[1].score < 0.08)
    return null;
  return results[0] || null;
}
function pattern(image, left = 0, width = image.width) {
  const c = document.createElement("canvas");
  c.width = 6;
  c.height = 24;
  const ctx = c.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(
    image,
    left,
    0,
    width,
    image.naturalHeight || image.height,
    0,
    0,
    6,
    24,
  );
  return ctx.getImageData(0, 0, 6, 24).data;
}
// Compensate for uniform illumination while retaining colour differences.
export function appearance(a, b) {
  let shift = 0,
    error = 0;
  for (let i = 0; i < a.length; i++) if (i % 4 !== 3) shift += b[i] - a[i];
  shift = Math.max(-40, Math.min(40, shift / (a.length * 0.75)));
  for (let i = 0; i < a.length; i++)
    if (i % 4 !== 3) error += Math.abs(b[i] - a[i] - shift);
  return Math.max(0, 1 - error / (a.length * 0.75 * 75));
}
export async function verifySpines({
  snap,
  img,
  span,
  title,
  languages,
  read,
  signal,
  progress,
}) {
  const { source, boxes, stacked } = shelfLayout(
    snap,
    document.createElement("canvas"),
  );
  if (!boxes.length) return null;
  const ref = pattern(
    img,
    (img.naturalWidth * span[0]) / 1000,
    (img.naturalWidth * (span[1] - span[0])) / 1000,
  );
  const worker = await startOCR(languages);
  const cancel = () => worker.terminate();
  try {
    signal.throwIfAborted();
    signal.addEventListener("abort", cancel, { once: true });
    await worker.setParameters({ tessedit_pageseg_mode: "11" });
    const rows = [];
    for (const box of boxes) {
      signal.throwIfAborted();
      progress(rows.length + 1, boxes.length);
      const crop = cropSpine(source, box);
      const visual = appearance(ref, pattern(crop));
      const lines = await read(
        crop,
        worker,
        signal,
        undefined,
        languages.includes("ara"),
      );
      crop.width = 0;
      rows.push({ box, lines, appearance: visual });
    }
    const result = rankSpines(title, rows);
    if (!result) return null;
    const { top, bottom } = result.box;
    const ctx = snap.getContext("2d");
    ctx.save();
    if (stacked) ctx.setTransform(0, -1, 1, 0, 0, snap.height);
    ctx.lineWidth = Math.max(4, source.width / 170);
    ctx.strokeStyle = "#ffdc49";
    ctx.fillStyle = "#ffdc492a";
    ctx.beginPath();
    ctx.moveTo(top[0], 4);
    ctx.lineTo(top[1], 4);
    ctx.lineTo(bottom[1], source.height - 4);
    ctx.lineTo(bottom[0], source.height - 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
    return result;
  } finally {
    signal.removeEventListener("abort", cancel);
    await worker.terminate();
  }
}
