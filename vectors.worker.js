import mjs from "./node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs?url";
import { Tokenizer } from "@huggingface/tokenizers";
import { env, InferenceSession, Tensor } from "onnxruntime-web/wasm";
import wasm from "./node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm?url";
env.wasm.numThreads = 1;
env.wasm.wasmPaths = {
  mjs: new URL(mjs, self.location.href).href,
  wasm: new URL(wasm, self.location.href).href,
};
const base =
  "https://huggingface.co/Xenova/multilingual-e5-small/resolve/761b726dd34fb83930e26aab4e9ac3899aa1fa78/";
async function asset(name, digest) {
  const url = base + name;
  let cache;
  try {
    cache = await caches.open("riwaq-e5-v1");
  } catch {}
  const cached = await cache?.match(url).catch(() => null);
  const res =
    cached ||
    (await fetch(url, {
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-store",
      signal: AbortSignal.timeout(300000),
    }));
  if (!res.ok) throw Error("download");
  const bytes = await res.arrayBuffer();
  const hash = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
  if (hash !== digest) {
    await cache?.delete(url);
    throw Error("integrity");
  }
  if (!cached) await cache?.put(url, new Response(bytes)).catch(() => {});
  return bytes;
}
let tokenizer, model, queries;
const memo = new Map();
async function init() {
  const json = async (...args) =>
    JSON.parse(new TextDecoder().decode(await asset(...args)));
  tokenizer = new Tokenizer(
    await json(
      "tokenizer.json",
      "0b44a9d7b51c3c62626640cda0e2c2f70fdacdc25bbbd68038369d14ebdf4c39",
    ),
    await json(
      "tokenizer_config.json",
      "a1d6bc8734a6f635dc158508bef000f8e2e5a759c7d92f984b2c86e5ff53425b",
    ),
  );
  const data = await asset(
    "onnx/model_quantized.onnx",
    "f80102d3f2a1229f387d3c81909990d8945513e347b0eab049f7de3c6f98c193",
  );
  model = await InferenceSession.create(data, { executionProviders: ["wasm"] });
}
async function embed(input) {
  const ids = tokenizer.encode(input).ids;
  if (ids.length > 512) throw Error("size");
  const feeds = {};
  for (const name of model.inputNames) {
    const values =
      name === "input_ids"
        ? ids
        : ids.map(() => (name === "attention_mask" ? 1 : 0));
    feeds[name] = new Tensor("int64", BigInt64Array.from(values, BigInt), [
      1,
      ids.length,
    ]);
  }
  const result = await model.run(feeds);
  const { data, dims } = result.last_hidden_state;
  const v = new Float32Array(dims[2]);
  for (let i = 0; i < data.length; i++) v[i % v.length] += data[i];
  const length = Math.hypot(...v);
  if (!Number.isFinite(length) || !length) throw Error("embedding");
  return v.map((x) => x / length);
}
self.onmessage = async ({ data }) => {
  try {
    if (!model) await init();
    if (data.questions) {
      queries = [];
      for (const q of data.questions) queries.push(await embed("query: " + q));
      self.postMessage({ ready: true });
      return;
    }
    const scores = [];
    for (const text of data.texts) {
      let v = memo.get(text);
      if (!v) {
        v = await embed("passage: " + text);
        if (memo.size >= 10000) memo.delete(memo.keys().next().value);
        memo.set(text, v);
      }
      scores.push(queries.map((q) => q.reduce((s, x, i) => s + x * v[i], 0)));
    }
    self.postMessage({ scores });
  } catch {
    self.postMessage({ failed: true });
  }
};
