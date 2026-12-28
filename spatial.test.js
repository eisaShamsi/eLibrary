import { compareShelf, shelfHistory, possibleMoves } from "./spatial.js";
import { preview } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";

const a = { title: "كتاب", isbn: "9780306406157" },
  b = { title: "كِتاب", isbn: "9780140328721" },
  c = { title: "کتاب" };
assert.deepEqual(compareShelf([a, b], [c, a]), { missing: [], added: [] });
assert.deepEqual(compareShelf([a], [b]), { missing: [a], added: [b] });
assert.deepEqual(
  compareShelf([a, a], [{ title: "Different", isbn: "0306406152" }]),
  { missing: [a], added: [] },
);
const snapshot = (id, shelf, books, complete = true) => ({
  id,
  parts: ["R", "C", shelf],
  complete,
  rows: books.map((book) => ({ book, checked: true })),
});
const logs = [
  snapshot(1, "1", [a]),
  snapshot(2, "1", [], false),
  snapshot(3, "2", [a]),
];
assert.equal(possibleMoves(shelfHistory(logs)).length, 0);
logs.push(snapshot(4, "1", []));
assert.equal(possibleMoves(shelfHistory(logs)).length, 1);
assert.equal(
  possibleMoves(shelfHistory([...logs, snapshot(5, "3", [a])])).length,
  0,
);

const server = await preview({
  base: "/eLibrary/",
  preview: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(10000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("dialog", (d) => d.accept());
  await p.route("https://**/*", (r) => r.abort());
  await p.addInitScript(() => (localStorage.multiSourceBooks = "off"));
  await p.goto(server.resolvedUrls.local[0]);
  const open = async () => {
    await p.click("#imageSearch");
    await p.click("#importShelf");
    await p.click("#spatialToggle");
  };
  await open();
  await p.fill("#sRoom", "دبي");
  await p.fill("#sCase", "C");
  await p.fill("#spinePlace", "1");
  await p.fill("#spineTitles", "كتاب\n日本語");
  await p.click("#prepareTitles");
  await p.locator(".spineRow input[type=checkbox]").last().uncheck();
  await p.click("#draftShelf");
  await p.waitForSelector("#resumeShelf:enabled");
  await p.reload();
  await open();
  await p.click("#resumeShelf");
  assert.equal(await p.inputValue("#sRoom"), "دبي");
  assert.equal(await p.inputValue("#spinePlace"), "1");
  assert.equal(
    await p.locator(".spineRow input[type=checkbox]").last().isChecked(),
    false,
  );
  await p.locator(".spineRow input[type=checkbox]").last().check();
  const finish = async (n) => {
    await p.click("#finishShelf");
    await p.waitForFunction(
      (n) => document.querySelector("#sHistory").length === n,
      n,
    );
  };
  await finish(2);
  await p.locator(".spineRow input[type=checkbox]").first().uncheck();
  await finish(3);
  assert.match(await p.innerText(".sDelta"), /كتاب/);
  await p.fill("#spinePlace", "2");
  await p.locator(".spineRow input[type=checkbox]").first().check();
  await p.locator(".spineRow input[type=checkbox]").last().uncheck();
  await finish(4);
  assert.match(await p.innerText(".sMove"), /كتاب/);
  await p.fill("#sSearch", "日本");
  assert.equal(await p.locator(".sBar").count(), 1);
  assert.equal(await p.locator(".sMove").count(), 0);
  assert.equal(
    await p.evaluate(() => {
      const m = document.querySelector("#spatialPanel");
      return m.scrollWidth <= m.clientWidth + 1;
    }),
    true,
  );
  await p.click("#deleteShelf");
  await p.waitForFunction(
    () => document.querySelector("#sHistory").length === 3,
  );
  await p.click("#close");
  assert.equal(await p.locator(".card:has-text('日本語')").count(), 0);
  await open();
  await p.click("#resumeShelf");
  await p.click("#saveShelf");
  await p.waitForSelector(".card:has-text('日本語')");
  const location = await p.evaluate(async () => {
    const req = indexedDB.open("eLibrary");
    const db = await new Promise(
      (resolve) => (req.onsuccess = () => resolve(req.result)),
    );
    const q = db.transaction("copies").objectStore("copies").getAll();
    return new Promise(
      (resolve) =>
        (q.onsuccess = () =>
          resolve(q.result.find((b) => b.title === "日本語")?.location)),
    );
  });
  assert.equal(location, "دبي › C › 1");
  await p.click("#newLibrary");
  await p.fill("#libraryName", "Second");
  await p.click("#saveTitle");
  await p.waitForSelector("h1:text-is('Second')");
  await open();
  await p.waitForSelector("#spatialPanel[aria-busy=false]");
  assert.equal(await p.locator("#sHistory option").count(), 0);
  assert.equal(await p.locator("#sMap .sBar").count(), 0);
  await p.fill("#spinePlace", "1");
  await p.fill("#spineTitles", "تصوير");
  await p.click("#nextShelf");
  assert.equal(await p.inputValue("#spinePlace"), "");
  assert.equal(await p.inputValue("#spineTitles"), "");
  assert.deepEqual(errors, []);
  console.log(
    "Shelf snapshots, reload, counts, map, possible movement, delete and reviewed location passed",
  );
} finally {
  await browser.close();
  server.httpServer.close();
}
