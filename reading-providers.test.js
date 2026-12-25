import assert from "node:assert/strict";
import { bookStore } from "./reading-store.js";
import { digest } from "./digital-read.js";
globalThis.location = new URL("https://example.org/");
const { stores, appleStore } = await import("./account-stores.js");
const data = new Map(),
  folders = new Map();
const json = Response.json.bind(Response);
const missing = () => new Response(null, { status: 404 });
const original = globalThis.fetch;
globalThis.fetch = async (url, options = {}) => {
  const { hostname, pathname, searchParams } = new URL(url),
    name = pathname.split("/").pop();
  if (hostname === "mock.invalid") {
    assert.ok(!options.headers?.Authorization);
    return new Response(data.get(name));
  }
  assert.equal(options.headers.Authorization, "Bearer test");
  if (hostname === "graph.microsoft.com") {
    if (name === "me") return json({ id: "user" });
    if (name === "drive") return json({ quota: { remaining: 1e8 } });
    if (options.method === "DELETE") {
      data.delete(name);
      return json({});
    }
    if (name === "children") {
      folders.set("Books", "books");
      return json({});
    }
    if (!folders.has("Books")) return missing();
    if (name === "content") {
      data.set(pathname.split("/").at(-2).slice(0, -1), options.body);
      return json({});
    }
    return data.has(name)
      ? json({
          id: name,
          eTag: "1",
          size: data.get(name).size,
          "@microsoft.graph.downloadUrl": "https://mock.invalid/" + name,
        })
      : missing();
  }
  assert.equal(hostname, "www.googleapis.com");
  if (name === "about") return json({ user: { permissionId: "user" } });
  if (searchParams.get("uploadType") === "multipart") {
    const boundary = options.headers["Content-Type"].split("boundary=")[1];
    const bytes = Buffer.from(await options.body.arrayBuffer());
    const meta = JSON.parse(
      bytes.toString().split("\r\n\r\n")[1].split("\r\n")[0],
    );
    assert.deepEqual(meta.parents, ["Books"]);
    const start = bytes.indexOf("\r\n\r\n", bytes.indexOf("\r\n\r\n") + 4) + 4;
    data.set(
      meta.name,
      new Blob([
        bytes.subarray(start, bytes.indexOf("\r\n--" + boundary, start)),
      ]),
    );
    return json({});
  }
  if (name === "files") {
    if (options.method === "POST") {
      const { name } = JSON.parse(options.body);
      folders.set(name, name);
      return json({ id: name });
    }
    const key = searchParams.get("q").match(/name = '([^']+)'/)[1];
    return json({
      files:
        folders.has(key) || data.has(key)
          ? [{ id: key, size: data.get(key)?.size }]
          : [],
    });
  }
  if (options.method === "PATCH") {
    if (typeof options.body === "string") data.delete(name);
    else data.set(name, options.body);
    return json({});
  }
  return new Response(data.get(name));
};
const privateCloudDatabase = {
  async fetchRecords([name]) {
    return data.has(name)
      ? {
          records: [
            {
              recordType: "DigitalAsset",
              recordChangeTag: "1",
              fields: {
                content: {
                  value: {
                    size: data.get(name).size,
                    downloadURL: "https://mock.invalid/" + name,
                  },
                },
              },
            },
          ],
        }
      : { errors: [{ serverErrorCode: "NOT_FOUND" }] };
  },
  async saveRecords([row]) {
    assert.equal(row.recordType, "DigitalAsset");
    data.set(row.recordName, row.fields.content.value);
    return { records: [row] };
  },
  async deleteRecords([name]) {
    data.delete(name);
    return { records: [] };
  },
};
try {
  for (const type of ["apple", "google", "microsoft"]) {
    data.clear();
    folders.clear();
    const store =
      type === "apple"
        ? appleStore({
            container: { privateCloudDatabase },
            user: { userRecordName: "user" },
          })
        : await stores[type]("test");
    const file = new Blob([new Uint8Array([0, 1, 45, 32, 254, 255])]);
    const d = { hash: await digest(file), bytes: file.size, format: "PDF" };
    const remote = bookStore(store, d, () => {});
    await remote.upload(file, () => {});
    await remote.position({ time: 100, page: 4 });
    await remote.position({ time: 200, page: 2 });
    assert.equal((await remote.position(null)).page, 2);
    assert.equal(await digest(await remote.download(() => {})), d.hash);
    await remote.remove();
    assert.equal(data.size, 1);
    console.log(type, "mock reading files and position passed");
  }
} finally {
  globalThis.fetch = original;
}
