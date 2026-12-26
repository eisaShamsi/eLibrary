import assert from "node:assert/strict";
import { preview } from "vite";
import { chromium } from "playwright";
import api, { LibraryJob } from "./service/worker.js";
import { keys } from "./service/protocol.js";
const state = new Map();
const storage = {
  async get(k) {
    return structuredClone(state.get(k));
  },
  async put(k, v) {
    state.set(k, structuredClone(v));
  },
  async delete(k) {
    state.delete(k);
  },
  async deleteAll() {
    state.clear();
  },
  async deleteAlarm() {
    state.delete("alarm");
  },
  async setAlarm(ts) {
    state.set("alarm", ts);
  },
  transaction(fn) {
    return fn(this);
  },
};
const fresh = () => new LibraryJob({ storage });
const origin = "https://riwaqelibrary.ae";
const key = crypto.randomUUID();
const env = {
  MAINTENANCE_KEY: key,
  JOBS: { idFromName: (n) => n, get: fresh },
};
const url = "https://elibrary-maintenance.test.workers.dev";
for (const site of [origin, "https://eisashamsi.github.io", origin + ".invalid"]) {
  const response = await api.fetch(
    new Request(url + "/check", { method: "OPTIONS", headers: { origin: site } }),
    env,
  );
  const allowed = !site.endsWith(".invalid");
  assert.equal(response.status, allowed ? 200 : 403);
  assert.equal(response.headers.get("Access-Control-Allow-Origin"), allowed ? site : null);
  assert.equal(response.headers.get("Vary"), "Origin");
}
const pasted = await api.fetch(
  new Request(url + "/check", {
    headers: { origin, Authorization: "Bearer " + key },
  }),
  { MAINTENANCE_KEY: " " + key + "\r\n" },
);
assert.equal(pasted.status, 200);
assert.equal(pasted.headers.get("Access-Control-Allow-Origin"), origin);
for (const secret of [
  undefined,
  "",
  "short",
  " ".repeat(48),
  key + " " + key,
]) {
  for (const path of ["/check", "/jobs/" + crypto.randomUUID()]) {
    const response = await api.fetch(
      new Request(url + path, {
        method: path === "/check" ? "GET" : "PUT",
        headers: { origin, Authorization: "Bearer " + secret },
      }),
      { MAINTENANCE_KEY: secret },
    );
    assert.equal(response.status, 503);
    assert.deepEqual(await response.json(), {
      error:
        secret == null ? "MAINTENANCE_KEY_MISSING" : "MAINTENANCE_KEY_INVALID",
    });
  }
}
assert.equal(
  (
    await api.fetch(
      new Request(url + "/check", {
        headers: { origin, Authorization: "Bearer " + crypto.randomUUID() },
      }),
      env,
    )
  ).status,
  401,
);
assert.equal(
  (await api.fetch(new Request(url + "/check", { headers: { origin } }), env))
    .status,
  401,
);
assert.equal(
  (
    await api.fetch(
      new Request(url + "/check", {
        headers: {
          origin: "https://other.example",
          Authorization: "Bearer " + key,
        },
      }),
      env,
    )
  ).status,
  403,
);
const server = await preview({
  base: "/eLibrary/",
  preview: { host: "127.0.0.1", port: 0 },
});
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  const context = await browser.newContext({ serviceWorkers: "block" });
  const home = server.resolvedUrls.local[0];
  const sent = [];
  const wire = (context) =>
    context.route(url + "/**", async (route) => {
      const r = route.request();
      if (r.method() === "PUT" && r.postData()) sent.push(r.postDataJSON());
      const response = await api.fetch(
        new Request(r.url(), {
          method: r.method(),
          headers: { origin, Authorization: r.headers().authorization },
          body: r.postData(),
        }),
        env,
      );
      await route.fulfill({
        status: response.status,
        headers: {
          ...Object.fromEntries(response.headers),
          "access-control-allow-origin": "*",
        },
        body: await response.text(),
      });
    });
  await wire(context);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await context.route("https://archive.org/services/img/**", (r) =>
    r.fulfill({
      path: "public/logo.svg",
      contentType: "image/svg+xml",
      headers: { "access-control-allow-origin": "*" },
    }),
  );
  const p = await context.newPage();
  await p.goto(home);
  await p.click("#transfer");
  await p.setInputFiles("#import", {
    name: "test.csv",
    mimeType: "text/csv",
    buffer: Buffer.from(
      "Title,Author,Location,Price\nكتاب ألف,مؤلف,private-shelf,340",
    ),
  });
  await p.click("#confirm");
  await p.click("#settings");
  await p.fill("#remoteUrl", url);
  await p.fill("#remoteToken", key);
  assert.equal(sent.length, 0);
  await p.click("#remoteToggle");
  await p
    .waitForFunction(
      () =>
        document
          .querySelector("#remoteState")
          ?.textContent.includes("استلم الخادم"),
      null,
      { timeout: 6000 },
    )
    .catch(async (e) => {
      console.log(await p.innerText("#remoteState"));
      throw e;
    });
  assert.equal(sent.length, 1);
  assert.deepEqual(Object.keys(sent[0].books[0]), keys);
  assert(!JSON.stringify(sent).includes("private-shelf"));
  assert(
    !(await p.evaluate((k) => JSON.stringify(localStorage).includes(k), key)),
  );
  await p.click(".watchRefresh");
  await p.click(".watchCreate", { timeout: 5000 });
  await p.waitForSelector(".watchCode canvas", { timeout: 5000 });
  await p.click(".watchCode button");
  await p.waitForFunction(() =>
    document.querySelector(".watchCode button").textContent.includes("نُسخ"),
  );
  const link = await p.evaluate(() => navigator.clipboard.readText());
  assert(!link.includes(key));
  const [, uuid, viewer] = new URL(link).hash.split("/");
  const check = (path, token = viewer, method = "GET") =>
    api.fetch(
      new Request(url + path, {
        method,
        headers: { origin, Authorization: "Bearer " + token },
      }),
      env,
    );
  const watch = "/watch/" + uuid;
  assert.equal((await check("/jobs/" + uuid)).status, 401);
  assert.equal((await check(watch, viewer, "DELETE")).status, 403);
  assert.equal((await check(watch, crypto.randomUUID())).status, 404);
  const phone = await browser.newContext({
    viewport: { width: 390, height: 844 },
    serviceWorkers: "block",
  });
  await wire(phone);
  const page = await phone.newPage();
  await page.clock.install();
  await page.goto(link);
  await page.waitForSelector('progress[value="0"]', { timeout: 5000 });
  await p.close();
  assert(state.has("alarm"));
  const original = globalThis.fetch;
  try {
    globalThis.fetch = async () =>
      Response.json({
        docs: [],
        items: [],
        response: {
          docs: [
            {
              identifier: "test",
              title: "كتاب ألف",
              creator: "مؤلف",
              year: "2001",
            },
          ],
        },
      });
    await fresh().alarm();
  } finally {
    globalThis.fetch = original;
  }
  assert.equal(state.get("state").cursor, 1);
  await page.clock.fastForward(16000);
  await page.waitForSelector('progress[value="1"]', { timeout: 5000 });
  const stats = await (await check(watch)).json();
  assert.equal(stats.covers, 1);
  assert(stats.fields >= 1);
  assert(
    !/results|viewer|كتاب ألف|private-shelf|prefs/.test(JSON.stringify(stats)),
  );
  assert.equal(await page.innerText(".watchBar strong"), "100%");
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  assert.equal(await page.locator("ol li").count(), 3);
  const next = await context.newPage();
  await next.goto(home);
  await next.waitForSelector('.card img[src^="data:image/jpeg"]', {
    timeout: 10000,
  });
  await next.waitForFunction(
    () =>
      document.querySelector("#remoteSummary")?.textContent.includes("اكتملت"),
    null,
    { timeout: 6000 },
  );
  assert.equal(sent.length, 1);
  assert.deepEqual([...state.keys()].sort(), ["alarm", "state"]);
  assert.equal(state.get("state").applied.covers, 1);
  assert(state.get("state").applied.fields >= 1);
  await page.click(".watchRefresh");
  await page.waitForFunction(() =>
    document.querySelector(".watchLine").textContent.includes("استُلمت"),
  );
  await next.click("#settings");
  await next.click(".watchRevoke", { timeout: 5000 });
  await next.waitForSelector(".watchRevoke", {
    state: "hidden",
    timeout: 5000,
  });
  assert.equal((await check(watch)).status, 404);
  await page.click(".watchRefresh");
  await page.waitForSelector("progress", { state: "detached", timeout: 5000 });
  await phone.close();
  await next.click("#remoteToggle");
  await next.waitForSelector("#remoteToken");
  assert.equal(
    await next.evaluate(() => localStorage.getItem("maintenance-api-1")),
    null,
  );
  assert.equal(state.size, 0);
  console.log(
    "Read-only mobile dashboard, revocation, cloud opt-in, private projection, closed-tab lookup, result collection, and deletion passed",
  );
} finally {
  await browser.close();
  await server.close();
}
