// Keep quotations and page offsets in the original script. Never cite an
// inferred page for a catalog entry or a personal note.
export function collectEvidence(hits, limit = 5) {
  const sources = [];
  const seen = new Set();
  for (const h of hits) {
    const m =
      h.support ||
      [h.best, ...h.proofs].find(
        (p) => p.page || p.field === "notes" || p.field === "contents",
      );
    if (!m) continue;
    const start = m.vector ? 0 : Math.max(0, m.from - 125);
    const end = m.vector ? m.text.length : Math.min(m.text.length, start + 330);
    const text = m.text.slice(start, end).trim();
    if (!text || seen.has(text)) continue;
    seen.add(text);
    sources.push({ b: h.b, best: m, text });
    if (sources.length === limit) break;
  }
  return sources;
}
export function checkDraft(raw, n, compare = false) {
  if (!raw || /^(?:NONE|N\/A)\b/i.test(raw.trim())) return "";
  const refs = [...raw.matchAll(/\[([0-9]+)\]/g)].map((m) => Number(m[1]));
  if (
    !refs.length ||
    refs.some((i) => i < 1 || i > n) ||
    (compare && new Set(refs).size < 2)
  )
    return "";
  // Discard unfinished trailing generation.
  const end = raw.lastIndexOf("]") + 1;
  if (raw.slice(end).trim().length > 2 && !/[.。!?؟]$/.test(raw.trim()))
    return "";
  return raw.trim();
}
