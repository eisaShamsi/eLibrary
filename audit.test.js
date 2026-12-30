import { preview } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { auditRows, resumeMarks, photoMatches, dueDay } from "./audit-core.js";
const one = { syncId: "x", rev: "1", title: "مقدمة ابن خلدون", location: "A" };
const saved = { rows: auditRows([one], "A", new Map([["x", "verified"]])) };
assert.equal(resumeMarks(saved, [{ ...one, rev: "2" }]).marks.size, 0);
assert.equal(dueDay(new Date(2028, 1, 28), 1), "2028-02-29");
assert.equal(
  photoMatches([one, { title: "東京" }], "مُقَدِّمَة ابن خلدون 東京物語").length,
  2,
);
assert.equal(
  photoMatches(
    [{ title: "Title", isbn: "9780306406157" }],
    "ISBN ٠-٣٠٦-٤٠٦١٥-٢",
  ).length,
  1,
);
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
    p.on("pageerror", (e) => {
      console.log(e.message);
      errors.push(e.message);
    });
    p.on("dialog", (d) => d.accept());
    p.setDefaultTimeout(14000);
    await p.route("https://**/*", (r) => r.abort());
    await p.addInitScript((l) => {
      localStorage.lang = l;
      localStorage.multiSourceBooks = "off";
      window.showDirectoryPicker = () => navigator.storage.getDirectory();
    }, lang);
    await p.goto(server.resolvedUrls.local[0]);

    const titles =
      lang === "ar"
        ? ["المدن القديمة", "حياة البحر", "تاريخ الرحلات", "عمارة المدن"]
        : [
            "Ancient cities",
            "Marine life",
            "Travel history",
            "Urban architecture",
          ];
    await p.click("#transfer");
    await p.setInputFiles("#import", {
      name: "shelves.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        "Title,Location,Barcode\n" +
          titles
            .map((v, i) => v + "," + (i === 3 ? "B-02" : "A-01") + ",BOOK" + i)
            .join("\n"),
      ),
    });
    await p.click("#confirm");
    await p.waitForSelector(".card");
    await p.click("#settings");
    await p.click("#linkFolder");
    await p.waitForSelector(
      "#cloudState:has-text('✓'),#cloudState:has-text('آخر مزامنة'),#cloudState:has-text('Last folder sync')",
    );
    await p.check("#enableReading");
    await p.click("#done");
    const open = async () => {
      await p.click("#moreDesk");
      await p.click("#inventory");
    };
    await open();
    await p.selectOption("#auditShelf", "A-01");
    await p.selectOption("#auditDays", "30");
    const scan = async (n) => {
      await p.fill("#auditCode", "BOOK" + n);
      await p.press("#auditCode", "Enter");
    };
    if (lang === "en") {
      await p.click("#stocktake > details:has(#spines) > summary");
      await p.locator(".ocrLanguages select").first().selectOption("eng");
      await p.locator(".ocrLanguages select").last().selectOption("");
      const png = await p.evaluate(() => {
        const c = document.createElement("canvas");
        c.width = 1000;
        c.height = 400;
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.fillStyle = "#111";
        ctx.font = "bold 84px sans-serif";
        ctx.fillText("Ancient cities", 80, 140);
        ctx.fillText("Marine life", 80, 300);
        return c.toDataURL().split(",")[1];
      });
      await p.setInputFiles("#spines", {
        name: "shelf.png",
        mimeType: "image/png",
        buffer: Buffer.from(png, "base64"),
      });
      await p.waitForSelector("#auditMatch .deskRow", { timeout: 60000 });
      assert.match(await p.innerText("#auditProgress"), /0 \/ 3/);
      await p
        .locator("#auditMatch .deskRow")
        .filter({ hasText: "Ancient cities" })
        .click();
      await p.click("#stocktake > details:has(#spines) > summary");
    }
    await scan(0);
    await scan(0);
    await scan(3);
    assert.match(await p.innerText("#auditProgress"), /1 \/ 3/);
    await p.click("#auditDraft");
    await p.waitForSelector("#auditStatus:has-text('✓')");
    await p.reload();
    await open();
    await p.click("#auditHistory summary");
    await p.waitForSelector("#auditHistory .stockRow");

    await p.click("#auditHistory .stockRow button");
    await p.waitForSelector("#auditHistory:not([open])", { state: "attached" });
    assert.equal(await p.inputValue("#auditDays"), "30");
    assert.match(await p.innerText("#auditProgress"), /1 \/ 3/);
    await p.click("#auditReview");
    await p
      .locator("#auditSummary .stockRow")
      .filter({ hasText: titles[1] })
      .locator("button")
      .click();
    assert.match(await p.innerText("#auditProgress"), /2 \/ 3/);

    const download = p.waitForEvent("download");
    await p.click("#auditCSV");
    assert.match((await download).suggestedFilename(), /inventory/);
    await p.click("#auditApprove");
    await p.waitForSelector("#auditSummary", { state: "hidden" });
    await p.click("#auditHistory summary");
    await p.waitForSelector("#auditHistory .stockRow strong");
    await p.click("#auditHistory .stockRow button");
    await p.waitForSelector("#auditMove");
    assert.equal(await p.locator("#auditSummary input:checked").count(), 0);
    await p.click("#close");
    assert.equal(await p.locator(".card:has-text('B-02')").count(), 1);
    await open();
    await p.click("#syncLayout summary");
    const pass = async (v) => {
      await p.fill("#syncLayout input", v);
      await p.click("#previewLayout");
    };
    await pass("temporary test 52");
    await p.waitForSelector("#applyLayout");
    await p.click("#applyLayout");
    await p.waitForSelector("#auditStatus:has-text('✓')");
    const local = () =>
      p.evaluate(() =>
        JSON.parse(localStorage.getItem("riwaq.homeShelves.v1.1")),
      );
    const registry = await local();
    assert.equal(registry.length, 2);
    await pass("incorrect phrase");
    await p.waitForSelector("#auditStatus:not(:empty)");
    assert.equal(await p.locator("#applyLayout").count(), 0);
    assert.deepEqual(await local(), registry);
    await p.evaluate(() => localStorage.removeItem("riwaq.homeShelves.v1.1"));
    await pass("temporary test 52");
    await p.click("#applyLayout");
    await p.waitForSelector("#auditStatus:has-text('✓')");
    assert.deepEqual(await local(), registry);
    await p.evaluate(() => {
      const k = "riwaq.homeShelves.v1.1";
      const a = JSON.parse(localStorage[k]);
      a[0].limit = 10;
      localStorage[k] = JSON.stringify(a);
    });
    await pass("temporary test 52");
    await p.waitForSelector("#syncLayout select");
    await p.click("#applyLayout");
    assert.equal((await local())[0].limit, 10);
    await p.selectOption("#syncLayout select", "remote");
    await p.click("#applyLayout");
    await p.waitForSelector("#auditStatus:has-text('✓')");
    assert.deepEqual(await local(), registry);
    await p.click("#auditHistory summary");
    await p.click("#auditHistory .stockRow button");
    await p.check("#auditSummary input");
    await p.click("#auditMove");
    await p.waitForSelector("dialog", { state: "hidden" });
    assert.equal(await p.locator(".card:has-text('A-01')").count(), 4);
    assert.deepEqual(errors, []);
    await p.close();
  }
  console.log(
    "Partial audit, review, CSV, encrypted shelf restore and approved move passed",
  );
} finally {
  await browser.close();
  server.httpServer.close();
}
