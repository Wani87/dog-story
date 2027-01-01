// 生活玩法共用的日期、背包與結算。只把各玩法回傳的變動欄位交給原本的存檔交易。
const Life=(()=>{
  const day=s=>((s.year-1)*CONFIG.MONTHS_PER_YEAR+s.month-1)*CONFIG.DAYS_PER_MONTH+s.day-1;
  const valid=(n,max=1000000)=>Number.isSafeInteger(n)&&n>=0&&n<=max;
  const dateOK=t=>t&&valid(t.year,Number.MAX_SAFE_INTEGER)&&t.year>0&&valid(t.month,CONFIG.MONTHS_PER_YEAR)
    &&t.month>0&&valid(t.day,CONFIG.DAYS_PER_MONTH)&&t.day>0;
  const daylight=s=>s.hour>=CONFIG.DAY_START&&s.hour+1<=CONFIG.NIGHT_START;
  function stock(inventory,changes){
    const copy={...inventory};
    for(const [key,n] of Object.entries(changes)){
      const total=(copy[key]??0)+n;
      if(!valid(total,Number.MAX_SAFE_INTEGER))return null;
      if(total)copy[key]=total;else delete copy[key];
    }
    return copy;
  }
  // ticket 在按鈕建立時取得。重繪、換日、讀檔或其他交易後的舊按鈕不能再次提交。
  let serial=0;
  const ticket=()=>({owner:Game.s,day:day(Game.s),hour:Game.s.hour,serial});
  const current=t=>t.owner===Game.s&&t.day===day(Game.s)&&t.hour===Game.s.hour&&t.serial===serial;
  async function commit(t,make){
    if(!current(t))return 'stale';
    let rejected=false;
    const result=await Game.commit(s=>{
      const out=current(t)&&make(s);
      if(!out){rejected=true;return null}
      const {patch,hours=0,log}=out;
      const prev=new Map();
      for(const k of [...Object.keys(patch),'hour','journal'])if(Object.hasOwn(s,k))prev.set(k,s[k]);
      const revert=()=>{
        for(const k of [...Object.keys(patch),'hour','journal'])if(!prev.has(k))delete s[k];
        for(const [k,v] of prev)s[k]=v;
      };
      try{
        const returned=patch.inventory&&((s.mine?.run&&patch.mine&&!patch.mine.run)||(s.depths?.run&&patch.depths&&!patch.depths.run)||(s.coast?.trip&&patch.coast&&!patch.coast.trip))&&Object.keys(patch.inventory).some(k=>patch.inventory[k]>(s.inventory[k]||0));
        if(returned){s.journal={...s.journal};Game.record('expeditions',1)}
        if(typeof Books!=='undefined'&&patch.gold!==undefined)Books.mark(s,patch.civic?'設施':patch.orchard?((s.orchard?.beds?.length??4)<patch.orchard.beds.length?'設施':patch.gold===s.gold-5?'材料':'種子'):patch.stall?'商店':patch.coast?'船費':patch.fairs?'節慶':'其他');
        Object.assign(s,patch);s.hour+=hours;
        if(log){s.journal={...s.journal};Game.record(...log)}
        return revert;
      }catch(e){revert();throw e}
    });
    if(result==='ok'){
      ++serial;
      if(Game.s===t.owner&&Game.s.hour!==t.hour)
        Game.emit(t.hour<CONFIG.NIGHT_START&&Game.isNight()?'nightfall':'time');
    }
    return rejected?'stale':result;
  }
  const goods=Object.create(null),modules=[];
  function register(module){
    modules.push(module);Object.assign(goods,module.goods);
  }
  function restore(s){
    for(const k of Object.keys(goods))if(Object.hasOwn(s.inventory,k)&&!valid(s.inventory[k],Number.MAX_SAFE_INTEGER))
      throw Error('生活物品數量有誤');
    for(const m of modules)m.restore(s);
  }
  // 先取用今天的花況，再讓花朵於日切時長成。
  function nightly(s){for(const m of modules)m.nightly?.(s)}
  return {day,valid,dateOK,daylight,stock,ticket,current,commit,goods,register,restore,nightly};
})();
