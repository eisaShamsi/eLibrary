import { registrations } from "./provider-config.js";
import { gzipSync } from "node:zlib";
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
const url = server.resolvedUrls.local[0];
const filename = "eLibrary-12345678-1234-1234-1234-123456789abc.sync.json";
const remote = {
  format: "eLibrary-1",
  rows: [
    {
      title: "Account fixture",
      syncId: crypto.randomUUID(),
      rev: Date.now() + "-" + crypto.randomUUID(),
    },
  ],
};
const content = JSON.stringify(remote);
async function scenario(provider, bad = false) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    serviceWorkers: "block",
  });
  page.setDefaultTimeout(9000);
  let uploads = 0,
    exchanged = false;
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("dialog", (d) => d.accept());
  await page.route("https://**/*", async (route) => {
    const r = route.request(),
      u = new URL(r.url()),
      path = u.pathname;
    const respond = (json) => route.fulfill({ json });
    if (u.hostname === "accounts.google.com")
      return route.fulfill({
        contentType: "application/javascript",
        body: `window.google={accounts:{oauth2:{initTokenClient:cfg=>({requestAccessToken:()=>{window.googleRequest=[cfg.client_id,cfg.scope];cfg.callback({access_token:"test-token"})}})}}}`,
      });
    if (u.hostname === "cdn.apple-cloudkit.com")
      return route.fulfill({
        contentType: "application/javascript",
        body: `
 window.CloudKit={configure(){},getDefaultContainer:()=>({signOut(){},async setUpAuth(){return {userRecordName:"test-user"}},privateCloudDatabase:{
 async performQuery(){return {records:[{recordName:"${filename}",recordChangeTag:"v",fields:{snapshot:{value:{downloadURL:"https://fixture.example/test"}}}}]}},
 async saveRecords(records){window.upload=await records[0].fields.snapshot.value.text();return {records}}
 }})}`,
      });
    if (path.endsWith("/register")) return respond({ client_id: "test-id" });
    if (path.endsWith("/authorize")) {
      assert.equal(u.searchParams.get("code_challenge_method"), "S256");
      const cb = new URL(u.searchParams.get("redirect_uri"));
      assert.equal(cb.href, url);
      cb.searchParams.set("state", bad ? "wrong" : u.searchParams.get("state"));
      cb.searchParams.set("code", "synthetic");
      return route.fulfill({ status: 302, headers: { location: cb.href } });
    }
    if (path.endsWith("/token")) {
      const params = new URLSearchParams(r.postData());
      assert.equal(params.get("code"), "synthetic");
      assert(params.get("code_verifier").length >= 43);
      assert(!params.has("client_secret"));
      exchanged = true;
      return respond({ access_token: "test-token", expires_in: 3600 });
    }
    if (u.hostname === "fixture.example") {
      assert(!r.headers().authorization);
      return respond(remote);
    }
    assert.equal(r.headers().authorization, "Bearer test-token");
    if (path === "/mcp") {
      const { id, method, params } = r.postDataJSON();
      let result = {};
      if (method === "initialize") result.protocolVersion = "2025-06-18";
      if (method === "tools/list")
        result.tools = ["search_notes", "create_note", "get_note"].map(
          (name) => ({
            name,
            inputSchema: {
              properties: { query: {}, title: {}, content: {}, noteId: {} },
            },
          }),
        );
      if (method === "tools/call") {
        if (params.name === "search_notes")
          result.structuredContent = {
            notes: [
              {
                id: "test-note",
                title: "ELibrarySync " + filename.slice(9, -10),
              },
            ],
          };
        else if (params.name === "get_note")
          result.structuredContent = {
            content:
              "ELIBRARY1:" +
              gzipSync(content).toString("base64") +
              ":ENDLIBRARY",
          };
        else {
          assert.match(params.arguments.content, /^ELIBRARY1:/);
          uploads++;
          result.structuredContent = { success: true };
        }
      }
      return respond({ jsonrpc: "2.0", id, result });
    }
    if (path.endsWith("/about"))
      return respond({ user: { emailAddress: "test@example.com" } });
    if (path === "/drive/v3/files")
      return respond({
        files: u.searchParams.get("q").includes("mimeType")
          ? [{ id: "folder" }]
          : [{ id: "doc", name: filename, version: "1" }],
      });
    if (path.endsWith("/files/doc")) return respond(remote);
    if (path === "/v1.0/me") return respond({ displayName: "Test" });
    if (path.endsWith("/drive")) return respond({ quota: { remaining: 900 } });
    if (path.endsWith("/children"))
      return respond({
        value: [
          {
            name: filename,
            file: {},
            eTag: "a",
            "@microsoft.graph.downloadUrl": "https://fixture.example/test",
          },
        ],
      });
    if (path.endsWith("/get_current_account"))
      return respond({ email: "test@example.com" });
    if (path.endsWith("/get_space_usage")) return respond({});
    if (path.endsWith("/list_folder"))
      return respond({
        entries: [{ name: filename, ".tag": "file", rev: "1" }],
      });
    if (path.endsWith("/download")) return respond(remote);
    if (
      path.includes("/upload/") ||
      path.endsWith("/upload") ||
      path.endsWith("/content")
    ) {
      const body = r.postDataBuffer().toString();
      assert(body.includes("Account fixture") && !body.includes("test-token"));
      uploads++;
      return respond({});
    }
    errors.push(path);
    return route.abort();
  });
  try {
    await page.goto(url);
    await page.click("#settings");
    await page.selectOption("#accountProvider", provider);
    await page.selectOption("#accountMode", "manual");
    for (const input of await page.locator("[data-public]").all())
      await input.fill("test-id");
    if (provider === "google") {
      assert.match(
        registrations.google,
        /^[0-9]+-[a-z0-9]+\.apps\.googleusercontent\.com$/,
      );
      assert.equal(await page.locator("[data-public=google]").count(), 0);
      assert(await page.isEnabled("#accountLogin"));
    }
    await page.click("#accountLogin");
    if (bad) {
      await page.waitForURL(url);
      await page.waitForSelector("#settings");
      assert(!exchanged);
      assert.equal(
        await page.evaluate(() =>
          sessionStorage.getItem("eLibrary.oauth.session"),
        ),
        null,
      );
      return;
    }
    await page.waitForSelector("#syncAccountNow");
    if (provider === "google")
      assert.deepEqual(await page.evaluate(() => window.googleRequest), [
        registrations.google,
        "https://www.googleapis.com/auth/drive.file",
      ]);
    assert.equal(uploads, 0);
    await page.click("#syncAccountNow");
    await page.waitForFunction(
      () =>
        document.querySelector("#accountState")?.textContent === "تمت المزامنة",
    );
    if (provider === "apple")
      assert.match(await page.evaluate(() => window.upload), /Account fixture/);
    else assert.equal(uploads, 1);
    assert.equal(
      (await page.locator('.card:has-text("Account fixture")').count()) ||
        (await page
          .waitForSelector('.card:has-text("Account fixture")')
          .then(() => 1)),
      1,
    );
    await page.uncheck("#accountEnabled");
    assert(await page.isDisabled("#syncAccountNow"));
    await page.check("#accountEnabled");
    if (provider === "microsoft") {
      await page.selectOption("#accountMode", "open");
      await page.reload();
      await page.click("#settings");
      await page.waitForFunction(
        () =>
          document.querySelector("#accountState")?.textContent ===
          "تمت المزامنة",
      );
      assert.equal(uploads, 2);
    }
    if (provider === "google") {
      await page.selectOption("#accountMode", "live");
      await page.click("#done");
      await page.click("#add");
      await page.fill("[name=title]", "Live edit");
      await page.click("form .actions button");
      await page.waitForTimeout(1800);
      assert(uploads >= 2);
      await page.click("#settings");
    }
    if (provider === "dropbox") {
      await page.evaluate(() => {
        const session = JSON.parse(
          sessionStorage.getItem("eLibrary.oauth.session"),
        );
        sessionStorage.setItem(
          "eLibrary.oauth.session",
          JSON.stringify({ ...session, expires: 1 }),
        );
      });
      await page.click("#syncAccountNow");
      await page.waitForSelector("#accountLogin");
      assert.match(await page.innerText("#accountState"), /انتهت الجلسة/);
    } else await page.click("#unlinkAccount");
    assert.equal(
      await page.evaluate(() =>
        sessionStorage.getItem("eLibrary.oauth.session"),
      ),
      null,
    );
    assert.deepEqual(errors, []);
    console.log(provider, "mock account passed");
  } finally {
    await page.close();
  }
}
try {
  for (const provider of [
    "google",
    "microsoft",
    "dropbox",
    "apple",
    "evernote",
  ])
    await scenario(provider);
  await scenario("dropbox", true);
  console.log("Invalid state rejected");
} finally {
  await browser.close();
  await server.close();
}
