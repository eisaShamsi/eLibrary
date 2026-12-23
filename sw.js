
const version='elibrary-0b5a2a24-2c5f-451e-afc6-ef548766704e'
const paths=["/","/index.html","/logo.svg","/shelf.svg","/manifest.webmanifest","/assets/browser-BSXxVA95.js","/assets/browser-DLO3xTIx.js","/assets/browser-IIhyLxHD.js","/assets/index-BPjaHb3V.css","/assets/index-pL_s5Bvi.js","/assets/noto-sans-arabic-arabic-wght-normal-BhzieyvS.woff2","/assets/noto-sans-arabic-latin-ext-wght-normal-CIz31GGw.woff2","/assets/noto-sans-arabic-latin-wght-normal-BQEJrIpl.woff2","/assets/noto-sans-arabic-math-wght-normal-pS2d8anF.woff2","/assets/noto-sans-arabic-symbols-wght-normal-BJ6p-EzA.woff2"].map(path=>new URL(path.slice(1),self.registration.scope).pathname)
self.addEventListener('install',event=>event.waitUntil(caches.open(version).then(cache=>cache.addAll(paths))))
self.addEventListener('activate',event=>event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('elibrary-')&&k!==version).map(k=>caches.delete(k))))))
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url)
 if(url.origin===self.location.origin&&paths.includes(url.pathname)&&event.request.method==='GET'){
 event.respondWith(caches.open(version).then(cache=>cache.match(url.pathname)).then(res=>res||fetch(event.request)))
 }
})
