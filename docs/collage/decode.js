export const pause = () => new Promise(r=>setTimeout(r,0));
export const release = source => {
  if (!source) return;
  if (source.close) source.close();
  else if(source.tagName==='IMG'){ source.removeAttribute('src'); }
  else source.width=source.height=1;
};

export function surface(w,h,read=false,opaque=false){
  const cv=typeof document==='undefined' ? new OffscreenCanvas(w,h) : document.createElement('canvas');
  cv.width=w;cv.height=h;
  const ctx=cv.getContext('2d',{alpha:!opaque,willReadFrequently:read});
  if(!ctx) throw Error('canvas');
  ctx.imageSmoothingEnabled=true;
  ctx.imageSmoothingQuality='high';
  return ctx;
}

export const dimensions = source => ({
  w:source.naturalWidth || source.width, h:source.naturalHeight || source.height
});

async function heif(file,limit,signal){
  if(signal?.aborted)throw new DOMException('已取消','AbortError');
  const entry=typeof document==='undefined'
    ? new URL('./heif-worker.js',import.meta.url)
    : new URL('./collage/heif-worker.js',document.baseURI);
  const worker = new Worker(entry);
  let timeout,stop;
  try{
    const result=await new Promise((resolve,reject)=>{
      stop=()=>reject(new DOMException('已取消','AbortError'));
      signal?.addEventListener('abort',stop,{once:true});
      timeout=setTimeout(()=>reject(Error('heif')),60000);
      worker.onmessage=e=>resolve(e.data);
      worker.onerror=()=>reject(Error('heif'));
      worker.postMessage({file,limit});
    });
    if(result.error) throw Error(result.error);
    const pixels=new ImageData(result.data,result.width,result.height);
    if(typeof createImageBitmap==='function') return await createImageBitmap(pixels);
    const ctx=surface(result.width,result.height);
    ctx.putImageData(pixels,0,0);
    return ctx.canvas;
  }finally { clearTimeout(timeout);worker.terminate();signal?.removeEventListener('abort',stop); }
}

async function asImage(file){
  const url=URL.createObjectURL(file);
  try{
    const img=new Image();
    img.decoding='async';
    await new Promise((resolve,reject)=>{
      img.onload=resolve;
      img.onerror=()=>reject(Error('format'));
      img.src=url;
    });
    return img;
  }finally{ URL.revokeObjectURL(url); }
}

// Read encoded dimensions where possible before allocating the decoder's full raster.
async function inspect(file) {
  const b=new DataView(await file.slice(0,262144).arrayBuffer());
  if(b.byteLength<12) throw Error('format');
  const id=b.getUint32(0);
  if(id===0x89504e47 && b.byteLength>=24) return [b.getUint32(16),b.getUint32(20)];
  if(id===0x52494646 && b.getUint32(8)===0x57454250) {
    if(b.byteLength>=30 && b.getUint32(12)===0x56503858)
      return [1+(b.getUint32(24,true)&0xffffff),1+(b.getUint32(26,true)>>>8)];
    return [];
  }
  if(b.getUint16(0)===0xffd8){
    let p=2;
    while(p+9<b.byteLength && b.getUint8(p)===0xff){
      const marker=b.getUint8(p+1);
      if(marker===255){p++;continue;}
      if(marker===218 || marker===217)break;
      if([192,193,194,195,197,198,199,201,202,203,205,206,207].includes(marker))
        return [b.getUint16(p+7),b.getUint16(p+5)];
      p+=2+b.getUint16(p+2);
    }
    return [];
  }
  if(b.getUint32(4)===0x66747970) return 'heif';
  throw Error('format');
}

export async function decode(file, mobile=false, signal) {
  const meta=await inspect(file);
  const limit=mobile ? 52e6 : 106e6;
  if(meta[0]*meta[1]>limit) throw Error('large');
  let source;
  try{
    if(typeof createImageBitmap==='function'){
      // Modern decoders apply EXIF orientation including mirrors. Never rotate twice.
      try{source=await createImageBitmap(file,{imageOrientation:'from-image'});}
      catch{ if(typeof document!=='undefined') source=await asImage(file); else throw Error('native'); }
    }else source=await asImage(file);
  }catch{
    if(meta!=='heif') throw Error('format');
    source=await heif(file,mobile ? 25e6 : 55e6,signal);
  }
  const {w,h}=dimensions(source);
  if(!w || !h || w*h>limit || (meta[0]*meta[1] && w*h!==meta[0]*meta[1])){
    release(source); throw Error('large');
  }
  return source;
}

export async function prepare(file,mobile,count,signal) {
  const original=await decode(file,mobile,signal);
  try{
    const {w,h}=dimensions(original);
    const scale=Math.min(1,(count>40?320:count>12?480:720)/Math.max(w,h));
    const ctx=surface(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)));
    ctx.drawImage(original,0,0,ctx.canvas.width,ctx.canvas.height);
    const small=ctx.canvas;
    const blob=await new Promise(resolve=>small.toBlob(resolve,'image/png'));
    if(!blob){release(small);throw Error('canvas');}
    return {file,w,h,small,thumb:URL.createObjectURL(blob)};
  } finally { release(original); }
}

export function disposeItem(item) {
  URL.revokeObjectURL(item.thumb);
  release(item.small);
}
