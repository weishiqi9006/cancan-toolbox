// 每个工具由独立模块初始化。哈希路由在项目子目录和离线模式下都能使用。
const tools={
  collage:{name:'一键拼图',init:()=>import('./collage/editor.js')}
};
const $=id=>document.getElementById(id);
const title=document.title;
document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>b.closest('dialog').close());
$('helpBtn').setAttribute('aria-label','使用帮助');
$('helpBtn').onclick=()=>$('helpDialog').showModal();
document.addEventListener('error',e=>{if(e.target instanceof HTMLImageElement && !e.target.closest('dialog'))e.target.hidden=true;},true);

async function route(){
  const key=location.hash.slice(1);
  const tool=Object.hasOwnProperty.call(tools,key)?tools[key]:null;
  document.title=tool?tool.name+' · '+title:title;
  document.body.classList.toggle('editing',!!tool);
  $('home').hidden=!!tool;
  document.querySelector('.brand').hidden=!!tool;
  document.querySelector('.goHome').hidden=!tool;
  const pageTitle=document.querySelector('.navTitle');
  pageTitle.hidden=!tool;
  if(tool)pageTitle.textContent=tool.name;
  for(const name of Object.keys(tools)) $(name).hidden=name!==key;
  $('retry').hidden=true;
  window.scrollTo(0,0);
  if(tool){
    const wait=setTimeout(()=>{$('retry').hidden=false;},12000);
    try{await tool.init();$('retry').hidden=true;}
    catch{$('retry').hidden=false;}
    finally{clearTimeout(wait);}
  }
}
window.addEventListener('hashchange',route);
route();

let installer,reg,reloading=false,triedRepair=false;
let offlineText='离线需要浏览器支持本地缓存，请在系统浏览器中通过 HTTPS 打开。';
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installer=e;});
window.addEventListener('appinstalled',()=>{installer=null;$('install').hidden=true;});
if(matchMedia('(display-mode: standalone)').matches||navigator.standalone)$('install').hidden=true;
function status(label,detail){
  $('cacheState').textContent=label;
  offlineText=detail;
  $('offlineInfo').textContent=offlineText;
}
function showInfo(){
  $('offlineInfo').textContent=offlineText;
  $('installDialog').showModal();
}
$('install').onclick=async()=>{
  if(!installer)return showInfo();
  try{await installer.prompt();await installer.userChoice;}
  catch{showInfo();}
  finally{installer=null;}
};
$('cacheBtn').onclick=showInfo;
function readyUpdate(){
  $('applyUpdate').hidden=false;
  status('有可用更新','新版已准备好。刷新会清除当前照片，请先保存拼图。也可以关闭所有工具箱页面，下次打开时自动使用新版。');
}
$('applyUpdate').onclick=()=>{
  if(document.body.classList.contains('hasPhotos')&&!window.confirm('刷新会清空当前照片和生成结果。已保存并继续更新？'))return;
  if(!reg?.waiting)return location.reload();
  reloading=true;reg.waiting.postMessage('update');
};
function checkCache(){
  if(reg?.waiting)return readyUpdate();
  reg?.active?.postMessage('status');
}
if(navigator.serviceWorker && window.isSecureContext){
  status('正在准备离线使用','首次缓存需要网络。可以先使用拼图，待此处显示「可离线使用」后再断网。');
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
    if(reloading)location.reload();
    else checkCache();
  });
  navigator.serviceWorker.addEventListener('message',e=>{
    if(e.data?.type!=='cache')return;
    if(reg?.waiting)return readyUpdate();
    if(e.data.ready && e.data.complete!==false)status('可离线使用','拼图程序与 HEIC 解码组件已经缓存。保留此浏览器的网站数据，即可离线打开并拼图。缓存中没有你的照片。');
    else if(navigator.onLine&&!triedRepair){
      triedRepair=true;reg?.active?.postMessage('repair');
    }else if(e.data.ready)status('可离线使用','拼图及 HEIC 已缓存，部分辅助组件暂时不可用，仍可在本机生成。');
    else if(e.data.basic)status('普通拼图已缓存','已能离线拼接 JPG、PNG 和 WebP。HEIC 兼容组件尚未缓存，请在网络稳定时重新打开。');
    else status('离线资源未齐','当前浏览器尚未缓存全部组件。联网重新打开可再次尝试，普通照片仍可拼图。');
  });
  navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(r=>{
    reg=r;
    function watch(){
      const sw=r.installing;
      sw?.addEventListener('statechange',()=>{
        if(sw.state==='installed' && r.waiting && r.active)readyUpdate();
        if(sw.state==='redundant' && !r.active)status('离线资源未齐','网络或存储空间不足，请稍后联网刷新再试。');
      });
    }
    watch();r.addEventListener('updatefound',watch);
    navigator.serviceWorker.ready.then(checkCache);
    window.addEventListener('online',()=>{r.update().catch(()=>{});r.active?.postMessage('repair');});
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkCache();});
  }).catch(()=>status('离线使用说明','浏览器未能启用离线缓存，请在非隐私窗口中联网刷新。'));
}

