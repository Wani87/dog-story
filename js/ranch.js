// 畜牧規則。只有第一次領養才建立存檔欄位，籃子與背包分開，收取不扣時間。
const Ranch = (() => {
  const breeds = {
    sheep: { name:'綿羊', art:'farm_sheep_stand', small:'farm_lamb', icon:'🐑', good:'羊毛', symbol:'🧶', cost:320, grow:2, cycle:3, price:36 },
    hen:   { name:'母雞', art:'farm_hen_a', small:'farm_chick', fallback:'farm_hen_b', icon:'🐔', good:'雞蛋', symbol:'🥚', cost:120, grow:1, cycle:1, price:9 },
    duck:  { name:'鴨子', art:'farm_duck', small:'farm_duckling', icon:'🦆', good:'鴨蛋', symbol:'🥚', cost:240, grow:2, cycle:2, price:22 },
    cow:   { name:'乳牛', art:'farm_cow', small:'farm_calf', icon:'🐄', good:'牛奶', symbol:'🥛', cost:480, grow:3, cycle:2, price:28 }
  };
  // 舊版圖檔或載入失敗時，幼雞仍可沿用褐色母雞。
  const youngArt = (b,has) => b.small && has(b.small) ? b.small : b.fallback && has(b.fallback) ? b.fallback : b.art;
  const levels = [
    { cap:4 },
    { cap:8, cost:1500, items:{wood_common:8, ore_common:4} },
    { cap:12, cost:4500, items:{wood_rare:8, ore_rare:5} }
  ];
  const goods = Object.create(null);
  for (const [key,b] of Object.entries(breeds)) for (const premium of [false,true]) {
    const code = 'ranch_'+key+(premium?'_plus':'');
    goods[code] = { name:(premium?'優質':'')+b.good, code, emoji:b.symbol, price:Math.round(b.price*(premium?1.5:1)), breed:b.name, premium };
  }
  const empty = () => ({ level:0, herd:[], feed:0, basket:{}, rounds:0, lead:'', helper:'', auto:false, training:{} });
  const size = r => levels[r.level].cap;
  const total = bag => Object.values(bag).reduce((n,v)=>n+v,0);
  const next = a => {
    const b=breeds[a.kind];
    return a.days<b.grow ? b.grow-a.days : b.cycle-(a.days-b.grow)%b.cycle;
  };
  const stamp=s=>'第'+s.year+'年 '+['春','夏','秋','冬'][Math.floor((s.month-1)/2)]+'季'+(s.month%2||2)+'月'+s.day+'日';
  function team(s,r=s.ranch){
    const base=baseTeam(s,r);
    return typeof Rota!=='undefined'&&r?Rota.barn(s,base):base;
  }
  function baseTeam(s,r=s.ranch) {
    const has = id => id && s.dogs.some(d=>d.id===id);
    const lead=has(r?.lead)?r.lead:has(s.party?.[0])?s.party[0]:s.dogs[0]?.id||'';
    return {lead, helper:has(r?.helper)&&r.helper!==lead?r.helper:''};
  }
  const limit = (v,max=1e7) => Number.isSafeInteger(v)&&v>=0&&v<=max;
  function restore(s) {
    const r=s.ranch;
    if (r===undefined) return;
    // 重要資料不完整時由遊戲原有的備份還原流程接手，避免壞檔吃掉動物。
    const invalid=()=>{throw new Error('畜舍資料不完整，請檢查存檔或使用備份');};
    if(!r || !limit(r.level,levels.length-1) || !Array.isArray(r.herd) || !r.herd.length || r.herd.length>size(r)
      || !limit(r.feed) || !limit(r.rounds) || !r.basket || typeof r.basket!=='object'||Array.isArray(r.basket)
      || !r.training || typeof r.training!=='object' || Array.isArray(r.training)) invalid();
    const seen={};
    for(const a of r.herd){
      if(!a||typeof a.kind!=='string'||!Object.hasOwn(breeds,a.kind)||!limit(a.days)||!limit(a.bond,100))invalid();
      if(typeof a.nickname!=='string'||!a.nickname.trim())delete a.nickname;
      else a.nickname=a.nickname.trim().slice(0,12);
      for(const k of ['produced','premium'])if(!limit(a[k]))delete a[k];
      if((seen[a.kind]=(seen[a.kind]||0)+1)>3)invalid();
    }
    for(const [key,n] of Object.entries(r.basket)) if(!goods[key]||!limit(n))invalid();
    for(const key of Object.keys(goods)) if(s.inventory[key]!==undefined&&!limit(s.inventory[key]))invalid();
    // 舊版暫時認不出來的小狗也保留訓練進度，不讓牠們上場或自動代班。
    const away=new Set(s.strayDogs?.map(d=>d.id));
    for(const [id,n] of Object.entries(r.training)) if(!limit(n)||(!Object.hasOwn(DOG_BY_ID,id)&&!away.has(id)))delete r.training[id];
    if(r.care && (!limit(r.care.count,r.herd.length)||!['feed','graze'].includes(r.care.kind)||r.care.day!==Wild.dayKey(s)))delete r.care;
    if(r.lead && !s.dogs.some(d=>d.id===r.lead))r.auto=false;
    Object.assign(r,baseTeam(s));
    r.auto=r.auto===true&&r.rounds>=3&&!!r.lead;
    if(!['fed','short'].includes(r.last))delete r.last;
  }
  function check(s,op,arg='') {
    const r=s.ranch;
    if(op==='start')return r?'已領過小羊':!s.dogs.length?'先到田裡務農，認識第一隻小狗。':'';
    if(!r)return '先領養小羊。';
    if(op==='collect')return total(r.basket)?'':'籃子裡還沒有產物。';
    if(op==='buy'){
      const b=breeds[arg];
      if(!Object.hasOwn(breeds,arg))return '找不到這種動物。';
      if(r.herd.length>=size(r))return '畜舍已滿';
      if(r.herd.filter(a=>a.kind===arg).length>=3)return '已有 3 隻';
      return s.gold<b.cost?'金幣不足':'';
    }
    if(op==='expand'){
      const lv=levels[r.level+1];
      if(!lv)return '已擴建到最大';
      if(s.gold<lv.cost)return '金幣不足';
      if(Object.entries(lv.items).some(([k,n])=>!(s.inventory[k]>=n)))return '材料不足';
      return s.req?.list?.length&&Object.entries(lv.items).some(([k,n])=>Requests.available(s,k)<n)?'材料已為委託預留':'';
    }
    if(op==='stock')return s.gold<60?'金幣不足':r.feed>988?'存糧已滿':'';
    if(op==='mill')return !(s.inventory.crop_corn>=1)?'沒有玉米':s.req?.list?.length&&!Requests.available(s,'crop_corn')?'玉米已為委託預留':r.feed>995?'存糧已滿':'';
    if(op==='lead'||op==='helper'){
      if(op==='helper'&&!arg)return '';
      if(!s.dogs.some(d=>d.id===arg))return '請選擇已認識的小狗。';
      return op==='helper'&&arg===baseTeam(s).lead?'請選另一隻小狗。':'';
    }
    if(op==='auto')return r.rounds>=3&&team(s).lead?'':'完成 3 次放牧後開放。';
    if(op!=='feed'&&op!=='graze')return '不認識的操作。';
    if(r.care?.day===Wild.dayKey(s))return '今天已經照顧過了。';
    if(s.hour<CONFIG.DAY_START||s.hour+CONFIG.ACTION_HOURS>CONFIG.NIGHT_START)return '明早再來照顧。';
    if(op==='graze'&&!team(s).lead)return '需要一隻小狗。';
    if(op==='feed'&&r.feed<r.herd.length)return '牧草不足，能免費放牧或到補給添購。';
    return '';
  }
  function use(s,k,n){
    s.inventory[k]-=n;
    if(!s.inventory[k])delete s.inventory[k];
  }
  function act(s,op,arg){
    if(check(s,op,arg))return false;
    if(op==='start'){
      s.ranch=empty();s.ranch.lead=baseTeam(s).lead;s.ranch.feed=6;
      s.ranch.herd.push({kind:'sheep',adopted:stamp(s),days:0,bond:0});return true;
    }
    const r=s.ranch;
    switch(op){
      case 'collect':
        for(const [k,n] of Object.entries(r.basket))s.inventory[k]=(s.inventory[k]||0)+n;
        r.basket={}; break;
      case 'buy': if(typeof Books!=='undefined')Books.mark(s,'領養');s.gold-=breeds[arg].cost;r.herd.push({kind:arg,adopted:stamp(s),days:0,bond:0});break;
      case 'expand': {
        const lv=levels[++r.level];if(typeof Books!=='undefined')Books.mark(s,'畜舍');s.gold-=lv.cost;
        for(const [k,n] of Object.entries(lv.items))use(s,k,n);
        break;
      }
      case 'mill': use(s,'crop_corn',1);r.feed+=5;break;
      case 'stock': if(typeof Books!=='undefined')Books.mark(s,'飼料');s.gold-=60;r.feed+=12;break;
      case 'lead': case 'helper': r[op]=arg;if(r.lead===r.helper)r.helper='';break;
      case 'auto': r.auto=!r.auto;break;
      case 'graze': case 'feed': {
        if(op==='graze'){
          const {lead,helper}=team(s);
          for(const id of [lead,helper].filter(Boolean)){
            Dogs.together(s,id);Dogs.gainTrust(s,id,2);
            r.training[id]=(r.training[id]||0)+1;
          }
          const key=lead+'|'+helper;
          const log=(r.workbook??={})[key]??={n:0,ridge:0,first:stamp(s)};
          log.n++;if(arg==='ridge')log.ridge++;
          r.rounds++;
        } else r.feed-=r.herd.length;
        r.care={day:Wild.dayKey(s),kind:op,count:r.herd.length};
        s.hour+=CONFIG.ACTION_HOURS;
        break;
      }
    }
    return true;
  }
  // 僅在跨日當下結算一次。當天已照顧後才加入的動物，隔天開始一起吃草。
  function nightly(s){
    const r=s.ranch;
    if(!r||r.settled===Wild.dayKey(s))return;
    r.settled=Wild.dayKey(s);
    const c=r.care?.day===r.settled?r.care:null;
    delete r.care;delete r.last;
    let count=c?.count||0;
    if(!count&&r.auto&&team(s).lead){
      if(r.feed<r.herd.length)r.last='short';
      else {count=r.herd.length;r.feed-=count;r.last='fed';}
    }
    for(const a of r.herd.slice(0,count)){
      const b=breeds[a.kind];
      const before=a.bond;a.days++;a.bond=Math.min(100,a.bond+(c?.kind==='graze'?8:4));
      if(before<100&&a.bond===100)a.friend=stamp(s);
      if(a.days>=b.grow&&(a.days-b.grow)%b.cycle===0){
        const k='ranch_'+a.kind+(a.bond>=50?'_plus':'');
        if(a.days===b.grow)a.first=stamp(s);
        a.produced=(a.produced||0)+1;
        if(a.bond>=50)a.premium=(a.premium||0)+1;
        r.basket[k]=(r.basket[k]||0)+1;
      }
    }
  }
  return {breeds,youngArt,levels,goods,size,total,next,team,baseTeam,check,restore,act,nightly};
})();
