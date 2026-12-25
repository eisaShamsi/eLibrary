import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { preview } from "vite";
import { chromium } from "playwright";
import { PDFDocument } from "pdf-lib";
import { zipSync, strToU8 } from "fflate";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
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
    "العنوان: مدخل إلى التاريخ\nالمؤلف: باحث\nالناشر: دار العلم\nlocal-only-sentence",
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
    if (expected)
      assert.ok(
        (await p.innerText(".digitalReader article")).includes(expected),
      );
    else {
      assert.equal(await p.inputValue("[name=isbn]"), "9780306406157");
      assert.match(
        await p.getAttribute(".digitalReader iframe", "src"),
        /^blob:/,
      );
    }
    await p.click(".digitalReader button");
    await p.click("#close");
  }
  await p.click(".card");
  await p.fill("[name=title]", "Revised PDF");
  await p.click("form .actions button");
  await p.waitForSelector(".card:has-text('Revised PDF')");
  await p.click("#digitalAdd");
  await p.click("#pickLink");
  await p.fill("#digitalURL", "https://shamela.ws/book/2");
  assert.equal(await p.inputValue("#digitalTitle"), "النوازل في الرضاع");
  await p.click("#digitalLink button");
  await p.waitForSelector(".card:has-text('النوازل')");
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
  await peer.click("[data-kind=digital]");
  assert.equal(await peer.locator(".card").count(), 4);
  await peer.click(".card:has-text('Revised PDF')");
  await peer.setInputFiles("#digitalAccess input", textFile);
  await peer.waitForSelector("#digitalAccess small:has-text('مختلف')");
  await peer.setInputFiles("#digitalAccess input", pdfFile);
  await peer.waitForSelector("#digitalAccess small:has-text('private-name')");
  await peer.click("#digitalOpen");
  await peer.waitForSelector(".digitalReader iframe");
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
