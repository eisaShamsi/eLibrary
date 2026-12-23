import { readdirSync, writeFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
const paths = [
  "/",
  "/index.html",
  "/logo.svg",
  "/shelf.svg",
  "/manifest.webmanifest",
  ...readdirSync("dist/assets").map((file) => "/assets/" + file),
];
writeFileSync(
  "dist/sw.js",
  `
const version='elibrary-${randomUUID()}'
const paths=${JSON.stringify(paths)}.map(path=>new URL(path.slice(1),self.registration.scope).pathname)
self.addEventListener('install',event=>event.waitUntil(caches.open(version).then(cache=>cache.addAll(paths))))
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('elibrary-')&&k!==version).map(k=>caches.delete(k))))))
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url)
 if(url.origin===self.location.origin&&paths.includes(url.pathname)&&event.request.method==='GET'){
 event.respondWith(caches.open(version).then(cache=>cache.match(url.pathname)).then(res=>res||fetch(event.request)))
 }
})
`,
);
