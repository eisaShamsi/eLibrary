import { parseAst } from "vite";
import fs from "node:fs";
const keys = new Set();
function visit(node) {
  if (!node || typeof node !== "object") return;
  if (node.type === "Literal" && typeof node.value === "string") {
    const [ar, en] = node.value.split("|");
    if (
      en &&
      /[\u0600-\u06ff]/.test(ar) &&
      /[a-z]/i.test(en) &&
      !/[<>]/.test(en)
    )
      keys.add(en);
  }
  for (const k of Object.values(node)) visit(k);
}
for (const file of fs
  .readdirSync(".")
  .filter((x) => x.endsWith(".js") && !x.includes("test") && x !== "smoke.js"))
  visit(parseAst(fs.readFileSync(file, "utf8")));
import assert from "node:assert/strict";
import { validPack, interfaceDigits } from "./translation-pack.js";
assert.equal(interfaceDigits("१२३ ٤٥٦ ۷۸۹ ۰"), "123 456 789 0");
assert.ok(
  !validPack({
    name: "sample",
    direction: "ltr",
    stage: "preview",
    messages: { test: "<bad>" },
  }),
);
keys.add("Finished");
const files = fs.readdirSync("locales").filter((f) => f.endsWith(".json"));
const required = { fr: "ltr", es: "ltr", hi: "ltr", ur: "rtl" };
for (const tag of Object.keys(required))
  assert.ok(files.includes(tag + ".json"));
const known = new Set(["ar", "en"]);
const report = [];
for (const file of files) {
  const code = file.slice(0, -5);
  assert.equal(Intl.getCanonicalLocales(code)[0], code);
  assert(!known.has(code));
  known.add(code);
  const data = fs.readFileSync("locales/" + file, "utf8");
  const pack = JSON.parse(data);
  // JSON.parse keeps only the last duplicate. Inspect the JSON syntax as well.
  function checkKeys(node) {
    if (node.type !== "ObjectExpression") return;
    const names = new Set();
    for (const prop of node.properties) {
      const key = prop.key.value;
      assert(!names.has(key), code + " duplicate " + key);
      names.add(key);
      checkKeys(prop.value);
    }
  }
  checkKeys(parseAst("(" + data + ")").body[0].expression);
  for (const [key, text] of Object.entries(pack.messages)) {
    const digits = (value) =>
      (interfaceDigits(value).match(/[0-9]+/g) || []).sort();
    assert.deepEqual(
      digits(text),
      digits(key),
      code + " number mismatch in " + key,
    );
  }
  assert.ok(validPack(pack), "Invalid translation pack " + code);
  if (required[code]) assert.equal(pack.direction, required[code]);
  const missing = [...keys].filter((k) => !Object.hasOwn(pack.messages, k));
  const additional = Object.keys(pack.messages).filter((k) => !keys.has(k));
  report.push({
    code,
    stage: pack.stage,
    direction: pack.direction,
    translated: keys.size - missing.length,
    missing,
    additional,
  });
  if (missing.length) {
    console.error(code, "missing", missing);
    process.exitCode = 1;
  }
}
if (process.argv.includes("--json"))
  console.log(JSON.stringify(report, null, 2));
else
  console.table(
    report.map(({ missing, additional, ...row }) => ({
      ...row,
      missing: missing.length,
      additional: additional.length,
    })),
  );
