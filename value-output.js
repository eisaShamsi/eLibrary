import AED from "./currency/AED.svg";
import SAR from "./currency/SAR.svg";
import OMR from "./currency/OMR.svg";

function prepare(context) {
  const { groups, scope, digits, target, units, t, reasons, totals } = context;
  const unit = (code) => units.get(code)?.name || code;
  const decimal = (value) => {
    if (value === undefined) return "";
    const raw = value.toString().padStart(digits + 1, "0");
    return digits ? raw.slice(0, -digits) + "." + raw.slice(-digits) : raw;
  };
  function summarize(name, lines) {
    const { sum, count } = totals(lines);
    return [
      name,
      lines.length,
      count,
      lines.length - count,
      count || !lines.length ? decimal(sum) : "",
      unit(target),
    ];
  }
  const all = groups.flatMap((g) => g.lines);
  const total = summarize(t("الإجمالي|Total"), all);
  const title = t("قيمة المقتنيات|Collection value");
  const summary = [
    t("المكتبة|Library"),
    t("المقتنيات|Items"),
    t("المحتسب|Valued"),
    t("المستبعد|Excluded"),
    t("القيمة|Value"),
    t("العملة|Currency"),
  ];
  const columns = [
    summary[0],
    t("العنوان|Title"),
    t("المؤلف|Author"),
    t("تاريخ الشراء|Purchase date"),
    t("السعر الأصلي|Original price"),
    summary[5],
    t("سعر الصرف|Rate"),
    summary[4],
    t("عملة التقرير|Report currency"),
    t("الحالة|Status"),
  ];
  const sections = groups.map(({ name, lines }) => ({
    summary: summarize(name, lines),
    rows: lines.map(({ book, day, base, rate, value, reason }) => ({
      base,
      cells: [
        name,
        book.title,
        book.author || "",
        day || book.purchase || "",
        book.cost ?? "",
        unit(base) || book.currency || "",
        rate ?? (base === target && value !== undefined ? 1 : ""),
        decimal(value),
        unit(target),
        reason ? t(reasons[reason]) : t("محتسب|Included"),
      ],
    })),
  }));
  const note = t(
    "تكلفة الشراء بسعر الصرف التاريخي من Frankfurter. تُنسب الإعارات للمكتبة الأصلية.|Historical purchase costs using Frankfurter rates. Loans count in the home library.",
  );
  const status = total[3] ? t("إجمالي جزئي|Partial total") : total[0];
  return {
    ...context,
    scope,
    title,
    summary,
    columns,
    sections,
    total,
    status,
    note,
    rtl: t("ar|en") === "ar",
  };
}

async function workbook(r) {
  const write = (await import("write-excel-file/browser")).default;
  const { t, rtl, digits } = r;
  const format = "#,##0" + (digits ? "." + "0".repeat(digits) : "");
  function cell(value, style = {}) {
    return {
      value,
      type: typeof value === "number" ? Number : String,
      align: rtl ? "right" : "left",
      ...style,
    };
  }
  function numeric(value, pattern) {
    const str = String(value)
      .replace(/[٠-٩]/g, (n) => n.charCodeAt(0) - 1632)
      .replace("٫", ".");
    if (!/^\d+(\.\d+)?$/.test(str) || str.replace(/\D/g, "").length > 15)
      return cell(value);
    return cell(Number(str), { format: pattern });
  }
  const heading = (values) =>
    values.map((v) =>
      cell(v, {
        fontWeight: "bold",
        backgroundColor: "#0E4945",
        color: "#FFFFFF",
      }),
    );
  const summary = (values) =>
    values.map((v, i) => (i === 4 ? numeric(v, format) : cell(v)));
  const overview = [
    heading([r.title, r.today, r.status]),
    heading(r.summary),
    ...r.sections.map((g) => summary(g.summary)),
    summary(r.total),
    [cell(r.note, { span: 6, wrap: true })],
  ];
  const data = [heading(r.columns)];
  for (const section of r.sections)
    for (const { cells } of section.rows) {
      data.push(
        cells.map((v, i) =>
          i === 7
            ? numeric(v, format)
            : i === 4 || i === 6
              ? numeric(v, "General")
              : cell(v, { wrap: true }),
        ),
      );
    }
  const sheet = (sheet, data, widths, stickyRowsCount) => ({
    sheet,
    data,
    columns: widths.map((width) => ({ width })),
    rightToLeft: rtl,
    stickyRowsCount,
    orientation: "landscape",
  });
  return write([
    sheet(t("الملخص|Summary"), overview, [36, 18, 18, 16, 20, 27], 2),
    sheet(
      t("المقتنيات|Items"),
      data,
      [32, 45, 30, 20, 18, 24, 18, 20, 24, 40],
      1,
    ),
  ]).toBlob();
}

// Reuse the browser's Arabic shaping and the same page layout for print and PDF.
async function pages(r, emit) {
  const { rtl, t, target, units, signal } = r;
  const marks = {};
  await Promise.all(
    Object.entries({ AED, SAR, OMR }).map(async ([code, url]) => {
      const img = new Image();
      img.src = url;
      await img.decode();
      marks[code] = img;
    }),
  );
  await document.fonts.ready;
  const canvas = document.createElement("canvas");
  const W = 800,
    H = 1132;
  canvas.width = W * 2;
  canvas.height = H * 2;
  const c = canvas.getContext("2d");
  c.scale(2, 2);
  const green = "#0e4945";
  let y,
    page = 0;
  function label(
    text,
    x,
    top,
    width,
    size = 14,
    bold = false,
    color = green,
    dir = rtl ? "rtl" : "ltr",
  ) {
    c.fillStyle = color;
    c.font =
      (bold ? "700 " : "400 ") +
      size +
      'px "Noto Sans Arabic Variable", sans-serif';
    c.direction = dir;
    c.textAlign = rtl ? "right" : "left";
    c.fillText(String(text), rtl ? W - x : x, top, width);
  }
  function money(value, code, x, top, width, size = 14) {
    if (value === "") return label("—", x, top, width, size);
    const img = marks[code];
    const sign = units.get(code)?.symbol || code;
    if (!img) {
      const slot = Math.min(width / 3, (sign?.length || 0) * size * 0.55);
      if (sign) label(sign, x, top - size * 0.15, slot, size / 2, true);
      return label(
        value,
        x + slot + 3,
        top,
        width - slot - 3,
        size,
        true,
        green,
        "ltr",
      );
    }
    const w = size * 0.65,
      h = (w * img.naturalHeight) / img.naturalWidth;
    label(value, x + w + 4, top, width - w - 4, size, true, green, "ltr");
    c.drawImage(img, rtl ? W - x - w : x, top - size * 0.33 - h / 2, w, h);
  }
  function start() {
    page++;
    c.fillStyle = "#fff";
    c.fillRect(0, 0, W, H);
    label(r.title, 36, 48, 480, 23, true);
    label("RIWAQ   /   " + r.today, 578, 48, 185, 14, true, green, "ltr");
    label(r.scope, 36, 78, 728, 15);
    c.fillStyle = "#e9f2ee";
    c.fillRect(36, 94, 728, 64);
    label(r.status, 48, 132, 135, 16, true);
    money(r.total[4], target, 190, 132, 244, 21);
    label(
      r.summary[2] +
        " " +
        r.total[2] +
        "/" +
        r.total[1] +
        "  ·  " +
        r.summary[3] +
        " " +
        r.total[3],
      454,
      132,
      294,
      14,
    );
    label(r.note, 36, 1096, 650, 12);
    label(String(page), 720, 1096, 44, 13, true);
    y = 176;
  }
  function sectionHeader(summary) {
    c.fillStyle = green;
    c.fillRect(36, y, 728, 36);
    label(summary[0], 46, y + 24, 475, 15, true, "white");
    label(
      r.summary[2] + " " + summary[2] + "/" + summary[1],
      535,
      y + 24,
      214,
      14,
      true,
      "white",
    );
    y += 36;
    const headings = [
      r.columns[1],
      r.columns[3],
      r.columns[4],
      r.columns[6],
      r.columns[7] + " · " + r.total[5],
    ];
    headings.forEach((v, i) =>
      label(
        v,
        [46, 296, 401, 513, 611][i],
        y + 22,
        [240, 98, 105, 91, 143][i],
        12,
        true,
      ),
    );
    y += 32;
  }
  start();
  for (const group of r.sections) {
    if (y > 910) {
      await emit(canvas);
      start();
    }
    sectionHeader(group.summary);
    for (const [i, { base, cells: a }] of group.rows.entries()) {
      if (y > 978) {
        await emit(canvas);
        signal.throwIfAborted();
        start();
        sectionHeader(group.summary);
      }
      c.fillStyle = i % 2 ? "#ffffff" : "#f4f6f5";
      c.fillRect(36, y, 728, 52);
      label(a[1], 46, y + 21, 240, 14, true);
      label(a[2], 46, y + 41, 240, 12);
      label(a[3] || "—", 296, y + 30, 95, 13, false, green, "ltr");
      money(a[4], base, 401, y + 30, 101);
      label(a[6] || "—", 513, y + 30, 89, 13, false, green, "ltr");
      if (a[7] === "") label(a[9], 611, y + 30, 143, 12, true, "#914710");
      else money(a[7], target, 611, y + 30, 143);
      y += 52;
    }
    label(r.summary[3] + " " + group.summary[3], 46, y + 24, 240, 14, true);
    label(r.total[0], 513, y + 24, 90, 14, true);
    money(group.summary[4], target, 611, y + 24, 143, 16);
    y += 48;
  }
  await emit(canvas);
}

async function pdf(r) {
  const { PDFDocument } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  doc.setTitle(r.title + " · " + r.scope);
  await pages(r, async (canvas) => {
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.93),
    );
    const image = await doc.embedJpg(await blob.arrayBuffer());
    const page = doc.addPage([595.28, 841.89]);
    page.drawImage(image, { x: 0, y: 0, ...page.getSize() });
  });
  return new Blob([await doc.save()], { type: "application/pdf" });
}

async function print(r) {
  const frame = document.createElement("iframe");
  frame.style.cssText =
    "position:fixed;left:-9999px;width:800px;height:1132px;border:0";
  frame.title = r.title;
  document.body.append(frame);
  const doc = frame.contentDocument;
  const style = doc.createElement("style");
  style.textContent =
    "@page{size:A4;margin:0}body{margin:0}img{display:block;width:100%;break-after:page}img:last-child{break-after:auto}";
  doc.head.append(style);
  const cleanup = () => frame.remove();
  try {
    await pages(r, async (canvas) => {
      const image = doc.createElement("img");
      image.src = canvas.toDataURL("image/jpeg", 0.93);
      doc.body.append(image);
      await image.decode();
    });
    r.signal.throwIfAborted();
    frame.contentWindow.addEventListener("afterprint", cleanup, { once: true });
    frame.contentWindow.print();
    setTimeout(cleanup, 300000);
  } catch (err) {
    cleanup();
    throw err;
  }
}

export async function outputReport(kind, context) {
  const r = prepare(context);
  if (kind === "print") return print(r);
  const blob = await (kind === "pdf" ? pdf(r) : workbook(r));
  r.signal.throwIfAborted();
  const link = document.createElement("a");
  link.download =
    "RIWAQ-" +
    r.scope.replace(/[\\/:*?"<>|]/g, "-") +
    "-" +
    r.today +
    "." +
    kind;
  link.href = URL.createObjectURL(blob);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
