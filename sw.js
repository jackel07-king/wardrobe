const APP='atelier-v3',BIG='atelier-engine-v1';
const F=['./','index.html','styles.css','config.js','catalog.js','engine.js','app.js','shop.js','photo.js','seg-worker.js','manifest.webmanifest','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>{e.waitUntil(caches.open(APP).then(c=>c.addAll(F.map(f=>new Request(f,{cache:'reload'})))));self.skipWaiting()});
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x!==APP&&x!==BIG).map(x=>caches.delete(x)))).then(()=>clients.claim())));
const keep=async(name,r,n)=>{if(n.ok)await(await caches.open(name)).put(r,n.clone());return n};
self.addEventListener('fetch',e=>{const r=e.request,u=new URL(r.url);if(r.method!=='GET'||u.origin!==location.origin||/\/admin\.(html|js)$/.test(u.pathname))return;
 // cut-out engine: large, download once. App files: newest when online, cached copy offline.
 if(/\/(silueta\.part\w+|ort[-.][^/]*)$/.test(u.pathname))e.respondWith(caches.match(r).then(m=>m||fetch(r).then(n=>keep(BIG,r,n))));
 else e.respondWith(fetch(r).then(n=>keep(APP,r,n)).catch(()=>caches.match(r,{ignoreSearch:true}).then(m=>m||caches.match('index.html'))))});
