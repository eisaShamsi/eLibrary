import { preview } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const server = await preview({
  base: "/eLibrary/",
  preview: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  for (const lang of ["ar", "en"]) {
    const p = await browser.newPage({
      viewport: { width: 390, height: 900 },
      serviceWorkers: "block",
    });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.setDefaultTimeout(7000);
    await p.route("https://**/*", (r) => r.abort());
    await p.addInitScript((l) => {
      localStorage.lang = l;
    }, lang);
    await p.goto(server.resolvedUrls.local[0]);
    const pick = (m) => p.click('#modeCards [data-mode="' + m + '"]');
    const apply = async (m) => {
      await p.click("#useMode");
      await p.waitForSelector('html[data-experience="' + m + '"] #settings');
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        m + " overflow",
      );
    };
    await p.waitForSelector("#welcomeHome");
    await p.click("#welcomeHome button:first-child");
    await pick("student");
    await p.click("#shortcuts summary");
    await p
      .locator("#shortcutList>div")
      .first()
      .locator("button")
      .last()
      .click();
    await p.locator("#shortcutList input").last().uncheck();
    await apply("student");
    for (let i = 0; i < 2; i++) {
      if (i) await p.reload();
      await p.waitForSelector("#taskBar button");
      assert.equal(await p.locator("#taskBar button:visible").count(), 2);
      assert.equal(
        await p.locator("#taskBar button").first().getAttribute("data-task"),
        "smartDesk",
      );
    }
    await p.click("#homeMode");
    await p.click("#shortcuts summary");
    await p.click("#shortcutReset");
    await apply("student");
    assert.equal(await p.locator("#taskBar button:visible").count(), 3);
    assert.equal(
      await p.locator("#taskBar button").first().getAttribute("data-task"),
      "roadmaps",
    );
    for (const mode of [
      "junior",
      "simple",
      "senior",
      "student",
      "research",
      "curator",
      "standard",
    ]) {
      await p.click("#settings");
      await pick(mode);
      await apply(mode);
      if (mode === "junior") {
        await p.click("#storyStar");
        await p.waitForSelector("dialog[open]");
        await p.keyboard.press("Escape");
      }
    }
    assert.equal(await p.locator("#welcomeHome").count(), 0);
    assert.deepEqual(errors, []);
    await p.close();
  }
  console.log("Home layouts OK");
} finally {
  await browser.close();
  server.httpServer.close();
}
