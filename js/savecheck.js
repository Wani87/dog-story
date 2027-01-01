// Inspect detached snapshots only. Never run migrations against the inspected object.
const SaveCheck=(()=>{
 const {node}=Daybook;
 const copy=s=>JSON.parse(JSON.stringify(s));
 const dict=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
 const unique=a=>Array.isArray(a)&&new Set(a).size===a.length;
 function inspect(data){
  const s=copy(data),issues=[];
  const check=(label,fn)=>{try{if(fn())return}catch{}issues.push(label)};
  check('來源版本未知或超出支援範圍',()=>[1,2].includes(s.version));
  check('日期格式不正確',()=>Life.dateOK(s));
  check('物品數量不是非負整數',()=>dict(s.inventory)&&Object.values(s.inventory).every(n=>Number.isSafeInteger(n)&&n>=0));
  const ids=Array.isArray(s.dogs)?s.dogs.map(d=>d?.id):[];
  check('犬隻編號重複或不明',()=>Array.isArray(s.dogs)&&unique(ids)&&ids.every(id=>Object.hasOwn(DOG_BY_ID,id)));
  check('隊伍重複、超過五隻或缺少犬隻',()=>unique(s.party)&&s.party.length<=5&&s.party.every(id=>ids.includes(id)));
  if(s.home){
   const h=s.home;
   check('家具編號或種類異常',()=>unique(h.items.map(x=>x.id))&&h.items.every(x=>typeof x.id==='string'&&x.id.length>0&&Object.hasOwn(HOME_ITEMS,x.kind)));
   check('家具位置、方向或牆壁異常',()=>!Home.verify(s,h.items));
   check('睡墊與入住名單不符',()=>unique(Object.values(h.beds||{}))&&Object.entries(h.beds||{}).every(([key,id])=>ids.includes(id)&&h.live.includes(id)&&h.items.some(x=>x.id===key&&x.kind==='mat'&&x.on)));
  }
  check('農地狀態或作物生長資料異常',()=>Array.isArray(s.farm)&&s.farm.length>0&&s.farm.every(t=>t.state==='empty'||(['ready','sown'].includes(t.state)&&Object.hasOwn(CROPS,t.crop)&&Number.isFinite(t.growth)&&t.growth>=0)));
  check('村民往來章節或編號異常',()=>Object.entries(s.neighbors||{}).every(([id,v])=>id==='harbor'&&v===true||Object.hasOwn(NPCS,id)&&Number.isInteger(v.n)&&v.n>=1&&v.n<=3)&&Object.entries(s.villageDays||{}).every(([id,v])=>VillageDays.events.some(e=>e.id===id&&e.crops.includes(v.crop))));
  if(s.req)check('委託對象、期限或數量異常',()=>Array.isArray(s.req.list)&&s.req.list.every(q=>Object.hasOwn(REQ_DEFS,q.npc)&&Number.isSafeInteger(q.until)&&q.until>=Requests.day(s)&&(!q.key||Number.isSafeInteger(q.n)&&q.n>0)));
  if(s.stall)check('商店日期、貨架或價格異常',()=>s.stall.day===Life.day(s)&&s.stall.slots.length===3&&s.stall.slots.every(x=>x===null||Life.valid(x.level,2)&&Stall.base(x.key)>0));
  check('年度紀錄格式異常',()=>dict(s.farmYears??{})&&Object.entries(s.farmYears||{}).every(([y,v])=>/^[1-9]\d*$/.test(y)&&+y<=s.year&&dict(v)&&(!v.goals||unique(v.goals)&&v.goals.every(n=>Life.valid(n,5))))&&Object.keys(s.yearStats||{}).every(k=>/^[1-9]\d*-[0-3]$/.test(k)));
  check('年度賽事、展演或季節頁面資料異常',()=>{
   for(const v of Object.values(s.farmYears||{})){
    if(v.races&&!dict(v.races)||v.show&&!dict(v.show))return false;
    for(const [m,r] of Object.entries(v.races||{}))if(!/^[1-8]$/.test(m)||!ids.includes(r.id)||!Number.isFinite(r.score)||!Number.isFinite(r.other)||!CONTEST.THEMES.some(t=>t.id===r.theme))return false;
    for(const [pair,n] of Object.entries(v.show||{}))if(!Life.valid(n,6)||!pair.split('|').every(id=>ids.includes(id)))return false;
   }
   return Object.entries(s.yearStats||{}).every(([k,v])=>Array.isArray(v.day)&&PromiseBook.valid(v.day)&&k===v.day[0]+'-'+Math.floor((v.day[1]-1)/2)&&v.day[0]<=s.year&&typeof v.page==='string'&&Number.isInteger(v.mask)&&v.mask>0&&v.mask<2**30);
  });
  if(s.parcel)check('組合訂單日期異常',()=>!s.parcel.days||unique(s.parcel.days)&&s.parcel.days.every(day=>[Life.day(s),Life.day(s)+1].includes(day)));
  if(s.agenda!==undefined)check('行程資料格式異常',()=>Array.isArray(s.agenda)&&Schedule.rows(s).length===s.agenda.length);
  return issues;
 }
 const read=fn=>{try{return fn()??'未記錄'}catch{return '未知'}};
 function stats(s){
  return [read(()=>s.version),read(()=>Life.dateOK(s)?[s.year,s.month,s.day].join('/'):'未知'),read(()=>s.gold),
   read(()=>s.dogs?.length),read(()=>s.dogs?.some(d=>!Number.isFinite(d.trust))?'未知':s.dogs?.filter(d=>d.trust>=100).length),
   read(()=>s.home?.items?.length),read(()=>s.dogs&&['artifacts','fairs','coast','depths','fishLog','farmYears'].some(k=>k in s)?Almanac.collection(s).size:undefined),
   read(()=>s.flags&&s.dogs&&s.inventory&&s.farm?Titles.count(s)[0]:undefined)];
 }
 function changes(a,b){
  const list=[];
  for(const dog of a.dogs||[]){
   const other=b.dogs?.find(d=>d.id===dog.id),name=DOG_BY_ID[dog.id]?.name||dog.id;
   if(!other||other.trust<dog.trust)list.push(name+' · 信賴 '+dog.trust+' → '+(other?.trust??'未記錄'));
   if(dog.twig||dog.after)if(JSON.stringify([dog.twig,dog.after])!==JSON.stringify([other?.twig,other?.after]))list.push(name+' · 故事進度不同');
  }
  for(const [k,title] of Object.entries({neighbors:'村民章節',villageDays:'村民故事',fairs:'節慶',home:'住宅',roomPlans:'住宅方案',vows:'約定',yearStats:'年度',farmYears:'年度與賽事',contest:'大賽',artifacts:'收藏',specialAwards:'特別篇紀念',nature:'自然觀察',civic:'村莊共建',orchard:'果園',accounts:'分類帳',savings:'儲蓄',rota:'輪值',careers:'履歷',agenda:'行程',streak:'連勝'})){
   if(a[k]===undefined||JSON.stringify(a[k])===JSON.stringify(b[k]))continue;
   const diff=typeof a[k]==='object'?Object.keys(a[k]||{}).filter(id=>JSON.stringify(a[k][id])!==JSON.stringify(b[k]?.[id])):[];
   list.push(title+' · '+(b[k]===undefined?'來源未記錄':'內容不同')+(diff.length?'（'+diff.slice(0,20).join('、')+'）':''));
  }
  return list;
 }
 function compare(parent,raw,current=Game.s){
  const box=node(parent,'div','','db-compare');
  try{
   const a=copy(current||{}),b=JSON.parse(raw),first=stats(copy(a)),second=stats(copy(b));
   const grid=node(box,'div','','db-stats');
   for(const label of ['項目','目前','候選'])node(grid,'strong',label);
   ['版本','日期','金幣','小狗','滿信賴','家具','紀念櫃','稱號'].forEach((label,i)=>{
    node(grid,'span',label);node(grid,'span',first[i]);node(grid,'span',second[i]);
   });
   const detail=node(box,'details');node(detail,'summary','可能失去或改變的紀錄');
   node(detail,'p',changes(a,b).join('\n')||'未發現已記錄項目的差異');
   for(const [title,source,target] of [['目前可能失去',a,b],['候選獨有或不同',b,a]]){
    const names=read(()=>{const held=Almanac.collection(target);return [...Almanac.collection(source)].filter(([id])=>!held.has(id)).map(([,entry])=>entry[0])});
    if(Array.isArray(names)&&names.length)node(detail,'p',title+'的收藏 · '+names.join('、'));
    const titles=read(()=>Titles.all().filter(t=>Titles.owned(source,t)&&!Titles.owned(target,t)).map(t=>t.name));
    if(Array.isArray(titles)&&titles.length)node(detail,'p',title+'的稱號 · '+titles.join('、'));
   }
   const issues=inspect(b);if(issues.length)node(detail,'p','來源檢查 · '+issues.join('、'));
   node(detail,'p','保留相容進度與未知欄位。舊檔缺少的行程與已讀紀錄從升級後開始，不推算過往。');
   if(!Game.storageOK||!Game.backupOK||Game.storageRestricted)node(box,'strong','備份可能不足，請先取消並下載目前存檔。');
  }catch{node(box,'p','無法完整比較，請先下載保留原檔。')}
 }
 const size=n=>(n/1024).toFixed(1)+' KiB';
 function health(box){
  const d=node(box,'details','','db-health');node(d,'summary','存檔健康與容量 · 唯讀檢查');
  const result=node(d,'div');
  d.ontoggle=async()=>{
   if(!d.open)return;
   result.replaceChildren();
   const s=Game.s,issues=inspect(s),copies=Game.backups();
   node(result,'p',issues.length?issues.join('\n')+'\n請先下載原檔，再核對較早備份。未修改進度。':'檢查項目未發現異常。');
   node(result,'p','版本 '+(s.version??'未知')+' · 目前 '+size(new Blob([JSON.stringify(s)]).size)+' · 備份 '+copies.length+' 份，共 '+size(new Blob(copies.map(b=>b.raw)).size));
   let stamp;
   try{stamp=Number(localStorage.getItem(CONFIG.SAVE_KEY+'_ts'))}catch{}
   node(result,'p','上次主檔成功時間 · '+(stamp>0?new Date(stamp).toLocaleString():'未知')+'\n'+(Game.storageOK&&Game.backupOK?'更換裝置前建議下載存檔。':'備份受限，請立即下載。'));
   const info=node(result,'p','瀏覽器可用容量 · 未知');
   try{const {quota,usage}=await navigator.storage.estimate();if(Number.isFinite(quota-usage))info.textContent='瀏覽器預估可用 '+size(Math.max(0,quota-usage))+'，主儲存額度另計。'}catch{}
  };
 }
 function protect(key='_beforeChange'){
  if(!Game.canWrite()||Game.committing)return false;
  if(Game.keepCopy(key))return true;
  UI.toast('無法備份，請先下載存檔並清出空間。此次變更已停止。',6000);return false;
 }
 return {inspect,compare,health,protect};
})();
