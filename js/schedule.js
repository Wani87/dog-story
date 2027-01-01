const Schedule=(()=>{
 const {node,btn}=Daybook;
 const places=['牧場','村莊','森林','礦洞','海島'];
 const types=['備忘','種植','加工','訂單','料理','拜訪','陪伴','採礦','釣魚','活動','家具','收成','委託'];
 const areas=[0,0,0,0,1,1,0,3,2,1,0,0,1];
 const dishes=()=>[...Kitchen.recipes,...Kitchen.specials];
 const signature=q=>[q.npc,q.until,q.key,q.n,q.line].join('/');
 const request=(s,t)=>s.req?.list.find(q=>signature(q)===t.key);
 const today=Life.day;
 function clean(s){
  if(!Array.isArray(s.agenda))return [];
  return s.agenda.filter(t=>t&&Number.isInteger(t.type)&&types[t.type]&&Number.isInteger(t.place)&&places[t.place]&&
   (t.day===null||Life.valid(t.day,Number.MAX_SAFE_INTEGER))&&Life.valid(t.n,999)&&t.n>0&&typeof t.text==='string'&&typeof t.key==='string'&&
   (t.type!==2||Object.hasOwn(Processing.goods,t.key))&&(t.type!==4||dishes().some(r=>r.id===t.key))&&
   (t.type!==1||Object.hasOwn(CROPS,t.key))).map(t=>({...t,text:t.text.slice(0,80)}));
 }
 const metric=(s,t)=>({
  1:s.meadow?.crops?.[t.key]?.[0],2:s.inventory[t.key],3:Number(!!s.stall?.receipt?.[0]?.bundle),4:s.kitchen?.book?.[t.key]?.count,
  6:Object.values(s.dogDaily||{}).filter(Boolean).length,7:s.journal?.expeditions,8:s.journal?.fish,
  9:Number(Fairs.done(s)),10:s.home?.items?.length,11:s.journal?.harvest
 }[t.type]||0);
 function rows(s){
  return clean(s).map(t=>{
   if(t.manual||t.done||t.day!==null&&t.day>today(s))return t;
   if(t.type===3&&t.day!==null&&t.day<today(s))return {...t,done:true,text:t.text+'（已到期）'};
   if(t.type===12&&!request(s,t))return {...t,done:true,text:t.text+(Number(t.key.split('/')[1])<Requests.day(s)?'（已到期）':'（已交件）')};
   const start=t.startDay===today(s)||[1,2,4,10].includes(t.type)?t.base||0:0;
   return metric(s,t)-start>=t.n?{...t,done:true}:t;
  });
 }
 // Direct requirements first. Expand only the unallocated balance of each product.
 function budget(s,tasks){
  const map=new Map(),claimed=new Set(),orders=new Set();
  function add(k,n,own=0){
   const row=map.get(k)||{k,n:0,own:0,...Requests.forSale(s,k)};
   row.n+=n;row.own+=own;map.set(k,row);
  }
  for(const t of tasks){
   if(t.done)continue;
   if(t.type===1)add('seed_'+t.key,t.n);
   if(t.type===2)add(t.key,t.n);
   if(t.type===3&&t.day!==null&&t.day>=today(s)&&!orders.has(t.day)){
    orders.add(t.day);
    for(const k of Parcel.offer(t.day).items){
     const stocked=t.day===today(s)&&s.stall?.slots?.some(slot=>slot?.key===k);
     if(!stocked)add(k,1);
    }
   }
   if(t.type===4)for(const [k,n] of Object.entries(Kitchen.materials(t.key)))add(k,n*t.n);
   if(t.type===12){
    const q=request(s,t);if(!q?.key||claimed.has(q))continue;
    claimed.add(q);add(q.key,q.n,Requests.stock(s,q.key).entries.find(a=>a.q===q)?.held||0);
   }
  }
  const queue=[...map.keys()].map(k=>[k,[]]);
  let hours=0;
  while(queue.length){
   const [k,trail]=queue.shift(),r=map.get(k),g=Processing.goods[k];
   r.missing=Math.max(0,r.n-r.free-r.own);
   if(!g||!r.missing)continue;
   if(trail.includes(k)){r.cycle=true;continue}
   const delta=r.missing-(r.expanded||0);if(delta<=0)continue;
   r.expanded=r.missing;hours+=delta;
   add(g.key,g.n*delta);queue.push([g.key,trail.concat(k)]);
  }
  return {items:[...map.values()],hours};
 }
 function source(s,k){
  const g=Processing.goods[k],plus=Kitchen.premiumKey(k);
  const lines=[...BagUI.info(s,k).from];
  if(k.startsWith('seed_'))lines.push(Meadow.source('crop_'+k.slice(5)));
  else if(!Life.goods[k])lines.push(Meadow.source(k));
  if(g)lines.push('加工房 · '+Village.itemInfo(g.key).name+' × '+g.n+'，每份 1 小時');
  if(plus)lines.push('料理可改用優質品，持有 '+(s.inventory[plus]||0)+' 份，未自動動用。');
  if(k.startsWith('apiary_')){
   const h=s.hive;
   lines.push(!h?'先到花圃選蜜源':h.age===3?'現在可採優質蜜，等待不再升級':h.age===2?'現在可採普通蜜，'+(Hive.count(s,h.source)?'保留蜜源再一晚可採優質蜜':'補足蜜源後再等一晚才會升級'):'保留蜜源，距普通蜜 '+(2-h.age)+' 晚、優質蜜 '+(3-h.age)+' 晚');
  }
  if(k.startsWith('ranch_')){
   const breed=Ranch.breeds[k.split('_')[1]];if(breed)lines.push('畜舍 · 幼年 '+breed.grow+' 晚，之後每 '+breed.cycle+' 晚產出。');
  }
  if(k.startsWith('ranch_'))for(const a of s.ranch?.herd||[])if(k.split('_')[1]===a.kind)lines.push('畜舍 · 尚需照顧 '+Ranch.next(a)+' 天');
  return lines.join('\n');
 }
 function forecast(s){
  const copy={...s,farm:s.farm.map(x=>({...x}))};Farming.nightly(copy,true);
  const day=s.day%CONFIG.DAYS_PER_MONTH+1,month=day===1?s.month%CONFIG.MONTHS_PER_YEAR+1:s.month;
  const upcoming=FarmCalendar.harvest(s).filter(([n])=>n===1).map(([,name])=>name);
  return (upcoming.length?'明日 · '+upcoming.join('、')+'\n':'')+'明早預估新增成熟 '+(Farming.ready(copy).length-Farming.ready(s).length)+' 塊（未計蟲害或加速） · '+Fairs.notice({...s,month,day,hour:CONFIG.DAY_START,year:s.year+Number(month<s.month)});
 }
 function select(root,label,list){
  const e=node(root,'select');e.setAttribute('aria-label',label);
  list.forEach((v,i)=>node(e,'option',v).value=i);return e;
 }
 const periods=['今日','明日','本週（七天）','長期'];
 const match=(t,i,d)=>i===3?t.day===null:t.day!==null&&(i===0?t.day<=d:i===1?t.day===d+1:t.day<=d+6);
 function view(i=0,page=0){
  return ({s,root,go,save,say})=>{
   const b=node(root,'section','','db'),d=today(s),all=rows(s),tasks=all.filter(t=>match(t,i,d));
   const change=a=>save(()=>({patch:{agenda:a}}),view(i,page),'行程已更新');
   const nav=node(b,'div','','db-row');
   periods.forEach((label,j)=>btn(nav,(i===j?'✓ ':'')+label,()=>go(view(j))));
   const form=node(b,'div','','db-row'),type=select(form,'類別',types),place=select(form,'地點',places);
   const due=i===2?select(form,'安排日期',Array.from({length:7},(_,n)=>n===0?'今天':n+' 天後')):null;
   if(due)due.value='6';
   const item=select(form,'品項',[]),qty=node(form,'input'),note=node(form,'input');
   qty.type='number';qty.min=1;qty.max=999;qty.value=1;qty.style.width='5em';qty.setAttribute('aria-label','數量');
   note.placeholder='事項或備忘';note.maxLength=80;note.setAttribute('aria-label','備忘');
   type.onchange=()=>{
    const n=+type.value;place.value=areas[n];item.replaceChildren();
    const choices=n===1?Object.entries(CROPS).map(([k,c])=>[k,c.name]):n===2?Object.entries(Processing.goods).map(([k,g])=>[k,g.name]):n===4?dishes().map(r=>[r.id,r.title]):n===12?(s.req?.list||[]).map(q=>[signature(q),NPCS[q.npc].name+' · '+Requests.need(s,q)]):[];
    item.hidden=![1,2,4,12].includes(n);
    for(const [k,name] of choices)node(item,'option',name).value=k;
    qty.hidden=[0,3,5,9,12].includes(n);
   };type.onchange();
   btn(form,'加入行程',()=>{
    const n=qty.hidden?1:+qty.value,k=+type.value;
    if(k===3&&i===3)return say('組合訂單按日期更換，請先選今日、明日或本週。');
    if(k===12&&all.some(t=>t.type===12&&t.key===item.value&&!t.done))return say('這份委託已經在行程內。');
    if(!Life.valid(n,999)||!n||!item.hidden&&!item.value||!k&&!note.value.trim())return say('請填寫事項、有效品項與 1 至 999 的數量。');
    const t={type:k,place:+place.value,n,key:item.value,day:i===3?null:d+(due?+due.value:i),startDay:d,text:[item.selectedOptions[0]?.textContent,note.value.trim()].filter(Boolean).join(' · ')};
    t.base=metric(s,t);change(all.concat(t));
   },'db-primary db-add');
   node(b,'small','本週新增預設在第七天。備料只試算，不會扣物品。訂單、委託仍依原期限。');
   const pending=tasks.filter(t=>!t.done),{items,hours}=budget(s,pending);
   const total=n=>pending.filter(t=>t.type===n).reduce((a,t)=>a+t.n,0);
   const dayHours=hours+Number(!!total(1))+Number(!!total(11))+total(7)+total(8);
   const nightHours=total(4)+total(9),nightLeft=CONFIG.DAY_END-Math.max(CONFIG.NIGHT_START,i?0:s.hour),left=i===0?Math.max(0,CONFIG.NIGHT_START-s.hour):CONFIG.NIGHT_START-CONFIG.DAY_START;
   node(b,'p','待辦 '+pending.length+' · 白天估計 '+dayHours+' 小時（播種、收成各合批，探索依次數估計） · '+(i===0?'剩餘':'每日')+left+' 小時'+(dayHours>left?'，建議分日':'')+
    '\n晚間 '+nightHours+' 小時 ／ 可用 '+nightLeft+' 小時'+(nightHours>nightLeft?'，時段不足。':'。')+'訂單、拜訪、料理與節慶限晚間。陪伴依項目另計，最多約 '+total(6)+' 小時。'+(total(4)>Kitchen.limit||pending.some(t=>t.type===4&&t.n>1)?'餐館每日兩份且同道限一次，請分日。':'')+
    (i===0&&(Fairs.active(s)||s.day===CONTEST.DAY)&&nightHours?'留意節慶或大賽時段衝突。':''));
   node(b,'p',forecast(s));
   if(total(3))node(b,'p','組合訂單按當日品項備料，已上架的商品不重扣。延期會改為新日期的組合，原訂單不變。');
   if(items.length)node(b,'h3','合併備料 · 優質品需自行確認');
   for(const r of items){
    const detail=node(b,'details');
    node(detail,'summary',Village.itemInfo(r.k).name+' · 缺 '+r.missing+' ／ 需 '+r.n+' · 持有 '+r.have+' · 預留 '+(r.held+r.personal)+'（本委託 '+r.own+'）'+(r.cycle?' · 配方循環，停止展開':''));
    detail.ontoggle=()=>{if(detail.open&&!detail.querySelector('p'))node(detail,'p',source(s,r.k))};
   }
   const here=s.mine?.run||s.depths?.run?3:s.coast?.trip?4:UI.inVillage?1:World.area==='forest'?2:0;
   if(pending.length)node(b,'p','附近 '+pending.filter(t=>t.place===here).length+' 項 · 下一站 '+places[pending[0].place]+' · '+['返回莊園','傍晚前往村莊','往森林溪流','由牧場進入礦洞','前往海島碼頭'][pending[0].place]);
   const start=Math.min(page,Math.floor(Math.max(0,tasks.length-1)/30))*30;
   if(start)btn(b,'上一頁',()=>go(view(i,start/30-1)));
   if(start+30<tasks.length)btn(b,'下一頁',()=>go(view(i,start/30+1)));
   const slice=tasks.slice(start,start+30);
   for(const p of [here,...places.map((_,j)=>j).filter(j=>j!==here)]){
    const group=slice.filter(t=>t.place===p);if(!group.length)continue;
    node(b,'h3',places[p]+(p===here?' · 附近':''));
    for(const t of group){
     const row=node(b,'article'),index=all.indexOf(t);
     if(t.type===3&&t.day!==null){
      const offer=Parcel.offer(t.day);
      node(row,'p',offer.title+' · '+offer.items.map(k=>Village.itemInfo(k).name).join('、')+' · '+(t.day<d?'期限已過':Parcel.chosen(s,t.day)?'已接單':'僅規劃，請到商店接單'));
     }
     if(t.type===12&&request(s,t))node(row,'p','委託剩 '+Requests.left(s,request(s,t))+' 天 · '+Requests.need(s,request(s,t)));
     node(row,'strong',(t.done?'✓ ':t.day!==null&&t.day<d?'逾期 · ':'')+types[t.type]+' '+t.text+' × '+t.n+(t.day>d?' · '+(t.day-d)+' 天後':''));
     const ops=node(row,'div','','db-row');
     btn(ops,t.done?'重開':'完成',()=>{t.manual=true;t.done=!t.done;change(all)});
     const previous=tasks[tasks.indexOf(t)-1];
     if(previous)btn(ops,'上移',()=>{const j=all.indexOf(previous);[all[j],all[index]]=[t,previous];change(all)});
     btn(ops,'移到最前',()=>change([t,...all.filter(x=>x!==t)]));
     btn(ops,t.day===null?'排到今天':'延期一天',()=>{t.day=t.day===null?d:Math.max(d,t.day)+1;change(all)});
     btn(ops,'取消行程',()=>change(all.filter((_,j)=>j!==index)),'db-remove');
    }
   }
  };
 }
 function evening(d,s){
  const list=rows(s).filter(t=>!t.done&&t.day!==null&&t.day<=today(s));
  const b=node(d,'div','','db');node(b,'p',forecast(s));
  if(!list.length)return;
  node(b,'p','未完成 '+list.length+' 項 · 預設保留，取消行程不影響委託。');
  const ticket=Life.ticket();
  for(const [label,mode] of [['全部延至明天',1],['取消今日待辦',2]])btn(b,label,async()=>{
   if(!d.open||b.inert||mode===2&&!confirm('取消今天所有未完成行程？委託和訂單不受影響。'))return;
   b.inert=true;const controls=d.querySelectorAll('button');controls.forEach(x=>x.disabled=true);
   const lock=e=>e.preventDefault();d.addEventListener('cancel',lock);
   try{
    const result=await Life.commit(ticket,state=>{
     const agenda=rows(state).filter(t=>{
      if(t.done||t.day===null||t.day>today(state))return true;
      if(mode===2)return false;t.day=today(state)+1;return true;
     });return {patch:{agenda}};
    });
    if(result==='ok')b.textContent=label+' · 已儲存';else UI.toast('未能更新，原行程保留');
   }finally{d.removeEventListener('cancel',lock);controls.forEach(x=>x.disabled=false);b.inert=false}
  });
 }
 return {signature,forecast,open:d=>{d.close();d.remove();LifeUI.open('行程與備料',view())},budget,rows,evening,match};
})();
