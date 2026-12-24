import { preview } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
const server = await preview({
  base: "/eLibrary/",
  preview: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  const context = await browser.newContext();
  context.setDefaultTimeout(12000);
  const url = server.resolvedUrls.local[0];
  const page = await context.newPage();
  page.on("pageerror", (e) => console.log(e.message));
  await page.goto(url);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  const png = await page.evaluate(
    () => document.createElement("canvas").toDataURL().split(",")[1],
  );
  const calls = [];
  let stall = true;
  await context.route("https://**/*", async (route) => {
    const request = route.request(),
      u = new URL(request.url());
    if (u.hostname === "archive.org") {
      if (u.pathname.startsWith("/services/img/"))
        return route.fulfill({
          body: Buffer.from(png, "base64"),
          contentType: "image/png",
          headers: { "Access-Control-Allow-Origin": "*" },
        });
      const q = u.searchParams.get("q");
      const title = q.includes("ألف") ? "كتاب ألف" : "كتاب باء";
      const worker = !!request.serviceWorker();
      calls.push({ worker, title });
      if (!worker && stall && title === "كتاب باء") return;
      return route.fulfill({
        json: {
          response: {
            docs: [
              { identifier: "test", title, creator: "مؤلف", year: "2001" },
            ],
          },
        },
      });
    }
    return route.fulfill({ json: { docs: [], items: [] } });
  });
  await page.click("#transfer");
  await page.setInputFiles("#import", {
    name: "test.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Title,Author\nكتاب ألف,مؤلف\nكتاب باء,مؤلف"),
  });
  await page.click("#confirm");
  await page.click("#maintenance");
  if ((await page.getAttribute("#automatic", "aria-pressed")) === "false")
    await page.click("#automatic");
  async function until(check) {
    for (let i = 0; i < 100; i++) {
      if (await check()) return;
      await delay(100);
    }
    throw Error(JSON.stringify(calls));
  }
  await until(() => calls.some((c) => c.title === "كتاب باء"));
  await page.close();
  const worker = context.serviceWorkers()[0];
  const saved = () =>
    worker.evaluate(async () => {
      const db = await new Promise((resolve) => {
        const r = indexedDB.open("eLibrary");
        r.onsuccess = () => resolve(r.result);
      });
      try {
        return await new Promise((resolve) => {
          const r = db.transaction("copies").objectStore("copies").getAll();
          r.onsuccess = () =>
            resolve(
              r.result.map((b) => [
                b.title,
                b.year,
                b.cover?.slice(0, 16),
                !!b.checkedBook,
              ]),
            );
        });
      } finally {
        db.close();
      }
    });
  await until(async () => (await saved()).every((b) => b[3]));
  assert(calls.some((c) => c.worker));
  assert(!calls.some((c) => c.worker && c.title === "كتاب ألف"));
  for (const [, year, cover] of await saved()) {
    assert.equal(String(year), "2001");
    assert.equal(cover, "data:image/jpeg;");
  }
  const count = calls.length;
  const next = await context.newPage();
  await next.goto(url);
  await next.click("#maintenance");
  await next.waitForSelector('#automatic[aria-pressed="false"]');
  assert.equal(calls.length, count);
  await next.uncheck("#backgroundMaintenance");
  await next.click("#automatic");
  await until(() => calls.length > count && calls.at(-1).title === "كتاب باء");
  const interrupted = calls.length;
  const previous = calls.filter((c) => c.title === "كتاب ألف").length;
  await next.close();
  stall = false;
  const reopened = await context.newPage();
  await reopened.goto(url);
  await reopened.click("#maintenance");
  await reopened.waitForSelector('#automatic[aria-pressed="false"]');
  assert.equal(calls.filter((c) => c.title === "كتاب ألف").length, previous);
  assert(
    calls.length > interrupted &&
      !calls.slice(interrupted).some((c) => c.worker),
  );
  assert.equal(await reopened.isChecked("#backgroundMaintenance"), false);
  await reopened.check("#backgroundMaintenance");
  stall = true;
  const start = calls.length;
  await reopened.click("#automatic");
  await until(() => calls.length > start && calls.at(-1).title === "كتاب باء");
  await reopened.click("#automatic");
  await reopened.reload();
  await reopened.click("#maintenance");
  assert.equal(
    await reopened.getAttribute("#automatic", "aria-pressed"),
    "false",
  );
  assert.equal(
    await reopened.evaluate(() => localStorage.multiSourceBooks),
    "off",
  );
  console.log("Background covers, metadata and interrupted rescan passed");
} finally {
  await browser.close();
  await server.close();
}
