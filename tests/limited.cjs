// 故障注入，仅允许页面本身加载，禁用 Service Worker 和原生流式压缩。
const {chromium}=require('playwright'),sharp=require('sharp'),assert=require('node:assert/strict');
const url=process.env.BASE_URL||'http://127.0.0.1:4177/cancan-toolbox/';
let browser;
(async()=>{
  browser=await chromium.launch({channel:'chrome'});
  const page=await browser.newPage({serviceWorkers:'block',viewport:{width:390,height:844}});
  await page.addInitScript(()=>{Object.defineProperty(window,'CompressionStream',{value:undefined});});
  const blocked=[];
  await page.route('**/*',route=>{
    const u=route.request().url();
    if(u===url||u.startsWith('blob:')||u.startsWith('data:'))return route.continue();
    blocked.push(u);
    // 后台脚本连接迟迟不返回，页面内合成仍应在几秒内启动。
    if(u.endsWith('/collage/export-worker.js'))return;
    return route.abort();
  });
  await page.goto(url);
  await page.click('#collageCard');
  await page.waitForSelector('[data-format=png][aria-pressed=true]');
  const files=Array(5).fill('docs/assets/icon-180.png');
  await page.setInputFiles('#picker',files);
  await page.waitForSelector('#make:enabled');
  await page.click('#toggle');await page.click('[data-mode=custom]');await page.fill('#cols','3');
  await page.click('[data-color=transparent]');await page.click('#make');await page.waitForSelector('#viewer[open]',{timeout:9000});
  const pending=page.waitForEvent('download');await page.click('#save');
  const result=await (await pending).path();
  const meta=await sharp(result).metadata();
  assert.deepEqual([meta.width,meta.height],[540,360]);
  const alpha=async(x,y)=>(await sharp(result).extract({left:x,top:y,width:1,height:1}).raw().toBuffer())[3];
  assert.equal(await alpha(89,250),0);assert.equal(await alpha(90,250),255);
  assert.equal(await alpha(449,250),255);assert.equal(await alpha(450,250),0);
  assert.ok(blocked.some(p=>p.includes('stitch.svg')));
  assert.ok(blocked.some(p=>p.endsWith('/collage/export-worker.js')));
  console.log('PASS: shell only, no illustrations, no network scripts, no CompressionStream. Centred last row and transparent PNG verified.',blocked.length,'blocked requests');
})().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>await browser?.close());
