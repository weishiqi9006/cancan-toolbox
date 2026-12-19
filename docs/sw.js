// 由 scripts/cache.mjs 根据项目内容生成。只缓存下列同源静态文件。
const PREFIX='cancan:'+self.registration.scope+':';
const VERSION='10047e222c3c1b';
const NAME=PREFIX+VERSION;
const files=[
  "app.js",
  "assets/brand.svg",
  "assets/camera.svg",
  "assets/icon-180.png",
  "assets/icon-192.png",
  "assets/icon-512.png",
  "assets/icon-64.png",
  "assets/island.webp",
  "assets/lagoon.webp",
  "assets/maskable-512.png",
  "assets/stitch.svg",
  "collage/decode.js",
  "collage/editor.js",
  "collage/export-worker.js",
  "collage/export.js",
  "collage/heif-worker.js",
  "collage/job.js",
  "collage/layout.js",
  "collage/png.js",
  "collage/reorder.js",
  "collage/viewer.js",
  "index.html",
  "libs/zlib.js",
  "manifest.webmanifest",
  "style.css",
  "vendor/jpeg.js",
  "vendor/libheif.js"
];
const url=path=>new URL(path,self.registration.scope).href;
const allow=new Set(files.map(url));
const packed=!files.includes('app.js');
const shell=packed?['index.html']:files.filter(p=>!p.startsWith('assets/')&&p!=='vendor/libheif.js');
const extras=files.filter(p=>!shell.includes(p));
const required=shell.concat('collage/heif-worker.js','vendor/libheif.js');
const optional=['collage/export-worker.js','manifest.webmanifest'];
async function put(cache,p){
  const ctl=new AbortController();
  const timeout=setTimeout(()=>ctl.abort(),p==='vendor/libheif.js'?45000:18000);
  try{
    const response=await fetch(url(p)+'?v='+VERSION,{cache:'reload',signal:ctl.signal,credentials:'omit',redirect:'error'});
    if(!response.ok||(!p.endsWith('.html')&&/text\/html/i.test(response.headers.get('Content-Type')||'')))throw Error(p);
    await cache.put(url(p),response);
  }finally{clearTimeout(timeout);}
}
async function fill(cache,files){
  await Promise.all(files.map(async p=>{if(await cache.match(url(p)))return;
    try{await put(cache,p);}
    catch{await put(cache,p);}}));
}
async function repair(){
  const cache=await caches.open(NAME);
  await Promise.allSettled(files.map(p=>fill(cache,[p])));
}
self.addEventListener('install',event=>event.waitUntil((async()=>{
  const cache=await caches.open(NAME);
  await fill(cache,shell);
  // 可选插画失败不阻碍离线程序安装。
  await Promise.allSettled(extras.map(p=>fill(cache,[p])));
})()));
self.addEventListener('activate',event=>event.waitUntil((async()=>{
  await Promise.all((await caches.keys()).filter(k=>k.startsWith(PREFIX)&&k!==NAME).map(k=>caches.delete(k)));
  await self.clients.claim();
})()));
self.addEventListener('message',event=>{
  if(event.data==='update'){event.waitUntil(self.skipWaiting());return;}
  if(!['status','repair'].includes(event.data))return;
  event.waitUntil((async()=>{
    const cache=await caches.open(NAME);
    if(event.data==='repair')await repair();
    const keys=new Set((await cache.keys()).map(req=>req.url));
    const ready=required.every(p=>keys.has(url(p)));
    const basic=shell.every(p=>keys.has(url(p)));
    const complete=optional.every(p=>keys.has(url(p)));
    event.source?.postMessage({type:'cache',ready,basic,complete});
  })());
});
self.addEventListener('fetch',event=>{
  const req=event.request;
  if(req.method!=='GET')return;
  const parsed=new URL(req.url);
  if(parsed.origin!==location.origin)return;
  const key=parsed.origin+parsed.pathname;
  const target=key===url('./')?url('index.html'):key;
  if(!allow.has(target))return;
  event.respondWith((async()=>{
    try{
      const cache=await caches.open(NAME);
      const cached=await cache.match(target);
      if(cached)return cached;
      const fresh=await fetch(target,{credentials:'omit'});
      if(fresh.ok && !fresh.redirected)await cache.put(target,fresh.clone()).catch(()=>{});
      return fresh;
    }catch{return fetch(req);}
  })());
});

