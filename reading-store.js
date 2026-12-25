import { digest } from "./digital-read.js";

export function folderStore(handle, scope) {
  const books = () => handle.getDirectoryHandle("Books", { create: true });
  return {
    scope,
    user: handle.name,
    async asset(name) {
      try {
        const dir = await books(),
          entry = await dir.getFileHandle(name),
          file = await entry.getFile();
        return {
          size: file.size,
          read: async () => file,
          remove: () => dir.removeEntry(name),
        };
      } catch (e) {
        if (e.name !== "NotFoundError") throw e;
      }
    },
    async putAsset(file) {
      const entry = await (
        await books()
      ).getFileHandle(file.name, { create: true });
      const stream = await entry.createWritable();
      try {
        await stream.write(file);
        await stream.close();
      } catch (e) {
        await stream.abort().catch(() => {});
        throw e;
      }
    },
  };
}
const chunk = 4 * 1024 ** 2;
function prefix(d) {
  if (
    !/^[0-9a-f]{64}$/.test(d.hash) ||
    !Number.isSafeInteger(d.bytes) ||
    d.bytes <= 0 ||
    d.bytes > 300 * 1024 ** 2
  )
    throw Error("invalid");
  return "riwaq-" + d.hash + "-";
}
const asFile = (name, value) =>
  new File([value], name, { type: "application/octet-stream" });
async function json(asset) {
  if (!asset) return null;
  if (asset.size > 8192) throw Error("size");
  return JSON.parse(await (await asset.read()).text());
}
export function bookStore(client, d, check) {
  const name = prefix(d),
    count = Math.ceil(d.bytes / chunk);
  async function get(key) {
    check();
    const asset = await client.asset(name + key);
    check();
    return asset;
  }
  async function write(key, value, old) {
    check();
    await client.putAsset(asFile(name + key, value), old);
    check();
  }
  async function manifest() {
    const m = await json(await get("ready"));
    if (m && (m.hash !== d.hash || m.bytes !== d.bytes || m.count !== count))
      throw Error("manifest");
    return m;
  }
  return {
    manifest,
    async upload(file, progress) {
      if (file.size !== d.bytes || (await digest(file)) !== d.hash)
        throw Error("changed");
      for (let i = 0; i < count; i++) {
        const part = file.slice(i * chunk, (i + 1) * chunk),
          hash = await digest(part);
        let asset = await get(i);
        if (
          !asset ||
          asset.size !== part.size ||
          (await digest(await asset.read())) !== hash
        ) {
          await write(i, part, asset);
          asset = await get(i);
          if (
            !asset ||
            asset.size !== part.size ||
            (await digest(await asset.read())) !== hash
          )
            throw Error("integrity");
        }
        progress(i + 1, count);
      }
      if (!(await manifest()))
        await write(
          "ready",
          JSON.stringify({ hash: d.hash, bytes: d.bytes, count }),
        );
      if (!(await manifest())) throw Error("incomplete");
    },
    async download(progress) {
      if (!(await manifest())) throw Error("missing");
      const parts = [];
      for (let i = 0; i < count; i++) {
        const asset = await get(i);
        if (!asset || asset.size !== Math.min(chunk, d.bytes - i * chunk))
          throw Error("incomplete");
        parts.push(await asset.read());
        progress(i + 1, count);
      }
      const file = asFile("RIWAQ." + d.format.toLowerCase(), new Blob(parts));
      if (file.size !== d.bytes || (await digest(file)) !== d.hash)
        throw Error("integrity");
      check();
      return file;
    },
    async remove() {
      for (const key of [
        "ready",
        ...Array.from({ length: count }, (_, i) => i),
      ]) {
        const asset = await get(key);
        if (asset) await asset.remove();
      }
    },
    async position(local) {
      const old = await get("position"),
        remote = await json(old);
      if (
        remote &&
        (!Number.isSafeInteger(remote.time) ||
          remote.time > Date.now() + 86400000 ||
          !Number.isSafeInteger(remote.page) ||
          remote.page < 1 ||
          remote.page > 10000000)
      )
        throw Error("position");
      if (remote && (!local || remote.time >= local.time))
        return { page: remote.page, time: remote.time };
      if (local)
        await write(
          "position",
          JSON.stringify({ time: local.time, page: local.page }),
          old,
        );
      return local ? { time: local.time, page: local.page } : null;
    },
  };
}
