const FairsUI=(()=>{
  const {button,node,art,open}=LifeUI,F=Fairs;
  const month=i=>CONFIG.SEASONS[Math.floor(i/2)]+'季'+(i%2+1)+'月';
  const village=()=>UI.inVillage&&World.area==='village';
  function host(root,e,speech){
    const row=node(root,'div','lf-tip fair-host');
    const avatar=Art.avatar(e.host);
    if(avatar)node(row,'img','st-face').src=avatar;
    else art(row,e.icon,'st-face');
    const box=node(row,'div');
    node(box,'strong','',NPCS[e.host].name+' · '+e.name);
    node(box,'div','',speech);
  }
  function start({root,s,go,say}){
    if(!village()||!F.ready(s))return go(calendar);
    const e=F.current(s),id=s.month-1;
    if(Civic.venue(s))node(root,'p','','共建會場 · '+Civic.venue(s));
    host(root,e,e.ask);
    node(root,'p','','從村民準備的樣品中挑一份。選錯可以再試，不用拿出自己的東西。');
    const grid=node(root,'div','lf-grid fair-choices');
    for(let j=0;j<3;j++){
      const answer=e.goods[(j+s.year+s.day+s.month)%3],key='made_'+answer;
      const b=button(grid,'',Processing.goods[key].name,()=>{
        if(answer!==e.goods[0])return say('再看看攤主的提示，換一份試試！');
        go(({root,s,save,go})=>{
          host(root,e,'就是這份'+Processing.goods[key].name+'！接下來想怎麼安排？');
          node(root,'p','','完成需 1 小時，收到高級狗零食 × 1。今年只能選一次。');
          const row=node(root,'div','lf-grid two');
          e.choices.forEach((label,k)=>{
            button(row,'life-primary',label+(s.fairs?.[id]?.seen&(1<<k)?' ✓':''),
              ()=>save(state=>F.join(state,village(),id,answer,k),memory(id),'已收進節慶簿 · 高級狗零食 × 1')).dataset.ending=k;
          });
          button(root,'bf-book-link','重新挑選',()=>go(start));
        });
      });
      b.dataset.sample=key;Art.product(b,key);
    }
    button(root,'bf-book-link','查看節慶簿',()=>go(calendar));
  }
  function memory(i){
    return ({root,s,go})=>{
      const e=F.events[i],rec=s.fairs[i];
      host(root,e,'第 '+rec.year+' 年 '+month(i)+rec.day+' 日 · '+e.choices[rec.choice]);
      for(const j of [rec.choice,1-rec.choice]){
        if(!(rec.seen&(1<<j))){node(root,'p','','另一個結局等你明年再來。');continue}
        const block=node(root,'div','lf-info fair-tale');
        node(block,'strong','',e.choices[j]);node(block,'p','',e.tales[j]);
      }
      button(root,'bf-book-link','回節慶簿',()=>go(calendar));
    };
  }
  function calendar({root,s,go}){
    const i=s.month-1;
    node(root,'h3','','村莊節慶簿 · '+F.count(s)+' / 8');
    node(root,'p','','每月 6 至 9 日，18:00 至 20:00 到村莊找當月攤主。每年各一次，換個選擇能收集另一個結局。');
    if(village()&&F.ready(s))button(root,'life-primary fair-join','參加'+F.current(s).name,()=>go(start));
    else node(root,'div','lf-tip',F.notice(s));
    const list=node(root,'div','lf-grid two');
    F.events.forEach((e,k)=>{
      const f=s.fairs?.[k];
      const row=f?button(list,'fair-card','',()=>go(memory(k))):node(list,'div','fair-card');
      if(i===k)row.classList.add('this-month');
      art(row,e.icon,'fair-token');
      node(row,'small','',month(k)+(i===k?' · 本月':''));
      node(row,'strong','',e.name);
      node(row,'small','',f?'重讀 · '+(f.seen===3?2:1)+' / 2':NPCS[e.host].name);
    });
  }
  function show(){open('四季節慶',village()&&F.ready(Game.s)?start:calendar)}
  return {show,calendar,memory};
})();
