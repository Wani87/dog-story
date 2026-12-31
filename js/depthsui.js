const DepthsUI=(()=>{
  const {node,button,dog,art}=LifeUI,D=Depths;
  // 只按已知線索選圖，揭曉前同一種石頭不區分內容。
  const surface={裂痕:'crack',藍晶:'ice',紫晶:'lilac',淺灘:'shallow',深潭:'pool',赤礦:'fire',黑岩:'basalt',日:'sun',月:'moon',星:'star'};
  function map({root,s,save,go}){
    node(root,'h3','','深層礦圖 · 每趟 1 小時');
    node(root,'p','','從苔蘚礦洞第三層開始，每區抵達第三層再帶貨撤退，就能開下一區。每趟六鎬，關閉可續探。');
    const grid=node(root,'div','lf-grid two');
    D.zones.forEach((z,i)=>{
      const card=node(grid,'div','dp-card '+z.theme);
      MineUI.paint(card,z.theme);
      node(card,'strong','',z.name+(s.depths?.cleared>i?' ✓':''));
      const detail=node(card,'small');
      Art.fill(node(detail,'span'),LifeUI.iconTag(z.prize.key)+z.prize.name);
      node(detail,'span','','已帶回 '+(s.depths?.collection[z.prize.key]||0));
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
    MineUI.paint(board,z.theme);
    function play(a){save(s=>D.act(s,'step',a),visit)}
    cells.forEach((cell,i)=>{
      const open=r.open.includes(i),b=button(board,'dp-spot','',()=>play(i));
      b.dataset.rock=i;b.disabled=open||!r.left||r.heat>=2;
      const face=node(b,'span','cave-face');
      if(open){
        const found=Life.goods[r.finds[i]];
        if(found&&Art.icon(found.code))art(face,found.code,'').alt=found.name;
        else node(face,'span','dp-icon',cell.type==='stairs'?'↘':i===chest?'★':'✓');
        if(i===chest){
          face.classList.add('mn-find');
          MineUI.paint(face,'chest');
        }else if(cell.type==='stairs')MineUI.paint(face,'stairs');
      }else{
        if(cell.glyph)node(face,'span','dp-glyph',cell.glyph);
        else if(cell.tone)node(face,'span','dp-stone '+cell.tone);
        else art(face,cell.icon||'deco_rock_b','');
        if(surface[cell.label])MineUI.paint(face,surface[cell.label]);
      }
      node(b,'strong','cave-name',open?(cell.type==='stairs'?'樓梯':i===chest?'★ 已採':'已採'):cell.label);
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
