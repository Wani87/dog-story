const StallUI=(()=>{
  const {node,button,dog}=LifeUI;
  const info=k=>Village.itemInfo(k);
  const orderText=s=>Stall.order(s)===0?'蔬果加工品':'畜產加工品';
  const last=new WeakMap();
  function workshop(group=0,filter='all'){
    return ({root,s,go,save})=>{
      last.set(s,[group,filter]);node(root,'div','process-order','現在 '+Game.clockText()+' · 今晚訂單找'+orderText(s));
      node(root,'small','process-note','每份 1 小時，今天還有 '+(CONFIG.NIGHT_START-s.hour)+' 小時。已扣除委託與個人保留。');
      const nav=node(root,'div','lf-grid two process-nav');
      [['蔬果',0],['畜產',1]].forEach(([label,i])=>{
        const selected=i===group&&!['stars','new'].includes(filter);
        const b=button(nav,selected?'life-primary':'',label,()=>go(workshop(i)));
        b.setAttribute('aria-pressed',String(selected));
      });
      const filters=node(root,'div','batch-filters');
      for(const [key,label] of [['all','全部'],['order','今晚訂單'],['new','未收集'],['stars','★ 常用']]){
        const b=button(filters,'',label,()=>go(workshop(key==='order'?Number(Stall.order(s)===3):group,key)));
        b.dataset.filter=key;b.setAttribute('aria-pressed',String(key===filter));
      }
      const list=node(root,'div','lf-grid two');
      const has=k=>!!s.craftBook?.[k],star=k=>s.craftStars?.includes(k);
      const recipes=Object.entries(Processing.goods).filter(([k,g])=>filter==='stars'?star(k):
        filter==='new'?!has(k):g.group===(group?3:0));
      recipes.sort(([a],[b])=>Number(has(a))-Number(has(b))||Number(!!Processing.max(s,b))-Number(!!Processing.max(s,a)));
      for(const [id,g] of recipes){
        const it=info(g.key),{free,personal,held}=Requests.forSale(s,g.key),max=Processing.max(s,id);
        const card=node(list,'div','batch-card');
        const b=button(card,'process-item','',()=>go(confirm));
        b.dataset.make=id;b.disabled=!max;
        const label=node(b,'strong','',g.name);
        Art.product(label,id);
        node(b,'span','',it.name+' '+free+' / '+g.n);
        if(held||personal)node(b,'small','reserve-count','委託 '+held+' · 個人保留 '+personal);
        node(b,'small','',(has(id)?'':'未收集 · ')+'售 '+g.price+' · 多賺 '+g.extra);
        const mark=button(card,'process-star',star(id)?'★ 常用':'☆ 加入常用',()=>{
          const on=star(id);
          save(state=>{
            const old=state.craftStars||[];
            if(old.includes(id)!==!!on)return;
            return {patch:{craftStars:on?old.filter(k=>k!==id):old.concat(id)}};
          },workshop(group,filter),on?'已移出常用。':'已加入常用。');
        });
        mark.setAttribute('aria-pressed',String(!!star(id)));mark.setAttribute('aria-label',g.name+' · '+mark.textContent);
        function confirm({root,go,save}){Daybook.remember('make',id);
          const heading=node(root,'h3','',g.name);
          Art.product(heading,id);
          const row=node(root,'div','batch-row');
          node(row,'label','','加工份數').htmlFor='make-count';
          const q=node(row,'input','batch-count');q.id='make-count';q.type='number';q.inputMode='numeric';q.min='1';q.max=String(max);q.value='1';
          q.setAttribute('aria-label','加工份數');
          button(row,'batch-max','最多 '+max+' 份',()=>{q.value=String(max);draw()});
          const need=node(root,'p','lf-info'),gain=node(root,'p','batch-income');
          const finish=button(root,'life-primary process-confirm','確認加工',()=>{
            const n=draw();if(!n)return;
            save(state=>Processing.make(state,id,n),workshop(group,filter),g.name+' × '+n+' 已放入背包。');
          });
          button(root,'process-back','重新選擇',()=>go(workshop(group,filter)));
          function draw(){
            const n=q.valueAsNumber;
            finish.disabled=!Number.isSafeInteger(n)||n<1||n>max;
            if(finish.disabled){
              need.textContent='請輸入 1 到 '+max+' 的整數。';gain.textContent='';finish.textContent='確認加工';return;
            }
            need.textContent=it.name+' × '+(g.n*n)+' · 完成後可用 '+(free-g.n*n)+' 份，另留委託 '+held+' 份、個人 '+personal+' 份。';
            gain.textContent='原料可賣 '+((g.price-g.extra)*n)+' 金幣，加工後可賣 '+(g.price*n)+' 金幣，多賺 '+(g.extra*n)+' 金幣。';
            finish.textContent='確認加工 '+n+' 份 · '+n+' 小時 · '+(s.hour+n)+' 時完成';
            return n;
          }
          q.oninput=draw;draw();
        }
      }
      if(!recipes.length)node(root,'p','lf-tip',filter==='stars'?'點商品下方的 ☆ 加入常用。':'已完成所有加工品收藏。');
    };
  }

  document.getElementById('btn-process').onclick=()=>{
    if(World.canMove()&&Life.daylight(Game.s))LifeUI.open('農產加工房',workshop(...(last.get(Game.s)||[])),true);
  };
  function view({root,s,save,go}){
    const r=s.stall||Stall.empty(s),[npc,taste]=Stall.tastes[Stall.guest(s)];
    button(root,'parcel-link','組合訂單與報表',()=>go(ctx=>{button(ctx.root,'','回商店',()=>ctx.go(view));Studio.orders(ctx)}));
    const order=Parcel.offer(Life.day(s));
    if(Parcel.chosen(s,order.day)&&!r.closed)node(root,'p','lf-info',order.title+' · '+order.items.map(k=>info(k).name).join(' ＋ '));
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
        const name=node(row,'span','',info(x.key).name+(x.bonus?' · 訂單 +10':'')+(x.repeat?' · 熟客 +5':'')+(x.bundle?' · 組合 +18':''));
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
    if(forecast.some(x=>x.bundle))node(box,'p','lf-info','組合齊全 · 已含 18 金幣');
    if(forecast.length)node(box,'strong','st-forecast','預計成交 '+forecast.filter(x=>x.sold).length+' 件 · 收入 '+forecast.reduce((v,x)=>v+x.amount,0)+' 金幣（含獎金）');
    button(box,'life-primary st-sell','開店迎客 · 今晚最後定價',()=>save(s=>Stall.act(s,'sell'),view)).disabled=!r.slots.some(Boolean);
  }
  function pick(i){
    return function choose({root,s,go}){
      const bar=node(root,'div','lf-bar');
      node(bar,'strong','','第 '+(i+1)+' 格 · 選一件商品');
      button(bar,'st-back','回攤位',()=>go(view));
      node(root,'small','','顯示可上架數量與雜貨商收購價。個人保留可在背包調整。');
      const filters=node(root,'div','batch-row'),term=node(filters,'input','st-search'),kind=node(filters,'select','st-kind');
      term.type='search';term.placeholder='搜尋商品名稱';term.setAttribute('aria-label',term.placeholder);
      kind.setAttribute('aria-label','商品分類');
      kind.add(new Option('全部商品','all'));
      Stall.tastes.forEach(([,v],j)=>kind.add(new Option(v,j)));
      const order=node(filters,'label'),only=node(order,'input','st-only');only.type='checkbox';order.append(' 今晚訂單');
      const status=node(root,'small','st-count');
      const rows=[];
      function filter(){
        let n=0;
        for(const [key,b] of rows){
          b.hidden=!info(key).name.includes(term.value.trim())||(kind.value!=='all'&&Stall.kind(key)!==Number(kind.value))||
            (only.checked&&Processing.goods[key]?.group!==Stall.order(s));
          if(!b.hidden)n++;
        }
        status.textContent=n?'符合 '+n+' 項':'沒有符合的商品。';
      }
      term.oninput=kind.onchange=only.onchange=filter;
      const list=node(root,'div','lf-grid two');
      for(const key of Stall.choices(s)){
        const {free,held,personal}=Requests.forSale(s,key);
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
        if(held)node(b,'small','reserve-count','委託預留 '+held);
        if(personal)node(b,'small','reserve-count','個人保留 '+personal);
        rows.push([key,b]);
        b.disabled=!free;
      }
      filter();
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
