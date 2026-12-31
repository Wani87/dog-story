// 在花圃長成前先檢查今晚的蜜源，採收與改換來源是兩件事。
const Hive=(()=>{
  // 既有 0、1 代表普通蜂，2、3 是各自只採一種混色花的特殊蜂群。
  const bees=['田園蜂','田園蜂','桃瓣蜂','星夜蜂'];
  const flowers=['雛菊','堇菜','粉紅雛菊','紫堇菜'];
  const names=['雛菊蜜','堇花蜜','桃霞花蜜','紫星花蜜'],goods={};
  const key=(i,premium)=>'apiary_'+i+(premium?'_gold':'');
  for(const i of names.keys())for(const premium of [false,true])goods[key(i,premium)]={
    name:(premium?'優質':'')+names[i],code:'garden_'+key(i,premium),emoji:'🍯',premium,price:(premium?64:40)+(i>=2?23:0),
    from:'蜂箱 · '+bees[i]+'採集盛開的'+flowers[i]+(premium?'三晚。':'兩晚。'),use:'做蜂蜜凍、擺攤或交給雜貨商。'
  };
  // 同一款成品沿用原背包代號，收購價高於最貴的優質花蜜（87）。
  goods.honey_jelly={name:'蜂蜜凍',code:'garden_honey_jelly',emoji:'🍮',price:100,from:'在蜂箱旁用一瓶自產蜂蜜做成。',use:'可擺攤或交給雜貨商。'};
  const count=(s,i)=>s.garden?.beds.filter(b=>b?.ready&&(i<2?Math.floor(b.id/3)===i:b.id===(i===2?2:5))).length||0;
  function restore(s){
    const h=s.hive;
    if(h!==undefined&&(!Life.valid(h?.source,names.length-1)||!Life.valid(h.age,3)))throw Error('蜂箱資料有誤');
  }
  function nightly(s){
    const h=s.hive;
    if(h&&h.age<3&&count(s,h.source))++h.age;
  }
  function act(s,op,arg){
    if(!Life.daylight(s))return;
    const h=s.hive;
    if(op==='choose'&&Life.valid(arg,names.length-1)&&(arg<2||count(s,arg))&&arg!==h?.source&&(!h||!h.age||h.age===1&&!count(s,h.source)))
      return {patch:{hive:{source:arg,age:0}}};
    if(op==='take'&&h?.age>=2){
      const inventory=Life.stock(s.inventory,{[key(h.source,h.age===3)]:1});
      if(inventory)return {patch:{inventory,hive:{source:h.source,age:0}}};
    }
    if(op==='jelly'&&Object.hasOwn(goods,arg)&&arg!=='honey_jelly'){
      const inventory=Life.stock(s.inventory,{[arg]:-1,honey_jelly:1});
      if(inventory)return {patch:{inventory},hours:1};
    }
  }
  return {names,bees,flowers,goods,count,key,restore,nightly,act};
})();
Life.register(Hive);
