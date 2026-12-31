const HiveUI=(()=>{
  const {node,button,dog,art}=LifeUI;
  function view({root,s,save,go}){
    const h=s.hive,ripe=h?.age>=2;
    const bar=node(root,'div','lf-bar');
    node(bar,'strong','',Game.clockText()+' · 花間蜂箱');
    button(bar,'hv-back','回花圃',()=>go(GardenUI.view()));
    const grid=node(root,'div','lf-split'),left=node(grid,'div','lf-stack'),side=node(grid,'div','lf-stack');
    const scene=node(left,'div','hv-scene');
    if(h?.source>=2)scene.classList.add('hv-special'+h.source);
    const blooms=[0,3,2,5].map(id=>'garden_flower_'+id);
    const bloom=blooms[h?.source];
    art(scene,bloom&&Art.icon(bloom)?bloom:'deco_flowers','hv-blooms');art(scene,'farm_beehive','hv-house');
    if(ripe&&s.party.length)dog(scene,'hv-dog lf-dog');
    node(left,'strong','',h?Hive.bees[h.source]+' · '+Hive.names[h.source]+'　成熟度 '+h.age+' / 3':'先選一種花作為蜜源');
    const track=node(left,'div','hv-track');for(let i=0;i<3;i++)node(track,'i',i<h?.age?'filled':'');
    if(ripe){
      const key=Hive.key(h.source,h.age===3),name=Hive.goods[key].name;
      if(s.party.length)node(left,'span','','小狗守著蜂箱，提醒你可以採蜜了！');
      const take=button(left,'life-primary hv-take','採收 '+name+' × 1',()=>save(s=>Hive.act(s,'take'),view,name+' 已放進背包。'));
      Art.fill(take,LifeUI.iconTag(key)+take.textContent);
    }
    if(h&&!Hive.count(s,h.source))node(left,'div','lf-info','蜜源沒有盛開，進度暫停。補種後會繼續。');
    node(side,'small','','每晚有對應的盛開花，成熟度加一。兩晚可採收，三晚是優質蜜。採完會自動釀下一瓶。');
    for(const i of Hive.names.keys()){
      if(i===2)node(side,'small','','混色花盛開後可邀請特殊蜂群。牠們只採對應的花，缺花會暫停。');
      const name=Hive.flowers[i],chosen=i===h?.source;
      const b=button(side,'hv-source',(chosen?'釀蜜中 · ':i>=2?Hive.bees[i]+' · ':'')+name+'　盛開 '+Hive.count(s,i)+' 株',()=>save(s=>Hive.act(s,'choose',i),view,Hive.bees[i]+'會採集'+name+'。'));
      Art.fill(b,'[['+blooms[i]+'|]]'+b.textContent);
      b.dataset.source=i;b.disabled=!Hive.act(s,'choose',i);
    }
    if(ripe||h?.age===1)node(side,'small','',!ripe&&!Hive.count(s,h.source)?'現在換蜜源會捨棄這一晚的進度。':'採收後可改換蜜源。');
    Art.fill(node(side,'strong','hv-product'),LifeUI.iconTag('honey_jelly')+'蜂蜜凍 · 1 小時');
    node(side,'small','','選一瓶自產蜂蜜，野蜂蜜留在背包。');
    for(const [key,item] of Object.entries(Hive.goods)){
      if(key==='honey_jelly'||!s.inventory[key])continue;
      const jelly=button(side,'hv-jelly','用 '+item.name+' × 1　持有 '+s.inventory[key],()=>save(s=>Hive.act(s,'jelly',key),view,'蜂蜜凍已放進背包。'));
      Art.fill(jelly,LifeUI.iconTag(key)+jelly.textContent);
    }
  }
  return {view};
})();
