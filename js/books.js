// Gold changes are collected only during the synchronous part of Game.commit.
// No inventory value or preview is counted as income.
const Books=(()=>{
 const {node,btn}=Daybook;
 const income=['農作','畜產','加工','商店','餐館','委託','釣魚','採礦','海島','大賽','節慶','其他'];
 const spending=['種子','飼料','領養','農具','住宅','畜舍','設施','材料','船費','其他'];
 const categories=['住宅','擴田','建設','家具','自訂'];
 const pending=new WeakMap();
 const month=CONFIG.DAYS_PER_MONTH,year=month*CONFIG.MONTHS_PER_YEAR;
 const date=d=>'第 '+(1+Math.floor(d/year))+' 年 '+(1+Math.floor(d%year/month))+' 月 '+(1+d%month)+' 日';
 const positive=n=>Number.isSafeInteger(n)&&n>0;
 function sale(k){
  if(['honey_jelly','posy','wreath'].includes(k))return '加工';
  if(k.startsWith('orchard_')||k.startsWith('crop_')||Garden.goods[k]||Hive.goods[k])return '農作';
  if(Ranch.goods[k])return '畜產';
  if(Processing.goods[k])return '加工';
  if(k.startsWith('fish_'))return '釣魚';
  if(Mine.goods[k]||Depths.goods[k])return '採礦';
  if(Coast.goods[k]||k.startsWith('coast_'))return '海島';
  return '其他';
 }
 function mark(s,kind){const p=pending.get(s);if(p)p.kind=kind}
 function change(s,n){
  const p=pending.get(s);if(!p||!n)return;
  p.events.push([p.kind||'其他',n]);p.kind='';
 }
 function begin(s){
  const p={gold:s.gold,day:Life.day(s),events:[]};pending.set(s,p);
  return ()=>{
   pending.delete(s);
   const net=s.gold-p.gold,delta=net-p.events.reduce((v,[,n])=>v+n,0);
   if(delta)p.events.push(['其他',delta]);
   if(!p.events.length)return;
   const old=s.accounts||{since:p.day,opening:p.gold,days:{}};
   const before=old.days[p.day]||{open:p.gold,in:{},out:{}};
   const row={...before,in:{...before.in},out:{...before.out},end:s.gold};
   for(const [kind,n] of p.events){
    const side=n>0?row.in:row.out;
    const k=(n>0?income:spending).includes(kind)?kind:'其他';
    side[k]=(side[k]||0)+Math.abs(n);
   }
   s.accounts={...old,days:{...old.days,[p.day]:row}};
  };
 }
 function validate(s){
  const book=s.accounts;
  if(book!==undefined){
   const valid=n=>Number.isSafeInteger(n)&&n>=0;
   if(!valid(book?.since)||!valid(book.opening)||!book.days||typeof book.days!=='object'||Array.isArray(book.days))throw Error('分類帳格式錯誤');
   for(const [d,r] of Object.entries(book.days)){
    if(!valid(+d)||!valid(r?.open)||!valid(r.end)||![r.in,r.out].every(a=>a&&typeof a==='object'&&!Array.isArray(a)&&Object.values(a).every(positive)))throw Error('分類帳日期或金額錯誤');
   }
  }
  if(s.savings!==undefined&&(!positive(s.savings?.amount)||!categories.includes(s.savings.kind)||typeof s.savings.show!=='boolean'))throw Error('儲蓄目標格式錯誤');
 }
 function summary(s,start,end){
  const a={in:{},out:{},credit:0,debit:0};
  const days=s.accounts?.days||{};
  // 一般查詢最多一年，只讀取範圍內的日期。跨多年查詢依已有紀錄走訪。
  const range=end-start<year?Array.from({length:Math.max(0,end-start+1)},(_,i)=>start+i):Object.keys(days);
  for(const d of range){
   const r=days[d];if(!r||+d<start||+d>end)continue;
   for(const side of ['in','out'])for(const [k,n] of Object.entries(r[side])){
    a[side][k]=(a[side][k]||0)+n;
    a[side==='in'?'credit':'debit']+=n;
   }
  }
  a.net=a.credit-a.debit;return a;
 }
 function ranges(s){
  const d=Life.day(s),y=d-d%year;
  return [['今日',d,d],['近七日',Math.max(0,d-6),d],['本月',d-d%month,d],['本季',d-d%(month*2),d],['本年',y,d],['上年度',y-year,y-1]];
 }
 const price=k=>Village.sellPrice(k,'merchant');
 const name=k=>Village.itemInfo(k).name;
 function offers(s,k){
  const result=[],unit=price(k);
  function offer(title,count,gross,hours,extra=0,note=''){
   const gain=gross-count*unit-extra;
   result.push({title,count,gross,hours,extra,gain,each:(gross-extra)/count,rate:hours?gain/hours:null,note});
  }
  offer('直接出售',1,unit,0);
  if(Hive.goods[k]&&k!=='honey_jelly')offer('加工 · 蜂蜜凍',1,price('honey_jelly'),1);
  for(const [id,g] of Object.entries(Processing.goods))if(g.key===k)
   offer('加工 · '+g.name,g.n,price(id),1,0,Processing.max(s,id)?'白天可加工':'請核對工時與可用庫存');
  for(const r of [...Kitchen.recipes,...Kitchen.specials]){
   const normal=r.items[k],base=Object.keys(r.items).find(a=>Kitchen.premiumKey(a)===k);
   if(!normal&&!base)continue;
   const grade=base?[k]:[],items=Kitchen.materials(r.id,grade),q=Kitchen.quote(s,r.id,grade);
   const extra=Object.entries(items).reduce((v,[a,n])=>v+(a===k?0:price(a)*n),0);
   offer('料理 · '+r.title,items[k],q.normal,1,extra,'完美 '+q.perfect+' · '+(Kitchen.check(s,r.id,grade)||'晚間可做'));
  }
  if(Stall.base(k)>0){
   const level=[2,1,0].find(level=>Stall.buys(s,{key:k,level}));
   const row=Stall.preview(s,[{key:k,level}])[0];
   offer('商店 · 今晚單件',1,row.amount,0,0,'含適用首件獎金，不含組合獎金'+(s.stall?.closed?' · 已收攤':''));
  }
  for(const q of s.req?.list||[])if(q.key===k&&Requests.left(s,q)>0)
   offer('委託 · '+NPCS[q.npc].name,q.n,q.gold||0,0,0,'不折算回禮 · 此單可交 '+Requests.portion(s,q)+' 份');
  return result;
 }
 function compare(s,root){
  const select=node(root,'select');select.setAttribute('aria-label','比較原料');
  const keys=new Set([...Object.keys(s.inventory),...Object.values(Processing.goods).map(g=>g.key),
   ...[...Kitchen.recipes,...Kitchen.specials].flatMap(r=>Object.keys(r.items)),...Object.keys(Ranch.goods),...Object.keys(Processing.goods),...(s.req?.list||[]).map(q=>q.key)]);
  for(const k of keys)if(k&&price(k))node(select,'option',name(k)).value=k;
  const list=node(root,'div');
  select.onchange=()=>{
   list.replaceChildren();const k=select.value;if(!k)return;
   const r=Requests.forSale(s,k);
   node(list,'p','持有 '+r.have+' · 委託留 '+r.held+' · 個人留 '+r.personal+' · 可售 '+r.free+'\n品質分開計價，個人保留僅限制出售與加工。');
   for(const a of offers(s,k)){
    const card=node(list,'article');node(card,'strong',a.title);
    node(card,'p','用 '+a.count+' 份，收入 '+a.gross+'，其他材料市價 '+a.extra+'\n每份折合 '+Number(a.each.toFixed(2))+' · 比直售 '+(a.gain>=0?'+':'')+a.gain+' · '+(a.hours?a.hours+' 小時，每小時差 '+a.rate:'不另扣工時')+(a.note?'\n'+a.note:''));
   }
  };select.onchange();
 }
 function review(s,y){
  const annual=s.farmYears?.[y]?.totals||[];
  const counts=[0,1,3,5,4].map(i=>annual[i]||0),styles=['農耕 · 田間的收成最亮眼','畜牧 · 細心照料的日子累積成群','料理 · 常在村莊掌勺','探索 · 足跡遍及山海','陪伴 · 一起度過了許多日子'];
  for(let season=0;season<4;season++){
   const r=s.yearStats?.[y+'-'+season];if(!r)continue;
   counts[0]+=(r.planted||0)+(r.tended||0)+(r.harvest||0);
   counts[1]+=(r.yearCare||0)+(r.herder||0)+(r.fine||0);
   counts[2]+=r.dish||0;
   counts[3]+=(r.ore||0)+(r.fish||0)+(r.island||0)+(r.path||0);
   counts[4]+=Object.values(r.dogs||{}).reduce((a,n)=>a+n,0);
  }
  const a=summary(s,(y-1)*year,y*year-1);
  for(const [i,k] of ['農作','畜產','餐館'].entries())if(a.in[k])counts[i]++;
  return counts.map((v,i)=>v?styles[i]:'').filter(Boolean).join('\n')||'累積日記後，這裡會留下年度評語。';
 }
 const totals=a=>'收入 '+a.credit+'　支出 '+a.debit+'　淨額 '+(a.net>=0?'+':'')+a.net;
 function goal(s){
  const g=s.savings;if(!g)return '';
  return g.kind+'儲蓄 · '+s.gold+' / '+g.amount+(s.gold>=g.amount?'　✓ 達成':'　還差 '+(g.amount-s.gold));
 }
 function view(tab=0){
  return ({root,s,go,save,say})=>{
   const box=node(root,'section','','db accounts'),nav=node(box,'div','','db-row'),periods=ranges(s);
   [...periods.map(v=>v[0]),'歷年','原料試算','儲蓄'].forEach((label,i)=>btn(nav,(tab===i?'✓ ':'')+label,()=>go(view(i)),'money-'+i));
   if(tab===7){node(box,'h3','試算 · 不列入實際收支');return compare(s,box)}
   if(tab===8){
    node(box,'h3','儲蓄目標');node(box,'p',goal(s)||'設定一筆想存下的金額，不會鎖住金幣。');
    const kind=node(box,'select');kind.setAttribute('aria-label','目標類型');
    categories.forEach(k=>node(kind,'option',k));kind.value=s.savings?.kind||categories[0];
    const amount=node(box,'input');amount.type='number';amount.min=1;amount.value=s.savings?.amount||1000;amount.setAttribute('aria-label','目標金額');
    const label=node(box,'label'),on=node(label,'input');on.type='checkbox';on.checked=s.savings?.show??true;label.append(' 在今日清單顯示');
    btn(box,'保存目標',()=>{
     if(!positive(+amount.value))return say('請填寫正整數金額。');
     save(()=>({patch:{savings:{kind:kind.value,amount:+amount.value,show:on.checked}}}),view(8),'目標已儲存');
    },'db-primary save-goal');
    if(s.savings)btn(box,'取消目標',()=>save(()=>({patch:{savings:undefined}}),view(8),'已取消'));return;
   }
   const d=Life.day(s),since=s.accounts?.since;
   node(box,'p',since==null?'首次金幣交易後開始記帳，舊日收支不回填。':'起算日 · '+date(since)+'\n現有 '+s.gold+' 金幣');
   if(tab===6){
    const years=[...new Set([s.year,...Object.keys(s.accounts?.days||{}).map(k=>1+Math.floor(+k/year)),...Object.keys(s.yearStats||{}).map(k=>+k.split('-')[0])])].sort((a,b)=>b-a);
    let offset=0;
    function append(){
     const slice=years.slice(offset,offset+8);offset+=slice.length;
     for(const y of slice){
     const row=node(box,'details'),from=(y-1)*year;
     node(row,'summary','第 '+y+' 年 · '+(since==null||since>=from+year?'尚無分類帳':totals(summary(s,from,from+year-1))));
     row.ontoggle=()=>{
      if(!row.open||row.querySelector('p'))return;
      node(row,'p',review(s,y));
      const a=summary(s,from,from+year-1);
      for(const [side,title,total] of [['in','收入',a.credit],['out','支出',a.debit]])
       for(const [key,n] of Object.entries(a[side]))node(row,'p',title+' · '+key+' '+n+' · '+(100*n/total).toFixed(1)+'%');
     };
     }
     if(offset<years.length){
      const more=btn(box,'顯示更早的年度',()=>{more.remove();append()},'years-more');
     }
    }
    append();return;
   }
   const [title,start,end]=periods[tab],a=summary(s,start,end);
   if(end<0||since==null||since>end){node(box,'p','這段期間沒有分類紀錄。');return}
   node(box,'h3',title+' · '+date(Math.max(start,since))+' 起');node(box,'p',totals(a));
   for(const [side,title,keys,total] of [['in','收入',income,a.credit],['out','支出',spending,a.debit]]){
    const detail=node(box,'details');detail.open=true;node(detail,'summary',title+' · '+total);
    for(const k of keys)if(a[side][k]){
     const n=a[side][k],bar=node(detail,'progress');bar.max=total;bar.value=n;bar.setAttribute('aria-label',k);
     node(detail,'p',k+'　'+n+' · '+(100*n/total).toFixed(1)+'%');
    }
   }
   if(tab===0){const r=s.accounts.days[d];node(box,'p','期初 '+(r?.open??s.gold)+' → 目前 '+s.gold+((r?.open??s.gold)+a.net===s.gold?' · ✓ 相符':' · 有未分類差額'))}
   if(tab>=4)node(box,'p',review(s,s.year-(tab===5?1:0)));
  };
 }
 return {cancel:s=>pending.delete(s),sale,mark,change,begin,validate,summary,ranges,offers,goal,review,view};
})();
