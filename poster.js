import { safeCover } from "./covers.js";

// Draw from a public subset of the plan. Avoid capturing the DOM, notes or remote images.
function layout(plan, books, t) {
  const groups = new Map([
    ["", []],
    ["+", []],
  ]);
  for (const item of plan.items) {
    const id = item.route || "";
    if (!groups.has(id)) groups.set(id, []);
    groups.get(id).push(item);
  }
  const rows = [];
  let n = 0;
  function block(lanes) {
    const height = Math.max(...lanes.map(([, items]) => items.length));
    const line = Array.from({ length: height }, () => []);
    for (const [heading, items] of lanes) {
      const numbered = items.map((item) => ({
        ...item,
        book: books.get(item.ref),
        n: ++n,
      }));
      line.forEach((row, i) => row.push({ heading, item: numbered[i] }));
    }
    rows.push(...line);
  }
  block([[t("ابدأ هنا|Start here"), groups.get("")]]);
  const paths = [...groups]
    .slice(2)
    .map(([key, items]) => [key.slice(1), items]);
  for (let i = 0; i < paths.length; i += 3) block(paths.slice(i, i + 3));
  block([[t("تعمّق|Advanced"), groups.get("+")]]);
  for (const text of plan.suggestions || [])
    rows.push([{ heading: t("فجوات محتملة|Possible gaps"), text }]);
  return rows;
}
async function draw(name, rows, t, page, total) {
  const canvas = document.createElement("canvas");
  canvas.width = 1200;
  canvas.height = 250 + rows.length * 230;
  const c = canvas.getContext("2d");
  const rtl = document.documentElement.dir === "rtl";
  const ink = "#103f3d",
    gold = "#d1a15a",
    paper = "#fffdf6";
  function rect(x, y, w, h, color, r = 0) {
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    c.fill();
  }
  function label(value, x, y, w, size, color = ink, bold = false) {
    c.font = (bold ? "bold " : "") + size + "px sans-serif";
    c.textAlign = "center";
    c.fillStyle = color;
    const text = String(value || "");
    c.direction = /[\u0590-\u08ff]/u.test(text.match(/\p{L}/u)?.[0] || "")
      ? "rtl"
      : "ltr";
    c.fillText(text, x, y, w);
  }
  rect(0, 0, 1200, canvas.height, ink);
  rect(13, 13, 1174, canvas.height - 26, paper);
  label(
    "R I W A Q   /   " + t("خريطة القراءة|Reading map"),
    600,
    63,
    1060,
    24,
    ink,
    true,
  );
  label(name, 600, 129, 1090, 48, ink, true);
  rect(500, 156, 200, 4, gold);
  const center = (i, count) =>
    45 + (1110 * ((rtl ? count - 1 - i : i) + 0.5)) / count;
  const spine = (x, y, h) => {
    rect(x - 6, y, 12, h, ink);
    for (let i = 0; i < h; i += 18) rect(x - 1, y + i, 2, 8, gold);
  };
  for (const [i, row] of rows.entries()) {
    const y = 190 + i * 230;
    const count = row.length;
    const w = 1110 / count - 20;
    if (i && rows[i - 1].length !== count) {
      const width = 1110 * (1 - 1 / Math.max(count, rows[i - 1].length));
      rect(600 - width / 2 - 6, y - 6, width + 12, 12, ink, 6);
    }
    for (const [k, { heading, item, text }] of row.entries()) {
      const x = center(k, count);
      spine(x, y, 230);
      if (!item && !text) continue;
      rect(x - w / 2, y + 20, w, 190, text ? "#ffe7ab" : "#e8efe9", 16);
      const book = item?.book;
      const imgX = x + (rtl ? 1 : -1) * (w / 2 - 73);
      if (item) {
        rect(imgX - 53, y + 37, 106, 156, item.done ? "#287867" : ink, 5);
        let image = false;
        if (safeCover(book?.cover) && book.cover.startsWith("data:")) {
          const img = new Image();
          img.src = book.cover;
          try {
            await img.decode();
            c.drawImage(img, imgX - 53, y + 37, 106, 156);
            image = true;
          } catch {}
        }
        if (!image) {
          label("◇", imgX, y + 104, 85, 44, gold);
          label(item.done ? "✓" : "RIWAQ", imgX, y + 151, 90, 22, paper, true);
        }
        rect(imgX - 65, y + 26, 54, 43, gold, 15);
        label(item.n, imgX - 38, y + 56, 48, 24, ink, true);
      }
      const cx = x + (item ? (rtl ? -64 : 64) : 0),
        width = w - (item ? 158 : 40);
      label(heading, cx, y + 65, width, 23, ink, true);
      label(
        text || book?.title || t("غير متاح|Unavailable"),
        cx,
        y + 111,
        width,
        32,
        ink,
        true,
      );
      label(book?.author, cx, y + 149, width, 23);
      label(item?.section, cx, y + 184, width, 20);
    }
  }
  label(
    "riwaqelibrary.ae   ·   " + page + " / " + total,
    600,
    canvas.height - 28,
    780,
    20,
  );
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(Error())), "image/png"),
  );
}
export async function posterFile(plan, books, t, ext) {
  const rows = layout(plan, books, t);
  const pdf =
    ext === "PDF" ? await (await import("pdf-lib")).PDFDocument.create() : null;
  const size = pdf ? 6 : 24;
  const count = Math.ceil(rows.length / size);
  const files = {};
  let file;
  for (let i = 0; i < count; i++) {
    file = await draw(
      plan.name,
      rows.slice(i * size, (i + 1) * size),
      t,
      i + 1,
      count,
    );
    if (pdf) {
      const image = await pdf.embedPng(await file.arrayBuffer());
      const page = pdf.addPage([595, 842]);
      const h = (595 * image.height) / image.width;
      page.drawImage(image, { x: 0, y: 842 - h, width: 595, height: h });
    } else if (count > 1)
      files["Riwaq-" + (i + 1) + ".png"] = new Uint8Array(
        await file.arrayBuffer(),
      );
  }
  if (pdf) file = new Blob([await pdf.save()], { type: "application/pdf" });
  else if (count > 1) {
    const { zipSync } = await import("fflate");
    file = new Blob([zipSync(files, { level: 0 })], {
      type: "application/zip",
    });
    ext = "zip";
  }
  const link = document.createElement("a");
  link.download = "Riwaq." + ext.toLowerCase();
  link.href = URL.createObjectURL(file);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
