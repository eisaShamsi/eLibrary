import assert from "node:assert/strict";
import { preview } from "vite";
import { chromium } from "playwright";
import { sortBooks } from "./ordering.js";
import { shamela } from "./sources.js";
import { choose } from "./metadata.js";
assert.equal(shamela("النوازل في الرضاع")[0].link, "https://shamela.ws/book/2");
assert.equal(
  choose({ title: "موسى", author: "د. علي" }, [
    { title: "موسي", author: "علي", pages: 22 },
  ]).pages,
  22,
);
const rows = [
  { title: "باء", purchase: "٢/٣/٢٠٢٤", coverUpdatedAt: 10 },
  { title: "ألف", purchase: "2023-10-12", coverUpdatedAt: 20 },
  { title: "جيم" },
];
for (const [order, title] of [
  [2, "ألف"],
  [7, "جيم"],
  [9, "باء"],
  [10, "ألف"],
  [11, "ألف"],
  [13, "جيم"],
]) {
  sortBooks(rows, order, false, (b) => !!b.coverUpdatedAt);
  assert.equal(rows[0].title, title);
}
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
  p.setDefaultTimeout(12000);
  const calls = [];
  await p.route("https://**/*", (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === "archive.org" && u.pathname.startsWith("/services/img/"))
      return route.fulfill({
        path: "public/logo.svg",
        contentType: "image/svg+xml",
        headers: { "Access-Control-Allow-Origin": "*" },
      });
    if (u.hostname === "archive.org") {
      const q = u.searchParams.get("q");
      calls.push(q);
      const book = q.includes("كتاب ألف");
      return route.fulfill({
        json: {
          response: {
            docs: q.includes("creator:")
              ? []
              : [
                  {
                    identifier: book ? "a" : "b",
                    title: book ? "كتاب ألف" : "كتاب باء",
                    creator: book ? "مؤلف" : "كاتب آخر",
                    year: "2001",
                  },
                ],
          },
        },
      });
    }
    if (u.hostname === "static.example.org")
      return route.fulfill({
        path: "public/logo.svg",
        contentType: "image/svg+xml",
      });
    return route.fulfill({ json: { docs: [], items: [] } });
  });
  await p.goto(server.resolvedUrls.local[0]);
  await p.click("#transfer");
  await p.setInputFiles("#import", {
    name: "covers.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Title,Author,Cover URL\nكتاب ألف,مؤلف,\nكتاب باء,مؤلف,\nكتاب جيم,مؤلف,https://static.example.org/existing",
    ),
  });
  await p.click("#confirm");
  await p.click("#maintenance");
  await p.click("#coverScope");
  await p.waitForSelector('.card img[src^="data:image/jpeg"]');
  await p.waitForSelector('#automatic[aria-pressed="false"]');
  assert.equal(calls.length, 4);
  assert(!calls.some((s) => s.includes("جيم")));
  assert.match(
    await p.innerText("#coverStats"),
    /محفوظة على الجهاز 1.*خارجية 1.*مقترحات 1/,
  );
  await p.click("#reviewCovers");
  await p.waitForSelector(".proposals button");
  assert.match(await p.innerText(".proposals"), /Internet Archive/);
  await p.click(".proposals button");
  await p.waitForSelector("dialog", { state: "hidden" });
  await p.selectOption("#order", "11");
  await p.reload();
  await p.waitForSelector(".card");
  assert.equal(await p.inputValue("#order"), "11");
  assert.equal(
    await p.locator(".card .meta b").first().textContent(),
    "كتاب باء",
  );
  assert.equal(await p.locator('.card img[src^="data:image/jpeg"]').count(), 2);
  await p.locator(".card").first().click();
  assert.equal(await p.inputValue("[name=year]"), "");
  assert.equal(await p.inputValue("[name=author]"), "مؤلف");
  assert.equal(calls.length, 4);
  console.log(
    "Shamela index, ordering, Archive fallback, covers-only, review and local storage passed",
  );
} finally {
  await browser.close();
  await server.close();
}
