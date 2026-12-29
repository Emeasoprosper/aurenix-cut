const V='__V__',SHELL=['/app','/app.css','/icon.svg','/manifest.webmanifest','/fonts/ins.woff2','/fonts/bri.woff2','/speech.js','/boot.js','/face.json',...__JS__],KEEP='ac-keep';
addEventListener('install',e=>{e.waitUntil(caches.open(V).then(c=>c.addAll(SHELL)).then(()=>skipWaiting()))});
addEventListener('activate',e=>{e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(x=>x.startsWith('ac-v')&&x!==V).map(x=>caches.delete(x)))).then(()=>clients.claim()))});
addEventListener('fetch',e=>{const u=new URL(e.request.url);if(e.request.method!=='GET'||e.request.headers.has('range'))return;
 const keep=u.origin===location.origin&&(u.pathname.startsWith('/vendor/')||u.pathname.startsWith('/fonts/f/')||/^\/media\/(s\d|flower|real|guide)|^\/face|^\/ai\//.test(u.pathname))||['cdn.jsdelivr.net'].includes(u.hostname);
 if(keep)return e.respondWith(caches.open(KEEP).then(async c=>{const h=await c.match(e.request);if(h)return h;const r=await fetch(e.request);if(r.ok)c.put(e.request,r.clone());return r}));
 if(u.origin!==location.origin||u.pathname.startsWith('/api/')||u.pathname==='/'||u.pathname.startsWith('/admin')||u.pathname.startsWith('/signin')||/^\/(privacy|guide|about|robots|sitemap|google)/.test(u.pathname))return;
 e.respondWith(caches.open(V).then(async c=>{const k=e.request.mode==='navigate'?'/app':e.request;const h=await c.match(k,{ignoreSearch:true});return h||fetch(e.request)}))});
