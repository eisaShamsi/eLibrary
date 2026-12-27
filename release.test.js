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
  const p = await browser.newPage({
    viewport: { width: 360, height: 800 },
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(7000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route("https://**/*", (r) => r.abort());
  await p.goto(server.resolvedUrls.local[0]);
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
  await p.click("#newLibrary");
  await p.fill("#libraryName", "دبي");
  await p.click("#saveTitle");
  await p.waitForSelector("h1:text-is('دبي')");
  const before = await records();
  const count = () => p.locator("#libraryPicker option").count();
  const n = await count();
  const release = JSON.parse(await readFile("dist/release.json", "utf8"));
  await p.click("#settings");
  assert.ok(
    (await p.innerText(".localeOptions .buildLabel")).includes(release.build),
  );
  await p.selectOption("#interfaceLanguage", "fr");
  await p.fill("#numberLocale", "xx_yy");
  assert.ok(await p.isDisabled(".localeOptions button"));
  await p.fill("#numberLocale", "bn-BD");
  await p.click(".localeOptions button");
  await p.reload();
  await p.waitForSelector("html[lang=fr][dir=ltr]");
  await p.click("#settings");
  assert.equal(await p.inputValue("#numberLocale"), "bn-BD");
  await p.selectOption("#interfaceLanguage", "ar");
  await p.click(".localeOptions button");
  await p.waitForSelector("html[lang=ar][dir=rtl]");
  const panel = async () => {
    await p.click("#settings");
    await p.click("#portableBackups");
  };
  await panel();
  const pass = "example-012345";
  await p.fill("#backupPass", pass);
  await p.locator(".archivePanel summary").first().click();
  await p.fill("#repeatPass", pass);
  const [file] = await Promise.all([
    p.waitForEvent("download"),
    p.click("#archiveSave"),
  ]);
  const buffer = await readFile(await file.path());
  assert.ok(!buffer.includes("Lagos"));
  await p.locator(".archivePanel summary").last().click();
  const check = async (password, bytes) => {
    await p.fill("#backupPass", password);
    await p.setInputFiles("#archiveFile", {
      name: "test.riwaq",
      mimeType: "application/octet-stream",
      buffer: bytes,
    });
    await p.click("#archiveCheck");
    await p.waitForSelector(".archivePanel:not([inert])");
    assert.deepEqual(await records(), before);
  };
  await check(pass + "!", buffer);
  assert.ok(await p.isHidden("#archivePreview"));
  await check(pass, buffer.subarray(0, -1));
  assert.ok(await p.isHidden("#archivePreview"));
  await check(pass, buffer);
  assert.equal(await p.locator("#archivePreview li").count(), 2);
  // Abort on the second store, after new library cards have been written.
  await p.evaluate(() => {
    const add = IDBObjectStore.prototype.add;
    IDBObjectStore.prototype.add = function (...args) {
      if (this.name === "copies") {
        IDBObjectStore.prototype.add = add;
        this.transaction.abort();
        throw new DOMException("Simulated quota failure", "QuotaExceededError");
      }
      return add.apply(this, args);
    };
  });
  p.once("dialog", (d) => d.accept());
  await p.click("#archiveRestore");
  await p.waitForSelector(".archivePanel:not([inert])");
  assert.deepEqual(await records(), before);
  await p.reload();
  await p.waitForSelector("h1:text-is('دبي')");
  assert.equal(await count(), n);
  await panel();
  await p.locator(".archivePanel summary").last().click();
  await check(pass, buffer);
  p.once("dialog", (d) => d.accept());
  await p.click("#archiveRestore");
  await p.waitForSelector("dialog", { state: "hidden" });
  await p.waitForFunction(
    (n) => document.querySelectorAll("#libraryPicker option").length === n + 2,
    n,
  );
  const after = await records();
  assert.deepEqual(after[0], before[0]);
  assert.equal(after.length, 2);
  assert.equal(after[1].title, before[0].title);
  assert.notEqual(after[1].syncId, before[0].syncId);
  await panel();
  await p.click("#localPoints");
  await p.waitForSelector("#makePoint");
  assert.deepEqual(errors, []);
  console.log(
    "Locale, release identity, encrypted export, rejection and additive recovery passed",
  );
} finally {
  await browser.close();
  server.httpServer.close();
}
