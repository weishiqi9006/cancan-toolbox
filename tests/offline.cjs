// 在隔离的浏览器上下文内关闭网络并重新打开页面，核对缓存、HEIC 和成品文件。
const {chromium}=require('playwright');
const sharp=require('sharp'),fs=require('node:fs'),assert=require('node:assert/strict'),path=require('node:path');
const url=process.env.BASE_URL||'http://127.0.0.1:4177/cancan-toolbox/';
const engine=process.argv[2]||'chrome';
let browser;
(async()=>{
  browser=await chromium.launch({channel:engine==='edge'?'msedge':'chrome'});
  const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'zh-CN',acceptDownloads:true});
  const bad=[],reqs=[],errors=[];
  context.on('request',req=>{
    if(req.url().startsWith('http')){
      reqs.push(req.url());
      if(!req.url().startsWith(url)||req.method()!=='GET')bad.push(req.url());
    }
  });
  let page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url,{waitUntil:'domcontentloaded',timeout:50000});
  await page.getByText('可离线使用',{exact:true}).waitFor({timeout:95000});
  const keys=()=>page.evaluate(async()=>{
    const names=await caches.keys();
    const keys=(await Promise.all(names.map(async n=>(await(await caches.open(n)).keys()).map(req=>req.url)))).flat();
    return {names,keys:keys.sort()};
  });
  const before=await keys();
  const files=fs.readdirSync(process.env.SOURCE?'docs':'dist',{recursive:true}).map(p=>p.replaceAll('\\','/')).filter(f=>/\.(?:js|css|svg|png|html|webp|webmanifest)$/.test(f)&&f!=='sw.js').map(f=>new URL(f,url).href).sort();
  console.log('cache',before.names,'requests',reqs.length,'keys',before.keys.length);
  assert.deepEqual(before.keys,files);
  await context.setOffline(true);
  await page.close();
  page=await context.newPage();
  page.on('pageerror',e=>errors.push(e.message));
  const res=await page.goto(url,{timeout:20000});
  assert.equal(res.fromServiceWorker(),true);
  assert.equal(await page.title(),'灿灿的工具箱');
  await page.tap('#collageCard');
  await page.waitForSelector('[data-format=png][aria-pressed=true]');
  await page.setInputFiles('#picker',['tests/sample.heic','docs/assets/island.webp','docs/assets/icon-180.png']);
  await page.waitForSelector('#busy',{state:'hidden'});
  assert.equal(await page.locator('.thumb').count(),3,await page.textContent('#toast'));
  await page.tap('#make');await page.waitForSelector('#viewer[open]');
  const event=page.waitForEvent('download');await page.tap('#save');const d=await event;
  const meta=await sharp(await d.path()).metadata();
  console.log('offline reopened, HEIC+WebP+PNG',meta.format,meta.width,meta.height,await page.textContent('#metrics'));
  assert.ok(await page.textContent('#metrics').then(t=>t.includes(meta.width+' × '+meta.height)));
  assert.deepEqual(await keys(),before);
  assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);
  console.log('PASS no private files cached, no POST or third party');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>await browser?.close());
