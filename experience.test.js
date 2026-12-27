import { preview } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { market } from "./store-profiles.js";
assert.equal(market(), "");
assert.equal(market("AE"), "AE");
const server = await preview({
  base: "/eLibrary/",
  preview: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  const p = await browser.newPage({
    viewport: { width: 360, height: 800 },
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(7000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route("https://**/*", (r) => r.abort());
  await p.goto(server.resolvedUrls.local[0]);
  await p.click("#publicDirectory");
  assert.equal(await p.locator("#emirate option").count(), 8);
  assert.equal(await p.locator(".directory strong").count(), 41);
  assert.equal(
    await p.locator('.directory a[href*="catalog.shjlib.gov.ae"]').count(),
    6,
  );
  await p.selectOption("#emirate", "SH");
  assert.equal(await p.locator(".directory strong").count(), 9);
  for (const name of ["Dhaid", "الذيد"]) {
    await p.fill("#branch", name);
    assert.equal(await p.locator(".directory strong").count(), 1);
  }
  await p.click("#close");
  await p.click("#add");
  await p.fill("[name=title]", "東京 · مُقَدِّمة · Lagos");
  await p.fill("[name=author]", "سالم");
  await p.click("form .actions button");
  await p.waitForSelector(".card:has-text('Lagos')");
  const records = () =>
    p.evaluate(
      () =>
        new Promise((resolve) => {
          const request = indexedDB.open("eLibrary");
          request.onsuccess = () => {
            const db = request.result,
              r = db.transaction("copies").objectStore("copies").getAll();
            r.onsuccess = () => {
              db.close();
              resolve(r.result);
            };
          };
        }),
    );
  const before = await records();
  async function mode(m) {
    await p.click("#settings");
    await p.selectOption("#interfaceMode", m);
    await p.click("#useMode");
    await p.waitForSelector("html[data-experience=" + m + "]");
    assert(await p.evaluate(() => document.body.scrollWidth <= innerWidth), m);
  }
  await mode("junior");
  await p.reload();
  await p.waitForSelector(".readingChoices button");
  assert.equal(await p.isVisible("#add"), false);
  await p.click(".card");
  assert.equal(await p.locator("#delete,dialog form").count(), 0);
  await p.click("#goBack");
  await mode("simple");
  assert(await p.isVisible("#add"));
  assert(!(await p.isVisible("#enrichment")));
  await mode("research");
  await p.selectOption("#scope", "author");
  await p.fill("#q", "東京");
  assert.equal(await p.locator(".card").count(), 0);
  await p.fill("#q", "سالم");
  assert.equal(await p.locator(".card").count(), 1);
  await p.click("#qualityDesk");
  await p.waitForSelector("#quality");
  await p.click("#close");
  await p.click("#smartDesk");
  await p.waitForSelector("dialog[open]");
  await p.click("#close");
  await p.click("#lang");
  await p.click("#publicDirectory");
  assert.equal(
    await p.innerText(".directory h3:first-child >> nth=0"),
    "Sharjah",
  );
  await p.click("#close");
  await mode("standard");
  assert.deepEqual(await records(), before);
  assert.deepEqual(errors, []);
  console.log(
    "Interface modes, multilingual collection integrity and UAE directory passed",
  );
} finally {
  await browser.close();
  server.httpServer.close();
}
