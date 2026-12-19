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

function bindDrag(button,index,reorder){
  let drag,timer,frame;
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
    drag.ghost=button.parentNode.cloneNode(true);
    drag.ghost.classList.add('dragging');
    drag.ghost.setAttribute('aria-hidden','true');
    document.body.append(drag.ghost);
    if(navigator.vibrate)try{navigator.vibrate(14);}catch{}
    tick();
  }
  function tick(){
    if(!drag?.ghost)return;
    const {ghost,x,y}=drag,r=strip.getBoundingClientRect();
    ghost.style.left=x-ghost.offsetWidth/2+'px';ghost.style.top=y-ghost.offsetHeight/2+'px';
    if(x>r.right-20)strip.scrollLeft+=6;
    else if(x<r.left+20)strip.scrollLeft-=6;
    let best=Infinity;
    for(let j=0;j<strip.children.length;j++){
      const el=strip.children[j],t=el.getBoundingClientRect(),dist=Math.abs(t.left+t.width/2-x);
      if(dist<best){best=dist;drag.target=j;}
      el.classList.remove('destination');
    }
    strip.children[drag.target].classList.add('destination');
    frame=requestAnimationFrame(tick);
  }
  button.onpointermove=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    drag.x=e.clientX;drag.y=e.clientY;
    if(drag.ghost)return;
    if(Math.hypot(drag.x-drag.startX,drag.y-drag.startY)>6){
      clearTimeout(timer);
      if(e.pointerType==='mouse'){lift();return;}
      button.suppress=true;
    }
    if(button.suppress)strip.scrollLeft=drag.scroll+drag.startX-e.clientX;
  };
  button.onpointerup=button.onpointercancel=button.onlostpointercapture=e=>{
    if(!drag||drag.id!==e.pointerId)return;
    clearTimeout(timer);cancelAnimationFrame(frame);
    const {ghost,target}=drag;drag=null;
    if(!ghost)return;
    ghost.remove();
    strip.children[target]?.classList.remove('destination');
    if(e.type==='pointerup'&&target!==index)reorder(index,target);
  };
}
