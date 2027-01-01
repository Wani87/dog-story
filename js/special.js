// 挑戰只保存可重播的選擇。正式進度唯一入口為領取紀念。
const Special=(()=>{
 const stories=[
  ['重新出發的小牧場','開墾荒地','田地','荒草間露出第一道田埂，門前終於有了一條回家的路。'],
  ['只有一隻小狗的春天','默契練習','默契','一聲短哨，小狗穿過春草，把迷路的小羊帶回家。'],
  ['七日村莊宴會','擺設長桌','宴席','最後一張椅子留給牧犬，奶奶端來一碗溫熱的湯。'],
  ['夏日水果祭','採摘果籃','展品','孩子們選了最香的水果，做成一整排彩色冰棒。'],
  ['秋季大豐收','收割穀物','糧倉','滿載的木車穿過金黃麥田，大家交換了明年的種子。'],
  ['冬日物資準備','整理柴火','物資','雪夜裡，每一扇窗都亮著暖黃的燈。'],
  ['迷路的小狗','沿足跡尋找','線索','灌木叢裡傳來兩聲輕吠，走失的小狗終於聽見了你。'],
  ['無名小店的第一週','接待客人','口碑','第一位客人又來了，這次還帶了整家人。'],
  ['牧犬訓練營','牧羊演練','訓練','小羊排著隊走進柵欄，訓練師別上了一枚新胸章。'],
  ['山海探索隊','踏查路線','見聞','山頂找到的貝殼，和海岸的傳說接在了一起。'],
  ['村莊修復計畫','修補木橋','工程','第一部運糧車平安過橋，橋頭響起一片掌聲。'],
  ['四季牧犬物語','照料四季牧場','回憶','從春天到冬天，每一頁都有並肩前行的腳印。']
 ];
 const awards=['徽章','相框','圖紙','工作紀念','稱號','故事插頁'];
 const levels=['悠閒','標準','進階'];
 const key=()=>CONFIG.SAVE_KEY+'_special_v1';
 const dogNames=['shiba_sakura','collie_basket','collie_apple','cocker_cherry'];
 const rotations=[
  ['晴','番茄','番茄湯','溪谷','貝殼'],['雨','玉米','玉米餅','松林','松果'],
  ['多雲','南瓜','南瓜派','海灘','海星'],['雪','甘藍','甘藍煎餅','山麓','礦石']
 ];
 const valid=(i,n)=>Number.isInteger(i)&&i>=0&&i<n;
 function initial(id,difficulty,seed){
  if(!valid(id,12)||!valid(difficulty,3)||!valid(seed,4))return null;
  const variant=(seed+id)%4,[weather,crop,dish,site,find]=rotations[variant];
  const focus=['plant','dog','meal','make','plant','make','trail','order','dog','trail','make','all'][id];
  return {id,difficulty,seed,weather,crop,dish,site,find,focus,dog:dogNames[(seed+id*3)%4],
   goal:[12,19,26][difficulty]+seed,limit:7,day:1,left:3,stock:2,coins:[16,10,6][difficulty],score:0,used:0,spent:0,
   order:2+(seed%2),rating:0,help:0,planted:0,counts:{},state:'playing',bonus:false};
 }
 function actions(r){
  const {crop,dish,weather,stock,coins,order,site,find,focus,id}=r;
  return {
   plant:['種植'+crop+' · 明早收 '+(weather==='雨'?5:4),0,0,1],
   buy:['採買 3 份'+crop,0,3,0],
   order:['交付委託 · 回饋 5 金幣',order,0,4],
   make:['加工'+crop+'乾',2,0,4],
   soup:['煮蔬菜湯',1,0,2],
   dish:['料理'+dish,3,0,6],
   dog:[['巡田','找球','迎賓','提果籃','運穀物','巡倉','嗅聞','招呼客人','趕羊','帶路','運木料','看守'][id]+' · 小狗協助',0,0,1],
   trail:['到'+site+'尋找'+find+' · 帶回 1 份材料',0,0,1],
   task:[stories[id][1],1,0,3],
   rest:['休息到隔天',0,0,0]
  };
 }
 function step(r,k){
  if(!r||r.state!=='playing'||!Object.hasOwn(actions(r),k))return null;
  const [,n,gold,points]=actions(r)[k];
  if(r.stock<n||r.coins<gold)return null;
  const c={...r.counts,[k]:(r.counts[k]||0)+1},v={...r,counts:c,stock:r.stock-n,used:r.used+n,coins:r.coins-gold,spent:r.spent+gold,left:r.left-1};
  const type=['dish','soup'].includes(k)?'meal':k;
  if(type==='meal')v.rating=Math.max(v.rating,k==='dish'?3:1);
  if(k==='plant')v.planted+=r.weather==='雨'?5:4;
  if(k==='buy')v.stock+=3;
  if(k==='order')v.coins+=5;
  if(k==='trail')v.stock++;
  if(k==='dog')v.help++;
  // 每篇有不同的行動組合與加分條件。
  const combo=[k==='task'&&r.planted,k==='dog'&&r.counts.plant,k==='dish'&&r.counts.soup,
   k==='make'&&r.counts.plant,k==='plant'&&r.counts.dog,k==='make'&&r.stock>=4,
   k==='trail'&&r.counts.dog,k==='order'&&r.counts.make,k==='task'&&r.help>=2,
   k==='trail'&&r.help,k==='task'&&r.counts.make,k==='task'&&r.rating];
  v.score+=points+Number(type===r.focus)+(combo[r.id]?2:0);
  const required=r.focus==='all'?!!(c.plant&&c.dog&&c.trail&&v.rating):r.focus==='meal'?v.rating>0:!!c[r.focus];
  v.bonus=v.help>=2&&v.spent===0;
  if(required&&v.score>=v.goal)v.state='won';
  else if(!v.left||k==='rest'){
   if(v.day===v.limit)v.state='lost';
   else{v.day++;v.left=3;v.stock+=v.planted;v.planted=0}
  }
  return v;
 }
 function replay(p){
  if(!Array.isArray(p?.moves)||p.moves.length>21)return null;
  let r=initial(p.id,p.difficulty,p.seed);
  for(const k of p.moves)if(!(r=step(r,k)))return null;
  return r;
 }
 const slot=r=>r.id+'-'+r.difficulty;
 function record(old,r){
  return {days:Math.min(old?.days??99,r.day),spent:Math.min(old?.spent??Infinity,r.spent),used:Math.min(old?.used??Infinity,r.used),rating:Math.max(old?.rating||0,r.rating),
   bonus:r.bonus||!!old?.bonus,dogs:[...new Set([...(old?.dogs||[]),r.dog])],wins:(old?.wins||0)+1};
 }
 function read(){
  const raw=localStorage.getItem(key());
  const b=raw===null?{version:1,turn:0,records:{},active:null}:JSON.parse(raw);
  if(b.version!==1||!Number.isSafeInteger(b.turn)||b.turn<0||!b.records||typeof b.records!=='object'||Array.isArray(b.records)||b.active!==null&&!replay(b.active))throw Error('挑戰紀錄異常');
  for(const [k,v] of Object.entries(b.records)){
   if(!/^(?:[0-9]|1[01])-[0-2]$/.test(k)||!v||!Array.isArray(v.dogs)||!v.dogs.every(id=>dogNames.includes(id))||
    ![v.wins,v.days,v.rating,v.spent,v.used].every(n=>Number.isSafeInteger(n)&&n>=0)||!v.wins||v.days<1||v.days>7)throw Error('最佳紀錄異常');
  }
  return {raw,b};
 }
 function update(raw,op,id,difficulty){
  if(!Game.canWrite()||Game.committing)return false;
  const data=read(),b=data.b;if(raw!==data.raw)return false;
  const a=b.active,r=a&&replay(a);
  if(op==='start'&&!a&&initial(id,difficulty,b.turn%4)){
   b.active={id,difficulty,seed:b.turn%4,moves:[]};b.turn++;
  }else if(op==='retry'&&r&&r.state!=='playing')a.moves=[];
  else if(op==='leave'&&r)b.active=null;
  else if(op==='play'&&r){
   const next=step(r,id);if(!next)return false;
   a.moves.push(id);
   if(next.state==='won')b.records[slot(next)]=record(b.records[slot(next)],next);
  }else return false;
  const next=JSON.stringify(b);localStorage.setItem(key(),next);return localStorage.getItem(key())===next;
 }
 function claim(s,id){
  if(!valid(id,12)||s.specialAwards?.[id]||!Game.canWrite())return;
  const {records}=read().b;
  if(!levels.some((_,d)=>records[id+'-'+d]?.wins>0))return;
  return {patch:{specialAwards:{...s.specialAwards,[id]:true}}};
 }
 function restore(s){
  const a=s.specialAwards;
  if(a!==undefined&&(!a||typeof a!=='object'||Array.isArray(a)||!Object.entries(a).every(([k,v])=>String(+k)===k&&valid(+k,12)&&v===true)))throw Error('特別篇紀念異常');
 }
 function view(id=0,difficulty=1,confirm=false){
  return ({root,s,save,go,say,live})=>{
   const {node,btn}=Daybook,box=node(root,'section','','db accounts episode'),row=()=>node(box,'div','','db-row');
   let data;
   try{data=read()}catch{return node(box,'p','無法讀取本機特別篇，請確認瀏覽器儲存空間。既有紀錄已保留。')}
   const {raw,b}=data,a=b.active,r=a&&replay(a);
   if(a){id=a.id;difficulty=a.difficulty}
   const [title,task,unit,story]=stories[id];
   const playing=r?.state==='playing'&&!confirm;
   function run(op,k){
    if(!live())return;
    try{
     if(!update(raw,op,k??id,difficulty))return go(view(id,difficulty),'進度已改變，請重新確認。');
     const pos=root.scrollTop;
     const after=op==='play'&&step(r,k);
     go(view(id,difficulty),after?actions(r)[k][0]+' · '+unit+' ＋'+(after.score-r.score):'');
     if(after?.state==='playing')root.scrollTop=pos;
    }catch{say('無法保存本機挑戰，沒有扣除資源，請檢查儲存空間。')}
   }
   if(!a){
    const select=node(box,'select','','episode-list');select.setAttribute('aria-label','特別篇題目');
    stories.forEach(([label],i)=>select.add(new Option((i+1)+' · '+label+(s.specialAwards?.[i]?' ✓':''),i)));
    select.value=id;select.onchange=()=>go(view(+select.value,difficulty));
    const tabs=row();levels.forEach((name,i)=>btn(tabs,(i===difficulty?'✓ ':'')+name,()=>go(view(id,i)),'difficulty-'+i));
    node(box,'p','七天，每天三次行動。進度只留在這個瀏覽器，與牧場資源分開。關閉可續玩。');
   }
   const current=r||initial(id,difficulty,b.turn%4),{goal,weather,crop,order,dish,site,find,focus,dog}=current;
   node(box,'h3',title+' · '+levels[difficulty]);
   const who=row();who.append(DogUI.thumb(dog,playing?44:64));node(who,'strong',DOG_BY_ID[dog].name+' · '+weather+' · '+crop);
   const target={plant:'種植',dog:'小狗協助',meal:'任一料理',make:'加工',order:'交付委託',trail:'探索',all:'種植、犬隻協助、探索和料理各一次'}[focus];
   const guide=playing?node(box,'details'):box;
   if(playing)node(guide,'summary','條件 · '+target+' ｜ 查看規則');
   node(guide,'p',unit+'達 '+goal+' 分，並完成'+target+'。額外目標為零支出且小狗協助兩次。\n委託用 '+order+' 份材料，特餐為'+dish+'，探索'+site+'找'+find+'。');
   if(!a)btn(box,'開始挑戰',()=>run('start'),'episode-start');
   else if(confirm){
    node(box,'p','放棄這一局？已完成的最佳紀錄與紀念會保留。');
    btn(box,'確定放棄',()=>run('leave'),'episode-abandon');btn(box,'繼續挑戰',()=>go(view(id,difficulty)));
   }else if(r.state==='playing'){
    node(box,'strong','第 '+r.day+' / 7 天 · 剩 '+r.left+' 次 · '+unit+' '+r.score+' / '+goal);
    node(box,'p','材料 '+r.stock+' · 金幣 '+r.coins+' · 明早收成 '+r.planted+'\n小狗協助 '+r.help+' 次 · 支出 '+r.spent+' · 用料 '+r.used+' · 料理 '+r.rating+' 星');
    node(guide,'p','搭配加分 · '+['播種當天開墾','種過田後找球','先煮湯再做特餐','種植後加工','運穀後種植','備足四份再加工','嗅聞後探索','加工後交付','趕羊兩次後演練','帶路後探索','加工後修橋','料理後照料'][id]+'，多得 2 分。');
    const progress=node(box,'progress');progress.max=goal;progress.value=Math.min(goal,r.score);progress.setAttribute('aria-label',unit);
    const menu=row();menu.classList.add('episode-choices');
    for(const [k,[label,n,g,p]] of Object.entries(actions(r))){
     const next=step(r,k);
     btn(menu,label+(n?' · 用 '+n+' 份':'')+(g?' · 花 '+g+' 金':'')+(p?' ＋'+(next?next.score-r.score:p):''),()=>run('play',k),'do-'+k).disabled=!next;
    }
    btn(box,'放棄本局',()=>go(view(id,difficulty,true)),'episode-quit');
   }else{
    node(box,'h3',r.state==='won'?'完成挑戰！':'七天結束 · 再試一次吧');
    node(box,'p',r.day+' 天 · '+r.score+' 分 · '+(r.bonus?'額外目標達成':'還可挑戰額外目標'));
    btn(box,'原條件重試',()=>run('retry'),'episode-retry');btn(box,'回到選題',()=>run('leave'),'episode-done');
   }
   const best=b.records[id+'-'+difficulty];
   if(best)node(box,'p','完成 '+best.wins+' 次 · 最快 '+best.days+' 天 · 最低支出 '+best.spent+' · 最少用料 '+best.used+' · 料理 '+best.rating+' 星'+(best.bonus?' · 額外目標 ✓':'')+'\n'+best.dogs.map(k=>DOG_BY_ID[k].name).join('、'));
   const reward=awards[id%6];
   if(s.specialAwards?.[id]){
    node(box,'h3',reward+' · '+title);node(box,'p',story);
    if(id%6===2){
     FruitGrove.picture(box,id===2?'farm_picnic_set':'farm_gazebo');
     node(box,'p',id===2?'野餐桌配置圖 · 長桌靠近草地，兩邊留給來客。':'橋邊休息亭配置圖 · 面河放長凳，留出通道。');
    }
    if(id%6===0)node(box,'strong','🏅 '+unit+'徽章');
    if(id%6===5){
     const page=node(box,'article');FruitGrove.picture(page,id===5?'tree_pine_snow':'farm_house');
     node(page,'strong',id===5?'冬日插頁 · 雪中的燈火':'四季插頁 · 回到家了');
    }
    if(id%6===1)node(box,'p','已開放牧場攝影的「'+title+'」相框。');
    if(id%6===3)node(box,'p','工作紀念 · '+task+' · '+unit+'好夥伴');
    if(id%6===4)node(box,'p','可從稱號頁配戴「'+title+'」。');
   }else if(levels.some((_,d)=>b.records[id+'-'+d]))btn(box,'領取到牧場 · '+reward,()=>save(x=>claim(x,id),view(id,difficulty),'紀念已保存。'),'episode-claim');
   else node(box,'p','完成後可領取紀念 · '+reward);
  };
 }
 return {stories,key,initial,step,replay,read,update,claim,restore,view};
})();
Life.register(Special);
