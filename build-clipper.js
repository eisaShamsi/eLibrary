import { zipSync, strToU8 } from "fflate";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
const labels = {
  ar: ["إضافة إلى مكتبتي", "غير متاح", "rtl"],
  en: ["Add to library", "Unavailable", "ltr"],
};
for (const file of readdirSync("locales").filter((f) => f.endsWith(".json"))) {
  const { messages: m, direction } = JSON.parse(
    readFileSync("locales/" + file, "utf8"),
  );
  const key = file.slice(0, -5).toLowerCase();
  labels[key] = [m["Add to library"], m.Unavailable, direction];
}
labels.zh = labels["zh-hans"];
labels["zh-tw"] = labels["zh-hant"];
labels.pt = labels["pt-pt"];
const files = { "labels.json": strToU8(JSON.stringify(labels)) };
for (const name of ["manifest.json", "popup.js", "popup.html", "worker.js"])
  files[name] = readFileSync("clipper/" + name);
writeFileSync("dist/riwaq-clipper.zip", zipSync(files));
