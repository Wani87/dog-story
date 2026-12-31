// 仍由 KitchenUI 確認、開火和收款，只在此組合食材與顯示熟客手帳。
const BistroUI=(()=>{
  function entry({s,add,button,body,page,menu,choose,heading}){
    const g=Bistro.guest(s),i=Bistro.guests.indexOf(g);
    const bar=add(body,'div','',null,'br-bar');
    const count=s.regulars?.[i]||0;
    add(bar,'span',g.name+'想吃'+g.want+'。'+(count>=3?'熟客':'來訪')+' '+count+' 次');
    button(bar,'research','研發與熟客',()=>lab());
    function lab(first){
      page('研發與熟客');
      const box=add(body,'div','',null,'br-lab');
      button(box,'return','回菜單',()=>menu());
      add(box,'h3','自由配方');
      add(box,'p','完成一道家常菜後，選兩種不同食材各一份。出餐後記入食譜，共用今晚的兩份額度。');
      if(Bistro.available(s)){
        const keys=Object.keys(s.inventory).filter(k=>s.inventory[k]>0&&Bistro.edible(k));
        if(new Set(keys.filter(k=>Requests.available(s,k)).map(Bistro.baseKey)).size<2)add(box,'p','還需要另一種食材。一般與優質的同種蛋奶算同一種。');
        if(first)add(box,'strong','已選 '+Village.itemInfo(first).name+'，再選一種。點同一項可重選。');
        const grid=add(box,'div','',null,'lf-grid two');
        for(const k of keys){
          const it=Village.itemInfo(k),{free,held}=Requests.stock(s,k);
          const pair=first&&first!==k?Bistro.combine(first,k):null;
          const premium=pair?[first,k].filter(key=>Bistro.baseKey(key)!==key):[];
          const b=button(grid,'pick-'+k,it.name+' × '+free,()=>{
            if(!first||k===first)return lab(first?null:k);
            if(pair&&!Kitchen.check(s,pair.id,premium))choose(pair,premium);
          });
          if(k.startsWith('crop_'))Art.kitchenCrop?.(b,it.code);
          else Art.fill(b,'[['+it.code+'|'+it.emoji+']] '+b.textContent);
          if(held)add(b,'small','委託預留 '+held,null,'reserve-count');
          if(!free)b.disabled=true;
          b.setAttribute('aria-pressed',String(k===first));
          if(free&&first&&k!==first){
            const reason=pair?Kitchen.check(s,pair.id,premium):'請選另一種食材。';
            if(reason){b.disabled=true;add(b,'small','　'+reason)}
          }
        }
      }
      add(box,'h3','我的研發食譜');
      const saved=Object.entries(s.kitchen?.book||{}).filter(([id])=>Bistro.resolve(id));
      if(!saved.length)add(box,'p','還沒有自創料理。原本菜單有的搭配會沿用原食譜。');
      for(const [id,row] of saved){
        const r=Bistro.resolve(id),premium=Kitchen.suggest(s,r),reason=Kitchen.check(s,id,premium);
        const totals=row.count+' 份，拿手 '+row.perfect+' 份';
        if(heading)add(heading(box,r),'p',totals);
        else add(box,'p',r.title+' · '+totals);
        button(box,'repeat-'+id,reason||(premium.length?'選用優質品':'再做一份'),()=>choose(r,premium)).disabled=!!reason;
      }
      add(box,'h3','熟客手帳');
      add(box,'p','每晚輪到一位客人。做出他喜歡的菜記一次，三次後成為熟客。');
      Bistro.guests.forEach((person,j)=>{
        const n=s.regulars?.[j]||0;
        add(box,'p',person.name+' · '+person.want+' · '+(n>=3?'熟客 '+n+' 次 「'+person.line+'」':n+' / 3'));
      });
    }
  }
  return {entry};
})();
