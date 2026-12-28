import assert from "node:assert/strict";
import { rankSpines, appearance } from "./spine-verify.js";
import { gaps } from "./visual-guide.js";
import { preview } from "vite";
import { chromium } from "playwright";
import { boundsOf, estimate, difference } from "./shelf-photo.js";
assert.deepEqual(
  boundsOf({ top: [20, 60], bottom: [40, 80] }, 100),
  [300, 700],
);
assert.deepEqual(
  estimate(
    [
      [0, 250],
      [250, 500],
    ],
    60,
  ),
  { mean: 150, remaining: 30 },
);
assert.equal(estimate([null], 60), null);
assert.equal(
  estimate(
    [
      [0, 300],
      [220, 450],
    ],
    60,
  ),
  null,
);
const a = new Uint8Array(32 * 12 * 4),
  b2 = a.slice().fill(55);
assert.deepEqual(difference(a, b2), []);
for (let y = 0; y < 12; y++) b2[4 * (32 * y + 6)] = 250;
assert.deepEqual(difference(a, b2), [6]);
assert.deepEqual(
  gaps(
    [
      [0, 200],
      [300, 800],
    ],
    30,
    50,
  ),
  [[800, 1000]],
);
assert.deepEqual(
  gaps(
    [
      [0, 200],
      [300, 800],
    ],
    30,
    70,
  ),
  [],
);
assert.deepEqual(gaps([null], 30, 20), []);
const sampleRow = {
  box: 1,
  lines: [{ title: "Astronorny", confidence: 91 }],
  appearance: 0.95,
};
assert.equal(rankSpines("Astronomy", [sampleRow]).box, 1);
assert.equal(rankSpines("Astronomy", [sampleRow, sampleRow]), null);
assert.equal(
  rankSpines("Astronomy", [{ ...sampleRow, appearance: 0.05 }]),
  null,
);
assert.equal(rankSpines("علم الفلك", [sampleRow]), null);
assert.equal(appearance([10, 20, 30, 255], [40, 50, 60, 255]), 1);
const server = await preview({
  base: "/eLibrary/",
  preview: { host: "127.0.0.1", port: 0 },
});
const b = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  for (const lang of ["ar", "en"]) {
    const p = await b.newPage({
      viewport: { width: 390, height: 844 },
      deviceScaleFactor: 1.4,
      serviceWorkers: "block",
    });
    const ar = lang === "ar";
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("dialog", (d) => d.accept());
    p.setDefaultTimeout(15000);
    await p.route("https://**/*", (r) => r.abort());
    await p.addInitScript((lang) => {
      localStorage.multiSourceBooks = "off";
      localStorage.lang = lang;
    }, lang);
    await p.goto(server.resolvedUrls.local[0]);
    await p.click("#imageSearch");
    await p.click("#importShelf");
    await p.click("#spatialToggle");
    await p.waitForSelector("#spatialPanel[aria-busy=false]");
    await p.fill("#spinePlace", "1");
    await p.fill("#sRoom", ar ? "غرفة القراءة" : "Reading room");
    await p.fill("#sCase", "A");
    const titles = ar
      ? [
          "تاريخ الأندلس",
          "علم الفلك",
          "المقدمة",
          "رحلة ابن بطوطة",
          "علوم البحار",
          "فن القراءة",
        ]
      : [
          "Andalusian History",
          "Astronomy",
          "The Muqaddimah",
          "The Travels",
          "Ocean Science",
          "Art of Reading",
        ];
    await p.fill("#spineTitles", titles.join("\n"));
    await p.click("#finishShelf");
    await p.waitForSelector(".sBar");
    await p.click("#openTwin");
    await p.click("#tConfigure");
    await p.fill("#t-width", "30");
    await p.fill("#t-count", "1");
    await p.click("#tSave");
    await p.waitForSelector("#spatialPanel[aria-busy=false] .photoPick");
    async function upload(second) {
      const png = await p.evaluate(
        ({ titles, second }) => {
          const c = document.createElement("canvas");
          c.width = 1000;
          c.height = 540;
          const g = c.getContext("2d");
          g.fillStyle = "#16151c";
          g.fillRect(0, 0, 1000, 540);
          titles.forEach((title, i) => {
            g.save();
            g.translate(10 + 150 * i, 0);
            g.fillStyle = [
              "#804237",
              "#1a5261",
              "#977338",
              second ? "#29685b" : "#803147",
              "#28345b",
              "#396634",
            ][i];
            g.fillRect(0, 0, 147, 540);
            g.fillStyle = "#edce88";
            for (const y of [25, 34, 477, 486]) g.fillRect(10, y, 126, 3);
            g.translate(74, 252);
            g.rotate(-Math.PI / 2);
            g.fillStyle = "#fff7da";
            g.textAlign = "center";
            g.font = "bold 38px serif";
            g.fillText(title, 0, 12, 375);
            g.restore();
          });
          return c.toDataURL().split(",")[1];
        },
        { titles, second },
      );
      await p.setInputFiles(".photoPanel input[type=file]", {
        name: "shelf.png",
        mimeType: "image/png",
        buffer: Buffer.from(png, "base64"),
      });
      await p.waitForSelector(".photoSave");
    }
    await upload(false);
    await p.selectOption(".photoBook", "1");
    for (let i = 0; i < 6; i++) {
      await p.selectOption(".photoBook", String(i));
      for (let j = 0; j < 2; j++)
        await p
          .locator(".photoTools input[type=range]")
          .nth(j)
          .evaluate(
            (s, v) => {
              s.value = v;
              s.dispatchEvent(new Event("input"));
            },
            10 + 150 * i + 147 * j,
          );
    }
    await p.selectOption(".photoBook", "1");
    await p.check(".photoTools input[type=checkbox]");
    await p.click(".photoSave");
    await p.waitForSelector(".photoEdit");
    await p.reload();
    await p.click("#imageSearch");
    await p.click("#importShelf");
    await p.click("#spatialToggle");
    await p.waitForSelector("#spatialPanel[aria-busy=false]");
    await p.click("#openTwin");
    await p.fill("#tQuery", titles[1]);
    await p.waitForSelector(".spineFocus");
    await p.click("#tMap summary");
    await p.fill("#tNeed", "35");
    assert.equal(await p.locator(".fitGap").count(), 0);
    await p.fill("#tNeed", "25");
    await p.waitForSelector(".fitGap");
    await p.click("#tJumps button");
    assert.equal(
      await p.evaluate(() =>
        document.activeElement.classList.contains("tLevel"),
      ),
      true,
    );
    await p.fill("#tNeed", "");
    await p.click("#tMap summary");
    await p.evaluate(async () => {
      const img = document.querySelector(".photoFrame img");
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = 1000;
      canvas.height = 540;
      const ctx = canvas.getContext("2d");
      window.paint = (mode) => {
        window.mode = mode;
        ctx.drawImage(img, 0, 0);
        if (mode) ctx.drawImage(img, 160, 0, 147, 540, 610, 0, 147, 540);
        if (mode === 1) ctx.drawImage(img, 610, 0, 147, 540, 160, 0, 147, 540);
      };
      window.paint(0);
      setInterval(() => window.paint(window.mode), 80);
      navigator.mediaDevices.getUserMedia = async () =>
        (window.testStream = canvas.captureStream(10));
    });
    await p.selectOption("#spineLang select >> nth=0", ar ? "ara" : "eng");
    await p.selectOption("#spineLang select >> nth=1", "");
    await p.click(".findSpine");
    await p.waitForSelector(".liveLocator i:visible");
    await p.evaluate(() => window.paint(1));
    await p.waitForFunction(
      () =>
        parseFloat(document.querySelector(".liveLocator i").style.left) > 55 &&
        !document.querySelector(".liveLocator i").hidden,
    );
    assert.match(
      await p.innerText(".liveLocator small"),
      /انتقال محتمل|Possible move/,
    );
    async function verify() {
      await p.click(".verifyTitle");
      await p.waitForSelector(".verifyTitle:enabled", { timeout: 120000 });
      return p.innerText(".liveLocator small");
    }
    assert.match(await verify(), /\d+\/100/);
    await p.click(".verifyTitle");
    await p.evaluate(() => window.paint(2));
    await p.waitForTimeout(700);
    await p.waitForSelector(".liveLocator i", { state: "hidden" });
    assert.match(await verify(), /لا توجد مطابقة فريدة|No unique match/);
    await p.click(".liveLocator button:first-of-type");
    assert.equal(
      await p.evaluate(() => window.testStream.getTracks()[0].readyState),
      "ended",
    );
    await p.evaluate(
      () =>
        (navigator.mediaDevices.getUserMedia = async () => {
          throw Error("denied");
        }),
    );
    await p.click(".findSpine");
    await p.waitForSelector(".photoStatus:not(:empty)");
    await p.evaluate(() => {
      navigator.mediaDevices.getUserMedia = () =>
        new Promise((resolve) => (window.late = resolve));
    });
    await p.click(".findSpine");
    await p.click(".liveLocator button:first-of-type");
    await p.evaluate(() =>
      window.late(
        (window.testStream = document.createElement("canvas").captureStream(1)),
      ),
    );
    await p.waitForFunction(
      () => window.testStream.getTracks()[0].readyState === "ended",
    );
    assert.equal(await p.innerText(".spineFocus"), "2");
    assert.match(await p.innerText(".visualMeasure"), /3\.5 cm/);
    await p.fill("#tQuery", "");
    await p.waitForSelector(".photoEdit");
    await upload(true);
    await p.click(".photoSave");
    await p.waitForSelector(".photoCompare");
    await p.click(".photoEdit");
    await p.click(".photoSave");
    await p.click(".photoCompare");
    await p.waitForSelector(".changeBand");
    await p.fill("#spinePlace", "1");
    await p.fill("#sRoom", ar ? "غرفة القراءة" : "Reading room");
    await p.fill("#sCase", "A");
    await p.fill("#spineTitles", titles.slice().reverse().join("\n"));
    await p.click("#finishShelf");
    await p.waitForSelector(
      "#spatialPanel[aria-busy=false] .photoPanel small:not(:empty)",
    );
    await p.locator(".tBook").first().click();
    assert.equal(await p.locator(".spineFocus").count(), 0);
    await p.click(".photoRemove");
    await p.waitForSelector(".photoFrame", { state: "detached" });
    assert.equal(await p.locator(".tBook").count(), 6);
    assert.deepEqual(errors, []);
    await p.close();
  }
} finally {
  await b.close();
  server.httpServer.close();
}
console.log("Local shelf photos, calibration, search and comparison passed");
