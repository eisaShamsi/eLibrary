import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";
import {
  isbnOf,
  rankEditions,
  reviewBooks,
  bibliography,
} from "./shelf-catalog.js";
const isbn = "9780306406157",
  other = "9780140328721";
assert.equal(isbnOf("ISBN-10: 0-306-40615-2"), isbn);
assert.equal(isbnOf("۹۷۸۰۳۰۶۴۰۶۱۵۷"), isbn);
assert.equal(isbnOf("9780306406150"), "");
const saved = {
  title: "كتاب",
  isbn,
  author: "سالم",
  id: 1,
  notes: "private",
  cost: 88,
  cover: "https://example.org/image",
  digital: { file: "private" },
};
assert.deepEqual(bibliography(saved), { title: "كتاب", isbn, author: "سالم" });
assert.equal(rankEditions("کِتاب", [saved]).length, 1);
assert.equal(rankEditions("０３０６４０６１５２", [saved])[0].reason, "isbn");
assert.equal(rankEditions("歷史研究", [{ title: "歷史研究" }]).length, 1);
assert.equal(
  rankEditions("Global Hist0ry", [{ title: "Global History" }]).length,
  1,
);
assert.equal(rankEditions("Water", [{ title: "World History" }]).length, 0);
assert.equal(
  rankEditions(
    "Book",
    [
      { title: "Book", author: "Abe" },
      { title: "Book", author: "Rami" },
    ],
    "",
    ["Rami"],
  )[0].record.author,
  "Rami",
);
assert.deepEqual(
  reviewBooks(
    [
      { title: "X", isbn: "0306406152" },
      { title: "کتاب", isbn: other },
      { title: "كتاب" },
    ],
    [saved],
    true,
  ).duplicates,
  ["X", "كتاب"],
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
  p.setDefaultTimeout(12000);
  const errors = [],
    requests = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  await p.addInitScript(() => {
    localStorage.multiSourceBooks = "off";
  });
  await p.route("https://**/*", async (r) => {
    const url = new URL(r.request().url());
    if (!["openlibrary.org", "www.googleapis.com"].includes(url.hostname))
      return r.abort();
    requests.push(url);
    if (url.hostname === "www.googleapis.com")
      return r.fulfill({
        json: {
          items: [
            {
              id: "b",
              volumeInfo: {
                title: "Global History",
                authors: ["Ada"],
                publisher: "Other Press",
                industryIdentifiers: [{ identifier: other }],
              },
            },
          ],
        },
      });
    return r.fulfill({
      json: {
        docs: [
          {
            author_name: ["Ada"],
            title: "Global History",
            editions: {
              numFound: 2,
              docs: [
                {
                  title: "Global History",
                  publisher: ["First Press"],
                  isbn: [isbn],
                  edition_name: "1",
                  publish_date: "2001",
                },
                {
                  title: "Global History",
                  publisher: ["Second Press"],
                  isbn: [other],
                  edition_name: "2",
                  publish_date: "2019",
                  number_of_pages: 320,
                  language: ["eng"],
                },
              ],
            },
          },
        ],
      },
    });
  });
  await p.goto(server.resolvedUrls.local[0]);
  const open = async () => {
    await p.click("#imageSearch");
    await p.click("#importShelf");
    await p.fill("#spineTitles", "Global History");
    await p.fill("#spinePlace", "private shelf");
    await p.click("#prepareTitles");
    await p.click(".shelfEditions summary");
    await p.waitForSelector(".shelfEditions select");
  };
  const records = () =>
    p.evaluate(
      () =>
        new Promise((resolve) => {
          const q = indexedDB.open("eLibrary");
          q.onsuccess = () => {
            const db = q.result;
            const r = db.transaction("copies").objectStore("copies").getAll();
            r.onsuccess = () => {
              db.close();
              resolve(r.result);
            };
          };
        }),
    );
  await open();
  assert.equal(requests.length, 0);
  const online = () =>
    p.locator(".shelfEditions > div > button").last().click();
  await online();
  await p.waitForSelector(".editionOption:has-text('Second Press')");
  assert.equal(requests.length, 1);
  assert.equal(requests[0].searchParams.get("title"), "Global History");
  assert.ok(!requests[0].href.includes("private"));
  assert.equal(await p.locator(".editionOption").count(), 2);
  const fields = await p.locator(".editionFields").first().boundingBox();
  assert.ok(fields.width > 180, "Readable edition details on mobile");
  assert.ok(
    await p.evaluate(
      () =>
        document.querySelector("dialog").scrollWidth <=
        document.querySelector("dialog").clientWidth,
    ),
  );
  const choose = () =>
    p.click(".editionOption:has-text('Second Press') button");
  await choose();
  assert.equal((await records()).length, 0);
  await p.fill(".spineRow input[type=text]", "Changed");
  assert.equal(await p.locator(".chosenEdition").innerText(), "");
  await p.fill(".spineRow input[type=text]", "Global History");
  await p.click(".shelfEditions summary");
  await online();
  await choose();
  await p.click("#saveShelf");
  await p.waitForSelector(".card:has-text('Global History')");
  const [book] = await records();
  assert.equal(book.author, "Ada");
  assert.equal(book.edition, "2");
  assert.equal(book.publisher, "Second Press");
  assert.equal(book.year, "2019");
  assert.equal(book.isbn, other);
  assert.equal(book.location, "private shelf");
  await open();
  await p.waitForSelector(".editionOption:has-text('Second Press')");
  assert.equal(requests.length, 2);
  await choose();
  assert.ok(await p.isDisabled("#saveShelf"));
  await p.click(".chosenEdition button");
  await p.click(".shelfEditions summary");
  await p.selectOption(".shelfEditions select", "google");
  await online();
  await p.waitForSelector(".editionOption:has-text('Other Press')");
  await p.click("#close");
  assert.deepEqual(await records(), [book]);
  assert.deepEqual(errors, []);
  console.log(
    "Local privacy, edition separation, online consent, review, duplicates and unchanged originals passed",
  );
} finally {
  await browser.close();
  server.httpServer.close();
}

import { inventory, mergeReadings, clearReading } from "./shelf-inventory.js";
import { duplicationIndex } from "./shelf-catalog.js";
import { sameSpine } from "./live-shelf.js";
const old = [
  { title: "كِتاب", confidence: 47 },
  { title: isbn, confidence: 86 },
];
const fresh = [{ title: "كتاب", confidence: 95 }];
assert.equal(clearReading(old), false);
assert.equal(clearReading(mergeReadings(old, fresh)), true);
const scan = { print: [12, 40], lines: old };
assert.ok(sameSpine(scan, [15, 39], fresh));
assert.ok(!sameSpine(scan, [126, 70], fresh));
assert.ok(!sameSpine(scan, [15, 39], [...fresh, { title: other }]));
const drafts = [
  { title: "كتاب" },
  { title: "كتاب", isbn: other },
  { title: "タイトル" },
  { title: "タイトル" },
  { title: "abc" },
].map((book, i) => ({ book, checked: i !== 4, uncertain: i === 4 }));
const result = inventory(drafts, duplicationIndex([saved]), true);
assert.deepEqual(
  result.map((r) => r.state),
  ["owned", "new", "new", "repeat", "review"],
);
assert.deepEqual(
  result.filter((r) => r.included).map((r) => r.book),
  reviewBooks(
    drafts.slice(0, 4).map((d) => d.book),
    [saved],
    true,
  ).books,
);
