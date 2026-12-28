import assert from "node:assert/strict";
import { preview } from "vite";
import { chromium } from "playwright";
import { PDFDocument } from "pdf-lib";
import { languagesFor, planIndex, reusable } from "./batch-index.js";

const ref = {
  language: "fr-CA، العربية",
  digital: { hash: "sample", format: "PDF", bytes: 200 },
};
assert.deepEqual(languagesFor(ref, ["eng"], true), ["fra", "ara"]);
assert.deepEqual(languagesFor(ref, [], true), []);
assert.deepEqual(languagesFor({ ...ref, language: "unknown" }, ["jpn"], true), [
  "jpn",
]);
assert.deepEqual(planIndex([ref, ref, { medium: "1" }, { medium: "2" }]), {
  files: [ref],
  missing: 1,
  duplicates: 1,
});
const cached = {
  ...ref.digital,
  version: 1,
  sections: ["abc", ""],
  ocr: [],
  models: "",
};
assert(reusable(cached, ref.digital, []));
assert(!reusable(cached, ref.digital, ["ara"]));
assert(!reusable(cached, { ...ref.digital, bytes: 300 }, []));
const pdf = await PDFDocument.create();
pdf.setTitle("Planning");
for (let i = 1; i <= 26; i++)
  pdf.addPage().drawText("Planning research page " + i);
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
  const errors = [],
    leaks = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.addInitScript(() => {
    localStorage.multiSourceBooks = "off";
  });
  await p.route("https://**/*", (r) => {
    if (
      r.request().method() === "POST" ||
      r.request().url().includes("PrivateMarker")
    )
      leaks.push(r.request().url());
    return r.abort();
  });
  p.on("dialog", (d) => d.accept());
  await p.goto(server.resolvedUrls.local[0]);
  await p.click("[data-kind=digital]");
  await p.click("#digitalAdd");
  await p.check("#digitalCopy");
  await p.setInputFiles("#digitalFiles", [
    {
      name: "plan.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from(await pdf.save()),
    },
    ...Array.from({ length: 11 }, (_, i) => ({
      name: "book" + i + ".txt",
      mimeType: "text/plain",
      buffer: Buffer.from("العنوان: البحث " + i + "\nPrivateMarker 東京\n" + i),
    })),
  ]);
  await p.click("#digitalDone");
  await p.waitForSelector(".card:has-text('Planning')");
  await p.click("#indexLibrary");
  await p.waitForSelector("#buildIndex:enabled");
  const status = "#textIndex [role=status]";
  const run = async () => {
    await p.click("#buildIndex");
    await p.waitForSelector("#buildIndex:enabled");
    return p.innerText(status);
  };
  await p.selectOption("#indexFormat", "TXT");
  await p.selectOption("#indexLimit", "10");
  assert.match(await run(), /10\s*\/\s*11/);
  assert.match(await run(), /11\s*\/\s*11.*استخدامه 10/);
  await p.selectOption("#indexFormat", "PDF");
  const observe = async (pause) =>
    p.evaluate((pause) => {
      const el = document.querySelector("#textIndex [role=status]");
      window.pageNumbers = [];
      new MutationObserver(() => {
        const n = el.textContent.match(/(\d+)\/26$/);
        if (n) {
          window.pageNumbers.push(+n[1]);
          if (pause && +n[1] === 5)
            document.querySelector("#stopIndex").click();
        }
      }).observe(el, { childList: true });
    }, pause);
  await observe(true);
  assert.match(await run(), /توقّف/);
  const count = (database, store) =>
    p.evaluate(
      ([name, store]) =>
        new Promise((resolve, reject) => {
          const request = indexedDB.open(name);
          request.onsuccess = () => {
            const db = request.result;
            const q = db.transaction(store).objectStore(store).count();
            q.onsuccess = () => {
              resolve(q.result);
              db.close();
            };
            q.onerror = reject;
          };
          request.onerror = reject;
        }),
      [database, store],
    );
  assert.equal(await count("riwaq-research", "files"), 11);
  assert.equal(await count("riwaq-index-progress", "parts"), 1);
  await p.reload();
  await p.click("[data-kind=digital]");
  await p.click("#indexLibrary");
  await p.waitForSelector("#buildIndex:enabled");
  await observe(false);
  assert.match(await run(), /12\s*\/\s*12/);
  assert.equal(await p.evaluate(() => window.pageNumbers[0]), 6);
  assert.equal(await count("riwaq-index-progress", "parts"), 0);
  assert.match(await run(), /استخدامه 12/);
  assert(
    await p.evaluate(
      () =>
        document.querySelector("dialog").scrollWidth <=
        document.querySelector("dialog").clientWidth,
    ),
  );
  await p.click("#clearIndex");
  await p.waitForFunction(() =>
    document
      .querySelector("#textIndex [role=status]")
      .textContent.includes("حُذف"),
  );
  assert.equal(await count("riwaq-research", "files"), 0);
  await p.click("#close");
  assert.equal(await p.locator(".card").count(), 12);
  const original = {
    name: "unique.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Unique original text for the readiness check"),
  };
  await p.click("#digitalAdd");
  await p.uncheck("#digitalCopy");
  await p.setInputFiles("#digitalFiles", original);
  await p.click("#digitalDone");
  await p.waitForSelector(".card:nth-child(13)");
  await p.reload();
  await p.click("[data-kind=digital]");
  await p.click("#indexLibrary");
  await p.click("#auditIndex");
  await p.waitForSelector("#relinkIndex:enabled");
  assert.match(await p.innerText(".indexAudit strong"), /متاح 12.*غير متاح 1/);
  await p.click("#readyIndex");
  await p.waitForSelector("#buildIndex:enabled");
  assert.equal(await count("riwaq-research", "files"), 12);
  await run();
  await p.waitForSelector("#retryIndex");
  await p.click("#auditIndex");
  await p.waitForSelector("#relinkIndex:enabled");
  await p.setInputFiles("#auditFiles", {
    ...original,
    buffer: Buffer.alloc(original.buffer.length, 65),
  });
  await p.waitForSelector(
    '.indexAudit [aria-live]:has-text("أُعيد ربطه 0 / 1")',
  );
  await p.setInputFiles("#auditFiles", { ...original, name: "renamed.txt" });
  await p.waitForSelector("#relinkIndex", { state: "hidden" });
  assert.match(await p.innerText(".indexAudit strong"), /متاح 13/);
  await p.click("#retryIndex");
  await p.waitForSelector("#buildIndex:enabled");
  assert.match(await p.innerText(status), /1\s*\/\s*1/);
  assert.equal(await count("riwaq-research", "files"), 13);
  await p.reload();
  await p.click("[data-kind=digital]");
  await p.click("#indexLibrary");
  await p.click("#auditIndex");
  await p.waitForSelector("#relinkIndex:enabled");
  assert.match(
    await p.innerText(".indexAudit strong"),
    /غير متاح وله فهرس محلي 1/,
  );
  const choose = async (selector, files) => {
    const picker = p.waitForEvent("filechooser");
    await p.click(selector);
    await (await picker).setFiles(files);
  };
  await choose("#keepIndex", [
    { ...original, buffer: Buffer.alloc(original.buffer.length, 65) },
    { ...original, name: "renamed.txt" },
  ]);
  await p.waitForSelector(
    '.indexAudit [aria-live]:has-text("حُفظت نسخ محلية 1 / 2")',
  );
  assert.equal(await count("riwaq-local-files", "parts"), 1);
  const checkAgain = async () => {
    await p.reload();
    await p.click("[data-kind=digital]");
    await p.click("#indexLibrary");
    await p.click("#auditIndex");
    await p.waitForSelector("#readyIndex:enabled");
  };
  await checkAgain();
  assert.match(await p.innerText(".indexAudit strong"), /متاح 13.*غير متاح 0/);
  await p.click("#close");
  await p.click("#digitalAdd");
  await p.uncheck("#digitalCopy");
  await p.setInputFiles("#digitalFiles", {
    ...original,
    name: "session.txt",
    buffer: Buffer.from("New session file also survives a reload"),
  });
  await p.click("#digitalDone");
  await p.waitForSelector(".card:nth-child(14)");
  await p.click("#indexLibrary");
  await p.click("#auditIndex");
  await p.click("#saveSession");
  await p.waitForSelector(
    '.indexAudit [aria-live]:has-text("حُفظت نسخ محلية 1 / 1")',
  );
  await checkAgain();
  assert.match(await p.innerText(".indexAudit strong"), /متاح 14.*غير متاح 0/);
  assert.equal(await count("riwaq-local-files", "parts"), 2);
  // Use a real browser file handle, replacing only the native chooser.
  await p.click("#close");
  await p.click("#digitalAdd");
  await p.uncheck("#digitalCopy");
  const linked = "Test handle stays linked across reloads";
  await p.setInputFiles("#digitalFiles", {
    ...original,
    name: "linked.txt",
    buffer: Buffer.from(linked),
  });
  await p.click("#digitalDone");
  await p.waitForSelector(".card:nth-child(15)");
  const writeOriginal = (text) =>
    p.evaluate(async (value) => {
      const dir = await navigator.storage.getDirectory();
      const handle = await dir.getFileHandle("linked.txt", { create: true });
      const writer = await handle.createWritable();
      await writer.write(value);
      await writer.close();
      window.showOpenFilePicker = async () => [handle];
    }, text);
  await p.reload();
  await writeOriginal(linked);
  await p.click("[data-kind=digital]");
  await p.click("#indexLibrary");
  await p.click("#auditIndex");
  await p.click("#linkIndex");
  await p.waitForSelector(
    '.indexAudit [aria-live]:has-text("أُعيد ربطه 1 / 1")',
  );
  await checkAgain();
  assert.match(await p.innerText(".indexAudit strong"), /متاح 15.*غير متاح 0/);
  assert.equal(await count("riwaq-local-files", "parts"), 2);
  await writeOriginal("X" + linked.slice(1));
  await checkAgain();
  assert.match(await p.innerText(".indexAudit strong"), /متاح 14.*غير متاح 1/);
  assert.match(await p.textContent(".indexAudit ol"), /تغيّر المحتوى/);
  assert.deepEqual(errors, []);
  assert.deepEqual(leaks, []);
  console.log(
    "Persistent copies, session promotion, changed handles, batch limits, language routing, resume after reload, isolated checkpoints and safe clear passed",
  );
} finally {
  await browser.close();
  server.httpServer.close();
}
