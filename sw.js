
const version='elibrary-1c10dbb4-2fde-4033-b5b8-bec212072196'
const paths=["/","/index.html","/logo.svg","/shelf.svg","/manifest.webmanifest","/assets/browser-BSXxVA95.js","/assets/browser-DLO3xTIx.js","/assets/browser-H6F8GJoB.js","/assets/index-BC_06_5g.js","/assets/index-Bu1-CK62.css","/assets/noto-sans-arabic-arabic-wght-normal-BhzieyvS.woff2","/assets/noto-sans-arabic-latin-ext-wght-normal-CIz31GGw.woff2","/assets/noto-sans-arabic-latin-wght-normal-BQEJrIpl.woff2","/assets/noto-sans-arabic-math-wght-normal-pS2d8anF.woff2","/assets/noto-sans-arabic-symbols-wght-normal-BJ6p-EzA.woff2"].map(path=>new URL(path.slice(1),self.registration.scope).pathname)
self.addEventListener('install',event=>event.waitUntil(caches.open(version).then(cache=>cache.addAll(paths))))
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('elibrary-')&&k!==version).map(k=>caches.delete(k))))))
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url)
 if(url.origin===self.location.origin&&paths.includes(url.pathname)&&event.request.method==='GET'){
 event.respondWith(caches.open(version).then(cache=>cache.match(url.pathname)).then(res=>res||fetch(event.request)))
 }
})
