const StallUI=(()=>{
  const {node,button,dog}=LifeUI;
  const info=k=>Village.itemInfo(k);
  function view({root,s,save,go}){
    const r=s.stall||Stall.empty(s),[npc,taste]=Stall.tastes[Stall.guest(s)];
    const intro=node(root,'div','lf-tip st-guest'),face=Art.avatar(npc);
    if(face){const im=node(intro,'img','st-face');im.alt='';im.src=face}
    const text=node(intro,'div');
    node(text,'strong','',NPCS[npc].name+' · '+taste);
    node(text,'div','',r.closed?'今晚已看完攤位。':s.party.length?'小狗迎客，其他商品可加價 15%。':'其他商品用原價比較好賣。');
    if(s.party.length)dog(intro,'lf-dog');
    if(r.closed){
      node(root,'h3','','今晚已收攤 · 收入 '+r.receipt.reduce((n,x)=>n+x.amount,0)+' 金幣');
      for(const x of r.receipt){
        const row=node(root,'p','lf-info st-result'+(x.sold?' st-sold':''));
        node(row,'span','',info(x.key).name);
        node(row,'strong','',x.sold?'成交 +'+x.amount+' 金幣':'未售出，已退回背包');
      }
      node(root,'small','','明晚可以重新擺攤。');
      return;
    }
    const shelf=node(root,'div','lf-grid st-shelf');
    r.slots.forEach((item,i)=>{
      const b=button(shelf,'st-slot','',()=>item?save(s=>Stall.act(s,'remove',i),view,'已退回背包。'):go(pick(i)));
      b.dataset.slot=i;
      if(!item){node(b,'strong','','＋ 第 '+(i+1)+' 格');node(b,'small','','選貨上架');return}
      const it=info(item.key);
      const src=Art.icon(it.code);
      if(item.key.startsWith('wear_'))FineryUI.badge(b,item.key);
      else if(src){const im=node(b,'img');im.alt='';im.src=src}
      else node(b,'span','st-icon',it.emoji);
      node(b,'strong','',it.name);node(b,'span','st-tag',Stall.price(item.key,item.level)+' 金幣');
      node(b,'small','',Stall.buys(s,item)?'有興趣':'嫌貴');
    });
    const box=node(root,'div','lf-stack st-register');
    node(box,'p','','每晚一輪，開店不耗時。每格上架一件，點商品可下架。未售商品會退回。');
    if(!Stall.choices(s).length&&!r.slots.some(Boolean))node(box,'small','','先帶點作物、魚、畜產品、蜂蜜或手作商品回來。');
    button(box,'life-primary st-sell','開店迎客 · 今晚最後定價',()=>save(s=>Stall.act(s,'sell'),view)).disabled=!r.slots.some(Boolean);
  }
  function pick(i){
    return function choose({root,s,go}){
      const bar=node(root,'div','lf-bar');
      node(bar,'strong','','第 '+(i+1)+' 格 · 選一件商品');
      button(bar,'st-back','回攤位',()=>go(view));
      node(root,'small','','顯示背包現貨與雜貨商收購價。');
      const list=node(root,'div','lf-grid two');
      for(const key of Stall.choices(s)){
        const b=button(list,'st-item','',()=>go(pricing(i,key)));b.dataset.key=key;
        const it=info(key),label=node(b,'strong','',it.name+' × '+s.inventory[key]);
        // 選貨與貨架按同一商品代號取圖，找不到時保留名稱及數量。
        const src=Art.icon(it.code);
        if(src){
          const img=new Image();img.className='ico';img.alt='';
          img.onerror=()=>img.remove();img.src=src;label.prepend(img);
        }
        node(b,'div','',Stall.base(key)+' 金幣');
      }
      if(!list.childElementCount)node(root,'p','','背包裡沒有可上架的商品。');
    };
  }
  function pricing(i,key){
    return function choose({root,s,go,save}){
      const box=node(root,'div','lf-stack');
      node(box,'h3','',info(key).name+' · 選擇售價');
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
