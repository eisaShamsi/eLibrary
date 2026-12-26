import { record, count, summary } from "./stats.js";
import { lookup, clean, choose, editionDetails } from "../metadata.js";
import { project, sources, filterResults } from "./protocol.js";
const origins = new Set(["https://riwaqelibrary.ae", "https://eisashamsi.github.io"]);
const headers = {
  "X-eLibrary-Monitor": "1",
  Vary: "Origin",
  "Access-Control-Allow-Methods": "GET, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Authorization, Content-Type",
  "Cache-Control": "no-store",
};
const reply = (body, status = 200) => Response.json(body, { status, headers });
const ttl = 7 * 86400000;
export default {
  async fetch(req, env) {
    const origin = req.headers.get("Origin");
    if (!origins.has(origin)) return reply({}, 403);
    const result = await dispatch(req, env);
    const response = new Response(result.body, result);
    response.headers.set("Access-Control-Allow-Origin", origin);
    response.headers.set("Vary", "Origin");
    return response;
  },
};
async function dispatch(req, env) {
  const url = new URL(req.url);
  if (req.method === "OPTIONS") return new Response(null, { headers });
  const secret = env.MAINTENANCE_KEY;
  if (secret == null) return reply({ error: "MAINTENANCE_KEY_MISSING" }, 503);
  // Match the settings form when a clipboard adds surrounding whitespace.
  const token = typeof secret === "string" ? secret.trim() : "";
  // The dashboard can provision the runtime secret after first deployment.
  // Fail closed before any job access, including the connection check.
  if (!/^[!-~]{32,256}$/.test(token))
    return reply({ error: "MAINTENANCE_KEY_INVALID" }, 503);
  // Dedicated read-only route. Never forward a viewer to a job results endpoint.
  if (url.pathname.startsWith("/watch/")) {
    if (
      req.method !== "GET" ||
      !/^\/watch\/[a-f0-9-]{36}$/.test(url.pathname) ||
      !req.headers.has("Authorization")
    )
      return reply({}, 403);
    const name = "/jobs/" + url.pathname.slice(7);
    return env.JOBS.get(env.JOBS.idFromName(name)).fetch(req);
  }
  if (req.headers.get("Authorization") !== "Bearer " + token)
    return reply({}, 401);
  if (url.pathname === "/check") return reply({ version: 1 });
  const route = url.pathname.match(
    /^(\/jobs\/[a-f0-9-]{36})(?:\/(status|share))?$/,
  );
  if (!route) return reply({}, 404);
  return env.JOBS.get(env.JOBS.idFromName(route[1])).fetch(req);
}
async function search(book, prefs) {
  const signal = AbortSignal.timeout(25000);
  const rows = await lookup(clean(book.isbn), book.title, book.author, signal, {
    ...prefs,
    appleMarket: book.appleMarket || prefs.appleMarket,
  });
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
    const url = new URL(req.url);
    const state = await s.get("state");
    const expired = !state || state.expires <= Date.now();
    if (url.pathname.startsWith("/watch/")) {
      if (
        expired ||
        req.method !== "GET" ||
        !state.viewer ||
        req.headers.get("Authorization") !== "Bearer " + state.viewer
      )
        return reply({}, 404);
      return reply(summary(state));
    }
    if (url.pathname.endsWith("/status"))
      return expired ? reply({}, 404) : reply(summary(state));
    if (url.pathname.endsWith("/share")) {
      if (!["PUT", "DELETE"].includes(req.method)) return reply({}, 405);
      return s.transaction(async (tx) => {
        const job = await tx.get("state");
        if (!job || job.expires <= Date.now()) return reply({}, 404);
        job.viewer = req.method === "PUT" ? crypto.randomUUID() : null;
        await tx.put("state", job);
        return reply({ viewer: job.viewer });
      });
    }
    if (req.method === "DELETE") {
      await s.deleteAlarm();
      await s.deleteAll();
      if (
        !expired &&
        state.viewer &&
        state.cursor === state.total &&
        url.searchParams.has("collected")
      ) {
        // A linked phone can still see the final counters. Drop every catalog result.
        const value = (k) =>
          Math.max(
            0,
            Math.min(state.total * 16, parseInt(url.searchParams.get(k)) || 0),
          );
        delete state.prefs;
        state.applied = { fields: value("fields"), covers: value("covers") };
        record(state, "collected");
        await s.put("state", state);
        await s.setAlarm(state.expires);
      }
      return reply({ deleted: true });
    }
    if (state?.applied) return reply({}, 404);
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
      const hasMasks =
        Array.isArray(input.masks) &&
        input.masks.length === input.books.length &&
        input.masks.every((n) => Number.isInteger(n) && n >= 0 && n <= 65535);
      const books = input.books.map((b, i) =>
        hasMasks ? { ...project(b), mask: input.masks[i] } : project(b),
      );
      if (books.some((b) => JSON.stringify(b).length > 3800))
        return reply({}, 413);
      const job = {
        hasMasks,
        cursor: 0,
        total: books.length,
        prefs: sources(input.prefs || {}),
        expires: Date.now() + ttl,
        retries: 0,
      };
      record(job, "start");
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
    return reply({
      results,
      done: state.cursor,
      total: state.total,
      stats: summary(state),
    });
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
        record(current, "retry");
        await tx.setAlarm(Date.now() + 30000 * current.retries);
      } else {
        await tx.put("r" + current.cursor, result);
        const book = batch[current.cursor % 25];
        current.cursor++;
        count(current, book, result);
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
