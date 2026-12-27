import assert from "node:assert/strict";
import readExcel from "read-excel-file/node";
import { readFile } from "node:fs/promises";
import { preview } from "vite";
import { chromium } from "playwright";
const s = await preview({
  base: "/eLibrary/",
  preview: { host: "127.0.0.1", port: 0 },
});
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const p = await b.newPage({
    viewport: { width: 390, height: 844 },
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(15000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route("https://**/*", (r) => r.abort());
  await p.goto(s.resolvedUrls.local[0]);
  p.on("dialog", (d) => d.accept());
  await p.click("#transfer");
  await p.setInputFiles("#import", {
    name: "catalog.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Title,Author,DDC,LCC,Language,Publication country,Year,Acquisition date,Cost,Currency,Status,Date read,Rating\nالمقدمة,ابن خلدون,٩٠٩,D20,العربية,AE,2010,2021-05-10,15.5,AED,Read,2022,5\nالأيام,طه حسين,892,PJ,ar,مصر,2001,2022-01-02,10,AED,Reading,,\n東京,別人,501,Q,ja,JPN,2019,2022-02-03,2000,JPY,Unread,,\nExample,Carter,500,Q,English,US,2020,2024-02-29,25.30,USD,Read,2024-10-01,4\nمخطوط,عيسى,,,,,,,,,,,",
    ),
  });
  await p.click("#confirm");
  await p.waitForSelector('.card:has-text("東京")');
  async function download(button) {
    const pending = p.waitForEvent("download");
    await p.click(button);
    return readFile(await (await pending).path());
  }
  async function snapshot() {
    await p.click("#settings");
    const data = JSON.parse(await download("#shareCloud"));
    await p.click("#close");
    assert.equal(data.rows.length, 5);
    return data.rows;
  }
  const before = await snapshot();
  await p.click("#discover");
  await p.click("#openInsights");
  await p.waitForSelector(".insHero");
  const counts = () => p.locator(".insHero strong").allTextContents();
  assert.deepEqual(await counts(), ["5", "2", "4", "4"]);
  const tab = (i) => p.locator(".insNav button").nth(i).click();
  await tab(1);
  const map = p.locator(".insChart svg");
  assert.ok((await map.boundingBox()).height > 100);
  const countries = map.locator("path[role=button]");
  assert.equal(await countries.count(), 4);
  await countries.first().dispatchEvent("click");
  assert.equal((await counts())[0], "1");
  await p.locator(".insTools button").first().click();
  await p.locator(".insLine").filter({ hasText: "العربية" }).last().click();
  assert.equal((await counts())[0], "2");
  await p.locator(".insTools button").first().click();
  await tab(2);
  assert.match(await p.innerText("#insights"), /2024/);
  await tab(3);
  assert.match(await p.innerText("#insights"), /AED 25\.50/);
  const [sheet] = await readExcel(await download("#insExcel"));
  assert(sheet.data.some((r) => r[2] === 2 && r[3] === "AED 25.50"));
  assert(sheet.data.some((r) => r[1] === "اليابان" && r[2] === 1));
  await p.pdf({ format: "A4" });
  assert.match(await p.textContent(".insPrint"), /USD 25\.30/);
  await p.click("#close");
  assert.deepEqual(await snapshot(), before);
  assert.deepEqual(errors, []);
  console.log(
    "Insights map, charts, print, Excel and unchanged records verified",
  );
} finally {
  await b.close();
  s.httpServer.close();
}
