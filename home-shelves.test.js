import { preview } from "vite";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { catalog, parts } from "./home-shelves.js";
assert.deepEqual(parts("A › B"), ["", "", "A › B"]);
assert.equal(catalog([{ location: "__proto__" }, {}], new Map()).size, 2);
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
      viewport: { width: 390, height: 844 },
      serviceWorkers: "block",
    });
    const errors = [];
    p.on("pageerror", (e) => {
      console.log(e.message);
      errors.push(e.message);
    });
    let accept = true;
    p.on("dialog", (d) => (accept ? d.accept() : d.dismiss()));
    p.setDefaultTimeout(10000);
    await p.route("https://**/*", (r) => r.abort());
    await p.addInitScript((l) => {
      localStorage.lang = l;
      localStorage.multiSourceBooks = "off";
    }, lang);
    await p.goto(server.resolvedUrls.local[0]);
    const ar = lang === "ar";

    const names = ar
      ? ["غرفة القراءة", "خزانة الأدب", "الرف 2"]
      : ["Reading room", "Literature", "Shelf 2"];
    const path = names.join(" › ");
    const titles = ar
      ? ["رحلات بحرية", "ذاكرة المدن", "حدائق العالم"]
      : ["Sea voyages", "City memories", "World gardens"];
    const old = "A-12";
    await p.click("#transfer");
    await p.setInputFiles("#import", {
      name: "library.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        "Title,Location,Notes\n" +
          titles.map((title) => title + "," + old + ",memo").join("\n"),
      ),
    });
    await p.click("#confirm");
    await p.waitForSelector(".card");
    const menu = async () => {
      await p.click("#moreDesk");
      await p.click("#homeRacks");
    };
    const shelf = (n) =>
      p.locator(".rackShelf").filter({ hasText: n }).first().click();
    await menu();
    await p.click("#rackNew");
    for (const [i, n] of names.entries()) await p.fill("#rackPart" + i, n);
    await p.fill("#rackLimit", "5");
    await p.click("#rackSave");
    await p.click("#rackBack");
    await p.fill("#rackFind", titles[1]);
    assert.equal(await p.locator(".rackShelf").count(), 1);
    await p.fill("#rackFind", "");
    await shelf(old);
    await p.check("#rackAll");
    await p.uncheck(".rackLine:last-child input");
    await p.selectOption("#rackDest", path);

    accept = false;
    await p.click("#rackMove");
    assert.equal(await p.locator(".rackLine").count(), 3);
    accept = true;
    await p.click("#rackMove");
    await p.waitForSelector("dialog", { state: "hidden" });
    await p.reload();
    await menu();
    assert.equal(
      await p.locator(".rackShelf progress").getAttribute("value"),
      "2",
    );
    await shelf(names[2]);
    await p.click("#rackPrint");
    await p.waitForSelector("#rackPaper");
    const qr = await p
      .locator("#labels canvas")
      .evaluate((c) => c.toDataURL().split(",")[1]);
    assert.match(await p.innerText("#labels small"), /^RQS-[a-f0-9-]{36}$/);

    await p.click("#close");
    await p.click("#moreDesk");
    await p.click("#inventory");
    await p.setInputFiles("#scanAudit", {
      name: "shelf.png",
      mimeType: "image/png",
      buffer: Buffer.from(qr, "base64"),
    });
    await p.waitForFunction(
      (v) => document.querySelector("#auditShelf").value === v,
      path,
    );
    await p.click("#close");
    await menu();
    await shelf(names[2]);
    await p.click("#rackAudit");
    assert.equal(await p.inputValue("#auditShelf"), path);
    await p.click("#close");
    await menu();
    await shelf(names[2]);
    await p.click("#rackEye");
    await p.waitForSelector("#sRoom");
    assert.deepEqual(
      await Promise.all(
        ["#sRoom", "#sCase", "#spinePlace"].map((sel) => p.inputValue(sel)),
      ),
      names,
    );
    await p.click("#close");
    await menu();
    await shelf(old);
    assert.equal(await p.locator(".rackLine").count(), 1);
    await p.click(".rackLine button");
    assert.equal(await p.inputValue("[name=location]"), old);
    assert.equal(await p.inputValue("[name=notes]"), "memo");
    assert.equal(await p.locator("#homeShelfOptions option").count(), 2);
    assert.deepEqual(errors, []);
    await p.close();
  }
  console.log(
    "Legacy locations, capacity, batch moves, shelf QR, audit and Eye passed",
  );
} finally {
  await browser.close();
  server.httpServer.close();
}
