import { build } from "vite";
import { copyFileSync, readdirSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";

// Older offline clients cache "/" and "/index.html" even with a new query string.
// Use a distinct entry point for users upgrading from those clients.
copyFileSync("dist/index.html", "dist/import.html");
copyFileSync("dist/index.html", "dist/covers.html");
copyFileSync("dist/index.html", "dist/library.html");
// Cache the local ONNX runtime on first use, without adding it to every install.
const runtimes = readdirSync("dist/assets")
  .filter((file) => file.startsWith("ort-wasm-") && file.endsWith(".wasm"))
  .map((file) => "assets/" + file);
const files = [
  "logo.svg",
  "riwaq-180.png",
  "riwaq-192.png",
  "riwaq-512.png",
  // The OCR worker downloads and caches additional languages on first use.
  ...readdirSync("dist/scan")
    .filter(
      (name) => !name.endsWith(".traineddata.gz") || /^(ara|eng)\./.test(name),
    )
    .map((file) => "scan/" + file),
  "shelf.svg",
  "manifest.webmanifest",
  ...readdirSync("dist/assets")
    .filter((file) => !file.endsWith(".wasm"))
    .map((file) => "assets/" + file),
];
const bundle = await build({
  configFile: false,
  logLevel: "error",
  build: {
    write: false,
    lib: {
      entry: "maintenance-worker.js",
      formats: ["iife"],
      name: "ELibraryMaintenance",
    },
    minify: true,
  },
});
const worker = [bundle].flat()[0].output.find((x) => x.isEntry).code;
writeFileSync(
  "dist/sw.js",
  `
const version='elibrary-${randomUUID()}'
const pathFor = file => new URL(file,self.registration.scope).pathname
const documents = ["","index.html","import.html","covers.html","library.html"].map(pathFor)
const assets = ${JSON.stringify(files)}.map(pathFor)
const runtimes = ${JSON.stringify(runtimes)}.map(pathFor)
self.addEventListener("install",event=>event.waitUntil((async()=>{
  const cache=await caches.open(version)
  await cache.addAll([...documents,...assets].map(path=>new Request(path,{cache:"reload"})))
  await self.skipWaiting()
})()))
self.addEventListener("activate",event=>event.waitUntil((async()=>{
  await self.clients.claim()
  const keys=await caches.keys()
  await Promise.all(keys.filter(key=>key.startsWith("elibrary-") && key!==version).map(key=>caches.delete(key)))
})()))
async function load(request,path){
  if(documents.includes(path)){
    try{
      const live=await fetch(request,{cache:"no-store"})
      if(live.ok) return live
    }catch{}
  }
  const cache=await caches.open(version)
  const cached=await cache.match(path)
  if(cached) return cached
  const response=await fetch(request)
  if(runtimes.includes(path) && response.status===200){
    await cache.put(path,response.clone()).catch(()=>{})
  }
  return response
}
self.addEventListener("fetch",event=>{
  const url=new URL(event.request.url)
  if(url.origin===self.location.origin && event.request.method==="GET" &&
    (documents.includes(url.pathname)||assets.includes(url.pathname)||runtimes.includes(url.pathname))){
    event.respondWith(load(event.request,url.pathname))
  }
})
;${worker}
`,
);
