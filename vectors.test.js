import assert from "node:assert/strict";
import { chunks, passages, rank, vectorClient } from "./vectors.js";
const original = "أهلاً 東京 " + "𐐀📖語".repeat(300);
const slices = [...chunks(original, "page", 2, true)];
assert(slices.length > 2);
for (const [i, m] of slices.entries()) {
  assert.equal(m.text, original.slice(m.from, m.to));
  assert(m.text.isWellFormed());
  assert.equal(m.page, 2);
  assert(m.ocr);
  if (i) assert(m.from < slices[i - 1].to);
}
assert.equal(slices.at(-1).to, original.length);
assert.equal(
  [...passages({ title: "secret" }, { sections: ["a", "b"], ocr: [2] }, true)]
    .length,
  2,
);
const best = rank(
  new Map([
    ["one", [{ value: 0.96 }, { value: 0.69 }]],
    ["both", [{ value: 0.88 }, { value: 0.86 }]],
  ]),
);
assert.equal(best[0].b, "both");
assert.equal(best[0].best.value, 0.88);
const sent = [];
globalThis.Worker = class {
  postMessage(m) {
    sent.push(m);
    this.onmessage({
      data: m.questions
        ? { ready: true }
        : {
            scores: m.texts.map((text) =>
              text === "a" ? [0.88, 0.2] : [0.3, 0.9],
            ),
          },
    });
  }
  terminate() {}
};
const client = vectorClient();
const books = [{ title: "excluded", digital: { hash: "local" } }];
const result = await client.search(
  ["A", "B"],
  books,
  true,
  async () => ({ sections: ["a", "b"], ocr: [2] }),
  () => {},
  () => true,
);
assert.deepEqual(sent, [{ questions: ["A", "B"] }, { texts: ["a", "b"] }]);
assert.deepEqual(
  result.hits[0].proofs.map((p) => [p.page, p.ocr]),
  [
    [1, false],
    [2, true],
  ],
);
assert.equal(result.segments, 2);
client.stop();
console.log(
  "Passage offsets, scope, multi-topic ranking and OCR sources passed",
);
