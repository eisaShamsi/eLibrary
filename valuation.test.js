import assert from "node:assert/strict";
import { preview } from "vite";
import { chromium } from "playwright";
import { minorUnits, prepareValues } from "./valuation.js";

assert.equal(minorUnits("1.005", 1, 2), 101n);
assert.equal(minorUnits("123.50", 0.003, 3), 371n);
assert.equal(minorUnits("1.55", 100, 0), 155n);
const codes = ["AED", "EUR", "USD"];
const { lines } = prepareValues(
  [
    { cost: "١٢٫٥", currency: "د.إ" },
    { cost: "3", currency: "EUR", purchase: "٣١/١٢/٢٠٢٠" },
    { cost: "3", currency: "USD", purchase: "2021-02-29" },
    { cost: "3", currency: "USD", purchase: "2099-02-28" },
    { cost: "3" },
    { cost: "0", currency: "AED" },
  ],
  "AED",
  codes,
  "2025-01-01",
);
assert.equal(lines[0].value, 1250n);
assert.equal(lines[1].day, "2020-12-31");
assert.deepEqual(
  lines.slice(2, 5).map((l) => l.reason),
  ["date", "date", "currency"],
);
assert.equal(lines[5].value, 0n);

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
  p.setDefaultTimeout(8000);
  let requests = 0;
  await p.route("https://api.frankfurter.dev/**", (route) => {
    const url = new URL(route.request().url());
    assert.equal(url.search, "?date=2024-12-18&base=USD&quotes=AED");
    requests++;
    return route.fulfill({
      json: [
        {
          date: requests === 1 ? "2024-12-19" : "2024-12-18",
          base: "USD",
          quote: "AED",
          rate: 3.6725,
        },
      ],
    });
  });
  await p.goto(server.resolvedUrls.local[0]);
  async function add(csv) {
    await p.click("#transfer");
    await p.setInputFiles("#import", {
      name: "prices.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("Title,Price,Currency,Purchase date\n" + csv),
    });
    await p.uncheck("#covers");
    await p.click("#confirm");
    await p.waitForSelector(".card");
  }
  await add("الأول,10,AED,\nالثاني,20,USD,2024-12-18\nالثالث,15,EUR,");
  await p.click("#newLibrary");
  await p.fill("#libraryName", "مكتبة دبي");
  await p.click("#saveTitle");
  await p.waitForSelector("h1:text-is('مكتبة دبي')");
  await add("الرابع,100,USD,2024-12-18");
  await p.click(".card");
  await p.selectOption("#bookLibrary", "1");
  await p.selectOption("#moveMode", "loan");
  await p.click("form .actions button");
  await p.waitForSelector("#info summary");
  async function open() {
    await p.click("#moreDesk");
    await p.click("#collectionValue");
  }
  await open();
  await p.waitForSelector("#retryRates");
  assert.match(await p.innerText("#allValue"), /10\.00/);
  await p.click("#retryRates");
  await p.waitForSelector('#allValue:has-text("450.70")');
  assert.equal(requests, 2);
  assert.match(await p.innerText("#allValue"), /جزئي/);
  const summaries = p.locator("#libraryValues summary");
  assert.equal(await summaries.count(), 2);
  assert.match(await summaries.nth(0).innerText(), /83\.45/);
  assert.match(await summaries.nth(1).innerText(), /367\.25/);
  await p.click("#close");
  await p.reload();
  await open();
  await p.waitForSelector('#allValue:has-text("450.70")');
  assert.equal(requests, 2);
  await p.waitForSelector('#allValue [data-sign="AED"]');
  assert.equal(
    await p.locator('#libraryValues summary [data-sign="AED"]').count(),
    2,
  );
  await summaries.nth(0).click();
  const row = p.locator('#libraryValues .deskRow:has-text("الثاني")');
  await row.waitFor();
  assert.equal(await row.locator('[data-sign="USD"]').count(), 2);
  assert.equal(await row.locator('[data-sign="AED"]').count(), 2);
  assert.doesNotMatch(await p.innerText("#valuation"), /AED|USD|EUR/);
  assert.match(await row.innerText(), /73\.45/);
  await p.click('#libraryValues .deskRow:has-text("الثاني")');
  assert.equal(await p.inputValue("[name=cost]"), "20");
  assert.equal(await p.inputValue("[name=currency]"), "USD");
  await p.click("#close");
  await p.click("#settings");
  await p.click("#defaultCurrencyChoice");
  await p.click('[data-currency="USD"]');
  await p.click("#done");
  await open();
  await p.waitForSelector('#allValue:has-text("120.00 $")');
  assert.equal(requests, 2);
  console.log(
    "Historical rate validation, retry, grouping, totals, local cache and original prices passed",
  );
} finally {
  await browser.close();
  await server.close();
}
