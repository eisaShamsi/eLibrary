import assert from "node:assert/strict";
import {
  capacity,
  defaults,
  dimensions,
  syncTwin,
  decodeTwin,
} from "./twin-store.js";
import { chromium } from "playwright";
import { preview } from "vite";
import { readFile } from "node:fs/promises";
assert.deepEqual(capacity(defaults, 5), {
  free: 31,
  overflow: false,
  remaining: 775,
});
assert.equal(capacity(defaults, 37).overflow, true);
assert.throws(() =>
  dimensions({ ...defaults, time: 2, parts: ["", ""], count: 0 }),
);
const sample = (n) => ({
  format: "riwaq-inventory-1",
  library: 1,
  cabinets: [{ ...defaults, time: 2, parts: ["room", "A"] }],
  sessions: [
    {
      parts: ["room", "A", "1"],
      time: n,
      complete: true,
      rows: [
        {
          book: {
            title: "secret title " + n,
            notes: "hidden",
            cover: "https://example.org",
          },
          checked: true,
          reads: 1,
        },
      ],
    },
  ],
});
let remote;
const client = {
  asset: async () => remote && { size: remote.size, read: async () => remote },
  putAsset: async (f) => (remote = f),
};
const password = "fictional-test-31",
  opts = {
    snapshot: sample(1),
    password,
    client,
    current: () => client,
    approve: () => true,
    signal: new AbortController().signal,
  };
await syncTwin({ ...opts, approve: () => false });
assert.equal(remote, undefined);
await syncTwin(opts);
const first = remote;
assert.ok(!(await remote.text()).includes("secret title"));
await assert.rejects(syncTwin({ ...opts, password: "bad-passphrase" }));
assert.equal(remote, first);
await assert.rejects(syncTwin({ ...opts, current: () => null }));
await assert.rejects(decodeTwin(first, password, "another"));
await syncTwin({ ...opts, snapshot: sample(2) });
const merged = await syncTwin(opts);
assert.equal(merged.sessions.length, 2);
assert.equal(merged.cabinets.length, 1);
assert.deepEqual(merged.sessions[0].rows[0].book, { title: "secret title 1" });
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
  p.setDefaultTimeout(13000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("dialog", (d) => d.accept());
  await p.route("https://**/*", (r) => r.abort());
  await p.addInitScript(() => (localStorage.multiSourceBooks = "off"));
  await p.goto(server.resolvedUrls.local[0]);
  const open = async () => {
    await p.click("#imageSearch");
    await p.click("#importShelf");
    await p.click("#spatialToggle");
    await p.waitForSelector("#spatialPanel[aria-busy=false]");
    await p.click("#openTwin");
  };
  await open();
  await p.fill("#sRoom", "دبي");
  await p.fill("#sCase", "A");
  await p.fill("#spinePlace", "1");
  await p.fill("#spineTitles", "كتاب\n日本語\nAtlas");
  await p.click("#finishShelf");
  await p.waitForSelector(".tBook");
  await p.click("#tConfigure");
  await p.fill("#t-width", "٦٠");
  await p.fill("#t-count", "3");
  await p.click("#tSave");
  await p.waitForFunction(
    () => document.querySelectorAll(".tLevel").length === 3,
  );
  assert.match(
    await p.innerText(".tLevel:first-of-type .tLabel"),
    /52.5 cm.*21/,
  );
  await p.reload();
  await open();
  assert.equal(await p.locator(".tLevel").count(), 3);
  await p.fill("#tQuery", "کتاب");
  assert.equal(await p.locator(".tHit").count(), 1);
  assert.match(await p.innerText(".tPicked"), /كتاب/);
  await p.click("#tProtect");
  const enter = async (value) => {
    await p.fill("#tPass", value);
    await p.fill("#tRepeat", value);
  };
  await enter(password);
  const [download] = await Promise.all([
    p.waitForEvent("download"),
    p.click("#tExport"),
  ]);
  const buffer = await readFile(await download.path());
  assert.ok(!buffer.includes("دبي"));
  assert.equal(await p.inputValue("#tPass"), "");
  await p.click("#deleteShelf");
  await p.waitForFunction(() => !document.querySelector(".tBook"));
  const restore = async (pw) => {
    await enter(pw);
    await p.setInputFiles("#tFile", {
      name: "twin.riwaq",
      mimeType: "application/octet-stream",
      buffer,
    });
    await p.click("#tRestore");
    await p.waitForFunction(
      () => document.querySelector("#tStatus").textContent !== "…",
    );
  };
  await restore("wrong-password");
  assert.equal(await p.locator("#sHistory option").count(), 0);
  await restore(password);
  await p.waitForSelector(".tHit");
  await restore(password);
  await p.waitForSelector("#spatialPanel[aria-busy=false]");
  assert.equal(await p.locator("#sHistory option").count(), 1);
  assert.ok(
    await p.evaluate(() => {
      const m = document.querySelector("#tView");
      return m.scrollWidth <= m.clientWidth + 1;
    }),
  );
  assert.deepEqual(errors, []);
  console.log(
    "Twin layout, local search, encryption, isolation, restore and duplicate protection passed",
  );
} finally {
  await browser.close();
  server.httpServer.close();
}
