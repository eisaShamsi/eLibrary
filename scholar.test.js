import { strFromU8, unzipSync } from "fflate";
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
    await p.selectOption("#rmKind", "3");
    await p.click("#saveRoadmap");
    await p.click("#rmScholar");
    await p.waitForSelector("#scText");
    const claim = ar
      ? "هل أسهمت التجارة في نمو المدن؟"
      : "Did trade contribute to urban growth?";
    const text = ar
      ? "نقارن بين أثر التجارة ودور الطرق البرية في نشأة المدن."
      : "Compare the influence of trade with that of overland routes.";
    await p.locator("#scOutline input").last().fill(claim);
    await p.fill("#scText", text);
    await p.click("#scFind");
    await p.waitForSelector("#scSearch section");
    for (const [i, name] of [title, second].entries()) {
      if (i) await p.click("#scFind");
      await p
        .locator("#scSearch section")
        .filter({ hasText: name })
        .locator("button")
        .click();
      const box = p.locator(".scCard").last();
      await box
        .locator("input:not([type=checkbox])")
        .last()
        .fill(String(25 + i));
      await box
        .locator("textarea")
        .first()
        .fill(
          i
            ? ar
              ? "سبقت الطرق البرية نمو الموانئ."
              : "Overland routes preceded the growth of ports."
            : ar
              ? "أسهمت التجارة في توسع المدن."
              : "Trade contributed to urban expansion.",
        );
      await box
        .locator("textarea")
        .last()
        .fill(ar ? "مثال تعليمي افتراضي" : "Illustrative example");
      await box.locator("select").selectOption(String(i + 1));
      await box.locator("input[type=checkbox]").check();
    }
    await p.click("#scSave");
    await p.waitForSelector("#scHead [role=status]:has-text('✓')");
    await p.reload();
    await open();
    await p.click(".rmPlan");
    await p.click("#rmScholar");
    assert.equal(await p.inputValue("#scText"), text);
    assert.equal(await p.locator(".scCard").count(), 2);
    for (const i of ["1", "2", "0"]) {
      await p.selectOption("#scHead select", i);
      await p.click("#scMatrix");
      await p.waitForSelector("#scReport section:last-child p");
      assert.equal(
        await p.locator("#scReport section:last-child p").count(),
        2,
      );
      assert.ok(
        (await p.locator(".scGroup").first().innerText()).includes("2 / 2"),
      );
    }
    const pending = p.waitForEvent("download");
    await p.click("#scWord");
    const doc = await pending;

    const xml = strFromU8(
      unzipSync(new Uint8Array(await readFile(await doc.path())))[
        "word/document.xml"
      ],
    );
    for (const phrase of [title, second, text, claim, "2015"])
      assert.ok(xml.includes(phrase));
    await p.click("#close");
    assert.deepEqual(await snapshot(), before);
    await p.click("#settings");
    await p.check('[data-sync-option="roadmaps"]');
    const file = await download("#shareCloud");
    assert(!file.includes(text) && !file.includes(claim));
    await p.click("#close");
    await open();
    await p.click(".rmPlan");
    await p.click("#rmEdit");
    await p.click("#deleteRoadmap");
    await p.click("#scDrafts");
    await p.click("#rm .rmRow button:first-child");
    await p.waitForSelector("#scText");
    assert.equal(await p.inputValue("#scText"), text);
    await p.locator("#scOutline input").last().fill("Changed claim");
    assert.equal(await p.locator(".scCard input:checked").count(), 0);
    await p.click("#close");
    await open();
    await p.click("#scDrafts");
    await p.click("#rm .rmRow button:last-child");
    await p.waitForSelector("#scDrafts");
    await p.click("#scDrafts");
    await p.waitForSelector("#rm strong");
    assert.equal(await p.locator("#rm .rmRow").count(), 0);
    assert.deepEqual(errors, []);

    await p.close();
  }
} finally {
  await b.close();
  server.httpServer.close();
}
