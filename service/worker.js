import { lookup, clean, choose, editionDetails } from "../metadata.js";
import { project, sources, filterResults } from "./protocol.js";
const origin = "https://eisashamsi.github.io";
const headers = {
  "Access-Control-Allow-Origin": origin,
  "Access-Control-Allow-Methods": "GET, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Cache-Control": "no-store",
};
const reply = (body, status = 200) => Response.json(body, { status, headers });
const ttl = 7 * 86400000;
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (req.headers.get("Origin") !== origin) return reply({}, 403);
    if (req.method === "OPTIONS") return new Response(null, { headers });
    const secret = env.MAINTENANCE_KEY;
    if (secret == null) return reply({ error: "MAINTENANCE_KEY_MISSING" }, 503);
    // Match the settings form when a clipboard adds surrounding whitespace.
    const token = typeof secret === "string" ? secret.trim() : "";
    // The dashboard can provision the runtime secret after first deployment.
    // Fail closed before any job access, including the connection check.
    if (!/^[!-~]{32,256}$/.test(token))
      return reply({ error: "MAINTENANCE_KEY_INVALID" }, 503);
    if (req.headers.get("Authorization") !== "Bearer " + token)
      return reply({}, 401);
    if (url.pathname === "/check") return reply({ version: 1 });
    if (!/^\/jobs\/[a-f0-9-]{36}$/.test(url.pathname)) return reply({}, 404);
    return env.JOBS.get(env.JOBS.idFromName(url.pathname)).fetch(req);
  },
};
async function search(book, prefs) {
  const signal = AbortSignal.timeout(25000);
  const rows = await lookup(
    clean(book.isbn),
    book.title,
    book.author,
    signal,
    prefs,
  );
  const best = choose(book, rows);
  if (best?.key && !best.review) {
    const i = rows.findIndex((r) => r.key === best.key);
    if (i >= 0) rows[i] = await editionDetails(rows[i], book, signal);
  }
  return filterResults(rows);
}
// One private object per submission. Its alarm survives browser and worker exits.
export class LibraryJob {
  constructor(ctx) {
    this.store = ctx.storage;
  }
  async fetch(req) {
    const s = this.store;
    if (req.method === "DELETE") {
      await s.deleteAlarm();
      await s.deleteAll();
      return reply({ deleted: true });
    }
    const state = await s.get("state");
    if (req.method === "PUT") {
      if (state) return reply({ total: state.total });
      if (Number(req.headers.get("Content-Length")) > 12000000)
        return reply({}, 413);
      const input = await req.json().catch(() => null);
      if (
        !Array.isArray(input?.books) ||
        !input.books.length ||
        input.books.length > 10000
      )
        return reply({}, 400);
      const books = input.books.map(project);
      if (books.some((b) => JSON.stringify(b).length > 3800))
        return reply({}, 413);
      const job = {
        cursor: 0,
        total: books.length,
        prefs: sources(input.prefs || {}),
        expires: Date.now() + ttl,
        retries: 0,
      };
      await s.transaction(async (tx) => {
        for (let i = 0; i < books.length; i += 25)
          await tx.put("batch" + i / 25, books.slice(i, i + 25));
        await tx.put("state", job);
        await tx.setAlarm(Date.now() + 1000);
      });
      return reply({ total: job.total });
    }
    if (req.method !== "GET" || !state || state.expires <= Date.now())
      return reply({}, 404);
    const from = Number(new URL(req.url).searchParams.get("from") || 0);
    if (!Number.isInteger(from) || from < 0 || from > state.cursor)
      return reply({}, 400);
    const end = Math.min(state.cursor, from + 25);
    const results = await Promise.all(
      Array.from({ length: end - from }, (_, i) => s.get("r" + (from + i))),
    );
    return reply({ results, done: state.cursor, total: state.total });
  }
  async alarm() {
    const s = this.store;
    const job = await s.get("state");
    if (!job) return;
    if (job.expires <= Date.now()) {
      await s.deleteAll();
      return;
    }
    if (job.cursor === job.total) {
      await s.setAlarm(job.expires);
      return;
    }
    // Set a watchdog before any outbound calls. A failed call leaves the cursor intact.
    await s.setAlarm(Date.now() + 90000);
    const batch = await s.get("batch" + Math.floor(job.cursor / 25));
    let result;
    try {
      result = await search(batch[job.cursor % 25], job.prefs);
    } catch {
      result = null;
    }
    await s.transaction(async (tx) => {
      const current = await tx.get("state");
      if (
        !current ||
        current.cursor !== job.cursor ||
        current.expires !== job.expires
      )
        return;
      if (result === null && current.retries < 3) {
        current.retries++;
        await tx.setAlarm(Date.now() + 30000 * current.retries);
      } else {
        await tx.put("r" + current.cursor, result);
        current.cursor++;
        current.retries = 0;
        if (current.cursor % 25 === 0 || current.cursor === current.total)
          await tx.delete("batch" + Math.floor((current.cursor - 1) / 25));
        await tx.setAlarm(
          current.cursor === current.total
            ? current.expires
            : Date.now() + 1500,
        );
      }
      await tx.put("state", current);
    });
  }
}
