import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { preview } from "vite";
import { chromium } from "playwright";
import { PDFDocument } from "pdf-lib";
import { zipSync, strToU8 } from "fflate";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { compileQuery } from "./query.js";
const expr = compileQuery(
  '"New York" AND art NOT museum OR 東京',
  true,
  true,
  true,
);
assert.equal([...expr("new YORK art")].length, 2);
assert.equal([...expr("New York art museum")].length, 0);
assert.equal([...expr("東京")].length, 1);
assert.equal(compileQuery("book AND", true, false, true), null);
import { matcher, pageMatches } from "./passages.js";
for (const [query, source] of [
  ["cafe", "CAFÉ"],
  ["الى التاريخ", "إِلـى التّاريخ"],
  ["123", "۱۲٣"],
  ["東京", "東京"],
  ["हिन्दी", "हिन्दी"],
  ["strasse", "Straße"],
  ["한국", "한국"],
]) {
  const text = "📚 " + source + "!";
  const [hit] = matcher(query, true, true)(text);
  assert.equal(text.slice(hit.from, hit.to), source);
}
assert.equal([...matcher("art", true, true)("partial")].length, 0);
assert.equal([...matcher("cafe", false)("café")].length, 0);
const split = ["line one across ", "two pages"];
assert.equal([...pageMatches(matcher("across two", true), split, 1)].length, 1);
assert.equal([...pageMatches(matcher("two", true), split, 1)].length, 0);
assert.equal([...pageMatches(matcher("two", true), split, 2)].length, 1);
import { bookURL, portableDigital } from "./digital-record.js";
assert.equal(bookURL("javascript:alert(1)"), "");
assert.equal(
  portableDigital({ format: "Web", url: "file:///secret" }),
  undefined,
);
const pdf = await PDFDocument.create();
pdf.setTitle("Sample PDF");
pdf.setAuthor("Writer");
pdf.addPage().drawText("ISBN 9780306406157");
const pdfFile = {
  name: "private-name.pdf",
  mimeType: "application/pdf",
  buffer: Buffer.from(await pdf.save()),
};
const textFile = {
  name: "private-name.txt",
  mimeType: "text/plain",
  buffer: Buffer.from(
    "العنوان: مدخل إلى التاريخ\nالمؤلف: باحث\nالناشر: دار العلم\nlocal-only-sentence CAFÉ 東京 <i>Test</i>",
  ),
};
const epub = {
  name: "book.epub",
  mimeType: "application/epub+zip",
  buffer: Buffer.from(
    zipSync({
      "META-INF/container.xml": strToU8(
        '<container><rootfiles><rootfile full-path="o/content.opf"/></rootfiles></container>',
      ),
      "o/content.opf": strToU8(
        '<package xmlns:dc="urn:dc"><metadata><dc:title>Digital EPUB</dc:title><dc:creator>Editor</dc:creator></metadata><manifest><item id="first" href="chapter.xhtml"/><item id="cover" properties="cover-image" href="cover.png"/></manifest><spine><itemref idref="first"/></spine></package>',
      ),
      "o/chapter.xhtml": strToU8(
        '<html xmlns="http://www.w3.org/1999/xhtml"><body><p>Chapter one</p><script>evil()</script></body></html>',
      ),
      "o/cover.png": new Uint8Array(await readFile("public/riwaq-180.png")),
    }),
  ),
};
const server = await preview({
  base: "/eLibrary/",
  preview: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
const errors = [];
async function device() {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(30000);
  p.on("pageerror", (e) => errors.push(e.message));
  await p.addInitScript(() => {
    localStorage.multiSourceBooks = "off";
  });
  await p.goto(server.resolvedUrls.local[0]);
  return p;
}
try {
  const p = await device();
  const raster = await p.evaluate(async () => {
    await document.fonts.ready;
    const canvas = document.createElement("canvas");
    canvas.width = 1300;
    canvas.height = 380;
    const c = canvas.getContext("2d");
    c.fillStyle = "white";
    c.fillRect(0, 0, 1300, 380);
    c.fillStyle = "black";
    c.textAlign = "center";
    c.font = '68px "Noto Sans Arabic Variable",sans-serif';
    c.fillText("تاريخ المكتبات العربية", 650, 150);
    c.font = "74px sans-serif";
    c.fillText("LIBRARY TEST", 650, 295);
    return canvas.toDataURL().split(",")[1];
  });
  const image = await pdf.embedPng(Buffer.from(raster, "base64"));
  pdf
    .addPage([1300, 380])
    .drawImage(image, { x: 0, y: 0, width: 1300, height: 380 });
  pdfFile.buffer = Buffer.from(await pdf.save());
  await p.click("#add");
  await p.fill("[name=title]", "Paper");
  await p.click("form .actions button");
  await p.waitForSelector(".card:has-text('Paper')");
  await p.click("[data-kind=digital]");
  await p.click("#digitalAdd");
  await p.check("#digitalCopy");
  await p.setInputFiles("#digitalFiles", [
    pdfFile,
    textFile,
    epub,
    { ...textFile, name: "another.txt" },
    { ...epub, buffer: Buffer.from("invalid") },
  ]);
  await p.waitForSelector("#digitalDone");
  assert.match(await p.innerText("#digitalStatus"), /أضيف 3 · مكرر 1 · تعذّر 1/);
  await p.click("#digitalDone");
  await p.waitForSelector('.card:has-text("Sample PDF")');
  assert.equal(await p.locator(".card").count(), 3);
  assert.equal(await p.locator(".card img").count(), 2);
  await p.reload();
  await p.click("[data-kind=digital]");
  await p.click("#searchBooks");
  const search = async (term) => {
    await p.fill("#passageQuery", term);
    await p.press("#passageQuery", "Enter");
    await p.waitForSelector("#passages button.primary:enabled");
  };
  await p.selectOption("#passageScope", "file");
  await search("cafe");
  assert.equal(await p.innerText("#passages mark"), "CAFÉ");
  assert.equal(await p.locator("#passages li i").count(), 0);
  await p.click("#passages li button");
  await p.waitForSelector(".digitalReader article mark");
  assert.equal(await p.innerText(".digitalReader article mark"), "CAFÉ");
  await p.click(".digitalReader button");
  await search("chapter one");
  assert.equal(await p.innerText("#passages mark"), "Chapter one");
  await search("9780306406157");
  assert.equal(await p.innerText("#passages mark"), "9780306406157");
  assert.match(await p.innerText("#passages .limitations"), /صفحات بلا نص/);
  await p.click("#passages li button");
  await p.waitForSelector(".digitalReader canvas");
  await p.click("#nextPage");
  await p.waitForFunction(
    () => document.querySelector(".digitalReader input").value === "2",
  );
  await p.click(".digitalReader button");
  assert(
    !(await p.evaluate(() =>
      Object.keys(localStorage).some((k) => k.startsWith("riwaq.position.")),
    )),
  );
  await p.click("#textIndex summary");
  await p.check("#textIndex input");
  assert.equal(
    await p
      .locator("#textIndex .ocrLanguages select:first-of-type")
      .first()
      .locator("option")
      .count(),
    18,
  );
  await p.locator("#textIndex .ocrLanguages select").first().selectOption("fra");
  await p.click("#buildIndex");
  await p.waitForSelector("#buildIndex:enabled", { timeout: 60000 });
  assert.match(
    await p.innerText("#textIndex [role=status]"),
    /3\s*\/\s*3.*OCR 1/,
  );
  await p.click("#textIndex summary");
  await p.click("#queryOptions summary");
  await p.fill("#byAuthor", "Writer");
  await p.check("#boolean");
  await search("LIBRARY AND TEST NOT absent");
  await p.waitForSelector("#passages li mark");
  assert.match(await p.innerText("#passages li"), /OCR/);
  await p.locator("#passages li summary").first().click();
  await p.locator("#passages li details button").first().click();
  await p.waitForSelector("#passages li details small:not(:empty)");
  await p.reload();
  await p.click("[data-kind=digital]");
  await p.click("#searchBooks");
  await search("library");
  assert.match(await p.innerText("#passages li"), /OCR/);
  await p.click("#textIndex summary");
  p.once("dialog", (d) => d.accept());
  await p.click("#clearIndex");
  await p.waitForSelector("#textIndex [role=status]:not(:empty)");
  await p.click("#quotes summary");
  await p.waitForSelector("#quotes p");
  assert.match(await p.innerText("#quotes p"), /Writer.*Sample PDF.*2/s);
  const risDownload = p.waitForEvent("download");
  await p.click("#saveRIS");
  const ris = await readFile(await (await risDownload).path(), "utf8");
  assert.match(ris, /TI  - Sample PDF/);
  assert.match(ris, /N2  - .*LIBRARY/i);
  await search("LIBRARY");
  assert.equal(await p.locator("#passages li").count(), 0);
  await p.selectOption("#passageScope", "notes");
  await search("chapter");
  assert.equal(await p.locator("#passages li").count(), 0);
  await p.click("#close");
  for (const [format, expected] of [
    ["TXT", "local-only-sentence"],
    ["EPUB", "Chapter one"],
    ["PDF", ""],
  ]) {
    await p.selectOption("#digitalFilter", format);
    assert.equal(await p.locator(".card").count(), 1);
    await p.click(".card");
    await p.click("#digitalOpen");
    await p.waitForSelector(".digitalReader");
    await p.click("#findBook");
    await p.fill("#phrase", expected || "9780306406157");
    await p.press("#phrase", "Enter");
    await p.waitForSelector(".insideSearch mark");
    assert.equal(
      await p.innerText(".insideSearch mark"),
      expected || "9780306406157",
    );
    if (format === "TXT") {
      await p.fill("#phrase", "الى التاريخ");
      await p.press("#phrase", "Enter");
      await p.waitForSelector(".insideSearch mark");
      assert.equal(await p.innerText(".insideSearch mark"), "إلى التاريخ");
    }
    await p.click("#findBook");
    if (expected)
      assert.ok(
        (await p.innerText(".digitalReader article")).includes(expected),
      );
    else {
      await p.click("#nextPage");
      await p.waitForFunction(
        () => document.querySelector(".digitalReader input").value === "2",
      );
      await p.click(".digitalReader button");
      await p.click("#digitalOpen");
      await p.waitForSelector(".digitalReader canvas");
      assert.equal(await p.inputValue(".digitalReader input"), "2");
      assert.equal(await p.inputValue("[name=isbn]"), "9780306406157");
      const link = p.locator(".digitalReader a");
      assert.match(await link.getAttribute("href"), /^blob:/);
      assert.equal(await link.getAttribute("target"), "_blank");
      assert.equal(await link.getAttribute("rel"), "noopener noreferrer");
      assert.deepEqual(
        await link.evaluate(async (a) => {
          const pdf = await (await fetch(a.href)).blob();
          return [pdf.type, await pdf.slice(0, 5).text()];
        }),
        ["application/pdf", "%PDF-"],
      );
    }
    await p.click(".digitalReader button");
    await p.click("#close");
  }
  await p.click(".card");
  await p.click("#pageOCR summary");
  await p.fill("#scanPage", "2");
  await p.click("#runOCR");
  await p.waitForSelector("#pageText", { timeout: 45000 });
  const text = await p.inputValue("#pageText");
  assert.match(text, /[ء-ي]{3}/);
  assert.match(text, /LIBRARY/i);
  assert.equal(await p.inputValue("[name=title]"), "Sample PDF");
  await p.selectOption("#ocrResults select", "contents");
  await p.locator("#ocrResults button").first().click();
  assert.equal(await p.inputValue("[name=contents]"), text);
  await p.click("#relatedCopies summary");
  await p.fill("#relatedQuery", "Paper");
  await p.click("#relatedResults button");
  await p.waitForSelector("#relatedCurrent:has-text('Paper')");
  await p.fill("[name=title]", "Revised PDF");
  await p.click("form .actions button");
  await p.waitForSelector(".card:has-text('Revised PDF')");
  await p.click("#digitalAdd");
  await p.click("#pickLink");
  await p.fill("#digitalURL", "https://shamela.ws/book/2");
  assert.equal(await p.inputValue("#digitalTitle"), "النوازل في الرضاع");
  await p.click("#digitalLink button");
  await p.waitForSelector(".card:has-text('النوازل')");
  async function verify(page, state) {
    await page.click("#moreDesk");
    await page.click("#health");
    await page.click("#digitalHealth");
    await page.click("#verifyFiles");
    await page.waitForSelector("#fileProgress:has-text('اكتمل')");
    await page.selectOption("#fileFilter", state);
    assert.equal(await page.locator("#hList button").count(), 3);
    await page.click("#close");
  }
  await verify(p, "ok");
  await p.click("#settings");
  await p.selectOption("#cloudService", "0");
  const download = p.waitForEvent("download");
  await p.click("#shareCloud");
  const path = await (await download).path();
  const raw = await readFile(path, "utf8");
  assert.doesNotMatch(raw, /private-name|local-only-sentence/);
  const peer = await device();
  await peer.click("#settings");
  peer.once("dialog", (d) => d.accept());
  await peer.setInputFiles("#cloudFile", path);
  await peer.waitForSelector(".card:has-text('Revised PDF')", {
    state: "attached",
  });
  await peer.click("#done");
  await verify(peer, "absent");
  await peer.click("#discover");
  await peer.click("#ideas button:has-text('النسخ المرتبطة')");
  await peer.click("#suggestions summary");
  assert.match(await peer.innerText("#suggestions"), /Paper/);
  assert.match(await peer.innerText("#suggestions"), /Revised PDF/);
  await peer.click("#close");
  await peer.click("[data-kind=digital]");
  assert.equal(await peer.locator(".card").count(), 4);
  await peer.click("#searchBooks");
  await peer.selectOption("#passageScope", "file");
  await peer.fill("#passageQuery", "Chapter one");
  await peer.press("#passageQuery", "Enter");
  await peer.waitForSelector("#passages .primary:enabled");
  assert.match(await peer.innerText("#passages .limitations"), /تعذّرت قراءتها/);
  assert.equal(await peer.locator("#passages li").count(), 0);
  await peer.selectOption("#passageScope", "contents");
  await peer.fill("#passageQuery", "library");
  await peer.press("#passageQuery", "Enter");
  await peer.waitForSelector("#passages mark");
  assert.match(await peer.innerText("#passages ol"), /Revised PDF/);
  await peer.click("#close");
  await peer.click(".card:has-text('Revised PDF')");
  await peer.setInputFiles("#digitalAccess input", textFile);
  await peer.waitForSelector("#digitalAccess small:has-text('مختلف')");
  await peer.setInputFiles("#digitalAccess input", pdfFile);
  await peer.waitForSelector("#digitalAccess small:has-text('private-name')");
  await peer.click("#digitalOpen");
  await peer.waitForSelector(".digitalReader canvas");
  await peer.click(".digitalReader button");
  await peer.click("#close");
  await peer.click("#digitalAdd");
  await peer.click("#pickLink");
  await peer.fill(
    "#digitalURL",
    "https://www.neelwafurat.com/itempage.aspx?id=10",
  );
  assert.equal(await peer.inputValue("#digitalSource"), "نيل وفرات");
  await peer.click("#close");
  const folder = await mkdtemp(join(tmpdir(), "digital-library-"));
  try {
    await mkdir(join(folder, "section"));
    await writeFile(join(folder, "section", "chapter.txt"), "Title: Chapters");
    await writeFile(join(folder, "copy.pdf"), pdfFile.buffer);
    await writeFile(join(folder, "ignored.jpg"), "skip");
    await peer.click("#digitalAdd");
    await peer.waitForSelector("#pickFolder");
    await peer.setInputFiles("#digitalFolder", folder);
    await peer.waitForSelector("#digitalDone");
    assert.match(
      await peer.innerText("#digitalStatus"),
      /أضيف 1 · مكرر 1 · تعذّر 0/,
    );
    await peer.click("#digitalDone");
    await peer.waitForSelector(".card:has-text('Chapters')");
    await peer.click('[data-kind=""]');
    await peer.waitForSelector(".card:has-text('Paper')");
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
  assert.deepEqual(errors, []);
  console.log(
    "Digital import, duplicate detection, opening, platform link, cloud isolation and relink passed",
  );
} finally {
  await browser.close();
  await server.close();
}
