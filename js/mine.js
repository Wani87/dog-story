// 礦袋留在本次行程，只有撤退會移入背包。樓層配置由出發日與時刻固定。
const Mine=(()=>{
  const goods={};
  for(const [key,name,code,price] of [
    ['copper','銅礦','ore_common',16],['coal','煤塊','ore_common',12],['amber','苔綠寶石','gem_dustruby',54],
    ['fossil','蕨葉化石','deco_rock',40],['ingot','精煉銅錠','ore_rare',48],['pin','森林胸針','gem_dustruby',128]
  ])goods[key]={name,code,price,emoji:'⛏️',from:['ingot','pin'].includes(key)?'礦洞口的工作桌。':'在巡山步道的苔蘚礦洞帶貨撤退。',use:'可在礦洞口加工原料、擺攤或交給雜貨商。'};
  const recipes={ingot:{copper:1,coal:1},pin:{ingot:1,amber:1}};
  function layout(run){
    const offset=(run.seed+run.floor*5)%6;
    // 裂痕兩側之中一側是樓梯，另一側是礦脈。
    const stairs=(offset+((run.seed+run.floor)%2))%6;
    const chest=(offset+2+(Math.floor(run.seed/3)+run.floor)%4)%6;
    const cells=Array.from({length:6},(_,i)=>{
      const n=(i-offset+6)%6;
      if(i===chest)return {type:'chest',loot:run.floor===3?'fossil':'amber'};
      if(run.floor<3&&i===stairs)return {type:'stairs',crack:true};
      return {type:'rock',loot:run.floor===3&&n===0?'fossil':n%2?'coal':'copper',crack:run.floor<3&&n<2};
    });
    return {cells,chest};
  }
  function restore(s){
    const m=s.mine;if(m===undefined)return;
    const r=m?.run;
    if(!Life.valid(m?.fossils,Number.MAX_SAFE_INTEGER)||!Life.valid(m.deepest,3))throw Error('礦洞收藏資料有誤');
    if(r===null)return;
    if(!Life.valid(r?.left,6)||!Life.valid(r.seed,9999)||!Life.valid(r.floor,3)||!r.floor||
       !Array.isArray(r.open)||new Set(r.open).size!==r.open.length||r.open.some(i=>!Life.valid(i,5))||
       r.open.length+r.floor-1>6-r.left||!r.bag||typeof r.bag!=='object'||Array.isArray(r.bag)||
       Object.entries(r.bag).some(([k,v])=>!['amber','fossil','coal','copper'].includes(k)||!Life.valid(v,6))||
       Object.values(r.bag).reduce((a,b)=>a+b,0)>6-r.left)throw Error('礦洞行程有誤');
  }
  function act(s,op,arg){
    if(s.depths?.run)return;
    const m={fossils:0,deepest:0,run:null,...s.mine},r=m.run;
    const patch={mine:m};
    if(op==='start'&&!r&&Life.daylight(s)){
      m.run={floor:1,seed:(Life.day(s)*13+Math.floor(s.hour))%10000,left:6,open:[],bag:{}};
      m.deepest=Math.max(m.deepest,1);
      return {patch,hours:1};
    }
    if(op==='make'&&!r&&Object.hasOwn(recipes,arg)&&Life.daylight(s)){
      const changes={[arg]:1};for(const k of Object.keys(recipes[arg]))changes[k]=-recipes[arg][k];
      patch.inventory=Life.stock(s.inventory,changes);
      if(patch.inventory)return {patch,hours:1};
      return;
    }
    if(!r)return;
    const {cells}=layout(r);
    if(op==='dig'&&r.left&&Life.valid(arg,5)&&!r.open.includes(arg)){
      const key=cells[arg].loot;
      m.run={...r,open:r.open.concat(arg),left:r.left-1,bag:key?Life.stock(r.bag,{[key]:1}):r.bag};
    }else if(op==='down'&&r.left&&r.floor<3&&r.open.some(i=>cells[i].type==='stairs')){
      m.run={...r,floor:r.floor+1,open:[]};m.deepest=Math.max(m.deepest,m.run.floor);
    }else if(op==='return'){
      patch.inventory=Life.stock(s.inventory,r.bag);if(!patch.inventory)return;
      m.fossils+=r.bag.fossil||0;m.run=null;
    }else return;
    return {patch};
  }
  return {goods,restore,act,layout,recipes};
})();
Life.register(Mine);
