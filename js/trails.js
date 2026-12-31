// 礦洞的石燈和群島的潮路各佔半頁。只存解開的半頁，試走與重排不會扣時。
const Trails=(()=>{
  const routes=[
    {mine:'cut_crystal',sea:'coast_shell',rock:'crystal',shore:'beach',title:'折光淺灘',mark:'玻璃足印',
     tale:'晶光一碰到貝殼就裂成七道細虹。沙上有一串透明的爪印，一直延伸到海裡。'},
    {mine:'lake_pearl',sea:'coast_kelp',rock:'lake',shore:'reef',title:'潮下庭園',mark:'水草書籤',
     tale:'地下的湖水也會漲潮。兩片海帶夾住了舊航海日記，翻開的那頁畫著牧場。'},
    {mine:'ember',sea:'coast_coin',rock:'lava',shore:'pirate',title:'熔金海門',mark:'船長的烙印',
     tale:'熱石照出了銀幣邊緣的刻字。「留一個位置給第一個上船的小傢伙。」旁邊畫著一隻垂耳犬。'},
    {mine:'tablet',sea:'coast_bell',rock:'ruin',shore:'bay',title:'星曆燈塔',mark:'守塔犬星圖',
     tale:'海豚回應了鈴聲。石板上的星星一顆顆亮起，連成了守塔犬向海面抬頭的樣子。'}
  ];
  const page=(s,i)=>s.trails?.[i]||0;
  const count=s=>routes.filter((_,i)=>page(s,i)===3).length;
  function known(s,i,side){
    const r=routes[i];
    return side==='mine'?s.depths?.collection[r.mine]>0:s.coast?.book[r.sea]>0;
  }
  const unlocked=(s,i)=>known(s,i,'mine')&&known(s,i,'sea');
  const bit=side=>side==='mine'?1:2;
  function ready(s,i,side){
    if(!Life.valid(i,3)||!unlocked(s,i)||(page(s,i)&bit(side)))return false;
    if(side==='mine')return Life.daylight(s)&&!s.mine?.run&&!s.depths?.run;
    return side==='sea'&&!!s.coast&&!s.coast.trip&&Coast.tide(s);
  }
  function restore(s){
    if(s.trails===undefined)return;
    if(!Array.isArray(s.trails)||s.trails.length!==routes.length||
       s.trails.some((n,i)=>!Life.valid(n,3)||n>0&&!unlocked(s,i)))throw Error('山海密徑紀錄有誤');
  }
  // 3 × 3 十字石燈。每顆燈按兩次會還原，所有起局都有唯一解。
  const patterns=[[0,4,8],[1,3,5,7],[0,2,3,7,8],[0,1,3,4,6,8]];
  const near=(a,b,n)=>Math.abs(a%n-b%n)+Math.abs(Math.floor(a/n)-Math.floor(b/n))===1;
  function lamps(i,presses){
    const moves=patterns[i].filter(k=>!presses.includes(k)).concat(presses.filter(k=>!patterns[i].includes(k)));
    const on=Array.from({length:9},(_,k)=>moves.reduce((v,j)=>v!==(k===j||near(k,j,3)),true));
    return {on,hint:moves[0],solved:on.every(Boolean)};
  }
  // 4 × 4 航道。按順序經過兩枚浮標，再回到港灣。路線可撤銷，暗礁不可通行。
  const charts=[
    {reefs:[2,4,9,11],stops:[0,6,13,15]},
    {reefs:[1,0,8,14],stops:[3,7,12,10]},
    {reefs:[4,6,9,15],stops:[12,10,3,0]},
    {reefs:[1,7,8,14],stops:[15,12,0,3]}
  ];
  function sail(i,path){
    const {reefs,stops}=charts[i];
    let pos=stops[0],n=1;
    const legal=k=>Life.valid(k,15)&&n<4&&near(pos,k,4)&&!reefs.includes(k)&&
      (stops.indexOf(k)<=n);
    for(const k of path){
      if(!legal(k))return null;
      if(k===stops[n])n++;
      pos=k;
    }
    return {pos,n,legal,reefs,stops,solved:n===4};
  }
  function finish(s,i,side,moves){
    if(!ready(s,i,side)||!Array.isArray(moves))return;
    if(side==='mine'){
      if(moves.length>9||new Set(moves).size!==moves.length||moves.some(k=>!Life.valid(k,8))||!lamps(i,moves).solved)return;
    }else if(moves.length>48||!sail(i,moves)?.solved)return;
    const trails=s.trails?.slice()||routes.map(()=>0);
    trails[i]|=bit(side);
    const patch={trails};
    if(trails[i]===3){
      patch.inventory=Life.stock(s.inventory,{[routes[i].mine]:1,[routes[i].sea]:1});
      if(!patch.inventory)return;
    }
    return {patch,hours:1};
  }
  return {routes,page,count,known,unlocked,bit,ready,restore,lamps,sail,finish};
})();
Life.register(Trails);
