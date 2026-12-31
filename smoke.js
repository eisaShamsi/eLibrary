import { preview } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const server = await preview({
  base: "/eLibrary/",
  preview: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(6000);
  await page.goto(new URL("import.html", server.resolvedUrls.local[0]).href);
  await page.waitForSelector("dialog #import");
  assert.match(await page.innerText("dialog h2"), /متعدد الأوراق/);
  await page.click("#close");
  await page.click("#about");
  const official = "https://riwaqelibrary.ae/";
  assert.equal(await page.locator('link[rel="canonical"]').getAttribute("href"), official);
  assert.equal(await page.locator(".about a[dir=ltr]").last().getAttribute("href"), official);
  await page.evaluate(() => Object.defineProperty(navigator, "share", {
    configurable: true,
    value: async (data) => { window.sharedSite = data; },
  }));
  await page.click("#shareSite");
  assert.equal(await page.evaluate(() => window.sharedSite.url), official);
  await page.evaluate(() => delete navigator.share);
  const guides = await page.locator(".guideLinks a").evaluateAll(links => links.map(a => a.href));
  assert.equal(new Set(guides).size, 6);
  assert.equal(guides.filter(url => url.includes("/guide/en/")).length, 3);
  assert.equal(await page.locator('footer a[href$=".pdf"]').getAttribute("href"), "./guide/Riwaq-User-Guide.pdf");
  for (const guide of guides) {
    const response = await page.request.get(guide);
    assert.equal(response.status(), 200);
    assert.doesNotMatch(response.headers()["content-type"], /text\/html/);
  }
  await checkFlag(page);
  await page.click("#close");
  await page.click("#transfer");
  await page.setInputFiles("#import", {
    name: "fields.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Title,Binding style\nExample,Linen"),
  });
  await page.click("#confirm");
  await page.click(".card");
  page.once("dialog", (d) => d.accept());
  await page.click("#delete");
  await page.waitForSelector("dialog", { state: "hidden" });
  await page.click("#add");
  assert.equal(await page.inputValue("[name=currency]"), "AED");
  await page.click("#close");
  await page.click("#settings");
  await page.click("#defaultCurrencyChoice");
  await page.click('[data-currency="EUR"]');
  await page.click("#done");
  await page.reload();
  await page.click("#add");
  assert.equal(await page.inputValue("[name=currency]"), "EUR");
  await page.fill(".extra input", "ورقي");
  await page.fill("[name=title]", "أطلس العالم");
  const shelfLabel = 'رف ٢ <em>East</em> & "A"';
  await page.fill("[name=location]", shelfLabel);
  await page.selectOption("[name=status]", "2");
  await page.check('[name=rating][value="5"]');
  await page.selectOption("[name=acquisition]", "1");
  await page.fill("[name=purchase]", "2024-12-18");
  await page.fill("[name=cost]", "٣٥٫٥٠");
  await page.click("#currencyChoice");
  await page.fill(".currencyField input[type=search]", "aed");
  await page.click('[data-currency="AED"]');
  assert.equal(await page.inputValue("[name=currency]"), "AED");
  assert.match(await page.innerText("#currencyChoice"), /- درهم إماراتي/);
  await page.fill("[name=source]", "معرض الكتاب");
  await page.click(".actions button");
  await page.waitForSelector("dialog", { state: "hidden" });
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.context().setOffline(true);
  await page.reload();
  await page.waitForSelector(".card");
  assert.equal(await page.locator(".card").count(), 1);
  await page.fill("#q", "اطلس");
  await page.press("#q", "Enter");
  assert.equal(await page.innerText(".meta b"), "أطلس العالم");
  await page.click("#transfer");
  for (const ext of ["xlsx", "docx", "csv", "json"]) {
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      page.click("[data-format=" + ext + "]"),
    ]);
    await page.setInputFiles("#import", {
      name: file.suggestedFilename(),
      mimeType: "application/octet-stream",
      buffer: await readFile(await file.path()),
    });
    await page.waitForSelector("#confirm");
    assert.match(await page.innerText("#preview"), /تكرار محتمل 1/);
    assert.match(await page.innerText("#preview"), /أطلس العالم/);
    await page.uncheck("#skip");
    await page.click("#confirm");
    await page.waitForSelector("dialog", { state: "hidden" });
    assert.equal(await page.locator(".card").count(), 2);
    await page.click(".card");
    assert.equal(await page.inputValue(".extra input"), "ورقي");
    assert.equal(await page.inputValue("[name=location]"), shelfLabel);
    assert.equal(await page.inputValue("[name=status]"), "2");
    assert.equal(await page.inputValue("[name=rating]:checked"), "5");
    for (const [key, value] of Object.entries({
      acquisition: "1",
      purchase: "2024-12-18",
      cost: "35.50",
      currency: "AED",
      source: "معرض الكتاب",
    })) {
      assert.equal(await page.inputValue("[name=" + key + "]"), value);
    }
    page.once("dialog", (dialog) => dialog.accept());
    await page.click("#delete");
    await page.waitForSelector("dialog", { state: "hidden" });
    await page.click("#transfer");
    console.log(ext, "passed");
  }
  await page.click("#close");
  await page.click("#lang");
  assert.equal(await page.locator('footer a[href$=".pdf"]').getAttribute("href"), "./guide/en/Riwaq-User-Guide.pdf");
  await page.click("#list");
  assert.equal(await page.innerText(".bottom small"), "Read");
  assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  assert.equal(await page.locator(".rating .gold").count(), 5);
  await page.click(".card");
  await page.check('[name=rating][value="3"]');
  await page.selectOption("[name=acquisition]", "2");
  assert(await page.isHidden("#price"));
  await page.fill("[name=source]", "سارة");
  await page.click(".actions button");
  await page.waitForSelector("dialog", { state: "hidden" });
  assert.equal(await page.locator(".rating .gold").count(), 3);
  await page.click(".card");
  assert.equal(await page.inputValue("[name=source]"), "سارة");
  assert.equal(await page.inputValue("[name=cost]"), "");
  assert.equal(await page.inputValue("[name=acquisition]"), "2");
  await page.click("#clearRating");
  await page.click(".actions button");
  await page.waitForSelector("dialog", { state: "hidden" });
  assert.equal(await page.locator(".rating").count(), 0);
  await page.click("#transfer");
  await page.setInputFiles("#import", {
    name: "catalog.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("North,Someone\nSouth,Someone else"),
  });
  await page.click(".mapping summary");
  await page.fill(".offset", "0");
  await page.selectOption('[data-col="0"]', "title");
  await page.selectOption('[data-col="1"]', "author");
  assert.match(await page.innerText("#preview"), /Valid 2/);
  await page.click("#confirm");
  await page.waitForSelector("dialog", { state: "hidden" });
  assert.equal(await page.locator(".card").count(), 3);
  await page.click("#q");
  await page.click('[data-pick="0"]');
  assert.equal(await page.inputValue("#q"), "اطلس");
  await page.click("#q");
  await page.click("[data-clear]");
  const mixedQuery = 'أطلس <em>Atlas</em> & "A"';
  await page.fill("#q", mixedQuery);
  await page.click("#lang");
  assert.equal(await page.inputValue("#q"), mixedQuery);
  await page.click("#lang");
  assert.equal(await page.inputValue("#q"), mixedQuery);
  await page.fill("#q", "");
  await page.click("#filters");
  await page.selectOption("#location", shelfLabel);
  await page.click("#apply");
  assert((await page.textContent("#clear")).includes(shelfLabel));
  assert.equal(await page.locator("#clear em").count(), 0);
  assert.equal(await page.locator(".card").count(), 1);
  await page.click("#clear");
  assert.equal(await page.locator(".card").count(), 3);
  await page.click("#transfer");
  await page.setInputFiles("#import", {
    name: "new.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "عنوان الكتاب,سعر الكتاب,لون التجليد\nعنوان للتجربة,42,أحمر",
    ),
  });
  await page.click("#confirm");
  await page.waitForSelector("dialog", { state: "hidden" });
  await page.reload();
  await page.locator(".card").first().click();
  assert.equal(await page.inputValue('[name="extra:لون التجليد"]'), "أحمر");
  assert.equal(await page.inputValue("[name=cost]"), "42");
  await page.click("#close");
  await page.click("#add");
  assert(await page.isVisible("[name=cost]"));
  assert(await page.isVisible('[name="extra:لون التجليد"]'));
  await page.fill("[name=cost]", "20");
  assert.equal(await page.inputValue("[name=acquisition]"), "1");
  await page.click("#close");
  await page.click("#settings");
  await page.selectOption("[name=font]", "cairo");
  await page.selectOption("[name=cover]", "large");
  await page.selectOption("[name=size]", "120");
  await page.check('[value="night"]');
  await page.click("#aboutPrefs");
  await checkFlag(page);
  assert.match(await page.innerText(".about"), /Eisa Rashid ALSHAMSI/);
  await page.reload();
  await page.waitForSelector("#settings");
  assert.equal(await page.getAttribute("html", "data-theme"), "night");
  assert.equal(await page.getAttribute("html", "data-font"), "cairo");
  assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  const editTitle = async () => {
    await page.click("#settings");
    await page.click("#customTitle");
  };
  await editTitle();
  await page.fill("#libraryName", "مكتبة محمد سالم النعيمي");
  await page.click('[data-palette="2"]');
  await page.selectOption("#cardTheme", "pattern");
  assert.equal(
    await page.innerText("#titlePreview"),
    "مكتبة محمد سالم النعيمي",
  );
  const background = await page.locator("#titlePreview").screenshot();
  await page.setInputFiles("#cardFile", {
    name: "library.png",
    mimeType: "image/png",
    buffer: background,
  });
  await page.waitForSelector("#photoPosition");
  await page.fill("#photoPosition", "31");
  await page.click("#saveTitle");
  await page.waitForSelector("dialog", { state: "hidden" });
  await page.reload();
  await page.waitForSelector('main .hero[data-design="photo"]');
  assert.equal(await page.innerText("h1"), "مكتبة محمد سالم النعيمي");
  assert.match(
    await page
      .locator("main .hero")
      .evaluate((el) => getComputedStyle(el).backgroundImage),
    /data:image\/jpeg/,
  );
  assert(await page.evaluate(() => document.body.scrollWidth <= innerWidth));
  await editTitle();
  assert.equal(await page.inputValue("#photoPosition"), "31");
  await page.click("#clearPhoto");
  assert.equal(
    await page.getAttribute("#titlePreview", "data-design"),
    "pattern",
  );
  await page.click("#resetTitle");
  await page.click("#backTitle");
  await page.click("#done");
  assert.equal(await page.innerText("h1"), "مكتبة محمد سالم النعيمي");
  await editTitle();
  await page.click("#resetTitle");
  await page.click("#saveTitle");
  await page.waitForSelector("dialog", { state: "hidden" });
  assert.equal(await page.innerText("h1"), "My library");
  await page.click("#lang");
  assert.equal(await page.innerText("h1"), "مكتبتي");
  console.log(
    "Title preview, background, persistence, cancel and reset passed",
  );
  const online = await browser.newPage({
    serviceWorkers: "block",
    viewport: { width: 390, height: 844 },
  });
  online.setDefaultTimeout(8000);
  const queries = [];
  let followups = 0;
  await online.route("https://archive.org/**", (r) =>
    r.fulfill({ json: { response: { docs: [] } } }),
  );
  await online.route("https://www.googleapis.com/**", (r) =>
    r.fulfill({ status: 429, body: "" }),
  );
  await online.route("https://openlibrary.org/**", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/isbn/9780140328721.json") {
      followups++;
      return route.fulfill({
        json: {
          title: "كتاب أول",
          publishers: ["ناشر مختلف"],
          number_of_pages: 500,
          series: ["سلسلة العلم"],
          contributors: [
            { role: "Translator", name: "سالم" },
            { role: "Editor", name: "ماجد" },
          ],
          dewey_decimal_class: ["900"],
          lc_classifications: ["D12"],
          edition_name: "الأولى",
        },
      });
    }
    if (url.pathname === "/books/OL12M.json")
      return route.fulfill({ json: { number_of_pages: 219 } });
    const title = url.searchParams.get("title");
    queries.push(url);
    return route.fulfill({
      json: {
        docs: [
          {
            title,
            author_name: [title === "كتاب أول" ? "أحمد علي" : "Another writer"],
            cover_i: 123,
            editions: {
              numFound: 1,
              docs: [
                {
                  key: "/books/OL12M",
                  publisher: ["دار العلم"],
                  publish_date: ["2020"],
                  isbn: ["9780140328721"],
                },
              ],
            },
          },
        ],
      },
    });
  });
  let release;
  const gate = new Promise((resolve) => (release = resolve));
  await online.route("https://covers.openlibrary.org/**", async (route) => {
    await gate;
    await route.fulfill({
      path: "public/logo.svg",
      contentType: "image/svg+xml",
    });
  });
  await online.goto(new URL("covers.html", server.resolvedUrls.local[0]).href);
  await online.click("#transfer");
  await online.setInputFiles("#import", {
    name: "books.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Title,Author,Year,Location,Notes\nكتاب أول,احمد علي,2020,private,secret\nBook Two,Writer,2020,B,Note",
    ),
  });
  await online.click("#confirm");
  await online.waitForSelector("#automatic");
  assert.equal(queries.length, 0);
  await online.fill("#q", "9780140328721");
  assert.equal(await online.locator(".card").count(), 0);
  await online.click("#automatic");
  await online.waitForSelector(".card");
  assert.equal(await online.locator(".card img").count(), 0);
  release();
  await online.waitForSelector(".card img");
  assert.equal(await online.locator(".card").count(), 1);
  await online.fill("#q", "");

  await online.waitForSelector(".reviewBook:visible");
  await online.waitForSelector('#automatic[aria-pressed="false"]');
  assert.equal(await online.innerText("#automatic"), "استئناف البحث");
  assert.equal(followups, 1);
  assert.equal(queries.length, 2);
  await online.click("#maintenance");
  await online.click("#missingFields button:has-text('عدد الصفحات')");
  assert.equal(await online.locator(".card").count(), 1);
  assert.equal(await online.innerText(".meta b"), "Book Two");
  await online.click("#clear");
  assert.equal(queries[0].searchParams.get("author"), "احمد علي");
  assert(
    !queries[0].href.includes("private") && !queries[0].href.includes("secret"),
  );
  await online.reload();
  await online.waitForSelector(".card img");
  assert.equal(await online.locator(".card img").count(), 1);
  await online.locator(".card").first().click();
  for (const [key, value] of Object.entries({
    location: "private",
    notes: "secret",
    author: "احمد علي",
    pages: "219",
    edition: "الأولى",
    ddc: "900",
    lcc: "D12",
    series: "سلسلة العلم",
    translator: "سالم",
    contributors: "ماجد",
    isbn: "9780140328721",
    publisher: "دار العلم",
  })) {
    assert.equal(await online.inputValue("[name=" + key + "]"), value);
  }
  await online.click("#close");
  await online.reload();
  await online.waitForSelector("#automatic");
  assert.equal(
    await online.getAttribute("#automatic", "aria-pressed"),
    "false",
  );
  assert.equal(followups, 1);
  assert.equal(queries.length, 2);
  await online.click("#automatic");
  await online.waitForSelector('#automatic[aria-pressed="true"]');
  await online.click("#automatic");
  await online.click("#add");
  await online.fill("[name=title]", "الأيام");
  await online.click("#lookup");
  await online.waitForSelector("#matches button");
  assert.match(await online.innerText("#matches"), /صفحات · هنداوي/);
  assert.equal(queries.at(-1).searchParams.has("author"), false);
  console.log("Automatic matching, review and persistence passed");
} finally {
  await browser.close();
  await server.close();
}

// Check rendered pixels so that theme filters and RTL mirroring are caught too.
async function checkFlag(page) {
  const flag = page.locator(".about img.uae");
  assert.equal(await page.locator(".about .publisher").getAttribute("href"), "https://edevelopment.ae/");
  assert.equal(await page.locator(".about a[href^='mailto:']").count(), 0);
  await page.click(".about summary");
  assert.match(await page.innerText(".about details"), /eLibrary/);
  await flag.evaluate((img) => img.decode());
  const png = await flag.screenshot({ animations: "disabled" });
  const colors = await page.evaluate(async (data) => {
    const img = new Image();
    img.src = "data:image/png;base64," + data;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0);
    return [1, 3, 5].map((y) =>
      [1, 5].map((x) =>
        Array.from(
          ctx.getImageData((img.width * x) / 8, (img.height * y) / 6, 1, 1)
            .data,
        ).slice(0, 3),
      ),
    );
  }, png.toString("base64"));
  const red = [239, 51, 64];
  assert.deepEqual(colors, [
    [red, [0, 150, 57]],
    [red, [255, 255, 255]],
    [red, [0, 0, 0]],
  ]);
}
