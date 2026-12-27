import { checkDraft, collectEvidence } from "./rag-evidence.js";
import { reuseVector } from "./vector-index.js";
import assert from "node:assert/strict";
assert.equal(checkDraft("NONE", 1), "");
assert.equal(checkDraft("text [3]", 2), "");
assert.equal(checkDraft("text", 2), "");
assert.equal(checkDraft("text [1]", 2, true), "");
assert.equal(checkDraft("تحليل [1] [2]", 2, true), "تحليل [1] [2]");
assert.equal(
  collectEvidence([{ b: {}, best: { field: "title" }, proofs: [] }]).length,
  0,
);
const map = new Map();
const table = { get: (key) => map.get(key), put: (r) => map.set(r.id, r) };
let runs = 0;
const compute = async () => {
  runs++;
  return new Float32Array(384).fill(1 / Math.sqrt(384));
};
for (const text of ["سؤال", "سؤال", "東京"])
  await reuseVector(text, compute, table);
assert.equal(runs, 2);
assert.equal(map.size, 2);
assert(!JSON.stringify([...map.values()]).includes("سؤال"));

import { inferSearch } from "./search-intent.js";
const catalog = [
  { title: "كيف تقرأ كتابًا؟", author: "Who", isbn: "9781234567890" },
];
for (const term of [
  "كيف تقرأ كتابا؟",
  "Who",
  "9781234567890",
  "ابن خلدون",
  "東京",
  "عبارة خاصة",
  "978-0-1234-1234-0",
])
  assert.equal(inferSearch(term, catalog, false), false, term);
for (const term of [
  "لخّص آثار ارتفاع الحرارة",
  "ما سبب ذوبان الجليد",
  "قارن بين المدارس الفكرية",
  "كيف كان المناخ؟",
  "ما هي كتب الفلك",
  "Compare these two novels",
  "résume les résultats",
  "¿Qué obras hay?",
  "Cómo funciona el clima",
  "为什么会下雨",
  "لماذا تراجع المطر سنة 2020؟",
])
  assert.equal(inferSearch(term, catalog, true), true, term);
assert.equal(inferSearch("A Tale of Two Cities", catalog, true), false);
