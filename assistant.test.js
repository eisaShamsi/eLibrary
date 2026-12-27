import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { preview } from "vite";
import { chromium } from "playwright";
import { question, evidence, contextTerms } from "./semantic.js";
const q = question("ما الكتب عن حضارة الأندلس؟");
const e = evidence(q);
e.scan("Andalucía", "title", 8);
e.scan("civilisation", "page", 9, 7, true);
assert.equal(e.result().coverage, 2);
assert.equal(e.result().best.page, 7);
assert(e.result().best.ocr);
assert.equal(e.result().proofs.length, 2);
const ctx = contextTerms(q);
for (const title of ["غرناطة والأندلس", "حضارة غرناطة"])
  ctx.observe({ title }, true);
assert.equal(ctx.top()[0].name, "غرناطة");
const s = await preview({
  base: "/eLibrary/",
  preview: { host: "127.0.0.1", port: 0 },
});
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const p = await b.newPage({
    viewport: { width: 390, height: 844 },
    serviceWorkers: "block",
  });
  p.setDefaultTimeout(15000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const requests = [];
  await p.route("https://**/*", (r) => {
    if (r.request().url().startsWith("https://huggingface.co/"))
      requests.push([
        r.request().method(),
        r.request().url(),
        r.request().postData(),
      ]);
    return r.abort();
  });
  await p.goto(s.resolvedUrls.local[0]);
  p.on("dialog", (d) => d.accept());
  await p.click("#transfer");
  await p.setInputFiles("#import", {
    name: "catalog.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Title,Author,DDC,LCC,Language,Publication country,Year,Acquisition date,Cost,Currency,Status,Date read,Rating\nHistory of Andalusia,ابن خلدون,٩٠٩,D20,العربية,AE,2010,2021-05-10,15.5,AED,Read,2022,5\nالأيام,طه حسين,892,PJ,ar,مصر,2001,2022-01-02,10,AED,Reading,,\n東京,別人,501,Q,ja,JPN,2019,2022-02-03,2000,JPY,Unread,,\nExample,Carter,500,Q,English,US,2020,2024-02-29,25.30,USD,Read,2024-10-01,4\nمخطوط,عيسى,,,,,,,,,,,",
    ),
  });
  await p.click("#confirm");
  await p.waitForSelector('.card:has-text("東京")');
  async function download(button) {
    const pending = p.waitForEvent("download");
    await p.click(button);
    return readFile(await (await pending).path());
  }
  async function snapshot() {
    await p.click("#settings");
    const data = JSON.parse(await download("#shareCloud"));
    await p.click("#close");
    assert.equal(data.rows.length, 6);
    return data.rows;
  }
  await p.click("[data-kind=digital]");
  await p.click("#digitalAdd");
  await p.check("#digitalCopy");
  await p.setInputFiles("#digitalFiles", {
    name: "sample.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(
      "العنوان: رحلة القراءة\n\nThe study of astronomy and stars.",
    ),
  });
  await p.click("#digitalDone");
  await p.click("#searchBooks");
  await p.click("#textIndex summary");
  await p.click("#buildIndex");
  await p.waitForSelector("#buildIndex:enabled");
  await p.click("#close");
  const before = await snapshot();
  await p.fill("#q", "What books discuss astronomy?");
  await p.click("#runSearch");
  await p.waitForSelector("#homeAsk article");
  assert.equal(await p.locator("dialog[open]").count(), 0);
  assert.equal(await p.isVisible("#results"), false);
  await p.click(".researchToolbar button:first-child");
  await p.waitForSelector(".ragReport blockquote");
  assert.match(await p.innerText(".ragReport"), /astronomy/);
  assert.match((await download("[data-report=txt]")).toString(), /astronomy/);
  assert(
    !(await p.evaluate(() =>
      localStorage.getItem("eLibrary.recent")?.includes("astronomy"),
    )),
  );
  await p.click(".researchTitle");
  assert.match(await p.inputValue("dialog [name=title]"), /رحلة/);
  await p.click("#close");
  await p.click("#endResearch");
  await p.fill("#q", "رحلة");
  await p.press("#q", "Enter");
  assert.equal(await p.locator(".card").count(), 1);
  await p.fill("#q", "");
  await p.fill("#q", "What books discuss astronomy?");
  await p.press("#q", "Enter");
  await p.waitForSelector("#homeAsk article");
  await p
    .locator("#homeAsk article button")
    .filter({ hasText: "تلخيص نطاق" })
    .click();
  await p.click(".chapterRange button");
  assert.equal(await p.inputValue(".ragReport select"), "summary");
  assert.equal(await p.locator(".ragReport blockquote").count(), 1);
  await p.click("#endResearch");

  await p.click("#discover");
  await p.click("#askLibrary");
  const ask = async (s) => {
    await p.fill("#askText", s);
    await p.press("#askText", "Enter");
    await p.waitForSelector("#riwaqAsk [role=status]:has-text('مفهرس')");
  };
  const cards = p.locator("#riwaqAsk article");
  await ask("ما الكتب التي أملكها عن تاريخ الأندلس؟");
  assert.equal(await cards.count(), 1);
  assert.match(await cards.first().innerText(), /History of Andalusia/);
  assert.match(await cards.first().innerText(), /2 \/ 2/);
  await cards.first().locator("input").check();
  assert.match(
    (await download(".askTray button")).toString(),
    /History of Andalusia/,
  );
  await p.uncheck("#semanticMode");
  await ask("الأندلس");
  assert.equal(await cards.count(), 0);
  await p.check("#semanticMode");
  await ask("東京");
  assert.equal(await cards.count(), 1);
  await ask("علم الفلك");
  assert.equal(await cards.count(), 1);
  assert.equal(await cards.locator("mark").innerText(), "astronomy");
  await cards.locator("button").last().click();
  await p.waitForSelector(".digitalReader article mark");
  assert.equal(await p.innerText(".digitalReader article mark"), "astronomy");
  await p.click(".digitalReader button");
  assert(
    await p
      .locator("dialog[open]")
      .evaluate((d) => d.scrollWidth <= d.clientWidth),
  );
  await p.click("#close");
  await p.click("#discover");
  await p.click("#askLibrary");
  await p.locator("#riwaqAsk form details summary").last().click();
  assert.equal(requests.length, 0);
  await p.fill("#askText", "الأندلس");
  await p.click("#vectorSearch");
  await p.waitForSelector("#riwaqAsk article");
  assert.match(await p.innerText("#riwaqAsk"), /البحث الأساسي/);
  assert.deepEqual(requests, [
    [
      "GET",
      "https://huggingface.co/Xenova/multilingual-e5-small/resolve/761b726dd34fb83930e26aab4e9ac3899aa1fa78/tokenizer.json",
      null,
    ],
  ]);
  await p.click("#close");
  assert.deepEqual(await snapshot(), before);
  assert.deepEqual(errors, []);
  console.log(
    "Semantic retrieval, citations, indexed preview and unchanged records passed",
  );
} finally {
  await b.close();
  s.httpServer.close();
}
