import { defaultClientConditions, defineConfig } from "vite";
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";

// Bundle a small language menu, not every translation dictionary.
const locales = new URL("./locales/", import.meta.url);
const languages = Object.fromEntries(
  readdirSync(locales)
    .filter((file) => file.endsWith(".json"))
    .map((file) => {
      const { name, direction, stage, messages } = JSON.parse(
        readFileSync(new URL(file, locales), "utf8"),
      );
      return [
        file.slice(0, -5),
        {
          name,
          direction,
          stage,
          note: messages[
            "Machine-assisted translation. Missing text appears in English."
          ],
        },
      ];
    }),
);
const release = {
  version: JSON.parse(
    readFileSync(new URL("./package.json", import.meta.url), "utf8"),
  ).version,
  build: randomUUID().slice(0, 8),
  builtAt: new Date().toISOString(),
};
export default defineConfig({
  base: "./",
  // All three inference workers provide the same local CPU runtime.
  resolve: {
    conditions: [...defaultClientConditions, "onnxruntime-web-use-extern-wasm"],
  },
  define: {
    __RIWAQ_LANGUAGES__: JSON.stringify(languages),
    __RIWAQ_RELEASE__: JSON.stringify(release),
  },
  plugins: [
    {
      name: "riwaq-release",
      generateBundle() {
        this.emitFile({
          type: "asset",
          fileName: "release.json",
          source: JSON.stringify(release),
        });
      },
    },
  ],
  build: { rolldownOptions: { input: ["index.html", "watch.html"] } },
});
