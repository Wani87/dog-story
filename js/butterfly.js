// 季節索引沿用 Wild。三種常見蝶可直接尋找，兩種訪花蝶需要成熟的混色花。
const Butterfly=(()=>{
  const kinds=[
    {id:'lemon',name:'檸光粉蝶',seasons:[0,1,2,3],from:6,to:18,color:'黃',hint:'草尖閃著金光'},
    {id:'sky',name:'晴空小灰蝶',seasons:[0,1,3],from:6,to:14,color:'粉紅',hint:'葉間透出一點藍'},
    {id:'dusk',name:'晚霞鳳蝶',seasons:[0,1,2],from:12,to:18,color:'紫',hint:'草叢掠過紅色長尾'}
  ];
  const special=[
    {id:'dawn',name:'晨露絹蝶',seasons:[0,1,2,3],from:6,to:12,color:'粉紅',hint:'粉紅雛菊盛開時，清晨尋找珍珠斑。'},
    {id:'plum',name:'紫星鳳蝶',seasons:[0,1,2,3],from:12,to:18,color:'紫',hint:'午後在盛開的紫堇菜旁找金色星紋。'}
  ];
  const catalog=kinds.concat(special);
  function visitor(s){
    if(typeof Garden==='undefined'||!Life.daylight(s))return;
    const colors=Garden.colors(s);
    return special.find(k=>s.hour>=k.from&&s.hour<k.to&&colors.includes(k.color));
  }
  function restore(s){
    if(!Object.hasOwn(s,'butterflies'))return;
    const book={};
    for(const {id} of catalog){
      const r=s.butterflies?.[id],f=r?.first;
      if(!Life.valid(r?.caught)||!r.caught||!Life.valid(r.released,r.caught)||
         !Life.dateOK(f)||Life.day(f)>Life.day(s)||!Number.isFinite(f.hour)||!Life.daylight(f))continue;
      const {year,month,day,hour}=f;
      book[id]={first:{year,month,day,hour},caught:r.caught,released:r.released};
    }
    s.butterflies=book;
  }
  function patches(s){
    if(!Life.daylight(s))return [];
    const active=kinds.filter(k=>k.seasons.includes(Wild.season(s))&&s.hour>=k.from&&s.hour<k.to);
    const list=Array.from({length:3},(_,i)=>active[(i+Life.day(s)+Math.floor(s.hour))%active.length]);
    if(typeof Garden!=='undefined'){
      const colors=Garden.colors(s),preferred=active.filter(k=>colors.includes(k.color));
      const mixed=preferred.filter(k=>k.color==='粉紅'||k.color==='紫');
      const lure=mixed.length?mixed:preferred;
      if(lure.length){
        const pick=lure[Life.day(s)%lure.length];
        if(active.length===3)list[list.indexOf(pick)]=list[2];
        list[2]=pick;
      }
    }
    return list;
  }
  function catchAt(s,slot,id){
    const match=slot===3?visitor(s):Life.valid(slot,2)&&patches(s)[slot];
    if(!match||match.id!==id)return;
    const {year,month,day,hour}=s;
    const old=s.butterflies?.[id]||{first:{year,month,day,hour},caught:0,released:0};
    if(old.caught>=1000000)return;
    return {patch:{butterflies:{...s.butterflies,[id]:{...old,caught:old.caught+1}}},hours:1,log:['butterflies',1]};
  }
  function release(s,id){
    const old=s.butterflies?.[id];
    if(!catalog.some(k=>k.id===id)||!old||old.released>=old.caught)return;
    return {patch:{butterflies:{...s.butterflies,[id]:{...old,released:old.released+1}}}};
  }
  return {restore,kinds,catalog,visitor,patches,catchAt,release};
})();
