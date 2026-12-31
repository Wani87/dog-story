// Shared UI for the nine farm-life additions.
const Meadow=(()=>{
 const $=id=>document.getElementById(id);
 function add(parent,tag,text,fn,cls=''){
   const e=document.createElement(tag);e.className=cls;
   if(text)Art.fill(e,text);
   if(fn){e.type='button';e.onclick=fn}
   parent.append(e);return e;
 }
 const action=k=>document.querySelector('#actions [data-action="'+k+'"]').click();
 const path=k=>(Mobile.on?(k==='req'?'「日誌」':'「更多」'):'「功能」')+' → '+(k==='req'?'「委託」':'「存檔」');
 function hub(box,s,refresh){
   const row=add(box,'div','',null,'meadow-hub');
   const can=Game.canSpend()&&s.dogs.length;
   const care=add(row,'button',can?(Game.isNight()?'🐶 餵食與摸摸':'🐶 餵食、摸摸與丟球'):!s.dogs.length?'首次務農認識小狗':'今晚該休息了',()=>{DogUI.close();action('dogcare')});
   care.disabled=!can;care.id='care-shortcut';
   add(row,'button','小狗公園',()=>{DogUI.close();DogPark.open()});
   const panel=add(box,'details','',null,'brook');
   add(panel,'summary','夥伴中心 · 隨行 '+s.party.length+' ｜ 待讀 '+stories(s).length);
   const duty=Dogs.helpers(s).map(x=>x.id||x),pending=stories(s).map(d=>d.id);
   add(panel,'button','安排隊伍',()=>{const t=box.querySelector('.teams');t.open=true;t.scrollIntoView({block:'start'});t.querySelector('summary').focus({preventScroll:true})});
   add(panel,'button','全部小狗 · 搜尋與篩選',()=>{panel.open=false;const input=box.querySelector('input[type=search]');input.focus();input.scrollIntoView({block:'center'})});
   const feed=add(panel,'details');add(feed,'summary','新故事 · '+pending.length);
   const cards=add(panel,'div');
   for(const id of new Set([...s.party,...duty,...pending])){
     const d=Dogs.owned(s,id);if(!d)continue;
     const roles=[s.party.includes(id)&&'隨行',duty.includes(id)&&'值日',pending.includes(id)&&'待讀'].filter(Boolean);
     const btn=add(roles.length===1&&roles[0]==='待讀'?feed:cards,'button',DOG_BY_ID[id].name+' · '+roles.join('、')+' · '+bond(d)+' · 回憶簿',()=>{
       const y=$('panel-box').scrollTop,open=feed.open;
       DogUI.book(id,()=>{refresh();const root=$('panel-box'),hub=root.querySelector('.brook');hub.open=true;hub.querySelector('details').open=open;
       root.scrollTop=y;root.querySelector('[data-companion="'+id+'"]')?.focus({preventScroll:true})});
     });btn.dataset.companion=id;
   }
   if(!pending.length)add(feed,'p','今天沒有新的故事。');
   else add(feed,'small','隨行和值日夥伴的故事會標在下方的回憶簿。');
 }
 function update(s){
   if(!s)return;
   const flag=s.day===CONTEST.DAY&&!s.contest.done;
   const journal=$('dock-journal');
   if(journal){
     journal.classList.toggle('notice',flag||Requests.readyCount(s)>0);
     journal.setAttribute('aria-label',flag?'日誌，今天有比賽':'日誌');
   }
   document.body.classList.toggle('m-night',Game.isNight(s));
   $('dock-dogs')?.classList.toggle('notice',stories(s).length>0);
   ledger(s);
   climate(s);
   // UPDATE
 }
 const api={path,update,hub};
  function sheet(title){
   $('meadow')?.remove();
   const d=add(document.body,'dialog');d.id='meadow';d.setAttribute('aria-label',title);
   const head=add(d,'header');add(head,'strong',title);
   const x=add(head,'button','✕',()=>d.close());x.setAttribute('aria-label','關閉');
   const opener=document.activeElement;
   d.onclose=()=>{d.remove();if(!document.querySelector('dialog[open]')&&document.activeElement===document.body&&opener?.isConnected)opener.focus({preventScroll:true})};
   d.showModal();return d;
 }
 function link(d,label,fn){
   return add(d,'button',label,()=>{d.close();d.remove();fn()},'m-row');
 }
 function stories(s){return s.flags.muteDogStories?[]:s.dogs.filter(x=>!x.twig?.mute&&(TwigStory.status(x).available||PromiseBook.next(x)!==null))}
 // 從本存檔的作物紀錄與夥伴推算，查閱指南不會寫入任務進度。
 function firstSteps(s){
   const rows=Object.values(s.meadow?.crops||{});
   const picked=rows.some(r=>r[1]>0);
   const planted=picked||rows.some(r=>r[0]>0)||s.farm.some(t=>t.crop);
   return [planted,!!s.dogs.length,picked];
 }
 function fieldPlan(s){
   const ripe=Farming.ready(s).length,growing=Farming.sown(s);
   const left=growing.filter(i=>!s.farm[i].farmed&&!CROPS[s.farm[i].crop]?.hardy).length;
   const empty=Farming.empty(s).length,seeds=Farming.seeds(s).length;
   const task=ripe?'harvest':left||(!s.dogs.length&&growing.length)?'farm':empty&&seeds?'sow':null;
   return {ripe,left,empty,seeds,task};
 }
 api.fieldPlan=fieldPlan;
 function lesson(s){
   const dog=s.dogs.length;
   const {ripe,left,empty,seeds,task}=fieldPlan(s);
   const rest=['明早再出發','休息會結束今天。睡前可以先看清單，確認還有沒有想做的事。','查看今日清單',board];
   if(!Game.canSpend())return rest;
   if(Game.isNight(s)){
     if(empty&&!seeds)return ['補充當季種子','旅行雜貨商在村莊裡。買好當季種子，明早就能播種。',UI.inVillage?'找旅行雜貨商':'前往村莊 · 免費',
       ()=>UI.inVillage?document.querySelector('[data-npc="merchant"]').click():action('village')];
     if(!dog)return rest;
     return ['和小狗說晚安','挑一隻小狗摸摸或餵食。留意時間，22 點就要睡覺了。','選擇小狗',()=>action('dogcare')];
   }
   if(task==='harvest')return ['收下成熟的作物','有 '+ripe+' 塊田可以收成。滑過成熟的作物，或按「全部收好」。','收成 · 1 小時',()=>action('harvest')];
   if(task==='farm')return [dog?'照顧田裡的幼苗':'在田裡認識小狗',
     (left?'還有 '+left+' 塊田需要照顧。務農能幫作物長得更快。':Farming.sown(s).some(i=>!s.farm[i].farmed)?'冬甘藍不用照顧也能正常生長，仍可以到田裡找小狗。':'今天已經照顧過了，選「找找看有沒有小狗」就能再留一會兒。')+
     (dog?'睡過夜，明早再看它們長了多少。':'留意田邊的小腳印，務農時可以遇見小狗。'),'務農 · 1 小時',()=>action('farm')];
   if(task==='sow')return ['播下種子','選一種種子，滑過空田，或按「全部種」一次種好。若畫面還沒關閉，按「種好了」結束。一次播多塊田也只花 1 小時。','播種 · 1 小時',()=>action('sow')];
   if(empty&&!seeds)return ['準備下一批種子', (Farming.idleSeeds(s).length?'背包裡的種子不適合這一季。':'當季種子用完了。')+'18 點後前往村莊找旅行雜貨商。白天可以先去釣魚。','查看作物圖鑑',()=>guide()];
   if(dog)return ['田裡忙完了','作物過夜才會生長。趁天還亮，去陪小狗玩，或到森林釣魚、巡山。','選擇小狗',()=>action('dogcare')];
   return rest;
 }
 function handbook(){
   const s=Game.s,d=sheet('新手指南'),steps=firstSteps(s);
   const [title,body,label,run]=lesson(s);
   add(d,'h3',Game.clockText(s)+' · '+title);
   add(d,'p',body);
   link(d,label,run).id='learn-next';
   const progress=add(d,'article');progress.id='learn-progress';
   add(progress,'strong',steps.every(Boolean)?'牧場入門完成！':'牧場入門 · '+steps.filter(Boolean).length+' / 3');
   ['播下第一顆種子','認識第一隻小狗','收成第一份作物'].forEach((t,i)=>add(progress,'p',(steps[i]?'✓ 已完成　':'○ 待完成　')+t));
   const tips=[
     ['怎麼走動和互動？',Mobile.on?'點地面或拖左下搖桿移動。靠近目標後點選互動，也能從下方「行動」選擇工作。':'用 WASD 或方向鍵移動，靠近目標按 E 或數字鍵 1、2、3。也能點畫面下方的行動按鈕。'],
     ['怎麼認識更多小狗？','白天務農、釣魚或巡山時留意腳印。遇見小狗後，靠近牠摸摸，或從圖鑑安排隨行，一起工作。'],
     ['作物怎麼還沒長大？','作物過夜才會生長。有蟲害時先務農除蟲，否則作物會停止生長。晚上 18 點後，點時鐘旁的月亮就能結束今天。睡覺會跳過剩餘的時間。'],
     ['晚上可以做什麼？','18 點後可以陪小狗、到村莊買種子或找村民接委託。每月 15 日晚上還能到舞台參賽。'],
     ['怎麼儲存或找回指南？','從'+path('save')+'管理存檔。點「今日牧場」旁的清單也能重看指南。']
   ];
   for(const [q,a] of tips){const row=add(d,'details','',null,'learn-tip');add(row,'summary',q);add(row,'p',a)}
 }
 api.firstSteps=firstSteps;
 api.handbook=handbook;
 function board(){
   const s=Game.s,d=sheet((data(s).name||'四季牧場')+' · 今日清單'),day=!Game.isNight(s);
   add(d,'h3',Game.dateText()+' · '+Game.clockText(s));
   const urgent=Requests.ensure(s).list.filter(q=>Requests.left(s,q)<=2).sort((a,b)=>a.until-b.until);
   for(const q of urgent)link(d,(Requests.left(s,q)===1?'今天到期':'明天到期')+' · '+NPCS[q.npc].name+' · '+(Requests.ready(s,q)?'可交件':Requests.need(s,q)),()=>$('btn-req').click());
   link(d,'四季節慶 · '+Fairs.notice(s),FairsUI.show).classList.add('fair-today');
   const r=s.ranch,h=s.hive;
   const barn='畜舍 · '+(!r?'尚未領養':(r.care?'已照顧 '+r.care.count+' 隻':'待照顧 '+r.herd.length+' 隻')+' · 可領 '+Ranch.total(r.basket)+' 份');
   const hive='蜂箱 · '+(!h?'尚未選蜜源':h.age===3?'優質蜜可採收':h.age===2?'可採蜜，等一天可升級':'成熟度 '+h.age+'/3')+(h&&h.age<3&&!Hive.count(s,h.source)?' · 缺少盛開蜜源':'');
   if(!UI.inVillage)link(d,barn,()=>$('btn-ranch').click());else add(d,'p',barn);
   if(Life.daylight(s)&&!UI.inVillage)link(d,hive,()=>$('btn-garden').click());else add(d,'p',hive+' · 白天到花圃');
   if(!UI.inVillage){
     const task='今晚訂單 · '+(Stall.order(s)===0?'蔬果加工品':'畜產加工品');
     if(Life.daylight(s))link(d,'農產加工房 · '+task,()=>$('btn-process').click());
     else if(Game.canSpend())link(d,'農莊商店 · '+(s.stall?.closed?'查看收據':task),()=>$('btn-stall').click());
   }
   const meals='餐館 · 今晚已出餐 '+Kitchen.today(s).length+'/'+Kitchen.limit;
   if(UI.inVillage&&Kitchen.hours(s))link(d,meals+' · 查看菜單',()=>$('btn-kitchen').click());else add(d,'p',meals+' · 18:00 至 21:00 在村莊開火');
   link(d,'今日小日子 · 重看晨報',brief);
   link(d,'新手指南 · 下一步做什麼？',handbook);
   link(d,'🐾 小狗公園 · 丟球與尋寶',DogPark.open);
   const task=(key,label,n)=>{if(n)link(d,label+' · '+n+' 塊',()=>action(key))};
   if(day){
     task('harvest','🌾 收成',Farming.ready(s).length);
     task('farm','💧 照顧',fieldPlan(s).left);
     if(Farming.seeds(s).length)task('sow','🌱 播種',Farming.empty(s).length);
     else if(Farming.empty(s).length)link(d,'🎒 種子不足，晚上找雜貨商',()=>$('btn-inv').click());
     if(s.dogs.length)link(d,'🐶 陪伴小狗',()=>action('dogcare'));
     link(d,'🌲 前往森林溪流'+(s.flags.seen_forest?'':' · 尚未探索'),api.forest);
   }else if(Game.canSpend()){
     if(!UI.inVillage)link(d,'🏘️ 前往村莊'+(s.flags.seen_village?'':' · 尚未探索'),()=>action('village'));
     if(s.dogs.length)link(d,'🐶 陪伴小狗',()=>action('dogcare'));
   }
   const th=Contest.theme(s);
   const race='🏆 '+th.name+' · '+(s.contest.done?'本月已參賽':s.day===CONTEST.DAY?'今晚比賽':'還有 '+(CONTEST.DAY-s.day)+' 天');
   if(UI.inVillage)link(d,race,()=>$('btn-stage').click());else add(d,'p',race+'，晚上到村莊舞台。');
   link(d,'🌱 作物圖鑑',()=>guide());
   link(d,'📜 委託 · 可交件 '+Requests.readyCount(s)+' 件',()=>$('btn-req').click());
   for(const q of Story.list(s)){
     link(d,NPCS[q.npc].name+' · '+q.title+' · '+(q.ready?'可推進':q.hint),()=>UI.inVillage?document.querySelector('[data-npc="'+q.npc+'"]').click():$('btn-req').click());
   }
   for(const dog of stories(s))link(d,'📖 '+DOG_BY_ID[dog.id].name+' · 新故事',()=>DogUI.book(dog.id));
   add(d,'p',calendar(s));api.extras?.(d,s);
   link(d,'🌙 結束今天',()=>$('btn-sleep').click());
 }
 api.init=()=>{const list=add($('today-card'),'button','清單',board);list.id='today-list'};
 const sleep=add($('hud-time'),'button','🌙',()=>{if(World.canMove?.())$('btn-sleep').click()});sleep.id='m-sleep';sleep.setAttribute('aria-label','結束今天');
 const pins=new Map();
 let lastPos;
 function scene(blocked){
   const s=Game.s,p=World.actors.hero.root.position;
   document.body.classList.toggle('m-moving',!!lastPos&&!blocked&&Math.hypot(p.x-lastPos.x,p.z-lastPos.z)>.008);
   lastPos={x:p.x,z:p.z};
   const used=new Set();
   function pin(k,spot,label,fn,h=2){
     const pt=World.toScreen(spot,h);
     if(k==='letter'&&Object.values(World.dogActors).some(a=>{
       if(!a.root.visible)return false;
       const p=World.toScreen(a.root.position,a.baseH*.55);
       return Math.abs(pt.x-p.x)<55&&Math.abs(pt.top-p.top)<65;
     }))return;
     if(pt.x<26||pt.x>innerWidth-26||pt.top<70||pt.top>innerHeight-110)return;
     let b=pins.get(k);
     if(!b){b=add(document.body,'button','',null,'m-pin');pins.set(k,b)}
     if(k==='letter'){b.classList.add('letter');b.setAttribute('aria-label','新信件')}
     if(k.startsWith('keepsake')){b.classList.add('keepsake');b.setAttribute('aria-label',VillageDays.events[+k.slice(-1)].title)}
     Art.fill(b,label);b.style.left=pt.x+'px';b.style.top=pt.top+'px';b.onclick=fn;used.add(k);
   }
   if(!blocked){
     const a=World.area;
     if(a==='village'){
       for(const [id,n] of Object.entries(NPCS)){
         const loc={x:World.VILLAGE_OFF.x+n.place[0],z:World.VILLAGE_OFF.z+n.place[1]};
         const active=Fairs.ready(s)&&Fairs.current(s).host===id||Requests.of(s,id)||Story.list(s).some(q=>q.npc===id)||(id==='farmer'&&VillageDays.options(s).some(v=>!s.villageDays?.[v.value]?.day));
         if(active&&Orchard.hints)pin(id,loc,'💬',()=>document.querySelector('[data-npc="'+id+'"]').click());
         api.decor?.(s,id,loc,pin);
       }
     }else if(a==='farm'){
       const night=Game.isNight(s),key=night?'village':'forest';
       if(Orchard.hints&&!s.flags['seen_'+key])pin(key,World.SPOTS[night?'sign':'gate'],night?'村莊 ›':'森林 ›',night?()=>action('village'):api.forest);
       api.mailPin?.(s,pin);
     }
   }
   for(const [k,v] of pins)if(!used.has(k)){v.remove();pins.delete(k)}
 }
 Object.assign(api,{scene,board,stories,sheet,link,add});
 const safe=n=>Number.isSafeInteger(n)&&n>=0?n:0;
 function restore(s){
   const old=s.meadow||{},m=s.meadow={crops:{}};
   if(old.brief?.date===Wild.dayKey(s)&&Array.isArray(old.brief.items))
     m.brief={date:old.brief.date,items:cleanBrief(old.brief.items)};
   for(const k of Object.keys(CROPS)){
     const row=old.crops?.[k];
     if(row)m.crops[k]=[safe(row[0]),safe(row[1]),safe(row[2])];
   }
   if(old.log?.date===Wild.dayKey(s)){
     const l=old.log;m.log={date:l.date,last:s.gold,credit:safe(l.credit),debit:safe(l.debit),trust:safe(l.trust)};
   }
   m.stamps=Array.isArray(old.stamps)?[...new Set(old.stamps.filter(v=>Number.isInteger(v)&&v>=0&&v<16))]:[];
   m.pages=Array.isArray(old.pages)?old.pages.filter(v=>typeof v==='string').slice(0,60).map(v=>v.slice(0,900)):[];
   m.name=cleanName(old.name);
   m.mail=(Array.isArray(old.mail)?old.mail:[]).filter(v=>v&&Number.isInteger(v.id)&&letters[v.id]&&typeof v.date==='string'&&/^\d+-\d+-\d+$/.test(v.date)).slice(0,24).map(v=>({id:v.id,date:v.date,read:v.read===true}));
   m.delivery=typeof old.delivery==='string'?old.delivery:'';
   m.choices={};
   for(const [key,v] of Object.entries(old.choices||{}))if(/^\d+-[0-3]$/.test(key)&&[0,1].includes(v))m.choices[key]=v;
   if(Number.isInteger(old.reply)&&old.reply>=34&&old.reply<42)m.reply=old.reply;
   const q=old.plan;
   if(q?.date===Wild.dayKey(s)&&Number.isInteger(q.kind)&&q.kind>=0&&q.kind<=5)
     m.plan={date:q.date,kind:q.kind,sown:q.sown===true,observed:q.observed===true,first:q.first===true,jobs:safe(q.jobs)};
   ledger(s);return m;
 }
 const data=s=>s.meadow||restore(s);
 function count(s,k,n){
   if(s!==Game.s)return;
   if(!n)plan(s).sown=true;
   const a=data(s).crops[k]??=[0,0,0];
   if(n){a[1]+=n;a[2]=Math.max(a[2],n)}else a[0]++;
 }
 function profit(k){
   const c=CROPS[k],gross=FARM.HARVEST_YIELD*(c.times||1)*Village.sellPrice('crop_'+k);
   return SHOP.seeds[k]?gross-SHOP.seeds[k]:null;
 }
 const season=c=>c.season==null?'全年':CONFIG.SEASONS[c.season]+'季';
 function source(k){
   const id=k.slice(5),c=CROPS[id];
   if(k.startsWith('crop_')&&c)return c.name+' · '+season(c)+' · '+(SHOP.seeds[id]?'夜間雜貨商買種':'巡山深林、山頂或挖掘點找種子')+'，每天照顧 '+Farming.nights(id,Game.s.tools.hoe).tended+' 晚。';
   if(k.startsWith('fish_'))return '白天到森林溪流釣魚 · '+season(FISH.find(f=>f.id===id)||{});
   if(k.startsWith('forage_'))return '巡山採集 · '+season(FORAGE[k.slice(7)]||{});
   if(MATERIALS[k])return '白天帶小狗巡山，收集'+(MATERIALS[k].kind==='wood'?'木材':'礦石')+'。';
   return '查看背包中的取得方式';
 }
 function guide(s=Game.s){
   const d=sheet('作物圖鑑'),m=data(s);
   add(d,'p','每株基準淨收入按全部收次的基本產量，扣除一顆種子的價格。未計加成、蟲害及時間成本。紀錄從更新後起算。');
   const sort=add(d,'select');sort.setAttribute('aria-label','作物排序');
   ['當季優先','每株淨收入','收成數量'].forEach((t,i)=>sort.add(new Option(t,i)));
   const grid=add(d,'div');
   function render(){
     grid.replaceChildren();
     const rank=k=>[+Farming.inSeason(s,k),profit(k)??-1,m.crops[k]?.[1]||0][+sort.value];
     for(const k of Object.keys(CROPS).sort((a,b)=>rank(b)-rank(a))){
       const c=CROPS[k],r=m.crops[k]||[0,0,0],row=add(grid,'article');
       add(row,'b','[[crop_'+k+'|'+c.emoji+']] '+c.name+' · '+season(c)+' · '+(profit(k)==null?'非賣種':profit(k)+' 金幣／株'));
       add(row,'p','播種 '+r[0]+' 株 · 收成 '+r[1]+' 份 · 單次最高 '+r[2]+' 份');
       add(row,'small',source('crop_'+k)+(c.tip||''));
     }
   }
   sort.onchange=render;render();
 }
 function entry(id,label,fn){
   const b=add($('fn-main'),'button',label,fn,'small');b.id=id;return b;
 }
 entry('btn-crops','🌱 作物',()=>guide());
 entry('btn-learn','新手指南',handbook);
 Object.assign(api,{guide,profit,source,count,data,restore,entry});
 function ledger(s){
   const m=data(s),date=Wild.dayKey(s);
   if(m.log?.date!==date)m.log={date,last:s.gold,credit:0,debit:0,trust:s.dogs.reduce((a,d)=>a+(d.trust||0),0)};
   if(!Object.getOwnPropertyDescriptor(s,'gold')?.get){
     let value=s.gold;
     Object.defineProperty(s,'gold',{enumerable:true,configurable:true,get:()=>value,set(next){
       const log=ledger(s),diff=next-value;
       if(diff)log[diff>0?'credit':'debit']+=Math.abs(diff);
       log.last=value=next;
     }});
   }
   return m.log;
 }
 function settle(s){
   const l=ledger(s),delta=s.gold-l.last;
   if(delta){l[delta>0?'credit':'debit']+=Math.abs(delta);l.last=s.gold}
 }
 const days=s=>(s.month%2?15:0)+15-s.day;
 function calendar(s){
   const i=Wild.season(s),next=(i+1)%4;
   const names=j=>Object.values(CROPS).filter(c=>c.season===j).map(c=>c.name).join('、');
   const lines=[];
   if(days(s)<=3)lines.push((days(s)?'再 '+days(s)+' 天到季末':'今天是本季最後一天')+'，換季後暫停播種 '+names(i)+'。');
   const j=days(s)<=3?next:i;
   lines.push(CONFIG.SEASONS[j]+'季手札 · '+VillageDays.events[j].title,'當季播種　'+names(j),'限定魚種　'+FISH.filter(f=>f.season===j).map(f=>f.name).join('、'));
   return lines.join('\n');
 }
 function summary(s){
   const l=ledger(s),delta=s.gold-l.last,plus=l.credit+Math.max(delta,0),minus=l.debit+Math.max(-delta,0);
   const gain=s.dogs.reduce((a,d)=>a+(d.trust||0),0)-l.trust;
   return '收入 '+plus+'　支出 '+minus+'　淨額 '+(plus-minus)+'\n夥伴信賴變動 '+(gain>=0?'+':'')+gain;
 }
 function memory(s){
   const pals=s.dogs.filter(x=>x.togetherLast===Wild.dayKey(s)||s.dogDaily[x.id]);
   const pal=pals[Requests.day(s)%Math.max(1,pals.length)]||Dogs.owned(s,s.party[0]);
   const sky=weather(s),j=s.journal||{};
   const intro=pal?DOG_BY_ID[pal.id].name+'（信賴 '+pal.trust+'）':'小屋旁的風鈴';
   const note=j.fish?'今天釣上 '+j.fish+' 尾魚。回來的路上，水桶還晃個不停。':j.harvest?'今天收了 '+j.harvest+' 份作物，籃底還留著幾片葉子。':({雪:'雪地裡的小腳印一直延伸到家門口。',雨:'把沾了雨水的鞋子晾在門前，聽了一會兒雨。',晴:'夕陽把籬笆的影子拉得好長。',多雲:'雲影慢慢越過田埂，天就暗了。'})[sky];
   return sky+' · '+intro+'\n'+note;
 }
 function fieldNotes(s){
   const {empty,seeds,left}=fieldPlan(s),notes=[];
   const duty=s.help?.day===Wild.dayKey(s)&&s.help.by?.length;
   if(left&&!duty)notes.push('還有 '+left+' 塊田等你照顧');
   if(empty)notes.push(seeds?'有 '+empty+' 塊空田可以播種':'當季種子用完了，晚上可以找旅行雜貨商');
   if(!duty&&!notes.length&&!Farming.ready(s).length)notes.push('田裡沒有待辦，今天可以去森林走走');
   return notes;
 }
 function cleanBrief(items){
   return items.filter(t=>typeof t==='string').slice(0,24).map(t=>
     t.slice(0,500).replace(/\[\[[^|\]]+\|([^\]]*)\]\]/g,'$1'));
 }
 function saveBrief(s,items){
   data(s).brief={date:Wild.dayKey(s),items:cleanBrief(items)};
 }
 function brief(){
   const s=Game.s,d=sheet('今日小日子'),saved=data(s).brief;
   add(d,'h3',Game.dateText()+' · '+weather(s));
   const items=saved?.date===Wild.dayKey(s)?saved.items:null;
   if(items?.length){
     add(d,'strong','早上收到的消息');
     const list=add(d,'ul','',null,'morning-list');
     for(const item of items)add(list,'li').textContent=item;
   }else{
     const {ripe}=fieldPlan(s);
     add(d,'strong','目前的牧場');
     if(ripe)add(d,'p','有 '+ripe+' 塊田可以收成。');
     for(const note of fieldNotes(s))add(d,'p',note);
     add(d,'p',lesson(s)[1]);
   }
   link(d,'查看今日清單',board);
   if(data(s).pages.length)link(d,'翻閱牧場日記',archive);
 }
 entry('btn-brief','今日小日子',brief);
 Object.assign(api,{fieldNotes,saveBrief,brief});
 function companions(s){
   const pals=s.dogs.filter(d=>d.togetherLast===Wild.dayKey(s)||s.dogDaily[d.id]>0);
   const lines=[];
   if(pals.length)lines.push('一起度過今天 · '+pals.slice(0,5).map(d=>DOG_BY_ID[d.id].name).join('、')+(pals.length>5?' 等 '+pals.length+' 隻':''));
   if(s.help?.day===Wild.dayKey(s)&&s.help.by?.length)
     lines.push('早晨值日 · '+s.help.by.map(([id,n])=>DOG_BY_ID[id]?.name+' 照顧 '+n+' 塊田').join('、'));
   return lines;
 }
 function recapLines(s){
   const a=stamp(s),q=plan(s),today=Wild.dayKey(s);
   const met=s.dogs.filter(d=>d.met?.join('-')===today).map(d=>DOG_BY_ID[d.id].name);
   return [memory(s),Game.recap(),summary(s),...companions(s),
     a.done?'完成手札 · '+a.label+(q.first?' · 首次取得印記':' · 已收藏'):'',
     met.length?'初次相遇 · '+met.slice(0,6).join('、')+(met.length>6?' 等 '+met.length+' 隻':''):'',
     q.jobs?'今天替村民辦好了 '+q.jobs+' 件事。':'',
     s.contest.done&&s.day===CONTEST.DAY?(s.contest.won?'今天和夥伴一起奪冠了！':'完成了這個月的比賽。'):'',
     s.grew?.length?'更親近了 · '+s.grew.slice(0,6).map(id=>DOG_BY_ID[id]?.name).join('、'):'',
     data(s).reply?'已寄出 · '+postcards[Math.floor((data(s).reply-34)/2)][1+(data(s).reply-34)%2]:''
   ].filter(Boolean);
 }
 api.completedJob=s=>{const q=plan(s);q.jobs=(q.jobs||0)+1};
 function record(s){
   const m=data(s),page=[Game.dateText(),...recapLines(s)].join('\n');
   if(m.pages[0]?.startsWith(Game.dateText()+'\n'))m.pages.shift();
   m.pages.unshift(page);m.pages.length=Math.min(m.pages.length,60);
   Yearbook.record(s,page,ledger(s));
 }
 function archive(){
   const d=sheet('牧場日記 · 最近 60 天'),pages=data(Game.s).pages;
   d.classList.add('diary');
   showPages(d,pages);
 }
 function showPages(d,pages){
   if(!pages.length)add(d,'p','結束今天後，就能在這裡重讀第一篇日記。');
   for(const page of pages){const row=add(d,'details'),[date,...body]=page.split('\n');add(row,'summary',date);add(row,'p').textContent=body.join('\n')}
 }
 entry('btn-pages','牧場日記',archive);
 Object.assign(api,{record,archive});
 function night(s){
   if(s.flags.eveningOff)return;
   const d=sheet('晚安 · '+Game.dateText());
   const [scene,work,money,...events]=recapLines(s);
   const section=(title,body)=>{
     add(d,'h3',title);
     add(d,'article',body,null,'day-lines');
   };
   section('今天的牧場日記',scene+'\n'+work.replace(/^晚安 · /,''));
   if(events.length)section('夥伴與今日足跡',events.join('\n'));
   section('收支與信賴',money);
   const tomorrow=['明天天氣 · '+weather(s,1)];
   const ripe=Farming.ready(s).length,bugs=s.farm.filter(t=>t.bug).length;
   if(ripe)tomorrow.push('還有 '+ripe+' 塊成熟作物，明早記得收成。');
   if(bugs)tomorrow.push(bugs+' 塊田有蟲害，明早看看是否還需要除蟲。');
   if(s.day===CONTEST.DAY-1)tomorrow.push('明晚到村莊舞台參加「'+Contest.theme(s).name+'」。');
   if(!days(s))tomorrow.push('明天換季，播種前先檢查當季種子。');
   section('明天的安排',tomorrow.join('\n'));
   const past=add(d,'details');add(past,'summary','翻閱舊日記');
   showPages(past,data(s).pages);
   add(d,'p',calendar(s));
   add(d,'button','迎接明天',()=>d.close(),'m-row');
   return new Promise(resolve=>{
     const t=s.hour>=CONFIG.DAY_END?setTimeout(()=>d.close(),6500):null;
     for(const key of ['pointerdown','keydown','scroll'])d.addEventListener(key,()=>clearTimeout(t),{once:true});
     d.addEventListener('close',()=>{clearTimeout(t);resolve()},{once:true});
   });
 }
 let prevGold,raf,owner;
 function balance(s){
   const el=$('res-gold'),now=s.gold;
   if(owner===s&&prevGold===now)return;
   cancelAnimationFrame(raf);
   const from=owner===s?Number(el.textContent):now;
   owner=s;prevGold=now;
   if(from===now||document.documentElement.classList.contains('quiet')){el.textContent=now;return}
   const start=performance.now();
   function draw(t){const u=Math.max(0,Math.min(1,(t-start)/360));el.textContent=Math.round(from+(now-from)*(1-(1-u)**3));if(u<1)raf=requestAnimationFrame(draw)}
   raf=requestAnimationFrame(draw);
 }
 Object.assign(api,{calendar,summary,ledger,settle,night,balance});
 const cleanName=x=>typeof x==='string'?Array.from(x.replace(/[<>\[\]\x00-\x1f]/g,'').trim()).slice(0,12).join(''):'';
 function naming(){
   const s=Game.s,d=sheet('牧場命名'),input=add(d,'input');
   input.maxLength=12;input.value=data(s).name||'四季牧場';input.setAttribute('aria-label','牧場名稱');
   add(d,'p','最多 12 個字，會顯示在首頁與今日清單。');
   add(d,'button','保存名稱',async()=>{
     const name=cleanName(input.value);
     if(!name){input.focus();return}
     const ok=await Game.commit(t=>{if(t!==s)return;const m=data(t),old=m.name;m.name=name;return()=>m.name=old});
     if(ok==='ok'){d.close();UI.toast('已保存牧場名稱')}else add(d,'p','無法寫入，已保留舊名稱。');
   },'m-row');
 }
 const namingButton=add($('fn-set'),'button','牧場命名',naming,'small');namingButton.id='btn-name';
 async function title(){
   const s=Game.s,ov=$('start-overlay'),id=s.party[0]||'shiba_sakura';
   const bg=Art.icon('meadow_title_'+Wild.season(s));
   if(bg){ov.style.backgroundImage='url("'+bg+'")';ov.classList.add('has-bg');ov.dataset.season=Wild.season(s)}
   const line=add($('start-box'),'b','',null,'farm-name');
   line.textContent=data(s).name||'四季牧場';$('start-box').prepend(line);
   const dog=DogUI.thumb(id,192,0,Dogs.owned(s,id)?.shiny);dog.id='title-pup';ov.append(dog);
   const bug=add(ov,'img');bug.id='title-fly';bug.alt='';bug.src=Art.icon('meadow_prop_0');
   if(document.documentElement.classList.contains('quiet'))return;
   const poses={};
   for(const key of ['walk','tail']){
     Art.needPoses(key==='walk'?'gait':'life',id).then(async a=>{
       if(!a?.[key])return;
       const img=new Image();img.src=a[key];await img.decode();poses[key]=img;
     }).catch(()=>{});
   }
   const ctx=dog.getContext('2d');
   let frame=0;
   const timer=setInterval(()=>{
     if(ov.classList.contains('hidden')){clearInterval(timer);return}
     const phase=frame++%64,move=phase%32<22,u=Math.min(1,(phase%32)/22),x=phase>=32?1-u:u;
     dog.style.left=12+52*x+'%';dog.style.transform=phase>=32?'scaleX(-1)':'';
     bug.style.left=12+52*x+(phase<32?14:-6)+'%';
     const img=poses[move?'walk':'tail'];
     if(img){ctx.clearRect(0,0,192,192);ctx.drawImage(img,(phase%2)*img.width/2,0,img.width/2,img.height,0,0,192,192)}
   },160);
 }
 Object.assign(api,{title,naming});
 const mouthCache=new WeakMap();
 function muzzle(img,frames,index){
   if(!img?.width)return {x:.77,y:.43};
   if(!mouthCache.has(img))mouthCache.set(img,{});
   const cached=mouthCache.get(img),key=frames+'-'+index;
   if(cached[key])return cached[key];
   const c=document.createElement('canvas');c.width=c.height=96;
   const ctx=c.getContext('2d'),w=img.width/frames;
   ctx.drawImage(img,index*w,0,w,img.height,0,0,96,96);
   const px=ctx.getImageData(0,0,96,96).data;
   let best=-Infinity,x=75,y=40;
   for(let j=22;j<=61;j++)for(let i=58;i<=94;i++){
     const o=4*(j*96+i);
     if(px[o+3]<160||px[o]+px[o+1]+px[o+2]>290)continue;
     const score=i-Math.abs(j-39)*.32-(px[o]+px[o+1]+px[o+2])*.02;
     if(score>best){best=score;x=i;y=j}
   }
   return cached[key]={x:(x-5)/96,y:(y+6)/96};
 }
 api.muzzle=muzzle;
 function voice(id){
   if(!DOG_BY_ID[id])return {pitch:515,gap:.17,fall:.49,type:'triangle'};
   const i=Math.max(0,DOGS.findIndex(d=>d.id===id));
   const dog=typeof Game!=='undefined'&&Game.s&&Dogs.owned(Game.s,id);
   const mood=dog?World.dogActors?.[id]?.doing:null;
   const tone=mood==='toy'?1.23:mood==='shelter'?.82:1;
   return {pitch:(365+(i*73)%335)*tone,gap:.14+(i%6)*.017,fall:.43+(i%5)*.05,type:i%3===0?'triangle':'sawtooth'};
 }
 function bond(d){
   const g=Dogs.growth(d),n=g.next;
   return g.name+' · '+(n?'距離「'+n.name+'」還差 '+Math.max(0,n.trust-d.trust)+' 信賴或 '+Math.max(0,n.days-g.days)+' 天相處':'已達最高階段');
 }
 function routine(s,d,hour,rain){
   if(!d)return '';
   const date=Wild.dayKey(s);
   if(rain)return 'shelter';
   const first=s.dogs.find(x=>!s.party.includes(x.id));
   if(hour<9&&first===d)return 'door';
   const then=d.togetherLast?.split('-').map(Number)||d.met;
   const age=Array.isArray(then)?(s.year-then[0])*120+(s.month-then[1])*15+s.day-then[2]:0;
   if(age>=3&&d.togetherLast!==date)return 'toy';
   if(d.togetherDays>=3||d.trust>=40)return 'visit';
   return '';
 }
 function relationship(box,d){
   const r=add(box,'article','',null,'m-bond');add(r,'div',bond(d));
   const kind=World.dogActors?.[d.id]?.doing;
   add(r,'small',({toy:'想玩拔河',door:'在門口等你',shelter:'正在屋簷下歇腳',visit:'想靠近你'})[kind]||(d.trust>=40?'信任地望著你':'好奇地打量你'));
   add(r,'button','聽聽叫聲',async()=>{
     const message=await Sound.previewBark(d.id,()=>{
       const dog=box.querySelector('.bk-who canvas');
       if(!dog?.animate || matchMedia('(prefers-reduced-motion: reduce)').matches)return;
       dog.barkHop?.cancel();
       dog.barkHop=dog.animate([
         {transform:'translateY(0)'},{transform:'translateY(-9px) rotate(-4deg)',offset:.4},
         {transform:'translateY(0)',offset:.8},{transform:'translateY(-2px)',offset:.9},
         {transform:'translateY(0)'}
       ],{duration:390,easing:'ease-out'});
     });
     if(message)UI.toast(message);
   },'meadow-link');
 }
 Object.assign(api,{voice,bond,routine,relationship});
 const homes=['farmer','kid','lumberjack','mayor'];
 const later=[
 ['長凳又多添了一截。奶奶說，下次你也得留下來吃。','窗邊添了一本小相簿，第一張是你種的菜。'],
 ['門柱換成了花盆。小狗進球時，連花瓣也跟著跳起來。','木桶上的白線還在，小裁判每天傍晚都來補一筆。'],
 ['歪歪的蔬菜賣得最快，木匠正在刻新的價牌。','猜中兔耳朵的是小男孩。木牌上又多了一個小爪印。'],
 ['守夜人把空碗送了回來，裡頭裝著剛烤好的番薯。','燈一直亮著。村長把最後一碗熱湯留給晚歸的你。']
 ];
 function villageLife(s,id){
   const i=homes.indexOf(id),e=VillageDays.events[i],v=e&&s.villageDays?.[e.id];
   if(!e)return null;
   if(!v?.day){
     if(i!==Wild.season(s)&&!v)return null;
     const tasks=['挑選湯鍋','替球場畫線','整理菜攤','點亮村口的燈'];
     return {phase:'before',icon:'meadow_prop_'+(i+2),text:(v?'食材到齊了！':'還在等食材。')+'我正在'+tasks[i]+'。',shift:-.18};
   }
   const elapsed=(s.year-v.day[0])*120+(s.month-v.day[1])*15+s.day-v.day[2];
   const phase=elapsed===0?'event':elapsed===1?'tomorrow':'later';
   const follow=['昨天的湯鍋洗好了，長凳留給大家歇腳。','昨晚的小球滾進花圃，今天終於找到啦！','菜攤收起來了，今天我在補昨天的價牌。','昨晚留下的那盞燈，天亮才熄。'];
   const duties=[['正忙著替鄰居分湯','把長凳搬回屋簷下'],['正在練習射門','正在收好球門和白線'],['替攤上的菜刻價牌','正在整理明早的菜籃'],['正在替大家添湯','替晚歸的村民留了燈']];
   return {phase,icon:'meadow_prop_'+(i+2),text:(phase==='event'?'今晚的活動真熱鬧！':phase==='tomorrow'?follow[i]:'')+duties[i][+(s.hour>=20)]+'。'+later[i][v.choice],shift:s.hour>=20?-.38:.34};
 }
 api.villageLife=villageLife;
 function souvenir(i){
   const e=VillageDays.events[i],a=Game.s.villageDays?.[e.id];if(!a?.day)return;
   const d=sheet(e.title+' · 後來');
   const img=add(d,'img');img.src=Art.icon('meadow_prop_'+(i+2));img.alt=e.title;img.width=112;
   add(d,'p',later[i][a.choice]);link(d,'回到相簿',()=>DogUI.dex(()=>{},'album'));
 }
 function decor(s,id,loc,pin){
   const i=homes.indexOf(id);
   if(i<0||!s.villageDays?.[VillageDays.events[i].id]?.day)return;
   pin('keepsake'+i,{x:loc.x+1.6,z:loc.z+.5},'[[meadow_prop_'+(i+2)+'|]]',()=>souvenir(i),.15);
 }
 async function illustrate(box,id,n){
   const i=Object.keys(PromiseBook.tales).indexOf(id)*2+n;
   if(i<0||!await Art.need('meadow_story')||!box.isConnected)return;
   const scene=box.querySelector('section');
   const im=new Image();im.alt=PromiseBook.tales[id].titles[n];im.src=Art.icon('meadow_story_'+i);
   try{await im.decode()}catch{return}
   scene.replaceChildren(im);scene.classList.add('postcard');
 }
 function storyboard(id,n){
   const dog=DOG_BY_ID[id],t=DogTales.info(id);
   const pilot=['shiba_sakura','poodle_wreath','collie_basket'].indexOf(id);
   const line=t?[t.hook,t.discovery,t.ending][n]:'田埂木枝';
   const job=pilot>=0?pilot:/河|溪|魚|湖|波紋|海岸/.test(line)?1:/松果|山路|山頂|林|灌木/.test(line)?2:/農田|花圃|田埂|菜園/.test(line)?0:['farm','fish','patrol'].indexOf(dog.trigger);
   const props=[['農具與歪木枝','田埂與幼苗','並排的木枝'],['岸邊扁石','小魚與漣漪','花環倒影'],['松果與半簍','竹簍與雛鳥','飛鳥與屋頂']];
   const icon=[['seed_tomato','hoe_1','crop_tomato'],['rod_1','fish_carp','fish_koi'],['deco_log','forage_matsutake','gem_dustruby']][job][n];
   if(DOG_EDITION[id])return {key:'memo_'+id+'_'+n,place:t.titles[n],item:DOG_EDITION[id][9],icon:null,beat:t.titles[n],line};
   return {key:pilot>=0?'spring_story_'+(pilot*3+n):'brook_scene_'+(dog.season*3+job),place:['田間','水邊','山林'][job],item:pilot>=0?props[pilot][n]:icon,icon:pilot>=0?null:icon,beat:['初遇與選擇','發現與回應','一起留下的習慣'][n],line};
 }
 api.storyboard=storyboard;
 function chapter(scene,d,page,n){
   const frame=storyboard(d.id,n);
   scene.dataset.scene=frame.key;
   const paint=uri=>{if(uri&&scene.dataset.scene===frame.key)scene.style.backgroundImage='url("'+uri+'")'},have=Art.icon(frame.key);
   if(have)paint(have);else{scene.style.backgroundImage='';Art.pic(frame.key).then(paint)}      // 插圖讀到才載；翻得快時不會貼到別章
   scene.classList.add('meadow-chapter');
   scene.style.backgroundPosition=(35+page*10)+'% '+(52+n*15)+'%';
   scene.style.backgroundSize='cover';
   scene.style.backgroundRepeat='no-repeat';
   scene.dataset.chapter=String(n);
   // Leave the focal object clear. Close-ups use the full panel.
   if(scene.dataset.view==='detail')scene.firstElementChild.hidden=true;

 }
 Object.assign(api,{illustrate,chapter,decor,souvenir});
 const letters=[
   ['奶奶的春日邀請','菜園的豌豆冒芽了。若有番茄或豌豆，晚上帶三份給我，我教你熬湯。'],
   ['廣場的白線','孩子們在等第一顆西瓜，帶一顆西瓜或一根玉米來找奶奶吧。'],
   ['空竹籃','木匠留了個小攤，帶兩份胡蘿蔔或南瓜來，讓我們擺滿它。'],
   ['窗邊的燈','天黑得早，兩份冬甘藍或白蘿蔔能暖一桌人。奶奶在村裡等你。'],
   ['今晚是比賽日','記得選好參賽犬。連續十個月奪冠可以獲得傳奇釣竿。'],
   ['牧場小報','信箱會保留最近 24 封信。看見田邊的標記，就知道哪裡需要你。'],
   ['雨滴敲窗','雨點敲在狗屋的瓦片上。小狗們喜歡待在屋簷旁，田裡仍需要你照顧。'],
   ['雪地腳印','在一列爪印旁，你找到一片落葉。明天一起到林子裡看看吧。']
 ];
 VillageDays.events.forEach((e,i)=>letters.push([e.title+' · 老朋友','還記得我們一起忙碌的那一天嗎？打開今日清單，看看後來發生的事。']));
 VillageDays.events.forEach(e=>letters.push([e.title+' · 接續','食材已經收到了，今晚來找奶奶繼續吧。']));
 const outings=[
   ['花圃的第一籃','奶奶想用今天的收成裝飾窗臺。'],['溪邊的粉紅花瓣','小男孩說，魚也會追著花瓣游。'],['替春苗撐傘','躲進屋簷的小狗需要陪伴。'],['融雪的小徑','一起在雪上踩出腳印。'],
   ['盛夏果籃','木匠想看看夏天的顏色。'],['河面的小圈圈','釣客在橋頭等你的漁獲消息。'],['雨中的小裁判','聽聽小狗在雨中的叫聲，陪牠玩一會。'],['夏日冰晶','陪小狗看冰晶。'],
   ['秋收市集','為村裡的小攤摘一份作物。'],['楓葉下的魚影','橋下藏著一尾跟楓葉一樣快的魚。'],['濕漉漉的尾巴','回家幫小狗擦乾，陪牠一會。'],['霜降','陪小狗看霜。'],
   ['暖鍋食材','把一份新鮮的收成帶回屋裡。'],['冷溪的燈火','讓冬日的魚竿再彎一次吧。'],['屋簷滴水','陪小狗看雨。'],['雪地雙行印','村長想知道你的腳印旁有沒有小爪印。']
 ];
 letters.push(...outings,['夥伴留的小紙條','門邊多了一條紅白繩子。今晚來陪我玩吧！'],['訓練師的來信','一起走過的日子不會白費。去夥伴中心看看，離下一次成長還有多遠？']);
 const postcards=[
  ['奶奶想把第一束春花放在哪裡？','放在井邊','送到教室','來打水的人都留了一朵花，井邊快成花圃了。','孩子們照著花瓣畫了一隻粉紅色的小狗。'],
  ['小裁判想辦一場消暑賽，你選哪一種？','溪邊放紙船','樹蔭下接水球','你的小船繞過大石頭，第一個靠岸！','水球沒破，小狗卻把整桶水打翻了。'],
  ['木匠拾了一籃落葉，想做一份禮物。','壓成書籤','拼成門牌','翻開木匠的帳本，每一頁都有秋天的氣味。','新門牌有片葉子歪了，看起來像在搖尾巴。'],
  ['村長要替晚歸的人留一盞燈。','掛在橋邊','掛在村口','溪面映出兩排燈，昨晚的路特別亮。','燈下多了幾行小腳印，大家都平安回家了。']
 ];
 postcards.forEach((v,i)=>letters.push([CONFIG.SEASONS[i]+'日回信 · '+v[1],v[3]],[CONFIG.SEASONS[i]+'日回信 · '+v[2],v[4]]));
 function chooseCard(d,s){
   const i=Wild.season(s),key=s.year+'-'+i,m=data(s),v=postcards[i];
   const row=add(d,'details','',null,'season-letter');add(row,'summary',CONFIG.SEASONS[i]+'季來信 · '+(m.choices[key]==null?'等你回覆':'已回覆'));
   add(row,'p',v[0]);
   if(m.choices[key]!=null){add(row,'p','你選了「'+v[m.choices[key]+1]+'」。'+(m.reply?'明天留意信箱。':''));return}
   for(const j of [0,1])add(row,'button',v[j+1],async()=>{
     if(Game.s!==s||m.choices[key]!=null)return;
     const result=await Game.commit(t=>{
       if(s!==t||m.choices[key]!=null)return;
       m.choices[key]=j;m.reply=34+i*2+j;
       return ()=>{delete m.choices[key];delete m.reply};
     });
     if(result==='ok'){inbox();UI.toast('已寄出，明天看看回信吧。')}else UI.toast('未能寄出，請稍後再試。');
   },'post-choice');
 }
 const goals=['收成一份作物','釣到一尾魚','與小狗相處','播下一顆種子','照顧一塊田','觀察天氣'];
 function plan(s){
   const m=data(s),date=Wild.dayKey(s);
   if(m.plan?.date===date)return m.plan;
   const j=s.journal?.date===date?s.journal:{},day=s.hour<18;
   const sky=weather(s),hasDog=s.dogs.length>0;
   const kind=j.harvest?0:j.fish?1:day&&Farming.ready(s).length?0:
     day&&Farming.sown(s).some(i=>!s.farm[i].farmed)?4:
     day&&Farming.empty(s).length&&Farming.seeds(s).length&&(Requests.day(s)===1||sky==='晴'||!hasDog)?3:
     day&&sky==='多雲'?1:hasDog&&s.hour<22?2:5;
   return m.plan={date,kind};
 }
 function outing(s){
   const k=['晴','多雲','雨','雪'].indexOf(weather(s)),id=Wild.season(s)*4+k,j=s.journal?.date===Wild.dayKey(s)?s.journal:{};
   const q=plan(s),done=!!(q.observed||[j.harvest,j.fish,s.dogs.some(d=>d.togetherLast===Wild.dayKey(s)||s.dogDaily[d.id]>0),q.sown,s.farm.some(t=>t.farmed),false][q.kind]);
   return {id,done,label:outings[id][0]+' · '+goals[q.observed?5:q.kind]};
 }
 function stamp(s){
   const a=outing(s),m=data(s);
   if(a.done&&!m.stamps.includes(a.id)){m.stamps.push(a.id);plan(s).first=true}
   return a;
 }
 Object.assign(api,{outing,stamp});
 const weather=(s,ahead=0)=>{
   const n=Requests.day(s)+ahead,w=(n*37+Math.floor(n/7)*5)%13;
   const season=(Wild.season(s)+(ahead>days(s)?1:0))%4;
   return w<3?(season===3?'雪':'雨'):w<6?'多雲':'晴';
 };
 function deliver(s){
   const m=data(s),date=Wild.dayKey(s);
   if(m.delivery===date)return;
   m.delivery=date;
   const i=Wild.season(s),sky=weather(s);
   const ids=[];
   if(m.reply){ids.push(m.reply);delete m.reply}
   if(!m.mail.length||s.day===1&&s.month%2){
     const progress=s.villageDays?.[VillageDays.events[i].id];
     ids.push(!progress?i:(progress.day?8:12)+i);
   }
   if(s.day===CONTEST.DAY)ids.push(4);
   if(s.day===7)ids.push(5);
   if(sky==='雨'||sky==='雪')ids.push(sky==='雨'?6:7);
   if(s.day===3||s.day===11)ids.push(16+outing(s).id);
   if(s.dogs.length&&s.day===5)ids.push(32);
   if(s.dogs.length&&s.day===9)ids.push(33);
   for(const id of ids)if(!m.mail.some(v=>v.date===date&&v.id===id))m.mail.unshift({id,date,read:false});
   m.mail.length=Math.min(24,m.mail.length);
 }
 function inbox(){
   const s=Game.s,d=sheet('牧場信箱'),m=data(s);
   for(const note of m.mail){
     const event=note.id<4?note.id:note.id>=12&&note.id<16?note.id-12:-1;
     const step=event>=0&&s.villageDays?.[VillageDays.events[event].id];
     const display=step&&note.date===Wild.dayKey(s)?(step.day?8:12)+event:note.id;
     const [title,body]=letters[display],row=add(d,'details'),sum=add(row,'summary',(note.read?'':'未讀 · ')+title);
     add(row,'small',note.date);
     const target=note.id>=16&&note.id<32&&note.date===Wild.dayKey(s);
     add(row,'p',target?'今天的天氣手札已送達，請按下方的目標查看詳情。':body);
     if(note.id>=16&&note.id<32){
       if(note.date===Wild.dayKey(s))link(row,'今日手札 · '+outing(s).label,board);
       else add(row,'small','過往手札 · 活動已結束');
     }
     if(note.id===32||note.id===33)link(row,'前往夥伴中心',()=>{DogUI.dex(()=>{},'dog');const h=document.querySelector('.brook');if(h)h.open=true});
     if(display>=8&&display<12)link(row,'查看後來的故事',()=>souvenir(display-8));
     if(display<4)link(row,'查看作物',()=>guide());
     row.ontoggle=()=>{if(row.open&&!note.read&&s===Game.s){note.read=true;sum.textContent=title;Game.save();UI.refresh(s)}};
   }
   chooseCard(d,s);
 }
 const mail=entry('btn-mail','[[meadow_prop_1|]] 信箱',inbox);
 function mailPin(s,pin){
   if(Orchard.hints&&data(s).mail.some(v=>!v.read))pin('letter',{x:CONFIG.LAYOUT.home.x+2,z:CONFIG.LAYOUT.home.z},'[[meadow_prop_1|]]',inbox,1.6);
 }
 function extras(d,s){
   if(data(s).choices[s.year+'-'+Wild.season(s)]==null)link(d,'季節來信 · 回覆村民',()=>{inbox();const row=$('meadow').querySelector('.season-letter');row.open=true;row.scrollIntoView()});
   link(d,'[[meadow_prop_1|]] 信箱 · 未讀 '+data(s).mail.filter(v=>!v.read).length+' 封',inbox);
   add(d,'p','今日'+weather(s)+' · 明天'+weather(s,1));
   const task=stamp(s),m=data(s);
   const detail=add(d,'details');add(detail,'summary',task.label+(task.done?' · 已完成':' · 今日手札'));
   const q=plan(s);
   if(!task.done&&(q.kind===5||s.hour>=18&&q.kind!==2||q.kind===2&&!s.dogs.length||q.kind===3&&(!Farming.empty(s).length||!Farming.seeds(s).length)||q.kind===4&&!Farming.sown(s).length||s.hour>=21)){
     const sky=weather(s);add(detail,'p','抬頭看一看，今天是什麼天氣？');
     for(const v of ['晴','多雲','雨','雪'])add(detail,'button',v,()=>{
       if(v!==sky){UI.toast('看看今日清單上方的天氣，再試一次。');return}
       if(s!==Game.s||q!==plan(s)||outing(s).done)return;
       q.observed=true;stamp(s);Game.save();board();
     });
   }
   add(detail,'p',task.done?(q.first?'首次取得印記，已記入今日手札。':'已完成，這枚印記已收藏。'):'今天的目標是「'+goals[q.kind]+'」。完成時會在睡前日記留下紀錄。');
   add(detail,'p','四季印記 '+m.stamps.length+' / 12　'+m.stamps.map(i=>outings[i][0]).join('、'));
   VillageDays.events.forEach((e,i)=>{
     if(s.villageDays?.[e.id]?.day)link(d,e.title+' · 後來',()=>souvenir(i));
     else if(i===0||i===Wild.season(s)||s.villageDays?.[e.id]){
       if(UI.inVillage)link(d,e.title+' · 拜訪奶奶',()=>document.querySelector('[data-npc=farmer]').click());
       else add(d,'p',e.title+' · 夜間拜訪奶奶\n'+e.crops.map(k=>CROPS[k].name+' 可用 '+Requests.available(s,'crop_'+k)+'/'+e.n).join(' 或 '));
     }
   });
 }
 function forecast(d,s){add(d,'p','明天天氣 · '+weather(s,1))}
 function climate(s){
   plan(s);deliver(s);
   const n=data(s).mail.filter(v=>!v.read).length;
   mail.classList.toggle('unread',n>0);
   Art.fill(mail,'[[meadow_prop_1|]] 信箱'+(n?' '+n:''));
   const sky=weather(s);
   const fx=$('sky-layer')||add($('game'),'div');fx.id='sky-layer';fx.dataset.sky=sky;
   const today=$('today-list');if(today)today.textContent=sky+' · 清單';
 }
 Object.assign(api,{inbox,weather,extras,mailPin,forecast,deliver});
 function year(){
   DogUI.dex(()=>UI.refresh(Game.s),'album');
   const y=document.querySelector('#panel .yearbook');if(y)y.open=true;
 }
 function milestones(){
   const s=Game.s,d=sheet('牧場里程碑'),m=data(s);
   const total=Object.values(m.crops).reduce((t,v)=>t+v[1],0);
   Keepsakes.links(d,s);
   for(const [title,value,max,hint] of [
     ['初次相遇',s.dogs.length,1],['牧犬大家庭',s.dogs.length,DOGS.length],
     ['收成百份',total,100],['十二種作物',Object.values(m.crops).filter(v=>v[1]).length,12],
     ['村莊四季',VillageDays.events.filter(e=>s.villageDays?.[e.id]?.day).length,4],
     ['最好的朋友',s.dogs.filter(d=>!Dogs.growth(d).next).length,1],
     ['魚類收藏',FISH.filter(f=>s.fishLog?.[f.id]?.n).length,FISH.length],
     ['十連勝',s.flags.legendRod?10:s.streak,10],
     ...Keepsakes.goals.map(g=>[g.name,g.value(s),g.max,g.hint])
   ]){
     const card=add(d,'article');add(card,'b',(value>=max?'🏆 ':'')+title+' · '+Math.min(value,max)+' / '+max);
     if(hint)add(card,'small',hint).style.display='block';
     const meter=add(card,'progress');meter.max=max;meter.value=value;meter.setAttribute('aria-label',title);
   }
   add(d,'small','作物統計從本次更新後開始。');link(d,'查看稱號',()=>DogUI.dex(()=>{},'title'));
 }
 entry('btn-year','📖 年鑑',year);
 entry('btn-goals','🏆 成就',milestones);
 Object.assign(api,{year,milestones});
// ADD
 return api;
})();
// 丟球與拔河專用，原圖朝右，每格寬高各視為 100。依序為跑步兩格、警戒、伸展、撿球。
// 只在對應的專屬動作圖使用，缺圖及異色犬仍由 muzzle 依實際圖格判讀。
const PlayMouth = (() => {
  const offsets = {run:0, alert:4, stretch:6, ball:8};
  const points = {
    shiba_sakura: [84, 59, 78, 62, 77, 44, 79, 65, 81, 69],
    poodle_wreath: [84, 54, 81, 54, 77, 46, 83, 67, 85, 67],
    corgi_straw: [83, 59, 74, 60, 75, 48, 80, 70, 80, 70],
    retriever_sun: [82, 56, 80, 56, 75, 45, 77, 65, 81, 66],
    collie_basket: [83, 59, 82, 55, 77, 47, 76, 69, 81, 71],
    akita_leaf: [83, 59, 79, 60, 77, 46, 78, 66, 79, 67],
    husky_scarf: [80, 56, 79, 57, 75, 43, 80, 68, 76, 71],
    samoyed_snow: [82, 59, 82, 60, 77, 44, 78, 70, 77, 75],
    rainbow_hound: [83, 58, 85, 60, 82, 42, 79, 70, 77, 70],
    moon_dog: [82, 56, 78, 56, 75, 46, 82, 69, 79, 69],
    thunder_wolf: [82, 56, 77, 56, 76, 45, 78, 68, 78, 69],
    bichon_clover: [82, 50, 81, 56, 75, 44, 77, 65, 81, 66],
    shiba_bandana: [84, 55, 80, 55, 78, 45, 81, 64, 80, 69],
    beagle_spring: [81, 54, 79, 59, 76, 38, 78, 69, 81, 64],
    dachshund_spring: [85, 57, 84, 59, 81, 43, 80, 68, 76, 72],
    maltese_spring: [82, 54, 77, 52, 77, 52, 83, 70, 74, 70],
    pomeranian_spring: [82, 56, 82, 58, 80, 48, 80, 67, 79, 70],
    bichon_strawberry: [82, 56, 77, 55, 75, 47, 80, 67, 76, 70],
    maltese_strawberry: [82, 59, 79, 56, 74, 44, 76, 69, 78, 69],
    pug_bee: [78, 54, 75, 58, 71, 45, 74, 61, 75, 68],
    jrt_sailor: [80, 57, 76, 59, 77, 42, 81, 64, 80, 68],
    frenchie_goggles: [77, 56, 71, 54, 70, 49, 76, 66, 76, 64],
    corgi_watermelon: [82, 52, 80, 51, 73, 49, 82, 66, 77, 67],
    beagle_acorn: [81, 53, 81, 56, 81, 43, 80, 69, 78, 74],
    bernese_barrel: [83, 57, 77, 51, 77, 43, 75, 66, 77, 69],
    cavalier_beret: [82, 54, 79, 48, 80, 42, 80, 69, 77, 66],
    pomeranian_pinecone: [83, 56, 80, 57, 80, 47, 75, 64, 80, 67],
    deer_forest: [87, 50, 84, 53, 77, 48, 80, 70, 77, 72],
    pomeranian_xmas: [83, 54, 80, 53, 80, 43, 77, 67, 78, 70],
    schnauzer_earmuff: [83, 54, 77, 56, 72, 49, 78, 64, 81, 70],
    dachshund_plaid: [85, 57, 83, 57, 80, 38, 79, 69, 81, 71],
    unicorn_crystal: [82, 59, 82, 59, 78, 48, 81, 68, 75, 68],
    clockwork_astral: [83, 54, 85, 55, 78, 47, 77, 69, 80, 70],
    qilin_crimson: [85, 56, 84, 58, 79, 49, 77, 67, 80, 67],
    fox_three: [80, 57, 81, 59, 77, 46, 74, 71, 75, 72],
    papillon_daisy: [83, 59, 78, 60, 76, 47, 74, 68, 79, 71],
    cocker_cherry: [79, 51, 82, 48, 80, 40, 79, 54, 79, 83],
    westie_lily: [74, 52, 83, 49, 73, 48, 83, 62, 78, 74],
    sheltie_lavender: [82, 55, 78, 64, 77, 45, 74, 68, 79, 67],
    chow_peach: [82, 59, 78, 62, 76, 40, 73, 69, 75, 68],
    schnauzer_tulip: [73, 52, 82, 49, 75, 48, 79, 57, 81, 78],
    chihuahua_flower: [81, 62, 78, 62, 76, 44, 76, 71, 76, 70],
    shiba_rain: [77, 48, 84, 47, 71, 43, 86, 52, 81, 76],
    collie_apple: [75, 52, 84, 49, 72, 47, 78, 60, 83, 87],
    oldenglish_cotton: [81, 61, 74, 63, 75, 43, 75, 70, 78, 69],
    labrador_sprout: [77, 53, 85, 54, 76, 44, 80, 67, 80, 85],
    bichon_rabbit: [80, 56, 83, 55, 76, 49, 78, 67, 82, 90],
    dalmatian_wave: [81, 59, 77, 63, 78, 40, 75, 72, 81, 70],
    labrador_rescue: [80, 53, 80, 50, 75, 40, 81, 58, 83, 86],
    bullterrier_dive: [79, 56, 84, 56, 75, 45, 80, 73, 79, 88],
    italiangreyhound_lemon: [77, 54, 85, 49, 73, 39, 82, 62, 82, 66],
    basset_hawaii: [81, 57, 76, 55, 77, 45, 80, 69, 79, 68],
    boston_soda: [74, 52, 80, 50, 75, 45, 81, 57, 77, 90],
    chihuahua_pineapple: [75, 51, 82, 52, 75, 47, 78, 72, 74, 90],
    samoyed_sailor: [80, 55, 83, 54, 80, 46, 81, 63, 80, 90],
    husky_ice: [80, 55, 85, 52, 77, 44, 81, 61, 80, 89],
    aussie_surf: [83, 53, 84, 55, 76, 45, 76, 65, 80, 90],
    poodle_mango: [79, 54, 82, 53, 71, 48, 77, 64, 74, 90],
    dachshund_shell: [83, 55, 84, 58, 85, 53, 83, 69, 85, 90],
    kai_chestnut: [78, 51, 86, 51, 80, 42, 81, 64, 80, 90],
    bulldog_pumpkin: [75, 59, 72, 56, 74, 43, 69, 71, 76, 66],
    roughcollie_wheat: [80, 53, 81, 53, 81, 40, 81, 62, 82, 89],
    scottie_mushroom: [75, 56, 78, 59, 78, 48, 82, 68, 80, 85],
    cocker_caramel: [80, 48, 84, 44, 74, 43, 81, 57, 76, 89],
    akita_ginkgo: [78, 53, 83, 52, 77, 44, 81, 58, 80, 90],
    saintbernard_maple: [78, 53, 81, 47, 75, 42, 76, 64, 77, 88],
    doberman_forest: [80, 52, 85, 50, 77, 36, 78, 63, 80, 90],
    cardigan_yam: [82, 57, 84, 57, 82, 51, 81, 66, 83, 90],
    rottweiler_coffee: [77, 53, 83, 53, 75, 44, 78, 65, 79, 87],
    beagle_harvest: [78, 55, 83, 55, 77, 44, 80, 58, 82, 91],
    pomeranian_squirrel: [81, 60, 81, 59, 77, 47, 79, 65, 80, 89],
    malamute_aurora: [83, 58, 78, 62, 76, 41, 75, 70, 77, 69],
    pyrenees_snow: [81, 58, 78, 61, 74, 41, 76, 71, 74, 70],
    newfoundland_hearth: [85, 50, 83, 53, 80, 38, 80, 66, 81, 88],
    bichon_snowman: [78, 57, 84, 57, 73, 47, 82, 66, 77, 90],
    retriever_reindeer: [82, 52, 82, 53, 78, 45, 84, 67, 83, 89],
    saintbernard_santa: [78, 53, 81, 48, 76, 45, 78, 63, 79, 88],
    gsd_cedar: [83, 59, 75, 58, 79, 44, 74, 72, 77, 70],
    poodle_cocoa: [78, 52, 81, 49, 73, 45, 72, 62, 78, 88],
    frenchie_penguin: [74, 53, 82, 51, 78, 45, 82, 60, 82, 89],
    japanesespitz_ice: [78, 51, 83, 53, 78, 44, 80, 64, 83, 90],
    shihtzu_gingerbread: [82, 60, 76, 64, 76, 44, 75, 71, 74, 64],
    yorkie_newyear: [79, 57, 83, 54, 75, 48, 79, 64, 81, 90],
    spirit_sakura: [77, 53, 82, 53, 81, 45, 78, 68, 80, 91],
    spirit_butterfly: [79, 53, 79, 55, 81, 46, 75, 73, 76, 91],
    spirit_ocean: [81, 52, 86, 54, 79, 42, 79, 65, 80, 88],
    spirit_sun: [79, 56, 81, 56, 80, 48, 82, 65, 77, 88],
    spirit_maple: [84, 53, 86, 52, 77, 46, 81, 61, 81, 90],
    spirit_pumpkin: [77, 59, 86, 60, 77, 56, 82, 71, 81, 87],
    spirit_frost: [80, 53, 83, 54, 81, 43, 80, 64, 84, 90],
    spirit_galaxy: [86, 56, 86, 51, 78, 47, 80, 63, 83, 90],
  };
  return (id, pose, image, frames, frame) => {
    const p = points[id], k = offsets[pose] + 2 * frame;
    if (!p || frames !== 2 || !Number.isFinite(k) || (frame && pose !== 'run')) return Meadow.muzzle(image, frames, frame);
    return { x:p[k]/100, y:p[k+1]/100 };
  };
})();
