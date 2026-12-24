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
  assert.deepEqual(errors, []);
  console.log(
    "Cross-library, contents, series, batch, barcode, inventory, photo shelf, recovery and fair passed",
  );
} finally {
  await browser.close();
  await server.close();
}
