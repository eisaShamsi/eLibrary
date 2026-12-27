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
  await a.click("#customTitle");
  const name = "مكتبة بيت الرميثي";
  await a.fill("#libraryName", name);
  await a.click('[data-palette="3"]');
  await a.selectOption("#cardTheme", "pattern");
  await a.setInputFiles("#cardFile", {
    name: "card.png",
    mimeType: "image/png",
    buffer: Buffer.from(picture, "base64"),
  });
  await a.waitForSelector("#photoPosition");
  await a.fill("#photoPosition", "26");
  await a.click("#saveTitle");
  await a.waitForSelector('main [data-design="photo"]');
  const appearance = (p) =>
    p
      .locator("main .hero")
      .evaluate((el) => [
        el.dataset.design,
        el.querySelector("h1").textContent,
        ...["--ink", "--tint", "--highlight", "--photo", "--focus"].map((k) =>
          el.style.getPropertyValue(k),
        ),
      ]);
  const expected = await appearance(a);
  await a.click("#settings");
  await a.selectOption("#cloudService", "0");
  const download = a.waitForEvent("download");
  await a.click("#shareCloud");
  const path = await (await download).path();
  const c = await device();
  await c.click("#settings");
  for (const i of [2, 0]) {
    c.once("dialog", (d) => d.accept());
    await c.setInputFiles("#cloudFile", path);
    await c.waitForFunction(
      (i) =>
        document.querySelector("#cloudState").textContent.endsWith("· " + i),
      i,
    );
  }
  assert.deepEqual(await appearance(c), expected);
  c.once("dialog", (d) => d.accept());
  await c.setInputFiles("#cloudFile", {
    name: "old.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({ format: "eLibrary-1", rows: [] })),
  });
  await c.click("#done");
  await c.reload();
  await c.waitForSelector("main .hero");
  assert.deepEqual(await appearance(c), expected);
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
      snapshot.card.name = "Folder title";
      snapshot.card.rev = Date.now() + 1 + "-" + crypto.randomUUID();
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
  assert.equal(await c.innerText("h1"), "Folder title");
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
  await b.waitForSelector('main [data-design="photo"]');
  assert.deepEqual(await appearance(b), expected);
  await a.click("#settings");
  await a.click("#customTitle");
  await a.fill("#libraryName", "Unsaved local draft");
  await b.click("#settings");
  await b.click("#customTitle");
  await b.click("#clearPhoto");
  assert.equal(await b.inputValue("#cardTheme"), "pattern");
  await b.fill("#libraryName", "New library");
  await b.click("#saveTitle");
  await a.waitForSelector('main [data-design="pattern"]');
  assert.equal(await a.innerText("h1"), "New library");
  await a.click("#saveTitle");
  await a.waitForSelector("#titleEditor .error:visible");
  assert.equal(await a.innerText("h1"), "New library");
  await a.click("#close");
  await a.click("#settings");
  await a.click("#customTitle");
  await a.click("#resetTitle");
  await a.click("#saveTitle");
  await b.waitForSelector('main [data-design="shelf"]');
  assert.equal(await b.innerText("h1"), "مكتبتي");
  b.once("dialog", (d) => d.accept());
  await b.click("#settings");
  await b.setInputFiles("#cloudFile", path);
  await b.waitForFunction(() =>
    document.querySelector("#cloudState").textContent.endsWith("· 0"),
  );
  await b.click("#done");
  assert.equal(await b.innerText("h1"), "مكتبتي");
  console.log(
    "Title sync, photo positioning, removal, reset and stale file passed",
  );
  await b.click(".card");
  await b.fill("[name=title]", "SYNCED");
  await b.click("form .actions button");
  await a.waitForSelector('.card:has-text("SYNCED")');
  await a.click(".card");
  a.once("dialog", (d) => d.accept());
  await a.click("#delete");
  await b.waitForSelector(".card", { state: "detached" });
  console.log("Simulated transport pairing, edit and deletion passed");

  const opt = (k) => '[data-sync-option="' + k + '"]';
  const search = async (p, term) => {
    await p.fill("#q", term);
    await p.press("#q", "Enter");
    await p.fill("#q", "");
  };
  const exportSettings = async (p) => {
    const download = p.waitForEvent("download");
    await p.click("#shareCloud");
    return JSON.parse(await readFile(await (await download).path(), "utf8"));
  };
  await search(a, "عبارة خاصة");
  await a.click("#settings");
  assert.equal(await a.isChecked(opt("recent")), false);
  await a.click("#syncNone");
  await a.check(opt("font"));
  await a.check(opt("size"));
  await a.selectOption("[name=font]", "cairo");
  await a.selectOption("[name=size]", "120");
  const limited = await exportSettings(a);
  assert.deepEqual(Object.keys(limited.preferences).sort(), ["font", "size"]);
  assert.deepEqual(limited.rows, []);
  assert(!limited.card && !JSON.stringify(limited).includes("عبارة خاصة"));
  await b.click("#settings");
  await b.click("#syncNone");
  await b.check(opt("font"));
  await b.waitForSelector('html[data-font="cairo"]');
  assert.equal(await b.inputValue("[name=size]"), "100");
  await a.click("#syncAll");
  await a.selectOption("[name=cover]", "large");
  await a.check('[value="night"]');
  await a.selectOption("[name=view]", "list");
  await a.click("#defaultCurrencyChoice");
  await a.click('[data-currency="SAR"]');
  const full = await exportSettings(a);
  assert.equal(Object.keys(full.preferences).length, 24);
  assert.equal(full.preferences.defaultCurrency.value, "SAR");
  assert.equal(await b.inputValue("[name=defaultCurrency]"), "AED");
  assert.equal(full.preferences.recent.value[0], "عبارة خاصة");
  assert(!JSON.stringify(full).includes(secret));
  assert.equal(
    await b.evaluate(() => localStorage.getItem("eLibrary.recent")),
    null,
  );
  await b.click("#syncAll");
  await b.waitForSelector('html[data-theme="night"][data-cover="large"]');
  await b.waitForFunction(
    () =>
      JSON.parse(localStorage.getItem("eLibrary.recent") || "[]")[0] ===
      "عبارة خاصة",
  );
  assert.equal(await b.inputValue("[name=size]"), "120");
  assert.equal(await b.inputValue("[name=view]"), "list");
  await b.waitForSelector('#defaultCurrencyChoice [data-sign="SAR"]');
  assert.equal(await b.inputValue("[name=defaultCurrency]"), "SAR");
  await b.uncheck(opt("cover"));
  await a.selectOption("[name=cover]", "small");
  await a.selectOption("[name=font]", "amiri");
  await b.waitForSelector('html[data-font="amiri"]');
  assert.equal(await b.getAttribute("html", "data-cover"), "large");
  await b.click("#done");
  await b.click("#q");
  await b.click("[data-clear]");
  await a.waitForFunction(
    () => localStorage.getItem("eLibrary.recent") === "[]",
  );
  await a.click("#done");
  await a.click("#lang");
  await b.waitForSelector('html[lang="en"]');
  await b.reload();
  await b.click("#settings");
  assert.equal(await b.isChecked(opt("cover")), false);
  assert.equal(await b.isChecked(opt("recent")), true);
  await c.click("#syncNone");
  await c.check(opt("font"));
  c.once("dialog", (d) => d.accept());
  await c.setInputFiles("#cloudFile", {
    name: "settings.json",
    mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify(full)),
  });
  await c.waitForSelector('html[data-font="cairo"]');
  assert.equal(await c.getAttribute("html", "data-theme"), "light");
  assert.equal(
    await c.evaluate(() => localStorage.getItem("eLibrary.recent")),
    null,
  );
  assert.equal(await c.innerText("h1"), "Folder title");
  assert.equal(await c.locator(".card").count(), 1);
  console.log(
    "Selective settings, private history, live changes, clearing and file filters passed",
  );
  const many = await device();
  await many.click("#start");
  await many.click("#add");
  await many.fill("[name=title]", "الكتاب الأصلي");
  await many.click("form .actions button");
  await many.click("#editLibrary");
  await many.fill("#libraryName", "مكتبة البيت");
  await many.fill("#librarySite", "العين");
  await many.click("#saveTitle");
  for (const city of ["أبوظبي", "دبي"]) {
    await many.click("#newLibrary");
    assert.equal(
      await many.getAttribute("#libraryName", "placeholder"),
      "مكتبة بيت الشامسي",
    );
    assert.equal(await many.inputValue("#libraryName"), "");
    const alignment = () =>
      many
        .locator("#libraryName, #librarySite")
        .evaluateAll((fields) =>
          fields.map((field) => getComputedStyle(field).textAlign),
        );
    assert.deepEqual(await alignment(), ["right", "right"]);
    await many.fill("#libraryName", "مكتبة " + city);
    await many.fill("#librarySite", city);
    assert.deepEqual(await alignment(), ["right", "right"]);
    await many.click("#saveTitle");
    await many.waitForSelector("h1:text-is('مكتبة " + city + "')");
    assert.equal(await many.locator(".card").count(), 0);
    await many.click("#transfer");
    await many.setInputFiles("#import", {
      name: "library.csv",
      mimeType: "text/csv",
      buffer: Buffer.from("Title,Location\nقصة الحضارة,تاريخ 15"),
    });
    await many.click("#confirm");
    await many.waitForSelector(".card");
    assert.equal(await many.locator(".card").count(), 1);
  }
  await many.reload();
  await many.waitForSelector("h1:text-is('مكتبة دبي')");
  await many.selectOption("#libraryPicker", "1");
  await many.waitForSelector(".card:has-text('الكتاب الأصلي')");
  assert.equal(await many.locator(".card").count(), 1);
  await many.click("#settings");
  assert.deepEqual(
    await many
      .locator("#accountProvider option")
      .evaluateAll((opts) => opts.map((o) => o.value)),
    ["local", "google", "microsoft", "apple"],
  );
  assert.equal(await many.locator("#cloudService option").count(), 3);
  const transfer = many.waitForEvent("download");
  await many.click("#shareCloud");
  const destination = await device();
  await destination.click("#settings");
  destination.once("dialog", (d) => d.accept());
  await destination.setInputFiles("#cloudFile", await (await transfer).path());
  await destination.waitForFunction(
    () => document.querySelector("#libraryPicker").options.length === 3,
  );
  await destination.click("#done");
  await destination.selectOption("#libraryPicker", {
    label: "مكتبة أبوظبي — أبوظبي",
  });
  await destination.waitForSelector(".card:has-text('تاريخ 15')");
  assert.equal(await destination.locator(".card").count(), 1);
  await destination.click("#imageSearch");
  assert.equal(
    await destination.getAttribute("#captureCover", "capture"),
    "environment",
  );
  assert.equal(await destination.getAttribute("#readCover", "capture"), null);
  await destination.setInputFiles("#readCover", {
    name: "title.png",
    mimeType: "image/png",
    buffer: Buffer.from(picture, "base64"),
  });
  await destination.waitForSelector("#lines button");
  assert.match(await destination.inputValue("#photoQuery"), /LIBRARY/i);
  await destination.fill("#photoQuery", "قصة الحضارة");
  await destination.click("#findLocal");
  assert.equal(await destination.locator(".card").count(), 1);
  await destination.click("#imageSearch");
  await destination.setInputFiles("#captureCover", {
    name: "code.png",
    mimeType: "image/png",
    buffer: Buffer.from(await image.arrayBuffer()),
  });
  await destination.waitForFunction(
    () => document.querySelector("#photoQuery").value === "9780306406157",
  );
  await destination.click("#findOnline");
  await destination.waitForSelector("[name=isbn]");
  assert.equal(await destination.inputValue("[name=isbn]"), "9780306406157");
  await destination.close();
  await many.click("#done");
  await many.click(".card");
  await many.selectOption("#bookLibrary", { label: "مكتبة دبي — دبي" });
  await many.fill("[name=location]", "رف خاص");
  await many.click("form .actions button");
  await many.waitForSelector(".card", { state: "detached" });
  await many.selectOption("#libraryPicker", { label: "مكتبة دبي — دبي" });
  await many.waitForSelector(".card:has-text('رف خاص')");
  assert.equal(await many.locator(".card").count(), 2);
  await many.click("#shelves");
  await many.click(".rackNav button");
  await many.selectOption("[name=shelfRows]", "1");
  await many.selectOption("[name=shelfColumns]", "1");
  await many.selectOption("[name=shelfStyle]", "framed");
  await many.selectOption("[name=shelfTone]", "pine");
  await many.click("#done");
  await many.reload();
  await many.waitForSelector(".rack.framed.pine .shelf .card");
  assert.equal(await many.locator(".card").count(), 1);
  assert.deepEqual(
    await many
      .locator(".shelf .card, .shelf .stage")
      .evaluateAll((nodes) =>
        nodes.map((n) => getComputedStyle(n).backgroundColor),
      ),
    ["rgba(0, 0, 0, 0)", "rgba(0, 0, 0, 0)"],
  );
  const firstBook = await many.getAttribute(".card", "data-book");
  await many.click(".rackNav button:last-child");
  assert.notEqual(await many.getAttribute(".card", "data-book"), firstBook);
  await many.click("#grid");
  await many.click(".card:has-text('رف خاص')");
  await many.selectOption("#bookLibrary", "1");
  assert.equal(await many.isVisible("#loanDue"), false);
  await many.selectOption("#moveMode", "loan");
  await many.fill("#loanDue", "2020-02-29");
  await many.selectOption("#moveCondition", "2");
  await many.fill("[name=location]", "مكتب");
  await many.click("form .actions button");
  await many.waitForSelector("#info summary");
  await many.reload();
  await many.waitForSelector("#info summary");
  assert.match(await many.innerText("#info summary"), /متأخرة/);
  await many.click("#moreDesk");
  await many.click("#loanPanel");
  await many.click("[data-due=late]");
  const leapDay = await many.evaluate(() =>
    new Intl.DateTimeFormat("ar-AE", {
      dateStyle: "medium",
      timeZone: "UTC",
    }).format(new Date("2020-02-29")),
  );
  assert.ok((await many.innerText("#dueBooks")).includes(leapDay));
  const calendarDownload = many.waitForEvent("download");
  await many.click("#loanCalendar");
  const event = await readFile(await (await calendarDownload).path(), "utf8");
  assert.match(event, /DTSTART;VALUE=DATE:20200229/);
  assert.match(event, /BEGIN:VALARM/);
  await many.click("#close");
  await many.click("#info summary");
  await many.click("[data-loan]");
  await many.waitForSelector("#returnLoan");
  assert.equal(await many.inputValue("#loanDue"), "2020-02-29");
  assert.match(await many.innerText("#originalShelf"), /رف خاص.*مستعمل/);
  many.once("dialog", (d) => d.accept());
  await many.click("#returnLoan");
  await many.waitForSelector("#returnLoan", { state: "hidden" });
  await many.selectOption("#libraryPicker", { label: "مكتبة دبي — دبي" });
  await many.waitForSelector(".card:has-text('رف خاص')");
  assert.equal(await many.locator(".card").count(), 2);
  assert.equal(await many.locator(".loanBadge").count(), 0);
  await many.click(".card:has-text('رف خاص')");
  await many.click("#catalog summary");
  await many.selectOption("#mainClass", "ddc:900");
  await many.selectOption("#mainClass", "lcc:D");
  await many.click("#assignCall");
  assert.equal(await many.inputValue("[name=callNumber]"), "900 / 001");
  await many.click("form .actions button");
  await many.waitForSelector(".callNumber");
  await many.selectOption("#order", "4");
  await many.click("#filters");
  await many.selectOption("#subject", "lcc:D");
  await many.click("#apply");
  assert.equal(await many.locator(".card").count(), 1);
  await many.click(".card");
  await many.selectOption("#bookLibrary", "1");
  await many.selectOption("#moveMode", "loan");
  await many.click("form .actions button");
  await many.waitForSelector("#info summary");
  await many.click("#info summary");
  await many.click("[data-loan]");
  many.once("dialog", (d) => d.accept());
  await many.click("#keepLoan");
  await many.waitForSelector("#keepLoan", { state: "hidden" });
  await many.click(".card");
  await many.waitForSelector("#originalShelf");
  assert.match(await many.innerText("#originalShelf"), /نقل دائم/);
  assert.equal(await many.inputValue("[name=ddc]"), "900");
  await many.close();
  console.log(
    "Three libraries, scoped import, shelf, sync and photo lookup passed",
  );
  const legacy = await device();
  await legacy.waitForSelector("main .hero");
  await legacy.evaluate(
    () =>
      new Promise((resolve, reject) => {
        const request = indexedDB.open("eLibraryAppearance", 10);
        request.onupgradeneeded = () =>
          request.result.createObjectStore("cards", { keyPath: "id" }).put({
            id: 1,
            name: "Legacy",
            theme: "glow",
            photo: "",
            position: 50,
            palette: 2,
          });
        request.onsuccess = () => {
          request.result.close();
          resolve();
        };
        request.onerror = () => reject(request.error);
      }),
  );
  await legacy.reload();
  await legacy.waitForSelector('main [data-design="glow"]');
  assert.equal(await legacy.innerText("h1"), "Legacy");
  console.log("Existing local title migration passed");
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await browser.close();
  await server.close();
}
