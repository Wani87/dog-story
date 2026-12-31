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
  function make(s,id){
    const g=goods[id];
    if(!g||!Life.daylight(s)||Requests.available(s,g.key)<g.n)return;
    const inventory=Life.stock(s.inventory,{[g.key]:-g.n,[id]:1});
    if(inventory)return {patch:{inventory,craftBook:{...s.craftBook,[id]:true}},hours:1};
  }
  return {goods,make};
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
    return slots.filter(Boolean).map(x=>{
      const sold=buys(s,x);
      const bonus=sold&&special&&Processing.goods[x.key]?.group===order(s)?10:0;
      const repeat=sold&&regular&&kind(x.key)===guest(s)?5:0;
      if(bonus)special=false;
      if(repeat)regular=false;
      return {...x,sold,bonus,repeat,amount:sold?price(x.key,x.level)+bonus+repeat:0};
    });
  }
  const empty=s=>({day:Life.day(s),slots:[null,null,null],closed:false,receipt:[]});
  function restore(s){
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
      if(s.req?.list?.length&&Requests.available(s,key)<1)return;
      delta[key]=-1;r.slots[i]={key,level};
    }else if(op==='remove'&&r.slots[i]){
      delta[r.slots[i].key]=1;r.slots[i]=null;
    }else return;
    const inventory=Life.stock(s.inventory,delta);
    if(!inventory||!Life.valid(s.gold+gold,Number.MAX_SAFE_INTEGER))return;
    return {patch:{stall:r,inventory,gold:s.gold+gold,...(counts?{stallVisits:counts}:{})},log:gold?['sales',gold]:null};
  }
  function nightly(s){
    if(!s.stall)return;
    for(const x of s.stall.slots)if(x)s.inventory[x.key]=(s.inventory[x.key]||0)+1;
    delete s.stall;
  }
  return {goods:Processing.goods,visits,order,preview,guest,tastes,base,choices,buys,price,empty,act,restore,nightly};
})();
Life.register(Stall);
