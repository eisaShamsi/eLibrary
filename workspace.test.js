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
    await p.click("#refManager");
    await p.waitForSelector("#clipperZip");
    assert.ok(
      (await download("#clipperZip")).subarray(0, 2).toString() === "PK",
    );
    await p.click("#refsAll");
    await p.click("#refFolders summary");
    await p.fill(
      "#refFolders input",
      ar ? "المدن والتجارة" : "Cities and trade",
    );
    await p.click("#saveCollection");
    await p.click("#rmWorkspace");
    await p.waitForSelector("#scText");
    const path = ar ? "التاريخ / التجارة البحرية" : "History / Maritime trade";
    await p.fill(".wsPath", path);
    await p.locator(".wsColors button").nth(1).click();
    const { PDFDocument } = await import("pdf-lib");
    const pdf = await PDFDocument.create();
    pdf
      .addPage([400, 195])
      .drawText("Ports and cities", { size: 24, x: 20, y: 145 });
    pdf
      .getPages()[0]
      .drawText("Ports connect cities to regional markets.", {
        size: 16,
        x: 20,
        y: 91,
      });
    await p.setInputFiles(".paperReader input[type=file]", {
      name: "demo.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(await pdf.save()),
    });
    await p.waitForSelector(".paperText:has-text('Ports')");
    await p.locator(".paperText").evaluate((n) => {
      const r = document.createRange();
      r.setStart(n.firstChild, n.textContent.indexOf("Ports connect"));
      r.setEnd(n.firstChild, n.textContent.length);
      const s = getSelection();
      s.removeAllRanges();
      s.addRange(r);
      n.dispatchEvent(new MouseEvent("mouseup"));
    });
    await p.click(".paperReader > button");
    await p.waitForSelector(".paperText mark");
    assert.equal(
      await p
        .locator("mark")
        .last()
        .evaluate((n) => getComputedStyle(n).backgroundColor),
      "rgb(168, 226, 203)",
    );
    await p
      .locator(".scCard textarea")
      .last()
      .fill(ar ? "قارن بين طرق البحر والبر." : "Compare land and sea routes.");
    await p.fill(
      "#scText",
      ar ? "ربطت الموانئ المدن بالأسواق. " : "Ports linked cities to markets. ",
    );
    await p.click(".insertCite");
    await p.waitForSelector("#liveText h4");
    await p.click("#liveDraft summary");
    const claim = ar
      ? "ازدادت حركة التجارة في الموانئ بنسبة 25% خلال العقد الأخير."
      : "Trade through ports increased by 25% in the last decade.";
    await p.fill("#scText", (await p.inputValue("#scText")) + "\n" + claim);
    await p.click("#wsTab1");
    await p.waitForSelector(".wsLink button");
    await p.click("#wsTab2");
    await p.waitForSelector(".wsIssue");
    assert.ok((await p.textContent("#wsView")).includes("25%"));
    await p.locator(".wsIssue").filter({ hasText: "25%" }).first().click();
    assert.ok(await p.locator("#scText").evaluate((n) => n.selectionStart > 0));
    await p.click("#scSave");
    await p.waitForSelector("#scHead [role=status]:has-text('✓')");
    await p.click("#close");
    await open();
    await p.click(".rmPlan");
    await p.click("#rmWorkspace");
    await p.waitForSelector(".wsPath");
    assert.equal(await p.inputValue(".wsPath"), path);
    assert.equal(
      await p.locator(".wsColors button").nth(1).getAttribute("aria-pressed"),
      "true",
    );
    await p.click("#wsTab0");
    await p.waitForSelector("#wsView details details");
    assert.ok(
      await p.evaluate(
        () =>
          document.querySelector("dialog").scrollWidth <=
          document.querySelector("dialog").clientWidth + 2,
      ),
    );
    await p.click("#close");
    assert.deepEqual(before, await snapshot());
    assert.deepEqual(errors, []);

    await p.close();
  }
} finally {
  await b.close();
  server.httpServer.close();
}
