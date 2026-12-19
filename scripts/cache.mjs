import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import path from 'node:path';

const root=fileURLToPath(new URL(process.argv.includes('--release')?'../dist/':'../docs/',import.meta.url));
const files=readdirSync(root,{recursive:true}).map(p=>p.replaceAll('\\','/'))
  .filter(p=>/\.(?:js|css|html|webmanifest|svg|png|webp)$/.test(p)&&p!=='sw.js').sort();
const template=readFileSync(new URL('./worker.txt',import.meta.url),'utf8');
const hash=createHash('sha256').update(template);
for(const file of files) hash.update(file).update(readFileSync(path.join(root,file)));
const version=hash.digest('hex').slice(0,14);
const result=template.replace('__VERSION__',version).replace('__FILES__',JSON.stringify(files,null,2));
if(process.argv.includes('--check')){
  if(readFileSync(path.join(root,'sw.js'),'utf8')!==result)throw Error('请运行 node scripts/cache.mjs 并提交新的 docs/sw.js');
}else writeFileSync(path.join(root,'sw.js'),result);
console.log('离线版本',version,files.length,'个资源');
