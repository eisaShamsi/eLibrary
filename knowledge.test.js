import { preview } from "vite";
import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const server = await preview({
  base: "/eLibrary/",
  preview: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  const errors = [],
    sent = [];
  async function device() {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
      serviceWorkers: "block",
    });
    page.setDefaultTimeout(7000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("dialog", (d) => d.accept());
    await page.route("https://**/*", (route) => {
      const url = new URL(route.request().url());
      if (!url.toString().includes("Tolkien")) return route.abort();
      sent.push(url.href);
      if (url.hostname === "openlibrary.org")
        return route.fulfill({
          json: {
            docs: [
              {
                title: "Sample <svg>",
                isbn: ["9780306406157"],
                key: "/works/OL1W",
              },
            ],
          },
        });
      if (url.hostname === "api.crossref.org")
        return route.fulfill({
          json: {
            message: {
              items: [{ title: ["Article"], DOI: "10.1000/example" }],
            },
          },
        });
      return route.fulfill({ status: 429 });
    });
    await page.goto(server.resolvedUrls.local[0]);
    return page;
  }
  const p = await device();
  await p.click("#transfer");
  await p.setInputFiles("#import", {
    name: "works.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Title,Author,Publisher,Translator,Contributors,Uniform title,Author aliases,Contents,ISBN\nرحلة,Tolkien,دار نشر,سليم,هند,Journey,تولكين,private excerpt,9780306406157\nJourney,Tolkien,دار نشر,Anne,Sam,Journey,,,\n東京,別人,東京出版,,,Journey,,,",
    ),
  });
  await p.click("#confirm");
  // Demo cards can still be visible while the import transaction finishes.
  await p.waitForSelector('.card:has-text("東京")');
  assert.equal(await p.locator(".card").count(), 3);
  await p.click("#discover");
  await p.click("#openKnowledge");
  assert.ok(
    await p
      .locator("#knowledge")
      .evaluate((el) => el.clientWidth >= el.parentElement.clientWidth - 1),
  );
  await p.fill("#creditQuery", "تولكين");
  await p.click(".kRow");
  assert.equal(await p.locator("#knowledge .deskRow").count(), 2);
  await p.fill("#creditQuery", "");
  for (const [role, n] of [
    ["publisher", 2],
    ["translator", 2],
    ["contributors", 2],
    ["work", 2],
    ["author", 2],
  ]) {
    await p.selectOption("#creditType", role);
    assert.equal(await p.locator(".kRow").count(), n);
  }
  await p.click(".kRow:has-text('Tolkien')");
  await p.click("#creditList button:nth-of-type(2)");
  assert.equal(sent.length, 0);
  await p.click("#remoteOptions button");
  await p.waitForSelector("#knowledge article strong");
  await p.waitForFunction(() =>
    document
      .querySelector("#knowledge [role=status]")
      .textContent.includes("3/3"),
  );
  assert.equal(await p.locator("#knowledge article").count(), 2);
  assert.equal(await p.locator("#knowledge article svg").count(), 0);
  assert.equal(sent.length, 3);
  assert(!sent.join().includes("private"));
  assert(
    await p.evaluate(
      () =>
        document.querySelector("dialog").scrollWidth <=
        document.querySelector("dialog").clientWidth,
    ),
  );
  await p.click("#close");
  await p.click("#searchBooks");
  await p.fill("#passageQuery", "private");
  await p.press("#passageQuery", "Enter");
  await p.click("#passages li summary");
  await p.click("#passages li details button");
  await p.waitForSelector("#passages li details small:not(:empty)");
  await p.click("#quotes summary");
  await p.waitForSelector("#quotes p");
  await p.click("#quoteBackup summary");
  const secret = "temporary password test";
  const password = "#quoteBackup input[type=password]";
  await p.fill(password, secret);
  async function download(page, id) {
    const pending = page.waitForEvent("download");
    await page.click(id);
    return readFile(await (await pending).path());
  }
  const backup = await download(p, "#quoteDownload");
  assert(!backup.includes("private excerpt"));
  await p.click("#close");
  await p.click("#settings");
  const option = '[data-sync-option="quotes"]';
  assert.equal(await p.isChecked(option), false);
  assert(!JSON.parse(await download(p, "#shareCloud")).quotes);
  await p.click("#syncNone");
  await p.check(option);
  const buffer = await download(p, "#shareCloud"),
    data = JSON.parse(buffer);
  assert.equal(data.rows.length, 0);
  assert.equal(data.quotes.length, 1);
  assert(!data.quotes[0].id);
  const peer = await device();
  async function receive() {
    await peer.click("#settings");
    await peer.click("#syncNone");
    await peer.check(option);
    await peer.setInputFiles("#cloudFile", {
      name: "library.json",
      mimeType: "application/json",
      buffer,
    });
    await peer.waitForSelector("#cloudState:not(:empty)");
    await peer.click("#researchStorage");
    await peer.waitForSelector("#quotes summary");
  }
  await receive();
  await peer.waitForSelector("#quotes p");
  assert.match(await peer.innerText("#quotes p"), /private excerpt/);
  await peer.click("#close");
  await receive();
  await peer.waitForSelector("#quotes p");
  assert.equal(await peer.locator("#quotes p").count(), 1);
  await peer.click("#quotes > div button");
  await peer.waitForSelector("#quotes p", { state: "detached" });
  await peer.click("#close");
  await receive();
  await peer.click("#quoteBackup summary");
  await peer.setInputFiles("#quoteBackup input[type=file]", {
    name: "backup.riwaq",
    mimeType: "application/octet-stream",
    buffer: backup,
  });
  await peer.fill(password, secret + "x");
  await peer.click("#quoteRead");
  await peer.waitForSelector("#quoteBackup small[role]:not(:empty)");
  assert(!(await peer.isVisible("#quoteRestore")));
  assert.equal(await peer.locator("#quotes p").count(), 0);
  await peer.fill(password, secret);
  await peer.click("#quoteRead");
  await peer.click("#quoteRestore");
  await peer.waitForSelector("#quotes p");
  assert.equal(await peer.locator("#quotes p").count(), 1);
  assert.deepEqual(errors, []);
  console.log(
    "Directory, external search isolation, quotation sync, replay, deletion and encrypted restore passed",
  );
} finally {
  await browser.close();
  await server.close();
}
