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
const origin = "https://eisashamsi.github.io";
const key = crypto.randomUUID();
const env = {
  MAINTENANCE_KEY: key,
  JOBS: { idFromName: (n) => n, get: fresh },
};
const url = "https://elibrary-maintenance.test.workers.dev";
const pasted = await api.fetch(
  new Request(url + "/check", {
    headers: { origin, Authorization: "Bearer " + key },
  }),
  { MAINTENANCE_KEY: " " + key + "\r\n" },
);
assert.equal(pasted.status, 200);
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
  await context.route(url + "/**", async (route) => {
    const r = route.request();
    if (r.method() === "PUT") sent.push(r.postDataJSON());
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
  assert.equal(state.size, 0);
  await next.click("#settings");
  await next.click("#remoteToggle");
  await next.waitForSelector("#remoteToken");
  assert.equal(
    await next.evaluate(() => localStorage.getItem("maintenance-api-1")),
    null,
  );
  console.log(
    "Cloud opt-in, private projection, closed-tab lookup, result collection, and deletion passed",
  );
} finally {
  await browser.close();
  await server.close();
}
