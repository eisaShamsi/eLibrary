import {
  clean,
  lookup,
  choose,
  identity,
  eligible,
  additions,
  editionDetails,
} from "./metadata.js";
import { hasCover, suggestions, safeCover, failedLinks } from "./covers.js";
import { mergeImages, webImages } from "./web-covers.js";
import { stamp } from "./revision.js";
const marketFor = (book, prefs) =>
  (book.digital?.platform === "apple" && book.digital.market) ||
  prefs.appleMarket;
export const fingerprint = (b, prefs, round = "") =>
  JSON.stringify([
    2,
    ...(round ? [round] : []),
    prefs.arabic,
    prefs.archive,
    prefs.google,
    identity(b),
    ...(prefs.appleBooks ? [marketFor(b, prefs)] : []),
    ...(prefs.appleBooks || !prefs.shamela
      ? [prefs.appleBooks, prefs.shamela]
      : []),
  ]);

export const coverFingerprint = (book, prefs, round) =>
  JSON.stringify([fingerprint(book, prefs, round), hasCover(book)]);
export function inQueue(b, { only, prefs, round }) {
  return only
    ? !hasCover(b) && b.coverChecked !== coverFingerprint(b, prefs, round)
    : eligible(b) && b.checkedBook !== fingerprint(b, prefs, round);
}
export const exclusive = (fn, signal) =>
  navigator.locks
    ? navigator.locks.request("eLibrary.scan", { signal }, fn)
    : fn();
// Foreground and service worker commit the same checkpoints. Interrupted
// metadata saves deliberately leave the remaining cover / ISBN lookup pending.
export async function processBook(
  db,
  book,
  job,
  stop,
  image,
  onFacts,
  background = false,
  cloudResults,
) {
  async function commit(patch, finish) {
    return db.transaction(
      "rw",
      db.copies,
      db.cloud,
      db.table("journal"),
      async () => {
        const current = await db.copies.get(book.id);
        if (
          stop.aborted ||
          !current ||
          current.rev !== book.rev ||
          current.syncId !== book.syncId ||
          (current.libraryId || 1) !== job.library ||
          identity(current) !== identity(book)
        )
          return;
        if (
          background &&
          (await db.cloud.get("maintenance"))?.token !== job.token
        )
          return;
        const previous = { ...current };
        const changes = additions(current, patch);
        if (
          patch.cover &&
          !hasCover(current) &&
          !current.protectedFields?.includes("cover")
        ) {
          changes.cover = patch.cover;
          current.coverUpdatedAt = Date.now();
          failedLinks.delete(patch.cover);
        }
        for (const k of current.protectedFields || []) delete changes[k];
        const fields = Object.keys(changes);
        if (fields.length) {
          Object.assign(current, stamp({ ...current, ...changes }, current));
          const time = Date.now();
          current.origins = { ...current.origins };
          for (const k of fields) {
            const provider =
              k === "cover"
                ? coverProvider
                : results.find(
                    (d) => d[k] && String(d[k]).trim() === changes[k],
                  )?.provider ||
                  match?.provider ||
                  "Open Library";
            current.origins[k] = {
              time,
              provider,
              level: match?.review ? "review" : hadNumber ? "high" : "medium",
            };
          }
          await db.table("journal").add({
            copy: current.syncId,
            before: previous,
            after: current.rev,
            time,
            kind: "auto",
            keys: fields,
          });
          current.autoUpdated = true;
          current.enrichedFields = [
            ...new Set([...(current.enrichedFields || []), ...fields]),
          ];
        }
        finish?.(current);
        if (stop.aborted) return;
        await db.copies.put(current);
        return current;
      },
    );
  }
  const request = new AbortController();
  const cancel = () => request.abort();
  stop.addEventListener("abort", cancel, { once: true });
  const timeout = setTimeout(cancel, 22000);
  const signal = request.signal;
  let results,
    match,
    coverProvider,
    patch,
    review,
    options = [],
    failed = false;
  const { only, prefs, round } = job;
  const missing = !hasCover(book);
  const hadNumber = !!clean(book.isbn);

  try {
    let unavailable = false;
    results =
      cloudResults ??
      (await lookup(clean(book.isbn), book.title, book.author, signal, {
        ...prefs,
        appleMarket: marketFor(book, prefs),
      }).catch(() => {
        unavailable = true;
        return [];
      }));
    signal.throwIfAborted();
    match = choose(book, results);
    if (match?.key && !match.review && (!only || !match.cover)) {
      const full = await editionDetails(match, book, signal).catch(() => match);
      match = choose(book, [full]);
    }
    review = results.length > 0 && (!match || match.review === true);
    patch = only ? {} : additions(book, match);
    delete patch.cover;
    signal.throwIfAborted();
    if (Object.keys(patch).length) {
      const saved = await commit(patch);
      if (!saved) return;
      Object.assign(book, saved);
      onFacts(saved);
    }
    if (stop.aborted) return;
    patch = {};
    const extra = missing
      ? await webImages(book, signal, { bulk: true }).catch(() => [])
      : [];
    if (unavailable && !extra.length) throw Error("Unavailable");
    if (missing) {
      options = suggestions(book, results);
      if (only) review = false;
      const urls = [...new Set([match?.cover, ...(match?.covers || [])])]
        .filter(safeCover)
        .slice(0, 3);
      if (urls.length) {
        const values = await Promise.all(urls.map((url) => image(url, signal)));
        const valid =
          values.find((value) => value.startsWith("data:")) ||
          values.find(Boolean);
        if (valid) {
          const used = urls[values.indexOf(valid)];
          coverProvider =
            results.find((d) => d.cover === used)?.provider ||
            match?.provider ||
            "Open Library";
          patch.cover = valid;
          if (!review) options = [];
        } else failed = true;
      }
      const previous = (book.coverOptions || []).filter((x) => x.site != null);
      options = mergeImages(options, extra.length ? extra : previous);
      if (options.length || failed) review = true;
    }
    signal.throwIfAborted();

    return await commit(patch, (current) => {
      if (missing) {
        current.coverFailed = failed;
        current.coverOptions = options;
      }
      if (background && failed) current.retryCoverInPage = true;
      else delete current.retryCoverInPage;
      if (only) current.coverChecked = coverFingerprint(current, prefs, round);
      else if (!hadNumber && clean(current.isbn) && eligible(current))
        delete current.checkedBook;
      else current.checkedBook = fingerprint(current, prefs, round);
      current.needsReview = review;
    });
  } finally {
    clearTimeout(timeout);
    stop.removeEventListener("abort", cancel);
  }
}
