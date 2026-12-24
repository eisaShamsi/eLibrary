
const version='elibrary-a41889ed-baf3-46b7-8b48-27dc000f4e2b'
const pathFor = file => new URL(file,self.registration.scope).pathname
const documents = ["","index.html","import.html","covers.html","library.html"].map(pathFor)
const assets = ["logo.svg","scan/ara.traineddata.gz","scan/core.txt","scan/eng.traineddata.gz","scan/tesseract-core-lstm.wasm.js","scan/tesseract.txt","scan/worker.min.js","scan/worker.min.js.LICENSE.txt","scan/zxing.txt","scan/zxing_reader.wasm","shelf.svg","manifest.webmanifest","assets/JsBarcode-tjXepANj.js","assets/amiri-arabic-400-normal-C_1DQziU.woff","assets/amiri-arabic-400-normal-D0NIBXga.woff2","assets/amiri-arabic-700-normal-D8FrblyB.woff2","assets/amiri-arabic-700-normal-dUd6sHq-.woff","assets/browser-BSXxVA95.js","assets/browser-DLO3xTIx.js","assets/browser-IIhyLxHD.js","assets/cairo-arabic-wght-normal-CJWMIGCx.woff2","assets/cairo-latin-ext-wght-normal-at8nfxId.woff2","assets/cairo-latin-wght-normal-PfPtmrPZ.woff2","assets/dist-CsqEO6Mh.js","assets/index-4BnUW00C.css","assets/index-DrFYK_tK.js","assets/meaning.worker-DL8aVeWG.js","assets/noto-sans-arabic-arabic-wght-normal-BhzieyvS.woff2","assets/noto-sans-arabic-latin-ext-wght-normal-CIz31GGw.woff2","assets/noto-sans-arabic-latin-wght-normal-BQEJrIpl.woff2","assets/noto-sans-arabic-math-wght-normal-pS2d8anF.woff2","assets/noto-sans-arabic-symbols-wght-normal-BJ6p-EzA.woff2","assets/reader-CjdE1hmh.js","assets/rolldown-runtime-DUjHZjTj.js","assets/src-DWDuPnTx.js"].map(pathFor)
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
  return await cache.match(path) || fetch(request)
}
self.addEventListener("fetch",event=>{
  const url=new URL(event.request.url)
  if(url.origin===self.location.origin && event.request.method==="GET" &&
    (documents.includes(url.pathname)||assets.includes(url.pathname))){
    event.respondWith(load(event.request,url.pathname))
  }
})
