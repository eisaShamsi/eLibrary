import { registrations } from "./provider-config.js";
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
  desk: {
    wishes: [
      {
        id: "wish:cloud",
        text: "cloud",
        rev: Date.now() + "-" + crypto.randomUUID(),
      },
    ],
  },
  rows: [
    {
      title: "Account fixture",
      syncId: crypto.randomUUID(),
      rev: Date.now() + "-" + crypto.randomUUID(),
    },
  ],
};
async function oauthKeys() {
  const db = await new Promise((resolve, reject) => {
    const request = indexedDB.open("eLibrary-oauth-keys");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
  try {
    const keys = await new Promise((resolve, reject) => {
      const request = db.transaction("keys").objectStore("keys").getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    return keys.map(({ key }) => [key.algorithm.name, key.extractable]);
  } finally {
    db.close();
  }
}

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
    if (u.hostname === "accounts.google.com") return mockGoogleLogin(route);
    if (u.hostname === "cdn.apple-cloudkit.com")
      return route.fulfill({
        contentType: "application/javascript",
        body: `
 window.CloudKit={configure(cfg){const c=cfg.containers[0];window.appleConfig=[c.containerIdentifier,c.environment,c.apiTokenAuth.apiToken==="test-browser-token"]},getDefaultContainer:()=>({signOut(){},async setUpAuth(){return {userRecordName:"test-user"}},privateCloudDatabase:{
 async performQuery(){return {records:[{recordName:"${filename}",recordChangeTag:"v",fields:{snapshot:{value:{downloadURL:"https://fixture.example/test"}}}}]}},
 async saveRecords(records){window.upload=await records[0].fields.snapshot.value.text();return {records}}
 }})}`,
      });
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
    if (path.includes("/upload/") || path.endsWith("/content")) {
      const body = r.postDataBuffer().toString();
      assert(body.includes("Account fixture") && !body.includes("test-token"));
      assert(body.includes("wish:cloud"));
      uploads++;
      return respond({});
    }
    errors.push(path);
    return route.abort();
  });
  try {
    if (provider === "google")
      await page.addInitScript(() =>
        localStorage.setItem("accountProvider", "unknown"),
      );
    if (provider === "microsoft")
      await page.addInitScript(() => {
        if (!location.search.includes("code=")) return;
        const pending = JSON.parse(
          sessionStorage.getItem("eLibrary.oauth.pending"),
        );
        window.sealedPending = !!(
          pending?.data &&
          pending.iv &&
          !pending.verifier &&
          !pending.state
        );
      });
    await page.goto(url);
    await page.click("#settings");
    if (provider === "google") {
      const select = page.locator("#accountProvider");
      assert.equal(await select.inputValue(), "local");
      assert.equal(
        await page.evaluate(() => localStorage.getItem("accountProvider")),
        null,
      );
      await select.evaluate((element) => {
        element.add(new Option("Invalid", "constructor"));
        element.value = "constructor";
        element.dispatchEvent(new Event("change"));
      });
      assert.equal(await select.inputValue(), "local");
      assert.equal(
        await page.evaluate(() => localStorage.getItem("accountProvider")),
        null,
      );
    }
    await page.check('[data-sync-option="wishes"]');
    await page.selectOption("#accountProvider", provider);
    assert.equal(
      await page.evaluate(() => localStorage.getItem("accountProvider")),
      provider,
    );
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
    if (provider === "microsoft") {
      assert.match(registrations.microsoft, /^[a-f0-9-]{36}$/);
      assert.equal(await page.locator("[data-public=microsoft]").count(), 0);
      assert(await page.isEnabled("#accountLogin"));
    }
    await page.click("#accountLogin");
    if (provider === "microsoft") {
      await page.waitForFunction(
        () =>
          window.sealedPending === true &&
          !sessionStorage.getItem("eLibrary.oauth.pending"),
      );
    }
    if (bad) {
      await page.waitForURL(url);
      await page.waitForSelector("#settings");
      await page.waitForSelector("#accountLogin");
      assert(!exchanged);
      assert.deepEqual(await page.evaluate(oauthKeys), []);
      assert.equal(
        await page.evaluate(() =>
          sessionStorage.getItem("eLibrary.oauth.session"),
        ),
        null,
      );
      return;
    }
    await page.waitForSelector("#syncAccountNow");
    const saved = await page.evaluate(() =>
      sessionStorage.getItem("eLibrary.oauth.session"),
    );
    if (provider === "apple") assert.equal(saved, null);
    else {
      assert.doesNotMatch(saved, /test-token|"access"/);
      assert.deepEqual(Object.keys(JSON.parse(saved)).sort(), [
        "data",
        "id",
        "iv",
        "v",
      ]);
      assert.deepEqual(await page.evaluate(oauthKeys), [["AES-GCM", false]]);
    }
    assert.equal(
      await page.evaluate(() => localStorage.getItem("accountProvider")),
      provider,
    );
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
    if (provider === "apple") {
      assert.equal(await page.locator("[data-public=apple]").count(), 0);
      if (process.env.VITE_CLOUDKIT_API_TOKEN === "test-browser-token") {
        assert.equal(await page.locator("[data-public=appleToken]").count(), 0);
        assert.deepEqual(await page.evaluate(() => window.appleConfig), [
          "iCloud.com.eisashamsi.eLibrary",
          "production",
          true,
        ]);
      }
      assert.match(await page.evaluate(() => window.upload), /Account fixture/);
      assert.match(await page.evaluate(() => window.upload), /wish:cloud/);
    } else assert.equal(uploads, 1);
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
    if (provider === "microsoft") {
      // Advance beyond the mock token's one-hour lifetime without rewriting it.
      const now = await page.evaluate(() => Date.now());
      await page.clock.setFixedTime(new Date(now + 3_601_000));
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
    if (provider !== "apple")
      assert.deepEqual(await page.evaluate(oauthKeys), []);
    console.log(provider, "mock account passed");
  } finally {
    await page.close();
  }
}
function mockGoogleLogin(route) {
  return route.fulfill({
    contentType: "application/javascript",
    body: `window.google={accounts:{oauth2:{initTokenClient:cfg=>({requestAccessToken:()=>{window.googleRequest=[cfg.client_id,cfg.scope];cfg.callback({access_token:"test-token"})}})}}}`,
  });
}
// Keep the Drive file store shared but isolate IndexedDB and preferences.
async function cloudDevices(provider) {
  const files = new Map();
  let folder;
  async function drive(route) {
    const req = route.request();
    const { pathname, searchParams } = new URL(req.url());
    const reply = (json) => route.fulfill({ json });
    if (pathname.endsWith("/about"))
      return reply({ user: { emailAddress: "test@example.com" } });
    if (pathname === "/drive/v3/files") {
      if (req.method() === "POST") {
        assert.equal(req.postDataJSON().name, "eLibrary");
        folder = { id: "folder" };
        return reply(folder);
      }
      return reply({
        files: searchParams.get("q").includes("mimeType")
          ? folder
            ? [folder]
            : []
          : Array.from(files.values(), ({ id, name, version }) => ({
              id,
              name,
              version,
            })),
      });
    }
    if (searchParams.get("uploadType") === "multipart") {
      const [, meta, data] = req.postData().split("\r\n\r\n");
      const { name, parents } = JSON.parse(meta.split("\r\n")[0]);
      assert.deepEqual(parents, ["folder"]);
      const id = String(files.size + 1);
      files.set(id, {
        id,
        name,
        version: "1",
        body: JSON.parse(data.split("\r\n--")[0]),
      });
      return reply({ id });
    }
    const file = files.get(pathname.split("/").pop());
    if (!file) return route.fulfill({ status: 404 });
    if (req.method() === "PATCH") {
      file.body = req.postDataJSON();
      file.version = String(Number(file.version) + 1);
      return reply({ id: file.id });
    }
    return reply(file.body);
  }
  async function device(width, title) {
    const page = await browser.newPage({
      serviceWorkers: "block",
      viewport: { width, height: 850 },
    });
    page.setDefaultTimeout(8000);
    page.on("dialog", (d) => d.accept());
    await page.route("https://**/*", (route) => route.abort());
    if (provider === "microsoft") {
      await page.route("https://login.microsoftonline.com/**", (route) => {
        const req = route.request(),
          u = new URL(req.url());
        if (u.pathname.endsWith("/token"))
          return route.fulfill({
            json: { access_token: "test-token", expires_in: 3600 },
          });
        assert.equal(u.searchParams.get("client_id"), registrations.microsoft);
        assert.equal(
          u.searchParams.get("scope"),
          "User.Read Files.ReadWrite.AppFolder",
        );
        const cb = new URL(url);
        cb.searchParams.set("state", u.searchParams.get("state"));
        cb.searchParams.set("code", "synthetic");
        return route.fulfill({ status: 302, headers: { location: cb.href } });
      });
      await page.route("https://fixture.example/**", (route) =>
        route.fulfill({
          json: files.get(new URL(route.request().url()).pathname.slice(1))
            .body,
        }),
      );
      await page.route("https://graph.microsoft.com/**", (route) => {
        const req = route.request(),
          path = new URL(req.url()).pathname;
        if (path === "/v1.0/me")
          return route.fulfill({ json: { displayName: "Test" } });
        if (path.endsWith("/drive"))
          return route.fulfill({ status: 403, json: {} });
        const root = "/v1.0/me/drive/special/approot";
        if (path === root + "/children")
          return route.fulfill({
            json: {
              value: Array.from(files, ([name, f]) => ({
                name,
                file: {},
                eTag: f.version,
                "@microsoft.graph.downloadUrl":
                  "https://fixture.example/" + name,
              })),
            },
          });
        assert.equal(req.method(), "PUT");
        assert(path.startsWith(root + ":/") && path.endsWith(":/content"));
        const name = path.slice(root.length + 2, -9);
        const old = files.get(name);
        assert.equal(req.headers()["if-match"], old?.version);
        files.set(name, {
          version: String(Number(old?.version || 0) + 1),
          body: JSON.parse(req.postData()),
        });
        return route.fulfill({ json: { name } });
      });
    } else {
      await page.route("https://www.googleapis.com/**", drive);
      await page.route("https://accounts.google.com/**", mockGoogleLogin);
    }
    await page.goto(url);
    await page.click("#add");
    await page.fill("[name=title]", title);
    await page.click("form .actions button");
    await page.click("#settings");
    if (width === 1200) {
      await page.click("#customTitle");
      await page.fill("#libraryName", "مكتبة تجريبية");
      await page.click("#saveTitle");
      await page.click("#settings");
    }
    await page.selectOption("#accountProvider", provider);
    await page.selectOption("#accountMode", "manual");
    await page.click("#accountLogin");
    await page.waitForSelector("#syncAccountNow");
    return page;
  }
  async function sync(page) {
    await page.click("#syncAccountNow");
    await page.waitForFunction(
      () =>
        document.querySelector("#accountState")?.textContent === "تمت المزامنة",
    );
  }
  const laptop = await device(1200, "كتاب الحاسوب"),
    phone = await device(390, "كتاب الهاتف");
  await sync(laptop);
  await sync(phone);
  await sync(laptop);
  await Promise.all(
    [laptop, phone].map(async (page, i) => {
      await page.click("#done");
      await page.click("#add");
      await page.fill("[name=title]", "إضافة " + i);
      await page.click("form .actions button");
      await page.click("#settings");
      await sync(page);
    }),
  );
  for (const page of [phone, laptop]) {
    await sync(page);
    await page.click("#done");
    await page.reload();
    await page.waitForSelector(".card");
    assert.equal(await page.innerText("main .hero h1"), "مكتبة تجريبية");
    assert.equal(await page.locator(".card").count(), 4);
    for (const title of ["كتاب الحاسوب", "كتاب الهاتف", "إضافة 0", "إضافة 1"])
      assert.equal(
        await page.locator(".card").filter({ hasText: title }).count(),
        1,
      );
    await page.close();
  }
  assert.equal(files.size, 2);
  assert(Array.from(files.values()).every((f) => Number(f.version) > 1));
  console.log(provider, "two-device merge, title and replay passed");
}
try {
  await cloudDevices("microsoft");
  await cloudDevices("google");
  for (const provider of ["google", "microsoft", "apple"])
    await scenario(provider);
  await scenario("microsoft", true);
  console.log("Invalid state rejected");
} finally {
  await browser.close();
  await server.close();
}
