import { preview } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { schedule, extract, network } from "./memory-core.js";
assert.equal(
  schedule({ step: 1 }, true, new Date(2028, 1, 28)).due,
  "2028-03-02",
);
assert.equal(
  schedule({ step: 5 }, false, new Date(2028, 1, 28)).due,
  "2028-02-29",
);
assert.equal(extract("Sun. Water rises.", "مياه"), "Water rises.");
assert.equal(
  network([
    { bookKey: "1", note: "Water" },
    { bookKey: "2", note: "ماء" },
  ])[0].books.size,
  2,
);
const server = await preview({
  base: "/eLibrary/",
  preview: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  for (const lang of ["ar", "en"]) {
    const p = await browser.newPage({
      viewport: { width: 390, height: 844 },
      serviceWorkers: "block",
    });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("dialog", (d) => d.accept());
    p.setDefaultTimeout(24000);
    await p.route("https://**/*", (r) => r.abort());
    await p.addInitScript((l) => {
      localStorage.lang = l;
      localStorage.multiSourceBooks = "off";
      window.showDirectoryPicker = () => navigator.storage.getDirectory();
    }, lang);
    await p.goto(server.resolvedUrls.local[0]);
    const ar = lang === "ar";
    const titles = ar
      ? ["الماء في المدينة", "حياة الواحات"]
      : ["Urban water", "Oasis life"];
    const notes = ar
      ? [
          "يجمع السكان مياه الأمطار فوق الأسطح.",
          "توزّع الأفلاج المياه بين المزارع.",
        ]
      : [
          "Rooftops collect rain water.",
          "Channels distribute water among farms.",
        ];
    for (const title of titles) {
      await p.click("#add");
      await p.fill("[name=title]", title);
      await p.click("form .actions button");
      await p.waitForSelector(".card");
    }
    await p.click("#settings");
    await p.click("#linkFolder");
    await p.waitForSelector(
      "#cloudState:has-text('✓'),#cloudState:has-text('آخر مزامنة'),#cloudState:has-text('Last folder sync')",
    );
    await p.check("#enableReading");
    await p.click("#done");
    await p.click("#daily summary");
    await p.click("#knowledgeNotebook");
    const items = p.locator(".memItem");
    for (const [i, title] of titles.entries()) {
      await p.click("#memory .memEdit summary");
      await p.fill(".memEdit input", title);
      await p.fill(".memEdit textarea", notes[i]);
      await p.click("#memSave");
      await items.nth(i).waitFor();
    }

    await p.fill(".memBar input[type=search]", ar ? "water" : "مياه");
    assert.equal(await items.count(), 2);
    await p.click("#memTab1");
    assert.equal(await p.locator(".memBranches button").count(), 2);
    await p.click(".memBranches button");
    assert.equal(await items.count(), 1);
    await p.click("#memTab2");
    await p.click(".memItem summary");
    await p.click("#memTab0");
    await p.click(".memActions button");
    await p.fill(
      ".memItem .memEdit input",
      ar
        ? "كيف تتقاسم المزارع مياه الواحة؟"
        : "How is water shared in the oasis?",
    );
    await p.click("#memSaveCard");
    await p.waitForSelector(".memItem .memEdit small");
    await p.click("#memTab3");
    await p.click("#memReveal");
    await p.click(".memActions button:nth-child(2)");
    await p.waitForSelector(".memItem bdi");
    const sync = async () => {
      await p.fill("#memory input[type=password]", "example phrase 49");
      await p.click("#memPreview");
      await p.waitForSelector("#memSync");
      await p.click("#memSync");
      await p.waitForSelector("#memory [role=status]:has-text('✓')");
    };
    await p.click("#memTab4");
    await sync();
    const raw = await p.evaluate(async () => {
      const dir = await (
        await navigator.storage.getDirectory()
      ).getDirectoryHandle("Books");
      return (
        await (await dir.getFileHandle("riwaq-memory-v1-1")).getFile()
      ).text();
    });
    assert(raw.startsWith("RIWAQ01"));
    assert(!raw.includes(notes[0]) && !raw.includes(titles[1]));
    await p.fill("#memory input[type=password]", "wrong phrase 49");
    await p.click("#memPreview");
    await p.waitForSelector("#memory [role=status]:not(:empty)");
    assert.equal(await p.locator("#memSync").count(), 0);
    await p.click("#memTab0");
    await p.click(".memActions button:nth-child(2)");
    await items.nth(1).waitFor({ state: "detached" });
    await p.click("#memTab4");
    await sync();
    await p.click("#memTab0");
    assert.equal(await items.count(), 2);
    assert.deepEqual(errors, []);
    await p.close();
  }
  console.log("Knowledge notebook, review and encrypted merge passed");
} finally {
  await browser.close();
  server.httpServer.close();
}
