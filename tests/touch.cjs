const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url=process.env.BASE_URL||'http://127.0.0.1:4177/cancan-toolbox/';
const files=['docs/assets/island.webp','docs/assets/lagoon.webp','docs/assets/icon-180.png'];
let browser;
async function test(){
  browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH}:process.env.NO_EDGE?{}:{channel:'msedge'});
  const context=await browser.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true});
  const page=await context.newPage();
  page.setDefaultTimeout(12000);
  await page.goto(url+'#collage');await page.waitForSelector('[data-format=png][aria-pressed=true]');
  const usePicker=async(sel,list)=>{
    const pending=page.waitForEvent('filechooser');
    await page.tap(sel);const picker=await pending;
    assert.ok(picker.isMultiple());await picker.setFiles(list);
    await page.waitForSelector('#busy',{state:'hidden'});
  };
  await usePicker('#pick',files.slice(0,2));await usePicker('#append',files.slice(2));
  assert.equal(await page.locator('.reorder').count(),3);
  const sources=()=>page.locator('.reorder img').evaluateAll(imgs=>imgs.map(i=>i.src));
  const before=await sources();
  const session=await context.newCDPSession(page);
  async function touch(type,pts){
    await session.send('Input.dispatchTouchEvent',{type,touchPoints:pts.map(([x,y],id)=>({x,y,id}))});
  }
  const a=await page.locator('.reorder').first().boundingBox();
  const c=await page.locator('.reorder').last().boundingBox();
  const y=a.y+35;
  await touch('touchStart',[[a.x+28,y]]);await page.waitForTimeout(490);
  for(let i=1;i<=9;i++)await touch('touchMove',[[a.x+28+(c.x-a.x)*i/9,y]]);
  await page.waitForTimeout(110);await touch('touchEnd',[]);await page.waitForTimeout(240);
  assert.deepEqual(await sources(),[before[1],before[2],before[0]]);
  console.log('file pickers, long press drag passed');
  await page.tap('#setRows');
  const rows=()=>page.locator('.rowCount > span').allTextContents();
  assert.deepEqual(await rows(),['第 1 行 · 3 张']);
  await page.tap('[aria-label="第 1 行减少一张"]');
  assert.deepEqual(await rows(),['第 1 行 · 2 张','第 2 行 · 1 张']);
  await page.tap('[aria-label="第 1 行减少一张"]');
  await page.tap('[aria-label="第 2 行增加一张"]');
  assert.deepEqual(await rows(),['第 1 行 · 1 张','第 2 行 · 2 张']);
  assert.deepEqual(await sources(),[before[1],before[2],before[0]]);
  assert.match(await page.locator('#target').textContent(),/2 行 · 共 3 张/);
  await page.locator('#rowControls').evaluate(el=>el.scrollIntoView({block:'center'}));
  async function moveBetween(from,to){
    const a=await page.locator(from).boundingBox();
    const b=await page.locator(to).boundingBox();
    const ax=a.x+a.width/2,ay=a.y+a.height/2,bx=b.x+b.width/2,by=b.y+b.height/2;
    await touch('touchStart',[[ax,ay]]);await page.waitForTimeout(490);
    for(let i=1;i<=10;i++)await touch('touchMove',[[ax+(bx-ax)*i/10,ay+(by-ay)*i/10]]);
    await page.waitForTimeout(100);await touch('touchEnd',[]);await page.waitForTimeout(120);
  }
  await moveBetween('.rowPhoto >> nth=0','.rowPhoto >> nth=2');
  assert.deepEqual(await sources(),[before[2],before[0],before[1]]);
  assert.deepEqual(await rows(),['第 1 行 · 1 张','第 2 行 · 2 张']);
  await moveBetween('.rowHandle >> nth=0','.rowGroup >> nth=1');
  assert.deepEqual(await sources(),before);
  assert.deepEqual(await rows(),['第 1 行 · 2 张','第 2 行 · 1 张']);
  console.log('per-row counts, cross-row photo drag and whole-row drag passed');
  await page.locator('#stage').evaluate(el=>el.scrollIntoView({block:'center'}));
  await moveBetween('.previewTarget >> nth=0','.previewTarget >> nth=2');
  assert.deepEqual(await sources(),[before[1],before[2],before[0]]);
  assert.deepEqual(await rows(),['第 1 行 · 2 张','第 2 行 · 1 张']);
  await page.tap('.previewTarget >> nth=0');
  await page.waitForSelector('#viewer[open]');
  await page.tap('#back');
  console.log('direct collage preview drag and tap to enlarge passed');
  await page.tap('#make');await page.waitForSelector('#viewer[open]');
  const r=await page.locator('#viewport').boundingBox();
  const cy=r.y+r.height/2;
  await touch('touchStart',[[145,cy],[245,cy]]);
  for(let i=1;i<=6;i++)await touch('touchMove',[[145-i*12,cy],[245+i*12,cy]]);
  await touch('touchEnd',[]);await page.waitForTimeout(100);
  const scale=parseInt(await page.textContent('#zoom'));
  assert.ok(scale>180);
  console.log('pinch zoom',scale+'%');
  await page.tap('#fitView');
  await page.tap('#hold');
  await page.waitForFunction(()=>document.getElementById('holdImage').naturalWidth>0);
  const download=page.waitForEvent('download');
  await page.tap('#fallbackDownload');const saved=await download;
  assert.ok(saved.suggestedFilename().endsWith('.png'));
  const sharp=require('sharp');
  const meta=await sharp(await saved.path()).metadata();
  const sourcesMeta=await Promise.all(files.map(f=>sharp(f).metadata()));
  assert.deepEqual([meta.width,meta.height],[2*Math.max(...sourcesMeta.map(m=>m.width)),2*Math.max(...sourcesMeta.map(m=>m.height))]);
  await page.tap('#saveSheet [data-close]');await page.tap('#back');
  await page.tap('#toggle');await page.locator('#color').fill('#bee4ef');
  assert.ok(await page.locator('.rainbow').evaluate(n=>n.classList.contains('chosen')));
  await page.tap('#reset');await page.tap('#toggle');
  await page.tap('#clear');await page.tap('#accept');
  await page.setInputFiles('#picker',{name:'bad.jpg',mimeType:'image/jpeg',buffer:Buffer.from('not an image')});
  await page.waitForSelector('#toast:not([hidden])');
  assert.ok(await page.isDisabled('#make'));
  console.log('long-press view, alternate save, custom color, invalid image passed');
  for(const client of ['iPhone','MicroMessenger']){
    const p=await browser.newPage({viewport:{width:375,height:812},hasTouch:true,isMobile:true,userAgent:'Mozilla/5.0 '+client+' Mobile Safari/605.1.15'});
    p.setDefaultTimeout(12000);
    await p.addInitScript(()=>{
      Object.defineProperty(navigator,'canShare',{value:()=>true});
      Object.defineProperty(navigator,'share',{value:async ({files})=>window.shared=files[0].size});
    });
    await p.goto(url+'#collage');await p.waitForSelector('[data-format=png][aria-pressed=true]');
    await p.setInputFiles('#picker',files);
    await p.waitForSelector('#busy',{state:'hidden'});
    await p.tap('#make');await p.tap('#save');
    if(client==='iPhone'){
      assert.ok(await p.evaluate(()=>window.shared>0));
      const d=p.waitForEvent('download');
      await p.tap('#download');await d;
    }else{
      await p.waitForSelector('#saveSheet[open]');
      await p.tap('#saveSheet [data-close]');
      await p.tap('#share');
      assert.ok(await p.evaluate(()=>window.shared>0));
    }
    console.log('simulated path',client,'passed');
    await p.close();
  }
  console.log('PASS');
}
test().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{await browser?.close()});
