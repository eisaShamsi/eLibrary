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
    await p.click("#sourceTools summary");
    const metadata = ar ? "تحولات المدن الساحلية" : "Coastal transformations";
    await p.setInputFiles("#sourceTools input[type=file]", {
      name: "paper.html",
      mimeType: "text/html",
      buffer: Buffer.from(
        '<meta name="citation_title" content="' +
          metadata +
          '"><meta name="citation_author" content="A. Noor"><meta name="citation_doi" content="10.1234/demo88"><script>throw Error("ran")</script>',
      ),
    });
    await p.waitForSelector("#sourceAdd");
    assert.ok((await p.textContent("#sourcePreview")).includes(metadata));
    await p.route("https://api.crossref.org/**", (r) =>
      r.fulfill({
        json: {
          title: metadata,
          type: "article-journal",
          author: [{ literal: ar ? "نور علي" : "Noor Ali" }],
          issued: { "date-parts": [[2017]] },
        },
      }),
    );
    await p.fill("#sourceTools input:not([type=file])", "10.1234/demo88");
    await p.click("#sourceFetch");
    await p.waitForSelector("#sourceAdd");
    await p.click("#sourceAdd");
    await p.waitForSelector("#ref-DOI", { state: "attached" });
    assert.equal(await p.inputValue("#ref-DOI"), "10.1234/demo88");
    await p.click("#close");
    await open();
    await p.click("#refManager");
    await p.click("#refsAll");
    await p.click("#refFolders summary");
    const name = ar ? "دراسة تاريخ المدن" : "Urban history project";
    await p.fill("#refFolders input", name);
    await p.click("#saveCollection");
    await p.click("#rmScholar");
    await p.waitForSelector("#scText");
    const { PDFDocument } = await import("pdf-lib");
    const pdf = await PDFDocument.create();
    pdf
      .addPage([430, 120])
      .drawText("Cities and trade", { size: 15, x: 24, y: 80 });
    pdf
      .addPage([430, 120])
      .drawText("Ports connect cities to regional markets.", {
        size: 16,
        x: 24,
        y: 65,
      });
    const box = p.locator(".scCard").first();
    await box.locator(".paperReader summary").click();
    await box
      .locator("input[type=file]")
      .setInputFiles({
        name: "demo.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from(await pdf.save()),
      });
    await p.waitForSelector(".paperPage canvas");
    await box.locator(".paperReader .rmRow button").last().click();
    await p.waitForSelector(".paperText:has-text('Ports')");
    await box.locator(".paperText").evaluate((n) => {
      const r = document.createRange();
      r.selectNodeContents(n);
      const s = getSelection();
      s.removeAllRanges();
      s.addRange(r);
      n.dispatchEvent(new MouseEvent("mouseup"));
    });
    await box.locator(".paperReader > button").click();
    await p.waitForSelector(".paperText mark");
    await box
      .locator("textarea")
      .last()
      .fill(
        ar
          ? "راجع أثر الموانئ في التجارة."
          : "Review the role of ports in trade.",
      );
    await p.fill(
      "#scText",
      ar
        ? "ربطت الموانئ المدن بالأسواق الإقليمية. "
        : "Ports linked cities to regional markets. ",
    );
    await box.locator(".insertCite").click();
    await p.selectOption("#scHead select", "3");
    await p.waitForSelector("#liveText:has-text('[1')");
    const { unzipSync, strFromU8 } = await import("fflate");
    const xml = strFromU8(
      unzipSync(await download("#paperWord"))["word/document.xml"],
    );
    assert.doesNotMatch(xml, /⟦|Review the role|راجع أثر|Sec\./);
    assert.match(xml, /2\]/);
    assert.match(xml, /\[1/);
    await p.selectOption("#scHead select", "4");
    await p.click("#scSave");
    await p.waitForSelector("#scHead [role=status]:has-text('✓')");
    await p.click("#close");
    await open();
    await p.click(".rmPlan");
    await p.click("#rmScholar");
    await p.click("#liveDraft summary");
    await p.waitForSelector("#liveText h4");
    assert.equal(await p.inputValue("#scHead select"), "4");
    assert.ok(
      (await box.locator("textarea").first().inputValue()).includes("Ports"),
    );
    await p.click("#close");
    assert.deepEqual(before, await snapshot());
    await upload(
      "copy.json",
      JSON.stringify([{ ...data[0], publisher: "Demo Press" }]),
    );
    await p.uncheck("#skip");
    await p.click("#confirm");
    await p.waitForSelector("dialog", { state: "hidden" });
    await open();
    await p.click("#refManager");
    await p.click("#refDuplicates summary");
    await p.click("#refMerge");
    assert.equal(
      await p.inputValue("dialog input[name=publisher]"),
      "Demo Press",
    );
    await p.click("#close");
    assert.deepEqual(errors, []);

    await p.close();
  }
} finally {
  await b.close();
  server.httpServer.close();
}
