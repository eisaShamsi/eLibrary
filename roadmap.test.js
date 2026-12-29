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
      second = ar ? "تاريخ المدن الساحلية" : "History of coastal cities",
      topic = ar ? "تاريخ" : "history";
    await p.click("#transfer");
    await p.setInputFiles("#import", {
      name: "catalog.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        "Title,Author,Year\n" +
          title +
          "," +
          (ar ? "نور علي" : "Noor Ali") +
          ",2015\n" +
          second +
          "," +
          (ar ? "سالم عمر" : "Salem Omar") +
          ",2020\n東京,別人,1999",
      ),
    });
    await p.click("#confirm");
    await p.waitForSelector('.card:has-text("東京")');
    async function download(button) {
      const pending = p.waitForEvent("download");
      await p.click(button);
      return readFile(await (await pending).path(), "utf8");
    }
    async function snapshot() {
      await p.click("#settings");
      const data = JSON.parse(await download("#shareCloud"));
      await p.click("#close");
      assert.equal(data.rows.length, 3);
      return data.rows;
    }
    const before = await snapshot();
    async function open() {
      await p.click("#moreDesk");
      await p.click("#roadmaps");
    }
    await open();
    await p.click("#newRoadmap");
    await p.fill("#rmName", ar ? "نشأة المدن" : "The origins of cities");
    await p.fill("#rmTopic", topic);
    await p.click("#saveRoadmap");
    await p.waitForSelector(".rmMatch");
    assert.equal(await p.locator(".rmMatch").count(), 2);
    await p
      .locator(".rmMatch")
      .filter({ hasText: title })
      .locator("button")
      .click();
    await p.waitForSelector("#step0");
    await p.click("#close");
    await p.locator(".card").filter({ hasText: second }).first().click();
    await p.click("#linkRoadmap summary");
    await p.selectOption("#linkRoadmap select", { index: 1 });
    await p.click("#attachRoadmap");
    await p.waitForSelector("#linkRoadmap p:has-text('✓')");
    await p.click("#close");
    await open();
    await p.click(".rmPlan");
    await p.locator("#step1 button[aria-label]").first().click();
    await p.waitForSelector("#step0:has-text('" + second + "')");
    await p.check("#step0 input[type=checkbox]");
    await p.waitForSelector("#rmNext:has-text('" + title + "')");
    await p.click("#rmCopy");
    await p.fill("#rmName", ar ? "المدن الساحلية" : "Coastal cities");
    await p.selectOption("#rmKind", "2");
    await p.click("#saveRoadmap");
    await p.click("#step0 summary");
    await p.fill(
      "#step0 details input:first-of-type >> nth=0",
      ar ? "الموانئ" : "Ports",
    );
    await p.locator("#step0 details input").nth(1).fill("24–27");
    await p.fill(
      "#step0 textarea",
      ar
        ? "مراجعة أثر التجارة في نمو المدينة"
        : "Review the role of trade in urban growth",
    );
    await p.click("#step0 details button");
    await p.waitForSelector("#step0 small");
    const ris = await download("#rmRis");
    assert.equal(ris.split("ER  -").length, 3);
    assert.ok(
      ris.includes("N1  - 24–27") && ris.indexOf(second) < ris.indexOf(title),
    );
    assert.ok((await download("#rmText")).includes(ar ? "الموانئ" : "Ports"));
    await p.reload();
    await open();
    await p.click(".rmPlan:has-text('1 / 2')");
    await p.click("#rmNext");
    await p.waitForSelector("#linkRoadmap");
    await p.click("#close");
    await open();
    await p.click(".rmPlan:has-text('0 / 2')");
    await p.click("#rmEdit");
    await p.click("#deleteRoadmap");
    await p.waitForSelector(".rmPlan");
    assert.equal(await p.locator(".rmPlan").count(), 1);
    await p.click("#close");
    assert.deepEqual(await snapshot(), before);
    assert.deepEqual(errors, []);

    await p.close();
  }
} finally {
  await b.close();
  server.httpServer.close();
}
