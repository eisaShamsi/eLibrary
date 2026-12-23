import { preview } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { prepareZXingModule, writeBarcode } from "zxing-wasm/writer";
const server = await preview({
  base: "/eLibrary/",
  preview: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
const peers = new Map();
async function device() {
  const page = await browser.newPage({
    serviceWorkers: "block",
    viewport: { width: 390, height: 844 },
  });
  page.setDefaultTimeout(15000);
  page.on("pageerror", (e) => console.error(e.message));
  // Deterministic transport between isolated browser profiles, without public signaling.
  const id = String(peers.size + 1);
  peers.set(id, page);
  await page.exposeFunction("connectTest", async (secret) => {
    for (const [other, peer] of peers)
      if (
        other !== id &&
        (await peer.evaluate(() => window.testSecret)) === secret
      ) {
        await Promise.all([
          peer.evaluate((id) => window.join(id), id),
          page.evaluate((id) => window.join(id), other),
        ]);
      }
  });
  await page.exposeFunction("sendTest", async (msg, target) => {
    for (const [other, peer] of peers)
      if (other !== id && (!target || target === other))
        await peer.evaluate(
          ([msg, peerId]) => window.receive?.(msg, { peerId }),
          [msg, id],
        );
  });
  await page.route("**/assets/dist-*.js", (r) =>
    r.fulfill({
      contentType: "application/javascript",
      body: `
 export function joinRoom({password}){
 window.testSecret=password
 const members={}
 return {getPeers:()=>members,onPeerJoin(cb){window.join=peerId=>{members[peerId]={};cb({peerId})}},onPeerLeave(){},leave(){},makeAction(){return {onMessage(cb){window.receive=cb;setTimeout(()=>connectTest(password),10)},send(msg,opts){return sendTest(msg,opts?.target)}}}}
 }`,
    }),
  );
  await page.route("https://**/*", (r) => r.fulfill({ status: 404, json: {} }));
  await page.goto(process.env.TEST_URL || server.resolvedUrls.local[0]);
  return page;
}
try {
  const a = await device(),
    b = await device();
  await a.click("#add");
  await a.click("#scanner summary");
  await a.fill("[name=barcode]", "9780140328721");
  await a.press("[name=barcode]", "Enter");
  assert.equal(await a.inputValue("[name=isbn]"), "9780140328721");
  prepareZXingModule({
    overrides: {
      wasmBinary: await readFile(
        "node_modules/zxing-wasm/dist/writer/zxing_writer.wasm",
      ),
    },
  });
  const { image, error } = await writeBarcode("9780306406157", {
    format: "EAN13",
    scale: 4,
  });
  if (error) throw Error(error);
  await a.setInputFiles("#barcodePhoto", {
    name: "code.png",
    mimeType: "image/png",
    buffer: Buffer.from(await image.arrayBuffer()),
  });
  await a.waitForFunction(
    () => document.querySelector("[name=isbn]").value === "9780306406157",
  );
  console.log("EAN-13 and reader passed");
  const picture = await a.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = 900;
    c.height = 300;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 900, 300);
    ctx.fillStyle = "black";
    ctx.font = "bold 92px Arial";
    ctx.fillText("LIBRARY TEST", 60, 160);
    return c.toDataURL().split(",")[1];
  });
  await a.setInputFiles("#readCover", {
    name: "cover.png",
    mimeType: "image/png",
    buffer: Buffer.from(picture, "base64"),
  });
  await a.waitForSelector("#lines button");
  assert.match(await a.inputValue("[name=title]"), /LIBRARY/i);
  console.log("OCR passed");
  await a.click("form .actions button");
  await a.click("#settings");
  await a.selectOption("#cloudService", "4");
  const download = a.waitForEvent("download");
  await a.click("#shareCloud");
  const path = await (await download).path();
  const c = await device();
  await c.click("#settings");
  for (let i = 1; i >= 0; i--) {
    c.once("dialog", (d) => d.accept());
    await c.setInputFiles("#cloudFile", path);
    await c.waitForFunction(
      (i) =>
        document.querySelector("#cloudState").textContent.endsWith("· " + i),
      i,
    );
  }
  await c.click("#done");
  await c.waitForSelector(".card img", { state: "attached" });
  assert.equal(await c.locator(".card").count(), 1);
  console.log("Portable cloud file merge and replay passed");
  // Exercise actual browser directory handles inside a private test filesystem.
  await c.evaluate(() => {
    window.showDirectoryPicker = () => navigator.storage.getDirectory();
  });
  await c.click("#settings");
  await c.selectOption("#cloudService", "2");
  c.once("dialog", (d) => d.accept());
  await c.click("#linkFolder");
  await c.waitForFunction(() =>
    document.querySelector("#cloudState").textContent.includes("آخر مزامنة"),
  );
  await c.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    for await (const handle of root.values()) {
      const snapshot = JSON.parse(await (await handle.getFile()).text());
      const row = snapshot.rows[0];
      row.title = "FOLDER EDIT";
      row.rev = Date.now() + 1 + "-" + crypto.randomUUID();
      const handle2 = await root.getFileHandle(
        "eLibrary-" + crypto.randomUUID() + ".sync.json",
        { create: true },
      );
      const w = await handle2.createWritable();
      await w.write(JSON.stringify(snapshot));
      await w.close();
      break;
    }
  });
  await c.click("#linkFolder");
  await c.waitForSelector('.card:has-text("FOLDER EDIT")', {
    state: "attached",
  });
  await c.click("#unlinkFolder");
  console.log("Folder save and incoming update passed");
  await a.click("#newSync");
  const secret = await a.inputValue("#pairKey");
  await b.click("#settings");
  await b.fill("#pairKey", secret);
  await b.click("#joinSync");
  await b.click("#done");
  await a.click("#done");
  await b.waitForSelector(".card img", { state: "attached" });
  await b.click(".card");
  await b.fill("[name=title]", "SYNCED");
  await b.click("form .actions button");
  await a.waitForSelector('.card:has-text("SYNCED")');
  await a.click(".card");
  a.once("dialog", (d) => d.accept());
  await a.click("#delete");
  await b.waitForSelector(".card", { state: "detached" });
  console.log("Simulated transport pairing, edit and deletion passed");
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await browser.close();
  await server.close();
}
