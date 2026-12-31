// 進階礦坑只記下出發配置和操作順序。讀檔時重演最多六次敲擊，不能另外塞入礦袋。
const Depths=(()=>{
  const zones=[],goods=Object.create(null);
  function add(zone){
    zones.push(zone);
    const {key,name,code,price}=zone.prize;
    const item={name,emoji:'💎',code,price,from:zone.name+'的礦層。',use:zone.use||'可在農莊商店或雜貨商出售。'};
    goods[key]=item;Life.goods[key]=item;
  }
  const available=s=>s.mine?.deepest===3?Math.min(zones.length,1+(s.depths?.cleared||0)):0;
  function layout(r){
    const z=zones[r.zone],offset=(r.seed+5*r.floor)%6;
    const cells=Array.from({length:6},(_,i)=>{
      const n=(i-offset+6)%6;
      if(r.floor<3&&n<2)return {type:n===((r.seed+r.floor)%2)?'stairs':'rock',label:'裂痕',key:'copper'};
      return {type:'rock',...z.rock(n,r)};
    });
    const chest=(offset+2+(Math.floor(r.seed/2)+r.floor)%4)%6;
    return {cells,chest};
  }
  function step(r,a){
    const z=zones[r.zone],{cells,chest}=layout(r);
    if(!r.left)return false;
    if(a==='down'){
      if(r.floor>=3||!r.open.some(i=>cells[i].type==='stairs'))return false;
      r.floor++;r.open=[];r.finds={};r.streak=null;r.heat=0;r.runes=0;r.flow=false;r.msg='來到第 '+r.floor+' 層。';return true;
    }
    if(a==='cool'&&z.cool&&r.heat>=2){r.heat=0;r.msg='水聲響起，岩面冷卻了。';return true}
    if(!Life.valid(a,5)||r.open.includes(a)||r.heat>=2)return false;
    const cell=cells[a];
    r.open.push(a);r.left--;
    if(cell.type==='stairs'){r.msg='找到樓梯，可以往下走。';return true}
    const loot=z.dig(cell,r);
    // 僅供當層揭曉的圖示。由操作紀錄重演，不寫入存檔，也不把寶箱加送的煤當主產物。
    r.finds[a]=Object.keys(loot)[0];
    if(z.cool)r.heat++;
    if(a===chest)loot.coal=(loot.coal||0)+1;
    r.bag=Life.stock(r.bag,loot);
    r.msg=(a===chest?'寶箱 · ':'')+contents(loot);
    return true;
  }
  const contents=bag=>Object.entries(bag).map(([k,n])=>(goods[k]||Mine.goods[k]).name+' × '+n).join('、')||'空';
  function replay(t){
    if(!t||!Life.valid(t.zone,zones.length-1)||!Life.valid(t.seed,9999)||!Array.isArray(t.actions)||t.actions.length>11)return null;
    const r={zone:t.zone,seed:t.seed,left:6,floor:1,open:[],finds:{},bag:{},heat:0,streak:null,msg:''};
    for(const a of t.actions)if(!step(r,a))return null;
    return r;
  }
  function restore(s){
    const d=s.depths;if(d===undefined)return;
    if(!Life.valid(d?.cleared,zones.length)||!d.collection||Array.isArray(d.collection)||typeof d.collection!=='object'||
       Object.entries(d.collection).some(([k,v])=>!Object.hasOwn(goods,k)||!Life.valid(v,Number.MAX_SAFE_INTEGER))||
       d.run!==null&&(s.mine?.run||!replay(d.run)||d.run.zone>=available(s)))throw Error('進階礦坑行程有誤');
  }
  function act(s,op,arg){
    const d={cleared:0,collection:{},run:null,...s.depths},t=d.run,patch={depths:d};
    if(op==='enter'&&Life.valid(arg,available(s)-1)&&!s.mine?.run&&!t&&Life.daylight(s)){
      d.run={zone:arg,seed:(Life.day(s)*29+Math.floor(s.hour)*7+arg)%10000,actions:[]};
      return {patch,hours:1};
    }
    if(!t)return;
    const r=replay(t);if(!r)return;
    if(op==='step'&&step(r,arg)){
      d.run={...t,actions:t.actions.concat(arg)};return {patch};
    }
    if(op==='home'){
      patch.inventory=Life.stock(s.inventory,r.bag);
      d.collection=Life.stock(d.collection,Object.fromEntries(Object.entries(r.bag).filter(([k])=>goods[k])));
      if(!patch.inventory||!d.collection)return;
      if(r.floor===3)d.cleared=Math.max(d.cleared,r.zone+1);
      d.run=null;return {patch};
    }
  }
  return {zones,goods,add,layout,available,contents,replay,restore,act};
})();
Life.register(Depths);

Depths.add({
  name:'水晶洞窟',theme:'crystal',hint:'連敲兩塊同色晶簇，第二塊會多出一顆水晶。',
  prize:{key:'cut_crystal',name:'稜光水晶',code:'mine_cut_crystal',price:31},use:'可做水晶耳扣或出售。',
  rock(n){return {label:n%2?'紫晶':'藍晶',tone:n%2?'lilac':'ice'}},
  dig(cell,r){
    if(!cell.tone){r.streak=null;return {copper:1}}
    const bonus=r.streak===cell.tone;r.streak=bonus?null:cell.tone;
    return {cut_crystal:bonus?2:1};
  }
});

Depths.add({
  name:'地底湖泊',theme:'lake',hint:'深潭藏有珍珠。先探淺灘引開水流，再挖深潭可得雙珠。',
  prize:{key:'lake_pearl',name:'湖心珍珠',code:'mine_lake_pearl',price:34},
  rock(n){return n%2?{label:'深潭',tone:'pool'}:{label:'淺灘',shallow:true,icon:'river_stones'}},
  dig(cell,r){
    if(cell.tone==='pool'){
      const amount=r.flow?2:1;r.flow=false;return {lake_pearl:amount};
    }
    r.flow=!!cell.shallow;return {copper:1};
  }
});

Depths.add({
  name:'熔岩深層',theme:'lava',cool:true,hint:'敲兩次岩面須引水降溫。趁岩面還熱時敲赤礦，會多出一顆火心石。',
  prize:{key:'ember',name:'火心石',code:'mine_ember',price:34},
  rock(n){return n%2?{label:'赤礦',tone:'fire'}:{label:'黑岩',icon:'deco_rock_c'}},
  dig(cell,r){return cell.tone?{ember:r.heat?2:1}:{coal:1}}
});

Depths.add({
  name:'遠古遺跡',theme:'ruin',hint:'依序敲日、月、星，取出星曆石板。順序不對時會重新起算，換層也會重置。',
  prize:{key:'tablet',name:'星曆石板',code:'mine_tablet',price:105},
  rock(n){return {label:['日','月','星'][n%3],glyph:['☀','☽','★'][n%3]}},
  dig(cell,r){
    const p=r.runes||0;
    r.runes=cell.label==='日月星'[p]?p+1:cell.label==='日'?1:0;
    if(r.runes===3){r.runes=0;return {tablet:1}}
    return {copper:1};
  }
});
