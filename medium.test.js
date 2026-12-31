import { audioURL, pdfURL, exportURL } from "./file-urls.js";
import assert from "node:assert/strict";
import { preview } from "vite";
import { chromium } from "playwright";
import { section } from "./copy-medium.js";
import { portableDigital } from "./digital-record.js";
assert.equal(
  section({
    digital: { url: "https://books.apple.com/us/audiobook/test/id1" },
  }),
  "audio",
);
assert.equal(
  section({ type: "2", digital: { url: "https://shamela.ws/book/2" } }),
  "digital",
);
assert.equal(section({ type: "1" }), "1");
assert.equal(section({ type: "2" }), "2");
assert.equal(section({}), "0");
assert.equal(
  portableDigital({ hash: "a".repeat(64), format: "MP3", bytes: 123 }).format,
  "MP3",
);
const html = new Blob(["<b>text</b>"], { type: "text/html" });
assert.throws(() => audioURL(html, "constructor"), /Invalid audio/);
assert.throws(() => audioURL(new Blob(), "MP3"), /Invalid audio/);
assert.throws(() => pdfURL("file.pdf"), /Invalid PDF/);
assert.throws(() => exportURL("text", "html"), /Invalid export/);
assert.throws(() => exportURL(html, "docx"), /Invalid export/);
assert.throws(() => exportURL(html, "txt"), /Invalid export/);
const server = await preview({
  base: "/eLibrary/",
  preview: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  const p = await browser.newPage({
    serviceWorkers: "block",
    viewport: { width: 390, height: 844 },
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.addInitScript(() => (localStorage.multiSourceBooks = "off"));
  await p.goto(server.resolvedUrls.local[0]);
  const counts = () => p.locator(".tabs [data-kind] small").allTextContents();
  for (const [title, kind] of [
    ["Print", "0"],
    ["Digital", "digital"],
    ["Spoken", "audio"],
    ["Magazine", "1"],
    ["Reference", "2"],
  ]) {
    await p.click('[data-kind="' + kind + '"]');
    await p.click("#add");
    await p.fill("[name=title]", title);
    await p.click("form .actions button");
    await p.waitForSelector(".card:has-text('" + title + "')");
  }
  await p.click("[data-kind=audio]");
  await p.evaluate(() => document.fonts.ready.then(() => true));
  await p.click("#digitalAdd");
  await p.check("#digitalCopy");
  const wav = Buffer.alloc(44 + 8000 * 6, 128);
  wav.write("RIFF");
  wav.writeUInt32LE(wav.length - 8, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24);
  wav.writeUInt32LE(8000, 28);
  wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(wav.length - 44, 40);
  await p.setInputFiles("#digitalFiles", {
    name: "Listen.wav",
    mimeType: "audio/wav",
    buffer: wav,
  });
  await p.click("#digitalDone");
  await p.click(".card:has-text('Listen')");
  await p.click("#digitalOpen");
  await p.waitForFunction(
    () => document.querySelector("audio")?.readyState >= 1,
  );
  await p.context().setOffline(true);
  const url = await p.locator("audio").evaluate((a) => a.src);
  assert.match(url, /^blob:/);
  assert.equal(
    await p.evaluate(
      async (url) => (await fetch(url)).headers.get("content-type"),
      url,
    ),
    "audio/wav",
  );
  await p.locator("audio").evaluate((a) => (a.currentTime = 3));
  await p.waitForSelector(".listening small:has-text('حُفظ')");
  await p.click(".listening button");
  await p.waitForSelector(".listening", { state: "detached" });
  await p.context().setOffline(false);
  assert.equal(
    await p.evaluate(
      (url) =>
        fetch(url).then(
          () => true,
          () => false,
        ),
      url,
    ),
    false,
  );
  await p.reload();
  await p.waitForSelector(".card:has-text('Listen')");
  assert.deepEqual(await counts(), ["6", "1", "1", "1", "1", "2"]);
  await p.click("[data-kind=audio]");
  assert.equal(await p.locator(".card").count(), 2);
  await p.click(".card:has-text('Listen')");
  await p.click("#digitalOpen");
  await p.waitForFunction(
    () => document.querySelector("audio")?.currentTime >= 3,
  );
  await p.click(".listening button");
  await p.click("#close");
  await p.click(".card:has-text('Spoken')");
  await p.selectOption("[name=medium]", "1");
  await p.click("form .actions button");
  await p.waitForSelector("[data-kind=digital].active");
  assert.deepEqual(await counts(), ["6", "1", "1", "1", "2", "1"]);
  assert.deepEqual(errors, []);
  console.log(
    "Exclusive print, digital and audio counters, editing and listening resume passed",
  );
} finally {
  await browser.close();
  await server.close();
}
