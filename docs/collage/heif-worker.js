// A one-shot worker bounds the lifetime of the WASM heap, even on decode errors.
importScripts('../vendor/libheif.js');
self.onmessage = async ({data:{file,limit}}) => {
  try {
    const lib = await (typeof libheif === 'function' ? libheif() : libheif);
    const decoder = new lib.HeifDecoder();
    const list = decoder.decode(new Uint8Array(await file.arrayBuffer()));
    // The 1.19.8 wrapper's is_primary() calls an unbound symbol.
    const src = list.find(i=>lib.heif_image_handle_is_primary_image?.(i.handle)) || list[0];
    if (!src) throw Error();
    const width = src.get_width(), height = src.get_height();
    if(width*height>limit){self.postMessage({error:'large'});return;}
    const data = new Uint8ClampedArray(width*height*4);
    const pixels = await new Promise(resolve=>src.display({width,height,data},resolve));
    if(!pixels) throw Error();
    self.postMessage({width,height,data:pixels.data},[pixels.data.buffer]);
  } catch { self.postMessage({error:'format'}); }
};
