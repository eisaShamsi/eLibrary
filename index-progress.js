import Dexie from "dexie";

// Keep incomplete text outside the searchable index and the sync databases.
const scratch = new Dexie("riwaq-index-progress");
scratch.version(1).stores({ parts: "[hash+start],hash" });
export const discardProgress = (hash) =>
  scratch.parts.where("hash").equals(hash).delete();
export const clearProgress = () => scratch.parts.clear();
export async function reserve(chars) {
  const space = await navigator.storage?.estimate?.().catch(() => null);
  if (space?.quota && space.quota - space.usage < 16 * 1024 ** 2 + 5 * chars)
    throw new DOMException("Reserve storage", "QuotaExceededError");
}
export async function resumePages(d, langs, total, sections, ocr, append) {
  const hash = d.hash;
  const key = JSON.stringify([1, d.bytes, total, langs]);
  const parts = await scratch.parts.where("hash").equals(hash).sortBy("start");
  if (
    parts.some(
      (part, i) =>
        part.key !== key ||
        part.start !==
          (i ? parts[i - 1].start + parts[i - 1].texts.length : 0) ||
        part.start + part.texts.length > total,
    )
  ) {
    await discardProgress(hash);
  } else {
    for (const part of parts) {
      for (const text of part.texts) append(text);
      ocr.push(...part.ocr);
    }
  }
  let start = sections.length;
  return async function flush() {
    if (start === sections.length) return;
    const texts = sections.slice(start);
    await reserve(texts.reduce((n, x) => n + x.length, 0));
    await scratch.parts.put({
      hash,
      start,
      key,
      texts,
      ocr: ocr.filter((n) => n > start),
    });
    start = sections.length;
  };
}
