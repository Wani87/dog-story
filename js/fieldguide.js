// 按遊戲曆推導出沒，不推進亂數、不寫入尚未觀察的動物。
const FieldGuide=(()=>{
 const places=['草地','森林','河岸','海岸'],times=['全天','清晨','夜間','雨後','雪地','退潮','航行'];
 const tools=['足跡尺','聽音筒','望遠鏡','放大鏡'],moves=['嗅了嗅地面','側耳注視','帶你繞到下風處','趴下安靜等待'];
 const rows=[
  ['野兔','🐇',-1,0,0,'兩大兩小的跳印','輕啃嫩草','雙耳一起轉向風聲'],
  ['麻雀','🐦',0,1,1,'啾啾，啾啾','在樹枝間跳躍','銜草修巢'],
  ['刺蝟','🦔',2,2,3,'落葉下的小巢','翻找落葉','縮成帶刺的球'],
  ['田鼠','🐁',3,4,0,'雪面細小腳印','穿過草洞','把種子藏進雪下'],
  ['白鷺鷥','🪶',1,1,2,'一根白羽毛','涉水尋魚','展開雪白雙翼'],
  ['青蛙','🐸',-1,3,1,'呱、呱呱','躲在濕葉底下','鼓起圓圓的鳴囊'],
  ['松鼠','🐿️',2,0,3,'咬過的松果','沿樹幹攀爬','用尾巴蓋住松果'],
  ['梅花鹿','🦌',0,1,0,'成對的蹄印','在林緣吃草','回頭招呼小鹿'],
  ['貓頭鷹','🦉',-1,2,1,'咕嗚、咕嗚','守著樹洞','無聲地滑翔'],
  ['啄木鳥','🪶',1,0,1,'篤篤篤的敲擊聲','沿樹皮找蟲','叩出一串急促節拍'],
  ['狐狸','🦊',3,4,0,'雪上一串直線足跡','在雪地覓食','一頭跳進鬆雪'],
  ['飛鼠','🐿️',2,2,2,'高處的樹洞','沿枝移動','張開飛膜滑向鄰樹'],
  ['水獺','🦦',-1,1,0,'五趾蹼印','順流游泳','仰漂玩小石頭'],
  ['翠鳥','🐦',0,0,2,'一點藍綠羽光','停在枝梢','俯衝入水'],
  ['烏龜','🐢',-1,0,3,'濕沙上的拖痕','趴在石上曬背','伸長脖子打呵欠'],
  ['野鴨','🦆',3,0,1,'嘎嘎，水面有回音','在岸邊理羽','倒立鑽進水裡'],
  ['蜻蜓','🪽',1,3,3,'透明的翅脈','低飛巡岸','尾端輕點水面'],
  ['螢火蟲','✨',1,2,2,'草梢微弱的螢光','沿蘆葦飛行','整群同時閃爍'],
  ['海鷗','🪶',-1,0,1,'海風中的長叫聲','在港口盤旋','迎風懸停'],
  ['寄居蟹','🐚',0,5,3,'會移動的螺殼','在潮池覓食','試穿另一只空殼'],
  ['海龜','🐢',1,6,2,'海面的圓形波紋','浮上來換氣','伸出前鰭划水'],
  ['海豚','🐬',-1,6,1,'短短的哨聲','追逐船尾浪花','躍出海面翻身'],
  ['海星','⭐',2,5,3,'礁石上的星形印記','緩慢爬行','翻回正面'],
  ['海豹','🦭',3,1,2,'礁岩上的灰影','靠在一起取暖','舉起前鰭打招呼']
 ];
 const habitat=i=>Math.floor(i/6);
 const condition=i=>(rows[i][2]<0?'四季':CONFIG.SEASONS[rows[i][2]]+'季')+' · '+times[rows[i][3]];
 function access(s,h){
  return [true,!!s.flags.seen_forest,!!s.flags.seen_forest||s.civic?.[1]?.opened!==undefined,!!s.coast][h];
 }
 function nearby(s,i){
  if(i===0&&s.orchard?.beds.some(Boolean))return '果園草叢';
  if([1,5].includes(i)&&s.garden?.beds.some(Boolean))return '花圃旁';
  if(i===2&&s.civic?.[2]?.opened!==undefined)return '小狗公園';
  if(habitat(i)===2&&s.civic?.[1]?.opened!==undefined)return '河岸步道';
  return places[habitat(i)];
 }
 function qualifies(s,i){
  const [,,season,t]=rows[i];
  if(!access(s,habitat(i))||season>=0&&Wild.season(s)!==season)return false;
  const d=Life.day(s)-1,m=CONFIG.DAYS_PER_MONTH,y=m*CONFIG.MONTHS_PER_YEAR,prev={...s,year:1+Math.floor(d/y),month:1+Math.floor(d%y/m),day:1+d%m};
  return [true,s.hour<10,s.hour>=18,d>=0&&Meadow.weather(prev)==='雨'&&Meadow.weather(s)!=='雨',Meadow.weather(s)==='雪',Coast.tide(s)&&!s.coast?.trip,!!s.coast?.trip][t];
 }
 function visible(s,h){
  const start=(Life.day(s)+Math.floor(s.hour))%6;
  return Array.from({length:6},(_,j)=>6*h+(start+j)%6).filter(i=>qualifies(s,i)).slice(0,3);
 }
 const distance=i=>[0,3].includes(rows[i][4])?'近看痕跡':'遠觀';
 function act(s,i,id,tool,range,waited){
  if(typeof id!=='string'||!Life.valid(i,23)||!visible(s,habitat(i)).includes(i)||!waited||tool!==rows[i][4]||range!==distance(i)||id&&!Dogs.owned(s,id))return;
  const d=Life.day(s),old=s.nature?.[i];if(old?.last===d)return;
  const r=old||{first:d,place:nearby(s,i),dog:id,condition:condition(i)+' · '+Meadow.weather(s)+' · '+s.hour+' 時',behavior:rows[i][6],count:0,note:''};
  const next={...r,last:d,count:r.count+1};
  if(id||r.count)next.special=rows[i][7];
  return {patch:{nature:{...s.nature,[i]:next}}};
 }
 function edit(s,i,text){
  const r=s.nature?.[i];if(!r||typeof text!=='string'||text.length>120)return;
  return {patch:{nature:{...s.nature,[i]:{...r,note:text.trim()}}}};
 }
 function restore(s){
  if(s.nature===undefined)return;
  if(!s.nature||Array.isArray(s.nature)||typeof s.nature!=='object'||!Object.entries(s.nature).every(([k,r])=>
   String(+k)===k&&Life.valid(+k,23)&&r&&Life.valid(r.last,Life.day(s))&&Life.valid(r.first,r.last)&&Life.valid(r.count,r.last-r.first+1)&&r.count>0&&
   (!r.dog||Dogs.owned(s,r.dog))&&[r.note,r.condition,r.place,r.behavior,r.special??''].every(x=>typeof x==='string'&&x.length<=120)))throw Error('自然觀察紀錄異常');
 }
 function view(h=0,selected=-1,book=false){
  return ({s,root,go,save,say,signal,live})=>{
   const {node,btn}=Daybook,box=node(root,'section','','db accounts nature'),nav=node(box,'div','','db-row');
   places.forEach((p,i)=>btn(nav,(i===h?'✓ ':'')+p,()=>go(view(i,-1,book)),'habitat-'+i));
   btn(nav,book?'回到野外':'手帳 '+Object.keys(s.nature||{}).length+'/24',()=>go(view(h,-1,!book)),'guide-book');
   if(book){
    rows.forEach(([name],i)=>{
     if(habitat(i)!==h)return;
     const r=s.nature?.[i],card=node(box,'details');card.open=selected===i;
     node(card,'summary',name+' · '+(r?r.count+' 次':condition(i)));
     if(!r){node(card,'p',rows[i][5]+' · '+tools[rows[i][4]]+' · '+distance(i));return}
     node(card,'p','首次 · 第 '+(r.first+1)+' 天 · '+r.place+' · '+(DOG_BY_ID[r.dog]?.name||'獨自觀察')+'\n'+r.condition+'\n'+r.behavior+' · '+(r.special||'下次再來看看特殊動作'));
     const note=node(card,'textarea');note.maxLength=120;note.value=r.note;note.setAttribute('aria-label',name+'筆記');
     btn(card,'保存筆記',()=>save(x=>edit(x,i,note.value),view(h,i,true),'已記在手帳。'),'save-note-'+i);
    });return;
   }
   node(box,'p',Game.dateText()+' · '+Game.clockText()+' · '+Meadow.weather(s));
   if(!access(s,h))return node(box,'p',h===3?'修好船後可觀察海岸。':'先去森林走走，河岸也可從共建步道開放。');
   const list=visible(s,h);
   const scene=node(box,'div','','v-project'+(s.hour>=18?' evening':''));
   FruitGrove.picture(scene,['farm_lavender_row','tree_pine','river_reeds','river_boat'][h]);
   const tracks=node(box,'div','','db-row');
   for(const i of list)btn(tracks,rows[i][5]+(s.nature?.[i]?.last===Life.day(s)?' ✓':''),()=>go(view(h,i)),'trail-'+i);
   if(!list.includes(selected))return node(box,'p',list.length?'選一條線索，保持距離，不必捕捉。':'這裡很安靜。手帳列有各季線索，換個時段再來吧。');
   const i=selected,a=rows[i],prior=s.nature?.[i];
   node(box,'h3',nearby(s,i)+' · '+a[5]);
   if(a[4]===1)btn(box,'聽聽線索 · '+a[5],()=>{Sound.play('wildCall',i);say(a[5])},'guide-call');
   function select(label,options){
    const e=node(node(box,'label',label),'select');
    for(const [v,n] of options)e.add(new Option(n,v));return e;
   }
   const pet=select('陪伴犬',[...s.dogs.map(x=>[x.id,DOG_BY_ID[x.id].name]),['','獨自觀察']]);
   const range=select('距離',['近看痕跡','遠觀'].map(x=>[x,x])),tool=select('工具',tools.map((x,j)=>[j,x]));
   const tip=node(box,'p'),face=node(scene,'span');
   const hint=()=>{
    face.replaceChildren();
    if(pet.value){
     const id=pet.value,dog=Dogs.owned(s,id),thumb=DogUI.thumb(id,64,0,dog.shiny);
     face.append(thumb);
     const key=['sniff','look','walk','lie'][a[4]];
     if(!dog.shiny)Art.needPoses(key==='walk'?'gait':'life',id).then(async pack=>{
      if(!pack?.[key]||!live())return;
      const im=new Image();im.src=pack[key];await im.decode();
      if(live()&&thumb.isConnected){
       const ctx=thumb.getContext('2d');ctx.clearRect(0,0,64,64);
       ctx.drawImage(im,0,0,im.width/2,im.height,0,0,64,64);
      }
     }).catch(()=>{});
    }
    tip.textContent=(pet.value?DOG_BY_ID[pet.value].name+moves[a[4]]+'。':'')+'試試'+tools[a[4]]+'，'+distance(i)+'。';
   };pet.onchange=hint;hint();
   if(prior?.last===Life.day(s)){node(scene,'span',a[1],'sighting');return node(box,'p',a[0]+' · '+(prior.special||prior.behavior)+'，今天已記錄。')}
   const wait=btn(box,'安靜等候',()=>{
    if(range.value!==distance(i)||+tool.value!==a[4])return say('先調整距離和工具。');
    wait.disabled=pet.disabled=range.disabled=tool.disabled=true;say('停下腳步，等一等……');
    const timer=setTimeout(()=>{
     if(!live())return;
     node(scene,'span',a[1],'sighting');say(a[0]+' · '+a[6]);
     tip.textContent=a[0]+' · '+a[6]+(pet.value||prior?'，'+a[7]:'');
     const commit=x=>act(x,i,pet.value,+tool.value,range.value,true);
     btn(box,'記入手帳',()=>save(commit,view(h,i,true),'記下了'+a[0]+'的蹤跡。'),'guide-record');
    },900);
    signal.addEventListener('abort',()=>clearTimeout(timer),{once:true});
   },'guide-wait');
  };
 }
 return {rows,visible,act,edit,restore,view};
})();
Life.register(FieldGuide);
