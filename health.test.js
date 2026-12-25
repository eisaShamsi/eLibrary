import { validISBN } from "./quality.js";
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
  assert(validISBN("0-306-40615-2"));
  assert(validISBN("٩٧٨٠٣٠٦٤٠٦١٥٧"));
  assert(!validISBN("9780306406158"));
  const data = (store) =>
    p.evaluate(async (name) => {
      const db = await new Promise((r) => {
        let o = indexedDB.open("eLibrary");
        o.onsuccess = () => r(o.result);
      });
      return new Promise((r) => {
        const req = db.transaction(name).objectStore(name).getAll();
        req.onsuccess = () => {
          db.close();
          r(req.result);
        };
      });
    }, store);
  async function enter(tab) {
    await p.click("#moreDesk");
    await p.click("#health");
    if (tab === "origins")
      assert.equal(await p.innerText("#quality strong"), "40%");
    await p.click("#" + tab);
  }
  await p.route("https://**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === "archive.org" && u.pathname.startsWith("/services/img/"))
      return route.fulfill({
        path: "public/logo.svg",
        contentType: "image/svg+xml",
        headers: { "Access-Control-Allow-Origin": "*" },
      });
    return route.fulfill({
      json: {
        docs: [],
        items: [],
        response: {
          docs: [
            {
              identifier: "a",
              title: "كتاب ألف",
              creator: "مؤلف",
              year: "2001",
            },
          ],
        },
      },
    });
  });
  await p.click("#transfer");
  await p.setInputFiles("#import", {
    name: "books.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Title,Author\nكتاب ألف,مؤلف"),
  });
  await p.check("#covers");
  await p.click("#confirm");
  await p.waitForSelector('.card img[src^="data:image/jpeg"]', {
    timeout: 12000,
  });
  await p.waitForTimeout(4400);
  assert(
    (await data("points")).some(
      (point) => point.reason === "auto" && point.refs.length === 1,
    ),
  );
  await enter("origins");
  await p.click("#hList button");
  assert.match(await p.innerText(".health"), /Internet Archive/);
  await p.click("#accept0");
  await p.waitForSelector("#accept0", { state: "detached" });
  await p.click("#undo0");
  await p.waitForSelector("#allow0");
  const [book] = await data("copies");
  assert(!book.year && book.cover && book.protectedFields.includes("year"));
  assert(
    await p.evaluate(
      () =>
        document.querySelector("dialog").scrollWidth <=
        document.querySelector("dialog").clientWidth,
    ),
  );
  await p.click("#close");
  await enter("integrity");
  await p.click("#inspect");
  await p.waitForFunction(() =>
    document.querySelector("#checkCount")?.innerText.includes("ملاحظات"),
  );
  await p.click("#hBack");
  assert.equal(await p.innerText("#quality strong"), "35%");
  await p.click("#backups");
  await p.click("#makePoint");
  await p.waitForSelector("#hList button");
  await p.click("#close");
  await p.click(".card");
  await p.click("#delete");
  await enter("trash");
  await p.waitForSelector("#versions summary");
  await p.click("#close");
  await enter("backups");
  await p.locator("#hList button").filter({ hasText: "يدوية" }).first().click();
  await p.click("#restorePoint");
  await p.waitForSelector("#makePoint");
  const [restored] = await data("copies");
  assert.equal(restored.syncId, book.syncId);
  assert.equal(restored.cover, book.cover);
  assert.equal((await data("deleted")).length, 0);
  await p.click("#close");
  await p.click("#settings");
  await p.click("#syncAll");
  const incoming = {
    ...restored,
    title: "طبعة ثانية",
    rev: Date.now() + 10000 + "-" + crypto.randomUUID(),
    ancestors: [book.rev],
  };
  await p.setInputFiles("#cloudFile", {
    name: "sync.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        format: "eLibrary-1",
        device: crypto.randomUUID(),
        rows: [incoming],
      }),
    ),
  });
  await p.waitForFunction(() =>
    document.querySelector("#cloudState")?.textContent.endsWith("· 1"),
  );
  await p.click("#done");
  await enter("syncHealth");
  await p.waitForSelector("#devices details");
  await p.click("#hList button");
  await p.click("#chooseOther");
  await p.waitForSelector("#checkDevices");
  assert.equal((await data("copies"))[0].title, book.title);
  await p.click("#close");
  await p.click("#lang");
  await enter("quality");
  await p.click("#missingISBN");
  assert.match(await p.innerText("#hCount"), /No ISBN · 1/);
  await p.click("#hBack");
  await p.click("#backups");
  for (let i = 0; i < 11; i++) await p.click("#makePoint");
  await p.waitForSelector("#hList button");
  const points = await data("points");
  assert.equal(points.length, 10);
  assert.equal(
    (await data("vault")).length,
    new Set(points.flatMap((p) => p.refs)).size,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Catalog health, field approval and undo, snapshot restoration and conflict review passed",
  );
} catch (e) {
  console.error(e);
  throw e;
} finally {
  await browser.close();
  await server.close();
}
