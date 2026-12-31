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

// 新紀錄與對應交易同時落盤。沒有日期的舊紀錄只用來排除已知品項。
const FarmLog=(()=>{
  const labels={
    made:'加工份數',sold:'商店成交',shopGold:'商店收入',regular:'新熟客',dish:'新料理',
    fine:'優質初收',ore:'新礦藏',island:'海島發現',path:'密徑完成',ending:'新節慶結局',
    title:'生活稱號',herder:'首度放牧',pair:'初次合作'
  };
  const remarks={
    made:'加工房飄來好香的味道。我坐在門外，等你說可以進去！',
    sold:'今天的客人帶著牧場的好味道回家了，我也有幫忙搖尾巴。',
    regular:'這位客人的腳步聲我認得，以後可以跑去門口迎接了！',
    dish:'新菜上桌了！下次我來替你看火，好不好？',
    fine:'今天的收成特別好，我陪你把籃子提回去吧。',
    ore:'礦石在腳邊一閃一閃，我還以為是星星掉下來了。',
    island:'你從島上帶回來的東西，聞起來有風和海水的味道。',
    path:'原來石燈和潮水指著同一條路！回家後，我還想再看一眼海。',
    ending:'散場後我又繞了廣場一圈，燈光好像還在呢。',
    title:'新稱號真適合你。今天我也要走得神氣一點！',
    herder:'新牧犬第一次領隊出門！回來時我們一起數了數，大家都在。',
    pair:'今天多了一對好搭檔。聽見一聲汪，另一個就知道往哪邊跑。'
  };
  const firstKeys=()=>[...Object.keys(Ranch.goods).filter(k=>Ranch.goods[k].premium),
    ...Object.keys(Hive.goods).filter(k=>Hive.goods[k].premium), 'amber','fossil','coal','copper'];
  const current=s=>s.farmLog?.date===Wild.dayKey(s)?s.farmLog.events:[];
  function restore(s){
    const old=s.farmLog,keys=firstKeys();
    const stock=keys.filter(k=>old?.seen?.[k]===true||s.inventory[k]>0||
      s.stall?.slots?.some(x=>x?.key===k)||s.stall?.receipt?.some(x=>x.key===k)||k==='fossil'&&s.mine?.fossils>0);
    const events=old?.date===Wild.dayKey(s)&&Array.isArray(old.events)?old.events.filter(e=>
      e&&Object.hasOwn(remarks,e.kind)&&typeof e.text==='string'&&e.text.length<=140&&
      Number.isSafeInteger(e.n)&&e.n>0&&Number.isSafeInteger(e.amount)&&e.amount>=0
    ).slice(0,96):[];
    if(stock.length||events.length)s.farmLog={seen:Object.fromEntries(stock.map(k=>[k,true])),date:Wild.dayKey(s),events};
    else delete s.farmLog;
  }
  function note(s,kind,text,n=1,amount=0,key){
    const seen=s.farmLog?.seen||{};
    if(key&&seen[key])return;
    s.farmLog={date:Wild.dayKey(s),seen:key?{...seen,[key]:true}:seen,
      events:current(s).concat({kind,text,n,amount}).slice(-96)};
  }
  function capture(s){
    // 交易只需比較有意義的欄位。畜舍領取和放牧會原地修改背包及訓練次數。
    const {stall,stallVisits,kitchen,coast,depths,trails,fairs,craftBook,mine}=s;
    const date=Wild.dayKey(s),inventory={...s.inventory},training={...s.ranch?.training};
    const pending=Keepsakes.goals.filter(g=>!g.have(s));
    return ()=>{
      if(Wild.dayKey(s)!==date)return;
      const remember=(id,kind)=>{
        if(!id||s.outings?.[id]?.[kind])return;
        s.outings={...s.outings,[id]:{...s.outings?.[id],[kind]:[s.year,s.month,s.day]}};
      };
      for(const id of s.party||[]){
        if(coast?.trip&&!s.coast?.trip)remember(id,'首次出海');
        if((mine?.run&&!s.mine?.run)||(depths?.run&&!s.depths?.run))remember(id,'首次採礦');
      }
      for(const [id,n] of Object.entries(s.ranch?.training||{}))if(n>0&&!training[id])remember(id,'首次放牧');
      const qty=k=>(s.inventory[k]||0)-(inventory[k]||0);
      if(s.craftBook!==craftBook)for(const [k,g] of Object.entries(Processing.goods)){
        if(qty(k)>0)note(s,'made','加工完成 · '+g.name+' × '+qty(k),qty(k));
      }
      if(!stall?.closed&&s.stall?.closed){
        for(const x of s.stall.receipt)if(x.sold)
          note(s,'sold','農莊商店 · '+Village.itemInfo(x.key).name+' 成交 '+x.amount+' 金幣',1,x.amount);
        s.stallVisits?.forEach((n,i)=>{
          if(n===3&&stallVisits?.[i]!==3)note(s,'regular',NPCS[Stall.tastes[i][0]].name+'成為商店熟客');
        });
      }
      if(kitchen!==s.kitchen)for(const k of Kitchen.today(s)){
        if(!kitchen?.book?.[k]&&s.kitchen?.book[k]?.count===1)
          note(s,'dish',(k.startsWith('mix:')?'新研發 · ':'第一次上菜 · ')+Kitchen.recipe(k).title);
      }
      for(const k of firstKeys()){
        if(qty(k)<=0||inventory[k]||s.stall!==stall)continue;
        const good=Ranch.goods[k]||Hive.goods[k];
        if(good)note(s,'fine','首次收取 · '+good.name,1,0,k);
        else if((mine?.run&&!s.mine?.run)||(depths?.run&&!s.depths?.run))
          note(s,'ore','礦洞新發現 · '+Mine.goods[k].name,1,0,k);
      }
      if(depths!==s.depths)for(const k of Object.keys(s.depths?.collection||{})){
        if(s.depths.collection[k]&&!depths?.collection[k])note(s,'ore','深層新發現 · '+Depths.goods[k].name);
      }
      if(coast!==s.coast)for(const k of Object.keys(s.coast?.book||{})){
        if(s.coast.book[k]&&!coast?.book[k])note(s,'island','海島新發現 · '+Coast.goods[k].name);
      }
      if(trails!==s.trails)s.trails?.forEach((v,i)=>{
        if(v===3&&trails?.[i]!==3)note(s,'path','首次完成密徑 · '+Trails.routes[i].title);
      });
      if(fairs!==s.fairs)s.fairs?.forEach((v,i)=>{
        if(v&&!(fairs?.[i]?.seen&(1<<v.choice)))note(s,'ending','新結局 · '+Fairs.events[i].name+'「'+Fairs.events[i].choices[v.choice]+'」');
      });
      for(const [id,n] of Object.entries(s.ranch?.training||{}))if(n===1&&!training[id]&&DOG_BY_ID[id])
        note(s,'herder',DOG_BY_ID[id].name+'第一次擔任牧犬');
      for(const g of pending)if(g.have(s))note(s,'title','獲得生活稱號「'+g.name+'」');
    };
  }
  function metrics(s){
    const m={};
    for(const e of current(s)){
      m[e.kind]=(m[e.kind]||0)+e.n;
      if(e.amount)m.shopGold=(m.shopGold||0)+e.amount;
    }
    return m;
  }
  return {labels,remarks,restore,capture,current,note,metrics};
})();

