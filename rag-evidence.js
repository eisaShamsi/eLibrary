import { question, evidence } from "./semantic.js";
// Keep quotations and page offsets in the original script. Never cite an
// inferred page for a catalog entry or a personal note.
export function collectEvidence(hits, limit = 5) {
  const sources = [],
    candidates = [];
  const seen = new Set();
  for (const h of hits) {
    const m =
      h.support ||
      [h.best, ...h.proofs].find(
        (p) => p.page || p.field === "notes" || p.field === "contents",
      );
    if (!m) continue;
    const start = m.vector
      ? 0
      : Math.max(0, m.from - 125, (m.end || m.to || 0) - 330);
    const end = m.vector ? m.text.length : Math.min(m.text.length, start + 330);
    const text = m.text.slice(start, end).trim();
    if (!text || seen.has(text)) continue;
    seen.add(text);
    candidates.push({ b: h.b, best: m, text });
  }
  // Give the second subject of a comparison a place even if the first
  // subject dominates the catalog. Preserve vector ordering for equal gains.
  const covered = new Set();
  while (candidates.length && sources.length < limit) {
    let best = 0,
      score = -1;
    candidates.forEach(({ best: m }, i) => {
      const gain = (m.concepts || []).filter((k) => !covered.has(k)).length;
      const value = gain * 100000 + (m.rank || 0);
      if (value > score) {
        score = value;
        best = i;
      }
    });
    const [next] = candidates.splice(best, 1);
    sources.push(next);
    for (const k of next.best.concepts || []) covered.add(k);
  }
  return sources;
}
// The model is asked for one sentence. Reject extra claims and check each
// cited passage for a shared concept, plus exact numbers across the citations.
export function checkDraft(raw, sources, compare = false) {
  const n = sources.length;
  if (!raw || /^(?:NONE|N\/A)\b/i.test(raw.trim())) return "";
  const refs = [...raw.matchAll(/\[([0-9]+)\]/g)].map((m) => Number(m[1]));
  if (
    !refs.length ||
    refs.some((i) => i < 1 || i > n) ||
    (compare && new Set(refs).size < 2)
  )
    return "";
  const cited = [...new Set(refs)].map((i) => sources[i - 1]);
  if (compare && new Set(cited.map((s) => s.b)).size < 2) return "";
  const claim = raw.replace(/\[\d+\]/g, " ").trim();
  if (
    /[\[\]]/.test(claim) ||
    !/\p{L}/u.test(claim) ||
    /[。!?؟]|[.](?!\d)/u.test(claim.replace(/[.。!?؟]+$/u, "")) ||
    !/\]\s*[.。!?؟]?$/u.test(raw.trim())
  )
    return "";
  const numbers = (text) =>
    text
      .normalize("NFKC")
      .replace(/[٠-٩۰-۹]/g, (c) => String(c.charCodeAt(0) % 16))
      .replace(/٫/g, ".")
      .match(/[+-]?\p{N}+(?:[.,]\p{N}+)*(?:[%٪])?/gu) || [];
  const allowed = new Set(cited.flatMap((s) => numbers(s.text)));
  if (numbers(claim).some((k) => !allowed.has(k))) return "";
  const q = question(claim);
  const supported = new Set();
  for (const s of cited) {
    const match = evidence(q);
    match.scan(s.text, "page", 9, 1);
    const hit = match.result();
    if (!hit) return "";
    for (const p of hit.proofs) supported.add(p.key);
  }
  if (supported.size < Math.ceil(q.keys.length * 0.5)) return "";
  return raw.trim();
}
