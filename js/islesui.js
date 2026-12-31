const IslesUI=(()=>{
  const {node,button,dog}=LifeUI;
  const marks={錨:'anchor',月:'moon',星:'star',日:'sun',菱:'diamond',葉:'leaf'};
  const notes=['low','mid','high'];
  function song(heading,m,r){
    const line=node(heading,'div','is-song');
    line.setAttribute('role','img');
    line.setAttribute('aria-label','海豚的歌聲 · '+m.route(r).map((i,j)=>m.marks[i%3]+(j<r.found.length?'已完成':'')).join('、'));
    m.route(r).forEach((i,j)=>{
      if(j<r.found.length)node(line,'span','shore-done','✓');
      else{
        const note=node(line,'span','shore-note');
        node(note,'span','',m.tile(r,i)[0]);
        CoastUI.paint(note,notes[i%3]);
      }
    });
  }
  function route(side,s,save,visit,i){
    const m=Isles.maps[i],ready=Isles.unlocked(s.coast,i);
    const b=button(side,'cs-sail',m.name+' · '+(ready?m.short:m.lock),()=>save(s=>Coast.act(s,'sail',i),visit));
    b.dataset.route=i;b.disabled=!ready||!Coast.tide(s);
  }
  function visit(ctx,dock,summary){
    const {root,s,save,say}=ctx,r=s.coast.trip,m=Isles.maps[r.route],list=Coast.sites(r);
    const heading=node(root,'div','is-heading');
    node(heading,'h3','',m.name+' · '+r.found.length+' / 3');
    if(m.theme==='dolphin')song(heading,m,r);
    const grid=node(root,'div','lf-split'),left=node(grid,'div','lf-stack'),side=node(grid,'div','lf-stack');
    const board=node(left,'div','lf-grid is-board shore-board '+m.theme);
    CoastUI.paint(board,m.theme==='dolphin'?'bay':m.theme);
    if(m.theme==='dolphin'){
      const singer=node(board,'span','shore-singer');
      node(singer,'span','','🐬');
      singer.setAttribute('aria-hidden','true');
      CoastUI.paint(singer,'dolphin');
    }
    for(const [i,key] of list.entries()){
      const seen=r.found.includes(i),item=Coast.goods[key],allowed=m.allow(r,i);
      const b=button(board,'is-tile','',()=>{
        if(!allowed)return say(m.retry||'先找其他位置。');
        if(m.theme==='dolphin')Sound.play(r.found.length===2?'sparkle':'splash');
        save(s=>Coast.act(s,'dig',i),CoastUI.island,'網袋收進了'+item.name+'。');
      });
      b.dataset.site=i;b.disabled=seen||r.found.length===3||!allowed&&!m.retry;
      const [icon,label]=seen?[item.emoji,item.name]:m.tile(r,i);
      // 果園本來就顯示果種。海盜洞與海豚灣探索前只留解謎提示。
      const face=node(b,'span','is-art shore-face');
      face.setAttribute('aria-hidden','true');
      if(seen||m.theme==='grove'){
        face.classList.add('is-loot');
        Art.fill(face,LifeUI.iconTag(key,icon));
      }else node(face,'span','',icon);
      if(!seen&&m.theme==='grove'){
        b.setAttribute('aria-label',item.name+' · '+label);
        if(!allowed)b.classList.add('shore-shade');
        CoastUI.paint(face,key==='coast_mango'?'mango':'pineapple');
      }else if(!seen&&m.theme==='pirate')CoastUI.paint(face,marks[label]);
      else if(!seen&&m.theme==='dolphin')CoastUI.paint(face,notes[i%3]);
      node(b,'span','shore-name',label);
    }
    if(s.party.length&&r.found.length<3){
      const tip=node(left,'div','lf-tip');dog(tip,'lf-dog');node(tip,'span','',m.dog(r));
    }
    node(side,'p','',r.found.length===3?'探索完畢，返家後記入圖鑑。':m.clue(r));
    LifeUI.goodsLine(node(side,'strong','','隨身網袋 · '),Coast.bag(r));
    node(side,'small','','關閉可保留行程。返家時網袋才會放入背包。');
    button(side,'life-primary cs-home','帶著收穫返家',()=>save(s=>Coast.act(s,'home'),dock,'帶回 · '+summary(Coast.bag(r))));
  }
  return {route,visit};
})();
