import assert from "node:assert/strict";
import { preview } from "vite";
import { chromium } from "playwright";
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
  const errors = [],
    leaks = [];
  p.setDefaultTimeout(30000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("dialog", (d) => d.accept());
  await p.route("https://**/*", (r) => {
    if (
      r.request().url().includes("PrivateFolder") ||
      r.request().method() === "POST"
    )
      leaks.push(1);
    return r.abort();
  });
  await p.addInitScript(() => {
    localStorage.multiSourceBooks = "off";
    const interval = window.setInterval;
    window.setInterval = (fn, delay, ...args) => {
      if (delay === 300000) window.scanTick = fn;
      return interval(fn, delay, ...args);
    };
    window.showDirectoryPicker = async () =>
      (await navigator.storage.getDirectory()).getDirectoryHandle(
        window.nextDir,
      );
  });
  await p.goto(server.resolvedUrls.local[0]);
  const write = (dir, name, text) =>
    p.evaluate(
      async ([dir, name, text]) => {
        let root = await navigator.storage.getDirectory();
        for (const path of dir.split("/"))
          root = await root.getDirectoryHandle(path, { create: true });
        const file = await root.getFileHandle(name, { create: true });
        const writer = await file.createWritable();
        await writer.write(text);
        await writer.close();
      },
      [dir, name, text],
    );
  const panel = async () => {
    await p.click("[data-kind=digital]");
    await p.click("#linkedFolders");
  };
  const add = async (dir) => {
    await p.evaluate((d) => (window.nextDir = d), dir);
    await p.click("#addFolder");
  };
  const wait = async (selector) => {
    try {
      await p.waitForSelector(selector);
    } catch (e) {
      console.log(errors, await p.innerText("#folderWatch"));
      throw e;
    }
  };
  const first = "العنوان: المعرفة\nPrivateFolder 東京";
  await write("one/sub", "東京.txt", first);
  await write("two", "duplicate.TXT", first);
  await write("two", "test.txt", "Title: Another\nPrivateFolder");
  await write("two", "ignore.csv", "skip");
  await panel();
  await add("one");
  await wait('#folderWatch section:has-text("فُهرس 1")');
  await add("two");
  await wait('#folderWatch section:has-text("two"):has-text("أُضيف 1")');
  await add("one");
  await wait('#folderWatch small:has-text("بالفعل")');
  assert.equal(await p.locator("#folderWatch section").count(), 2);
  const action = (name, title) =>
    p
      .locator("#folderWatch section")
      .filter({ hasText: name })
      .getByRole("button", { name: title })
      .click();
  await action("one", "إيقاف مؤقت");
  await wait('#folderWatch section:has-text("متوقف مؤقتًا")');
  await write("one", "new.txt", "Title: Paused item");
  await write("two", "new.txt", "Title: Fresh arrival");
  await p.reload();
  await p.click("[data-kind=digital]");
  await p.waitForSelector(".card:has-text('Fresh arrival')");
  assert.equal(await p.locator(".card").count(), 3);
  await p.click("#linkedFolders");
  await action("one", "استئناف");
  await wait('#folderWatch section:has-text("one"):has-text("فُحص 2")');
  await write("two", "new.txt", "Title: Changed source title");
  await action("two", "فحص الآن");
  await wait('#folderWatch section:has-text("تغيّر المحتوى 1")');
  await action("two", "فصل المجلد");
  await p.waitForSelector('#folderWatch section:has-text("two")', {
    state: "detached",
  });
  await p.click("#close");
  assert.equal(await p.locator(".card").count(), 4);
  await p.reload();
  await panel();
  await wait("#folderWatch section");
  assert.equal(await p.locator("#folderWatch section").count(), 1);
  await p.click("#close");
  await p.click("#newLibrary");
  await p.fill("#libraryName", "Second");
  await p.click("#saveTitle");
  await p.waitForSelector("h1:text-is('Second')");
  await panel();
  await write("one", "later.txt", "Title: Only in first");
  await p.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  assert.equal(await p.locator("#folderWatch section").count(), 0);
  await p.click("#close");
  assert.equal(await p.locator(".card").count(), 0);
  await p.selectOption("#libraryPicker", "1");
  await p.click("[data-kind=digital]");
  await p.waitForSelector(".card:has-text('Only in first')");
  await write("one", "nuevo.txt", "Title: Scheduled arrival");
  await p.evaluate(() => window.scanTick());
  await p.waitForSelector(".card:has-text('Scheduled arrival')");
  await p.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle("one");
    await dir.removeEntry("nuevo.txt");
  });
  await p.click("#linkedFolders");
  await action("one", "فحص الآن");
  await wait('#folderWatch section:has-text("مفقود 1")');
  await p.click("#close");
  assert.equal(
    await p.locator(".card:has-text('Scheduled arrival')").count(),
    1,
  );
  await p.evaluate(() => {
    FileSystemDirectoryHandle.prototype.queryPermission = async () => "denied";
  });
  await p.click("#linkedFolders");
  await action("one", "فحص الآن");
  await wait('#folderWatch section:has-text("يتطلب إذنًا")');
  assert.deepEqual(errors, []);
  assert.deepEqual(leaks, []);
  console.log(
    "Persistent folders, recursive indexing, reload discovery, duplicates, pause, changed files and unlink passed",
  );
} finally {
  await browser.close();
  server.httpServer.close();
}
