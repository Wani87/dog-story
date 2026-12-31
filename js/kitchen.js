// 村莊餐館。預估與出餐共用雜貨商當下收購價，試算不更動存檔。
const Kitchen = (() => {
  const recipes = [
    {id:'tomato_soup', title:'番茄清湯', items:{crop_tomato:2}, last:'serve',
      comments:['熱熱的湯，配晚風剛剛好。','番茄的酸味剛剛好，明天也想點這碗。']},
    {id:'corn_cake', title:'香煎玉米餅', items:{crop_corn:2}, last:'flip',
      comments:['咬得到玉米粒，真香。','邊邊酥脆，裡頭還留著玉米的甜味！']},
    {id:'carp_soup', title:'番茄鯽魚湯', items:{fish_carp_s:1,crop_tomato:1}, last:'serve',
      comments:['喝完這碗，整個人都暖了。','魚肉又嫩又鮮，連湯底都捨不得剩。']},
    {id:'tomato_egg', title:'番茄煎蛋', items:{crop_tomato:1,ranch_hen:1}, last:'flip',
      comments:['這道菜讓我想起家裡的晚餐。','蛋煎得剛好，裹著滿滿的番茄汁！']},
    {id:'milk_corn', title:'鮮奶玉米濃湯', items:{crop_corn:1,ranch_cow:1}, last:'serve',
      comments:['聞到奶香，我就餓了。','濃湯好滑順，玉米的甜味都煮出來了。']},
    {id:'duck_pumpkin', title:'鴨蛋南瓜煎餅', items:{crop_pumpkin:1,ranch_duck:1}, last:'flip',
      comments:['這塊南瓜餅吃起來真飽足。','金黃的脆皮裹著綿密南瓜，太好吃了！']}
  ];
  const byId = new Map(recipes.map(r=>[r.id,r]));
  const home = recipes.slice(0,3);
  const limit = 2;
  const elapsed = s => ((s.year-1)*CONFIG.MONTHS_PER_YEAR+s.month-1)*CONFIG.DAYS_PER_MONTH+s.day-1;
  const featured = s => recipes[elapsed(s)%recipes.length].id;
  const today = s => s.kitchen?.day===Wild.dayKey(s) ? s.kitchen.served : [];
  const recipe=id=>byId.get(id)||(typeof Bistro!=='undefined'&&Bistro.resolve(id));
  const unlocked = (s,id) => !!recipe(id) && home.some(r=>r.id===id || s.kitchen?.book[r.id]?.count>0);
  const stamp = s => recipes.every(r=>s.kitchen?.book[r.id]?.count>0);
  const hours = s => Number.isInteger(s.hour) && s.hour>=CONFIG.NIGHT_START && s.hour+1<=CONFIG.DAY_END;

  // 食譜、招牌和每晚限額仍按原代號。優質品只在這份訂單明確指定，不能自行換料。
  const premiumKey=key=>['ranch_hen','ranch_duck','ranch_cow'].includes(key)?key+'_plus':null;
  function suggest(s,r){
    const result=[];
    for(const [key,n] of Object.entries(r.items)){
      const plus=premiumKey(key);
      if(plus&&!(s.inventory[key]>=n)&&s.inventory[plus]>=n)result.push(plus);
    }
    return result;
  }
  function materials(id,premium=[]){
    const r=recipe(id);
    if(!r||!Array.isArray(premium))return null;
    const items={};
    let used=0;
    for(const [key,n] of Object.entries(r.items)){
      const plus=premiumKey(key);
      if(plus&&premium.includes(plus)){items[plus]=n;used++}
      else items[key]=n;
    }
    return used===premium.length?items:null;
  }
  function quote(s,id,premium){
    const items=materials(id,premium);
    if(!items)return null;
    let base=0;
    for(const [key,n] of Object.entries(items))base+=Village.sellPrice(key,'merchant')*n;
    const bonus=featured(s)===id?5:0;
    return {base,bonus,normal:base+12+bonus,perfect:base+20+bonus};
  }
  function check(s,id,premium){
    if(!recipe(id))return '找不到這道食譜。';
    if(!hours(s))return '每天 18:00 至 21:00 可開火。';
    if(!unlocked(s,id))return '先完成一道家常菜。';
    if(today(s).includes(id))return '今晚已出餐，明晚再做。';
    if(today(s).length>=limit)return '今晚已送出兩份晚餐。';
    const items=materials(id,premium);
    if(!items)return '請重新選擇食材。';
    for(const [key,n] of Object.entries(items)){
      const have=s.inventory[key];
      if(!Number.isSafeInteger(have)||have<n)return '所選食材不足。';
      if(s.req?.list?.length&&Requests.available(s,key)<n)return Village.itemInfo(key).name+'已為委託預留，可到「委託」調整。';
    }
    if(!Number.isSafeInteger(s.gold+quote(s,id,premium).perfect))return '金幣已達上限。';
    if(s.kitchen?.book[id]?.count===Number.MAX_SAFE_INTEGER)return '食譜紀錄已達上限。';
    return '';
  }
  // 先算完整下一狀態，控制器只在 Game.commit 內套用。
  function plan(s,id,perfect,premium){
    if(check(s,id,premium)||typeof perfect!=='boolean')return null;
    const inventory={...s.inventory};
    for(const [key,n] of Object.entries(materials(id,premium))){
      inventory[key]-=n;
      if(!inventory[key])delete inventory[key];
    }
    const book={...s.kitchen?.book},old=book[id]||{count:0,perfect:0};
    book[id]={count:old.count+1,perfect:old.perfect+Number(perfect)};
    const kitchen={day:Wild.dayKey(s),served:[...today(s),id],book};
    const q=quote(s,id,premium);
    const next={inventory,kitchen,hour:s.hour+1,gold:s.gold+(perfect?q.perfect:q.normal)};
    if(typeof Bistro!=='undefined')next.regulars=Bistro.record(s,recipe(id));
    return next;
  }
  function newDay(s){
    if(!s.kitchen)return;
    s.kitchen.day=Wild.dayKey(s);
    s.kitchen.served=[];
  }
  function restore(s){
    const k=s.kitchen;
    if(k===undefined)return typeof Bistro!=='undefined'?Bistro.restore(s):undefined;
    const invalid=()=>{throw new Error('餐館的出餐或食譜紀錄不完整')};
    const object=v=>v && typeof v==='object' && !Array.isArray(v);
    if(!object(k)||!object(k.book)||!Array.isArray(k.served)||k.served.length>limit||
       new Set(k.served).size!==k.served.length||typeof k.day!=='string')invalid();
    const [year,month,day]=k.day.split('-').map(Number);
    const date={year,month,day};
    if(!Number.isSafeInteger(year)||year<1||!Number.isInteger(month)||month<1||month>CONFIG.MONTHS_PER_YEAR||
       !Number.isInteger(day)||day<1||day>CONFIG.DAYS_PER_MONTH||Wild.dayKey(date)!==k.day||elapsed(date)>elapsed(s))invalid();
    for(const [id,row] of Object.entries(k.book)){
      if(!recipe(id)||!object(row)||!Number.isSafeInteger(row.count)||row.count<1||
         !Number.isSafeInteger(row.perfect)||row.perfect<0||row.perfect>row.count||!unlocked(s,id))invalid();
    }
    if(k.served.some(id=>!recipe(id)||!Object.hasOwn(k.book,id)))invalid();
    if(typeof Bistro!=='undefined')Bistro.restore(s);
    if(k.day!==Wild.dayKey(s))newDay(s);
  }
  return {recipes,recipe,limit,featured,today,unlocked,stamp,hours,premiumKey,suggest,materials,quote,check,plan,restore,newDay};
})();
