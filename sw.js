const CACHE='mazraaty-shell-v1';
const CORE=['./','./index.html','./styles.css','./app.js','./config.js','./manifest.webmanifest','./assets/logo.svg'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(CORE))));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k!==CACHE).map(k=>caches.delete(k))))));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(u.origin===location.origin&&e.request.method==='GET'){e.respondWith(caches.match(e.request).then(hit=>hit||fetch(e.request)));}});
