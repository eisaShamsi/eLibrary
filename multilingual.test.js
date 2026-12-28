import assert from "node:assert/strict";
import { catalogKey, westernDigits } from "./script-search.js";
import { compileQuery } from "./query.js";
import { searchKey } from "./passages.js";
import { question, evidence } from "./semantic.js";
assert.equal(
  westernDigits("০১২৩৪৫৬৭৮৯ ๓๕ ௧௯ ൧൨ ７８"),
  "0123456789 35 19 12 78",
);
for (const [original, input] of [
  ["کتاب‌های ۱۲۳", "كتابهاي 123"],
  ["বাংলা ১২৩", "বাংলা 123"],
  ["カナ", "かな"],
  ["Łódź", "lodz"],
  ["Straße", "strasse"],
  ["שָׁלוֹם", "שלום"],
]) {
  assert.equal(catalogKey(original), catalogKey(input));
  const page = "📚 " + original + " !";
  const match = compileQuery(input, true, false, false);
  assert.ok(match.possible(searchKey(page)), original);
  const [hit] = match(page);
  assert.equal(page.slice(hit.from, hit.to), original);
  assert.equal([...compileQuery(input, false, false, false)(page)].length, 0);
}
assert.notEqual(catalogKey("কি"), catalogKey("কী"));
for (const input of [
  "کدام کتاب درباره تاریخ است؟",
  "ইতিহাস",
  "歴史",
  "Geschichte",
]) {
  const result = evidence(question(input));
  result.scan("World history", "title", 5);
  assert.equal(result.result().coverage, 1, input);
}
import { inferSearch } from "./search-intent.js";
for (const text of ["کدام کتاب", "কোন বই", "vì sao"]) {
  assert.equal(inferSearch(text, [], true), true);
  assert.equal(inferSearch(text, [{ title: text }], true), false);
}
