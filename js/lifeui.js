// 所有生活玩法沿用原生 Meadow 對話框，換頁時一起收掉監聽與動畫。
const LifeUI=(()=>{
  let active=null,afterClose=()=>{};
  function node(parent,tag,cls='',label=''){
    const e=document.createElement(tag);e.className=cls;e.textContent=label;
    if(parent)parent.append(e);
    return e;
  }
  function button(parent,cls,label,fn){
    const b=node(parent,'button',cls,label);b.type='button';b.onclick=fn;return b;
  }
  function art(parent,key,cls){
    const e=node(parent,'img',cls);e.alt='';e.draggable=false;
    const src=Art.icon(key);if(src)e.src=src;else Art.pic(key).then(url=>{if(url&&e.isConnected)e.src=url});
    return e;
  }
  // 同一物品從探索到上架都讀同一份代號，缺圖時保留原文字或符號。
  function iconTag(key,fallback=''){
    const {code}=Life.goods[key];
    return '[['+code+'|'+fallback+']]';
  }
  function goodsLine(el,items,inventory){
    const entries=Object.entries(items);
    if(!entries.length)el.append('空');
    for(const [i,[k,n]] of entries.entries()){
      if(i)el.append(inventory?'　':'、');
      const amount=inventory?' '+(inventory[k]||0)+' / '+n:' × '+n;
      Art.fill(node(el,'span','lf-amount'),iconTag(k)+Life.goods[k].name+amount);
    }
  }
  function dog(parent,cls){
    const id=Game.s.party[0];if(!id)return;
    const pet=node(parent,'span',cls);pet.append(DogUI.thumb(id,64));return pet;
  }
  function open(title,first,dayOnly=false){
    if(active||document.querySelector('#meadow[open]'))return;
    const dlg=Meadow.sheet(title),close=dlg.querySelector('header button'),start=Life.ticket();
    dlg.classList.add('life-sheet');
    let controller,busy=false,page=0;
    const root=node(dlg,'div','life-body'),note=node(dlg,'div','life-note');
    note.setAttribute('role','status');
    const stop=()=>{
      controller?.abort();
      if(active===dlg)active=null;
    };
    active=dlg;
    dlg.addEventListener('close',()=>{
      stop();
      if(Game.s===start.owner&&start.hour<CONFIG.NIGHT_START&&Game.isNight())afterClose();
    });
    dlg.oncancel=e=>{if(busy)e.preventDefault()};
    dlg.onkeydown=e=>e.stopPropagation();
    function show(view,msg=''){
      if(busy||!dlg.open||!dlg.isConnected)return;
      controller?.abort();controller=new AbortController();
      const here=++page,t=Life.ticket(),{signal}=controller;
      const live=()=>!signal.aborted&&here===page&&dlg.open&&dlg.isConnected;
      root.replaceChildren();note.textContent=msg;
      const say=text=>{if(live())note.textContent=text};
      const go=(next,text)=>{if(live())show(next,text)};
      async function save(make,next,message){
        if(!live()||busy)return;
        busy=true;close.disabled=true;root.inert=true;
        let result;
        try{result=await Life.commit(t,make)}
        finally{busy=false;close.disabled=false;root.inert=false}
        if(!live())return;
        if(result==='ok'){
          const end=dayOnly&&Game.isNight();
          go(end?({root})=>node(root,'h3','','天黑了，明天再來吧！'):next,typeof message==='function'?message():message);
        }
        else if(result==='stale')go(first,'狀態已改變，請重新選擇。');
        else go(view,result==='busy'?'正在存檔，稍後再試。':'存檔失敗，已還原這次操作。');
      }
      view({root,dlg,s:Game.s,go,save,say,signal,live});
      root.scrollTop=0;
      (root.querySelector('[data-focus]:enabled')||root.querySelector('button:enabled')||close).focus({preventScroll:true});
    }
    show(first);
  }
  function bind(notice){
    FineryUI.bind();
    afterClose=notice;
    Game.onChange((s,k)=>{
      if(active&&['init','reset','newday'].includes(k)){active.close();active=null}
    });
    document.getElementById('btn-butterfly').onclick=()=>{
      if(World.canMove()&&Life.daylight(Game.s))ButterflyUI.open();
    };
    document.getElementById('btn-mine').onclick=MineUI.open;
    document.getElementById('btn-stall').onclick=StallUI.open;
    document.getElementById('btn-garden').onclick=()=>{
      if(World.canMove()&&Life.daylight(Game.s))open('花圃手帳',GardenUI.view(),true);
    };
  }
  return {node,button,art,iconTag,goodsLine,dog,open,bind};
})();
