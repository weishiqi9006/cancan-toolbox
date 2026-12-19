import {decode, dimensions, pause, release, surface} from './decode.js';
import {drawPhoto} from './layout.js';
import {pngStream} from './png.js';
import {JPEGEncoder} from '../vendor/jpeg.js';

function jpegStream(w,h,quality) {
  const jpg=new JPEGEncoder(quality);
  jpg.begin(w,h);
  const parts=[];
  return {
    write(pixels,rows){
      const step=Math.max(8,8*Math.floor(160000/(w*8)));
      for(let y=0;y<rows;y+=step) {
        const n=Math.min(step,rows-y);
        parts.push(jpg.write(pixels.subarray(y*w*4,(y+n)*w*4),w,n));
      }
      if(parts.length>18) parts.splice(0,parts.length,new Blob(parts));
    },
    finish(){parts.push(jpg.finish());return new Blob(parts,{type:'image/jpeg'});}
  };
}

// Only File objects cross this boundary. No reduced previews can reach the encoder.
export async function render({files,plan,format,mobile,quality='original'},report,signal) {
  const {width,height,boxes,W,H}=plan;
  const alpha=plan.color==='transparent';
  if(alpha && format!=='png')throw Error('透明背景需要 PNG');
  const writer=format==='png'?pngStream(width,height,alpha):jpegStream(width,height,{original:100,hd:96,compact:88}[quality]);
  const inPage=typeof document!=='undefined';
  const limit=mobile?1500000:3900000;
  const step=Math.max(8,Math.min(2048,8*Math.floor(limit/(width*8))));
  const pinned=new Map();
  let cachePixels=0;
  const cacheLimit=mobile?14e6:40e6;
  const abort=()=>{if(signal?.aborted) throw new DOMException('已取消','AbortError');};
  let ctx;
  try{
    // Two-dimensional tiling keeps the actual canvas under common per-side limits.
    const tileWidth=Math.min(width,8192);
    ctx=surface(tileWidth,step,true,!alpha);
    for(let y=0;y<height;y+=step) {
      abort();
      const rows=Math.min(step,height-y);
      for(const [i,src] of pinned){
        if(boxes[i].top+H<=y){
          const {w,h}=dimensions(src);
          cachePixels-=w*h;pinned.delete(i);release(src);
        }
      }
      let pixels=tileWidth<width?new Uint8ClampedArray(width*rows*4):null;
      for(let x=0;x<width;x+=tileWidth){
        const cols=Math.min(tileWidth,width-x);
        ctx.setTransform(1,0,0,1,0,0);
        if(alpha) ctx.clearRect(0,0,cols,rows);
        else {
          ctx.fillStyle=plan.color;
          ctx.fillRect(0,0,cols,rows);
        }
        ctx.translate(-x,-y);
        for(let i=0;i<boxes.length;i++){
          const b=boxes[i];
          if(b.top>=y+rows || b.top+H<=y || b.left>=x+cols || b.left+W<=x) continue;
          if(b.y>=y+rows || b.y+b.dh<=y || b.x>=x+cols || b.x+b.dw<=x) continue;
          abort();
          const src=pinned.get(i)||await decode(files[i],mobile,signal);
          const {w,h}=dimensions(src);
          if(!pinned.has(i) && cachePixels+w*h<=cacheLimit && (b.top+H>y+rows || b.left+W>x+cols)){
            pinned.set(i,src);cachePixels+=w*h;
          }
          try{ drawPhoto(ctx,src,plan,i); }
          finally{if(!pinned.has(i))release(src);}
        }
        const tile=ctx.getImageData(0,0,cols,rows).data;
        if(!pixels)pixels=tile;
        else for(let j=0;j<rows;j++) pixels.set(tile.subarray(j*cols*4,(j+1)*cols*4),(j*width+x)*4);
      }
      if(inPage)await pause();
      const batch=8*Math.max(1,Math.floor((inPage?110000:520000)/(8*width)));
      for(let row=0;row<rows;row+=batch){
        abort();
        const n=Math.min(batch,rows-row);
        await writer.write(pixels.subarray(row*width*4,(row+n)*width*4),n);
        report(y+row+n);
        if(inPage)await pause();
      }
    }
    return await writer.finish();
  }finally{
    pinned.forEach(release);
    if(ctx)release(ctx.canvas);
  }
}
