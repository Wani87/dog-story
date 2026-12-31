// 製作成品先進背包，佩戴換下時才歸還。每隻犬一件，不佔隨行名額。
const Finery=(()=>{
  const recipes={
    wear_bow:{name:'羊毛蝴蝶結',cost:{ranch_sheep:2},price:88,emoji:'🎀',code:'garden_wear_bow'},
    wear_bloom:{name:'花冠',cost:{wreath:1},price:68,emoji:'🌸',code:'garden_wear_bloom'},
    wear_star:{name:'森林星章',cost:{pin:1},price:145,emoji:'🏅',code:'garden_wear_star'},
    wear_crystal:{name:'水晶耳扣',cost:{cut_crystal:2},price:78,emoji:'💎',code:'garden_wear_crystal'}
  };
  const goods={};
  for(const [key,r] of Object.entries(recipes)){
    goods[key]={name:r.name,emoji:r.emoji,price:r.price,code:r.code,from:'花圃或小狗圖鑑的犬飾工坊。',use:'可佩戴、換下或出售。'};
  }
  function restore(s){
    if(s.dogWear===undefined)return;
    const w=s.dogWear;
    if(!w||Array.isArray(w)||typeof w!=='object')throw Error('犬飾資料有誤');
    for(const [id,key] of Object.entries(w)){
      if(!s.dogs.some(d=>d.id===id)&&!s.strayDogs?.some(d=>d.id===id)||typeof key!=='string'||!Object.hasOwn(goods,key))
        throw Error('犬飾或夥伴資料有誤');
    }
  }
  function act(s,op,key,id){
    const r=Object.hasOwn(recipes,key)&&recipes[key];
    if(op==='craft'&&r&&Life.daylight(s)){
      const changes={[key]:1};
      for(const [item,n] of Object.entries(r.cost))changes[item]=-n;
      const inventory=Life.stock(s.inventory,changes);
      if(inventory)return {patch:{inventory},hours:1};
    }
    if(op!=='wear'||!s.dogs.some(d=>d.id===id)||(!r&&key!==null))return;
    const dogWear={...s.dogWear},old=dogWear[id],delta={};
    if((old||null)===key)return;
    if(old)delta[old]=1;
    if(r){dogWear[id]=key;delta[key]=-1}else delete dogWear[id];
    const inventory=Life.stock(s.inventory,delta);
    if(inventory)return {patch:{dogWear,inventory}};
  }
  return {recipes,goods,restore,act};
})();
Life.register(Finery);
