import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { preview } from "vite";
import { chromium } from "playwright";
import { propose, complements } from "./planning-engine.js";
const holdings = [
  { title: "مدخل إلى التخطيط", isbn: "123-4" },
  { title: "Advanced methods", digital: { hash: "fixture" } },
];
const match = await propose(
  "planning",
  holdings,
  async () => ({
    sections: ["Preface", "Strategic planning in cities"],
    ocr: [2],
  }),
  () => true,
  () => {},
);
assert.equal(match.hits.length, 2);
assert.ok(!match.hits[0].page);
assert.equal(match.hits[1].page, 2);
assert.ok(match.hits[1].ocr && match.hits[1].snippet.includes("planning"));
assert.deepEqual(
  complements(
    [
      { title: "Different", isbn: ["1234"], key: "/works/OL1W" },
      { title: "Advanced methods", key: "/works/OL2W" },
      { title: "Related", key: "/works/OL3W" },
      { title: "Invalid", key: "https://example.org" },
    ],
    holdings,
  ).map((row) => row.title),
  ["Related"],
);

const server = await preview({
  base: "/eLibrary/",
  preview: { host: "127.0.0.1", port: 0 },
});
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  for (const lang of ["ar", "en"]) {
    const p = await b.newPage({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 1.4,
      serviceWorkers: "block",
    });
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
    const title = ar ? "مدخل إلى تاريخ المدن" : "Introduction to urban history",
      second = ar ? "تاريخ المدن الساحلية" : "History of coastal cities",
      topic = ar ? "تاريخ" : "history";
    await p.click("#transfer");
    await p.setInputFiles("#import", {
      name: "catalog.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        "Title,Author,Year\n" +
          title +
          "," +
          (ar ? "نور علي" : "Noor Ali") +
          ",2015\n" +
          second +
          "," +
          (ar ? "سالم عمر" : "Salem Omar") +
          ",2020\n東京,別人,1999",
      ),
    });
    await p.click("#confirm");
    await p.waitForSelector('.card:has-text("東京")');
    async function download(button) {
      const pending = p.waitForEvent("download");
      await p.click(button);
      return readFile(await (await pending).path(), "utf8");
    }
    async function snapshot() {
      await p.click("#settings");
      const data = JSON.parse(await download("#shareCloud"));
      await p.click("#close");
      assert.equal(data.rows.length, 3);
      return data.rows;
    }
    const before = await snapshot();
    async function open() {
      await p.click("#moreDesk");
      await p.click("#roadmaps");
    }
    await open();
    await p.click("#newRoadmap");
    await p.fill("#rmName", ar ? "نشأة المدن" : "The origins of cities");
    await p.fill("#rmTopic", topic);
    await p.selectOption("#rmKind", "3");
    await p.click("#saveRoadmap");
    await p.click("#rmSmart");
    let queries = 0;
    await p.route("https://openlibrary.org/search.json**", (route) => {
      queries++;
      const url = new URL(route.request().url());
      assert.equal(url.searchParams.get("q"), "research topic");
      return route.fulfill({
        json: {
          docs: [
            { title, key: "/works/OL1W" },
            { title: "Supplement", key: "/works/OL2W" },
          ],
        },
      });
    });
    await p.click("#rmAnalyze");
    await p.waitForSelector(".rmEvidence");
    assert.equal(await p.locator(".rmEvidence").count(), 2);
    assert.ok(
      (await p.locator(".rmEvidence").first().innerText()).includes(title),
    );
    assert.equal(queries, 0);
    await p.locator("#rmOutline input").last().fill("research topic");
    await p.click("#rmLookup");
    await p.waitForSelector("#rmExternal a:has-text('Supplement')");
    assert.equal(queries, 1);
    assert.equal(await p.locator("#rmExternal a").count(), 1);
    await p.locator(".rmEvidence input").first().check();
    await p.locator(".rmEvidence input").nth(1).check();
    for (const style of ["Chicago", "MLA", "APA"]) {
      await p.selectOption("#rmSelection select", style);
      const txt = await download("#rmCite");
      assert.ok(
        txt.includes(title) && txt.includes(second) && txt.includes("2015"),
      );
    }
    await p.click("#rmApply");
    await p.waitForSelector("#step1");
    await p.click("#close");
    await open();
    await p.click("#rmBackup");
    const password = "test-local-planning";
    const pass = "#rmArchive input[type=password]";
    await p.fill(pass, password);
    const pending = p.waitForEvent("download");
    await p.click("#rmDownload");
    const buffer = await readFile(await (await pending).path());
    assert(!buffer.includes(Buffer.from(title)));
    await p.setInputFiles("#rmArchive input[type=file]", {
      name: "plan.riwaq",
      mimeType: "application/octet-stream",
      buffer,
    });
    await p.fill(pass, "incorrect-password");
    await p.click("#rmPreview");
    await p.waitForSelector("#rmPreview:enabled");
    assert.equal(await p.isVisible("#rmRestore"), false);
    await p.fill(pass, password);
    await p.click("#rmPreview");
    await p.waitForSelector("#rmRestore");
    await p.click("#rmRestore");
    await p.waitForSelector("#rmArchive [role=status]:has-text('✓ 0')");
    await p.click("#close");
    await open();
    await p.click(".rmPlan:has-text('0 / 2')");
    await p.click("#rmEdit");
    await p.click("#deleteRoadmap");
    await p.click("#rmBackup");
    await p.fill(pass, password);
    await p.setInputFiles("#rmArchive input[type=file]", {
      name: "plan.riwaq",
      mimeType: "application/octet-stream",
      buffer,
    });
    await p.click("#rmPreview");
    await p.click("#rmRestore");
    await p.waitForSelector("#rmArchive [role=status]:has-text('✓ 1')");
    await p.click("#close");
    assert.deepEqual(await snapshot(), before);
    await p.click("#settings");
    const option = '[data-sync-option="roadmaps"]';
    assert.equal(await p.isChecked(option), false);
    assert(!JSON.parse(await download("#shareCloud")).roadmaps);
    await p.click("#syncNone");
    await p.check(option);
    const sync = await download("#shareCloud");
    const data = JSON.parse(sync);
    assert.equal(data.rows.length, 0);
    assert.equal(data.roadmaps.length, 2);
    assert(!sync.includes(title));
    const peer = await b.newPage({ serviceWorkers: "block" });
    peer.on("dialog", (d) => d.accept());
    await peer.route("https://**/*", (r) => r.abort());
    await peer.goto(server.resolvedUrls.local[0]);
    for (let i = 0; i < 2; i++) {
      await peer.click("#settings");
      await peer.click("#syncNone");
      await peer.check(option);
      await peer.setInputFiles("#cloudFile", {
        name: "library.json",
        mimeType: "application/json",
        buffer: Buffer.from(sync),
      });
      await peer.waitForSelector("#cloudState:not(:empty)");
      await peer.click("#close");
      await peer.click("#moreDesk");
      await peer.click("#roadmaps");
      await peer.waitForSelector(".rmPlan");
      assert.equal(await peer.locator(".rmPlan").count(), 2);
      await peer.click("#close");
    }
    await peer.close();
    assert.deepEqual(errors, []);

    await p.close();
  }
} finally {
  await b.close();
  server.httpServer.close();
}
