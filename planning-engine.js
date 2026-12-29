import { question, evidence, contextTerms } from "./semantic.js";
import { catalogKey } from "./script-search.js";
const intro =
  /مدخل|مقدمه|مقدمة|مبادئ|اساسيات|introduct|introduc[cç]|basic|primer|grundlag|einfuhrung|مباني|入門|入门|基础|기초|введение|परिचय|ভূমিকা|giris|giriş|pengantar|เบื้องต้น|nhap mon|pengenalan|مقدمہ|அறிமுகம்|ആമുഖം|מבוא|wprowadzenie|utangulizi|inleiding|pambungad/iu;
const deeper =
  /متقدم|تخصص|تحليل|دراسه|دراسة|advanced|case stud|analysis|analys|analisis|avanc|fortgeschritten|پيشرفته|研究|高级|進階|고급|исследован|zaawans|उन्नत|উন্নত|kajian|nghien cuu|ileri|تحقیق|ขั้นสูง|מחקר|மேம்பட்ட|ഗവേഷണം|utafiti|gevorderd|pananaliksik/iu;
function tier(b) {
  const title = catalogKey(b.title);
  return intro.test(title) ? 0 : deeper.test(title) ? 2 : 1;
}
export async function propose(topic, books, read, alive, tick) {
  const q = question(topic),
    hits = [],
    covered = new Set(),
    context = contextTerms(q);
  let indexed = 0,
    n = 0,
    time = performance.now();
  async function pause() {
    await new Promise((r) => setTimeout(r, 0));
    tick(n);
    time = performance.now();
  }
  for (const b of books.values()) {
    if (performance.now() - time > 35) await pause();
    if (!alive()) return;
    n++;
    const m = evidence(q);
    for (const [field, weight] of Object.entries({
      title: 10,
      series: 6,
      author: 5,
      contents: 8,
    }))
      m.scan(b[field], field, weight);
    const file = b.digital?.hash && (await read(b.digital));
    if (file?.sections?.length) {
      indexed++;
      const ocr = new Set(file.ocr);
      for (const [i, text] of file.sections.entries()) {
        if (performance.now() - time > 35) await pause();
        if (!alive()) return;
        m.scan(text, "page", 10, i + 1, ocr.has(i + 1));
      }
    }
    const hit = m.result();
    context.observe(b, !!hit);
    if (!hit) continue;
    for (const p of hit.proofs) covered.add(p.key);
    const proof = hit.support || hit.best;
    const from = Math.max(0, proof.from - 75);
    hits.push({
      b,
      stage: tier(b),
      coverage: hit.coverage,
      score: hit.score,
      field: proof.field,
      page: proof.page,
      ocr: proof.ocr,
      snippet: proof.text.slice(from, (proof.end || proof.to) + 110),
      keys: hit.proofs.map((p) => p.key),
    });
  }
  hits.sort(
    (a, b) => a.stage - b.stage || b.coverage - a.coverage || b.score - a.score,
  );
  return {
    hits,
    indexed,
    keys: q.keys,
    missing: q.keys.filter((k) => !covered.has(k)),
    related: context.top(),
  };
}

export function complements(docs, books) {
  const isbn = (x) =>
    String(x || "")
      .replace(/[^0-9X]/gi, "")
      .toUpperCase();
  const owned = new Set(),
    titles = new Set();
  for (const b of books.values()) {
    titles.add(catalogKey(b.title));
    if (isbn(b.isbn)) owned.add(isbn(b.isbn));
  }
  const suggestions = [];
  for (const d of docs) {
    if (
      !/^\/works\/OL[0-9]+W$/.test(d?.key) ||
      typeof d.title !== "string" ||
      !d.title.trim() ||
      titles.has(catalogKey(d.title))
    )
      continue;
    if (Array.isArray(d.isbn) && d.isbn.some((n) => owned.has(isbn(n))))
      continue;
    titles.add(catalogKey(d.title));
    suggestions.push(d);
    if (suggestions.length === 5) break;
  }
  return suggestions;
}
