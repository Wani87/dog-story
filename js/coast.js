// 海灘用既有木礦修船。出航時一次扣往返時間，途中只存已找過的位置。
const Coast=(()=>{
  const routes=['貝殼海灘','潮間帶'],goods={};
  const cost={wood_common:3,ore_common:2},fare=50;
  for(const [id,name,emoji,price] of [
    ['shell','日光貝','🐚',24],['clam','海瓜子','🦪',22],['kelp','嫩海帶','🌿',18],['pearl','月光珍珠','⚪',60],['soup','海帶鮮貝湯','🍲',68]
  ])goods['coast_'+id]={name,emoji,code:'coast_'+id,price,from:id==='soup'?'回碼頭後用海瓜子和海帶熬製。':'退潮時從碼頭出航探索。',use:'可擺攤或交給雜貨商。海瓜子和海帶還能做湯。'};
  const tide=s=>Life.daylight(s)&&(s.hour<10||s.hour>=14);
  function sites(r){
    if(r.route>=2)return Isles.maps[r.route].sites(r);
    const set=r.route===0?['shell','clam','shell','clam','shell','pearl']:['kelp','clam','kelp','clam','kelp','pearl'];
    return set.map((_,i)=>'coast_'+set[(r.seed+i)%6]);
  }
  function bag(r){
    const result={},list=sites(r);
    for(const i of r.found)result[list[i]]=(result[list[i]]||0)+1;
    return result;
  }
  function restore(s){
    const c=s.coast;if(c===undefined)return;
    const r=c?.trip;
    if(!c||!c.book||Array.isArray(c.book)||typeof c.book!=='object'||
      Object.entries(c.book).some(([key,n])=>!Object.hasOwn(goods,key)||!Life.valid(n,Number.MAX_SAFE_INTEGER))||
      r!==null&&(!Life.valid(r?.route,routes.length-1)||!Life.valid(r.seed,5)||!Array.isArray(r.found)||r.found.length>3||
      new Set(r.found).size!==r.found.length||r.found.some(i=>!Life.valid(i,5))))throw Error('碼頭資料有誤');
    if(typeof Isles!=='undefined')Isles.validate(c);
  }
  function act(s,op,arg){
    const c=s.coast,r=c?.trip;
    if(op==='repair'&&!c&&Life.daylight(s)&&s.gold>=fare){
      if(s.req?.list?.length&&Object.entries(cost).some(([k,n])=>Requests.available(s,k)<n))return;
      const inventory=Life.stock(s.inventory,{wood_common:-cost.wood_common,ore_common:-cost.ore_common});
      if(inventory)return {patch:{inventory,gold:s.gold-fare,coast:{book:{},trip:null}}};
    }
    if(!c)return;
    if(op==='sail'&&!r&&tide(s)&&Life.valid(arg,routes.length-1)&&(arg<2||Isles.unlocked(c,arg))){
      const seed=(Life.day(s)*5+Math.floor(s.hour)+3*arg)%6;
      return {patch:{coast:{...c,trip:{route:arg,seed,found:[]}}},hours:1};
    }
    if(op==='cook'&&!r&&Life.daylight(s)){
      const inventory=Life.stock(s.inventory,{coast_clam:-1,coast_kelp:-1,coast_soup:1});
      if(inventory)return {patch:{inventory},hours:1};
    }
    if(!r)return;
    if(op==='dig'&&r.found.length<3&&Life.valid(arg,5)&&!r.found.includes(arg)&&(r.route<2||Isles.legal(r,arg)))
      return {patch:{coast:{...c,trip:{...r,found:r.found.concat(arg)}}}};
    if(op==='home'){
      const catchBag=bag(r),inventory=Life.stock(s.inventory,catchBag),book=Life.stock(c.book,catchBag);
      if(inventory&&book)return {patch:{inventory,coast:{book,trip:null}}};
    }
  }
  return {routes,goods,cost,fare,tide,sites,bag,restore,act};
})();
Life.register(Coast);
