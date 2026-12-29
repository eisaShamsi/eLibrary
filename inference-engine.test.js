import assert from "node:assert/strict";
import { collect, infer, parallels } from "./inference.js";
const s = {};
const entries = ["a", "b"].map((ref, i) => ({
  s,
  card: {
    ref,
    position: i + 1,
    quote: "Maritime trade improved sales.",
    locator: "17",
  },
  book: { author: "Noor", digital: { hash: ref } },
}));
const run = () =>
  collect(
    entries,
    "التجارة البحرية",
    async () => ({
      sections: ["No match", "Maritime trade improved sales."],
      ocr: [2],
    }),
    () => true,
    () => {},
  );
const { rows, indexed } = await run();
assert.equal(indexed, 2);
assert.equal(rows.length, 4);
assert.ok(rows.some((r) => r.indexed && r.page === 2 && r.ocr));
const cards = new Set(entries.map((e) => e.card));
assert.equal(infer(rows, cards).accepted.length, 2);
assert.equal(infer(rows, cards).clash, false);
entries[1].book.author = "Ali";
assert.equal(infer(rows, cards).clash, true);
entries[1].s = {};
assert.equal(infer(rows, cards).clash, false);
entries[1].s = s;
entries[1].card.position = 1;
assert.equal(infer(rows, cards).agree, true);
assert.equal(infer(rows, new Set()).accepted.length, 0);
entries[1].card.hash = "changed";
assert.equal((await run()).rows.length, 3);
assert.equal(
  await collect(
    entries,
    "trade",
    () => {
      throw Error();
    },
    () => false,
    () => {},
  ),
  undefined,
);
const pair = entries.map((e, i) => ({
  e,
  text: i ? "Trade does not improve sales." : "Trade does improve sales.",
}));
assert.equal(parallels(pair)[0].opposite, true);
assert.equal(parallels([pair[0], pair[0]]).length, 0);
console.log(
  "Bilingual passages, OCR locations, evidence boundaries and divergent claims passed",
);
