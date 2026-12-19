// Run from the repository root. Pass a deployed URL in BASE_URL or use the local server.
const {chromium,webkit}=require('playwright');
const sharp=require('sharp');
const fs=require('node:fs');
const path=require('node:path');

const assert=require('node:assert/strict');
fs.mkdirSync('test-results',{recursive:true});
const dir=fs.mkdtempSync('test-results/run-');
const url=process.env.BASE_URL||'http://127.0.0.1:4177/cancan-toolbox/';
const engine=process.argv[2]||'edge';
const high=process.argv.includes('--high');
const web=engine==='webkit';
const phone=engine!=='desktop';
const log=(...xs)=>console.log(engine,...xs);
const hits=[],bad=[],workers=[];
let page,browser;

async function makeSource(id,width,height){
  const data=Buffer.alloc(width*height*3);
  for(let y=0,i=0;y<height;y++){
    for(let x=0;x<width;x++,i+=3){
      data[i]=(id*19+x%101)%256;data[i+1]=(y*3+id)%256;
      data[i+2]=(x&1)?255:0;
    }
  }
  const dest=path.join(dir,'src'+id+'.png');
  await sharp(data,{raw:{width,height,channels:3}}).png({compressionLevel:2}).toFile(dest);
  return dest;
}

const tap=sel=>phone?page.tap(sel):page.click(sel);
async function pick(files,n){
  await page.setInputFiles('#picker',files);
  await page.waitForSelector('#busy',{state:'hidden',timeout:100000});
  const actual=await page.locator('.thumb').count();
  assert.equal(actual,n,await page.textContent('#toast'));
}
async function clear(){
  await tap('#clear');await tap('#accept');
  await page.waitForSelector('#pick');
  assert.equal(await page.locator('.thumb').count(),0);
}
async function make(expected,format='png',filename='test'){
  const start=Date.now();
  await tap('#make');
  await page.waitForSelector('#viewer[open],#confirm[open],#toast:not([hidden])',{timeout:210000});
  assert.ok(await page.isVisible('#viewer'),await page.textContent('#askText')+' '+await page.textContent('#toast'));
  const label=await page.textContent('#metrics');
  const down=page.waitForEvent('download',{timeout:30000});
  await tap('#save');
  const file=await down;
  const output=path.join(dir,filename+'.'+format);
  await file.saveAs(output);
  const meta=await sharp(output).metadata();
  assert.deepEqual([meta.width,meta.height,meta.format],[...expected,format]);
  assert.ok(label.includes(expected.join(' × ')));
  const bytes=fs.statSync(output).size;
  const sizeText=bytes>=1048576?(bytes/1048576).toFixed(2)+' MB':(bytes/1024).toFixed(1)+' KB';
  assert.ok(label.includes(sizeText));
  log(filename,label,bytes,Date.now()-start+'ms');
  await tap('#back');
  return output;
}
async function checkFull(file,sources,w,h,cols,edge,gap){
  for(let i=0;i<sources.length;i++){
    const [before,after]=await Promise.all([
      sharp(sources[i]).removeAlpha().raw().toBuffer(),
      sharp(file).extract({left:edge+(i%cols)*(w+gap),top:edge+Math.floor(i/cols)*(h+gap),width:w,height:h}).removeAlpha().raw().toBuffer()
    ]);
    assert.equal(Buffer.compare(before,after),0,'PNG source pixel difference at '+i);
  }
  log('lossless RGB verified',w*h*sources.length,'pixels');
}
async function point(file,x,y){
  return [...await sharp(file).extract({left:x,top:y,width:1,height:1}).removeAlpha().raw().toBuffer()];
}
async function run(){
  browser=await (web?webkit:chromium).launch(web?{}:{channel:engine==='edge'?'msedge':'chrome'});
  log('engine',browser.version(),dir);
  const context=await browser.newContext({viewport:{width:phone?390:1440,height:phone?844:900},isMobile:phone,hasTouch:phone,acceptDownloads:true});
  page=await context.newPage();page.setDefaultTimeout(12500);
  page.on('request',req=>{if(req.url().startsWith('http'))hits.push([req.method(),req.url()]);});
  page.on('console',msg=>{if(msg.type()==='error')log('console',msg.text().slice(0,160));});
  page.on('pageerror',e=>{log(e.message);bad.push(e.message);});
  page.on('worker',w=>workers.push(w.url()));
  const response=await page.goto(url,{timeout:50000});
  assert.equal(response.status(),200);
  assert.equal(await page.title(),'灿灿的工具箱');
  await tap('#collageCard');
  await page.waitForSelector('[data-quality="original"][aria-pressed="true"]');
  assert.equal(await page.title(),'一键拼图 · 灿灿的工具箱');
  log('start',page.url());
  const list=await Promise.all(Array.from({length:20},(_,i)=>makeSource(i,211,173)));
  if(high){
    const big=[];
    for(let i=1;i<=4;i++)big.push(await makeSource(20+i,3000,4000));
    await pick(big,4);
    const file=await make([6000,8000],'png','4x12MP');
    await checkFull(file,big,3000,4000,2,0,0);
    await tap('[data-format=jpeg]');
    const jpg=await make([6000,8000],'jpeg','4x12MP-jpeg');
    const meta=await sharp(jpg).metadata();
    assert.equal(meta.chromaSubsampling,'4:4:4');
    for(let i=0;i<4;i++){
      const raw=await sharp(jpg).extract({left:i%2*3000,top:Math.floor(i/2)*4000,width:3000,height:4000}).raw().toBuffer();
      const expected=await sharp(big[i]).raw().toBuffer();
      let total=0;
      for(let j=0;j<raw.length;j++)total+=Math.abs(raw[j]-expected[j]);
      assert.ok(total/raw.length<2);log('JPEG mean absolute channel error',i,total/raw.length);
    }
    await tap('[data-quality=hd]');
    assert.match(await page.textContent('#target'),/3072 × 4096/);
    await tap('[data-quality=compact]');
    await make([1536,2048],'jpeg','compact');
    await tap('[data-quality=original]');
    await clear();
    await pick([...big,...big,...big],12);
    await tap('#make');await page.waitForSelector('#confirm[open]');
    log('prompt',await page.textContent('#askText'));
    await tap('#confirm [data-close]');assert.ok(!await page.isVisible('#busy'));
    await clear();await pick(big,4);await tap('#make');await tap('#stop');
    await page.waitForSelector('#busy',{state:'hidden'});
    assert.ok(!await page.isVisible('#viewer'));log('cancel passed');
  }else{
    await tap('#helpBtn');await tap('#helpDialog [data-close]');
    for(const [n,c,r] of [[2,1,2],[3,1,3],[4,2,2],[6,2,3],[9,3,3],[12,3,4],[20,4,5]]){
      await pick(list.slice(0,n),n);
      const file=await make([211*c,173*r],'png',n+'-photos');
      await checkFull(file,list.slice(0,n),211,173,c,0,0);
      await clear();
    }
    const wide=path.join(dir,'wide.jpg');
    await sharp({create:{width:360,height:230,channels:3,background:'#37bbed'}}).jpeg().toFile(wide);
    const portrait=path.join(dir,'portrait.webp');
    const rotated=path.join(dir,'exif.jpeg');
    await sharp({create:{width:270,height:360,channels:3,background:'#8f24b4'}}).webp({lossless:true}).toFile(portrait);
    await sharp({create:{width:360,height:270,channels:3,background:'#1079d8'}})
      .composite([{input:{create:{width:180,height:270,channels:3,background:'#de4123'}},left:0,top:0}])
      .withMetadata({orientation:6}).jpeg({quality:100}).toFile(rotated);
    await pick(['tests/sample.heic',portrait,rotated,wide],4);
    assert.equal(await page.locator('.thumb').count(),4);
    const mixed=await make([720,720],'png','mixed');
    const left=await point(mixed,60,140), right=await point(mixed,309,140);
    assert.ok(left[2]>180 && right[0]>215);
    assert.deepEqual(await point(mixed,50,20),[255,255,255]);
    assert.deepEqual(await point(mixed,400,125),[255,255,255]);
    assert.deepEqual(await point(mixed,500,125),[143,36,180]);
    assert.ok((await point(mixed,180,420))[0]>190 && (await point(mixed,180,700))[2]>185);
    log('HEIC, WebP, EXIF rotation, letterbox passed');
    await tap('#toggle');await tap('[data-mode=horizontal]');
    assert.ok((await page.textContent('#target')).includes('1440 × 360'));
    await tap('[data-mode=vertical]');
    assert.ok((await page.textContent('#target')).includes('360 × 1440'));
    await tap('[data-mode=custom]');await tap('#more');await tap('#less');
    assert.equal(await page.inputValue('#cols'),'3');
    await page.fill('#cols','2');
    await tap('[data-color="#000000"]');await tap('[data-fit=cover]');
    await page.locator('#gap').fill('0');await page.locator('#edge').fill('5');
    const cropped=await make([756,756],'png','cropped');
    assert.deepEqual(await point(cropped,2,2),[0,0,0]);
    assert.ok((await point(cropped,31,28))[2]>180);
    await tap('#reset');
    await tap('[data-mode=grid]');
    await tap('[data-color=transparent]');
    await page.locator('#radius').fill('15');
    await page.locator('#gap').fill('5');
    const alpha=await make([738,738],'png','transparent');
    assert.ok((await sharp(alpha).metadata()).hasAlpha);
    const sample=async(x,y)=>[...await sharp(alpha).extract({left:x,top:y,width:1,height:1}).raw().toBuffer()];
    assert.equal((await sample(366,40))[3],0);
    assert.equal((await sample(53,0))[3],0);
    assert.equal((await sample(180,180))[3],255);
    assert.ok(await page.isDisabled('[data-format=jpeg]'));
    await tap('#reset');await tap('#toggle');
    await tap('#expand');await tap('#zoomIn');assert.equal(await page.textContent('#zoom'),'150%');
    await tap('#zoomOut');await tap('#fitView');await tap('#back');
    await tap('.thumb:first-child .reorder');await tap('#places button:nth-child(4)');
    const other=await page.locator('.thumb:first-child img').getAttribute('src');
    await tap('.thumb:first-child .reorder');
    const replacing=page.waitForEvent('filechooser');
    await tap('#replace');await (await replacing).setFiles(wide);
    await page.waitForSelector('#busy',{state:'hidden'});
    assert.equal(await page.locator('.thumb').count(),4);
    assert.notEqual(await page.locator('.thumb:first-child img').getAttribute('src'),other);
    await tap('.thumb:last-child .remove');await pick([list[0]],4);
    await tap('[data-format=jpeg]');await make([720,720],'jpeg','reorder-append');
    await tap('#clear');await tap('#confirm [data-close]');assert.equal(await page.locator('.thumb').count(),4);
    await clear();
    for(const [width,height] of [[320,568],[360,740],[390,844],[430,932],[768,1024],[1024,768],[1440,900],[844,390]]){
      await page.setViewportSize({width,height});await page.waitForTimeout(110);
      assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+width);
      await page.screenshot({path:path.join(dir,'screen'+width+'.png'),fullPage:true});
    }
    log('8 viewports passed');
  }
  assert.deepEqual(bad,[]);
  const writes=hits.filter(([m,u])=>m!=='GET'||new URL(u).origin!==new URL(url).origin);
  log('network',hits.length,'requests',writes.length,'non-GET or cross-origin');
  if(writes.length)log(writes.map(([m,u])=>m+' '+new URL(u).origin));
  assert.deepEqual(writes,[]);
  log('PASS', 'Workers:',[...new Set(workers)].slice(0,4));
}
run().catch(e=>{console.error(e);process.exitCode=1;}).finally(async()=>{await browser?.close();});


