import { preview } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { localDay, progress, shortlist } from "./daily.js";
import { catalogKey } from "./script-search.js";
const day = "2026-12-31";
assert.equal(localDay(new Date(2026, 11, 31, 23)), day);
const state = { ...progress(null, "2026-12-30"), today: 25, annual: 400 };
const corrected = { ...progress(state, day), today: 7 };
assert.equal(progress(corrected, day).before, 25);
assert.deepEqual(progress(corrected, "2027-01-01"), {
  ...progress(null, "2027-01-01"),
  annual: 400,
});
const rows = Object.freeze(
  [
    { title: "Été", status: "1" },
    { title: "Été", status: "2" },
    { title: "الأيّام" },
  ].map(Object.freeze),
);
assert.deepEqual(shortlist(rows, "", catalogKey, day), [rows[0], rows[2]]);
assert.equal(shortlist(rows, "الايام", catalogKey, day)[0], rows[2]);
assert.equal(shortlist(rows, "été", catalogKey, day).length, 2);
assert.deepEqual(shortlist([], "", catalogKey, day), []);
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
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.setDefaultTimeout(15000);
  await p.route("https://**/*", (r) => r.abort());
  await p.goto(server.resolvedUrls.local[0]);
  const cards = () => p.locator("#results .card").allTextContents();
  await p.waitForSelector("#results .card");
  const before = await cards();
  await p.evaluate(() => {
    document.querySelector("#daily summary").click();
    const input = document.querySelector("#daily [name=topic]");
    input.value = "Gatsby";
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await p.waitForSelector(".dailyPick button");
  assert.equal(await p.inputValue("#daily [name=topic]"), "Gatsby");
  const save = () => p.click("#daily .primary");
  await p.fill("#daily [name=topic]", "Gatsby");
  await p.fill("#daily [name=daily]", "30");
  await p.fill("#daily [name=annual]", "600");
  await p.fill("#daily [name=today]", "25");
  await save();
  assert.match(await p.textContent(".dailyPick"), /Gatsby/);
  await p.fill("#daily [name=today]", "12");
  await save();
  await p.reload();
  await p.click("#daily summary");
  await p.waitForSelector(".dailyPick button");
  assert.deepEqual(
    await p
      .locator("#daily progress")
      .evaluateAll((nodes) => nodes.map((q) => q.value)),
    [12, 12],
  );
  assert.deepEqual(await cards(), before);
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await p.click("#daily summary");
  await p.click("#shelves");
  await p.click(".rackPreview button:nth-of-type(2)");
  assert.equal(await p.getAttribute(".featuredCopy", "data-row"), "1");
  await p.focus(".featuredCopy");
  await p.keyboard.press(
    (await p.getAttribute("html", "dir")) === "rtl"
      ? "ArrowRight"
      : "ArrowLeft",
  );
  assert.equal(await p.getAttribute(".featuredCopy", "data-row"), "0");
  await p.click("#settings");
  await p.click('#modeCards [data-mode="junior"]');
  await p.click("#useMode");
  await p.click(".juniorBook");
  await p.click("#dailyStar");
  await p.click("#goBack");
  await p.click(".juniorBook");
  assert(await p.isDisabled("#dailyStar"));
  assert.deepEqual(errors, []);
  console.log(
    "Daily goals, shelf preview, local picks and junior reward passed",
  );
} finally {
  await browser.close();
  server.httpServer.close();
}
