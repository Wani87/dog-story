// 里程碑、稱號和收藏頁使用同一組條件。只計累積紀錄，賣掉物品不會取消解鎖。
const Keepsakes=(()=>{
  const made=(s,k)=>!!s.craftBook?.[k];
  const count=s=>Object.keys(Processing.goods).filter(k=>made(s,k)).length;
  const endings=s=>s.fairs?.reduce((n,r)=>n+(r?r.seen===3?2:1:0),0)||0;
  const goals=[
    ['taster','手作新秀','收集 5 款不同加工品',5,count],
    ['artisan','牧場手藝人','完成加工品收藏簿',22,count],
    ['regular','巷口老店','讓六位客人都成為商店熟客',6,s=>s.stallVisits?.filter(n=>n===3).length||0],
    ['banquet','掌勺人','在餐館供應過全部六道固定菜色',6,s=>Kitchen.recipes.filter(r=>s.kitchen?.book[r.id]?.count>0).length],
    ['wings','花間訪客','發現五種蝴蝶',5,s=>Object.keys(s.butterflies||{}).length],
    ['seasons','四季常客','每一季都參加過廣場節慶',4,s=>CONFIG.SEASONS.filter((_,i)=>s.fairs?.[i*2]||s.fairs?.[i*2+1]).length],
    ['fair','廣場的老朋友','參加八場不同節慶',8,Fairs.count],
    ['stories','村莊說書人','收藏全部節慶結局',16,endings],
    ['caves','地底拾光者','帶回四區的深層礦藏',4,s=>Depths.zones.filter(z=>s.depths?.collection[z.prize.key]>0).length],
    ['voyage','逐浪人','收齊海岸圖鑑中的十二種發現',12,s=>Object.keys(Coast.goods).filter(k=>k!=='coast_soup'&&s.coast?.book[k]>0).length],
    ['crossing','山海尋路人','完成一條山海密徑',1,Trails.count],
    ['atlas','星燈守望者','收藏四條山海密徑的故事',4,Trails.count]
  ].map(([key,name,hint,max,value])=>({id:'life_'+key,cat:'牧場生活',name,hint,max,value,have:s=>value(s)>=max}));
  TITLE_DEFS.push(...goals);
  function crafts(missing=false){
    return ({root,s,go})=>{
      const {node,button}=LifeUI;
      const bar=node(root,'div','lf-bar');
      node(bar,'strong','','加工品收藏 · '+count(s)+' / 22');
      button(bar,'craft-filter',missing?'顯示全部':'只看未收集',()=>go(crafts(!missing)));
      node(root,'p','','白天到加工房製作，每份 1 小時。成品售出後紀錄仍會保留。');
      const list=node(root,'div','keepsakes lf-grid two');
      for(const [k,g] of Object.entries(Processing.goods)){
        const owned=made(s,k);
        if(missing&&owned)continue;
        const card=node(list,'div','craft-stamp'+(owned?' collected':''));
        Art.product(card,k);
        node(card,'strong','',(owned?'✓ ':'')+g.name);
        node(card,'small','',Village.itemInfo(g.key).name+' × '+g.n);
      }
      if(!list.childElementCount)node(root,'p','lf-tip','全都收齊了！可以到圖鑑佩戴「牧場手藝人」。');
    };
  }
  function links(d,s){
    const n=goals.filter(g=>g.have(s)).length;
    Meadow.add(d,'h3','牧場生活稱號 · '+n+' / '+goals.length);
    Meadow.link(d,'查看與佩戴稱號',()=>DogUI.dex(()=>{},'title')).classList.add('go-titles');
    for(const [key,label,view] of [
      ['craft','加工品收藏 · '+count(s)+' / 22',crafts()],
      ['fair','四季節慶 · 結局 '+endings(s)+' / 16',FairsUI.calendar],
      ['trails','山海密徑 · 故事 '+Trails.count(s)+' / 4',TrailsUI.index(null)]
    ])Meadow.link(d,label,()=>LifeUI.open('牧場收藏',view)).dataset.book=key;
  }
  return {goals,links,crafts,count,endings};
})();
