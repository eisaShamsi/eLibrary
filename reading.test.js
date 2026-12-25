import assert from "node:assert/strict";
import { preview } from "vite";
import { chromium } from "playwright";
import { bookStore } from "./reading-store.js";
import { digest } from "./digital-read.js";

const file = new Blob([new Uint8Array(4194310)]),
  d = { bytes: file.size, format: "PDF", hash: await digest(file) };
const objects = new Map();
let writes = 0,
  fail = true;
const remote = bookStore(
  {
    async asset(name) {
      const value = objects.get(name);
      return (
        value && {
          size: value.size,
          read: () => value,
          remove: () => objects.delete(name),
        }
      );
    },
    async putAsset(f) {
      if (f.name.endsWith("-1") && fail) throw Error("offline");
      objects.set(f.name, f);
      writes++;
    },
  },
  d,
  () => {},
);
await assert.rejects(
  remote.upload(file, () => {}),
  /offline/,
);
assert.equal(await remote.manifest(), null);
fail = false;
await remote.upload(file, () => {});
await remote.upload(file, () => {});
assert.equal(writes, 3);
assert.equal(await digest(await remote.download(() => {})), d.hash);
const key = [...objects.keys()][0];
objects.set(key, new Blob([new Uint8Array(4194304).fill(3)]));
await assert.rejects(
  remote.download(() => {}),
  /integrity/,
);
await remote.position({ page: 3, time: 100 });
assert.equal((await remote.position({ page: 1, time: 99 })).page, 3);
await remote.remove();
assert.equal(objects.size, 1);
const server = await preview({
  base: "/eLibrary/",
  preview: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
const errors = [];
async function device() {
  const p = await browser.newPage({
    viewport: { width: 390, height: 844 },
    serviceWorkers: "block",
  });
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("dialog", (dlg) => dlg.accept());
  await p.addInitScript(() => {
    localStorage.multiSourceBooks = "off";
    window.showDirectoryPicker = () => navigator.storage.getDirectory();
  });
  await p.goto(server.resolvedUrls.local[0]);
  return p;
}
async function connect(p) {
  await p.click("#settings");
  await p.click("#linkFolder");
  await p.waitForSelector("#cloudState:has-text('آخر مزامنة')");
  assert.equal(await p.isChecked("#enableReading"), false);
  await p.check("#enableReading");
}
try {
  const a = await device();
  await a.click("[data-kind=digital]");
  await a.click("#digitalAdd");
  await a.check("#digitalCopy");
  await a.setInputFiles("#digitalFiles", {
    name: "sample.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(
      "العنوان: رحلة القراءة\n" + "مرحبا بالعالم ".repeat(400),
    ),
  });
  await a.click("#digitalDone");
  await a.waitForSelector(".card");
  assert.deepEqual(
    await a.locator(".tabs [data-kind] small").allTextContents(),
    ["1", "0", "0", "0", "1", "0"],
  );
  assert.ok(
    await a.locator(".tabs [data-kind]").evaluateAll((buttons) =>
      buttons.every((button) => {
        const name = document.createRange();
        name.selectNodeContents(button.firstChild);
        return (
          name.getBoundingClientRect().top <
          button.querySelector("small").getBoundingClientRect().top - 6
        );
      }),
    ),
  );
  await connect(a);
  await a.click("#readingCloud summary");
  await a.check("#allReading");
  await a.click("#uploadBooks");
  await a.waitForSelector("#readingCloud p:has-text('اكتمل 1')");
  await a.click("#done");
  await a.click(".card");
  await a.click("#digitalOpen");
  await a.click("#nextPage");
  await a.waitForSelector(".digitalReader small:has-text('تمت مزامنة')");
  const page2 = await a.innerText(".digitalReader article");
  const data = await a.evaluate(async () => {
    const root = await navigator.storage.getDirectory(),
      files = [];
    for (const dir of [root, await root.getDirectoryHandle("Books")])
      for await (const f of dir.values())
        if (f.kind === "file")
          files.push([
            dir === root,
            f.name,
            Array.from(new Uint8Array(await (await f.getFile()).arrayBuffer())),
          ]);
    return files;
  });
  await a.close();
  const b = await device();
  await b.evaluate(async (files) => {
    const root = await navigator.storage.getDirectory(),
      books = await root.getDirectoryHandle("Books", { create: true });
    for (const [catalog, name, data] of files) {
      const f = await (catalog ? root : books).getFileHandle(name, {
          create: true,
        }),
        w = await f.createWritable();
      await w.write(new Uint8Array(data));
      await w.close();
    }
  }, data);
  await connect(b);
  await b.click("#done");
  await b.click("[data-kind=digital]");
  await b.click(".card");
  await b.click("#digitalOpen");
  await b.waitForSelector(".digitalReader article");
  assert.equal(await b.inputValue(".digitalReader input"), "2");
  assert.equal(await b.innerText(".digitalReader article"), page2);
  await b.click(".digitalReader button");
  await b.click("#keepReading");
  await b.waitForSelector("#digitalAccess small:has-text('متاح دون اتصال')");
  await b.click("#close");
  await b.click("#settings");
  await b.uncheck("#enableReading");
  await b.click("#done");
  await b.click(".card");
  await b.click("#digitalOpen");
  await b.waitForSelector(".digitalReader article");
  assert.equal(await b.inputValue(".digitalReader input"), "2");
  assert.deepEqual(errors, []);
  console.log(
    "Reading transfer, resume, integrity, counts, two-device page and offline retention passed",
  );
} finally {
  await browser.close();
  await server.close();
}
