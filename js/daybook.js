// Device preferences never enter a save. Recent links contain identifiers, never actions.
const Daybook=(()=>{
 const $=id=>document.getElementById(id), key='farm-shortcuts-1';
 const names={field:'農田 · 清單',ranch:'畜舍手帳',process:'加工',stall:'商店',dogs:'小狗',team:'隊伍',room:'住宅 · 方案',memory:'回憶 · 夥伴',inv:'背包',dex:'圖鑑',calendar:'行事曆',explore:'探索 · 經營手帳',list:'今日清單',garden:'花圃',hive:'蜂箱 · 花圃',req:'委託',studio:'經營手帳',house:'四季之家',year:'年度目標',kitchen:'餐館',collection:'收藏櫃',save:'存檔'};
 const defaults=()=>({sets:[0,4,8].map(i=>Object.keys(names).slice(i,i+4)),index:0,off:[],hidden:false});
 let pref=defaults();
 try{
  const a=JSON.parse(localStorage.getItem(key));
  if([0,1,2].includes(a?.index)&&Array.isArray(a.sets)&&a.sets.length===3&&a.sets.every(v=>Array.isArray(v)&&v.length<=6&&new Set(v).size===v.length&&v.every(k=>typeof k==='string'&&Object.hasOwn(names,k)))&&Array.isArray(a.off)&&typeof a.hidden==='boolean')pref=a;
 }catch{}
 function store(){try{localStorage.setItem(key,JSON.stringify(pref))}catch{UI.toast('裝置空間不足，設定僅本次有效')}}
 const node=(p,tag,text,cls='')=>{const e=document.createElement(tag);e.className=cls;e.textContent=text??'';p.append(e);return e};
 const btn=(p,text,fn,c='')=>{const b=node(p,'button',text,c);b.type='button';b.onclick=fn;return b};
 const recent=new WeakMap();
 function remember(k,id){
  const s=Game.s;if(!s)return;
  recent.set(s,[[k,id],...(recent.get(s)||[]).filter(([a,b])=>a!==k||b!==id)].slice(0,7));
 }
 function alerts(s){
  const h=s.hive;
  return [
   ['成熟作物',Farming.ready(s).length,'field'],['畜產待收',s.ranch&&Ranch.total(s.ranch.basket),'ranch'],
   ['蜂蜜',h?.age>=3?'優質':h?.age===2?'普通':'','hive'],
   ['收藏可做',(s.craftStars||[]).filter(k=>Processing.goods[k]&&Processing.max(s,k)).length+(s.recipeStars||[]).filter(k=>Kitchen.recipe(k)&&!Kitchen.check(s,k,Kitchen.suggest(s,Kitchen.recipe(k)))).length,'studio'],
   ['今晚訂單',!s.stall?.closed&&Game.canSpend()?(Parcel.chosen(s,Life.day(s))?Parcel.offer(Life.day(s)).title+' · 今晚截止':'今晚截止'):'','stall'],
   ['可出餐',[...Kitchen.recipes,...Kitchen.specials].filter(r=>!Kitchen.check(s,r.id,[])).length,'kitchen'],
   ['新回憶',Meadow.stories(s).length,'memory'],['可交委託',Requests.readyCount(s),'req'],
   ['未讀來信',s.meadow?.mail?.filter(m=>!m.read).length,'mail'],
   ['新收藏',[...Almanac.collection(s).keys()].filter(k=>!s.checkedShelf?.includes(k)).length,'collection']
  ];
 }
 function visit(d,k,id){
  const s=Game.s;
  if(Busy.is()||Game.committing||!Game.canWrite()||!d.open||!d.isConnected||d.daybookOwner&&d.daybookOwner!==s)return;
  const blocked=['process','garden','hive','ranch','stall'].includes(k)&&UI.inVillage||
   ['process','garden','hive'].includes(k)&&!Life.daylight(s)||k==='stall'&&(!Game.isNight()||!Game.canSpend())||k==='kitchen'&&(!UI.inVillage||!Kitchen.hours(s));
  if(blocked){const note=d.querySelector('.db-warning')||node(d.querySelector('.db'),'p','','db-warning');note.setAttribute('role','status');note.textContent=(k==='kitchen'?'18 至 21 點請到村莊':k==='stall'?'晚上回牧場開店':'請回牧場，花圃與加工限白天');note.scrollIntoView({block:'nearest'});return}
  d.close();d.remove();
  if(!World.canMove())return;
  if(id){
   if(k==='request'){
    const q=s.req?.list.find(q=>Schedule.signature(q)===id);
    if(!q)return UI.toast('這份委託已結束');
    VillageUI.requests(q.npc);
    const row=[...document.querySelectorAll('[data-request]')].find(b=>b.dataset.request===q.npc);
    row?.focus();row?.scrollIntoView({block:'center'});return;
   }
   if(k==='dog'&&Dogs.owned(s,id))return DogUI.book(id,()=>DogUI.dex(()=>UI.refresh(s),'dog'));
   const r=k==='meal'&&Kitchen.recipe(id),g=k==='make'&&Processing.goods[id];
   const entry=k==='exhibit'&&Almanac.collection(s).get(id);
   if(!r&&!g&&!entry)return UI.toast('此項目已不存在');
   const page=Meadow.sheet(r?.title||g?.name||entry[0]);
   node(page,'p',entry?entry[1]:Object.entries(r?r.items:{[g.key]:g.n}).map(([a,n])=>Village.itemInfo(a).name+' × '+n).join('、'));
   btn(page,'返回今日清單',()=>visit(page,'list'));return;
  }
  remember(k);
  if(['field','list'].includes(k))return Meadow.board();
  if(k==='calendar')return FarmCalendar.show();
  if(k==='mail')return Meadow.inbox();
  if(['dogs','team','memory'].includes(k)){
   DogUI.dex(()=>UI.refresh(s),'dog');
   const part=document.querySelector(k==='team'?'.teams':'.brook');
   if(part&&k!=='dogs'){part.open=true;part.scrollIntoView();part.querySelector('summary')?.focus()}return;
  }
  if(['studio','explore'].includes(k))return LifeUI.open('經營手帳',Studio.home);
  if(['room','house','year','collection'].includes(k)){
   LifeUI.open('四季之家',k==='year'?Almanac.book(s.year):Almanac.main);
   if(k==='collection')document.querySelector('#meadow .shelf')?.click();return;
  }
  $('btn-'+(k==='hive'?'garden':k))?.click();
 }
 function board(d,s){
  d.daybookOwner=s;
  const box=node(d,'section','','db');
  const ticket=Life.ticket();
  box.addEventListener('click',e=>{if(!d.open||!d.isConnected||!Life.current(ticket)||Game.committing||Busy.is()||!Game.canWrite()){e.stopImmediatePropagation();e.preventDefault()}},true);
  const bar=node(box,'div','','db-row');
  btn(bar,'行程與備料',()=>Schedule.open(d),'db-plan');
  btn(bar,'操作輔助',()=>Assist.open(d),'db-aid');
  btn(bar,'捷徑設定',()=>settings(d),'db-edit');
  btn(bar,'牧場分類帳',()=>{d.close();d.remove();LifeUI.open('牧場分類帳',Books.view())},'db-books');
  btn(bar,'小狗輪值',()=>{d.close();d.remove();LifeUI.open('小狗輪值',Rota.view())},'db-rota');
  btn(bar,'四季果園',()=>{d.close();d.remove();LifeUI.open('四季果園',FruitGrove.view())},'db-orchard');
  btn(bar,'村莊公告板',()=>{d.close();d.remove();LifeUI.open('村莊公告板',Civic.view())},'db-civic');
  btn(bar,'自然觀察',()=>{d.close();d.remove();LifeUI.open('自然觀察手帳',FieldGuide.view())},'db-nature');
  btn(bar,'牧場攝影',()=>{d.close();d.remove();LifeUI.open('牧場攝影',Postcard.view)},'db-photo');
  btn(bar,'牧場特別篇',()=>{d.close();d.remove();LifeUI.open('牧場特別篇',Special.view())},'db-special');
  if(s.savings?.show)node(box,'p',Books.goal(s),'saving-progress');
  if(pref.hidden)return;
  const pins=node(box,'div','','db-pins');
  for(const k of pref.sets[pref.index])btn(pins,names[k],()=>visit(d,k));
  const tips=node(box,'div','','db-row');
  for(const [i,[label,n,k]] of alerts(s).entries())if(n&&!pref.off.includes(i))btn(tips,label+' · '+n,()=>visit(d,k),'db-tip');
  const rows=recent.get(s)||[];
  if(rows.length){
   const more=node(box,'details');node(more,'summary','最近查看 · '+rows.length);
   for(const [k,id] of rows){
    const q=k==='request'&&s.req?.list.find(q=>Schedule.signature(q)===id);
    const title=id?(k==='request'?(q&&NPCS[q.npc].name+' · 委託'):k==='dog'?DOG_BY_ID[id]?.name:k==='meal'?Kitchen.recipe(id)?.title:k==='make'?Processing.goods[id]?.name:Almanac.collection(s).get(id)?.[0]):names[k]||'來信';
    if(title)btn(more,title,()=>visit(d,k,id));
   }
  }
 }
 function settings(d){
  const root=d.querySelector('.db');root.replaceChildren();
  const update=()=>{store();settings(d)};
  const pins=pref.sets[pref.index];
  ['農牧','小狗','探索'].forEach((v,i)=>btn(root,(pref.index===i?'✓ ':'')+v,()=>{pref.index=i;update()}));
  node(root,'p','前四格顯示於手機，桌面最多六格。');
  pins.forEach((k,i)=>{
   const row=node(root,'div','','db-row');node(row,'strong',names[k]);
   btn(row,'↑ 上移',()=>{pins.splice(i-1,0,...pins.splice(i,1));update()}).disabled=!i;
   btn(row,'移除',()=>{pins.splice(i,1);update()});
  });
  const select=node(root,'select');select.setAttribute('aria-label','選擇捷徑');
  for(const [k,v] of Object.entries(names))if(!pins.includes(k))node(select,'option',v).value=k;
  btn(root,'釘選',()=>{pins.push(select.value);update()}).disabled=pins.length>=6;
  node(root,'h3','清單提示');
  alerts(Game.s).forEach(([label],i)=>btn(root,(pref.off.includes(i)?'○ ':'✓ ')+label,()=>{pref.off=pref.off.includes(i)?pref.off.filter(x=>x!==i):pref.off.concat(i);update()}));
  btn(root,pref.hidden?'顯示捷徑':'隱藏捷徑',()=>{pref.hidden=!pref.hidden;update()});
  btn(root,'恢復預設',()=>{pref=defaults();update()});
  btn(root,'完成',()=>{d.close();Meadow.board()},'db-done');
 }
 return {board,remember,node,btn};
})();
