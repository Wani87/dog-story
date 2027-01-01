// 每天只解析排班，不改寫常設隊伍。履歷跟隨工作本身儲存。
const Rota=(()=>{
 const names={orchard:'果園助手',farm:'農田巡守',barn:'畜舍牧犬',garden:'花園守護',shop:'商店招牌',cafe:'餐館迎賓',forest:'森林尋物',mine:'礦洞尋物',sea:'海岸尋物',home:'住宅陪伴'};
 const actions={orchard:'在花枝旁追著蜜蜂跑',farm:'沿著田埂巡了一圈',barn:'把羊群帶回圍欄',garden:'在花圃旁守候',shop:'在門口揮爪招客',cafe:'搖尾巴迎接客人',forest:'嗅著林間的小徑',mine:'在石縫前停下腳步',sea:'在沙灘上找寶貝',home:'叼來柔軟的睡墊'};
 const levels=['初次體驗','漸入佳境','熟練幫手','獨當一面','牧場達人'];
 const level=n=>[3,6,10,15].filter(x=>n>=x).length;
 const name=id=>DOG_BY_ID[id]?.name||id;
 const plan=(r,d)=>r?.days[d]??r?.weekly[d%7]??{};
 const ids=a=>[...a.ids,a.sub].filter(Boolean);
 const away=(s,id)=>!!((s.flags?.tripOpen||s.mine?.run||s.depths?.run||s.coast?.trip)&&s.party.includes(id)||s.contest?.dogId===id);
 function valid(s,p,now=false){
  const used=new Set();
  return p&&typeof p==='object'&&!Array.isArray(p)&&Object.entries(p).every(([k,a])=>
   Object.hasOwn(names,k)&&Array.isArray(a?.ids)&&a.ids.length>=1&&a.ids.length<=2&&a.ids.every(Boolean)&&typeof a.sub==='string'&&
   ids(a).every(id=>typeof id==='string'&&Dogs.owned(s,id)&&!used.has(id)&&used.add(id)&&(!now||!away(s,id)&&!(s.careers?.[id]?.last===Life.day(s)&&s.careers[id].job!==k))));
 }
 function validate(s){
  const r=s.rota,num=n=>Number.isSafeInteger(n)&&n>=0,obj=v=>v&&typeof v==='object'&&!Array.isArray(v);
  if(r!==undefined&&(!obj(r)||typeof r.paused!=='boolean'||![r.days,r.weekly].every((m,i)=>obj(m)&&Object.entries(m).every(([d,p])=>num(+d)&&(!i||+d<7)&&valid(s,p)))))throw Error('輪值資料異常');
  if(s.careers!==undefined&&(!obj(s.careers)||!Object.entries(s.careers).every(([id,c])=>Dogs.owned(s,id)&&obj(c)&&num(c.first)&&num(c.last)&&Object.hasOwn(names,c.job)&&obj(c.count)&&obj(c.pairs)&&Object.entries(c.count).every(([k,n])=>Object.hasOwn(names,k)&&num(n))&&Object.entries(c.pairs).every(([k,n])=>Dogs.owned(s,k)&&num(n)))))throw Error('工作履歷異常');
 }
 function workers(s,k,base=[]){
  if(!s.rota||s.rota.paused)return base;
  const d=Life.day(s),p=plan(s.rota,d),a=p[k],taken=Object.values(p).flatMap(ids);
  const free=id=>id&&!away(s,id)&&Dogs.owned(s,id)&&(s.careers?.[id]?.last!==d||s.careers[id].job===k);
  return a?ids(a).filter(free).slice(0,a.ids.length):base.filter(id=>free(id)&&!taken.includes(id));
 }
 function barn(s,b){
  const [lead='',helper='']=workers(s,'barn',[b.lead,b.helper].filter(Boolean));
  return {lead,helper};
 }
 function credit(s,k,event='',actual){
  const d=Life.day(s);
  if(!s.rota||s.rota.paused||!plan(s.rota,d)[k])return;
  const team=actual||workers(s,k);
  for(const id of team){
   const old=s.careers?.[id]||{first:d,firstJob:k,count:{},pairs:{}};
   if(old.last===d)continue;
   const n=(old.count[k]||0)+1,c={...old,job:k,last:d,count:{...old.count,[k]:n}};
   const other=team.find(x=>x!==id);
   if(other){
    c.pairs={...old.pairs,[other]:(old.pairs[other]||0)+1};
    c.duo??='第 '+(d+1)+' 天與'+name(other)+'首次合作 · '+names[k];
    if(Pals.isPal(s,id,other))c.friend??='熟伴默契 · 和'+name(other)+'一起'+actions[k];
   }
   if(event)c.special??=event;
   if(n>=15)c.master??='第 '+(d+1)+' 天 · '+names[k];
   s.careers={...s.careers,[id]:c};
  }
 }
 function capture(s){
  if(!s.rota||s.rota.paused)return;
  const day=Life.day(s),round=s.ranch?.rounds||0,orchard=JSON.stringify(s.orchard?.beds.filter(Boolean)),garden=JSON.stringify(s.garden),served=Kitchen.today(s).length,closed=s.stall?.closed,
   mine=s.mine?.run,deep=s.depths?.run,sea=s.coast?.trip,home=[...(s.home?.live||[])];
  const miners=(mine||deep)&&workers(s,'mine'),sailors=sea&&workers(s,'sea');
  return ()=>{
   if(day!==Life.day(s))return;
   if(s.ranch?.rounds>round)credit(s,'barn');
   if(s.orchard&&JSON.stringify(s.orchard.beds.filter(Boolean))!==orchard&&s.orchard.beds.filter(Boolean).length)credit(s,'orchard');
   if(s.garden&&JSON.stringify(s.garden)!==garden)credit(s,'garden');
   if(Kitchen.today(s).length>served)credit(s,'cafe');
   if(!closed&&s.stall?.closed)credit(s,'shop');
   if(mine&&!s.mine?.run||deep&&!s.depths?.run)credit(s,'mine','',miners);
   if(sea&&!s.coast?.trip)credit(s,'sea','',sailors);
   const guest=s.home?.live?.find(id=>!home.includes(id));
   if(guest)credit(s,'home','陪新住戶'+name(guest)+'安頓下來');
  };
 }
 function profile(root,s,id){
  const {node}=Daybook,d=Dogs.owned(s,id),c=s.careers?.[id],box=node(root,'details','','rota-profile');
  const usual=c&&Object.keys(c.count).sort((a,b)=>c.count[b]-c.count[a])[0];
  node(box,'summary','工作履歷 · '+(usual?names[usual]+' '+levels[level(c.count[usual])]:'尚未上工'));
  const job=Object.keys(names).find(k=>plan(s.rota,Life.day(s))[k]&&workers(s,k).includes(id)&&!s.rota.paused);
  const pal=s.dogs.find(x=>x.id!==id&&Pals.isPal(s,id,x.id));
  const rest=['在樹下小睡','沿著小徑散步',pal?'和熟伴'+name(pal.id)+'追逐玩耍':'散步去聞花香'];
  node(box,'p',away(s,id)?'正在出門':job?actions[job]+'！'+({greedy:'今天有點心嗎？',keen:'那邊有聲音！',diligent:'下一站交給我！',lucky:'好像有驚喜！'}[d.trait]||'汪！'):rest[(Life.day(s)+s.dogs.indexOf(d))%3]);
  if(!c)return;
  node(box,'p','首次工作在第 '+(c.first+1)+' 天 '+(names[c.firstJob]||'')+' · 常任'+names[usual]+' · 最近'+actions[c.job]);
  for(const [k,n] of Object.entries(c.count))node(box,'p',names[k]+' '+n+' 次 · '+levels[level(n)]);
  for(const [key,n] of Object.entries(c.pairs))node(box,'p','和'+name(key)+'合作 '+n+' 次');
  for(const note of [c.duo,c.friend,c.special,c.master&&'首次達人 · '+c.master])if(note)node(box,'p',note);
 }
 function view(offset=0,k='farm',draft){
  return ({s,root,go,save,say})=>{
   const {node,btn}=Daybook,today=Life.day(s),day=today+offset;
   const r=draft||structuredClone(s.rota||{days:{},weekly:{},paused:false});
   const box=node(root,'section','','db accounts rota'),nav=node(box,'div','','db-row');
   const refresh=(job=k)=>{
    const pos=root.scrollTop;go(view(offset,job,r));root.scrollTop=pos;
   };
   for(let i=0;i<7;i++)btn(nav,(i===offset?'✓ ':'')+(i?'第 '+(today+i+1)+' 天':'今天'),()=>go(view(i,k,r)),'rota-day-'+i);
   node(box,'p','草稿 · 確認後才換班。農田於清晨值日，其他工作隨活動出勤。果園花期可協助授粉。');
   const p=r.days[day]=structuredClone(plan(r,day)),row=node(box,'div','','db-row');
   btn(row,r.paused?'恢復全部':'暫停全部',()=>{r.paused=!r.paused;refresh()},'rota-pause');
   if(day)btn(row,'沿用昨天',()=>{r.days[day]=structuredClone(plan(r,day-1));refresh()},'rota-yesterday');
   const from=node(row,'select');from.setAttribute('aria-label','複製來源');
   for(let i=0;i<7;i++)if(i!==offset)from.add(new Option('第 '+(today+i+1)+' 天',today+i));
   btn(row,'複製至本日',()=>{r.days[day]=structuredClone(plan(r,+from.value));refresh()},'rota-copy');
   const jobs=node(box,'div','','db-row');
   for(const [key,label] of Object.entries(names)){
    const a=p[key];
    btn(jobs,(k===key?'✓ ':'')+label+(a?' · '+a.ids.map(name).join('、')+(a.sub?'／替 '+name(a.sub):''):''),()=>refresh(key),'rota-'+key);
   }
   node(box,'h3',names[k]+(r.paused?' · 暫停中':''));
   const picks=[p[k]?.ids[0]||'',p[k]?.ids[1]||'',p[k]?.sub||''];
   function update(){
    const team=picks.slice(0,2).filter(Boolean);
    if(team.length)p[k]={ids:team,sub:picks[2]};else delete p[k];
   }
   const reserved=Object.entries(p).filter(([key])=>key!==k).flatMap(([,a])=>ids(a));
   const available=s.dogs.filter(d=>!reserved.includes(d.id)&&(offset||!away(s,d.id)&&!(s.careers?.[d.id]?.last===today&&s.careers[d.id].job!==k)));
   for(const [i,title] of ['主班','搭檔','替補'].entries()){
    const label=node(box,'label',title),sel=node(label,'select','','rota-id-'+i);
    sel.add(new Option('不指定',''));
    for(const d of s.dogs){
     const o=new Option(name(d.id)+' · '+Dogs.traitText(d)+' · '+(s.careers?.[d.id]?.count[k]||0)+' 次',d.id);
     o.disabled=!available.includes(d);sel.add(o);
    }
    sel.value=picks[i];sel.onchange=()=>{
     if(i===2&&!picks[0]&&!picks[1]){sel.value='';say('先選主班，再安排替補。');return}
     picks[i]=sel.value;update();refresh();
    };
   }
   const controls=node(box,'div','','db-row');
   btn(controls,'推薦搭檔',()=>{
    const rank=d=>s.careers?.[d.id]?.count[k]||0;
    const pool=available.sort((a,b)=>rank(b)-rank(a)).map(d=>d.id);
    if(!pool.length)return say('沒有可排班的小狗。');
    const lead=pool.shift(),mate=pool.find(id=>Pals.isPal(s,lead,id))||pool[0];
    p[k]={ids:[lead,mate].filter(Boolean),sub:pool.find(id=>id!==mate)||''};refresh();
   },'rota-auto');
   btn(controls,'清除此班',()=>{delete p[k];refresh()},'rota-clear');
   btn(controls,'每日重複七天',()=>{for(let i=0;i<7;i++)r.days[today+i]=structuredClone(p);refresh()},'rota-repeat');
   const repeat=node(box,'label','每週重複本日班表 '),on=node(repeat,'input');on.type='checkbox';on.checked=!!r.weekly[day%7];
   on.onchange=()=>{if(on.checked)r.weekly[day%7]=p;else delete r.weekly[day%7]};
   btn(box,'確認七日班表',()=>{
    for(const [d,a] of Object.entries(r.days)){
     if(+d<today-1){delete r.days[d];continue}
     if(+d>=today&&!valid(s,a,+d===today&&!r.paused&&JSON.stringify(a)!==JSON.stringify(plan(s.rota,today))))return say('請檢查重複、已出勤或外出的小狗。');
     if(+d>=today&&r.weekly[d%7])r.weekly[d%7]=a;
    }
    if(Busy.is())return say('活動結束後再換班。');
    save(()=>({patch:{rota:r}}),view(offset,k),'已確認七日班表。');
   },'rota-confirm');
   if(!offset)node(box,'p','今日已確認 · '+(s.rota?.paused?'暫停中':workers(s,k).map(name).join('、')||'未指定輪值'));
   if(!offset&&workers(s,k).some(id=>s.careers?.[id]?.count[k]>=3)){
    const hints={orchard:"開花 "+(s.orchard?.beds.filter(t=>t?.stage===4).length||0)+" 棵",farm:'待照顧 '+Farming.remaining(s)+' 格',barn:'牧草 '+(s.ranch?.feed||0)+' 份',garden:'成熟花朵 '+(s.garden?.beds?.filter(x=>x?.ready).length||0)+' 株',shop:s.stall?.closed?'今天已收攤':'晚上 18 點後開店',cafe:'今晚已出餐 '+Kitchen.today(s).length+' 份',forest:'巡山前留一小時',mine:'記得帶回礦石',sea:Coast.tide(s)?'適合出航':'等待潮汐',home:'已入住 '+(s.home?.live?.length||0)+' 隻'};
    node(box,'p','熟手提醒 · '+hints[k]);
   }
   node(box,'p','每犬每日最多記一次出勤。第 3、6、10、15 次提升熟練度，替補只補空缺。');
   for(const id of picks.filter(Boolean)){
    const card=node(box,'article');card.append(DogUI.thumb(id,72,0,Dogs.owned(s,id).shiny));node(card,'strong',name(id));profile(card,s,id);
   }
  };
 }
 return {view,profile,validate,workers,barn,credit,capture,valid};
})();
