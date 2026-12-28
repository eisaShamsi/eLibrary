import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { preview } from "vite";
import { chromium } from "playwright";
import { extendRows } from "./rounds.js";
const found = [{ lines: [{ title: "La Mer", confidence: 94 }], reads: 2 }];
const original = extendRows([], found);
const again = extendRows(original, found);
assert.equal(again.length, 2);
assert.equal(again[1].checked, false);
assert.equal(again[1].uncertain, true);
assert.equal(original.length, 1);
assert.equal(
  extendRows([], found.concat(found)).filter((r) => r.checked).length,
  2,
);
const server = await preview({
  base: "/eLibrary/",
  preview: { host: "127.0.0.1", port: 0 },
});
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  for (const lang of ["ar", "en"]) {
    const context = await b.newContext({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 1.4,
      serviceWorkers: "block",
    });
    const p = await context.newPage();
    const ar = lang === "ar";
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("dialog", (d) => d.accept(d.type() === "prompt" ? "2" : undefined));
    p.setDefaultTimeout(20000);
    await p.route("https://**/*", (r) => r.abort());
    await p.addInitScript((lang) => {
      localStorage.multiSourceBooks = "off";
      localStorage.lang = lang;
    }, lang);
    await p.goto(server.resolvedUrls.local[0]);
    await p.click("#imageSearch");
    await p.click("#importShelf");
    await p.click("#spatialToggle");
    await p.waitForSelector("#spatialPanel[aria-busy=false]");
    await p.fill("#spinePlace", "1");
    await p.fill("#sRoom", ar ? "غرفة القراءة" : "Reading room");
    await p.fill("#sCase", "A");
    const first = ar ? "علم الفلك" : "Astronomy",
      old = ar ? "كتاب الرحلات" : "Travel Notes";
    await p.fill("#spineTitles", first + "\n" + old);
    await p.click("#finishShelf");
    await p.waitForSelector(".sBar");
    await p.fill("#spineTitles", "");
    await p.click("#roundStart");
    await p.selectOption("#spineLang select >> nth=0", ar ? "ara" : "eng");
    await p.selectOption("#spineLang select >> nth=1", "");
    const bytes = await readFile("fixtures/spines-" + lang + ".png");
    await p.evaluate(async (png) => {
      const img = new Image();
      img.src = "data:image/png;base64," + png;
      await img.decode();
      const c = document.createElement("canvas");
      c.width = 1000;
      c.height = 540;
      const paint = () => c.getContext("2d").drawImage(img, 0, 0);
      paint();
      setInterval(paint, 100);
      navigator.mediaDevices.getUserMedia = async () =>
        (window.feed = c.captureStream(10));
    }, bytes.toString("base64"));
    await p.click("#shelfLive");
    await p.waitForFunction(
      () =>
        document
          .querySelector("#roundLive:enabled")
          ?.textContent.includes(" · 7 · ") ||
        document
          .querySelector("#roundLive:enabled")
          ?.textContent.includes(" · 6 · "),
      null,
      { timeout: 120000 },
    );
    await p.click("#roundLive");
    await p.waitForFunction(() =>
      document.querySelector("#roundLive").textContent.includes(" · 0 · "),
    );
    assert.equal(await p.evaluate(() => window.feed.active), true);
    if (ar) {
      await p.click("#roundLive");
      await p.waitForFunction(
        () =>
          / · [67] · /.test(
            document.querySelector("#roundLive:enabled")?.textContent,
          ),
        null,
        { timeout: 120000 },
      );
      assert.equal(await p.evaluate(() => window.feed.active), true);
    }
    await p.click("#shelfLive");
    await p.waitForSelector("#roundList option:nth-child(2)", {
      state: "attached",
    });
    assert.equal(await p.evaluate(() => window.feed.active), false);
    const secondCount = await p.locator(".spineRow").count();
    if (ar) assert.ok(secondCount >= 6);
    await p.fill(
      "#spineTitles",
      ar
        ? "رحلة إلى القمر\nتاريخ العلوم"
        : "Journey to the Moon\nHistory of Science",
    );
    await p.click("#roundPause");
    await p.waitForSelector("#roundDelete");
    await p.reload();
    await p.click("#imageSearch");
    await p.click("#importShelf");
    await p.click("#spatialToggle");
    await p.waitForSelector("#spatialPanel[aria-busy=false]");
    await p.click("#roundStart");
    assert.equal(await p.locator(".spineRow").count(), secondCount + 2);
    await p.selectOption("#roundList", "0");
    await p.click("#roundReport summary");
    const report = await p.innerText("#roundReport pre");
    assert.ok(report.includes(old) && report.includes(first));
    const download = p.waitForEvent("download");
    await p.click("#roundDownload");
    const file = await download;
    assert.equal((await readFile(await file.path(), "utf8")).slice(1), report);
    await p.click("#roundFinish");
    await p.waitForSelector("#sHistory option:nth-child(3)", {
      state: "attached",
    });
    assert.equal(await p.locator("#sHistory option").count(), 3);
    assert.equal(await p.locator(".photoFrame").count(), 0);
    assert.equal(await p.innerText("#roundReport pre"), report);
    // Two tabs resume the same draft. A stale writer must not replace it.
    if (!ar) {
      await p.fill("#spinePlace", "8");
      await p.fill("#sCase", "B");
      await p.click("#roundStart");
      await p.fill(
        "#spineTitles",
        Array.from({ length: 500 }, (_, i) => "Volume " + i).join("\n"),
      );
      await p.waitForFunction(
        () =>
          document.querySelector("#roundStatus").textContent ===
          "Local copy saved",
      );
      const q = await p.context().newPage();
      await q.route("https://**/*", (r) => r.abort());
      await q.goto(p.url());
      await q.click("#imageSearch");
      await q.click("#importShelf");
      await q.click("#spatialToggle");
      await q.click("#roundStart");
      assert.equal(await q.locator(".spineRow").count(), 500);
      await p.fill("#spineTitles", "Tab One");
      await p.waitForFunction(
        () =>
          document.querySelector("#roundStatus").textContent ===
          "Local copy saved",
      );
      await q.fill("#spineTitles", "Tab Two");
      await q.waitForFunction(
        () =>
          document.querySelector("#roundStatus").textContent === "Save failed",
      );
      await q.close();
      await p.reload();
      await p.click("#imageSearch");
      await p.click("#importShelf");
      await p.click("#spatialToggle");
      await p.click("#roundStart");
      assert.equal(
        await p.locator(".spineRow input[type=text]").first().inputValue(),
        "Tab One",
      );
      await p.click("#roundPause");
      await p.click("#roundDelete");
      await p.waitForSelector("#roundDelete", { state: "hidden" });
      assert.equal(await p.locator("#sHistory option").count(), 3);
    }
    assert.deepEqual(errors, []);
    await context.close();
  }
} finally {
  await b.close();
  server.httpServer.close();
}
console.log(
  "Cabinet capture, shelf switch, pause, restore, report and completion passed",
);
