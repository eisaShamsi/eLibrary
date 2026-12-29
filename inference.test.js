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
      viewport: { width: 390, height: 845 },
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
    const title = ar ? "مدخل إلى تاريخ المدن" : "Introduction to urban history";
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
    async function mode(key) {
      await p.click("#settings");
      await p.selectOption("#interfaceMode", key);
      await p.click("#useMode");
      await p.waitForSelector("html[data-experience=" + key + "]");
      assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
    }
    await mode("curator");
    await p.click('[data-task="health"]');
    await p.waitForSelector("#quality");
    await p.click("#close");
    await mode("student");
    await p.click('[data-task="smartDesk"]');
    await p.waitForSelector("dialog[open]");
    await p.click("#close");
    await p.click("#settings");
    await p.selectOption("#interfaceMode", "research");
    await p.click("#useMode");
    await p.waitForSelector('html[data-experience="research"]');
    await p.click('[data-task="roadmaps"]');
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
      "Maritime trade increased sales.",
      "Maritime trade did not raise sales.",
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
    await p.click("#wsTab4");
    const topic = ar ? "التجارة البحرية" : "Maritime trade";
    await p.fill("#raTopic", topic);
    await p.click("#raStart");
    await p.waitForSelector(".raItem");
    assert.equal(await p.locator(".raItem").count(), 2);
    assert.ok(
      (await p.textContent("#raDetail")).includes(
        ar ? "تعارض محتمل" : "Possible disagreement",
      ),
    );
    await p.locator(".raNodes button").first().click();
    await p.click("#raBrief summary");
    await p.waitForSelector("#raStage");
    assert.ok(
      await p.evaluate(
        () =>
          document.querySelector("dialog").scrollWidth <=
          document.querySelector("dialog").clientWidth + 2,
      ),
    );
    await p.click("#raStage");
    const draft = await p.inputValue("#scText");
    assert.ok(draft.startsWith(intro) && draft.includes("Maritime trade"));
    assert.equal(draft.match(/⟦/g).length, 2);
    await p.waitForSelector("#liveText h4");
    await p.click("#scSave");
    await p.waitForSelector("#scHead [role=status]:has-text('✓')");
    await p.click("#close");
    await p.click('[data-task="roadmaps"]');
    await p.click(".rmPlan");
    await p.click("#rmWorkspace");
    await p.waitForSelector("#scText");
    assert.equal(await p.inputValue("#scText"), draft);
    await p.click("#close");
    assert.deepEqual(before, await snapshot());
    assert.deepEqual(errors, []);

    await p.close();
  }
} finally {
  await b.close();
  server.httpServer.close();
}
