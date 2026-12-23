
const version='elibrary-bb795df9-75ec-4c50-a4e3-f6e591cdf81a'
const pathFor = file => new URL(file,self.registration.scope).pathname
const documents = ["","index.html","import.html","covers.html"].map(pathFor)
const assets = ["logo.svg","shelf.svg","manifest.webmanifest","assets/browser-BSXxVA95.js","assets/browser-DLO3xTIx.js","assets/browser-IIhyLxHD.js","assets/index-BYyg-h5A.js","assets/index-CkQkuIaH.css","assets/noto-sans-arabic-arabic-wght-normal-BhzieyvS.woff2","assets/noto-sans-arabic-latin-ext-wght-normal-CIz31GGw.woff2","assets/noto-sans-arabic-latin-wght-normal-BQEJrIpl.woff2","assets/noto-sans-arabic-math-wght-normal-pS2d8anF.woff2","assets/noto-sans-arabic-symbols-wght-normal-BJ6p-EzA.woff2"].map(pathFor)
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
