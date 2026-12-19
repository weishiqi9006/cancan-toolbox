export async function exportImage(input,onProgress,signal) {
  const fallback=async()=>{
    const {render}=await import('./export.js');
    return render(input,onProgress,signal);
  };
  if(!globalThis.Worker || !globalThis.OffscreenCanvas || !globalThis.createImageBitmap) return fallback();
  let worker, onabort;
  try{
    worker=new Worker(new URL('./export-worker.js',import.meta.url),{type:'module'});
    return await new Promise((resolve,reject)=>{
      onabort=()=>reject(new DOMException('已取消','AbortError'));
      signal.addEventListener('abort',onabort,{once:true});
      worker.onmessage=({data})=>{
        if(data.blob)resolve(data.blob);
        else if(data.error)reject(Error(data.error));
        else onProgress(data.rows);
      };
      worker.onerror=()=>reject(Error('worker'));
      worker.postMessage(input);
    });
  }catch(error){
    if(signal.aborted)throw error;
    if(error.message==='large')throw error;
    // Some WebViews support canvas on the main thread but not in workers.
    worker?.terminate();
    return fallback();
  }finally{
    worker?.terminate();
    if(onabort)signal.removeEventListener('abort',onabort);
  }
}
