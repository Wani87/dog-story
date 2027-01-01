// 果園獨立於農田。以遊戲日保存物候、照顧及紀念，採收後等待下一個產季。
const FruitGrove=(()=>{
 const kinds=['櫻桃','梅','水蜜桃','檸檬','蘋果','梨','橘子','金桔'];
 const icons=['🍒','🟣','🍑','🍋','🍎','🍐','🍊','🟠'];
 const seasons=['春','夏','秋','冬'],stages=['幼苗','小樹','成長','成熟','開花','結果','可採收','休眠'];
 const key=(i,q=false)=>'orchard_'+i+(q?'_plus':'');
 const goods={orchard_nectar:{name:'果花蜜',price:32,emoji:'🍯',code:'apiary_0',from:'花圃引蜂為果樹授粉。',use:'料理、出售或上架。'}};
 kinds.forEach((v,i)=>{for(const q of [false,true])goods[key(i,q)]={name:(q?'優質':'')+v,emoji:icons[i],code:'orchard_'+i,price:(q?38:24)+i%2*2,from:seasons[i>>1]+'季在果園採收。',use:'加工、料理、出售或上架。'}});
 const empty=()=>({beds:Array(4).fill(null),album:{}});
 const bees=s=>!!s.hive&&Hive.count(s,s.hive.source)>0;
 const ripe=(s,t)=>t.stage===6&&Wild.season(s)===(t.kind>>1);
 function restore(s){
  const o=s.orchard;if(o===undefined)return;
  const num=n=>Number.isSafeInteger(n)&&n>=0,obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
  if(!obj(o)||!Array.isArray(o.beds)||![4,8,12,16].includes(o.beds.length)||!obj(o.album)||
   !Object.entries(o.album).every(([k,n])=>/^[0-7]$/.test(k)&&Life.valid(n,7))||
   !o.beds.every(t=>t===null||obj(t)&&Life.valid(t.kind,7)&&Life.valid(t.stage,7)&&num(t.planted)&&num(t.growth)&&(t.graft===undefined||t.graft===(t.kind^1))&&Life.valid(t.care,15)&&
    (!t.dog||Dogs.owned(s,t.dog))&&obj(t.years)&&Object.values(t.years).every(num)&&
    ['bloom','fruit','harvest','graft','attempt','water','tick'].every(k=>t[k]===undefined||num(t[k]))))throw Error('果園資料異常');
 }
 function nightly(s){
  if(!s.orchard)return;
  const d=Life.day(s),next=d+1,season=Math.floor(next/(CONFIG.DAYS_PER_MONTH*2))%4,y=1+Math.floor(next/(CONFIG.DAYS_PER_MONTH*CONFIG.MONTHS_PER_YEAR));
  for(const t of s.orchard.beds){
   if(!t||t.tick===d)continue;
   t.tick=d;
   if(t.stage<3){
    t.growth+=t.water===d?2:1;t.stage=Math.min(3,Math.floor(t.growth/2));continue;
   }
   if(season!==(t.kind>>1)||t.harvest===y){t.stage=7;t.care=0;delete t.nectar;continue}
   if(t.stage===7||t.stage===3){t.stage=4;t.bloom??=next}
   else if(t.stage===4){t.stage=5;t.fruit??=next}
   else if(t.stage===5)t.stage=6;
  }
 }
 function act(s,op,i,arg,dog=''){
  if(!Life.daylight(s))return;
  const orchard=structuredClone(s.orchard||empty()),{beds,album}=orchard,patch={orchard},d=Life.day(s);
  if(!Life.valid(i,beds.length-1))return;
  const t=beds[i],pay=n=>{if(s.gold<n)return false;patch.gold=s.gold-n;return true};
  if(op==='expand'){
   if(beds.length>=16||!pay(beds.length*25))return;
   beds.push(null,null,null,null);
  }else if(op==='plant'){
   if(t||!Life.valid(arg,7)||dog&&!Dogs.owned(s,dog)||!pay(30))return;
   beds[i]={kind:arg,planted:d,dog,stage:0,growth:0,care:0,years:{}};
  }else if(!t)return;
  else if(op==='move'){
   if(!Life.valid(arg,beds.length-1)||arg===i)return;
   beds[i]=beds[arg];beds[arg]=t;
  }else if(op==='pick'){
   if(!ripe(s,t)||t.harvest===s.year)return;
   const n=2+Number(!!(t.care&2))+Number(!!(t.care&4))+Number(!!(t.care&8));
   const premium=!!(t.care&8)&&!!(t.care&1),delta={[key(t.kind)]:n-Number(premium)};
   if(premium)delta[key(t.kind,true)]=1;
   if(t.nectar)delta.orchard_nectar=1;
   patch.inventory=Life.stock(s.inventory,delta);if(!patch.inventory)return;
   t.years[s.year]=(t.years[s.year]||0)+n;t.harvest=s.year;t.stage=7;t.care=0;delete t.nectar;
   album[t.kind]=(album[t.kind]||0)|1|(premium?2:0)|(t.graft!==undefined?4:0);
  }else if(op==='graft'){
   const donor=beds[arg];
   if(!Life.valid(arg,beds.length-1)||!donor||donor.kind!==(t.kind^1)||donor.stage<3||t.stage<3||t.graft!==undefined||t.attempt===d||!Object.keys(t.years).length)return;
   t.attempt=d;
   if(t.water===d&&donor.water===d)t.graft=donor.kind;
  }else if(op==='water'){
   if(t.water===d)return;t.water=d;t.care|=1;
  }else{
   const bit=({feed:2,trim:4,pollinate:8})[op];
   if(!bit||t.stage===7||t.care&bit||op==='pollinate'&&t.stage!==4||op==='feed'&&!pay(5))return;
   if(op==='pollinate'&&bees(s))t.nectar=true;
   t.care|=bit;
  }
  return {patch,hours:1};
 }
 const date=d=>d===undefined?'尚未記錄':'第 '+(d+1)+' 天';
 function picture(parent,code){
  const canvas=Daybook.node(parent,'canvas');
  const draw=sheet=>{
   if(!sheet)return;
   const src=sheet.source,w=src.width/sheet.frames;
   canvas.height=180;canvas.width=Math.round(180*w/src.height);
   canvas.getContext('2d').drawImage(src,0,0,w,src.height,0,0,canvas.width,180);
   canvas.dataset.art=code;canvas.hidden=false;
  };
  canvas.hidden=true;
  const part=typeof ART_MANIFEST!=='undefined'&&ART_MANIFEST.at?.[code];
  if(Assets.get(code))draw(Assets.get(code));
  else if(part)Art.need(part).then(()=>{if(canvas.isConnected)draw(Assets.get(code))});
  return canvas;
 }
 function view(i=0){
  return ({root,s,go,save,say})=>{
   const {node,btn}=Daybook,box=node(root,'section','','db accounts grove'),o=s.orchard||empty(),t=o.beds[i],d=Life.day(s);
   const row=()=>node(box,'div','','db-row');
   const send=(op,a,dog)=>{const out=act(s,op,i,a,dog);
    if(!out)return say('請確認白天工時、金幣、樹況與空位。');
    const msg=op==='pick'?Object.keys(out.patch.inventory).filter(k=>out.patch.inventory[k]>(s.inventory[k]||0)).map(k=>goods[k].name+' × '+(out.patch.inventory[k]-(s.inventory[k]||0))).join('、'):op==='graft'&&out.patch.orchard.beds[i].graft===undefined?'接枝未合，原樹保留。明天先澆兩棵樹再試。':'已完成，花費一小時。';
    save(x=>act(x,op,i,a,dog),view(op==='move'?a:i),msg);
   };
   node(box,'p',Game.clockText()+' · '+s.gold+' 金幣 · 白天每次操作一小時');
   const grid=node(box,'div','','grove-grid');
   o.beds.forEach((v,j)=>{
    const b=btn(grid,'',()=>go(view(j)),'plot-'+j);b.setAttribute('aria-pressed',j===i);
    if(v){
     const img=picture(b,'tree_apple_'+['spring','summer','autumn','winter'][v.stage===7?3:v.stage===4?0:v.stage>=5?2:1]);
     if(v.graft!==undefined&&[4,5,6].includes(v.stage))img.style.filter='hue-rotate('+[36,310,48,325][v.kind>>1]+'deg)';
     img.style.height=(30+Math.min(v.stage,3)*10)+'px';
     node(b,'span',kinds[v.kind]+' · '+stages[v.stage]);
    }else node(b,'span','＋ 空地 '+(j+1));
   });
   const crew=Rota.workers(s,'orchard');
   if(crew.length)node(box,'p',crew.map(id=>DOG_BY_ID[id].name).join('、')+'提醒你，'+(o.beds.some(x=>x?.stage===4&&!(x.care&8))?'有花正等著授粉！':'花開時別忘了來授粉。'));
   if(!t){
    node(box,'h3','第 '+(i+1)+' 區 · 樹苗 30 金幣');
    const kind=node(box,'select','','tree-kind'),pet=node(box,'select','','tree-pet');
    kind.setAttribute('aria-label','樹種');pet.setAttribute('aria-label','紀念犬');
    kinds.forEach((v,j)=>kind.add(new Option(seasons[j>>1]+' · '+v,j)));
    pet.add(new Option('不指定紀念犬',''));s.dogs.forEach(x=>pet.add(new Option('和'+DOG_BY_ID[x.id].name+'一起種',x.id)));
    btn(box,'種下樹苗',()=>send('plant',+kind.value,pet.value),'tree-plant');
   }else{
    node(box,'h3',kinds[t.kind]+' · '+seasons[t.kind>>1]+'季結果 · '+stages[t.stage]);
    node(box,'p',(t.dog?DOG_BY_ID[t.dog].name+'的紀念樹 · ':'')+date(t.planted)+' 種植\n初花 '+date(t.bloom)+' · 初果 '+date(t.fruit));
    if(t.graft!==undefined)node(box,'p','接穗來自'+kinds[t.graft]+' · '+['粉白花／琥珀果','淡紅花／霞紫果','雪白花／金紅果','奶油花／蜜黃果'][t.kind>>1]);
    for(const [y,n] of Object.entries(t.years))node(box,'p','第 '+y+' 年收成 '+n+' 顆');
    const line=row();
    for(const [op,label,off] of [['water','澆水',t.water===d],['feed','施肥 5 金幣',t.stage===7||t.care&2],['trim','修剪',t.stage===7||t.care&4],['pollinate','授粉',t.stage!==4||t.care&8],['pick','採收',!ripe(s,t)]])
     btn(line,label,()=>send(op),'tree-'+op).disabled=!!off;
    const dest=row();
    o.beds.forEach((x,j)=>{
     if(j!==i)btn(dest,(x?'交換 ':'移至 ')+(j+1),()=>send('move',j),'move-'+j);
     if(x?.kind===(t.kind^1)&&x.stage>=3&&t.stage>=3&&Object.keys(t.years).length&&t.graft===undefined)btn(dest,'接第 '+(j+1)+' 棵的枝',()=>send('graft',j),'graft-'+j).disabled=t.attempt===d;
    });
   }
   if(o.beds.length<16)btn(box,'擴建四格 · '+o.beds.length*25+' 金幣',()=>send('expand'),'tree-expand');
   node(box,'p','澆水加快成長。施肥、修剪、授粉各多一顆，澆水配合授粉可得優質果。'+(bees(s)?'蜜蜂會帶來果花蜜。':'花圃有對應的成熟花與蜂箱，授粉可得果花蜜。')+'\n每年收一次。收過果後，可用同季另一種成熟樹嫁接，當天先澆兩棵。');
   node(box,'h3','果色收藏');
   for(const [k,n] of Object.entries(o.album))node(box,'p',kinds[k]+' · 初收'+(n&2?' · 優質':'')+(n&4?' · 特殊果色':''));
  };
 }
 return {picture,goods,restore,nightly,act,view,kinds};
})();
Life.register(FruitGrove);
