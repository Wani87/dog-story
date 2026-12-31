// 食材等級及選取順序不改變配方代號。
const Bistro=(()=>{
  const guests=[
    {name:'農婦奶奶',want:'蔬果',types:['crop_','coast_mango','coast_pineapple'],line:'這香氣，像清早剛採下的那一籃。'},
    {name:'老釣客伯伯',want:'魚或海鮮',types:['fish_','coast_clam','coast_kelp'],line:'吃完這碗，我又想去看看潮水了。'},
    {name:'愛狗小男孩',want:'雞蛋、鴨蛋或鮮奶',types:['ranch_'],line:'我把喜歡的味道畫在筆記本上了！'}
  ];
  const guest=s=>guests[((s.year-1)*CONFIG.MONTHS_PER_YEAR*CONFIG.DAYS_PER_MONTH+(s.month-1)*CONFIG.DAYS_PER_MONTH+s.day-1)%guests.length];
  const likes=(g,r)=>Object.keys(r.items).some(k=>g.types.some(t=>k.startsWith(t)));
  const available=s=>Kitchen.recipes.slice(0,3).some(r=>s.kitchen?.book[r.id]?.count);
  function baseKey(k){
    if(typeof k!=='string'||!k.endsWith('_plus'))return k;
    const base=k.slice(0,-5);
    return Kitchen.premiumKey?.(base)===k?base:k;
  }
  function edible(k){
    k=baseKey(k);
    return typeof k==='string'&&(/^(crop_|fish_)/.test(k)||['ranch_hen','ranch_duck','ranch_cow','apiary_0','apiary_1',
      'apiary_2','apiary_3','coast_clam','coast_kelp','coast_mango','coast_pineapple'].includes(k))&&Village.sellPrice(k,'merchant')>0;
  }
  function combine(a,b){
    a=baseKey(a);b=baseKey(b);
    if(a===b||!edible(a)||!edible(b))return;
    const old=Kitchen.recipes.find(r=>r.items[a]===1&&r.items[b]===1);
    if(old)return old;
    const keys=[a,b].sort(),sweet=keys.some(k=>/^apiary_|^coast_(mango|pineapple)$/.test(k));
    const fry=!sweet&&keys.some(k=>/^ranch_(hen|duck)$/.test(k));
    return {id:'mix:'+keys.join(':'),title:keys.map(k=>Village.itemInfo(k).name).join('＋')+(sweet?'小點':fry?'煎餅':'燉盅'),
      items:{[keys[0]]:1,[keys[1]]:1},last:fry?'flip':'serve',mix:true,
      dishArt:sweet?'dish_mix_sweet':fry?'dish_mix_fry':'dish_mix_stew',
      comments:['這個搭配真新鮮，下回也想試試。','兩種滋味剛好合在一起了！']};
  }
  function resolve(id){
    if(typeof id!=='string'||!id.startsWith('mix:'))return;
    const [,a,b]=id.split(':'),r=combine(a,b);
    return r?.id===id?r:undefined;
  }
  function record(s,r){
    const g=guest(s),i=guests.indexOf(g);
    const visits=(s.regulars||[0,0,0]).slice();
    // 舊檔同晚的第一份菜可能尚無熟客紀錄，不能把它當成已記過來訪。
    if(likes(g,r)&&(!s.regulars||!Kitchen.today(s).some(id=>likes(g,Kitchen.recipe(id)))))visits[i]++;
    return visits;
  }
  function restore({regulars:v,kitchen:k}){
    if(v===undefined)return;
    if(!k||!Array.isArray(v)||v.length!==guests.length||
       v.some(n=>!Number.isSafeInteger(n)||n<0)||
       v.reduce((a,b)=>a+b,0)>Object.values(k.book).reduce((a,b)=>a+b.count,0))
      throw Error('熟客紀錄有誤');
  }
  return {guests,guest,likes,available,baseKey,edible,combine,resolve,record,restore};
})();
