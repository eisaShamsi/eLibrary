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
for (const code of ["fr", "es"]) {
  const pack = JSON.parse(fs.readFileSync("locales/" + code + ".json", "utf8"));
  for (const key of keys)
    assert.ok(
      Object.hasOwn(pack.messages, key) && pack.messages[key].trim(),
      code + " missing " + key,
    );
}
console.log(
  "French and Spanish coverage checked for",
  keys.size,
  "static bilingual labels",
);
