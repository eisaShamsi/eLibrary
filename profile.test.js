import { preview } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { validateLinks } from "./identity-store.js";
assert.throws(() =>
  validateLinks([
    {
      book: "a",
      name: "b",
      role: "author",
      source: "VIAF",
      value: "javascript:",
    },
  ]),
);
const server = await preview({
  base: "/eLibrary/",
  preview: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  const sent = [],
    errors = [];
  async function device() {
    const p = await browser.newPage({
      viewport: { width: 360, height: 800 },
      serviceWorkers: "block",
    });
    p.on("dialog", (d) => d.accept());
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(11000);
    await p.route("https://**/*", (r) => {
      const url = new URL(r.request().url());
      if (
        !["www.wikidata.org", "ar.wikipedia.org", "openlibrary.org"].includes(
          url.hostname,
        )
      )
        return r.abort();
      sent.push(url.href);
      const labels = (ar) => ({ ar: { value: ar } });
      const claim = (value) => [
        { mainsnak: { datavalue: { value } }, references: [{}] },
      ];
      return r.fulfill({
        json:
          url.hostname === "ar.wikipedia.org"
            ? { query: { pages: { 1: { extract: "سيرة تجريبية" } } } }
            : url.hostname === "openlibrary.org"
              ? {
                  entries: [
                    { key: "/works/OL1W", title: "Private One" },
                    { key: "/works/OL2W", title: "別の本" },
                  ],
                  size: 2,
                }
              : {
                  entities: {
                    Q1: {
                      labels: labels("علي"),
                      sitelinks: { arwiki: { title: "علي" } },
                      claims: { P27: claim({ id: "Q2" }), P648: claim("OL1A") },
                    },
                    Q2: { labels: labels("الإمارات") },
                  },
                },
      });
    });
    await p.goto(server.resolvedUrls.local[0]);
    return p;
  }
  const scope = '[data-sync-option="identities"]';
  async function download(p, id) {
    const pending = p.waitForEvent("download");
    await p.click(id);
    return readFile(await (await pending).path());
  }
  async function directory(p) {
    await p.click("#discover");
    await p.click("#openKnowledge");
  }
  async function person(p) {
    await directory(p);
    await p.locator(".kRow").filter({ hasText: "علي" }).click();
    await p.click("#identities summary");
    await p.selectOption("#identities select", "0");
  }
  const p = await device();
  await p.click("#transfer");
  await p.setInputFiles("#import", {
    name: "works.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Title,Author,Translator,Publisher\nPrivate One,علي,Lee,Books",
    ),
  });
  await p.click("#confirm");
  await p.waitForSelector('.card:has-text("Private One")');
  await person(p);
  await p.locator("#identities input").last().fill("Q1");
  await p.locator("#identities button").last().click();
  await p.click("#identities article button");
  await p.click(".authorProfile summary");
  await p.locator(".creditTree button").filter({ hasText: "Lee" }).click();
  await p.waitForSelector(".creditTree div:nth-child(4) button");
  assert.equal(sent.length, 0);
  await p.locator(".authorProfile button").last().click();
  await p.waitForSelector(".authorFacts p");
  await p.waitForSelector('.authorFacts a:has-text("別の本")');
  await p.waitForSelector('.authorFacts a:has-text("الإمارات")');
  assert(!decodeURIComponent(sent.join("")).includes("Private"));
  assert.equal(await p.locator(".authorFacts a[href*='/works/']").count(), 2);
  assert(
    await p.evaluate(
      () =>
        document.querySelector("dialog").scrollWidth <=
        document.querySelector("dialog").clientWidth,
    ),
  );
  await p.click("#identityBackup summary");
  const password = "#identityBackup input[type=password]",
    secret = "private test pass";
  await p.fill(password, secret);
  const archive = await download(p, "#saveLinks");
  assert(!archive.includes("علي"));
  await p.click("#close");
  await p.click("#settings");
  assert(!(await p.isChecked(scope)));
  assert(!JSON.parse(await download(p, "#shareCloud")).identities);
  await p.check(scope);
  const snapshot = JSON.parse(await download(p, "#shareCloud"));
  assert.equal(snapshot.identities.length, 1);
  const peer = await device();
  async function receive(data) {
    await peer.click("#settings");
    await peer.check(scope);
    await peer.setInputFiles("#cloudFile", {
      name: "library.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify(data)),
    });
    await peer.waitForSelector("#cloudState:not(:empty)");
    await peer.click("#close");
  }
  await receive(snapshot);
  await receive({
    ...snapshot,
    identities: [{ ...snapshot.identities[0], value: "Q2" }],
  });
  await person(peer);
  const saved = peer.locator('#identities article a[href$="/Q1"]');
  await saved.waitFor();
  await peer.click("#identities article button");
  await saved.waitFor({ state: "detached" });
  await peer.click("#close");
  await receive(snapshot);
  await peer.click("#settings");
  assert.equal(
    JSON.parse(await download(peer, "#shareCloud")).identities.length,
    0,
  );
  await peer.click("#close");
  await directory(peer);
  await peer.click("#identityBackup summary");
  await peer.setInputFiles("#identityBackup input[type=file]", {
    name: "backup.riwaq",
    mimeType: "application/octet-stream",
    buffer: archive,
  });
  await peer.fill(password, secret + "x");
  await peer.click("#readLinks");
  await peer.waitForSelector("#identityBackup small[role]:not(:empty)");
  assert(!(await peer.isVisible("#restoreLinks")));
  await peer.fill(password, secret);
  await peer.click("#readLinks");
  await peer.click("#restoreLinks");
  await peer.waitForSelector('#identityBackup small[role]:has-text("1 / 1")');
  await peer.click("#close");
  await person(peer);
  await saved.waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Author profile, disclosure, relationship map, conflict, replay and encrypted recovery passed",
  );
} finally {
  await browser.close();
  server.httpServer.close();
}
