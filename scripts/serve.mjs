import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';
const dir=path.resolve(fileURLToPath(new URL('../dist/',import.meta.url)));
const port=Number(process.env.PORT)||4177;
const mime={js:'text/javascript',html:'text/html',css:'text/css',png:'image/png',webp:'image/webp',svg:'image/svg+xml',webmanifest:'application/manifest+json',txt:'text/plain'};
http.createServer((req,res)=>{
 const prefix='/cancan-toolbox/',url=new URL(req.url,'http://localhost');
 const p=path.resolve(dir,decodeURIComponent(url.pathname.slice(prefix.length))||'index.html');
 if(!url.pathname.startsWith(prefix)||!p.startsWith(dir+path.sep)||!fs.existsSync(p)||!fs.statSync(p).isFile()){res.writeHead(404).end('404');return}
 res.writeHead(200,{'Content-Type':(mime[p.split('.').pop()]||'application/octet-stream')+'; charset=utf-8','Cache-Control':'no-cache'});
 fs.createReadStream(p).pipe(res);
}).listen(port,'127.0.0.1',()=>console.log('http://127.0.0.1:'+port+'/cancan-toolbox/'));


