import { checkDraft, collectEvidence } from "./rag-evidence.js";
import { reuseVector } from "./vector-index.js";
import assert from "node:assert/strict";
const refs = [
  { b: {}, text: "تحليل المناخ text" },
  { b: {}, text: "تحليل الماء text" },
];
assert.equal(checkDraft("NONE", refs), "");
assert.equal(checkDraft("text [3]", refs), "");
assert.equal(checkDraft("text", refs), "");
assert.equal(checkDraft("text [1]", refs, true), "");
assert.equal(checkDraft("تحليل [1] [2]", refs, true), "تحليل [1] [2]");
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
import { researchMode } from "./search-intent.js";
import { question, evidence } from "./semantic.js";
for (const input of [
  "من فضلك قارن بين المناخ والمياه",
  "How do I compare climate and water?",
  "différence entre eau et glace",
  "diferencias entre hielo y agua",
  "比較",
])
  assert.equal(researchMode(input), "compare", input);
for (const input of [
  "من فضلك لخّص الكتاب",
  "a short summary",
  "résumer le livre",
  "resumen del libro",
  "要約",
])
  assert.equal(researchMode(input), "summary", input);
const plan = question("من فضلك قارن بين المناخ والمياه");
assert.deepEqual(plan.keys, ["مناخ", "مياه"]);
const pages = evidence(plan);
pages.scan("المناخ", "page", 9, 1);
pages.scan("مياه", "page", 9, 2);
pages.scan("climate " + "x ".repeat(134) + "water", "page", 9, 3, true);
const [excerpt] = collectEvidence([{ ...pages.result(), b: {} }]);
assert.equal(excerpt.best.page, 3);
assert(
  excerpt.best.ocr &&
    excerpt.text.includes("climate") &&
    excerpt.text.includes("water"),
);
for (const bad of [
  "تحليل سنة ١٩٨٠ [1]",
  "تحليل [1]. ادعاء مختلف [2]",
  "النجوم البعيدة [1]",
  "تحليل [1] [x]",
  "تحليل [1] [2] ثم ادعاء.",
])
  assert.equal(checkDraft(bad, refs), "", bad);
assert.equal(checkDraft("تحليل [1] [2]", [refs[0], refs[0]], true), "");
assert(
  checkDraft("تحليل المناخ سنة 2020. [1]", [{ text: "تحليل المناخ سنة ٢٠٢٠" }]),
);
const many = [
  "climate a",
  "climate b",
  "climate c",
  "climate d",
  "climate e",
  "water",
].map((text) => {
  const e = evidence(plan);
  e.scan(text, "notes", 2);
  return { ...e.result(), b: {} };
});
assert(
  collectEvidence(many)
    .slice(0, 2)
    .some((s) => s.text === "water"),
);
assert.equal(
  checkDraft("تحليل الماء [1] [2]", [refs[0], { text: "النجوم" }], true),
  "",
);

import { followUp, evidenceReview } from "./dialogue.js";
import { reportWord } from "./formats.js";
import { unzipSync, strFromU8 } from "fflate";
const ask =
  "احصر لي الكتب والمراجع التي تناقش موضوع التخطيط الوطني الاستراتيجي";
const topic = question(ask);
assert.deepEqual(topic.keys, ["تخطيط", "وطني", "استراتيجي"]);
assert(inferSearch(ask, [], true));
for (const title of [
  "National Strategic Planning",
  "التخطيط الوطني الاستراتيجي",
  "Planificación estratégica nacional",
  "Planification stratégique nationale",
]) {
  const find = evidence(topic);
  find.scan(title, "title", 8);
  assert.equal(find.result().coverage, 3, title);
}
const prior = { topic: ask, ids: [3, 1, 4], selected: [4, 1] };
for (const text of [
  "قارن بين أول كتابين",
  "Compare the first two",
  "Compare les deux premiers",
  "Compara los dos primeros",
])
  assert.deepEqual(followUp(text, prior).ids, [3, 1]);
assert.equal(followUp("لخصها", prior).mode, "summary");
assert.deepEqual(followUp("قارن بين الكتب المحددة", prior).ids, [4, 1]);
assert.equal(followUp("وماذا عن الشارقة؟", prior).extra, "الشارقة");
assert(!followUp("لخص تاريخ الأندلس", prior));
assert(!followUp("قارن بين أول كتابين", null));
const excerpts = ["بلغ النمو الوطني 15%", "بلغ النمو الوطني 20%"].map(
  (text) => ({ text, b: {} }),
);
assert(evidenceReview(excerpts)[0].flag);
assert.equal(evidenceReview([excerpts[0], excerpts[0]]).length, 0);
const word = strFromU8(
  unzipSync(reportWord([ask, "<script>"]))["word/document.xml"],
);
assert(
  word.includes(ask) &&
    word.includes("w:bidi") &&
    word.includes("&lt;script&gt;"),
);
