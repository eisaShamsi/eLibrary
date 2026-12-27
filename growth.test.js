import { preview } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { collectionIndex, interests, isbnKey } from "./growth-match.js";
assert.equal(isbnKey("٠-٣٠٦-٤٠٦١٥-٢"), "9780306406157");
assert.equal(isbnKey("9780306406155"), "");
const local = [
  { title: "日本", work: "حِكَاية", author: "علي", rating: "5" },
  { title: "B", author: "Y" },
  { title: "C", author: "Y" },
];
assert.equal(
  collectionIndex(local)({ title: "حكاية", author: "علي" }).author,
  true,
);
assert.equal(interests(local)[0].term, "علي");
const server = await preview({
  base: "/eLibrary/",
  preview: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  const p = await browser.newPage({
    viewport: { width: 360, height: 800 },
    serviceWorkers: "block",
  });
  let round = 0,
    confirmations = 0,
    accept = true;
  const requests = [],
    errors = [];
  p.setDefaultTimeout(8000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("dialog", (d) => {
    confirmations++;
    return accept ? d.accept() : d.dismiss();
  });
  await p.route("https://**/*", (route) => {
    const url = new URL(route.request().url());
    if (!["openlibrary.org", "www.googleapis.com"].includes(url.hostname))
      return route.abort();
    requests.push(url.href);
    if (url.hostname === "www.googleapis.com")
      return route.fulfill({ status: 429 });
    if (url.pathname.includes("editions.json"))
      return route.fulfill({
        json: {
          size: 1,
          entries: [
            {
              key: "/books/OL23M",
              title: "東京",
              languages: [{ key: "/languages/jpn" }],
            },
          ],
        },
      });
    round++;
    const docs = [
      {
        key: "/works/OL22W",
        title: "Journey",
        author_name: ["Sami"],
        isbn: ["0306406152"],
      },
    ];
    if (round > 1) docs.push({ key: "/works/OL24W", title: "Other book" });
    return route.fulfill({ json: { docs } });
  });
  await p.goto(server.resolvedUrls.local[0]);
  await p.click("#transfer");
  await p.setInputFiles("#import", {
    name: "data.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Title,Author,Series,Part number,ISBN,Location\nرحلة,Sami,History,1,9780306406157,PrivateShelf\nالعالم,Sami,History,3,,",
    ),
  });
  await p.click("#confirm");
  await p.waitForSelector('.card:has-text("العالم")');
  await p.click("#discover");
  await p.click("#openGrowth");
  await p.click("#planGaps summary");
  await p.click("#planGaps details summary");
  await p.click("#planGaps article button:last-child");
  await p.waitForSelector('#fairPlans > summary:has-text("1")');
  await p.click("#taste summary");
  await p.click("#taste button");
  assert.equal(await p.inputValue("#growth form input"), "Sami");
  await p.click("#follow");
  assert.equal(requests.length, 0);
  await p.click("#growth form button.primary");
  await p.waitForSelector("#catalogResults .growthHit");
  assert(!requests.join("").includes("PrivateShelf"));
  await p.click("#catalogResults article > details:last-child summary");
  await p.click("#catalogResults article > details:last-child button");
  await p.waitForSelector('#catalogResults a:has-text("東京")');
  await p.click("#growth form button.primary");
  await p.waitForSelector('#catalogResults a:has-text("Other book")');
  assert.equal(await p.locator("#catalogResults article > b").count(), 1);
  const owned = p
    .locator("#catalogResults article")
    .filter({ hasText: "Journey" })
    .first();
  accept = false;
  const before = confirmations;
  await owned.locator(":scope > button").click();
  assert.equal(confirmations, before + 1);
  accept = true;
  await owned.locator(":scope > button").click();
  await p.waitForSelector('#fairPlans > summary:has-text("2")');
  await p.click("#fairPlans summary");
  const wish = p.locator("#fairPlans article").filter({ hasText: "Journey" });
  const check = wish.locator(":scope > details").last();
  await check.locator("summary").click();
  await check.locator("input").first().fill("Sharjah");
  await check.locator("button").last().click();
  await check.locator("div:has-text('Sharjah')").first().waitFor();
  assert(
    await p.evaluate(
      () =>
        document.querySelector("dialog").scrollWidth <=
        document.querySelector("dialog").clientWidth,
    ),
  );
  await wish.locator(":scope > button").click();
  await p.waitForSelector("#owned .deskRow");
  accept = false;
  const prev = confirmations;
  await p.click("#acquire");
  assert.equal(confirmations, prev + 1);
  assert(await p.isVisible("#fairQuery"));
  await p.click("#fairGrowth");
  await p.waitForSelector('#follows summary:has-text("1")');
  assert.equal(await p.locator(".card").count(), 2);
  assert.deepEqual(errors, []);
  console.log(
    "Series plan, follows, multilingual editions, ISBN, availability and duplicate review passed",
  );
} finally {
  await browser.close();
  server.httpServer.close();
}
