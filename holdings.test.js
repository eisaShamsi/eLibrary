import { preview } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { inventory, template } from "./holdings.js";
import { detect, extract } from "./formats.js";
assert.equal(inventory("٣ + ملحق", "").known, false);
assert.equal(inventory("2", "").missing, undefined);
for (const raw of ["0", "3", "2-1", "1,", "NaN", "1-99999999999"])
  assert(inventory("2", raw).invalid);
assert.deepEqual(inventory("۶", "١–٣، ５,5").missing, [4, 6]);
assert.deepEqual(inventory("۶", "١–٣، ５,5").duplicates, [5]);
const old = {
  title: "A",
  author: "B",
  id: 1,
  notes: "private",
  syncId: "x",
  digital: {},
  transfer: {},
  cost: 5,
};
assert.deepEqual(template(old, false), { title: "A", author: "B" });
const [imported] = extract(
  detect({
    sheet: "Test",
    data: [
      ["Title", "عدد المجلدات", "المجلدات الموجودة"],
      ["A", 5, "1-3"],
    ],
  }),
).books;
assert.equal(imported.ownedVolumes, "1-3");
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
    p.setDefaultTimeout(10000);
    await p.route("https://**/*", (r) => r.abort());
    await p.addInitScript((l) => {
      localStorage.lang = l;
      localStorage.multiSourceBooks = "off";
    }, lang);
    await p.goto(server.resolvedUrls.local[0]);
    const ar = lang === "ar",
      field = (k) => p.locator('dialog [name="' + k + '"]');
    const title = ar ? "موسوعة بحار العالم" : "Seas of the World";
    await p.click("#add");
    for (const [k, v] of Object.entries({
      title,
      author: ar ? "سالم علي" : "Sam Lee",
      location: "A-12",
      publisher: ar ? "دار الموج" : "Wave Press",
      year: "2022",
      edition: "2",
      copies: "1",
      volumes: "12",
      ownedVolumes: "1-3, 5-7, 7, 9-12",
      notes: "private",
    }))
      await field(k).fill(v);
    assert.match(await p.innerText("#volumeState"), /83%/);
    await field("ownedVolumes").fill("13");
    await p.click("#nextCopy");
    assert.equal(
      await field("ownedVolumes").evaluate((n) => n.validity.valid),
      false,
    );
    await field("ownedVolumes").fill("1-3, 5-7, 7, 9-12");
    await p.click("#nextCopy");
    await p.waitForSelector("#itemQuality details");
    for (const key of ["location", "notes", "ownedVolumes", "copies"])
      assert.equal(await field(key).inputValue(), "");
    assert.equal(await field("edition").inputValue(), "2");
    await p.click("#nextEdition");
    await p.waitForFunction(
      () => document.querySelector("dialog [name=edition]").value === "",
    );
    assert.equal(await field("title").inputValue(), title);
    await field("edition").fill("3");
    await field("year").fill("2025");
    await p.click("form .actions button");
    await p.locator(".card").nth(2).waitFor();
    await p.click("#moreDesk");
    await p.click("#bulk");
    await p.fill("#bulkValue", "B-04");
    await p.check("#selectAll");
    await p.check("#emptyOnly");
    assert.match(await p.innerText("#applyBatch"), /2$/);
    await p.click("#applyBatch");
    await p.locator(".card:has-text('B-04')").nth(1).waitFor();
    await p.reload();
    await p.click(".card:has-text('A-12')");
    assert.equal(await field("ownedVolumes").inputValue(), "1-3, 5-7, 7, 9-12");
    assert.equal(await field("notes").inputValue(), "private");
    assert.deepEqual(errors, []);
    await p.close();
  }
  console.log("Volume register, copies, editions and fill-only batch passed");
} finally {
  await browser.close();
  server.httpServer.close();
}
