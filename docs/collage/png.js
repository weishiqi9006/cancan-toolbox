// 每个 IDAT 均取自同一个连续的 zlib 流，可分段编码 RGB 和透明 RGBA。
import {Zlib} from '../libs/zlib.js';
const table = Uint32Array.from({length:256}, (_,i)=>{
  for(let j=0;j<8;j++) i = (i&1) ? 0xedb88320 ^ (i>>>1) : i>>>1;
  return i;
});
function u32(n){
  return new Uint8Array([n>>>24,n>>>16,n>>>8,n]);
}
function chunk(type,data){
  const tag = new TextEncoder().encode(type);
  let crc = -1;
  for(const buf of [tag,data]) {
    for(let i=0;i<buf.length;i++) crc = table[(crc^buf[i])&255]^(crc>>>8);
  }
  return [u32(data.length),tag,data,u32(~crc)];
}

function portable(emit){
  const stream=new Zlib({level:4}, bytes=>{if(bytes.length)emit(bytes);});
  return {write:bytes=>stream.push(bytes,false),close:()=>stream.push(new Uint8Array(),true)};
}
export function pngStream(width,height,alpha=false){
  const head=new Uint8Array([...u32(width),...u32(height),8,alpha?6:2,0,0,0]);
  let parts=[new Uint8Array([137,80,78,71,13,10,26,10]),...chunk('IHDR',head)];
  const blocks=[];
  let pending=0;
  function flush(){
    blocks.push(new Blob(parts));
    parts=[];pending=0;
  }
  function emit(bytes){
    parts.push(...chunk('IDAT',bytes));
    pending+=bytes.byteLength;
    if(pending>=1048576)flush();
  }
  let writer,done;
  if(typeof CompressionStream==='function'){
    const stream=new CompressionStream('deflate');
    writer=stream.writable.getWriter();
    const reader=stream.readable.getReader();
    done=(async()=>{
      while(true){
        const packet=await reader.read();
        if(packet.done)break;
        emit(packet.value);
      }
    })();
    done.catch(()=>{});
  } else writer=portable(emit);

  return {
    async write(rgba,rows){
      const bytes=new Uint8Array(rows*(width*(alpha?4:3)+1));
      let p=0,k=0;
      for(let y=0;y<rows;y++){
        bytes[p++]=1; // Sub, without quantization
        let r=0,g=0,b=0,a=0;
        for(let x=0;x<width;x++,k+=4){
          bytes[p++]=rgba[k]-r; bytes[p++]=rgba[k+1]-g; bytes[p++]=rgba[k+2]-b;
          if(alpha){bytes[p++]=rgba[k+3]-a; a=rgba[k+3];}
          r=rgba[k];g=rgba[k+1];b=rgba[k+2];
        }
      }
      await writer.write(bytes);
    },
    async finish(){
      await writer.close();
      await done;
      parts.push(...chunk('IEND',new Uint8Array()));
      flush();
      return new Blob(blocks,{type:'image/png'});
    }
  };
}
