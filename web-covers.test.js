import assert from "node:assert/strict";
import { preview } from "vite";
import { chromium } from "playwright";
import { imageRows } from "./web-covers.js";
assert.deepEqual(
  imageRows(
    {
      images: [
        {
          link: "https://worldcat.org.fake.example",
          imageUrl: "https://bad.example/cover",
        },
        { link: "https://worldcat.org", imageUrl: "javascript:alert(1)" },
      ],
    },
    "worldcat.org",
  ),
  [],
);
const server = await preview({
  base: "/eLibrary/",
  preview: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  const page = await browser.newPage({
    serviceWorkers: "block",
    viewport: { width: 390, height: 844 },
  });
  page.setDefaultTimeout(12000);
  const calls = [],
    key = "dummy-search-token";
  let reject = false;
  await page.route("https://**/*", async (r) => {
    const req = r.request(),
      u = new URL(req.url());
    if (u.hostname === "google.serper.dev") {
      assert.equal(req.method(), "POST");
      assert.equal(req.headers()["x-api-key"], key);
      assert.equal(u.pathname, "/images");
      const { q } = req.postDataJSON();
      calls.push(q);
      if (reject) return r.fulfill({ status: 403, json: { message: "quota" } });
      const domain = q.match(/^site:([^ ]+)/)?.[1] || "gallery.example";
      const row = {
        title: "Sample",
        imageUrl: "https://img.example/" + domain,
        link: "https://catalog." + domain + "/book",
      };
      return r.fulfill({ json: { images: [row, row] } });
    }
    assert(!req.url().includes(key) && !req.headers()["x-api-key"]);
    if (u.hostname === "img.example")
      return r.fulfill({
        path: "public/logo.svg",
        contentType: "image/svg+xml",
        headers: { "Access-Control-Allow-Origin": "*" },
      });
    return r.fulfill({ json: { docs: [], items: [], response: { docs: [] } } });
  });
  await page.goto(server.resolvedUrls.local[0]);
  await page.click("#transfer");
  await page.setInputFiles("#import", {
    name: "demo.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Title,Author,Location,Notes\nحكايات قديمة,علي,private,secret\nكتاب آخر,أحمد,private,secret",
    ),
  });
  await page.click("#confirm");
  await page.click("#reviewCovers");
  await page.waitForSelector("#webSummary");
  assert.equal(calls.length, 0);
  await page.click("#close");
  async function enable(bulk) {
    await page.click("#settings");
    await page.fill("#webKey", key);
    await page.fill("#webLimit", "4");
    if (bulk) await page.check("#webBulk");
    await page.click("#enableWeb");
    assert.equal(await page.inputValue("#webKey"), "");
    await page.click("#done");
  }
  await enable(false);
  await page.click("#reviewCovers");
  await page.waitForSelector(".proposals button");
  assert.equal(await page.locator(".proposals button").count(), 4);
  const text = await page.innerText(".proposals");
  for (const label of [
    "WorldCat",
    "مكتبة محمد بن راشد",
    "مكتبة قطر الوطنية",
    "صور Google",
  ])
    assert(text.includes(label));
  assert.equal(calls.length, 4);
  assert(calls.every((q) => !q.includes("secret") && !q.includes("private")));
  assert.equal(await page.locator(".card img").count(), 0);
  await page.click("#nextCover");
  await page.waitForSelector("#findCovers:enabled");
  assert.equal(calls.length, 4);
  await page.click("#prevCover");
  await page.waitForSelector(".proposals button");
  assert.equal(calls.length, 4);
  await page.locator(".proposals button").first().click();
  await page.waitForSelector(".card img", { state: "attached" });
  await page.click("#close");
  assert(
    !(await page.evaluate(
      (k) => JSON.stringify([localStorage, sessionStorage]).includes(k),
      key,
    )),
  );
  await enable(true);
  await page.click("#maintenance");
  await page.click("#coverScope");
  await page.waitForSelector('#automatic[aria-pressed="false"]');
  assert.equal(calls.length, 8);
  await page.reload();
  await page.click("#reviewCovers");
  assert.equal(await page.locator(".proposals button").count(), 4);
  assert.equal(calls.length, 8);
  await page.click("#close");
  await enable(false);
  reject = true;
  await page.click("#reviewCovers");
  await page.click("#findCovers");
  await page.waitForFunction(() =>
    document.querySelector("#webSummary").textContent.includes("توقف"),
  );
  assert.equal(await page.locator(".proposals button").count(), 4);
  console.log(
    "Web image search, scoped sources, budget, key isolation, manual approval, saved proposals and failed requests passed",
  );
} finally {
  await browser.close();
  await server.close();
}
