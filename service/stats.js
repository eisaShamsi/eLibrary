import { catalogFields, additions, choose, blank } from "../metadata.js";

// Only missing-field flags cross the network, never the user's cover or notes.
const fields = [...catalogFields, "cover"];
export const missingMask = (book, only) =>
  fields.reduce(
    (mask, k, i) =>
      (!only || k === "cover") && blank(book[k]) ? mask | (1 << i) : mask,
    0,
  );

export function record(job, event, details = {}) {
  const time = Date.now();
  job.last = time;
  job.events = [
    { time, event, at: job.cursor, ...details },
    ...(job.events || []),
  ].slice(0, 30);
}
export function count(job, book, rows) {
  const match = rows && choose(book, rows);
  const mask = book.mask ?? missingMask(book, false);
  const found = additions(book, match);
  const n = fields.filter(
    (key, i) => key !== "cover" && mask & (1 << i) && found[key],
  ).length;
  const cover =
    !!(mask & (1 << catalogFields.length)) && rows?.some((d) => d.cover)
      ? 1
      : 0;
  job.covers = (job.covers || 0) + cover;
  job.fields = (job.fields || 0) + n;
  job.failed = (job.failed || 0) + (rows ? 0 : 1);
  record(job, rows ? "scan" : "failed", { fields: n, covers: cover });
  if (job.cursor === job.total) record(job, "done");
}
export function summary(job) {
  const {
    total,
    cursor: done,
    expires,
    retries,
    events = [],
    last,
    fields = 0,
    covers = 0,
    failed = 0,
    applied,
  } = job;
  const start = expires - 7 * 86400000;
  const eta =
    done === total
      ? 0
      : done && last && last > start
        ? Math.ceil((((last - start) / done) * (total - done)) / 1000)
        : null;
  return {
    total,
    done,
    expires,
    retries,
    events,
    last: last || start,
    fields,
    covers,
    failed,
    applied,
    start,
    eta,
    partial: !job.hasMasks,
    shared: !!job.viewer,
  };
}
