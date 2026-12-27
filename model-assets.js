export async function modelAsset(base, cacheName, name, digest) {
  const url = base + name;
  let cache;
  try {
    cache = await caches.open(cacheName);
  } catch {}
  const cached = await cache?.match(url).catch(() => null);
  const res =
    cached ||
    (await fetch(url, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-store",
      signal: AbortSignal.timeout(600000),
    }));
  if (!res.ok) throw Error("download");
  const bytes = await res.arrayBuffer();
  const hash = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
  if (hash !== digest) {
    await cache?.delete(url);
    throw Error("integrity");
  }
  if (!cached) await cache?.put(url, new Response(bytes)).catch(() => {});
  return bytes;
}
