import { pipeline, env } from "@huggingface/transformers";
import wasm from "./node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url";
import mjs from "./node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url";
env.allowLocalModels = false;
env.backends.onnx.wasm.numThreads = 1;
env.backends.onnx.wasm.wasmPaths = {
  mjs: new URL(mjs, self.location.href).href,
  wasm: new URL(wasm, self.location.href).href,
};
const cache = new Map();
let encoder;
self.onmessage = async ({ data: { texts } }) => {
  try {
    encoder ||= await pipeline(
      "feature-extraction",
      "Xenova/paraphrase-multilingual-MiniLM-L12-v2",
      {
        device: "wasm",
        dtype: "q8",
        revision: "2c4055b12046f11709e9df2c122e59ffbdc2f900",
        progress_callback: (p) => {
          if (p.status === "progress" && p.total > 10000000)
            self.postMessage({ loading: Math.round(p.progress) });
        },
      },
    );
    const missing = [...new Set(texts)].filter((s) => !cache.has(s));
    for (let i = 0; i < missing.length; i += 8) {
      const part = missing.slice(i, i + 8);
      const result = await encoder(part, { pooling: "mean", normalize: true });
      const size = result.dims.at(-1);
      part.forEach((s, j) =>
        cache.set(s, result.data.slice(j * size, (j + 1) * size)),
      );
      self.postMessage({
        ready: Math.min(i + 8, missing.length),
        total: missing.length,
      });
    }
    self.postMessage({ vectors: texts.map((s) => cache.get(s)) });
  } catch {
    self.postMessage({ failed: true });
  }
};
