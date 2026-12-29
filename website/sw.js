const V='prashna-9',F=['./','index.html','style.css','app.js','calls.js','supabase.js','config.js','manifest.json','emoji.js'];
self.addEventListener('install',e=>e.waitUntil(caches.open(V).then(c=>c.addAll(F.map(f=>new Request(f,{cache:'reload'})))).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('prashna-')&&x!==V).map(x=>caches.delete(x)))).then(()=>self.clients.claim()).then(()=>{old()})));
// pages from before version 8 can't reload themselves: they don't answer, so load the new version for them.
// Not awaited on purpose: the page can only load once this worker has finished starting.
const old=async()=>{for(const c of await self.clients.matchAll({type:'window'})){const m=new MessageChannel(),ok=await new Promise(r=>{m.port1.onmessage=()=>r(true);setTimeout(()=>r(false),1500);c.postMessage({up:1},[m.port2])});if(!ok)await c.navigate(c.url).catch(()=>{})}};
// Only the app's own files are cached. Messages and media never go through here.
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==location.origin||![...F,'times.ttf','times-bold.ttf'].some(f=>new URL(f,self.registration.scope).pathname===u.pathname))return;
 e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(c=>{const n=fetch(u.origin+u.pathname,{cache:'no-cache'}).then(r=>{if(r.ok){const k=r.clone();caches.open(V).then(x=>x.put(e.request,k))}return r});if(c){e.waitUntil(n.catch(()=>{}));return c}return n}))});
self.window=self;try{importScripts('config.js')}catch{}
// tells the server this phone has the message, so the sender gets two ticks even when Prashna is closed
const got=async()=>{try{const s=await self.registration.pushManager.getSubscription(),c=self.PRASHNA;if(s&&c)await fetch(c.url+'/rest/v1/rpc/push_got',{method:'POST',headers:{apikey:c.key,'Content-Type':'application/json'},body:JSON.stringify({e:s.endpoint})})}catch{}};
// alerts sent by the server while Prashna is closed. Every push must show something, or iPhones switch alerts off.
self.addEventListener('push',e=>{let d={};try{d=e.data.json()}catch{}e.waitUntil(got());e.waitUntil((async()=>{
 try{const l=await(await caches.open('locked')).match('ids');if(l&&d.chat&&(await l.json()).includes(d.chat))d=d.t==='msg'?{t:'msg'}:{...d,title:'Prashna'}}catch{}
 const w=await self.clients.matchAll({type:'window',includeUncontrolled:true}),open=w.some(c=>c.visibilityState==='visible'),call=d.t==='ring'||d.t==='cancel',tag=call?'call-'+d.call:d.chat||'prashna';
 if(open&&!/iPhone|iPad|Macintosh/.test(navigator.userAgent))return;
 await self.registration.showNotification(d.title||'Prashna',{body:d.body||'New message',tag,renotify:d.t!=='cancel',silent:open||d.t==='cancel',icon:'icon-192.png',badge:'icon-192.png',data:{chat:d.chat},requireInteraction:d.t==='ring',...(d.t==='ring'&&!open?{vibrate:[600,300,600,300,600,300,600]}:{})});
 if(open)for(const n of await self.registration.getNotifications({tag}))n.close()})())});
self.addEventListener('notificationclick',e=>{e.notification.close();const c=e.notification.data?.chat;e.waitUntil((async()=>{const w=(await self.clients.matchAll({type:'window',includeUncontrolled:true}))[0];
 if(w){if(c)w.postMessage({open:c});return w.focus()}return self.clients.openWindow(c?'./#c-'+c:'./')})())});
