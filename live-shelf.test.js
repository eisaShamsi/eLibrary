import { chromium } from "playwright";
import { preview } from "vite";
import assert from "node:assert/strict";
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
  p.setDefaultTimeout(25000);
  const errors = [];
  p.on("pageerror", (e) => {
    errors.push(e.message);
    console.log(e.message);
  });
  await p.route("https://**/*", (r) => r.abort());
  await p.addInitScript(() => {
    localStorage.multiSourceBooks = "off";
  });
  await p.goto(server.resolvedUrls.local[0]);
  const open = async () => {
    await p.click("#imageSearch");
    await p.click("#importShelf");
    await p.selectOption("#spineLang select >> nth=0", "eng");
    await p.selectOption("#spineLang select >> nth=1", "");
  };
  await open();
  await p.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 900;
    c.height = 800;
    const ctx = c.getContext("2d");
    window.view = 0;
    function paint() {
      ctx.fillStyle = "#241a16";
      ctx.fillRect(0, 0, c.width, c.height);
      for (let i = 0; i < 3; i++) {
        const j = window.view + i;
        ctx.fillStyle = ["#fbf0bf", "#04364b", "#ffd476", "#83201f", "#e5eedc"][
          j
        ];
        ctx.fillRect(300 * i + 3, 10, 294, 780);
        ctx.save();
        ctx.translate(300 * i + 150, 400);
        ctx.rotate(j % 2 ? Math.PI / 2 : -Math.PI / 2);
        ctx.textAlign = "center";
        ctx.fillStyle = j % 2 ? "white" : "#171923";
        ctx.font = "bold 50px sans-serif";
        ctx.fillText(
          [
            "Global History",
            "Marine Biology",
            "Art History",
            "World Atlas",
            "Digital Books",
          ][j],
          0,
          15,
        );
        ctx.restore();
      }
    }
    paint();
    setInterval(paint, 90);
    window.mode = "deny";
    window.calls = 0;
    navigator.mediaDevices.getUserMedia = async (options) => {
      window.calls++;
      if (options.audio !== false) throw Error("Audio requested");
      if (window.mode === "deny")
        throw new DOMException("Denied", "NotAllowedError");
      if (window.mode === "late")
        await new Promise((resolve) => (window.grant = resolve));
      window.camera = c.captureStream(10);
      return window.camera;
    };
  });
  const click = () => p.click("#shelfLive");
  assert.equal(await p.evaluate(() => window.calls), 0);
  await click();
  await p.waitForSelector("#shelfLive[aria-pressed=false]");
  assert.ok(await p.isEnabled("#shelfChoose"));
  await p.evaluate(() => (window.mode = "late"));
  await click();
  await p.click("#close");
  await p.waitForSelector("#shelfLive", { state: "detached" });
  await p.evaluate(() => window.grant());
  const stopped = () =>
    p.waitForFunction(
      () => window.camera?.getVideoTracks()[0].readyState === "ended",
    );
  await stopped();
  await open();
  await p.evaluate(() => (window.mode = "camera"));
  await click();
  await p.waitForSelector("#liveReader");
  const count = (n) =>
    p.waitForFunction(
      (n) =>
        document.querySelector("#liveStatus").textContent.endsWith(" " + n),
      n,
      { timeout: 70000 },
    );
  await count(3);
  await p.evaluate(() => (window.view = 2));
  await count(5);
  await p.evaluate(() => (window.view = 0));
  await p.waitForFunction(() =>
    document.querySelector("#liveStatus").textContent.includes("…"),
  );
  await p.waitForFunction(
    () => !document.querySelector("#liveStatus").textContent.includes("…"),
    null,
    { timeout: 70000 },
  );
  await click();
  await stopped();
  const rows = p.locator(".spineRow");
  const actual = await rows
    .locator("input[type=text]")
    .evaluateAll((inputs) => inputs.map((i) => i.value));
  console.log(actual);
  assert.equal(actual.length, 5);
  assert.match(await p.innerText("#visualInventory [data-category=new]"), /5$/);
  assert.match(
    await rows.nth(2).locator(":scope > small").innerText(),
    /×[23]/,
  );
  assert.equal(new Set(actual).size, 5);
  assert.ok(await p.isEnabled("#saveShelf"));
  for (let i = 0; i < 5; i++)
    await rows
      .nth(i)
      .locator("input[type=checkbox]")
      .setChecked(i === 0 || i === 3);
  await p.route("https://openlibrary.org/search.json**", (r) =>
    r.fulfill({
      json: {
        docs: [
          {
            title: "World Atlas",
            author_name: ["Test Author"],
            editions: {
              docs: [
                {
                  title: "World Atlas",
                  publisher: ["Example Press"],
                  isbn: ["9780306406157"],
                },
              ],
            },
          },
        ],
      },
    }),
  );
  const atlas = rows.nth(actual.indexOf("World Atlas"));
  assert.equal(actual[3], "World Atlas");
  await atlas.locator(".shelfEditions summary").click();
  await atlas.locator(".shelfEditions > div > button").last().click();
  await atlas.locator(".editionOption button").first().click();
  assert.match(
    await atlas.locator(".chosenEdition").innerText(),
    /Example Press/,
  );
  await rows.first().locator("input[type=text]").fill("Checked History");
  assert.match(await p.innerText("#saveShelf"), /\(2\)/);
  await p.click("#saveShelf");
  await p.waitForSelector(".card:has-text('Checked History')");
  await p.reload();
  await p.waitForSelector(".card:has-text('World Atlas')");
  assert.equal(await p.locator(".card").count(), 2);
  await p.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement("canvas");
      window.camera = canvas.captureStream(5);
      canvas.getContext("2d").fillRect(0, 0, 40, 40);
      return window.camera;
    };
  });
  await open();
  await click();
  await p.waitForSelector("#shelfVideo");
  await p.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  await stopped();
  await click();
  await p.waitForSelector("#shelfVideo");
  await p.click("#close");
  await stopped();
  assert.deepEqual(errors, []);
  console.log(
    "Camera denial, late permission, overlap, return, review and shutdown passed",
  );
} finally {
  await browser.close();
  server.httpServer.close();
}
