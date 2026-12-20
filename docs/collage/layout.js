// Geometry is expressed in final-image pixels. Neither CSS size nor DPR enters export.
export const defaults = {
  mode: 'auto', cols: 3, gap: 0, edge: 0, radius: 0,
  color: '#ffffff', fit: 'contain', quality: 'original'
};

export function columns(n, ratio, opts) {
  if (opts.mode === 'horizontal') return n;
  if (opts.mode === 'vertical') return 1;
  if (opts.mode === 'custom') return Math.max(1, Math.min(n, Math.round(opts.cols) || 1));
  if (opts.mode === 'grid') return Math.ceil(Math.sqrt(n));
  if (n === 2 || n === 3) return ratio > 1 ? 1 : n;
  if (n === 4 || n === 9) return Math.sqrt(n);
  if (n === 6 || n === 12 || n === 20) {
    const k = Math.floor(Math.sqrt(n));
    return ratio > 1 ? k : n / k;
  }
  let best = 1, min = Infinity;
  for (let c = 1; c <= n; c++) {
    const rows = Math.ceil(n / c);
    const empty = (c * rows - n) / n;
    const score = Math.abs(Math.log(c * ratio / rows)) + 1.65 * empty;
    if (score <= min + 1e-9) { best = c; min = score; }
  }
  return best;
}

export function layout(items, options, scale = 1) {
  if (!items.length) return null;
  const o = {...defaults, ...options};
  const w = items.reduce((a, p) => Math.max(a, p.w), 0);
  const h = items.reduce((a, p) => Math.max(a, p.h), 0);
  const ratio = Math.exp(items.reduce((s, item) => s + Math.log(item.w/item.h), 0) / items.length);
  const standardCols = columns(items.length, Math.min(2.5,Math.max(.4,ratio)), o);
  const rowCounts = [];
  for(let remaining=items.length;remaining>0;){
    const requested=o.mode==='rows' ? (Math.floor(o.rowCounts?.[rowCounts.length])||3) : standardCols;
    const count=Math.min(remaining,Math.max(1,requested));
    rowCounts.push(count);remaining-=count;
  }
  const cols=rowCounts.reduce((max,n)=>Math.max(max,n),1), rows=rowCounts.length;
  const longest = Math.max(cols*w + (cols-1)*Math.round(Math.min(w,h)*o.gap/100),
                           rows*h + (rows-1)*Math.round(Math.min(w,h)*o.gap/100))
                 + 2*Math.round(Math.min(w,h)*o.edge/100);
  const target = {hd:4096, compact:2048}[o.quality];
  if(target) scale *= Math.min(1,target/longest);
  const W = Math.max(1, Math.round(w * scale)), H = Math.max(1, Math.round(h * scale));
  const gap = Math.round(Math.min(W,H)*o.gap/100);
  const edge = Math.round(Math.min(W,H)*o.edge/100);
  const width = cols*W + (cols-1)*gap + 2*edge;
  const height = rows*H + (rows-1)*gap + 2*edge;
  let row=0, column=0;
  const boxes = items.map(({w,h}) => {
    const offset = Math.floor((cols-rowCounts[row])*(W+gap)/2);
    const left = edge + offset + column*(W+gap), top = edge + row*(H+gap);
    if(++column===rowCounts[row]){row++;column=0;}
    const factor = o.fit === 'cover' ? Math.max(W/w,H/h) : Math.min(W/w,H/h);
    const dw = Math.max(1,Math.round(w*factor)), dh = Math.max(1,Math.round(h*factor));
    const x = left+Math.floor((W-dw)/2), y = top+Math.floor((H-dh)/2);
    return {left,top,x,y,dw,dh};
  });
  return {cols,rows,rowCounts,W,H,gap,edge,width,height,boxes,color:o.color,radius:o.radius};
}

// Keep draw coordinates stable across strips, including on crop boundaries.
export function drawPhoto(ctx, source, plan, i) {
  const {left,top,x,y,dw,dh} = plan.boxes[i];
  ctx.save();
  ctx.beginPath();
  const l=Math.max(left,x), t=Math.max(top,y);
  const r=Math.min(left+plan.W,x+dw), b=Math.min(top+plan.H,y+dh);
  const k=Math.min(r-l,b-t)*plan.radius/100;
  if(k>0){
    ctx.moveTo(l+k,t);
    ctx.arcTo(r,t,r,b,k); ctx.arcTo(r,b,l,b,k);
    ctx.arcTo(l,b,l,t,k); ctx.arcTo(l,t,r,t,k);
    ctx.closePath();
  }else ctx.rect(left,top,plan.W,plan.H);
  ctx.clip();
  ctx.drawImage(source,x,y,dw,dh);
  ctx.restore();
}

export function budget(plan, format, mobile, lowMemory) {
  // These limits protect compressed output, decoder and photo-viewer memory.
  const maxArea = lowMemory ? 60e6 : mobile ? 116e6 : 280e6;
  const side = format === 'jpeg' ? 65500 : 96000;
  const factor = Math.min(1,side/plan.width,side/plan.height,Math.sqrt(maxArea/(plan.width*plan.height)));
  return factor < 1 ? factor * 0.996 : 1;
}

export const sizeLabel = p => p.width + ' × ' + p.height;
export const fileSize = b => b < 1048576 ? (b / 1024).toFixed(1)+' KB' : (b / 1048576).toFixed(2)+' MB';
