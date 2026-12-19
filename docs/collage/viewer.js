import {sizeLabel, fileSize, drawPhoto} from './layout.js';
import {decode, release} from './decode.js';

const $=id=>document.getElementById(id);
const view=$('viewer'), box=$('viewport'), image=$('result'), overlay=$('detail');
const points=new Map();
let record, x=0,y=0,z=1,fit=1,start,tap,detailTimer,epoch=0,busy=false;
const clamp=(v,min,max)=>Math.max(min,Math.min(v,max));
const wechat=/MicroMessenger/i.test(navigator.userAgent);
const apple=/iPhone|iPad|iPod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);

function reset(){
  if(!record||!box.clientWidth||!box.clientHeight)return;
  const {width,height}=record.plan;
  fit=Math.min(box.clientWidth/width,box.clientHeight/height);
  z=1;x=0;y=0;paint();
}

function paint(){
  if(!record)return;
  const {width,height}=record.plan;
  const w=width*fit*z,h=height*fit*z;
  const dx=Math.max(0,(w-box.clientWidth)/2), dy=Math.max(0,(h-box.clientHeight)/2);
  x=clamp(x,-dx,dx);y=clamp(y,-dy,dy);
  image.style.width=w+'px';image.style.height=h+'px';
  image.style.transform='translate(' + ((box.clientWidth-w)/2+x)+'px,'+((box.clientHeight-h)/2+y)+'px)';
  $('zoom').textContent=Math.round(z*100)+'%';
  $('zoomOut').disabled=z<=1;
  $('zoomIn').disabled=z>=maximum();
  epoch++;overlay.hidden=true;image.style.visibility='visible';
  clearTimeout(detailTimer);
  if(record.tiled && z>1.01) detailTimer=setTimeout(details,150);
}

// Very large exports can exceed an image element's decoded-pixel limit. Redraw
// just the visible region from the source files without decoding the whole PNG.
async function details(){
  if(!record)return;
  if(busy){detailTimer=setTimeout(details,100);return;}
  busy=true;
  const token=epoch,{plan,files,mobile}=record;
  const w=box.clientWidth,h=box.clientHeight;
  const ratio=Math.min(devicePixelRatio||1,2,Math.sqrt(3300000/(w*h)));
  overlay.width=w*ratio;overlay.height=h*ratio;
  overlay.style.width=w+'px';overlay.style.height=h+'px';
  const ctx=overlay.getContext('2d');
  const k=fit*z, ox=(w-plan.width*k)/2+x, oy=(h-plan.height*k)/2+y;
  try{
    ctx.setTransform(ratio*k,0,0,ratio*k,ratio*ox,ratio*oy);
    if(plan.color!=='transparent'){ctx.fillStyle=plan.color;ctx.fillRect(0,0,plan.width,plan.height);}
    for(let i=0;i<files.length;i++){
      const b=plan.boxes[i];
      if(ox+b.left*k>w || oy+b.top*k>h || ox+(b.left+plan.W)*k<0 || oy+(b.top+plan.H)*k<0)continue;
      const src=await decode(files[i],mobile);
      try{
        if(token!==epoch)return;
        drawPhoto(ctx,src,plan,i);
      }finally{release(src);}
    }
    if(token===epoch){overlay.hidden=false; image.style.visibility="hidden";}
  }catch{overlay.hidden=true;}
  finally{busy=false;}
}

function maximum(){return Math.max(8,Math.min(128,2/fit));}
function zoom(factor,cx=0,cy=0){
  const next=clamp(z*factor,1,maximum());
  x=cx+(x-cx)*next/z;y=cy+(y-cy)*next/z;z=next;paint();
}
function gesture(){
  const [a,b]=[...points.values()];
  if(!a)return null;
  const rect=box.getBoundingClientRect();
  return {cx:(b?(a.x+b.x)/2:a.x)-rect.left-rect.width/2,
    cy:(b?(a.y+b.y)/2:a.y)-rect.top-rect.height/2,
    d:b?Math.hypot(a.x-b.x,a.y-b.y):0};
}
box.onpointerdown=e=>{
  if(e.button!==0)return;
  box.setPointerCapture(e.pointerId);points.set(e.pointerId,{x:e.clientX,y:e.clientY});
  start=gesture();
  if(points.size===1){
    if(tap && Date.now()-tap.t<300 && Math.hypot(tap.x-e.clientX,tap.y-e.clientY)<25){
      z>1?reset():zoom(2.5,start.cx,start.cy);tap=null;
    }else tap={t:Date.now(),x:e.clientX,y:e.clientY};
  }else tap=null;
};
box.onpointermove=e=>{
  if(!points.has(e.pointerId))return;
  points.set(e.pointerId,{x:e.clientX,y:e.clientY});
  const g=gesture();
  x+=g.cx-start.cx;y+=g.cy-start.cy;
  if(start.d&&g.d)zoom(g.d/start.d,g.cx,g.cy);else paint();
  start=g;
};
box.onpointercancel=box.onpointerup=box.onlostpointercapture=e=>{points.delete(e.pointerId);start=gesture();};
box.addEventListener('wheel',e=>{
  e.preventDefault();const rect=box.getBoundingClientRect();
  zoom(Math.exp(-e.deltaY*.002),e.clientX-rect.left-rect.width/2,e.clientY-rect.top-rect.height/2);
},{passive:false});
$('zoomIn').onclick=()=>zoom(1.5);
$('zoomOut').onclick=()=>zoom(1/1.5);
$('fitView').onclick=reset;
window.addEventListener('resize',reset);

function download(){
  const a=document.createElement('a');
  a.href=record.url;a.download=record.file.name;
  if(!('download' in a)){
    if(!$('saveSheet').open)longPress();
    else window.open(record.url,'_blank','noopener');
    return;
  }
  document.body.append(a);a.click();a.remove();
}
function longPress(){
  $('holdImage').src=record.url;
  $('saveNote').textContent='长按上方图片，选择「保存图片」。如果当前浏览器不支持，请下载文件或在系统浏览器中重新生成。';
  $('saveSheet').showModal();
}
$('holdImage').onerror=()=>{$('saveNote').textContent='当前浏览器无法显示这张大图，请用下载文件或系统分享保存。';};
$('saveSheet').onclose=()=>$('holdImage').removeAttribute('src');
async function share(){
  try{await navigator.share({files:[record.file]});}
  catch(e){if(e.name!=='AbortError' && record)longPress();}
}
$('save').onclick=()=>{
  if(wechat)longPress();
  else if(apple && record.shareable)share();
  else if(apple)longPress();
  else download();
};
$('download').onclick=download;
$('fallbackDownload').onclick=download;
$('hold').onclick=longPress;
$('share').onclick=share;

export function show({blob,plan,preview,items,mobile}){
  if(!plan)return;
  const url=blob?URL.createObjectURL(blob):null;
  const large=plan.width*plan.height>(mobile?22e6:52e6)||Math.max(plan.width,plan.height)>31000;
  record={plan,url,mobile,files:items.map(i=>i.file),tiled:large||!blob};
  if(blob){
    const ext=blob.type==='image/jpeg'?'jpg':'png';
    const file=new File([blob],'拼图-'+Date.now()+'.'+ext,{type:blob.type});
    record.file=file;
    try{record.shareable=!!navigator.share && !!navigator.canShare?.({files:[file]});}catch{record.shareable=false;}
    $('share').hidden=!record.shareable||apple;
    $('download').hidden=!wechat&&!apple;
    $('hold').hidden=wechat||(apple&&!record.shareable);
  }
  box.classList.toggle('alpha',plan.color==='transparent');
  $('celebrate').hidden=!blob;
  $('viewTitle').textContent=blob?'生成完成':'拼图预览';
  $('saveArea').hidden=!blob;
  const meta=sizeLabel(plan)+' 像素'+(blob?'  ·  '+(blob.type==='image/jpeg'?'JPEG':'PNG')+'  ·  '+fileSize(blob.size):'');
  $('metrics').textContent=meta;
  function usePreview(){
    image.onerror=null;
    record.tiled=true;
    image.src=preview.toDataURL('image/png');
    if(blob)$('metrics').textContent=meta+'（分块预览）';
  }
  if(record.tiled)usePreview();
  else{image.onerror=usePreview;image.src=url;}
  view.showModal();reset();requestAnimationFrame(reset);
}

view.onclose=()=>{
  epoch++; clearTimeout(detailTimer);points.clear();tap=null;
  image.onerror=null;image.removeAttribute('src');
  overlay.hidden=true;overlay.width=overlay.height=1;
  if(record?.url) URL.revokeObjectURL(record.url);
  record=null;
};
