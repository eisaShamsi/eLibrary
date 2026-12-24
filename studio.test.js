import { readFile } from "node:fs/promises";
import { preview } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const server = await preview({
  base: "/eLibrary/",
  preview: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("dialog", (d) => d.accept());
  p.setDefaultTimeout(4500);
  await p.goto(server.resolvedUrls.local[0]);
  await p.click("#transfer");
  await p.setInputFiles("#import", {
    name: "series.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Title,Author,Series,Part number,Contents,Location\nرحلة,سالم,البلدان,1,جبال الحجر ٢٤,أ\nرحلة,سالم,البلدان,3,,أ",
    ),
  });
  await p.click("#confirm");
  await p.waitForSelector(".card");
  await p.fill("#q", "الحجر");
  assert.equal(await p.locator(".card").count(), 1);
  assert.match(await p.innerText(".siteTag"), /٢٤/);
  await p.fill("#q", "");
  await p.click("#discover");
  await p.click("#ideas button:nth-child(3)");
  assert.match(await p.innerText("#suggestions"), /ينقص 2/);
  await p.click("#close");
  async function menu(id) {
    await p.click("#moreDesk");
    await p.click("#" + id);
  }
  await menu("librarian");
  await p.fill("#ask", "كتب غير مقروءة عن الحجر");
  assert.equal(await p.locator("#hits button").count(), 1);
  await p.click("#saveQuery");
  await p.waitForSelector("#smart button");
  await p.click("#close");
  await menu("bulk");
  await p.fill("#bulkValue", "تاريخ 15");
  await p.check("#selectAll");
  await p.click("#applyBatch");
  await p.waitForSelector(".card:has-text('تاريخ 15')");
  assert.equal(await p.locator(".card:has-text('تاريخ 15')").count(), 2);
  await menu("codes");
  await p.waitForSelector("#labels svg text");
  const code = await p.locator("#labels svg text").first().textContent();
  assert.match(code, /^EL/);
  await p.click("#close");
  await menu("inventory");
  await p.fill("#auditCode", code);
  await p.press("#auditCode", "Enter");
  assert.match(await p.innerText("#auditProgress"), /1 \/ 2/);
  await p.click("#close");
  await menu("mapShelf");
  const photo = await p.screenshot();
  await p.setInputFiles("#wallPhoto", {
    name: "s.png",
    mimeType: "image/png",
    buffer: photo,
  });
  await p.click(".wall img");
  await p.waitForSelector(".wall button");
  await p.click("#close");
  await p.click(".card");
  await p.click("#delete");
  await p.waitForSelector("dialog", { state: "hidden" });
  assert.equal(await p.locator(".card").count(), 1);
  await menu("journal");
  await p.click("#versions summary:has-text('محذوف')");
  await p.locator("#versions details[open] button").first().click();
  await p.waitForSelector("dialog", { state: "hidden" });
  assert.equal(await p.locator(".card").count(), 2);
  await p.click("#newLibrary");
  await p.fill("#libraryName", "دبي");
  await p.click("#saveTitle");
  await p.waitForSelector("h1:text-is('دبي')");
  await p.click("#everywhere");
  assert.equal(await p.locator(".card").count(), 2);
  await p.click("#fair");
  await p.fill("#fairQuery", "رحلة");
  assert.equal(await p.locator("#owned button").count(), 2);
  await p.click("#wish");
  await p.waitForSelector("#wishes button");
  await p.reload();
  await p.click("#fair");
  await p.waitForSelector("#wishes button");
  await p.click("#close");
  await p.click("#everywhere");
  await p.click(".card");
  await p.waitForSelector("[name=title]");
  assert.equal(await p.inputValue("[name=location]"), "تاريخ 15");
  const picture = await p.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 900;
    c.height = 300;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 900, 300);
    ctx.fillStyle = "black";
    ctx.font = "bold 92px Arial";
    ctx.fillText("LIBRARY 24", 60, 160);
    return c.toDataURL().split(",")[1];
  });
  await p.setInputFiles("#tocPhoto", {
    name: "contents.png",
    mimeType: "image/png",
    buffer: Buffer.from(picture, "base64"),
  });
  await p.waitForFunction(
    () => /LIBRARY/i.test(document.querySelector("[name=contents]").value),
    null,
    { timeout: 30000 },
  );
  await p.click("#close");
  await p.click("#settings");
  const select = (page, k) => page.check('[data-sync-option="' + k + '"]');
  async function snapshot(page) {
    const d = page.waitForEvent("download");
    await page.click("#shareCloud");
    return JSON.parse(await readFile(await (await d).path(), "utf8"));
  }
  assert.equal((await snapshot(p)).desk, undefined);
  await p.click("#syncNone");
  await select(p, "shelfPins");
  const pinOnly = await snapshot(p);
  assert.deepEqual(Object.keys(pinOnly.desk), ["shelfPins"]);
  assert.equal(pinOnly.rows.length, 0);
  assert.equal(Object.keys(pinOnly.desk.shelfPins[0].points).length, 1);
  assert(!JSON.stringify(pinOnly).includes("data:image"));
  await p.click("#syncAll");
  const full = await snapshot(p);
  assert(full.desk.shelfPhotos[0].photo.startsWith("data:image/jpeg"));
  assert.equal(full.desk.smart.length, 1);
  assert.equal(full.desk.wishes.length, 1);
  assert.equal(full.desk.journal.length, 3);
  assert(full.desk.journal.every((v) => !v.before.id));
  const b = await browser.newPage();
  b.on("dialog", (d) => d.accept());
  b.on("pageerror", (e) => errors.push(e.message));
  b.setDefaultTimeout(6500);
  await b.goto(server.resolvedUrls.local[0]);
  await b.click("#settings");
  await b.click("#syncNone");
  await select(b, "wishes");
  async function receive(data, n) {
    await b.evaluate(
      () => (document.querySelector("#cloudState").textContent = ""),
    );
    await b.setInputFiles("#cloudFile", {
      name: "tools.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(data)),
    });
    await b.waitForFunction(
      (n) =>
        document.querySelector("#cloudState").textContent.endsWith("· " + n),
      n,
    );
  }
  await receive(full, 1);
  await b.click("#syncAll");
  const limited = await snapshot(b);
  assert.equal(limited.desk.wishes.length, 1);
  for (const name of ["shelfPhotos", "shelfPins", "smart", "journal"])
    assert.equal(limited.desk[name].length, 0);
  const toolsOnly = { format: "eLibrary-1", rows: [], desk: full.desk };
  await receive(toolsOnly, 6);
  await receive(toolsOnly, 0);
  const copy = await snapshot(b);
  assert.deepEqual(copy.desk.shelfPins, full.desk.shelfPins);
  assert.deepEqual(copy.desk.shelfPhotos, full.desk.shelfPhotos);
  await b.click("#done");
  await b.click("#fair");
  await b.click("#wishes button:last-child");
  await b.waitForSelector("#wishes button", { state: "detached" });
  await b.click("#close");
  await b.click("#moreDesk");
  await b.click("#journal");
  await b.click("#clearHistory");
  await b.waitForSelector("#versions details", { state: "detached" });
  await b.click("#close");
  await b.click("#settings");
  await receive(toolsOnly, 0);
  const cleared = await snapshot(b);
  assert.equal(cleared.desk.journal.length, 0);
  assert.equal(cleared.desk.cleared.length, 3);
  assert(cleared.desk.wishes[0].deleted);
  await b.click("#done");
  await b.click("#transfer");
  await b.setInputFiles("#import", {
    name: "books.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Title,Language\nتاريخ الإمارات,العربية\nHistory of the United Arab Emirates,English\nرياضيات,العربية\nHistory of Japan,English",
    ),
  });
  await b.click("#confirm");
  await b.click("#moreDesk");
  await b.click("#librarian");
  await b.fill(
    "#ask",
    "حدد الكتب العربية المقابلة للكتب الإنجليزية الذي تعتقد أنها من نفس الموضوع",
  );
  await b.waitForSelector(".bookPair");
  assert.match(await b.innerText("#hits"), /الإمارات/);
  assert.doesNotMatch(await b.innerText("#hits"), /رياضيات|Japan/);
  console.log(
    "Selective tool sync, replay, journal clearing and bilingual comparison passed",
  );
  assert.deepEqual(errors, []);
  console.log(
    "Cross-library, contents, series, batch, barcode, inventory, photo shelf, recovery and fair passed",
  );
} finally {
  await browser.close();
  await server.close();
}
