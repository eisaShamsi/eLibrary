import { unzipSync, strFromU8 } from "fflate";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { preview } from "vite";
import { chromium } from "playwright";
const server = await preview({
  base: "/eLibrary/",
  preview: { host: "127.0.0.1", port: 0 },
});
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  for (const lang of ["ar", "en"]) {
    const p = await b.newPage({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 1.4,
      serviceWorkers: "block",
    });
    const ar = lang === "ar";
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("dialog", (d) => d.accept(d.type() === "prompt" ? "2" : undefined));
    p.setDefaultTimeout(20000);
    await p.route("https://**/*", (r) => r.abort());
    await p.addInitScript((lang) => {
      localStorage.multiSourceBooks = "off";
      localStorage.lang = lang;
    }, lang);
    await p.goto(server.resolvedUrls.local[0]);
    const title = ar ? "مدخل إلى تاريخ المدن" : "Introduction to urban history",
      topic = ar ? "المدن" : "urban";
    const names = ar
      ? [
          title,
          "المدن والأسواق",
          "المدن والقوافل",
          "المدن والموانئ",
          "المدن والسفن",
          "تحليل المدن",
        ]
      : [
          title,
          "Urban markets",
          "Urban caravans",
          "Urban ports",
          "Urban shipping",
          "Advanced urban studies",
        ];
    const series = ar
      ? ["طرق البر", "طرق البحر"]
      : ["Land routes", "Sea routes"];
    const data = names.map((title, i) => ({
      type: i === 5 ? "article-journal" : "book",
      id: String(i + 1),
      title,
      author: [
        {
          literal: (ar
            ? ["نور علي", "فهد سالم", "علي نور"]
            : ["Noor Ali", "Fahd Salem", "Ali Noor"])[i % 3],
        },
      ],
      issued: { "date-parts": [[2014 + i]] },
      "collection-title": i && i < 5 ? series[i > 2 ? 1 : 0] : "",
      DOI: "10.1234/demo" + i,
      note: "private-note",
      attachment: "private-link",
    }));
    async function upload(name, str) {
      await p.click("#transfer");
      await p.setInputFiles("#import", {
        name,
        mimeType: "text/plain",
        buffer: Buffer.from(str),
      });
      await p.waitForSelector("#confirm");
      assert.equal(await p.isChecked("#covers"), false);
    }
    await upload("demo.json", JSON.stringify(data));
    await p.click("#confirm");
    await p.waitForSelector('.card:has-text("' + title + '")');
    async function download(button) {
      const pending = p.waitForEvent("download");
      await p.click(button);
      return readFile(await (await pending).path());
    }
    async function snapshot() {
      await p.click("#settings");
      const state = JSON.parse(await download("#shareCloud"));
      await p.click("#close");
      assert.equal(state.rows.length, 6);
      return state.rows;
    }
    const before = await snapshot();
    assert.doesNotMatch(JSON.stringify(before), /private-note|private-link/);
    async function open() {
      await p.click("#moreDesk");
      await p.click("#roadmaps");
    }
    await open();
    await p.click("#smartMap");
    await p.fill("#mapTopic", topic);
    await p.click("#smartFind");
    await p.waitForSelector("#smartSave");
    assert.equal(await p.locator("#smartReview section").count(), 6);
    await p.route("https://openlibrary.org/search.json**", (r) =>
      r.fulfill({
        json: {
          docs: [
            { key: "/works/OL1W", title: title },
            { key: "/works/OL2W", title: ar ? "أطلس المدن" : "Urban atlas" },
          ],
        },
      }),
    );
    await p.click("#smartSummary summary");
    await p.click("#mapOnline");
    await p.check(".gapChoice input");
    await p.click("#smartSave");
    await p.waitForSelector("#mapPoster");
    assert.equal(await p.locator(".mapLane").count(), 2);
    assert.equal(await p.locator(".mapGaps p").count(), 1);
    assert.equal((await download("#mapPDF")).subarray(0, 4).toString(), "%PDF");
    assert.equal((await download("#mapPNG")).subarray(1, 4).toString(), "PNG");
    await p.click("#close");
    await open();
    await p.click(".rmPlan");
    await p.click("#rmMap");
    await p.waitForSelector(".mapGaps");
    await p.click("#close");
    await open();
    await p.click("#refManager");
    await p.fill("#refQuery", "10.1234/demo0");
    await p.click("#refsAll");
    await p.fill("#refQuery", "10.1234/demo1");
    await p.click("#refsAll");
    await p.fill("#refQuery", "");
    await p.click("#refResults summary");
    await p.locator("#refFilter select").last().selectOption("MLA");
    await p.waitForSelector("#refResults strong:has-text('MLA')");
    const doc = unzipSync(await download("#refsDoc"));
    const xml = strFromU8(doc["word/document.xml"]);
    assert.ok(xml.includes(ar ? title : "Introduction to Urban History"));
    assert.ok(xml.includes("10.1234/demo1"));
    const ris = await download("#refsRis"),
      bib = await download("#refsBib"),
      csl = await download("#refsCsl");
    assert.ok(bib.toString().includes(title));
    assert.equal(JSON.parse(csl).length, 2);
    await p.click("#close");
    for (const [ext, str] of [
      ["ris", ris],
      ["bib", bib],
      ["json", csl],
    ]) {
      await upload("test." + ext, str);
      assert.ok(await p.isChecked("#skip"));
      assert.match(await p.textContent("#confirm"), /\(0\)/);
      if (ext === "bib") {
        await p.click(".duplicates summary");
      }
      await p.click("#close");
    }
    assert.deepEqual(before, await snapshot());
    assert.deepEqual(errors, []);

    await p.close();
  }
} finally {
  await b.close();
  server.httpServer.close();
}
