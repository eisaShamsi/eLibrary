// Run after npm run build. This opt-in test downloads the pinned model (~135 MB).
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { preview } from "vite";

const server = await preview({
  base: "/eLibrary/",
  preview: { host: "127.0.0.1", port: 0 },
});
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on("dialog", (dialog) => dialog.accept());
  const downloads = [];
  context.on("request", (request) => {
    const url = new URL(request.url());
    if (url.hostname === "huggingface.co") downloads.push(url.pathname);
  });
  await page.goto(server.resolvedUrls.local[0]);
  await page.click("#transfer");
  await page.setInputFiles("#import", {
    name: "semantic.csv",
    mimeType: "text/csv",
    buffer: Buffer.from([
      "Title,Author",
      "تاريخ الحضارة المصرية القديمة,سالم",
      "The planets and stars of the solar system,Jane",
      "La cuisine française et ses recettes,Jean",
    ].join("\n")),
  });
  await page.click("#confirm");
  await page.waitForSelector(".card");
  async function openSearch() {
    await page.click("#moreDesk");
    await page.click("#librarian");
    await page.click(".deepOptions summary");
  }
  async function search(query, expected) {
    await page.fill("#ask", query);
    await page.click("#deep");
    await page.waitForFunction(
      () => /اكتمل|تعذّر|complete|unavailable/.test(document.querySelector("#thinking").textContent),
      null,
      { timeout: 180000 },
    );
    // A lexical fallback must not pass as semantic inference.
    assert.match(await page.innerText("#thinking"), /اكتمل|complete/);
    const first = await page.locator("#hits button").first().innerText();
    assert.ok(first.includes(expected), query + " → " + first);
  }
  await openSearch();
  await search("حضارة مصر في عهد الفراعنة", "الحضارة المصرية");
  await search("الكواكب والنجوم في الفضاء", "planets");
  await search("French cooking recipes", "cuisine");
  assert.ok(downloads.some((path) => path.endsWith("/model_quantized.onnx")));
  console.log("Model download and multilingual ranking passed");

  // Reload to discard the worker and its in-memory vectors.
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  downloads.length = 0;
  const response = await page.reload();
  assert.ok(response.fromServiceWorker());
  await openSearch();
  await search("Ancient Egyptian civilization", "الحضارة المصرية");
  await search("وصفات الطعام الفرنسي", "cuisine");
  assert.deepEqual(downloads, []);
  console.log("Offline semantic search passed without a new model request");
} finally {
  await browser?.close();
  server.httpServer.close();
}
