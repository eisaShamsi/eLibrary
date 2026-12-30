import { preview } from "vite";
import { chromium } from "playwright";
import { PDFDocument, rgb } from "pdf-lib";
import { zipSync, strToU8 } from "fflate";
import assert from "node:assert/strict";
import { transfer } from "./goal-sync.js";
import { historyRank, recentDays } from "./reading-life.js";
const targets = { daily: 12, annual: 2600 };
let payload;
const mock = {
  async asset() {
    return payload && { size: payload.size, read: () => payload };
  },
  async putAsset(file) {
    payload = file;
  },
};
const ok = () => true;
await transfer(mock, 1, { ...targets, topic: "private", today: 2 }, ok, ok);
assert.deepEqual(JSON.parse(await payload.text()), {
  version: 1,
  library: 1,
  ...targets,
});
assert.deepEqual(await transfer(mock, 1, null, ok, ok), targets);
await assert.rejects(transfer(mock, 2, null, ok, ok));
assert.equal(recentDays(new Date(2028, 2, 1))[26], "2028-02-29");
const rank = historyRank(
  [{ title: "Cities", digital: { hash: "a" } }],
  [{ hash: "a", ms: 60000 }],
  (s) => s,
);
assert(rank({ title: "Cities today" }) > rank({ title: "Art" }));
const server = await preview({
  base: "/eLibrary/",
  preview: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  for (const lang of ["ar", "en"]) {
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      serviceWorkers: "block",
    });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("dialog", (d) => d.accept());
    p.setDefaultTimeout(30000);
    await p.route("https://**/*", (r) => r.abort());
    await p.addInitScript((l) => {
      localStorage.lang = l;
      localStorage.multiSourceBooks = "off";
      window.showDirectoryPicker = () => navigator.storage.getDirectory();
    }, lang);
    await p.goto(server.resolvedUrls.local[0]);

    const pdf = await PDFDocument.create();
    pdf.setTitle("Coastal cities");
    const page = pdf.addPage([400, 460]);
    page.drawRectangle({
      x: 0,
      y: 300,
      width: 400,
      height: 160,
      color: rgb(0.04, 0.28, 0.27),
    });
    page.drawText("COASTAL CITIES", {
      x: 26,
      y: 370,
      size: 30,
      color: rgb(1, 0.91, 0.7),
    });
    page.drawText("Ports connect people and ideas.", {
      x: 24,
      y: 245,
      size: 19,
    });
    pdf.addPage().drawText("The second port");
    const epub = {
      name: "Garden.epub",
      mimeType: "application/epub+zip",
      buffer: Buffer.from(
        zipSync({
          "META-INF/container.xml": strToU8(
            '<container><rootfiles><rootfile full-path="content.opf"/></rootfiles></container>',
          ),
          "content.opf": strToU8(
            '<package xmlns:dc="urn:dc"><metadata><dc:title>Garden</dc:title></metadata><manifest><item id="ch" href="chapter.xhtml" media-type="application/xhtml+xml"/></manifest><spine><itemref idref="ch"/></spine></package>',
          ),
          "chapter.xhtml": strToU8(
            '<html xmlns="http://www.w3.org/1999/xhtml"><body><p>Reading the garden</p><p>حديقة القراءة</p><p>Seeds travel from garden to garden.</p></body></html>',
          ),
        }),
      ),
    };
    await p.click("[data-kind=digital]");
    await p.click("#digitalAdd");
    await p.check("#digitalCopy");
    await p.setInputFiles("#digitalFiles", [
      {
        name: "Cities.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from(await pdf.save()),
      },
      epub,
    ]);
    await p.click("#digitalDone");
    for (const [title, word] of [
      ["Coastal cities", "Ports"],
      ["Garden", "حديقة"],
    ]) {
      await p.click('.card:has-text("' + title + '")');
      await p.click("#digitalOpen");
      await p.click("#zoomIn");
      assert.equal(await p.innerText("#zoomReset"), "125%");
      await p.click("#readPause");
      await p.click("#readPause");
      if (title === "Coastal cities") await p.click("#zoomReset");
      await p.click("#readerNotes");
      await p.waitForFunction(
        (w) => document.querySelector("#markText")?.textContent.includes(w),
        word,
      );
      await p.evaluate((w) => {
        const node = document.querySelector("#markText").firstChild;
        const i = node.textContent.indexOf(w);
        getSelection().setBaseAndExtent(node, i, node, i + w.length);
      }, word);
      await p.waitForSelector("#keepMark:enabled");
      await p.fill(
        "#readDrawer textarea",
        lang === "ar" ? "مراجعة المصدر" : "Review the source",
      );
      await p.click("#keepMark");
      await p.waitForSelector("#markText mark");
      await p.click("#keepPlace");
      await p.waitForSelector("#markList>div:nth-child(2)");
      if (title === "Coastal cities") await p.click("#zoomReset");
      await p.click(".digitalReader header button");
      await p.waitForSelector(".digitalReader", { state: "detached" });
      await p.click("#digitalOpen");
      await p.click("#readerNotes");
      await p.waitForSelector("#markText mark");
      assert.equal(await p.innerText("#markText mark"), word);
      await p.click(".digitalReader header button");
      await p.click("#close");
    }
    await p.click("#daily summary");
    await p.click("#habitPanel summary");
    await p.waitForSelector(".habitGrid button");
    assert.equal(await p.locator(".habitGrid button").count(), 28);
    assert.equal(await p.isChecked("#habitPanel input"), false);
    await p.check("#habitPanel input");
    assert.equal(await p.locator(".habitGrid [data-heat='1']").count(), 1);

    await p.click("#daily summary");
    await p.click("#settings");
    await p.click("#linkFolder");
    await p.waitForSelector(
      "#cloudState:has-text('✓'),#cloudState:has-text('آخر مزامنة'),#cloudState:has-text('Last folder sync')",
    );
    await p.check("#enableReading");
    await p.click("#done");
    await p.click("#daily summary");
    for (const [k, n] of [
      ["daily", "25"],
      ["annual", "2000"],
    ])
      await p.fill("#daily [name=" + k + "]", n);
    await p.click("#daily .primary");
    await p.click("#sendGoals");
    await p.waitForSelector(".goalTransfer span:has-text('✓')");
    await p.fill("#daily [name=daily]", "10");
    await p.click("#daily .primary");
    await p.click("#getGoals");
    await p.waitForFunction(
      () => document.querySelector("#daily [name=daily]").value === "25",
    );

    await p.click("#daily summary");
    await p.click("#moreDesk");
    await p.click("#roadmaps");
    await p.click("#refManager");
    await p.click("#refsAll");
    await p.click("#refFolders summary");
    await p.fill(
      "#refFolders input",
      lang === "ar" ? "مشروع القراءة" : "Reading study",
    );
    await p.click("#saveCollection");
    await p.click("#rmWorkspace");
    await p.click("#importHighlights");
    await p.waitForSelector("#scSearch blockquote");

    await p.locator("#scSearch blockquote + p + button").first().click();
    await p.waitForSelector(".scCard:visible");
    assert(
      await p
        .locator(".scCard:visible textarea")
        .evaluateAll((ns) =>
          ns.some((n) => ["Ports", "حديقة"].includes(n.value)),
        ),
    );
    assert.deepEqual(errors, []);
    await p.close();
  }
  console.log(
    "Reading sessions, goals, PDF and EPUB notes and research import passed",
  );
} finally {
  await browser.close();
  server.httpServer.close();
}
