const CoastUI=(()=>{
  const {node,button,art,dog}=LifeUI,C=Coast;
  const summary=bag=>Object.entries(bag).map(([k,n])=>C.goods[k].name+' × '+n).join('、')||'空';
  // 圖片載好才換掉原圖或符號。回航、翻頁或關閉後不再動舊畫面。
  const pictures=new Map();
  async function paint(el,key){
    const code='shore_'+key,src=Art.icon(code)||await Art.pic(code);
    if(!src||!el.isConnected)return;
    if(!pictures.has(src)){
      const img=new Image();img.src=src;
      pictures.set(src,img.decode().then(()=>true,()=>{pictures.delete(src);return false}));
    }
    if(!await pictures.get(src)||!el.isConnected)return;
    if(el.tagName==='IMG')el.src=src;
    else el.style.backgroundImage='url("'+src+'")';
    el.classList.add('shore-painted');
  }
  function dock({root,s,save,go}){
    const c=s.coast,night=Game.isNight();
    if(c?.trip)return go(island);
    const bar=node(root,'div','lf-bar');
    node(bar,'strong','',Game.clockText()+' · '+(night?'已入夜':C.tide(s)?'退潮中':'漲潮中'));
    if(c)button(bar,'cs-book','海岸圖鑑 '+Object.keys(c.book).length+' / '+(Object.keys(C.goods).length-1),()=>go(book));
    const grid=node(root,'div','lf-split'),left=node(grid,'div','lf-stack'),side=node(grid,'div','lf-stack');
    const sea=node(left,'div','cs-sea shore-dock'),boat=art(sea,'river_boat','cs-boat');
    boat.alt=c?'碼頭上已修好的藍白小船':'碼頭上船身破損的老船';
    art(sea,'river_stones','cs-stones');
    if(night)sea.classList.add('shore-night');
    paint(sea,night?'night':'dock');paint(boat,c?'boat':'wreck');
    node(left,'small','','退潮時段　06:00–10:00、14:00–18:00\n往返共 1 小時，每趟可探索三處。');
    if(!c){
      node(side,'h3','','修復碼頭老船');
      node(side,'p','','白天巡山可取得木材與礦石。只要修復一次。');
      for(const [key,n] of Object.entries(C.cost)){
        const {held,free}=Requests.stock(s,key);
        node(side,'span','',MATERIALS[key].name+'　可用 '+free+' / '+n+(held?' · 委託預留 '+held:''));
      }
      node(side,'span','','金幣　'+s.gold+' / '+C.fare);
      button(side,'life-primary cs-repair','用以上材料和金幣修船',()=>save(s=>C.act(s,'repair'),dock,'老船已經可以出航了！')).disabled=!C.act(s,'repair');
      return;
    }
    PilotUI.entry(left,s,go);
    TrailsUI.entry(left,s,go,'sea');
    C.routes.forEach((name,i)=>{
      if(i>=2)return IslesUI.route(side,s,save,island,i);
      const b=button(side,'cs-sail',name+' · '+(i?'海帶與海瓜子':'日光貝與海瓜子'),()=>save(s=>C.act(s,'sail',i),island));
      b.disabled=!C.tide(s);b.dataset.route=i;
    });
    if(!C.tide(s))node(side,'small','','請在退潮時出航。');
    node(side,'strong','','碼頭料理 · 1 小時');
    LifeUI.goodsLine(node(side,'small'),{coast_clam:1,coast_kelp:1},s.inventory);
    const cook=button(side,'cs-cook','煮海帶鮮貝湯',()=>save(s=>C.act(s,'cook'),dock,'鮮貝湯已放進背包。'));
    Art.fill(cook,LifeUI.iconTag('coast_soup')+cook.textContent);
    cook.disabled=!C.act(s,'cook');
    LifeUI.goodsLine(node(side,'small'),{coast_mango:1,coast_pineapple:1},s.inventory);
    const juice=button(side,'cs-juice','做島嶼雙果冰沙',()=>save(Isles.mix,dock,'冰沙已放進背包。'));
    Art.fill(juice,LifeUI.iconTag('coast_juice')+juice.textContent);
    juice.disabled=!Isles.mix(s);
  }
  function island(ctx){
    const {root,s,save}=ctx;
    if(s.coast.trip.route>=2)return IslesUI.visit(ctx,dock,summary);
    const r=s.coast.trip,list=C.sites(r),treasure=list.indexOf('coast_pearl');
    node(root,'h3','',C.routes[r.route]+' · 還可探索 '+(3-r.found.length)+' 次');
    const grid=node(root,'div','lf-split'),board=node(grid,'div','lf-grid cs-tide '+(r.route?'pool':'')),side=node(grid,'div','lf-stack');
    board.classList.add('shore-board');
    paint(board,r.route?'reef':'beach');
    list.forEach((key,i)=>{
      const found=r.found.includes(i),it=C.goods[key];
      const b=button(board,'cs-site','',()=>save(s=>C.act(s,'dig',i),island,'挖到了'+it.name+'！'));
      b.dataset.site=i;b.disabled=found||r.found.length>=3;
      const face=node(b,'span','cs-art shore-face');
      face.setAttribute('aria-hidden','true');
      if(found)Art.fill(face,LifeUI.iconTag(key,it.emoji));
      else{
        node(face,'span','',['◎','∿','⋯'][i%3]);
        paint(face,r.route?'pool':'dune');
      }
      node(b,'strong','shore-name',found?it.name:(i+1)+' 號'+(r.route?'潮池':'沙丘'));
    });
    if(s.party.length&&!r.found.includes(treasure)&&r.found.length<3){
      const tip=node(side,'div','lf-tip');dog(tip,'lf-dog');node(tip,'span','','小狗在'+['左','中','右'][treasure%3]+'邊聞到了寶物。');
    }
    LifeUI.goodsLine(node(side,'strong','','隨身網袋 · '),C.bag(r));
    node(side,'p','','返航後才放入背包。關閉可保留探索進度，下次從碼頭接續。');
    button(side,'life-primary cs-home','帶著收穫返家',()=>save(s=>C.act(s,'home'),dock,'已回莊園 · '+summary(C.bag(r))));
  }
  function book({root,s,go}){
    const box=node(root,'div','lf-stack');
    node(box,'h3','','海岸圖鑑 · 累計帶回');
    for(const [key,it] of Object.entries(C.goods)){
      if(key==='coast_soup')continue;
      const n=s.coast.book[key]||0;
      const source=it.route?C.routes[it.route]:key==='coast_shell'?C.routes[0]:key==='coast_kelp'?C.routes[1]:'海灘與潮間帶';
      Art.fill(node(box,'div','lf-info cs-entry'),(n?LifeUI.iconTag(key,it.emoji)+' '+it.name+' × '+n:'尚未發現')+'　·　'+source);
    }
    button(box,'cs-back','回碼頭',()=>go(dock));
  }
  return {island,dock,paint,open:()=>LifeUI.open('莊園碼頭',dock)};
})();
