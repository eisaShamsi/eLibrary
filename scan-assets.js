import { models } from "./ocr-languages.js";
import { copyFileSync, mkdirSync } from "node:fs";
mkdirSync("public/scan", { recursive: true });
for (const [src, name] of Object.entries({
  "zxing-wasm/dist/reader/zxing_reader.wasm": "zxing_reader.wasm",
  "tesseract.js/dist/worker.min.js": "worker.min.js",
  "tesseract.js-core/tesseract-core-lstm.wasm.js":
    "tesseract-core-lstm.wasm.js",
  "tesseract.js/LICENSE.md": "tesseract.txt",
  "tesseract.js-core/LICENSE": "core.txt",
  "tesseract.js/dist/worker.min.js.LICENSE.txt": "worker.min.js.LICENSE.txt",
  "zxing-wasm/LICENSE": "zxing.txt",
  ...Object.fromEntries(
    Object.keys(models).map((k) => [
      `@tesseract.js-data/${k}/4.0.0_best_int/${k}.traineddata.gz`,
      k + ".traineddata.gz",
    ]),
  ),
}))
  copyFileSync("node_modules/" + src, "public/scan/" + name);
