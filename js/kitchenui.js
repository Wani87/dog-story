// 村莊餐館。手作只回傳三步結果，時間、品質和收款在此統一結算。
const KitchenUI = (() => {
  const {sheet,add}=Meadow;
  const sources={
    crop_tomato:'在農田種植番茄', crop_corn:'在農田種植玉米，也能磨成飼糧',
    crop_pumpkin:'在農田種植南瓜', fish_carp_s:'到溪邊釣小鯽魚',
    ranch_hen:'照顧母雞後從收成籃領取', ranch_cow:'照顧乳牛後從收成籃領取',
    ranch_duck:'照顧鴨子後從收成籃領取'
  };
  const savedFilters=new WeakMap();
  let session=null,serial=0;
  const hasPlay=()=>typeof KitchenPlay!=='undefined' && typeof KitchenPlay.mount==='function';
  // 更新途中若仍載入舊版六道菜規則，保留原菜單和收據操作。
  const hasBistro=()=>typeof Bistro!=='undefined' && typeof Kitchen.recipe==='function';
  const grades=typeof Kitchen.materials==='function';
  function cancel(){session?.abort()}

  function open(onBedtime){
    if(session||Busy.is()||!UI.inVillage||World.area!=='village'||!Kitchen.hours(Game.s)||document.querySelector('#meadow[open]'))return;
    const s=Game.s,day=Wild.dayKey(s),d=sheet('村莊餐館');
    d.classList.add('life-kitchen');
    const dishes=Art.needDishes?.();
    const body=add(d,'div','',null,'lk-body'),x=d.querySelector('header button');
    let order=null,dispose=null,saving=false,bedtime=false;
    const here=()=>Game.s===s && Wild.dayKey(s)===day && UI.inVillage && World.area==='village';
    const active=()=>session===current && d.open && d.isConnected && here();
    const current=session={abort:()=>{
      bedtime=false;
      stopPlay();
      if(d.open)d.close();
    }};
    function stopPlay(){
      order=null;
      const clean=dispose;
      dispose=null;
      clean?.();
    }
    function close(){
      if(saving)return;
      stopPlay();
      d.close();
    }
    x.onclick=close;
    d.addEventListener('cancel',e=>{e.preventDefault();close()});
    d.addEventListener('close',()=>{
      stopPlay();
      if(session!==current)return;
      session=null;
      if(bedtime && here() && s.hour===CONFIG.DAY_END)onBedtime();
    },{once:true});
    function page(title){
      stopPlay();
      d.setAttribute('aria-label',title);
      d.querySelector('header strong').textContent=title;
      body.replaceChildren();
      d.scrollTop=body.scrollTop=0;
    }
    function button(box,id,label,run,cls=''){
      const b=add(box,'button',label,()=>{
        if(active() && !saving && b.isConnected && !b.disabled)run();
      },cls);
      b.id='lk-'+id;
      return b;
    }
    function remaining(){
      return Game.clockText()+' · 距就寢 '+(CONFIG.DAY_END-s.hour)+' 小時 · 還可出餐 '+
        Math.min(CONFIG.DAY_END-s.hour,Kitchen.limit-Kitchen.today(s).length)+' 份';
    }
    function ingredients(box,r,premium){
      const list=add(box,'ul','',null,'lk-ingredients');
      for(const [key,n] of Object.entries(grades?Kitchen.materials(r.id,premium):r.items)){
        const it=Village.itemInfo(key),{free:have,held}=Requests.stock(s,key);
        const row=add(list,'li','',null,have<n?'lk-short':'');
        const label=it.name+(held?' 可用 ':' ')+have+'／'+n;
        if(key.startsWith('crop_')){
          const caption=add(row,'span',label);
          Art.kitchenCrop?.(caption,it.code);
        }else add(row,'span','[['+it.code+'|'+it.emoji+']] '+label);
        if(held)add(row,'small','委託預留 '+held,null,'reserve-count');
        if(have<n||key==='crop_corn')add(row,'small',' · '+(sources[key]||it.from||'從背包取用'));
      }
    }
    // 開餐館後可以立即選菜。圖片晚到只填入當頁，不重畫菜單或改變交易狀態。
    function heading(box,r,title=r.title){
      const code=r.dishArt||'dish_'+r.id;
      if(!dishes||!code){
        add(box,'h3',title);
        return box;
      }
      const row=add(box,'div','',null,r.mix?'lk-plating lk-mix':'lk-plating');
      const img=add(row,'img','',null,'lk-dish');
      img.alt='';
      img.onerror=()=>img.remove();
      dishes.then(ok=>{
        if(!img.isConnected||!active())return;
        const src=ok&&Art.icon(code);
        if(src)img.src=src;
        else img.remove();
      });
      const caption=add(row,'div');
      add(caption,'h3',title);
      return caption;
    }
    function card(box,r,premium){
      const q=Kitchen.quote(s,r.id,premium);
      const row=add(box,'article','',null,'lk-recipe');
      const caption=heading(row,r);
      if(r.special)add(caption,'small',r.guest!=null?Bistro.guests[r.guest].name+'的熟客餐':r.season==null?'果園料理':CONFIG.SEASONS[r.season]+'季限定');
      if(q.bonus)add(caption,'strong','今日招牌 ＋5',null,'lk-special');
      ingredients(row,r,premium);
      add(row,'p','直接賣 '+q.base+' · 普通 '+q.normal+' · 拿手 '+q.perfect,null,'lk-prices');
      return row;
    }
    function menu(msg=''){
      page('村莊餐館');
      if(msg)add(body,'p',msg,null,'lk-message').setAttribute('role','status');
      add(body,'strong',remaining(),null,'lk-time');
      button(body,'book','食譜簿',book);
      if(grades && hasBistro() && typeof BistroUI!=='undefined' && Bistro.baseKey)BistroUI.entry({s,add,button,body,page,menu,choose,heading});
      add(body,'p','每份 1 小時，每晚最多 2 份，同一道限做一次。'+(grades?'蛋奶可在確認餐點時選等級。':''));
      add(body,'small','食材為可用／需要，不含委託預留。收款以金幣計，已含招牌加價。');
      const list=add(body,'div','',null,'lk-menu');
      const [guests,a,b]=Kitchen.banquet?.(s)||[];
      if(guests)add(list,'p',guests+' · 聚餐 '+[a,b].map(id=>(Kitchen.today(s).includes(id)?'✓ ':'')+Kitchen.recipe(id).title).join(' ＋ '));
      for(const r of [...Kitchen.recipes,...(Kitchen.specials||[]).filter(x=>x.season==null||x.season===Wild.season(s))]){
        const premium=grades?Kitchen.suggest(s,r):[];
        const row=card(list,r,premium),reason=Kitchen.check(s,r.id,premium);
        const b=button(row,r.id,premium.length?'選用優質品':'選這道',()=>choose(r,premium),'lk-primary');
        b.dataset.recipe=r.id;b.disabled=!!reason;
        b.setAttribute('aria-label','選擇'+r.title+(premium.length?'，使用優質品':''));
        if(reason){
          const why=add(row,'p',reason,null,'lk-reason');
          why.id=b.id+'-why';
          b.before(why);
          b.setAttribute('aria-describedby',why.id);
        }
      }
    }
    function book(){
      page('食譜簿');
      const list=add(body,'div','',null,'lk-book');
      const done=Kitchen.recipes.filter(r=>s.kitchen?.book[r.id]).length;
      add(list,'h3',Kitchen.stamp(s)?'已點亮紀念章 · 六味小館':'六味小館 · 已做過 '+done+'／6 道');
      const tools=add(list,'div','',null,'recipe-tools'),rows=[];
      const search=add(tools,'input','',null,'farm-find');
      search.type='search';search.placeholder='搜尋菜名或食材';search.setAttribute('aria-label',search.placeholder);
      function filter(label){
        const l=add(tools,'label',label),input=document.createElement('input');
        input.type='checkbox';input.onchange=refresh;l.prepend(input);return input;
      }
      const fav=filter('只看收藏'),ready=filter('可製作'),status=add(list,'small');
      const stars=()=>Array.isArray(s.recipeStars)?s.recipeStars:[];
      [search.value,fav.checked,ready.checked]=savedFilters.get(s)||['',false,false];
      function refresh(){
        savedFilters.set(s,[search.value,fav.checked,ready.checked]);
        let n=0;
        for(const {row,id,text,star,reason} of rows){
          const marked=stars().includes(id);
          star.textContent=marked?'★ 已收藏':'☆ 收藏';
          star.setAttribute('aria-pressed',String(marked));
          row.hidden=(fav.checked&&!marked)||(ready.checked&&!!reason)||!text.includes(search.value.trim());
          if(!row.hidden)n++;
        }
        status.textContent=n?'符合 '+n+' 道':'沒有符合的食譜，請調整搜尋或篩選。';
      }
      search.oninput=refresh;
      const custom=Object.keys(s.kitchen?.book||{}).filter(id=>id.startsWith('mix:')).map(id=>Kitchen.recipe(id)).filter(Boolean);
      for(const r of [...Kitchen.recipes,...(Kitchen.specials||[]),...custom]){
        const id=r.id,row=add(list,'article','',null,'lk-recipe'),entry=s.kitchen?.book[id];
        const caption=heading(row,r),premium=Kitchen.suggest(s,r),reason=Kitchen.check(s,id,premium);
        add(caption,'p',Kitchen.unlocked(s,id)?'累計 '+(entry?.count||0)+' 份 · 拿手 '+(entry?.perfect||0)+' 次':'完成一道家常菜後解鎖');
        if(entry?.best!=null)add(caption,'small','手動最佳 '+entry.best+'/3');
        if(r.special)add(caption,'small',r.guest!=null?Bistro.guests[r.guest].name+'熟客餐':r.season==null?'果園料理':CONFIG.SEASONS[r.season]+'季限定');
        const materials=Object.entries(Kitchen.materials(id,premium)).map(([k,n])=>Village.itemInfo(k).name+' ×'+n).join('、');
        add(row,'p',materials);
        const star=button(row,'star-'+id,'收藏',async()=>{
          saving=true;
          try{
            const result=await Game.commit(state=>{
              if(state!==s)return;
              const old=s.recipeStars;
              s.recipeStars=stars().includes(id)?stars().filter(x=>x!==id):[...stars(),id];
              return ()=>{if(old===undefined)delete s.recipeStars;else s.recipeStars=old};
            });
            refresh();
            if(result!=='ok')status.textContent='未能儲存，已保留原收藏。';
          }finally{saving=false}
        });
        if(reason)add(row,'small',reason);
        else button(row,'make-'+id,premium.length?'選用優質品':'選這道',()=>choose(r,premium),'lk-primary');
        rows.push({id,row,star,reason,text:r.title+' '+materials});
      }
      refresh();
      button(body,'back','回菜單',()=>menu());
    }
    function choose(r,premium=[]){Daybook.remember('meal',r.id);
      page('確認餐點');
      const row=card(body,r,premium),q=Kitchen.quote(s,r.id,premium);
      if(grades)for(const key of Object.keys(r.items)){
        const plus=Kitchen.premiumKey(key);
        if(!plus||!s.inventory[plus]||!s.inventory[key])continue;
        const high=premium.includes(plus),alt=high?key:plus;
        const swap=button(row,'swap-'+key,'換用'+(high?'一般':'')+Village.itemInfo(alt).name,()=>{
          choose(r,high?premium.filter(k=>k!==plus):[...premium,plus]);
          document.getElementById(swap.id)?.focus({preventScroll:true});
        },'lk-swap');
      }
      const notes=add(row,'div','',null,'lk-notes');
      if(premium.length)add(notes,'strong','本次使用'+premium.map(k=>Village.itemInfo(k).name).join('、')+'，已按優質品計價。',null,'lk-grade');
      add(notes,'p',remaining()+'。出餐花 1 小時。');
      add(notes,'p','親手做共三步，命中兩步就是拿手菜。輕鬆做固定為普通。');
      if(s.hour===CONFIG.DAY_END-1){
        add(notes,'p','這是今晚最後一餐，收款後就要回家睡覺。');
        if(Contest.canEnter(s))add(notes,'p','今晚的小狗大賽還沒參加。想參賽，請先去比賽舞台。',null,'lk-reason');
      }
      if(!hasPlay())add(notes,'p','親手料理暫未開放，今晚可以輕鬆做。',null,'lk-reason');
      const actions=add(row,'div','',null,'lk-actions');
      button(actions,'manual','親手做',()=>start(r,true,premium),'lk-primary').disabled=!hasPlay();
      button(actions,'easy','輕鬆做 · '+q.normal+' 金幣',()=>start(r,false,premium));
      button(actions,'back','回菜單',()=>menu());
    }
    function start(r,manual,premium){
      const reason=Kitchen.check(s,r.id,premium);
      if(reason)return menu(reason);
      const ticket={token:'meal-'+(++serial),hour:s.hour,r,manual,premium};
      if(!manual){
        order=ticket;
        return finish(ticket,{token:ticket.token,status:'done',hits:[false,false,false]});
      }
      if(!hasPlay())return choose(r,premium);
      page(r.title);
      order=ticket;
      const root=add(body,'div','',null,'lk-play');
      const model={token:ticket.token,recipeId:r.id,items:grades?Kitchen.materials(r.id,premium):r.items,title:r.title,steps:['cut','heat',r.last],dogId:s.party[0]||null};
      try{
        const clean=KitchenPlay.mount(root,model,result=>finish(ticket,result));
        // mount 也可能在回傳清理函式前同步取消。
        if(order===ticket)dispose=clean;
        else clean?.();
      }catch(e){
        if(order===ticket)menu('料理檯暫時無法使用，尚未扣除食材。');
      }
    }
    async function finish(ticket,result){
      if(order!==ticket || saving || result?.token!==ticket.token)return;
      stopPlay();
      if(!active())return current.abort();
      if(result.status==='cancel')return menu('已取消，食材和時間都保留了。');
      const hits=result.hits;
      if(result.status!=='done'||!Array.isArray(hits)||hits.length!==3||
         ![0,1,2].every(i=>typeof hits[i]==='boolean'))return menu('料理結果不完整，請重新開火。');
      const perfect=ticket.manual && hits.filter(Boolean).length>=2;
      const {r,hour,premium}=ticket;
      if(s.hour!==hour)return menu('時間已變動，請重新選菜。');
      const reason=Kitchen.check(s,r.id,premium);
      if(reason)return menu(reason);
      const first=!s.kitchen || !Object.keys(s.kitchen.book).length;
      const q=Kitchen.quote(s,r.id,premium),paid=perfect?q.perfect:q.normal;
      saving=true;body.inert=true;x.disabled=true;
      const status=await Game.commit(state=>{
        if(state!==s||!active()||s.hour!==hour)return null;
        const next=Kitchen.plan(s,r.id,perfect,premium,ticket.manual?hits.filter(Boolean).length:undefined);
        if(!next||next.gold-s.gold!==paid)return null;
        const {gold,inventory,kitchen,journal,regulars}=s;
        const undo=()=>{
          Object.assign(s,{gold,hour,inventory});
          if(kitchen)s.kitchen=kitchen;else delete s.kitchen;
          if(journal)s.journal=journal;else delete s.journal;
          if(regulars)s.regulars=regulars;else delete s.regulars;
        };
        try{
          if(typeof Books!=='undefined')Books.mark(s,'餐館');
          Object.assign(s,next);
          if(journal)s.journal={...journal};
          Game.record('sales',paid);
          return undo;
        }catch(e){undo();throw e}
      });
      saving=false;body.inert=false;x.disabled=false;
      if(!active())return;
      if(status!=='ok')return menu(status==='busy'?'上一筆還在寫入，請稍後再試。':'沒能存檔，食材、金幣和時間都已還原。');
      bedtime=s.hour===CONFIG.DAY_END;
      page('出餐收據');
      const receipt=add(body,'section','',null,'lk-receipt');
      receipt.setAttribute('role','status');
      const caption=heading(receipt,r,r.title+' · '+(perfect?'拿手菜':'普通'));
      add(caption,'strong','收款 '+paid+' 金幣',null,'lk-total');
      if(premium.length)add(receipt,'p','用料 · '+premium.map(k=>Village.itemInfo(k).name+' × 1').join('、'));
      add(receipt,'p','原料可賣 '+q.base+' 金幣，這份多賺 '+(paid-q.base)+' 金幣。'+(q.bonus?'含招牌加價 5 金幣。':''));
      add(receipt,'p','「'+r.comments[Number(perfect)]+'」');
      if(hasBistro() && s.regulars){
        const g=Bistro.guest(s),n=s.regulars[Bistro.guests.indexOf(g)];
        if(Bistro.likes(g,r))add(receipt,'p',g.name+' · '+(n>=3?'熟客 「'+g.line+'」':'來訪 '+n+' / 3'));
      }
      if(ticket.manual&&s.kitchen.book[r.id].best!=null)add(receipt,'p','完成 '+hits.filter(Boolean).length+'/3 · 個人最佳 '+s.kitchen.book[r.id].best+'/3');
      if(Kitchen.banquet?.(s).slice(1).every(id=>Kitchen.today(s).includes(id)))add(receipt,'strong','聚餐完成 · '+Kitchen.banquet(s)[0]+'一起留下了晚餐紀念。');
      if(first)add(receipt,'p','已解鎖三道畜產菜，現在可以用蛋奶做菜了。');
      add(receipt,'p',remaining());
      const actions=add(receipt,'div','',null,'lk-actions');
      if(!bedtime)button(actions,'menu','回菜單',()=>menu(),'lk-primary');
      button(actions,'close',bedtime?'回家睡覺':'離開餐館',close);
    }
    menu();
  }
  return {open,cancel};
})();
