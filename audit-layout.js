import { read, storage, shelfRows } from "./home-shelves.js";
import { seal, unseal, requireValid as check } from "./archive-codec.js";
const MAX = 8 * 1024 * 1024;
export async function planLayout(id, paths, client, password, live) {
  check(password.length >= 12 && client && live());
  const name = "riwaq-shelves-v1-" + id;
  const local = read(id);
  const original = JSON.stringify([...local.values()]);
  const old = await client.asset(name);
  check(live());
  let remote = new Map(),
    prior;
  if (old) {
    check(old.size > 0 && old.size <= MAX);
    prior = await old.read();
    check(prior.size <= MAX);
    const data = await unseal(prior, password);
    check(data.format === 1 && data.id === id);
    remote = shelfRows(data.rows);
  }
  check(live());
  // Make identifiers only for new paths. An unregistered local shelf adopts
  // the remote label, so printed codes still resolve on a second device.
  const merged = new Map(local);
  const conflicts = [];
  for (const [path, row] of remote) {
    const own = local.get(path);
    if (own && (own.limit !== row.limit || own.code !== row.code))
      conflicts.push({ path, own, row });
    else merged.set(path, row);
  }
  for (const path of paths)
    if (path && !merged.has(path))
      merged.set(path, { path, limit: 0, code: "RQS-" + crypto.randomUUID() });
  const valid = () =>
    check(live() && JSON.stringify([...read(id).values()]) === original);
  return {
    conflicts,
    local: local.size,
    remote: remote.size,
    merged,
    async apply(choices) {
      valid();
      const result = new Map(merged);
      for (const { path, row } of conflicts) {
        const side = choices.get(path);
        check(side === "local" || side === "remote");
        if (side === "remote") result.set(path, row);
      }
      const rows = [...result.values()].map(({ path, limit, code }) => ({
        path,
        limit,
        code,
      }));
      shelfRows(rows);
      const blob = await seal({ format: 1, id, rows }, password);
      check(blob.size <= MAX);
      valid();
      const now = await client.asset(name);
      check(!!now === !!old);
      if (now) {
        check(now.size === prior.size);
        const a = new Uint8Array(await (await now.read()).arrayBuffer()),
          b = new Uint8Array(await prior.arrayBuffer());
        check(a.length === b.length && a.every((v, i) => v === b[i]));
      }
      valid();
      await client.putAsset(
        new File([blob], name, { type: "application/octet-stream" }),
        now,
      );
      valid();
      localStorage.setItem(storage(id), JSON.stringify(rows));
    },
  };
}
