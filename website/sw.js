const V='prashna-3',F=['./','index.html','style.css','app.js','calls.js','supabase.js','config.js','manifest.json'];
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(F.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('prashna-')&&x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim())));
// Only the app's own files are cached. Messages and media never go through here.
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||!F.some(f=>new URL(f,self.registration.scope).pathname===u.pathname))return;
 e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(c=>{const n=fetch(u.origin+u.pathname,{cache:'no-cache'}).then(r=>{if(r.ok){const k=r.clone();caches.open(V).then(x=>x.put(e.request,k))}return r});if(c){e.waitUntil(n.catch(()=>{}));return c}return n}))});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.matchAll({type:'window'}).then(w=>w[0]?w[0].focus():self.clients.openWindow('./')))});
