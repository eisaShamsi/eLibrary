import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";
import {
  platformKey,
  normalizeEntry,
  parseList,
  searchCatalog,
} from "./platforms.js";
const t = (s) => s.split("|")[0];
assert.equal(
  platformKey("https://shamela.ws/book/2/45"),
  platformKey("https://shamela.ws/book/2"),
);
assert.equal(
  normalizeEntry({ title: "Test", url: "javascript:alert(1)" }, "nwf", t),
  null,
);
assert.equal(
  normalizeEntry({ title: "Test", id: "B012345678" }, "kindle", t).digital.url,
  "https://read.amazon.com/?asin=B012345678",
);
assert.equal(
  normalizeEntry({ title: "Test", id: 123 }, "apple", t).digital.url,
  "https://books.apple.com/book/id123",
);
assert.equal(
  searchCatalog("shamela", "النوازل في الرضاع")[0].url,
  "https://shamela.ws/book/2",
);
assert.equal(
  parseList([
    ["اسم الكتاب", "المؤلف", "رابط الكتاب"],
    ["كتاب", "كاتب", "https://shamela.ws/book/2"],
  ])[0].author,
  "كاتب",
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
    serviceWorkers: "block",
    viewport: { width: 390, height: 844 },
  });
  p.setDefaultTimeout(20000);
  const errors = [],
    markets = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.addInitScript(() => (localStorage.multiSourceBooks = "off"));
  await p.route("https://**/*", (r) => {
    const u = new URL(r.request().url());
    if (u.hostname === "covers.openlibrary.org")
      return r.fulfill({
        path: "public/riwaq-180.png",
        contentType: "image/png",
        headers: { "Access-Control-Allow-Origin": "*" },
      });
    if (u.pathname === "/isbn/9780306406157.json")
      return r.fulfill({
        json: {
          title: "البحر",
          publishers: ["دار الكتب"],
          covers: [32],
          number_of_pages: 240,
        },
      });
    if (
      u.hostname === "www.googleapis.com" &&
      u.pathname.includes("/mylibrary/bookshelves")
    ) {
      assert.equal(r.request().headers().authorization, "Bearer mock-books");
      return r.fulfill({
        json: u.pathname.endsWith("/volumes")
          ? {
              items: [
                { id: "ExampleId", volumeInfo: { title: "Cloud shelf" } },
              ],
            }
          : { items: [{ id: 1, title: "Test shelf", volumeCount: 1 }] },
      });
    }
    if (u.hostname === "itunes.apple.com")
      markets.push(u.searchParams.get("country"));
    if (u.hostname === "itunes.apple.com")
      return r.fulfill({
        json: {
          results: [
            {
              trackId: 123,
              trackName: "Sample Apple",
              artistName: "Example",
              artworkUrl100: "https://covers.openlibrary.org/cover.png",
            },
          ],
        },
      });
    return r.fulfill({ json: { docs: [], items: [], response: { docs: [] } } });
  });
  await p.goto(server.resolvedUrls.local[0]);
  await p.click("[data-kind=digital]");
  async function open(k) {
    await p.click("#digitalAdd");
    await p.click("#pickPlatform");
    await p.selectOption("#platform", k);
  }
  async function save(title) {
    await p.click("#savePlatform");
    await p.click("#digitalDone");
    await p.locator(".card").filter({ hasText: title }).first().waitFor();
  }
  await open("nwf");
  const csv =
    "العنوان,المؤلف,ISBN,ID,DDC,LCC\nالبحر,خالد,9780306406157,lbb12345,953.5,DS10\nالبحر,خالد,9780306406157,lbb12345,953.5,DS10\nالأرض,سعيد,,lbb98765,510,Q20";
  await p.setInputFiles("#platformList", {
    name: "books.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(csv),
  });
  await p.waitForSelector("#platformCandidates a");
  assert.equal(await p.locator("#platformCandidates a").count(), 2);
  await save("البحر");
  await p.selectOption("#digitalTopic", "900");
  assert.equal(await p.locator(".card").count(), 1);
  await p.click("#digitalEnrich");
  await p.click("#digitalRun button");
  await p.waitForSelector("#digitalRun [role=status]:has-text('اكتمل')");
  await p.click("#digitalRun button");
  await p.waitForSelector(".card img");
  await p.click(".card");
  assert.equal(await p.inputValue("[name=publisher]"), "دار الكتب");
  assert.equal(await p.inputValue("[name=author]"), "خالد");
  await p.click("#close");
  await p.selectOption("#digitalSystem", "lcc");
  await p.selectOption("#digitalTopic", "Q");
  assert.equal(await p.locator(".card").count(), 1);
  await open("shamela");
  await p.fill("#platformQuery", "النوازل في الرضاع");
  await p.click("#platformFind");
  await p.locator("#platformCandidates input[type=checkbox]").first().check();
  await save("النوازل");
  await open("nwf");
  await p.setInputFiles("#platformList", {
    name: "page.html",
    mimeType: "text/html",
    buffer: Buffer.from(
      '<link rel="canonical" href="https://www.neelwafurat.com/itempage.aspx?id=lbb125"><script type="application/ld+json">{"@type":"Book","name":"دليل الباحث","author":{"name":"سالم"}}</script><script>throw Error()</script>',
    ),
  });
  await save("دليل الباحث");
  await open("apple");
  p.once("dialog", (dlg) => dlg.accept("US profile"));
  await p.click("#newAccount");
  await p.selectOption("#storeMarket", "US");
  const us = await p.inputValue("#storeAccount");
  await p.fill("#platformQuery", "Sample");
  await p.click("#platformFind");
  await p.locator("#platformCandidates input[type=checkbox]").first().check();
  assert.match(
    await p.getAttribute("#platformCandidates a", "href"),
    /\/us\/book\/id123/,
  );
  await save("Sample Apple");
  await open("apple");
  p.once("dialog", (dlg) => dlg.accept("AE profile"));
  await p.click("#newAccount");
  await p.selectOption("#storeMarket", "AE");
  await p.fill("#platformQuery", "Sample");
  await p.click("#platformFind");
  await p.locator("#platformCandidates input[type=checkbox]").first().check();
  assert.match(
    await p.getAttribute("#platformCandidates a", "href"),
    /\/ae\/book\/id123/,
  );
  await save("Sample Apple");
  assert.deepEqual(markets, ["us", "ae"]);
  await open("apple");
  await p.selectOption("#storeAccount", us);
  assert.equal(await p.inputValue("#storeMarket"), "US");
  await p.selectOption("#platform", "google");
  await p.evaluate(
    () =>
      (window.google = {
        accounts: {
          oauth2: {
            initTokenClient: (cfg) => ({
              requestAccessToken: () => {
                if (cfg.scope !== "https://www.googleapis.com/auth/books")
                  throw Error("scope");
                cfg.callback({ access_token: "mock-books" });
              },
            }),
          },
        },
      }),
  );
  await p.click("#authorizeBooks");
  await p.click("#googleShelves div button");
  await p.locator("#platformCandidates input[type=checkbox]").first().check();
  await save("Cloud shelf");
  assert.equal(
    await p.evaluate(() =>
      JSON.stringify([localStorage, sessionStorage]).includes("mock-books"),
    ),
    false,
  );
  await p.reload();
  await p.click("[data-kind=digital]");
  assert.equal(await p.inputValue("#digitalSystem"), "lcc");
  assert.equal(await p.locator(".card").count(), 7);
  assert.deepEqual(errors, []);
  console.log(
    "Platform catalogs, Arabic reports, duplicates, scoped completion, covers and subject filters passed",
  );
} finally {
  await browser.close();
  await server.close();
}
