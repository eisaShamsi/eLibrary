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
    const title = ar ? "نشأة المدن" : "Origins of cities";
    const names = ar
      ? [
          title,
          "طرق القوافل",
          "أسواق الصحراء",
          "مدن الساحل",
          "تجارة اللؤلؤ",
          "العمران والتجارة",
        ]
      : [
          title,
          "Caravan routes",
          "Desert markets",
          "Coastal cities",
          "Pearl trading",
          "Urban trade",
        ];
    await p.click("#transfer");
    await p.setInputFiles("#import", {
      name: "catalog.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        "Title,Author,Year\n" +
          names
            .map((name, i) =>
              [
                name,
                (ar
                  ? ["نور علي", "فهد سالم", "علي نور"]
                  : ["Noor Ali", "Fahd Salem", "Ali Noor"])[i % 3],
                2015 + i,
              ].join(","),
            )
            .join("\n"),
      ),
    });
    await p.click("#confirm");
    await p.waitForSelector('.card:has-text("' + title + '")');
    async function download(button) {
      const pending = p.waitForEvent("download");
      await p.click(button);
      return readFile(await (await pending).path(), "utf8");
    }
    async function snapshot() {
      await p.click("#settings");
      const data = JSON.parse(await download("#shareCloud"));
      await p.click("#close");
      assert.equal(data.rows.length, 6);
      return data.rows;
    }
    await p.locator(".card").filter({ hasText: title }).first().click();
    await p.click("#referenceBox summary");
    await p.selectOption("#ref-type", "article-journal");
    await p.fill(
      "#ref-container",
      ar ? "مجلة العمران" : "Urban Studies Review",
    );
    await p.fill("#ref-volume", "7");
    await p.fill("#ref-page", "21–35");
    await p.click("dialog form .actions .primary");
    await p.waitForSelector("dialog", { state: "hidden" });
    const before = await snapshot();
    async function open() {
      await p.click("#moreDesk");
      await p.click("#roadmaps");
    }
    await open();
    await p.click("#newRoadmap");
    await p.fill(
      "#rmName",
      ar ? "كيف نقرأ تاريخ المدن؟" : "How to read urban history",
    );
    await p.click("#saveRoadmap");
    for (const [i, name] of names.entries()) {
      await p.fill("#rmPicker input", name);
      await p
        .locator(".rmMatch")
        .filter({ hasText: name })
        .locator("button")
        .first()
        .click();
      await p.waitForSelector("#step" + i);
    }
    const csl = JSON.parse(await download("#rmCsl"));
    assert.equal(csl[0].type, "article-journal");
    assert.equal(csl[0].volume, "7");
    assert.equal(csl[0].id, "1");
    assert.equal(csl[0].page, "21–35");
    assert.match(
      await download("#rmRis"),
      /TY  - JOUR[\s\S]*SP  - 21\r\nEP  - 35/,
    );
    await p.click("#rmMap");
    await p.click("#mapEdit");
    const lanes = ar ? ["طرق البر", "طرق البحر"] : ["Overland", "Maritime"];
    for (let i = 1; i <= 4; i++) {
      await p.locator("#mapForm select").nth(i).selectOption("/");
      await p
        .locator("#mapForm input")
        .nth(i)
        .fill(lanes[i > 2 ? 1 : 0]);
    }
    await p.locator("#mapForm select").last().selectOption("+");
    await p.click("#mapSave");
    await p.waitForSelector(".mapLane");
    await p.locator(".mapNote button").first().click();
    await p.waitForSelector(".mapNote [aria-pressed=true]");
    assert.equal(await p.locator(".mapLane").count(), 2);
    assert.equal(await p.locator(".mapCover").count(), 6);
    assert.ok(
      await p.evaluate(
        () =>
          document.querySelector("dialog").scrollWidth <=
          document.querySelector("dialog").clientWidth + 2,
      ),
    );
    await p.click("#close");
    assert.deepEqual(await snapshot(), before);
    await open();
    await p.click(".rmPlan");
    await p.click("#rmMap");
    await p.waitForSelector(".mapNote [aria-pressed=true]");
    assert.equal(await p.locator(".mapLane").count(), 2);
    assert.deepEqual(errors, []);

    await p.close();
  }
} finally {
  await b.close();
  server.httpServer.close();
}
