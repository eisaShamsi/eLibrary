import Dexie from "dexie";
import { exclusive, inQueue, processBook } from "./maintenance.js";

async function cover(url, signal) {
  if (url.startsWith("data:")) return url;
  let bitmap;
  try {
    const response = await fetch(url, {
      signal,
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    if (!response.ok) return "";
    bitmap = await createImageBitmap(await response.blob());
    if (bitmap.width < 2 || bitmap.height < 2) return "";
    const ratio = Math.min(1, 400 / Math.max(bitmap.width, bitmap.height));
    const canvas = new OffscreenCanvas(
      Math.max(1, Math.round(bitmap.width * ratio)),
      Math.max(1, Math.round(bitmap.height * ratio)),
    );
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await canvas.convertToBlob({
      type: "image/jpeg",
      quality: 0.8,
    });
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  } catch {
    return "";
  } finally {
    bitmap?.close();
  }
}
const tag = "elibrary-maintenance";
const windows = async () =>
  (
    await self.clients.matchAll({ type: "window", includeUncontrolled: true })
  ).filter((c) => c.url.startsWith(self.registration.scope));
async function scan(signal) {
  if ((await windows()).some((c) => c.visibilityState === "visible")) return;
  const db = new Dexie("eLibrary");
  try {
    await db.open();
    // Dynamic mode opens only an existing library and never upgrades its schema.
    db.cloud = db.table("cloud");
    db.copies = db.table("copies");
    const job = await db.cloud.get("maintenance");
    if (!job?.enabled) return;
    let before = Infinity,
      failures = false;
    // Bound memory even for large collections with embedded covers.
    while (!signal.aborted) {
      const rows = await db.copies
        .where(":id")
        .below(before)
        .reverse()
        .limit(25)
        .toArray();
      if (!rows.length) break;
      before = rows.at(-1).id;
      for (let book of rows) {
        if ((book.libraryId || 1) !== job.library) continue;
        while (book && inQueue(book, job)) {
          if (
            signal.aborted ||
            (await db.cloud.get("maintenance"))?.token !== job.token
          )
            return;
          if (!navigator.onLine) throw Error("Offline");
          try {
            book = await processBook(
              db,
              book,
              job,
              signal,
              cover,
              () => {},
              true,
            );
          } catch {
            failures = true;
            break;
          }
        }
      }
    }
    if (signal.aborted) return;
    if (failures) throw Error("Pending lookups");
    await db.transaction("rw", db.cloud, async () => {
      if ((await db.cloud.get("maintenance"))?.token === job.token)
        await db.cloud.update("maintenance", { enabled: false });
    });
  } finally {
    db.close();
  }
}
let task, controller;
function run() {
  if (task && !controller.signal.aborted) return task;
  const current = (controller = new AbortController());
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    current.abort();
  }, 150000);
  task = exclusive(() => scan(current.signal), current.signal)
    .catch((e) => {
      if (!current.signal.aborted) throw e;
    })
    .then(() => {
      if (timedOut) throw Error("Background time limit");
    })
    .finally(() => {
      clearTimeout(timer);
      if (controller === current) task = null;
    });
  return task;
}
self.addEventListener("message", (event) => {
  if (!event.source?.url?.startsWith(self.registration.scope)) return;
  if (event.data?.type === "maintenance-stop") controller?.abort();
  if (event.data?.type === "maintenance-run")
    event.waitUntil(run().catch(() => {}));
});
for (const type of ["sync", "periodicsync"])
  self.addEventListener(type, (event) => {
    if (event.tag === tag) event.waitUntil(run());
  });
