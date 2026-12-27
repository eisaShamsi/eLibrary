export function* chunks(text, field, page = 0, ocr = false) {
  if (!text) return;
  text = String(text);
  for (let from = 0; from < text.length;) {
    let to = Math.min(from + 330, text.length);
    if (to < text.length) {
      const space = text.lastIndexOf(" ", to);
      if (space > from + 220) to = space;
      if (/[\uD800-\uDBFF]/.test(text[to - 1])) to--;
    }
    const slice = text.slice(from, to);
    if (slice.trim()) yield { field, page, ocr, from, to, text: slice };
    if (to === text.length) break;
    from = to - 44;
    if (/[\uDC00-\uDFFF]/.test(text[from])) from--;
  }
}
export function* passages(b, row, onlyPages) {
  if (!onlyPages)
    for (const field of [
      "title",
      "work",
      "series",
      "contents",
      "notes",
      "author",
      "translator",
      "contributors",
    ])
      yield* chunks(b[field], field);
  const ocr = new Set(row?.ocr);
  for (const [i, text] of (row?.sections || []).entries())
    yield* chunks(text, "page", i + 1, ocr.has(i + 1));
}
export function vectorClient() {
  let worker, rejectPending;
  function stop() {
    worker?.terminate();
    worker = null;
    rejectPending?.(Error("cancelled"));
    rejectPending = null;
  }
  function send(message) {
    return new Promise((resolve, reject) => {
      worker ||= new Worker(new URL("./vectors.worker.js", import.meta.url), {
        type: "module",
      });
      rejectPending = reject;
      worker.onmessage = ({ data }) => {
        rejectPending = null;
        if (data.failed) reject(Error("model"));
        else resolve(data);
      };
      worker.onerror = () => reject(Error("worker"));
      worker.postMessage(message);
    });
  }
  async function search(
    questions,
    books,
    onlyPages,
    cached,
    progress,
    active,
    finishEarly = () => false,
    persist = false,
  ) {
    const results = new Map(),
      indexedBooks = new Set(),
      supporting = new Map();
    let batch = [],
      indexed = 0,
      segments = 0;
    let unavailable = false;
    await send(persist ? { questions, persist } : { questions });
    async function score() {
      const response = await send({ texts: batch.map((p) => p.m.text) });
      const { scores } = response;
      unavailable ||= response.unavailable;
      scores.forEach((values, j) => {
        const { b, m } = batch[j];
        if (!results.has(b)) results.set(b, []);
        const best = results.get(b);
        values.forEach((value, i) => {
          if (
            (m.page || m.field === "contents" || m.field === "notes") &&
            value > (supporting.get(b)?.value ?? -Infinity)
          )
            supporting.set(b, { ...m, value, vector: true });
          if (!best[i] || value > best[i].value)
            best[i] = { ...m, key: questions[i], value, vector: true };
        });
      });
      segments += batch.length;
      batch = [];
    }
    records: for (const [i, b] of books.entries()) {
      const row = b.digital?.hash && (await cached(b.digital));
      if (!active()) throw Error("cancelled");
      if (row?.sections?.length) {
        indexed++;
        indexedBooks.add(b);
      }
      for (const m of passages(b, row, onlyPages)) {
        batch.push({ b, m });
        if (batch.length === 8) {
          await score();
          if (!active()) throw Error("cancelled");
          progress(i, segments);
          if (finishEarly()) break records;
        }
      }
    }
    if (batch.length) await score();
    const hits = rank(results);
    for (const h of hits) {
      h.indexedText = indexedBooks.has(h.b);
      const m = supporting.get(h.b);
      if (m && m.value >= h.score - 0.02) h.support = m;
    }
    return { hits, indexed, segments, unavailable };
  }
  return { search, stop };
}

export function rank(results) {
  const hits = Array.from(results, ([b, proofs]) => {
    const mean = proofs.reduce((s, p) => s + p.value, 0) / proofs.length;
    const low = Math.min(...proofs.map((p) => p.value));
    return {
      b,
      proofs,
      best: proofs.reduce((a, p) => (p.value > a.value ? p : a)),
      score: (mean + low) / 2,
    };
  });
  hits.sort((a, b) => b.score - a.score);
  return hits;
}
