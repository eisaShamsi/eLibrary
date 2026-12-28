import { chromium } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
import { reviewTitles } from "./shelf-import.js";
assert.deepEqual(
  reviewTitles("کتاب\nكتاب\nBook\nBook", [{ title: "كتاب" }], true),
  { titles: ["Book"], duplicates: ["کتاب", "كتاب", "Book"] },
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
  p.on("pageerror", (e) => console.log(e.message));
  await p.route("https://**/*", (r) => r.abort());
  await p.addInitScript(() => {
    localStorage.multiSourceBooks = "off";
  });
  await p.goto(server.resolvedUrls.local[0]);
  const open = async () => {
    await p.click("#imageSearch");
    await p.click("#importShelf");
    await p.waitForSelector("#shelfChoose");
  };
  await open();
  await p.selectOption("#spineLang select:first-of-type >> nth=0", "eng");
  await p.selectOption("#spineLang select >> nth=1", "");
  const data = await p.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 1200;
    c.height = 900;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 1200, 900);
    ctx.fillStyle = "black";
    ctx.font = "bold 52px sans-serif";
    ctx.fillText("National Strategic Planning", 70, 120);
    ctx.translate(320, 800);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText("Global History", 0, 0);
    return c.toDataURL().split(",")[1];
  });
  const file = {
    name: "shelf.png",
    mimeType: "image/png",
    buffer: Buffer.from(data, "base64"),
  };
  const chooser = p.waitForEvent("filechooser");
  await p.click("#shelfChoose");
  await (await chooser).setFiles([file, { ...file, name: "second.png" }]);
  await p.waitForSelector("#spineTitles:enabled", { timeout: 90000 });
  const titles = await p.inputValue("#spineTitles");
  console.log(titles);
  assert.match(titles, /national strategic planning/i);
  assert.equal(titles.match(/global history/gi)?.length, 2);
  assert.equal(await p.getAttribute("#takeShelf", "capture"), "environment");
  assert.ok(await p.locator("#shelfImport details").isVisible());
  assert.ok(
    await p.evaluate(
      () =>
        document.querySelector("dialog").scrollWidth <=
        document.querySelector("dialog").clientWidth,
    ),
  );
  await p.fill(
    "#spineTitles",
    "National Strategic Planning\nGlobal History\nGlobal History",
  );
  await p.fill("#spinePlace", "A-12");
  assert.match(await p.innerText("#saveShelf"), /\(2\)/);
  await p.click("#saveShelf");
  await p.waitForSelector(".card:has-text('Global History')");
  await p.reload();
  await open();
  await p.fill("#spineTitles", "Global History");
  assert.ok(await p.isDisabled("#saveShelf"));
  await p.click("#close");
  await p.fill("#q", "ما الكتب التي تتناول التخطيط الوطني الاستراتيجي؟");
  await p.click("#runSearch");
  await p.waitForSelector(
    ".researchBooks article:has-text('National Strategic Planning')",
  );
  assert.ok((await p.innerText(".researchBooks")).includes("↔"));
  console.log(
    "Shelf OCR, reviewed import, duplicates and cross-language search passed",
  );
} finally {
  await browser.close();
  server.httpServer.close();
}
