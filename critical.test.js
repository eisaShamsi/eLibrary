import { strFromU8, unzipSync } from "fflate";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { preview } from "vite";
import { chromium } from "playwright";
import { extract, risExport } from "./critical-engine.js";
assert.equal(
  extract("One example. Trade increased because ports grew.", "trade")[0].text,
  "Trade increased because ports grew.",
);
assert.equal(
  extract("توسع الميناء نتيجة زيادة التجارة.", "التجارة")[0].text,
  "توسع الميناء نتيجة زيادة التجارة.",
);
assert.equal(extract("Unrelated.", "trade").length, 0);
assert.equal(
  risExport([{ title: "A\nER  - injected", author: "A;B" }]).split("\r\nER  -")
    .length,
  2,
);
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
    p.on("dialog", (d) => d.accept(d.type() === "prompt" ? "2" : undefined));
    p.setDefaultTimeout(20000);
    await p.route("https://**/*", (r) => r.abort());
    await p.addInitScript((lang) => {
      localStorage.multiSourceBooks = "off";
      localStorage.lang = lang;
    }, lang);
    await p.goto(server.resolvedUrls.local[0]);
    const title = ar ? "مدخل إلى تاريخ المدن" : "Introduction to urban history",
      second = ar ? "تاريخ المدن الساحلية" : "History of coastal cities",
      topic = ar ? "تاريخ" : "history";
    await p.click("#transfer");
    await p.setInputFiles("#import", {
      name: "catalog.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        "Title,Author,Year,Publication country\n" +
          title +
          "," +
          (ar ? "نور علي" : "Noor Ali") +
          ",2015,AE\n" +
          second +
          "," +
          (ar ? "سالم عمر" : "Salem Omar") +
          ",2020,EG\n東京,別人,1999",
      ),
    });
    await p.click("#confirm");
    await p.waitForSelector('.card:has-text("東京")');
    async function download(button) {
      const pending = p.waitForEvent("download");
      await p.click(button);
      return readFile(await (await pending).path(), "utf8");
    }
    async function snapshot() {
      await p.click("#settings");
      const data = JSON.parse(await download("#shareCloud"));
      await p.click("#close");
      assert.equal(data.rows.length, 3);
      return data.rows;
    }
    const before = await snapshot();
    async function open() {
      await p.click("#moreDesk");
      await p.click("#roadmaps");
    }
    await open();
    await p.click("#newRoadmap");
    await p.fill("#rmName", ar ? "نشأة المدن" : "The origins of cities");
    await p.fill("#rmTopic", topic);
    await p.selectOption("#rmKind", "3");
    await p.click("#saveRoadmap");
    await p.click("#rmScholar");
    await p.waitForSelector("#scText");
    const claim = ar
      ? "هل أسهمت التجارة في نمو المدن؟"
      : "Did trade contribute to urban growth?";
    const text = ar
      ? "نقارن بين أثر التجارة ودور الطرق البرية في نشأة المدن."
      : "Compare the influence of trade with that of overland routes.";
    await p.locator("#scOutline input").last().fill(claim);
    await p.fill("#scText", text);
    await p.click("#scFind");
    await p.waitForSelector("#scSearch section");
    for (const [i, name] of [title, second].entries()) {
      if (i) await p.click("#scFind");
      await p
        .locator("#scSearch section")
        .filter({ hasText: name })
        .locator("button")
        .click();
      const box = p.locator(".scCard").last();
      await box
        .locator("input:not([type=checkbox])")
        .last()
        .fill(String(25 + i));
      await box
        .locator("textarea")
        .first()
        .fill(
          i
            ? ar
              ? "لم تكن التجارة سبب نمو المدن."
              : "Trade did not cause urban growth."
            : ar
              ? "أسهمت التجارة في توسع المدن."
              : "Trade contributed to urban expansion.",
        );
      await box
        .locator("textarea")
        .last()
        .fill(ar ? "مثال تعليمي افتراضي" : "Illustrative example");
      await box.locator("select").selectOption(String(i + 1));
      await box.locator("input[type=checkbox]").check();
    }
    await p.click("#scSave");
    await p.waitForSelector("#scHead [role=status]:has-text('✓')");
    await p.click("#scCritical");
    await p.waitForSelector("#crZotero");
    assert.ok((await p.locator("#crBalance").innerText()).includes("2015"));
    assert.ok(
      (await p.locator("#crGroups").innerText()).includes(
        ar ? "تعارض محتمل" : "Possible disagreement",
      ),
    );
    await p.locator("#crMap summary").first().click();
    assert.ok(
      (await p.inputValue("#crWriting textarea")).includes(
        ar ? "التجارة" : "Trade",
      ),
    );
    const review = await p.inputValue("#crWriting textarea");
    await p.fill("#crWriting textarea", review + " Revision");
    await p.click("#scSave");
    await p.waitForSelector("#scHead [role=status]:has-text('✓')");
    const ris = await download("#crZotero");
    assert.equal(ris.split("ER  -").length, 3);
    assert(
      ris.includes(title) &&
        ris.includes(second) &&
        !ris.includes(text) &&
        !ris.includes(claim),
    );
    const docEvent = p.waitForEvent("download");
    await p.click("#crDoc");
    const xml = strFromU8(
      unzipSync(new Uint8Array(await readFile(await (await docEvent).path())))[
        "word/document.xml"
      ],
    );
    assert.ok(xml.includes(title) && xml.includes(claim));
    const password = "project-example-39";
    const pass = "#cv input[type=password]";
    await p.click("#cv summary");
    await p.fill(pass, password);
    const backup = p.waitForEvent("download");
    await p.click("#cvDownload");
    const buffer = await readFile(await (await backup).path());
    assert(!buffer.includes(Buffer.from(text)));
    await p.click("#close");
    assert.deepEqual(await snapshot(), before);
    await p.click("#settings");
    const option = '[data-sync-option="projects"]';
    assert.equal(await p.isChecked(option), false);
    assert(!JSON.parse(await download("#shareCloud")).projects);
    await p.click("#syncNone");
    await p.check(option);
    await p.click("#close");
    await open();
    await p.click(".rmPlan");
    await p.click("#rmScholar");
    await p.click("#cv summary");
    await p.fill(pass, password);
    await p.click("#cvSend");
    await p.waitForSelector("#cv small:has-text('✓')");
    await p.click("#close");
    await p.click("#settings");
    const file = await download("#shareCloud");
    assert(
      !file.includes(text) && !file.includes(claim) && !file.includes(password),
    );
    assert.equal(JSON.parse(file).projects.length, 1);
    await p.click("#close");
    await open();
    await p.click("#scDrafts");
    await p.click("#rm > .rmRow button:last-child");
    await p.click("#scDrafts");
    await p.click("#cv summary");
    await p.setInputFiles("#cv input[type=file]", {
      name: "project.riwaq",
      mimeType: "application/octet-stream",
      buffer,
    });
    await p.fill(pass, "wrong-password");
    await p.click("#cvPreview");
    await p.waitForSelector("#cvPreview:enabled");
    assert(!(await p.isVisible("#cvRestore")));
    await p.fill(pass, password);
    await p.click("#cvPreview");
    await p.click("#cvRestore");
    await p.click("#scDrafts");
    await p.click("#rm > .rmRow button:first-child");
    assert.equal(await p.inputValue("#scText"), text);
    await p.click("#close");
    assert.deepEqual(errors, []);
    const peer = await b.newPage({ serviceWorkers: "block" });
    peer.on("dialog", (d) => d.accept());
    await peer.route("https://**/*", (r) => r.abort());
    await peer.goto(server.resolvedUrls.local[0]);
    for (let i = 0; i < 2; i++) {
      await peer.click("#settings");
      await peer.click("#syncNone");
      await peer.check(option);
      await peer.setInputFiles("#cloudFile", {
        name: "library.json",
        mimeType: "application/json",
        buffer: Buffer.from(file),
      });
      await peer.waitForSelector("#cloudState:not(:empty)");
      await peer.click("#close");
      await peer.click("#moreDesk");
      await peer.click("#roadmaps");
      await peer.click("#scDrafts");
      await peer.click("#cv summary");
      await peer.fill(pass, password);
      await peer.click(".cvReceive");
      await peer.click("#cvRestore");
      await peer.click("#scDrafts");
      await peer.waitForSelector("#rm > .rmRow");
      assert.equal(await peer.locator("#rm > .rmRow").count(), 1);
      await peer.click("#rm > .rmRow button:first-child");
      assert.equal(await peer.inputValue("#scText"), text);
      await peer.click("#scCritical");
      await peer.waitForSelector("#crWriting textarea");
      assert.ok(
        (await peer.inputValue("#crWriting textarea")).endsWith("Revision"),
      );
      await peer.click("#close");
    }
    await peer.close();

    await p.close();
  }
} finally {
  await b.close();
  server.httpServer.close();
}
