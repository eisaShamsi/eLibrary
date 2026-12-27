import { preview } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { identifier } from "./identities.js";

assert.equal(identifier("ORCID", "0000-0002-1825-0097"), "0000-0002-1825-0097");
assert.equal(identifier("ORCID", "0000-0002-1825-0098"), "");
assert.equal(identifier("ISNI", "0000 0001 2144 1970"), "0000000121441970");
assert.equal(identifier("VIAF", "https://viaf.org/viaf/١٢٣/"), "123");
assert.equal(identifier("Wikidata", "Q1/../../"), "");
assert.equal(
  identifier("ORCID", "https://example.org/0000-0002-1825-0097"),
  "",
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
    viewport: { width: 360, height: 800 },
    serviceWorkers: "block",
  });
  const requests = [],
    errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("dialog", (d) => d.accept());
  p.setDefaultTimeout(8000);
  await p.route("https://**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.hostname !== "www.wikidata.org") return route.abort();
    requests.push(url.href);
    const claim = (value) => [{ mainsnak: { datavalue: { value } } }];
    return route.fulfill({
      json: url.searchParams.has("search")
        ? { search: [{ id: "Q123", label: "Ali", description: "Writer" }] }
        : {
            entities: {
              Q123: {
                labels: { ar: { value: "علي" }, ja: { value: "アリ" } },
                claims: {
                  P214: claim("1234"),
                  P496: claim("0000-0002-1825-0097"),
                  P213: claim("0000 0001 2144 1970"),
                },
              },
            },
          },
    });
  });
  await p.goto(server.resolvedUrls.local[0]);
  await p.click("#transfer");
  await p.setInputFiles("#import", {
    name: "works.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Title,Author,Translator\nPrivate One,علي,علي\nPrivate Two,علي,Smith\nPrivate Three,アリ,Smith",
    ),
  });
  await p.click("#confirm");
  await p.waitForSelector('.card:has-text("Private One")');
  const box = p.locator("#identities");
  const pick = box.locator("select").first();
  const saved = box.locator("section > section").first();
  async function open(name) {
    await p.click("#discover");
    await p.click("#openKnowledge");
    await p.locator(".kRow").filter({ hasText: name }).click();
    await box.locator("summary").first().click();
    await pick.selectOption("0");
  }
  await open("علي");
  assert.equal(requests.length, 0);
  await box.locator("button").first().click();
  await box.locator("button:has-text('Writer')").click();
  await box.locator("button:has-text('VIAF')").waitFor();
  assert.equal(await box.locator("button:has-text('ISNI')").count(), 1);
  assert.equal(await box.locator("button:has-text('ORCID')").count(), 1);
  assert.equal(requests.length, 2);
  assert(!requests.join("").includes("Private"));
  assert.equal(await saved.locator("a").count(), 0);
  await box.locator("button:has-text('VIAF')").click();
  await box.locator("article button").last().click();
  await saved.locator("a").waitFor();
  await pick.selectOption("1");
  await box.locator("select").last().selectOption("ISNI");
  await box.locator("input").last().fill("123");
  await box.locator("button").last().click();
  assert.equal(await box.locator("article").count(), 0);
  await p.reload();
  await open("علي");
  await saved.locator("a").waitFor();
  assert.equal(
    await saved.locator("a").getAttribute("href"),
    "https://viaf.org/viaf/1234",
  );
  await pick.selectOption("1");
  assert.equal(await saved.locator("a").count(), 0);
  await p.click("#close");
  await open("アリ");
  await box.locator("select").last().selectOption("VIAF");
  await box.locator("input").last().fill("1234");
  await box.locator("button").last().click();
  await box.locator("article button").last().click();
  await saved.locator(".deskRow").waitFor();
  assert.equal(await saved.locator(".deskRow").count(), 1);
  assert.equal(
    await p.evaluate(
      () =>
        document.querySelector("dialog").scrollWidth <=
        document.querySelector("dialog").clientWidth,
    ),
    true,
  );
  await saved.locator("article button").click();
  await saved.locator("a").waitFor({ state: "detached" });
  assert.equal(await p.locator(".card").count(), 3);
  assert.deepEqual(errors, []);
  console.log(
    "Identity validation, review, homonyms, cross-script links, persistence and removal passed",
  );
} finally {
  await browser.close();
  server.httpServer.close();
}
