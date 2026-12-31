const StallUI=(()=>{
  const {node,button,dog}=LifeUI;
  const info=k=>Village.itemInfo(k);
  const orderText=s=>Stall.order(s)===0?'蔬果加工品':'畜產加工品';
  function workshop(group){
    return ({root,s,go,save})=>{
      node(root,'div','process-order','現在 '+Game.clockText()+' · 今晚訂單找'+orderText(s));
      node(root,'small','process-note','每份 1 小時。下方顯示原料可用量／需求量，已扣除委託預留。');
      const nav=node(root,'div','lf-grid two process-nav');
      ['蔬果','畜產'].forEach((label,i)=>{
        const b=button(nav,i===group?'life-primary':'',label,()=>go(workshop(i)));
        b.setAttribute('aria-pressed',String(i===group));
      });
      const list=node(root,'div','lf-grid two');
      const recipes=Object.entries(Processing.goods).filter(([,g])=>g.group===(group?3:0));
      const enough=g=>Requests.available(s,g.key)>=g.n;
      recipes.sort(([,a],[,b])=>Number(enough(b))-Number(enough(a)));
      for(const [id,g] of recipes){
        const it=info(g.key),{free,held}=Requests.stock(s,g.key);
        const b=button(list,'process-item','',()=>go(confirm));
        b.dataset.make=id;b.disabled=free<g.n;
        const label=node(b,'strong','',g.name);
        Art.product(label,id);
        node(b,'span','',it.name+' '+free+' / '+g.n);
        if(held)node(b,'small','reserve-count','委託預留 '+held);
        node(b,'small','','售 '+g.price+' · 多賺 '+g.extra);
        function confirm({root,go,save}){
          Art.product(node(root,'h3','',g.name+' × 1'),id);
          node(root,'p','lf-info','使用 '+it.name+' × '+g.n+'，完成後可用 '+(free-g.n)+' 份。');
          node(root,'p','','原料可賣 '+(g.price-g.extra)+' 金幣，加工後可賣 '+g.price+' 金幣，多賺 '+g.extra+' 金幣。');
          button(root,'life-primary process-confirm','確認加工 · 1 小時',()=>save(state=>Processing.make(state,id),workshop(group),g.name+' 已放入背包。'));
          button(root,'process-back','重新選擇',()=>go(workshop(group)));
        }
      }
    };
  }
  document.getElementById('btn-process').onclick=()=>{
    if(World.canMove()&&Life.daylight(Game.s))LifeUI.open('農產加工房',workshop(0),true);
  };
  function view({root,s,save,go}){
    const r=s.stall||Stall.empty(s),[npc,taste]=Stall.tastes[Stall.guest(s)];
    const intro=node(root,'div','lf-tip st-guest'),face=Art.avatar(npc);
    if(face){const im=node(intro,'img','st-face');im.alt='';im.src=face}
    const text=node(intro,'div');
    node(text,'strong','',NPCS[npc].name+' · '+taste);
    node(text,'div','',r.closed?'今晚已看完攤位。':s.party.length?'小狗迎客，其他商品可加價 15%。':'其他商品用原價比較好賣。');
    if(s.party.length)dog(intro,'lf-dog');
    const count=Stall.visits(s);
    node(root,'small','st-progress','偏好商品成交 '+count+'/3 晚 · '+(count===3?'已成為熟客，每晚首件偏好商品多收 5 金幣。':'滿 3 晚後成為熟客。'));
    if(r.closed){
      node(root,'h3','','今晚已收攤 · 收入 '+r.receipt.reduce((n,x)=>n+x.amount,0)+' 金幣');
      for(const x of r.receipt){
        const row=node(root,'p','lf-info st-result'+(x.sold?' st-sold':''));
        const name=node(row,'span','',info(x.key).name+(x.bonus?' · 訂單 +10':'')+(x.repeat?' · 熟客 +5':''));
        if(Processing.goods[x.key])Art.product(name,x.key);
        node(row,'strong','',x.sold?'成交 +'+x.amount+' 金幣':'未售出，已退回背包');
      }
      node(root,'small','','明晚可以重新擺攤。');
      return;
    }
    node(root,'div','lf-tip st-order','今晚訂單 · 首件售出的'+orderText(s)+'多收 10 金幣。');
    const shelf=node(root,'div','lf-grid st-shelf');
    r.slots.forEach((item,i)=>{
      const b=button(shelf,'st-slot','',()=>item?save(s=>Stall.act(s,'remove',i),view,'已退回背包。'):go(pick(i)));
      b.dataset.slot=i;
      if(!item){node(b,'strong','','＋ 第 '+(i+1)+' 格');node(b,'small','','選貨上架');return}
      const it=info(item.key);
      const src=Art.icon(it.code);
      if(item.key.startsWith('wear_'))FineryUI.badge(b,item.key);
      else if(Processing.goods[item.key])Art.product(b,item.key,'st-product');
      else if(src){const im=node(b,'img');im.alt='';im.src=src}
      else node(b,'span','st-icon',it.emoji);
      node(b,'strong','',it.name);node(b,'span','st-tag',Stall.price(item.key,item.level)+' 金幣');
      node(b,'small','',Stall.buys(s,item)?'有興趣':'嫌貴');
    });
    const box=node(root,'div','lf-stack st-register');
    node(box,'p','','每晚一輪，開店不耗時。每格上架一件，點商品可下架。未售商品會退回。');
    if(!Stall.choices(s).length&&!r.slots.some(Boolean))node(box,'small','','先帶點作物、魚、畜產品、蜂蜜或手作商品回來。');
    const forecast=Stall.preview(s,r.slots);
    if(forecast.length)node(box,'strong','st-forecast','預計成交 '+forecast.filter(x=>x.sold).length+' 件 · 收入 '+forecast.reduce((v,x)=>v+x.amount,0)+' 金幣（含獎金）');
    button(box,'life-primary st-sell','開店迎客 · 今晚最後定價',()=>save(s=>Stall.act(s,'sell'),view)).disabled=!r.slots.some(Boolean);
  }
  function pick(i){
    return function choose({root,s,go}){
      const bar=node(root,'div','lf-bar');
      node(bar,'strong','','第 '+(i+1)+' 格 · 選一件商品');
      button(bar,'st-back','回攤位',()=>go(view));
      node(root,'small','','顯示可上架數量與雜貨商收購價。');
      const list=node(root,'div','lf-grid two');
      for(const key of Stall.choices(s)){
        const {free,held}=Requests.stock(s,key);
        const b=button(list,'st-item','',()=>go(pricing(i,key)));b.dataset.key=key;
        const it=info(key),label=node(b,'strong','',it.name+' × '+free);
        // 選貨與貨架按同一商品代號取圖，找不到時保留名稱及數量。
        const src=Art.icon(it.code);
        if(Processing.goods[key])Art.product(label,key);
        else if(src){
          const img=new Image();img.className='ico';img.alt='';
          img.onerror=()=>img.remove();img.src=src;label.prepend(img);
        }
        node(b,'div','',Stall.base(key)+' 金幣');
        if(Processing.goods[key]?.group===Stall.order(s))node(b,'small','reserve-count','符合今晚訂單');
        if(held)node(b,'small','reserve-count',free?'另留 '+held+' 份給委託':'全數預留給委託');
        b.disabled=!free;
      }
      if(!list.childElementCount)node(root,'p','','背包裡沒有可上架的商品。');
    };
  }
  function pricing(i,key){
    return function choose({root,s,go,save}){
      const box=node(root,'div','lf-stack');
      const heading=node(box,'h3','',info(key).name+' · 選擇售價');
      if(Processing.goods[key])Art.product(heading,key);
      ['原價','加價 15%','加價 35%'].forEach((text,level)=>{
        const b=button(box,'st-price',text+'　'+Stall.price(key,level)+' 金幣　'+(Stall.buys(s,{key,level})?'有興趣':'嫌貴'),
          ()=>save(s=>Stall.act(s,'put',i,key,level),view,'已上架，點擊商品可以下架。'));
        b.dataset.level=level;
      });
      button(box,'st-back','重選商品',()=>go(pick(i)));
    };
  }
  return {open:()=>{if(World.canMove()&&Game.isNight())LifeUI.open('農莊商店',view)}};
})();
