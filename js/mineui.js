const MineUI=(()=>{
  const {node,button,art,dog}=LifeUI;
  const contents=bag=>Object.entries(bag).map(([k,n])=>Mine.goods[k].name+' × '+n).join('、')||'空';
  // 解碼成功才蓋上新圖。慢載、斷線或已換層時保留原本的文字和圖示。
  const decoded=new Map();
  async function paint(el,key){
    const code='cave_'+key,src=Art.icon(code)||await Art.pic(code);
    if(!src||!el.isConnected)return;
    if(decoded.get(key)!==src){
      const img=new Image();img.src=src;
      try{await img.decode()}catch{return}
      decoded.set(key,src);
      if(!el.isConnected)return;
    }
    el.style.setProperty('--cave-image','url("'+src+'")');
    el.classList.add('cave-painted');
  }
  function view(ctx){
    const {root,s,save,go}=ctx;
    if(s.depths?.run)return DepthsUI.visit(ctx);
    const m=s.mine,r=m?.run;
    const bar=node(root,'div','lf-bar');
    node(bar,'strong','',r?'地下 '+r.floor+' 層　剩 '+r.left+' / 6 鎬':'探索紀錄 · 最深 '+(m?.deepest||0)+' 層');
    node(bar,'span','','蕨葉化石收藏 '+(m?.fossils||0));
    const grid=node(root,'div','lf-split'),left=node(grid,'div','lf-stack'),side=node(grid,'div','lf-stack');
    if(!r){
      const scene=node(left,'div','mn-cave');
      scene.setAttribute('role','img');scene.setAttribute('aria-label','苔蘚礦洞入口');
      paint(scene,'entry');
      for(const key of ['deco_rock','deco_rock_b','deco_bush_b'])art(scene,key,'');
      node(left,'p','','三層礦洞共用六鎬。敲裂痕找樓梯，或留下找礦石。關閉可續探，撤退才把礦袋帶回。');
      button(left,'life-primary mn-start','進入礦洞 · 1 小時',()=>save(s=>Mine.act(s,'start'),view)).disabled=!Life.daylight(s);
      button(left,'dp-map','深層礦圖 · '+Depths.available(s)+' / '+Depths.zones.length,()=>go(DepthsUI.map));
      TrailsUI.entry(left,s,go,'mine');
      node(side,'h3','','洞口工作桌');
      for(const [k,cost] of Object.entries(Mine.recipes)){
        LifeUI.goodsLine(node(side,'small'),cost,s.inventory);
        const make=button(side,'mn-make','製作'+Mine.goods[k].name+' · 1 小時',()=>save(s=>Mine.act(s,'make',k),view,'已放進背包。'));
        Art.fill(make,LifeUI.iconTag(k)+make.textContent);
        make.disabled=!Mine.act(s,'make',k);
      }
      return;
    }
    const {cells,chest}=Mine.layout(r),board=node(left,'div','lf-grid mn-board');
    paint(board,'moss');
    cells.forEach((cell,i)=>{
      const seen=r.open.includes(i);
      const label=cell.type==='stairs'?'樓梯':(cell.type==='chest'?'寶箱 · ':'')+Mine.goods[cell.loot].name;
      const b=button(board,'mn-rock','',()=>save(s=>Mine.act(s,'dig',i),view,'第 '+(i+1)+' 塊 · '+label));
      b.dataset.rock=i;b.disabled=seen||!r.left;
      const face=node(b,'span','cave-face');
      if(seen&&cell.loot){
        face.classList.add('mn-find');
        Art.fill(face,LifeUI.iconTag(cell.loot,'⛏️'));
        if(i===chest)paint(face,'chest');
      }else{
        if(seen)node(face,'span','dp-icon','↘');
        else art(face,['deco_rock','deco_rock_b','deco_rock_c'][i%3],'');
        paint(face,seen?'stairs':cell.crack?'crack':'stone');
      }
      const text=seen?label:cell.crack?'有裂痕':'岩塊';
      b.setAttribute('aria-label',(i+1)+' '+text);
      node(b,'span','cave-name',(i+1)+' '+(seen&&i===chest?Mine.goods[cell.loot].name:text));
    });
    if(s.party.length&&!r.open.includes(chest)&&r.left){
      const hint=node(left,'div','lf-tip');dog(hint,'lf-dog');
      node(hint,'span','','小狗聞到寶箱在'+['左','中','右'][chest%3]+'側。');
    }
    LifeUI.goodsLine(node(side,'strong','','礦袋 · '),r.bag);
    const stair=r.open.some(i=>cells[i].type==='stairs');
    node(side,'p','',!r.left?'鎬用完了，帶著收穫回去吧。':r.floor===3?'最深處有蕨葉化石。':stair?'找到樓梯了。可以先採礦，也可以深入。':'兩塊裂岩之中有一條下樓的路。');
    if(stair&&r.left)button(side,'life-primary mn-down','前往下一層',()=>save(s=>Mine.act(s,'down'),view));
    button(side,'mn-return','帶貨撤退',()=>save(s=>Mine.act(s,'return'),view,'已帶回 · '+contents(r.bag)));
    node(side,'small','','關閉手帳保留現況，白天可接著探索。');
  }
  function open(){if(World.canMove()&&Life.daylight(Game.s))LifeUI.open('礦坑探險',view)}
  return {open,view,paint};
})();
