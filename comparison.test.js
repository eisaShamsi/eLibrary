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
    await p.click("#refsAll");
    await p.click("#refFolders summary");
    await p.fill(
      "#refFolders input",
      ar ? "المدن والتجارة" : "Cities and trade",
    );
    await p.click("#saveCollection");
    await p.click("#rmWorkspace");
    await p.waitForSelector("#scText");
    const claim = ar
      ? "هل كانت الموانئ المحرّك الأهم للتجارة؟"
      : "Were ports the main driver of trade?";
    await p.locator("#scOutline input").last().fill(claim);
    const intro = ar ? "طرق التجارة" : "Trade routes";
    await p.fill("#scText", intro);
    const active = p.locator(".scCard:visible");
    const other = names.find((x) => x !== names[0]);
    const second = (
      await active.locator("strong").first().innerText()
    ).includes(other)
      ? names[0]
      : other;
    await p.click("#scAdd");
    await active.locator("input:not(.wsPath)").first().fill(second);
    await active
      .getByRole("button")
      .filter({ hasText: second })
      .first()
      .click();
    await p.selectOption("#wsPick", "0");
    await p.selectOption("#wsParallel", "1");
    const { PDFDocument } = await import("pdf-lib");
    for (const [i, line] of [
      "Ports connected cities to markets.",
      "Land routes carried more goods.",
    ].entries()) {
      const pdf = await PDFDocument.create();
      pdf.addPage([360, 146]).drawText(line, { size: 16, x: 20, y: 90 });
      const r = p.locator(".paperReader").nth(i);
      await r
        .locator("input[type=file]")
        .setInputFiles({
          name: "source" + i + ".pdf",
          mimeType: "application/pdf",
          buffer: Buffer.from(await pdf.save()),
        });
      const text = r.locator(".paperText");
      await text.filter({ hasText: line }).waitFor();
      await text.evaluate((n) => {
        const s = getSelection();
        s.removeAllRanges();
        const range = document.createRange();
        range.selectNodeContents(n);
        s.addRange(range);
        n.dispatchEvent(new MouseEvent("mouseup"));
      });
      await r.locator(":scope > button").click();
      await r.locator("mark").waitFor();
      await active
        .locator("select")
        .last()
        .selectOption(String(i + 1));
      await active
        .locator("textarea")
        .last()
        .fill(
          (ar
            ? ["دور الموانئ", "حجم النقل البري"]
            : ["Role of ports", "Volume of land trade"])[i],
        );
      await active.locator("input[type=checkbox]").check();
    }
    assert.equal(await p.locator(".paperReader:visible").count(), 2);
    await p.click("#wsTab3");
    await p.selectOption("#cmpScope", "0");
    assert.equal(await p.locator(".cmpRow").count(), 2);
    await p.locator(".cmpCheck").first().check();
    await p.locator(".cmpCheck").last().check();
    const conclusion = ar
      ? "ربطت الموانئ المدن بالأسواق، فيما تشير المقارنة إلى أهمية حجم النقل البري."
      : "Ports linked cities to markets, but trade volumes also point to the importance of land routes.";
    await p.fill("#cmpText", conclusion);
    await p.click("#cmp2");
    assert.ok(
      (await p.textContent("#cmpBody")).includes(
        ar ? "تعارض محتمل" : "Possible disagreement",
      ),
    );
    await p.click("#cmp1");
    const years = await p.locator("#cmpBody h3").allTextContents();
    assert.equal(years.length, 2);
    assert.deepEqual(years, [...years].sort());
    await p.selectOption("#cmpScope", "");
    await p.click("#cmp3");
    assert.equal(await p.locator(".cmpTree").count(), 5);
    assert.ok(
      await p.evaluate(
        () =>
          document.querySelector("dialog").scrollWidth <=
          document.querySelector("dialog").clientWidth + 2,
      ),
    );
    await p.click("#cmpInsert");
    const draft = await p.inputValue("#scText");
    assert.ok(draft.includes(intro) && draft.includes(conclusion));
    assert.equal(draft.match(/⟦/g).length, 2);
    await p.click("#wsTab3");
    await p.fill("#cmpText", intro);
    await p.click("#scSave");
    await p.waitForSelector("#scHead [role=status]:has-text('✓')");
    await p.click("#close");
    await open();
    await p.click(".rmPlan");
    await p.click("#rmWorkspace");
    await p.waitForSelector("#scText");
    assert.equal(await p.inputValue("#scText"), draft);
    await p.click("#wsTab3");
    assert.equal(await p.inputValue("#cmpText"), intro);
    await p.click("#close");
    assert.deepEqual(before, await snapshot());
    assert.deepEqual(errors, []);

    await p.close();
  }
} finally {
  await b.close();
  server.httpServer.close();
}
