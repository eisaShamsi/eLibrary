import "./locales.test.js";
import { readFile } from "node:fs/promises";
import { preview } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { amountText, dateText, region } from "./regional.js";
assert.equal(
  amountText(123456789012345678901n, 2),
  "1,234,567,890,123,456,789.01",
);
assert.equal(amountText(5n, 3), "0.005");
assert.equal(dateText("2023-02-29"), "2023-02-29");
assert.equal(dateText("2024-02-29"), "Feb 29, 2024");
assert.throws(() => region("xx_YY", "date", "fr"));
for (const tag of ["ar-EG-u-nu-arab", "fa-IR", "bn-BD", "fr-FR"]) {
  assert.equal(
    new Intl.NumberFormat(region(tag, "number", "fr")).format(123),
    "123",
  );
  assert.equal(
    new Intl.DateTimeFormat(region(tag, "date", "ar")).resolvedOptions()
      .numberingSystem,
    "latn",
  );
}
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
  const volumes = p.locator("input[name=volumes]");
  assert.ok(await volumes.isVisible());
  assert.match(await volumes.locator("..").innerText(), /عدد المجلدات/);
  await volumes.fill("٣ + ملحق");
  await p.fill("[name=copies]", "2");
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
  await p.click(".card:has-text('Lagos')");
  assert.equal(await volumes.inputValue(), "٣ + ملحق");
  assert.equal(await p.inputValue("[name=copies]"), "2");
  await p.click("#close");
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
  await p.fill("#dateLocale", "invalid_");
  assert.ok(await p.isDisabled(".localeOptions button"));
  await p.fill("#dateLocale", "de-DE");
  assert.ok((await p.innerText(".formatExample")).includes("27.12.2026"));
  await p.click(".localeOptions button");
  await p.waitForSelector("html[lang=fr]");
  await p.reload();
  await p.waitForSelector("html[lang=fr][dir=ltr]");
  await p.click("#settings");
  assert.equal(await p.inputValue("#numberLocale"), "bn-BD");
  assert.equal(await p.inputValue("#dateLocale"), "de-DE");
  assert.match(await p.innerText(".localeOptions"), /Format des dates/);
  assert.equal(await p.innerText("[data-tab='0'] b"), "0");
  await p.selectOption("#interfaceLanguage", "es");
  await p.click(".localeOptions button");
  await p.click("#add");
  assert.match(await p.innerText("dialog[open] form"), /Número de volúmenes/);
  await p.click("#close");
  assert.deepEqual(await records(), before);
  await p.click("#settings");
  await p.fill("#dateLocale", "");
  await p.fill("#numberLocale", "");
  for (const [tag, dir, title] of [
    ["fa", "rtl", "تعداد جلدها"],
    ["bn", "ltr", "খণ্ডের সংখ্যা"],
    ["hi", "ltr", "खंडों की संख्या"],
    ["ur", "rtl", "جلدوں کی تعداد"],
  ]) {
    await p.selectOption("#interfaceLanguage", tag);
    assert.equal(await p.getAttribute(".languageNote", "dir"), dir);
    await p.click(".localeOptions button");
    await p.waitForSelector("html[lang=" + tag + "]");
    await p.reload();
    await p.waitForSelector("html[lang=" + tag + "][dir=" + dir + "]");
    assert.match(await p.innerText("[data-tab='0'] b"), /^[0-9]+$/);
    await p.click("#add");
    assert.ok((await p.innerText("dialog[open] form")).includes(title));
    await p.click("#close");
    assert.deepEqual(await records(), before);
    await p.click("#settings");
  }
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
  assert.equal(after[1].volumes, "٣ + ملحق");
  assert.notEqual(after[1].syncId, before[0].syncId);
  await panel();
  await p.click("#localPoints");
  await p.waitForSelector("#makePoint");
  assert.deepEqual(errors, []);
  await testRecovery();
  console.log(
    "Locale, release identity, encrypted export, rejection and additive recovery passed",
  );
} finally {
  await browser.close();
  server.httpServer.close();
}
async function testRecovery() {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    serviceWorkers: "block",
  });
  page.setDefaultTimeout(8000);
  await page.route("https://**/*", (r) => r.abort());
  page.on("dialog", (d) => d.accept());
  await page.addInitScript(() => {
    const original = window.setInterval;
    window.setInterval = (fn, ms, ...args) => {
      if (ms === 900000) window.checkPoints = fn;
      return original(fn, ms, ...args);
    };
  });
  await page.goto(server.resolvedUrls.local[0]);
  const points = async () => {
    await page.click("#settings");
    await page.click("#portableBackups");
    await page.click("#localPoints");
    await page.waitForSelector("#makePoint");
  };
  for (const title of ["Alpha", "Beta", "Gamma"]) {
    await page.click("#add");
    await page.fill("[name=title]", title);
    await page.fill("[name=author]", "سالم");
    await page.click("form .actions button");
    await page.waitForSelector(".card:has-text('" + title + "')");
  }
  await points();
  await page.click("#policy summary");
  await page.selectOption("#interval", "15");
  await page.selectOption("#limit", "20");
  await page.click("#savePolicy");
  await page.click("#makePoint");
  await page
    .locator("#hList button")
    .filter({ hasText: "يدوية" })
    .first()
    .click();
  await page.click("#pinPoint");
  const pinned = page.locator("#hList button").filter({ hasText: "مثبّتة" });
  await pinned.waitFor();
  for (let i = 0; i < 21; i++) await page.click("#makePoint");
  await page.waitForSelector("#hList button");
  await page.reload();
  await points();
  assert.equal(await page.inputValue("#interval"), "15");
  assert.equal(await page.inputValue("#limit"), "20");
  assert.equal(await page.locator("#hList button").count(), 21);
  await pinned.waitFor();
  const read = async (change = false) =>
    page.evaluate(async (change) => {
      const db = await new Promise((resolve) => {
        const r = indexedDB.open("eLibrary");
        r.onsuccess = () => resolve(r.result);
      });
      const result = await new Promise((resolve, reject) => {
        const tx = db.transaction("copies", "readwrite"),
          store = tx.objectStore("copies");
        const r = store.getAll();
        r.onsuccess = () => {
          if (!change) return;
          const [first, ...others] = r.result;
          store.delete(first.id);
          for (const b of others)
            store.put({
              ...b,
              title: b.title + " edited",
              rev: Date.now() + "-" + crypto.randomUUID(),
            });
        };
        tx.onabort = reject;
        tx.oncomplete = () => resolve(r.result);
      });
      db.close();
      return result;
    }, change);
  const originals = await read(true);
  const edited = await read();
  await page.evaluate(() => window.checkPoints());
  await page.click("#close");
  await points();
  await page
    .locator("#hList button")
    .filter({ hasText: "تلقائية" })
    .first()
    .waitFor();
  await pinned.click();
  await page.click("#selectRecovery summary");
  await page.fill("#pointQuery", "Alpha");
  await page.check(".pointRow input");
  await page.fill("#pointQuery", "Beta");
  await page.check(".pointRow input");
  assert.ok(await page.isDisabled("#restorePoint"));
  await page.click("#recoverItems");
  await page.waitForSelector("#makePoint");
  const after = await read();
  assert.equal(after.length, 3);
  assert.deepEqual(
    after.find((b) => b.title.startsWith("Gamma")),
    edited[1],
  );
  for (const b of originals.slice(0, 2))
    assert.equal(after.find((x) => x.syncId === b.syncId).title, b.title);
  await page
    .locator("#hList button")
    .filter({ hasText: "قبل الاسترجاع" })
    .first()
    .waitFor();
  await page.close();
  console.log(
    "Periodic save, pinned retention, selective recovery and safety point passed",
  );
}
