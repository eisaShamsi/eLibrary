import { audioFormats } from "./copy-medium.js";
import { unzipSync, strFromU8 } from "fflate";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";

export async function digest(file, signal) {
  const hash = sha256.create();
  for (let i = 0; i < file.size; i += 2 ** 21) {
    signal?.throwIfAborted();
    hash.update(new Uint8Array(await file.slice(i, i + 2 ** 21).arrayBuffer()));
  }
  return bytesToHex(hash.digest());
}
function decode(bytes) {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder(
      bytes[0] === 255 && bytes[1] === 254 ? "utf-16le" : "windows-1256",
    ).decode(bytes);
  }
}
export function metadata(text) {
  const field = (keys) =>
    text
      .match(
        new RegExp(
          "(?:^|\\n)\\s*(?:" + keys + ")\\s*[:：]\\s*([^\\n]{1,180})",
          "i",
        ),
      )?.[1]
      .trim();
  const digits = text.replace(/[٠-٩]/g, (x) => x.charCodeAt(0) - 1632);
  const isbn = digits
    .match(
      /(?:ISBN(?:-1[03])?\s*:?\s*|الرقم الدولي\s*:?\s*|\b(?=97[89]))((?:97[89][- ]*)?(?:\d[- ]*){9}[\dX])\b/i,
    )?.[1]
    .replace(/[ -]/g, "");
  const doi = digits.match(/\b10\.\d{4,9}\/[-.\w;/():]+/i)?.[0];
  const issn = digits.match(/ISSN\s*:?\s*(\d{4}-?\d{3}[\dX])/i)?.[1];
  return {
    title: field("الكتاب|العنوان|عنوان الكتاب|title"),
    author: field("المؤلف|تأليف|author"),
    publisher: field("الناشر|دار النشر|publisher"),
    year: field("سنة النشر|تاريخ النشر|year|published")?.match(/\d{4}/)?.[0],
    language:
      field("اللغة|language") || (/[ء-ي]{2}/.test(text) ? "العربية" : ""),
    translator: field("ترجمة|المترجم|translator"),
    contributors: field("تحقيق|المحقق|editor"),
    edition: field("الطبعة|edition"),
    volumes: field("عدد الأجزاء|volumes"),
    isbn: isbn || issn,
    notes: doi ? "DOI " + doi : "",
  };
}
function canvas(w, h) {
  const c = document.createElement("canvas");
  const scale = Math.min(320 / w, 460 / h, 1.5);
  c.width = Math.max(1, Math.round(w * scale));
  c.height = Math.max(1, Math.round(h * scale));
  return c;
}
export async function pdfTask(file) {
  const lib = await import("pdfjs-dist/legacy/build/pdf.mjs");
  lib.GlobalWorkerOptions.workerSrc = (
    await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs?url")
  ).default;
  return lib.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    isEvalSupported: false,
    useWasm: false,
    maxImageSize: 24000000,
    enableXfa: false,
  });
}
export async function renderPage(file, number) {
  const task = await pdfTask(file);
  try {
    const doc = await task.promise;
    if (!Number.isInteger(number) || number < 1 || number > doc.numPages)
      throw RangeError();
    return await pageCanvas(doc, number);
  } finally {
    await task.destroy();
  }
}
export async function pageCanvas(doc, number) {
  const page = await doc.getPage(number);
  const { width, height } = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({
    scale: 2200 / Math.max(width, height),
  });
  const canvas = document.createElement("canvas");
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  await page.render({ canvasContext: canvas.getContext("2d"), viewport })
    .promise;
  return canvas;
}
async function pdf(file) {
  const task = await pdfTask(file);
  try {
    const doc = await task.promise;
    const { info, metadata: xmp } = await doc
      .getMetadata()
      .catch(() => ({ info: {} }));
    let text = "",
      cover = "";
    for (let i = 1; i <= Math.min(4, doc.numPages); i++) {
      const page = await doc.getPage(i);
      if (i === 1) {
        try {
          const v = page.getViewport({ scale: 1 }),
            c = canvas(v.width, v.height);
          await page.render({
            canvasContext: c.getContext("2d"),
            viewport: page.getViewport({ scale: c.width / v.width }),
          }).promise;
          const pixels = c
            .getContext("2d")
            .getImageData(0, 0, c.width, c.height).data;
          if (pixels.some((channel, i) => i % 4 !== 3 && channel < 225))
            cover = c.toDataURL("image/jpeg", 0.82);
        } catch {}
      }
      const data = await page.getTextContent().catch(() => ({ items: [] }));
      text +=
        data.items
          .map((x) => (x.str || "") + (x.hasEOL ? "\n" : " "))
          .join("") + "\n";
      page.cleanup();
    }
    const m = metadata(text);
    const title = info.Title || xmp?.get("dc:title");
    return {
      ...m,
      title:
        m.title ||
        (/^(untitled|microsoft word|scan\d*)/i.test(title) ? "" : title),
      author: m.author || info.Author || xmp?.get("dc:creator")?.[0],
      pages: String(doc.numPages),
      cover,
    };
  } finally {
    await task.destroy();
  }
}

// Parse EPUB as data. Never load scripts, frames or remote resources from a book.
function epub(bytes, reading) {
  let sum = 0;
  const files = unzipSync(bytes, {
    filter: (e) => {
      if (!/\.(xml|opf|x?html?|jpe?g|png|webp)$/i.test(e.name)) return false;
      if (
        e.originalSize > 24 * 1024 ** 2 ||
        (sum += e.originalSize) > 128 * 1024 ** 2
      )
        throw Error("size");
      return true;
    },
  });
  function xml(path) {
    const raw = strFromU8(files[path]);
    if (/<!ENTITY/i.test(raw)) throw Error();
    const doc = new DOMParser().parseFromString(raw, "application/xml");
    if (doc.querySelector("parsererror")) throw Error();
    return doc;
  }
  const path = xml("META-INF/container.xml")
    .querySelector("rootfile")
    .getAttribute("full-path");
  const opf = xml(path);
  const get = (name) =>
    opf.getElementsByTagNameNS("*", name)[0]?.textContent?.trim();
  const items = new Map(
    [...opf.querySelectorAll("manifest item")].map((el) => [el.id, el]),
  );
  const entry = (el) =>
    decodeURIComponent(
      new URL(
        el.getAttribute("href"),
        "https://epub.invalid/" + path,
      ).pathname.slice(1),
    );
  if (reading) {
    return [...opf.querySelectorAll("spine itemref")]
      .map((ref) => items.get(ref.getAttribute("idref")))
      .filter(Boolean)
      .map((el) => {
        const name = entry(el);
        if (!files[name]) return "";
        const doc = xml(name);
        doc.querySelectorAll("script,style").forEach((e) => e.remove());
        doc.querySelectorAll("p,br,h1,h2,h3,li").forEach((e) => e.append("\n"));
        return doc.querySelector("body")?.textContent?.trim() || "";
      })
      .filter(Boolean)
      .join("\n\n");
  }
  const cover =
    opf.querySelector('item[properties~="cover-image"]') ||
    items.get(
      opf.querySelector('meta[name="cover"]')?.getAttribute("content"),
    ) ||
    [...items.values()].find((e) =>
      /cover\.(png|jpe?g|webp)$/i.test(e.getAttribute("href")),
    );
  const id = get("identifier") || "";
  return {
    title: get("title"),
    author: get("creator"),
    publisher: get("publisher"),
    language: get("language"),
    year: get("date")?.slice(0, 4),
    contributors: get("contributor"),
    isbn: metadata("ISBN " + id.replace(/^urn:isbn:/i, "")).isbn,
    image: cover && files[entry(cover)],
  };
}
export async function readText(file, format) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  return format === "TXT" ? decode(bytes) : epub(bytes, true);
}
export async function extractDigital(file, format) {
  if (!file.size || file.size > 300 * 1024 ** 2) throw Error("size");
  let m;
  if (audioFormats.includes(format)) m = {};
  else if (format === "PDF") m = await pdf(file);
  else if (format === "TXT") {
    const text = decode(
      new Uint8Array(await file.slice(0, 65536).arrayBuffer()),
    );
    if (text.includes("\0")) throw Error();
    m = metadata(text);
  } else {
    m = epub(new Uint8Array(await file.arrayBuffer()));
    if (m.image) {
      try {
        const img = await createImageBitmap(new Blob([m.image]));
        const c = canvas(img.width, img.height);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        img.close();
        m.cover = c.toDataURL("image/jpeg", 0.82);
      } catch {}
      delete m.image;
    }
  }
  const row = {};
  for (const [key, v] of Object.entries(m))
    if (typeof v === "string" && v.trim())
      row[key] = key === "cover" ? v : v.trim().slice(0, 500);
  row.title ||=
    file.name
      .replace(/\.[^.]+$/, "")
      .replaceAll("_", " ")
      .trim() || file.name;
  return row;
}
