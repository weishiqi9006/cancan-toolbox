import {layout, defaults, budget, drawPhoto, sizeLabel} from './layout.js';
import {prepare, disposeItem, pause} from './decode.js';
import {exportImage} from './job.js';
import {thumbnails, bindDrag} from './reorder.js';
import {show} from './viewer.js';

const $=id=>document.getElementById(id);
const mobile=navigator.maxTouchPoints>0 || matchMedia('(pointer: coarse)').matches || /Mobile|Android/i.test(navigator.userAgent);
const low=navigator.deviceMemory && navigator.deviceMemory<=3;
let items=[], options={...defaults}, format='png', plan=null, job=null, toastTimer;
const picker=$('picker'),preview=$('preview'),busy=$('busy'),previewTargets=$('previewTargets');
const stage=$('stage');

$('pick').onclick=$('append').onclick=()=>picker.click();
picker.onchange=()=>{const list=[...picker.files];picker.value='';add(list);};
document.addEventListener('dragover',e=>{
  if($('collage').hidden||!e.dataTransfer.types.includes('Files'))return;
  e.preventDefault();
  if(!document.querySelector('dialog[open]'))document.body.classList.add('dragover');
});
document.addEventListener('dragleave',e=>{if(!e.relatedTarget)document.body.classList.remove('dragover');});
document.addEventListener('drop',e=>{
  e.preventDefault();document.body.classList.remove('dragover');
  if(!$('collage').hidden&&!document.querySelector('dialog[open]'))add([...e.dataTransfer.files]);
});

function toast(text){
  clearTimeout(toastTimer);
  $('toast').textContent=text;$('toast').hidden=false;
  toastTimer=setTimeout(()=>$('toast').hidden=true,4800);
}
function ask(title,body,action){
  const d=$('confirm');
  $('askTitle').textContent=title;$('askText').textContent=body;$('accept').textContent=action;
  $('accept').onclick=()=>d.close('ok');
  d.returnValue='';d.showModal();
  return new Promise(resolve=>d.addEventListener('close',()=>resolve(d.returnValue==='ok'),{once:true}));
}
function start(title){
  $('toast').hidden=true;
  job=new AbortController();
  $('status').textContent=title;$('stop').disabled=false;$('stop').textContent='取消';
  progress(0,'正在准备…');
  busy.showModal();
  return job.signal;
}
function progress(pct,step){
  $('bar').value=pct;$('pct').textContent=pct+'%';$('step').textContent=step;
}
$('stop').onclick=()=>{job?.abort();$('stop').disabled=true;$('stop').textContent='正在取消…';};
busy.oncancel=e=>{e.preventDefault();$('stop').click();};
function end(){busy.close();job=null;}

let replacing=-1;
function replace(i){
  replacing=i;
  $('replacement').click();
}
$('replacement').onchange=()=>{
  const file=$('replacement').files[0];
  $('replacement').value='';
  if(file && items[replacing])add([file],replacing);
  replacing=-1;
};
async function add(files,index=-1){
  if(!files.length||job)return;
  const signal=start('正在读取照片');
  let errors=0,oversize=0,read=0;
  const total=items.length+files.length;
  let lastError='';
  try{
    for(const file of files){
      if(signal.aborted)break;
      progress(Math.floor(100*read/files.length),'正在读取第 '+(read+1)+' / '+files.length+' 张原图');
      try{
        const item=await prepare(file,mobile,total,signal);
        if(signal.aborted){disposeItem(item);break;}
        if(index>=0) disposeItem(items.splice(index,1,item)[0]);
        else items.push(item);
      }catch(e){
        if(signal.aborted)break;
        if(e.message==='large')oversize++;
        else {errors++;lastError=e.message;}
      }
      read++;
      progress(Math.floor(100*read/files.length),'已读取 '+read+' / '+files.length+' 张');
      await pause();
    }
  }finally{end();refresh();}
  if(errors||oversize)toast([oversize?oversize+' 张超过本机单张解码限制，未添加。':'',errors?errors+(lastError==='heif'?' 张无法解码，请联网加载 HEIC 组件后重试。':' 张无法读取，请检查格式或换用系统浏览器。'):''].join(''));
}

function refresh(){
  const empty=!items.length;
  document.body.classList.toggle('hasPhotos',!empty);
  $('pick').hidden=!empty;$('editor').hidden=empty;
  $('make').disabled=empty;$('target').hidden=empty;
  $('count').textContent='已选 '+items.length+' 张';
  $('how').hidden=items.length<2;
  thumbnails(items,i=>{disposeItem(items.splice(i,1)[0]);refresh();},(i,j)=>{
    movePhoto(i,j);
    $('strip').children[j]?.scrollIntoView({block:'nearest',inline:'nearest'});
  },replace);
  if(empty){preview.width=preview.height=1;plan=null;}
  update(true);
}
function movePhoto(i,j){
  items.splice(j,0,items.splice(i,1)[0]);refresh();
}
function moveRow(i,j){
  let start=0;
  const groups=plan.rowCounts.map(n=>{
    const group=items.slice(start,start+n);start+=n;return group;
  });
  groups.splice(j,0,groups.splice(i,1)[0]);
  options.rowCounts=groups.map(group=>group.length);
  items=groups.flat();
  refresh();
}
$('clear').onclick=async()=>{
  if(await ask('清空所有照片？','这只会移除当前拼图中的照片，不会删除相册原图。','清空')){
    items.forEach(disposeItem);items=[];delete options.rowCounts;refresh();
  }
};

function sizePreviewTargets(){
  if(previewTargets.hidden)return;
  const p=preview.getBoundingClientRect(),s=stage.getBoundingClientRect();
  const scale=Math.min(p.width/preview.width,p.height/preview.height);
  const width=preview.width*scale,height=preview.height*scale;
  Object.assign(previewTargets.style,{
    left:(p.left-s.left+(p.width-width)/2)+'px',
    top:(p.top-s.top+(p.height-height)/2)+'px',width:width+'px',height:height+'px'
  });
}
if(typeof ResizeObserver==='function'){
  const observer=new ResizeObserver(sizePreviewTargets);
  observer.observe(stage);observer.observe(preview);
}else window.addEventListener('resize',sizePreviewTargets);
function renderPreviewTargets(){
  previewTargets.replaceChildren();
  previewTargets.hidden=items.length<2;
  if(previewTargets.hidden)return;
  plan.boxes.forEach((box,index)=>{
    const button=document.createElement('button');button.type='button';button.className='previewTarget';
    button.setAttribute('aria-label','预览第 '+(index+1)+' 张照片，长按拖动');
    Object.assign(button.style,{
      left:100*box.left/plan.width+'%',top:100*box.top/plan.height+'%',
      width:100*plan.W/plan.width+'%',height:100*plan.H/plan.height+'%'
    });
    button.onclick=e=>{if(e.detail===0 || !button.suppress)show({items,plan,preview,mobile});};
    bindDrag(button,index,movePhoto,{
      container:previewTargets,selector:'.previewTarget',dropWithin:true,passVertical:true,
      makeGhost:()=>{
        const img=document.createElement('img');
        img.className='previewGhost';img.src=items[index].thumb;img.alt='';return img;
      }
    });
    previewTargets.append(button);
  });
  sizePreviewTargets();
}
function draw(p){
  const s=Math.min(1,2048/p.width,2048/p.height,Math.sqrt(2400000/(p.width*p.height)));
  preview.width=Math.max(1,Math.round(p.width*s));
  preview.height=Math.max(1,Math.round(p.height*s));
  const ctx=preview.getContext('2d');
  $('stage').classList.toggle('transparent',p.color==='transparent');
  if(p.color!=='transparent'){ctx.fillStyle=p.color;ctx.fillRect(0,0,preview.width,preview.height);}
  ctx.scale(preview.width/p.width,preview.height/p.height);
  ctx.imageSmoothingQuality='high';
  items.forEach((item,i)=>drawPhoto(ctx,item.small,p,i));
}
function renderRows(force=false){
  const panel=$('rowControls'), controls=$('rowCounts');
  const enabled=options.mode==='rows' && !!items.length;
  panel.hidden=!enabled;
  $('setRows').setAttribute('aria-expanded',String(enabled));
  const counts=enabled?plan.rowCounts:[];
  const key=counts.join(',');
  if(!force && controls.dataset.counts===key)return;
  controls.dataset.counts=key;
  controls.replaceChildren();
  let used=0;
  counts.forEach((n,i)=>{
    used+=n;
    const row=document.createElement('div');row.className='rowGroup';
    const line=document.createElement('div');line.className='rowCount';
    const label=document.createElement('span');label.textContent='第 '+(i+1)+' 行 · '+n+' 张';
    const handle=document.createElement('button');handle.type='button';handle.className='rowHandle';
    handle.textContent='移动整行';
    handle.setAttribute('aria-label','移动第 '+(i+1)+' 行');
    handle.disabled=counts.length<2;
    bindDrag(handle,i,moveRow,{container:controls,selector:'.rowGroup',axis:'y',ghost:row});
    const stepper=document.createElement('div');stepper.className='stepper';
    for(const delta of [-1,1]){
      const b=document.createElement('button');b.type='button';
      b.textContent=delta<0?'−':'+';
      b.setAttribute('aria-label','第 '+(i+1)+' 行'+(delta<0?'减少':'增加')+'一张');
      b.disabled=delta<0?n<=1:used>=items.length;
      b.onclick=()=>{
        options.rowCounts=[...plan.rowCounts];
        options.rowCounts[i]+=delta;
        update();
        const renewed=controls.children[i]?.querySelectorAll('.stepper button')[delta<0?0:1];
        if(renewed && !renewed.disabled)renewed.focus({preventScroll:true});
      };
      stepper.append(b);
    }
    line.append(label,handle,stepper);row.append(line);
    const photos=document.createElement('div');photos.className='rowPhotos';
    for(let index=used-n;index<used;index++){
      const photo=document.createElement('button');photo.type='button';photo.className='rowPhoto';
      photo.setAttribute('aria-label','拖动第 '+(index+1)+' 张照片');
      const img=document.createElement('img');img.src=items[index].thumb;img.alt='';img.draggable=false;
      const id=document.createElement('span');id.textContent=index+1;
      photo.append(img,id);photos.append(photo);
      bindDrag(photo,index,movePhoto,{container:controls,selector:'.rowPhoto'});
    }
    row.append(photos);controls.append(row);
  });
}
$('setRows').onclick=()=>{
  options.mode=options.mode==='rows'?'auto':'rows';
  update();
};
function update(forceRows=false){
  for(const key of ['mode','fit','format','color','quality']){
    document.querySelectorAll('[data-'+key+']').forEach(b=>{
      b.setAttribute('aria-pressed',String(b.dataset[key]===(key==='format'?format:options[key])));
    });
  }
  $('custom').hidden=options.mode!=='custom';
  $('summary').textContent=document.querySelector('[data-mode="'+options.mode+'"]').textContent;
  $('less').disabled=options.cols<=1;
  $('more').disabled=options.cols>=999;
  if(options.color!=='transparent')$('color').value=options.color;
  const jpeg=document.querySelector('[data-format="jpeg"]');
  jpeg.disabled=options.color==='transparent';
  jpeg.querySelector('span').textContent=jpeg.disabled?'需底色':({original:'最高',hd:'优质',compact:'精简'})[options.quality];
  $('color').parentElement.classList.toggle('chosen',!document.querySelector('[data-color][aria-pressed=true]'));
  for(const key of ['gap','edge','radius']){
    $(key).value=options[key];
    $(key).style.setProperty('--fill',100*options[key]/Number($(key).max)+'%');
    document.querySelector('output[for="'+key+'"]').textContent=options[key]+'%';
  }
  if(!items.length){renderRows();renderPreviewTargets();return;}
  plan=layout(items,options);
  renderRows(forceRows);
  draw(plan);
  renderPreviewTargets();
  const limited=budget(plan,format,mobile,low)<1;
  $('target').classList.toggle('warn',limited);
  const arrangement=options.mode==='rows' ? plan.rows+' 行 · 共 '+items.length+' 张' : plan.rows+' 行 × '+plan.cols+' 列';
  $('target').textContent=arrangement+' · 预计 '+sizeLabel(plan)+' 像素'+(limited?'（超出建议尺寸）':'');
}
$('toggle').onclick=()=>{
  const opening=$('options').hidden;
  $('toggle').setAttribute('aria-expanded',String(opening));$('options').hidden=!opening;
  document.body.classList.toggle('optionsOpen',opening);
  if(matchMedia('(max-width:920px)').matches) requestAnimationFrame(()=>{
    if(opening)$('options').scrollIntoView({block:'start',behavior:'auto'});
    else window.scrollTo(0,0);
  });
};
for(const [value,name] of [['#ffffff','白色'],['#000000','黑色'],['#e8f5ff','天空蓝'],['#ffdfeb','樱花粉'],['transparent','透明背景（PNG）']]){
  const button=document.createElement('button');
  button.dataset.color=value;button.style.backgroundColor=value;
  button.setAttribute('aria-label',name);button.title=name;
  $('swatches').insertBefore(button,$('color').parentElement);
}
for(const key of ['mode','format','fit','color','quality']){
  document.querySelectorAll('[data-'+key+']').forEach(b=>b.onclick=()=>{
    if(key==='format')format=b.dataset.format;
    else options[key]=b.dataset[key];
    if(options.color==='transparent' && format!=='png'){
      format='png';toast('透明背景已切换为无损 PNG。');
    }
    update();
  });
}
for(const key of ['gap','edge','radius','color'])$(key).oninput=()=>{
  options[key]=key==='color'?$(key).value:Number($(key).value);update();
};
function setCols(n){
  options.cols=Math.min(999,Math.max(1,Math.floor(n||1)));$('cols').value=options.cols;update();
}
$('cols').oninput=()=>{if($('cols').value)setCols(Number($('cols').value));};
$('cols').onchange=()=>setCols(Number($('cols').value));
$('less').onclick=()=>setCols(options.cols-1);
$('more').onclick=()=>setCols(options.cols+1);
$('reset').onclick=()=>{options={...defaults};format='png';$('cols').value=options.cols;update();};
$('expand').onclick=preview.onclick=()=>show({items,plan,preview,mobile});

$('make').onclick=async()=>{
  if(!items.length||job)return;
  let factor=budget(plan,format,mobile,low), output=plan;
  if(factor<1){
    output=layout(items,options,factor);
    if(!await ask('拼图尺寸较大','原尺寸为 '+sizeLabel(plan)+' 像素，可能超出当前设备的内存或格式限制。是否改为 '+sizeLabel(output)+' 像素？取消后可减少照片或调整排版。','按建议尺寸生成'))return;
  }
  for(;;){
    const signal=start('正在生成拼图');
    let blob,failed=false;
    try{
      progress(0,'正在读取原图');
      await pause();
      blob=await exportImage({files:items.map(i=>i.file),plan:output,format,mobile,quality:options.quality},rows=>{
        const n=Math.min(99,Math.floor(rows/output.height*100));
        progress(n,rows===output.height?'正在封装图片…':'已合成 '+rows+' / '+output.height+' 像素行');
      },signal);
      if(!blob?.size)throw Error('empty');
      progress(100,'生成完成');
      await pause();
    }catch{failed=true;}
    finally{end();}
    if(signal.aborted)return;
    if(!failed){draw(output);show({blob,plan:output,preview,items,mobile});return;}
    if(output.width*output.height<2000000){toast('生成失败，请检查原图，或换用系统浏览器再试。');return;}
    factor*=.7;
    const smaller=layout(items,options,factor);
    if(!await ask('本次生成未完成','浏览器可能没有足够的可用内存。当前为 '+sizeLabel(output)+' 像素，是否改为 '+sizeLabel(smaller)+' 像素重试？','缩小并重试'))return;
    output=smaller;
  }
};

refresh();

$('viewer').addEventListener('close',()=>{if(plan)draw(plan);});
$('another').onclick=async()=>{
  if(!await ask('制作新的拼图？','请确认已保存成品。继续后会清空本次照片和设置。','开始新拼图'))return;
  $('viewer').close();
  items.forEach(disposeItem);items=[];format='png';options={...defaults};
  document.body.classList.remove('optionsOpen');
  $('options').hidden=true;$('toggle').setAttribute('aria-expanded','false');
  $('cols').value=options.cols;
  refresh();window.scrollTo(0,0);
};
window.addEventListener('pagehide',e=>{
  if(!e.persisted){job?.abort();items.forEach(disposeItem);items=[];}
});
