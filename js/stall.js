const Stall=(()=>{
  const tastes=[
    ['farmer','蔬果與冰沙'],['fisher','鮮魚與海產'],['kid','花束與花圈'],
    ['trainer','牧場產品與犬飾'],['mayor','蜂蜜和甜點'],['blacksmith','礦洞製品']
  ];
  const guest=s=>Life.day(s)%tastes.length;
  function kind(key){
    if(typeof key!=='string')return -1;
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
  const empty=s=>({day:Life.day(s),slots:[null,null,null],closed:false,receipt:[]});
  function restore(s){
    const r=s.stall;if(r===undefined)return;
    const good=x=>x&&typeof x.key==='string'&&base(x.key)>0&&Life.valid(x.level,2);
    if(r?.day!==Life.day(s)||!Array.isArray(r.slots)||r.slots.length!==3||typeof r.closed!=='boolean'||
       !r.slots.every(x=>x===null||!r.closed&&good(x))||!Array.isArray(r.receipt)||
       r.receipt.length>3||r.closed!==!!r.receipt.length||
       !r.receipt.every(x=>good(x)&&typeof x.sold==='boolean'&&Life.valid(x.amount)))
      throw Error('農莊商店資料有誤');
  }
  function act(s,op,i,key,level){
    const old=s.stall||empty(s);
    if(old.day!==Life.day(s)||old.closed||s.hour<CONFIG.NIGHT_START||s.hour>=CONFIG.DAY_END)return;
    const r={...old,slots:old.slots.slice()},delta={};
    let gold=0;
    if(op==='sell'){
      if(!r.slots.some(Boolean))return;
      r.receipt=r.slots.filter(Boolean).map(x=>{
        const sold=buys(s,x),amount=sold?price(x.key,x.level):0;
        if(!sold)delta[x.key]=(delta[x.key]||0)+1;
        gold+=amount;
        return {...x,sold,amount};
      });
      r.slots.fill(null);r.closed=true;
    }else if(!Life.valid(i,2))return;
    else if(op==='put'&&!r.slots[i]&&Life.valid(level,2)&&base(key)>0){
      delta[key]=-1;r.slots[i]={key,level};
    }else if(op==='remove'&&r.slots[i]){
      delta[r.slots[i].key]=1;r.slots[i]=null;
    }else return;
    const inventory=Life.stock(s.inventory,delta);
    if(!inventory||!Life.valid(s.gold+gold,Number.MAX_SAFE_INTEGER))return;
    return {patch:{stall:r,inventory,gold:s.gold+gold},log:gold?['sales',gold]:null};
  }
  function nightly(s){
    if(!s.stall)return;
    for(const x of s.stall.slots)if(x)s.inventory[x.key]=(s.inventory[x.key]||0)+1;
    delete s.stall;
  }
  return {guest,tastes,base,choices,buys,price,empty,act,restore,nightly};
})();
Life.register(Stall);
