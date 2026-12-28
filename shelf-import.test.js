import { chromium } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
import { reviewTitles } from "./shelf-import.js";
assert.deepEqual(
  reviewTitles("کتاب\nكتاب\nBook\nBook", [{ title: "كتاب" }], true),
  { titles: ["Book"], duplicates: ["کتاب", "كتاب", "Book"] },
);
import { detectSpines } from "./spine-detection.js";
// Same-colour spines with thin dark seams, modest skew and interrupted edges.
for (const slope of [-0.12, -0.04, 0, 0.04, 0.12]) {
  const width = 480,
    height = 320,
    data = new Uint8ClampedArray(width * height * 4);
  assert.deepEqual(detectSpines({ width, height, data }), []);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const c = x - Math.round(slope * (y - height / 2));
      const gap =
        y > 20 &&
        y < 305 &&
        [62, 184, 270, 373].some((k) => Math.abs(k - c) < 2);
      data.fill(gap ? 9 : 200, (y * width + x) * 4, (y * width + x) * 4 + 3);
    }
  const boxes = detectSpines({ width, height, data });
  assert.equal(boxes.length, 5);
  assert.ok(Math.abs(boxes[1].width - 122) < 5);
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
  await open();
  await p.selectOption("#spineLang select:first-of-type >> nth=0", "eng");
  await p.selectOption("#spineLang select >> nth=1", "");
  const colored = await p.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 1200;
    c.height = 900;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#332816";
    ctx.fillRect(0, 0, c.width, c.height);
    const books = [
      "Global History",
      "Marine Biology",
      "National Strategic Planning",
      "World Atlas",
      "Digital Libraries",
      "The Silk Road",
    ];
    for (const [i, title] of books.entries()) {
      ctx.save();
      ctx.fillStyle = [
        "#fcf0ce",
        "#033849",
        "#f5d27b",
        "#750825",
        "#edede5",
        "#193449",
      ][i];
      ctx.fillRect(200 * i + 3, 10, 194, 880);
      ctx.fillStyle = i % 2 ? "#fff" : "#171923";
      ctx.translate(200 * i + 100, 450);
      ctx.rotate(i % 3 === 0 ? Math.PI / 2 : -Math.PI / 2);
      ctx.textAlign = "center";
      ctx.font = "bold 48px sans-serif";
      ctx.fillText(title, 0, 15);
      ctx.restore();
    }
    return c.toDataURL().split(",")[1];
  });
  await p.setInputFiles("#shelfUpload", {
    name: "shelf.png",
    mimeType: "image/png",
    buffer: Buffer.from(colored, "base64"),
  });
  await p.waitForSelector("#spineTitles:enabled", { timeout: 90000 });

  const spineRows = p.locator(".spineRow");
  assert.equal(await spineRows.count(), 6);
  assert.equal(await spineRows.first().getAttribute("data-state"), "owned");
  assert.equal(await spineRows.nth(2).getAttribute("data-state"), "owned");
  await p.click(".spineFrame button:nth-of-type(2)");
  assert.equal(
    await p.evaluate(() => document.activeElement.value),
    "Marine Biology",
  );
  await spineRows.nth(1).locator("input[type=text]").fill("Global History");
  assert.equal(await spineRows.nth(1).getAttribute("data-state"), "owned");
  await spineRows.nth(1).locator("input[type=text]").fill("Ocean Life");
  assert.equal(await spineRows.nth(1).getAttribute("data-state"), "new");
  await spineRows.nth(1).locator("input[type=checkbox]").uncheck();
  assert.match(await p.innerText("#saveShelf"), /\(3\)/);
  await p.click("#spatialToggle");
  await p.fill("#spinePlace", "A1");
  await p.waitForSelector("#keepPhoto");
  assert.equal(await p.isChecked("#keepPhoto"), false);
  await p.check("#keepPhoto");
  p.once("dialog", d => d.accept());
  await p.click("#finishShelf");
  await p.waitForSelector(".sBar");
  await p.click("#openTwin");
  await p.waitForSelector(".photoFrame img");
  assert.equal(await p.isChecked("#keepPhoto"), false);
  await p.click("#close");
  await p.waitForSelector(".spineRow", { state: "detached" });
  assert.equal(await p.locator(".card:has-text('World Atlas')").count(), 0);
  await open();
  await p.selectOption("#spineLang select >> nth=0", "ara");
  await p.selectOption("#spineLang select >> nth=1", "");
  const stack = await p.evaluate(async () => {
    await document.fonts.ready;
    const c = document.createElement("canvas");
    c.width = 1000;
    c.height = 600;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "black";
    ctx.fillRect(0, 0, 1000, 600);
    ["تاريخ العرب", "علم النفس", "الحضارة العربية"].forEach((title, i) => {
      ctx.fillStyle = ["#f3dfab", "#203943", "#e7edd2"][i];
      ctx.fillRect(0, i * 200 + 3, 1000, 194);
      ctx.fillStyle = i === 1 ? "white" : "black";
      ctx.font = 'bold 68px "Noto Sans Arabic Variable", sans-serif';
      ctx.direction = "rtl";
      ctx.textAlign = "center";
      ctx.fillText(title, 500, 200 * i + 120);
    });
    return c.toDataURL().split(",")[1];
  });
  await p.setInputFiles("#shelfUpload", {
    name: "stack.png",
    mimeType: "image/png",
    buffer: Buffer.from(stack, "base64"),
  });
  await p.waitForSelector("#spineTitles:enabled", { timeout: 90000 });
  const observed = await p
    .locator(".spineRow input[type=text]")
    .evaluateAll((nodes) => nodes.map((n) => n.value));

  assert.equal(observed.length, 3);
  assert.ok(observed.some((title) => title.includes("العرب")));
  assert.ok(await p.locator("#visualInventory").isVisible());
  const wait = p.waitForEvent("download");
  await p.click("#visualInventory button");
  const download = await wait;
  const report = await (
    await import("node:fs/promises")
  ).readFile(await download.path(), "utf8");
  assert.ok(report.includes(observed.find((title) => title.includes("العرب"))));
  assert.ok(!report.includes("data:image"));
  await p.click("#close");
  assert.equal(await p.locator(".card:has-text('تاريخ العرب')").count(), 0);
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
