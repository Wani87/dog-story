const DepthsUI=(()=>{
  const {node,button,dog,art}=LifeUI,D=Depths;
  function map({root,s,save,go}){
    node(root,'h3','','深層礦圖 · 每趟 1 小時');
    node(root,'p','','從苔蘚礦洞第三層開始，每區抵達第三層再帶貨撤退，就能開下一區。每趟六鎬，關閉可續探。');
    const grid=node(root,'div','lf-grid two');
    D.zones.forEach((z,i)=>{
      const card=node(grid,'div','dp-card '+z.theme);
      node(card,'strong','',z.name+(s.depths?.cleared>i?' ✓':''));
      Art.fill(node(card,'small'),LifeUI.iconTag(z.prize.key)+z.prize.name+' · 已帶回 '+(s.depths?.collection[z.prize.key]||0));
      const b=button(card,'dp-enter',D.available(s)>i?'出發':'先通過'+(D.zones[i-1]?.name||'苔蘚礦洞'),()=>save(s=>D.act(s,'enter',i),visit));
      b.dataset.zone=i;b.disabled=!D.act(s,'enter',i);
    });
    button(root,'bf-book-link','回洞口',()=>go(MineUI.view));
  }
  function visit({root,s,save}){
    const r=D.replay(s.depths.run),z=D.zones[r.zone],{cells,chest}=D.layout(r);
    node(root,'h3','',z.name+' · 第 '+r.floor+' 層 · 剩 '+r.left+' / 6 鎬');
    const grid=node(root,'div','lf-split'),left=node(grid,'div','lf-stack'),side=node(grid,'div','lf-stack');
    const board=node(left,'div','lf-grid dp-board '+z.theme);
    function play(a){save(s=>D.act(s,'step',a),visit)}
    cells.forEach((cell,i)=>{
      const open=r.open.includes(i),b=button(board,'dp-spot','',()=>play(i));
      b.dataset.rock=i;b.disabled=open||!r.left||r.heat>=2;
      if(open&&r.finds[i]&&Art.icon(Life.goods[r.finds[i]].code)){
        art(b,Life.goods[r.finds[i]].code,'').alt=Life.goods[r.finds[i]].name;
      }else if(open)node(b,'span','dp-icon',cell.type==='stairs'?'↘':i===chest?'★':'✓');
      else if(cell.glyph)node(b,'span','dp-glyph',cell.glyph);
      else if(cell.tone)node(b,'span','dp-stone '+cell.tone);
      else art(b,cell.icon||'deco_rock_b','');
      node(b,'strong','',open?(cell.type==='stairs'?'樓梯':i===chest?'★ 已採':'已採'):cell.label);
    });
    if(s.party.length&&!r.open.includes(chest)&&r.left){
      const tip=node(left,'div','lf-tip');dog(tip,'lf-dog');node(tip,'span','','小狗在'+['左','中','右'][chest%3]+'側聞到寶箱。');
    }
    node(side,'p','',z.hint);
    if(r.msg)node(side,'div','lf-info',r.msg);
    if(r.flow)node(side,'strong','','水流已引開 · 下次深潭可得雙珠');
    if(z.theme==='ruin')node(side,'strong','','石紋進度 '+(r.runes||0)+' / 3 · 下一塊找「'+'日月星'[r.runes||0]+'」');
    if(z.cool)node(side,'strong','',['岩面已冷卻','岩面微熱 · 赤礦加倍','岩面過熱'][r.heat]);
    if(r.streak)node(side,'strong','','上一塊 · '+(r.streak==='ice'?'藍晶':'紫晶'));
    if(r.left&&r.heat>=2)button(side,'dp-cool','引水降溫 · 不耗鎬',()=>play('cool'));
    const stairs=r.open.some(i=>cells[i].type==='stairs');
    if(stairs&&r.left)button(side,'life-primary dp-down','往下一層',()=>play('down'));
    else node(side,'small','',r.floor===3?'已到最深處，撤退可記錄通關。':r.left?'敲開裂痕找樓梯。':'鎬已用完，帶貨撤退吧。');
    LifeUI.goodsLine(node(side,'strong','','礦袋 · '),r.bag);
    button(side,'dp-home','帶貨撤退',()=>save(s=>D.act(s,'home'),MineUI.view,'已帶回 · '+D.contents(r.bag)));
  }
  return {map,visit};
})();
