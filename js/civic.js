// 以公告板的設施小景呈現施工與聚會。村內沿用原攤位、角色及碰撞。
const Civic=(()=>{
 const plans=[
  ['公告廣場','village_fountain','mayor','村長規劃','節日市集','新公告貼好了。今晚來噴泉邊聽故事吧！'],
  ['河岸步道','farm_pond_bench','fisher','釣客護岸','河畔散步','木板鋪穩了，小腳印一路印到了水邊。'],
  ['小狗公園','farm_doghouse','kid','男孩整理球場','犬友聚會','球滾到柵欄邊，這回有兩隻小狗一起叼回來！'],
  ['村莊花園','town_flowerbed','merchant','雜貨商供苗','賞花野餐','我把第一批花苗分給每個攤位，連市場都香了。'],
  ['休息亭','farm_gazebo','farmer','奶奶主持聚餐','雨天茶會','雨落在亭頂像敲小鼓。熱湯給你留了一碗。'],
  ['老木橋','forest_bridge','lumberjack','木工修橋','過橋巡遊','最後一塊木板釘好了。聽，小狗的腳步好響亮！'],
  ['海邊燈塔','deco_lamp','blacksmith','鐵匠鑄燈','海岸夜燈','從岸上看，這盞引航燈和遠方的星曆燈塔正好成一對。'],
  ['紀念館','house_spare_a','trainer','訓練師帶犬','夥伴紀念展','我把第一枚掌印掛上牆了，這是大家一起留下的紀念。']
 ];
 const keys=['gold','wood_common','ore_common'],labels=['金幣','木材','礦石'];
 const costs=i=>[60+i*20,3+i,2+Math.floor(i/2)];
 const blank=()=>({paid:[0,0,0],paused:false});
 const row=(s,i)=>s.civic?.[i]||blank();
 const complete=(p,i)=>costs(i).every((v,j)=>p.paid[j]===v);
 const count=s=>plans.filter((_,i)=>row(s,i).opened!==undefined).length;
 const level=s=>1+Math.floor(count(s)/2);
 const available=(s,j)=>j?Requests.forSale(s,keys[j]).free:s.gold;
 const phase=p=>p.opened!==undefined?2:p.paid.some(Boolean)?1:0;
 const milestones=['村長把第一張圖釘在公告板上。','木工在步道旁擺了長椅，散步的人有了歇腳處。','村民輪流送來花苗，孩子們為花圃取了名字。','奶奶點起夜燈，邀大家吃晚飯。','全村把小狗的掌印排成一條紀念小徑。'];
 const venue=s=>Fairs.active(s)&&plans.filter((_,i)=>row(s,i).opened!==undefined)[(s.month-1)%Math.max(1,count(s))]?.[0];
 function restore(s){
  if(s.civic===undefined)return;
  if(!s.civic||typeof s.civic!=='object'||Array.isArray(s.civic)||!Object.entries(s.civic).every(([k,p])=>
   /^[0-7]$/.test(k)&&Array.isArray(p?.paid)&&p.paid.length===3&&costs(+k).every((n,j)=>Life.valid(p.paid[j],n))&&typeof p.paused==='boolean'&&
   (p.opened===undefined||complete(p,+k)&&Life.valid(p.opened,Life.day(s))&&!p.paused&&(!p.dog||Dogs.owned(s,p.dog)))))throw Error('村莊工程資料異常');
 }
 function act(s,i,op,j,n){
  if(!Life.valid(i,7))return;
  const old=row(s,i);if(old.opened!==undefined)return;
  const p={...old,paid:old.paid.slice()},patch={civic:{...s.civic,[i]:p}};
  if(op==='pause')p.paused=!p.paused;
  else if(p.paused)return;
  else if(op==='open'&&complete(p,i)){
   p.opened=Life.day(s);p.dog=s.party[0]||s.dogs[0]?.id||'';
  }else if(op==='give'&&Life.valid(j,2)&&Life.valid(n,costs(i)[j]-p.paid[j])&&n&&available(s,j)>=n){
   if(!j)patch.gold=s.gold-n;
   else {patch.inventory=Life.stock(s.inventory,{[keys[j]]:-n});if(!patch.inventory)return}
   p.paid[j]+=n;
  }else return;
  return {patch};
 }
 function activity(s,i){
  if(row(s,i).opened===undefined)return '';
  if(venue(s)===plans[i][0])return Fairs.current(s).name+' · 大家正在布置會場';
  if(s.hour>=18)return '夜燈亮了，村民提燈回家';
  if(Meadow.weather(s)==='雨')return '大家在'+(row(s,4).opened!==undefined?'休息亭':'屋簷下')+'躲雨';
  return plans[i][4]+' · '+NPCS[plans[(Life.day(s)+i)%8][2]].name+'正帶著小狗散步';
 }
 function scene(parent,s,i,status){
  const {node}=Daybook,night=s.hour>=18,rain=Meadow.weather(s)==='雨';
  const el=node(parent,'div','','v-project'+(night?' evening':rain?' rain':''));
  FruitGrove.picture(el,['sign_village','farm_fence',plans[i][1]][status]);
  if(status===2){
   if(night||level(s)>=4)FruitGrove.picture(el,'deco_lamp');
   else if(level(s)>=3)FruitGrove.picture(el,'town_flowerbed');
   else if(level(s)>=2)FruitGrove.picture(el,'deco_bench');
   if(venue(s)===plans[i][0])LifeUI.art(el,Fairs.current(s).icon,'');
   const id=plans[(Life.day(s)+i)%8][2],src=Art.avatar(id);
   if(src){const avatar=node(el,'img','','walker');avatar.src=src;avatar.alt=NPCS[id].name}
   const dog=row(s,i).dog||s.party[0];if(dog)el.append(DogUI.thumb(dog,56));
   if(level(s)===5)node(el,'span','🐾');
  }
 }
 function view(i=0){
  return ({s,root,go,save})=>{
   const {node,btn}=Daybook,box=node(root,'section','','db accounts civic'),p=row(s,i),state=phase(p);
   const [name,art,id,role,use,line]=plans[i];
   node(box,'h3','村莊繁榮 '+level(s)+' / 5 · 已啟用 '+count(s)+' / 8');
   node(box,'p',milestones[level(s)-1]);
   const nav=node(box,'div','','db-row');
   plans.forEach(([title],j)=>btn(nav,(j===i?'✓ ':'')+title+(row(s,j).opened!==undefined?' ✦':''),()=>go(view(j)),'site-'+j));
   node(box,'h3',name+' · '+['整理','施工','啟用'][state]+(p.paused?'（暫停）':''));
   scene(box,s,i,state);
   node(box,'p',role+' · '+use+'\n村長規劃、木工建造、鐵匠支援、雜貨商供料。');
   const send=(op,j,n)=>save(x=>act(x,i,op,j,n),view(i),op==='open'?'大家來參加落成聚會了！':'公告板已更新。');
   if(state===2){
    node(box,'p',activity(s,i));
    node(box,'h3','落成聚會 · 第 '+(p.opened+1)+' 天');
    node(box,'p',NPCS[id].name+'「'+line+'」'+(p.dog?'\n'+DOG_BY_ID[p.dog].name+'在大家的掌聲中留下掌印。':''));
   }else{
    const preview=node(box,'details');node(preview,'summary','預覽完工外觀');scene(preview,s,i,2);
    node(box,'p','分次捐助，不動用委託和個人預留。捐出後不退回。');
    costs(i).forEach((cost,j)=>{
     const n=Math.min(cost-p.paid[j],available(s,j)),line=node(box,'article');
     node(line,'strong',labels[j]+' '+p.paid[j]+' / '+cost+' · 可用 '+available(s,j));
     const bar=node(line,'progress');bar.max=cost;bar.value=p.paid[j];bar.setAttribute('aria-label',labels[j]);
     if(!p.paused&&n>0){
      const buttons=node(line,'div','','db-row');
      const step=Math.min(n,j?1:10);
      btn(buttons,'捐 '+step,()=>send('give',j,step),'give-'+j);
      if(n>step)btn(buttons,'捐 '+n,()=>send('give',j,n),'fill-'+j);
     }
    });
    btn(box,p.paused?'繼續工程':'暫停工程',()=>send('pause'),'civic-pause');
    if(!p.paused&&complete(p,i))btn(box,'舉辦落成聚會',()=>send('open'),'civic-open');
   }
   const album=node(box,'details');node(album,'summary','村莊紀念冊 · '+count(s));
   for(let rank=1;rank<=level(s);rank++)node(album,'p','繁榮 '+rank+' · '+milestones[rank-1]);
   plans.forEach(([title,,host,,,story],j)=>{
    const item=row(s,j);if(item.opened===undefined)return;
    node(album,'p','第 '+(item.opened+1)+' 天 · '+title+(item.dog?' · '+DOG_BY_ID[item.dog].name:'')+'\n'+NPCS[host].name+'「'+story+'」');
   });
  };
 }
 return {plans,row,level,venue,activity,act,view,restore};
})();
Life.register(Civic);
