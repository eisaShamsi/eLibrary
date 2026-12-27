import { defineConfig } from "vite";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

const release = {
  version: JSON.parse(
    readFileSync(new URL("./package.json", import.meta.url), "utf8"),
  ).version,
  build: randomUUID().slice(0, 8),
  builtAt: new Date().toISOString(),
};
export default defineConfig({
  base: "./",
  define: { __RIWAQ_RELEASE__: JSON.stringify(release) },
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
