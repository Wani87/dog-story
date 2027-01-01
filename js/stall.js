// 成品按等級分開存放。工時與庫存一起交給 Life.commit。
const Processing=(()=>{
  const goods=Object.create(null);
  function add(id,key,name,emoji,n,extra,group,premium=false){
    const code='made_'+id;
    goods['made_'+id]={name,emoji,code,n,key,extra,group,premium,
      get price(){return Village.sellPrice(key)*n+extra},
      get from(){return '白天在農產加工房用'+Village.itemInfo(key).name+' ×'+n+' 製作。'},
      use:'可交給雜貨商，或在農莊商店上架，符合當晚訂單可多收獎金。'};
  }
  const produce={tomato:'番茄乾',corn:'玉米粉',pumpkin:'南瓜泥',strawberry:'草莓果醬',sunflower:'烘焙葵花籽',sweetpotato:'地瓜乾',radish:'蘿蔔乾',pea:'香烤豌豆',watermelon:'西瓜汁',carrot:'胡蘿蔔汁',cabbage:'醃甘藍',starberry:'星莓果醬'};
  for(const [id,name] of Object.entries(produce))add(id,'crop_'+id,name,CROPS[id].emoji,2,16,0);
  for(const [id,breed,name,emoji,n] of [
    ['cheese','cow','牧場起司','🧀',2],['butter','cow','手作奶油','🧈',1],
    ['yarn','sheep','羊毛線球','🧶',1],['egg','hen','燻雞蛋','🥚',2],['salted','duck','鹹鴨蛋','🥚',2]
  ])for(const suffix of ['','_plus'])add(id+suffix,'ranch_'+breed+suffix,(suffix?'優質':'')+name,emoji,n,n===1?12:20,3,!!suffix);
  ['櫻桃醬','梅飲','水蜜桃醬','檸檬汁','蘋果汁','梨汁','橘子醬','金桔茶'].forEach((name,i)=>{
    for(const suffix of ['','_plus'])add('orchard_'+i+suffix,'orchard_'+i+suffix,(suffix?'優質':'')+name,'🫙',2,16,0,!!suffix);
  });
  function max(s,id){
    const g=goods[id];
    if(!g||!Life.daylight(s))return 0;
    return Math.max(0,Math.min(Math.floor(CONFIG.NIGHT_START-s.hour),
      Math.floor(Requests.forSale(s,g.key).free/g.n),Number.MAX_SAFE_INTEGER-(s.inventory[id]||0)));
  }
  function make(s,id,n=1){
    if(!Number.isSafeInteger(n)||n<1||n>max(s,id))return;
    const g=goods[id];
    const inventory=Life.stock(s.inventory,{[g.key]:-g.n*n,[id]:n});
    if(inventory)return {patch:{inventory,craftBook:{...s.craftBook,[id]:true}},hours:n};
  }
  return {goods,max,make};
})();
// 三格之內配齊才加一次獎金，未成交的商品仍依原規則退回。
const Parcel=(()=>{
  const pairs=[
    ['春田早餐','made_strawberry','made_butter','果醬先留半瓶，明早帶去給田邊的孩子。'],
    ['漁人的便當','coast_kelp','made_egg','船上風大，伯伯把便當緊緊包在方巾裡。'],
    ['花園感謝禮','wreath','apiary_2','男孩踮起腳，把花圈掛上老師的門。'],
    ['牧犬慶功宴','made_cheese','made_egg','訓練師給每隻牧犬都留了靠窗的位子。'],
    ['村口茶會','made_corn','honey_jelly','村長的茶桌旁，今天又添了兩張椅子。'],
    ['爐邊點心','made_pumpkin','made_butter','鐵匠把最後一份點心放在師父的舊工作臺上。']
  ];
  const seasons=['made_radish','made_watermelon','made_sweetpotato','made_cabbage'];
  function offer(day){
    const id=day%6,season=Math.floor(day/30)%4;
    const [title,a,b,event]=pairs[id];
    const summer=id===0&&season===1,winter=id===4&&season===3;
    return {id,day,season,event,title:summer?'夏日海邊野餐':winter?'冬季暖心禮盒':title,
      items:[...(summer?['made_watermelon','coast_juice']:winter?['made_butter','honey_jelly']:[a,b]),
        summer?'made_tomato':seasons[season]]};
  }
  const chosen=(s,day)=>s.parcel?.days?.includes(day);
  function accept(s,day){
    const today=Life.day(s);
    if(![today,today+1].includes(day)||day===today&&s.stall?.closed)return;
    const days=(s.parcel?.days||[]).filter(x=>x>=today&&x<=today+1);
    return {patch:{parcel:{...s.parcel,days:days.includes(day)?days.filter(x=>x!==day):[...days,day]}}};
  }
  function award(s,list){
    const day=Life.day(s);
    if(chosen(s,day)&&offer(day).items.every(k=>list.some(x=>x.key===k&&x.sold))){
      list[0].bundle=18;list[0].amount+=18;
    }
    return list;
  }
  function record(s,list){
    const day=Life.day(s),orders=+!!list[0]?.bundle,n=list.filter(x=>x.sold).length;
    const gold=list.reduce((a,b)=>a+b.amount,0),p={...s.parcel};
    for(const [key,id] of [['week',Math.floor(day/7)],['season',Math.floor(day/30)],['total',0]]){
      if(p[key]&&p[key].id!==id)p['last'+key]=p[key];
      const x=p[key]?.id===id?p[key]:{n:0,gold:0,orders:0};
      p[key]={id,n:x.n+n,gold:x.gold+gold,orders:x.orders+orders};
    }
    return p;
  }
  return {offer,chosen,accept,award,record};
})();

const Stall=(()=>{
  const tastes=[
    ['farmer','蔬果與冰沙'],['fisher','鮮魚與海產'],['kid','花束與花圈'],
    ['trainer','牧場產品與犬飾'],['mayor','蜂蜜和甜點'],['blacksmith','礦洞製品']
  ];
  const guest=s=>Life.day(s)%tastes.length;
  function kind(key){
    if(typeof key!=='string')return -1;
    if(Processing.goods[key])return Processing.goods[key].group;
    if(key.startsWith('crop_')||['coast_mango','coast_pineapple','coast_juice'].includes(key))return 0;
    if(key.startsWith('fish_')||key.startsWith('coast_'))return 1;
    if(['posy','wreath'].includes(key))return 2;
    if(key.startsWith('wear_')||typeof Ranch!=='undefined'&&Ranch.goods[key])return 3;
    if(key.startsWith('apiary_')||key==='honey_jelly')return 4;
    return Life.goods[key]?5:-1;
  }
  const base=key=>kind(key)>=0?Village.sellPrice(key,'merchant'):0;
  const choices=s=>Object.keys(s.inventory).filter(k=>s.inventory[k]>0&&base(k)>0);
  const price=(key,level)=>Math.round(base(key)*[1,1.15,1.35][level]);
  function buys(s,item){
    const match=guest(s)===kind(item.key);
    return item.level===0||match||item.level===1&&s.party.length>0;
  }
  const visits=s=>s.stallVisits?.[guest(s)]||0;
  // 每晚首件符合加工訂單的商品加價一次，熟客另給一次偏好商品獎金。
  const order=s=>[0,3,0,3,0,3][guest(s)];
  function preview(s,slots){
    let special=true,regular=visits(s)>=3;
    return Parcel.award(s,slots.filter(Boolean).map(x=>{
      const sold=buys(s,x);
      const bonus=sold&&special&&Processing.goods[x.key]?.group===order(s)?10:0;
      const repeat=sold&&regular&&kind(x.key)===guest(s)?5:0;
      if(bonus)special=false;
      if(repeat)regular=false;
      return {...x,sold,bonus,repeat,amount:sold?price(x.key,x.level)+bonus+repeat:0};
    }));
  }
  const empty=s=>({day:Life.day(s),slots:[null,null,null],closed:false,receipt:[]});
  function restore(s){
    // 補充紀錄不改動舊存檔的貨架、收據和收藏。
    const clean=(a,max)=>[...new Set((Array.isArray(a)?a:[]).filter(x=>Life.valid(x,max)))];
    if(s.artifacts!==undefined)s.artifacts=clean(s.artifacts,6);
    if(s.gardenThemes!==undefined)s.gardenThemes=clean(s.gardenThemes,3);
    if(!s.artifacts?.includes(s.exhibit))delete s.exhibit;
    if(!s.gardenThemes?.includes(s.gardenScene))delete s.gardenScene;
    if(!Life.valid(s.trailWeek,Math.floor(Life.day(s)/7)))delete s.trailWeek;
    if(s.parcel!==undefined){
      const p=s.parcel;
      if(!p||typeof p!=='object'||Array.isArray(p))delete s.parcel;
      else{
        if(p.days)p.days=clean(p.days,Life.day(s)+1).filter(x=>x>=Life.day(s));
        for(const k of ['week','season','lastweek','lastseason','total']){
          if(p[k]&&!['id','n','orders','gold'].every(field=>Life.valid(p[k][field],Number.MAX_SAFE_INTEGER)))delete p[k];
        }
      }
    }
    if(s.craftStars!==undefined)s.craftStars=[...new Set((Array.isArray(s.craftStars)?s.craftStars:[]).filter(k=>typeof k==='string'&&Processing.goods[k]))];
    if(s.personalKeep!==undefined)s.personalKeep=Object.fromEntries(Object.entries(s.personalKeep||{}).filter(([k,n])=>Life.valid(n,999999)&&n>0&&Village.sellPrice(k,'merchant')>0));
    if(s.craftBook!==undefined&&(!s.craftBook||Array.isArray(s.craftBook)||typeof s.craftBook!=='object'||
       Object.entries(s.craftBook).some(([k,v])=>!Processing.goods[k]||v!==true)))throw Error('加工收藏有誤');
    const counts=s.stallVisits;
    if(counts!==undefined&&(!Array.isArray(counts)||counts.length!==tastes.length||!counts.every(v=>Life.valid(v,3))))throw Error('商店熟客紀錄有誤');
    const r=s.stall;
    // 舊檔可由現存庫存、上架商品和當晚收據補登。已消失的歷史交易無從推算。
    const remember=k=>{if(Processing.goods[k])(s.craftBook??={})[k]=true};
    for(const k of Object.keys(s.inventory))if(s.inventory[k]>0)remember(k);
    if(r===undefined)return;
    const good=x=>x&&typeof x.key==='string'&&base(x.key)>0&&Life.valid(x.level,2);
    if(r?.day!==Life.day(s)||!Array.isArray(r.slots)||r.slots.length!==3||typeof r.closed!=='boolean'||
       !r.slots.every(x=>x===null||!r.closed&&good(x))||!Array.isArray(r.receipt)||
       r.receipt.length>3||r.closed!==!!r.receipt.length||
       !r.receipt.every(x=>good(x)&&typeof x.sold==='boolean'&&Life.valid(x.amount)))
      throw Error('農莊商店資料有誤');
    for(const x of [...r.slots,...r.receipt])if(x)remember(x.key);
  }
  function act(s,op,i,key,level){
    const old=s.stall||empty(s);
    if(old.day!==Life.day(s)||old.closed||s.hour<CONFIG.NIGHT_START||s.hour>=CONFIG.DAY_END)return;
    const r={...old,slots:old.slots.slice()},delta={};
    let gold=0,counts;
    if(op==='sell'){
      if(!r.slots.some(Boolean))return;
      r.receipt=preview(s,r.slots);
      for(const x of r.receipt){
        if(!x.sold)delta[x.key]=(delta[x.key]||0)+1;
        gold+=x.amount;
      }
      if(r.receipt.some(x=>x.sold&&kind(x.key)===guest(s))){
        counts=s.stallVisits?.slice()||tastes.map(()=>0);
        counts[guest(s)]=Math.min(3,visits(s)+1);
      }
      r.slots.fill(null);r.closed=true;
    }else if(!Life.valid(i,2))return;
    else if(op==='put'&&!r.slots[i]&&Life.valid(level,2)&&base(key)>0){
      if(Requests.forSale(s,key).free<1)return;
      delta[key]=-1;r.slots[i]={key,level};
    }else if(op==='remove'&&r.slots[i]){
      delta[r.slots[i].key]=1;r.slots[i]=null;
    }else return;
    const inventory=Life.stock(s.inventory,delta);
    if(!inventory||!Life.valid(s.gold+gold,Number.MAX_SAFE_INTEGER))return;
    return {patch:{stall:r,inventory,...(r.closed?{parcel:Parcel.record(s,r.receipt)}:{}),gold:s.gold+gold,...(counts?{stallVisits:counts}:{})},log:gold?['sales',gold]:null};
  }
  function nightly(s){
    if(!s.stall)return;
    for(const x of s.stall.slots)if(x)s.inventory[x.key]=(s.inventory[x.key]||0)+1;
    delete s.stall;
  }
  return {goods:Processing.goods,kind,visits,order,preview,guest,tastes,base,choices,buys,price,empty,act,restore,nightly};
})();
Life.register(Stall);
