// 沿用各場景已排除不合資格小狗的選項，只在玩家確定時觸發原有操作。
const DogSearch={
  attach(select,s){
    const open=document.createElement('button');
    open.type='button';open.className='dog-find';open.textContent='搜尋小狗';
    open.setAttribute('aria-label',select.getAttribute('aria-label')+' · 搜尋小狗');
    select.after(open);
    open.onclick=()=>{
      if(select.disabled||Game.s!==s)return;
      const d=document.createElement('dialog');
      d.className='dog-results';d.setAttribute('aria-label',open.getAttribute('aria-label'));
      const input=document.createElement('input'),group=document.createElement('select');
      input.type='search';input.className='farm-find';input.placeholder='搜尋犬名';
      input.setAttribute('aria-label',input.placeholder);group.setAttribute('aria-label','小狗篩選');
      ['全部','收藏','隨行',...CONFIG.SEASONS.map(x=>x+'季')].forEach((x,i)=>group.add(new Option(x,i)));
      const cancel=document.createElement('button'),list=document.createElement('div');
      cancel.textContent='取消';cancel.onclick=()=>d.close();
      d.append(input,group,cancel,list);
      const render=()=>{
        list.replaceChildren();
        for(const o of select.options){
          const id=o.value,dog=Dogs.owned(s,id),g=+group.value;
          if(!dog||o.disabled||!o.text.includes(input.value.trim())||
            (g===1&&!dog.favorite)||(g===2&&!s.party.includes(id))||
            (g>=3&&DOG_BY_ID[id].season!==g-3))continue;
          const b=document.createElement('button');
          b.textContent=(dog.favorite?'★ ':'')+o.text+' · 信賴 '+dog.trust;
          b.onclick=()=>{
            d.close();
            if(!select.isConnected||select.disabled||Game.s!==s||o.parentNode!==select||select.value===id)return;
            select.value=id;select.dispatchEvent(new Event('change'));
          };
          list.append(b);
        }
        if(!list.childElementCount)list.textContent=+group.value===1?'找不到收藏的小狗，可到圖鑑收藏。':'查無符合的小狗';
      };
      input.oninput=group.onchange=render;
      d.onclose=()=>d.remove();select.closest('dialog').append(d);render();d.showModal();
    };
  }
};

// 查找條件只在當前進度保留，換檔後不共用。名單每頁最多建立十二張頭像。
const DogRoster=(()=>{
  const memory=new WeakMap(), size=12;
  const node=(p,tag,css,label)=>{
    const e=document.createElement(tag);e.className=css||'';
    if(label)e.textContent=label;p.append(e);return e;
  };
  const canGain=(s,d)=>d.trust<100&&Dogs.remainingToday(s,d.id)>0;
  const near=d=>{const {next,days}=Dogs.growth(d);return !!next&&(next.days-days<=1||next.trust-d.trust<=5)};
  const unread=d=>TwigStory.status(d).available||PromiseBook.next(d)!==null;
  function mount(s,key,parent,list,draw,{sort,score,base,tabs=[]}={}){
    if(!memory.has(s))memory.set(s,{});
    const q=memory.get(s)[key]??={text:'',group:'',order:'',base:'',page:0,scroll:0};
    const bar=node(parent,'div','roster-bar'),input=node(bar,'input','roster-term');
    input.placeholder='搜尋小狗';input.type='search';input.value=q.text;input.setAttribute('aria-label','搜尋小狗');
    const group=node(bar,'select','roster-group');
    group.setAttribute('aria-label','小狗篩選');
    for(const [k,label] of [['','全部小狗'],['fav','收藏'],['gain','今日可增信賴'],['near','接近成長'],['story','可讀故事'],['pals','指定小狗的熟伴'],['party','隨行'],...tabs.filter(x=>!['party','all'].includes(x[0]))])
      group.add(new Option(label,k));
    group.value=q.group;
    const order=node(bar,'select','roster-sort');order.setAttribute('aria-label','小狗排序');
    order.add(new Option('原有順序',''));
    if(score)order.add(new Option('預估戰力高低','power'));
    order.add(new Option('信賴低到高','trust'));order.add(new Option('信賴高到低','down'));
    order.value=q.order;
    const who=node(bar,'select','roster-who');who.setAttribute('aria-label','查看哪隻小狗的熟伴');
    if(!Dogs.owned(s,q.base))q.base=base||s.dogs[0]?.id;
    const clear=node(bar,'button','roster-clear','重設');
    const pages=node(parent,'div','roster-pages'),prev=node(pages,'button','','上一頁'),info=node(pages,'small'),next=node(pages,'button','','下一頁');
    info.setAttribute('role','status');
    parent.append(list);list.classList.add('roster-list');
    function paint(reset){
      if(reset){q.page=0;q.scroll=0}
      const text=q.text.trim(),isPal=q.group==='pals';
      who.hidden=!isPal;
      if(isPal&&!who.length){
        for(const d of s.dogs)who.add(new Option(DOG_BY_ID[d.id].name,d.id));
        who.value=q.base;
      }
      const test=tabs.find(t=>t[0]===q.group)?.[2];
      const arr=s.dogs.filter(d=>{
        if(text&&!(Dogs.prefix(d)+DOG_BY_ID[d.id].name).includes(text))return false;
        switch(q.group){
          case 'fav':return d.favorite;
          case 'party':return s.party.includes(d.id);
          case 'gain':return canGain(s,d);
          case 'near':return near(d);
          case 'story':return unread(d);
          case 'pals':return d.id!==q.base&&Pals.isPal(s,d.id,q.base);
          default:return !test||test(d,s);
        }
      });
      if(q.order==='power')arr.sort((a,b)=>score(b)-score(a));
      else if(q.order)arr.sort((a,b)=>(a.trust-b.trust)*(q.order==='trust'?1:-1));
      else if(sort)arr.sort(sort);
      const count=Math.max(1,Math.ceil(arr.length/size));
      q.page=Math.min(q.page,count-1);
      prev.disabled=!q.page;next.disabled=q.page===count-1;
      info.textContent=arr.length+' 隻 · '+(q.page+1)+' / '+count;
      list.replaceChildren();
      for(const d of arr.slice(q.page*size,q.page*size+size))draw(d);
      if(!arr.length)node(list,'p','roster-empty','沒有符合的小狗，試試重設條件。');
      list.scrollTop=q.scroll;
      requestAnimationFrame(()=>{if(list.isConnected)list.scrollTop=q.scroll});
    }
    list.onscroll=()=>{if(list.isConnected)q.scroll=list.scrollTop};
    function move(n){q.page+=n;q.scroll=0;paint(false)}
    prev.onclick=()=>move(-1);next.onclick=()=>move(1);
    input.oninput=e=>{if(!e.isComposing){q.text=input.value;paint(true)}};
    input.oncompositionend=()=>{q.text=input.value;paint(true)};
    group.onchange=()=>{q.group=group.value;paint(true)};
    who.onchange=()=>{q.base=who.value;paint(true)};
    order.onchange=()=>{q.order=order.value;paint(true)};
    clear.onclick=()=>{q.text=q.group=q.order=input.value=group.value=order.value='';paint(true)};
    paint(false);
  }
  function care(s,id,choose){
    const d=Meadow.sheet('陪伴與餵食 · 選擇小狗');
    d.classList.add('care-choose');
    d.onkeydown=e=>e.stopPropagation();
    const list=document.createElement('div');
    mount(s,'care',d,list,x=>{
      const b=node(list,'button','roster-dog');b.dataset.dog=x.id;
      b.append(DogUI.thumb(x.id,54,0,x.shiny));
      const tip=node(b,'span','',(x.favorite?'★ ':'')+DOG_BY_ID[x.id].name);
      const room=Math.min(100-x.trust,Dogs.remainingToday(s,x.id));
      node(tip,'small','','信賴 '+x.trust+' · '+(room?'今日可加 '+room:'一般互動已滿')+(near(x)?' · 接近成長':'')+(unread(x)?' · 有新故事':''));
      b.onclick=()=>{if(s===Game.s&&d.open){d.close();choose(x.id)}};
    },{base:id});
  }
  function compare(target,s,ids){
    const view=node(target,'details','team-compare');
    node(view,'summary','','比較能力 · 目前與更換後');
    view.ontoggle=()=>{
      if(!view.open||view.childElementCount>1)return;
      const a=Dogs.partyStats(s),b=Dogs.partyStats({...s,party:ids});
      const pct=v=>+(100*v).toFixed(2)+'%';
      const table=node(view,'table'),row=node(table,'tr');
      for(const t of ['能力','目前','更換後','上限'])node(row,'th','',t);
      for(const [k,max] of Object.entries(WORK_CAP)){
        if(!a[k]&&!b[k])continue;
        const r=node(table,'tr'),delta=+(b[k]-a[k]).toFixed(6);
        node(r,'th','',WORK_NAME[k]);node(r,'td','',pct(a[k]));
        node(r,'td',delta>0?'higher':delta<0?'lower':'',(delta>0?'↑ ':delta<0?'↓ ':'')+pct(b[k])+(b[k]>=max?' 滿':''));
        node(r,'td','',pct(max));
      }
      node(view,'small','','已計入遞減加成。框寬、緩游與穩線另有共同上限。');
    };
  }
  return {mount,care,compare,canGain};
})();

