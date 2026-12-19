import {render} from './export.js';
self.onmessage=async ({data})=>{
  try{
    const blob=await render(data,rows=>self.postMessage({rows}));
    self.postMessage({blob});
  }catch(e){self.postMessage({error:e.message||'render'});}
};
self.postMessage({ready:true});
