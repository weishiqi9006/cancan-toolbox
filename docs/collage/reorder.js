const strip=document.getElementById('strip');
const move=document.getElementById('move');

export function thumbnails(items,remove,reorder,replace){
  strip.replaceChildren();
  items.forEach((item,i)=>{
    const thumb=document.createElement('div');
    thumb.className='thumb';
    thumb.innerHTML='<button class="reorder"><img alt="" draggable="false"><span></span></button><button class="remove"><svg><use href="#close"/></svg></button>';
    const sort=thumb.firstElementChild,del=thumb.lastElementChild;
    sort.setAttribute('aria-label','移动或替换第 '+(i+1)+' 张照片');
    sort.querySelector('img').src=item.thumb;
    sort.querySelector('span').textContent=i+1;
    del.setAttribute('aria-label','删除第 '+(i+1)+' 张照片');
    del.onclick=()=>remove(i);
    sort.oncontextmenu=e=>e.preventDefault();
    bindDrag(sort,i,reorder);
    sort.onclick=e=>{
      if(e.detail>0 && sort.suppress)return;
      document.getElementById('replace').onclick=()=>{move.close();replace(i);};
      document.getElementById('destinations').hidden=items.length<2;
      const places=document.getElementById('places');
      document.getElementById('moveTitle').textContent='第 '+(i+1)+' 张照片';
      places.replaceChildren();
      items.forEach((_,j)=>{
        const option=document.createElement('button');
        option.textContent=j+1;option.disabled=j===i;
        option.onclick=()=>{move.close();reorder(i,j);};
        places.append(option);
      });
      move.showModal();
    };
    strip.append(thumb);
  });
}

export function bindDrag(button,index,reorder,{container=strip,selector='',axis='x',ghost:ghostSource=null,makeGhost=null,dropWithin=false,passVertical=false}={}){
  let drag,timer,frame;
  const targets=()=>selector?Array.from(container.querySelectorAll(selector)):Array.from(container.children);
  const clearTargets=()=>targets().forEach(el=>el.classList.remove('destination'));
  button.oncontextmenu=e=>e.preventDefault();
  button.onpointerdown=e=>{
    if(e.button!==0 || !e.isPrimary || drag)return;
    button.suppress=false;
    button.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,x:e.clientX,y:e.clientY,startX:e.clientX,startY:e.clientY,scroll:strip.scrollLeft,target:index};
    timer=setTimeout(lift,e.pointerType==='mouse'?170:340);
  };
  function lift(){
    if(!drag)return;
    button.suppress=true;
    const source=ghostSource || (selector ? button : button.parentNode);
    const rect=source.getBoundingClientRect();
    drag.ghost=makeGhost?makeGhost():source.cloneNode(true);
    drag.ghost.style.width=rect.width+'px';drag.ghost.style.height=rect.height+'px';
    drag.ghost.classList.add('dragging');
    drag.ghost.setAttribute('aria-hidden','true');
    document.body.append(drag.ghost);
    if(navigator.vibrate)try{navigator.vibrate(14);}catch{}
    tick();
  }
  function tick(){
    if(!drag?.ghost)return;
    const {ghost,x,y}=drag;
    ghost.style.left=x-ghost.offsetWidth/2+'px';ghost.style.top=y-ghost.offsetHeight/2+'px';
    if(!selector){
      const r=strip.getBoundingClientRect();
      if(x>r.right-20)strip.scrollLeft+=6;
      else if(x<r.left+20)strip.scrollLeft-=6;
    }else{
      if(y<60)window.scrollBy(0,-8);
      else if(y>window.innerHeight-65)window.scrollBy(0,8);
    }
    const candidates=targets();
    let best=Infinity;
    candidates.forEach((el,j)=>{
      const t=el.getBoundingClientRect(),dx=x-(t.left+t.width/2),dy=y-(t.top+t.height/2);
      const dist=axis==='y'?Math.abs(dy):selector?Math.hypot(dx,dy):Math.abs(dx);
      if(dist<best){best=dist;drag.target=j;}
      el.classList.remove('destination');
    });
    candidates[drag.target]?.classList.add('destination');
    frame=requestAnimationFrame(tick);
  }
  button.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    const prevY=drag.y;
    drag.x=e.clientX;drag.y=e.clientY;
    if(drag.ghost)return;
    if(Math.hypot(drag.x-drag.startX,drag.y-drag.startY)>6){
      clearTimeout(timer);
      if(e.pointerType==='mouse'){lift();return;}
      button.suppress=true;
    }
    if(button.suppress && !selector)strip.scrollLeft=drag.scroll+drag.startX-e.clientX;
    else if(button.suppress && passVertical)window.scrollBy(0,prevY-e.clientY);
  };
  button.onpointerup=button.onpointercancel=button.onlostpointercapture=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    clearTimeout(timer);cancelAnimationFrame(frame);
    const {ghost,target}=drag;drag=null;
    if(!ghost)return;
    ghost.remove();
    clearTargets();
    const bounds=dropWithin?container.getBoundingClientRect():null;
    const within=!bounds || (e.clientX>=bounds.left && e.clientX<=bounds.right && e.clientY>=bounds.top && e.clientY<=bounds.bottom);
    if(e.type==='pointerup'&&within&&target!==index)reorder(index,target);
  };
}
