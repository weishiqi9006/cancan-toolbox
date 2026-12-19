// 将关键样式和应用脚本放在同一次 HTML 响应中。独立 Worker 和装饰图均可按需加载。
import {build, transform} from 'esbuild';
import {readFileSync, writeFileSync, mkdirSync, copyFileSync, readdirSync, rmSync, lstatSync, existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {join,resolve} from 'node:path';

const project=fileURLToPath(new URL('../',import.meta.url));
const source=join(project,'docs'),dist=join(project,'dist');
if(existsSync(dist)){
  if(lstatSync(dist).isSymbolicLink()||resolve(dist)!==resolve(project,'dist'))throw Error('构建目录异常');
  rmSync(dist,{recursive:true});
}
for(const dir of ['','assets','vendor','libs','collage'])mkdirSync(join(dist,dir),{recursive:true});
const copy=p=>copyFileSync(join(source,p),join(dist,p));
for(const file of readdirSync(source,{recursive:true})){
  const p=file.replaceAll('\\','/');
  if(/^(assets\/[^/]+\.(svg|webp|png)|[\w/.-]+\.txt|manifest\.webmanifest|collage\/heif-worker\.js|vendor\/libheif\.js)$/.test(p))copy(p);
}
const read=p=>readFileSync(join(source,p),'utf8');
const common={bundle:true,write:false,minify:true,format:'esm',platform:'browser',target:['chrome89','safari15'],legalComments:'inline',charset:'utf8'};
async function bundle(p){
  const result=await build({...common,entryPoints:[join(source,p)]});
  return result.outputFiles[0].text;
}
const app=await bundle('app.js');
const worker=await bundle('collage/export-worker.js');
const css=(await transform(read('style.css'),{loader:'css',minify:true,charset:'utf8',target:common.target})).code;
const digest=createHash('sha256').update(app).digest('base64');
if(/<\/script/i.test(app)||/<\/style/i.test(css))throw Error('内嵌资源中出现意外结束标签');
const html=read('index.html')
  .replace('<link rel="stylesheet" href="./style.css">',()=>'<style>'+css+'</style>')
  .replace('<script type="module" src="./app.js"></script>',()=>'<script type="module">'+app+'</script>')
  .replace("script-src 'self'",()=> "script-src 'self' 'sha256-"+digest+"'");
writeFileSync(join(dist,'index.html'),html);
writeFileSync(join(dist,'collage/export-worker.js'),worker);
execFileSync(process.execPath,[join(project,'scripts/cache.mjs'),'--release'],{stdio:'inherit'});
console.log('页面、样式与核心程序合计',Buffer.byteLength(html),'字节');

