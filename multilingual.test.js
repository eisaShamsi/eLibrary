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

const planning = question("ما الكتب التي تتناول التخطيط الوطني الاستراتيجي؟");
for (const text of [
  "国家战略规划",
  "國家戰略規劃",
  "برنامه‌ریزی راهبردی ملی",
  "জাতীয় কৌশলগত পরিকল্পনা",
  "Nationale strategische Planung",
  "National strategic planning",
]) {
  for (const [topic, original] of [
    [planning, text],
    [question(text), "التخطيط الوطني الاستراتيجي"],
  ]) {
    const probe = evidence(topic);
    probe.scan("📚 " + original, "page", 9, 12, true);
    const hit = probe.result();
    assert.equal(hit.support.coverage, 3, text);
    assert.equal(hit.support.page, 12);
    assert.equal(
      hit.support.text.slice(hit.support.from, hit.support.end),
      original,
    );
  }
}
assert.equal(question("التخطيط planning").keys.length, 1);
assert.equal(question("التخطيط planning", false).keys.length, 2);
assert.equal(question("国家战略规划", false).keys.length, 1);
