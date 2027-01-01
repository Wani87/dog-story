// 攝影只持有暫時的畫布與表單。場景照使用遊戲畫面，主題佈景使用原場景素材。
const Postcard=(()=>{
 const seasons=['spring','summer','autumn','winter'];
 const poses={sit:'坐好',lie:'趴下',hello:'開心',tail:'搖尾',sleep:'睡覺',look:'看主人',ball:'叼球',pair:'熟伴相望'};
 const frames=['無框','春櫻','夏海','秋葉','冬雪','腳印','木質','節慶','冠軍','年度'];
 const colors=['','#f8c1cf','#94dcd5','#efbd72','#d5eff9','#ffe4b4','#ae7746','#ed9971','#eecc69','#e2ceaf','#d5eba5','#f7c28a'];
 function settings(s){
  const season=seasons[Wild.season(s)],forest=s.flags.seen_forest||World.area==='forest',town=s.flags.seen_village||World.area==='village';
  const island=s.coast&&Coast.routes.some((_,i)=>i>=2&&Isles.unlocked(s.coast,i));
  const scenes=[
   ['實景 · 目前鏡頭',true,'live'],
   ['牧場',true,'farm_windmill','farm_fence','farm_sheep_stand'],
   ['農田',true,'farm_scarecrow','farm_hay_cart','farm_sunflower_row'],
   ['畜舍',s.ranch,'farm_barn','farm_cow','farm_hay_bale'],
   ['花園',s.garden,'farm_rose_arch','farm_lavender_row','town_flowerbed'],
   ['果園',s.orchard,'tree_apple_'+season,'farm_apple_crates','tree_apple_'+season],
   ['住宅',s.home,({house:'farm_house_medium',large:'farm_house_large'})[s.home?.type]||'farm_house','farm_clothesline','farm_doghouse'],
   ['村莊',town,'village_fountain','house_mayor','town_banner'],
   ['森林',forest,'forest_elder_tree_'+season,'tree_pine','forest_mushroom_big'],
   ['河岸',forest||s.civic?.[1]?.opened!==undefined,'forest_bridge','river_reeds','river_boat'],
   ['礦洞入口',s.mine||s.depths,'cave_entry'],
   ['海灘',s.coast,'shore_beach'],
   ['海島',island,'shore_bay'],
   ['節慶',town&&(Fairs.active(s)||Object.keys(s.fairs||{}).length),'village_stage','town_banner','town_cart'],
   ['小狗公園',s.dogs.length||s.civic?.[2]?.opened!==undefined,'park_'+season]
  ];
  const won=s.streak>0||s.dogs.some(d=>d.honor)||Object.values(s.farmYears||{}).some(y=>Object.values(y.races||{}).some(x=>x.win));
  const memories=[['首犬相遇',s.dogs.length],['大賽奪冠',won],['搬進新居',s.home],['紀念樹初果',s.orchard?.beds.some(t=>t?.dog&&t.fruit!==undefined)],['村莊共建',s.civic&&Civic.level(s)&&Civic.plans.some((_,i)=>s.civic[i]?.opened!==undefined)],['全犬集合',DOGS.every(d=>Dogs.owned(s,d.id))],['滿心信賴',s.dogs.some(d=>d.trust===100)],['第五年',s.year>=5],['第十年',s.year>=10]];
  return {scenes,memories};
 }
 async function decode(src){
  if(!src)return null;
  const im=new Image();im.src=src;await im.decode();return im;
 }
 async function material(code){
  if(/^(shore_|park_|cave_)/.test(code))return {source:await decode(await Art.pic(code)),frames:1};
  const part=typeof ART_MANIFEST!=='undefined'&&ART_MANIFEST.at?.[code];
  if(!Assets.get(code)&&part)await Art.need(part);
  return Assets.get(code);
 }
 async function portrait(d,pose){
  if(!d)return;
  await Art.needDog(d.id);
  if(pose!=='sit'&&!d.shiny){
   const pack=await Art.needPoses('life',d.id).catch(()=>null);
   if(pack?.[pose])return {source:await decode(pack[pose]),frames:2,frame:['tail','look','hello'].includes(pose)?1:0};
  }
  const sheet=Assets.get(Assets.dogSheetName(d.id,d.shiny));
  return {...sheet,frame:pose==='hello'?2:0,fallback:pose!=='sit'};
 }
 function view({s,root,dlg,live,signal,say}){
  const {node,btn}=Daybook,{scenes,memories}=settings(s),box=node(root,'section','','db accounts postcard');
  const paper=node(box,'canvas','','post-preview'),controls=node(box,'div','','post-controls');
  paper.setAttribute('aria-label','明信片預覽');dlg.classList.add('studio');
  let shutter;
  try{shutter=World.freezePhoto()}catch(e){say('無法取得目前畫面，請重新開啟。');return}
  let version=0,linkUrl='',closed=false;
  const release=()=>{
   if(closed)return;closed=true;version++;observer.disconnect();shutter.release();paper.width=paper.height=0;
   if(linkUrl)URL.revokeObjectURL(linkUrl);
  };
  const observer=new MutationObserver(()=>{if(!dlg.isConnected)release()});
  observer.observe(document.body,{childList:true});signal.addEventListener('abort',release,{once:true});
  window.addEventListener('pagehide',()=>{release();dlg.close()},{once:true,signal});
  const field=(label,tag,k)=>node(node(controls,'label',label),tag,'','post-'+k);
  function select(label,k,options){
   const e=field(label,'select',k);
   for(const [v,title,off] of options){const opt=new Option(title,v);opt.disabled=!!off;e.add(opt)}
   return e;
  }
  function input(label,k,value='',limit=25){
   const e=field(label,'input',k);e.value=value;e.maxLength=limit;return e;
  }
  function slide(label,k,value,min=0,max=100){
   const e=field(label,'input',k);e.type='range';e.min=min;e.max=max;e.value=value;return e;
  }
  const numbered=list=>list.map((v,i)=>[i,v]);
  const place=select('取景','place',scenes.map(([title,on],i)=>[i,title+(on?'':' · 未開放'),!on]));
  const pet=select('主角','dog',[['','只拍風景'],...s.dogs.map(d=>[d.id,DOG_BY_ID[d.id].name])]);
  const pose=select('表情','pose',Object.entries(poses));
  const aspect=select('比例','ratio',[[1.5,'橫幅 3:2'],[1,'正方形'],[2/3,'直幅 2:3'],[16/9,'寬景 16:9']]);
  const quality=select('長邊','size',[[1440,'1440 像素'],[720,'720 像素 · 省記憶體']]);
  const zoom=slide('遠近','zoom',100,100,200),pan=slide('左右取景','pan',50),tilt=slide('上下取景','tilt',50);
  const x=slide('左右站位','x',50,15,85),y=slide('前後站位','y',78,48,92);
  const border=select('相框','frame',[...numbered(frames),...[1,7].flatMap((id,i)=>s.specialAwards?.[id]?[[10+i,Special.stories[id][0]]]:[])]);border.value=Wild.season(s)+1;
  const occasion=select('留念','memory',[['','自由題字'],...memories.map(([label,on])=>[label,label+(on?'':' · 未達成'),!on])]);
  const title=input('標題','title','',22),message=input('題字','message','',50);
  const stamps=['牧場名','犬名','日期','季節'].map((text,i)=>{
   const el=field(text,'input','stamp-'+i);el.type='checkbox';el.checked=true;return el;
  });
  const actions=node(box,'div','','db-row');
  const preview=btn(actions,'隱藏介面',()=>{dlg.classList.add('clean');paper.focus()},'post-hide');
  paper.tabIndex=0;paper.onclick=()=>dlg.classList.remove('clean');
  paper.onkeydown=e=>{if(e.key==='Enter'||e.key===' ')paper.click()};
  const download=btn(actions,'下載 PNG',()=>{
   if(!live()||closed||download.disabled)return;
   const token=version;
   paper.toBlob(blob=>{
    if(!blob||!live()||token!==version||closed)return;
    if(linkUrl)URL.revokeObjectURL(linkUrl);
    linkUrl=URL.createObjectURL(blob);
    const link=document.createElement('a');link.href=linkUrl;link.download='四季牧犬物語-'+(Life.day(s)+1)+'.png';link.click();
   },'image/png');
  },'post-save');
  btn(actions,'取消',()=>dlg.close(),'post-cancel');
  node(box,'p','實景可裁切眼前畫面，其他景點用牧場素材布景。點照片恢復介面。只下載到本機，不儲存照片或題字。');
  const cache=new Map();signal.addEventListener('abort',()=>cache.clear(),{once:true});
  const load=(key,fn)=>{if(!cache.has(key))cache.set(key,fn());return cache.get(key)};
  async function draw(){
   const token=++version;download.disabled=true;preview.disabled=true;
   const d=Dogs.owned(s,pet.value),pal=d&&s.dogs.find(o=>o!==d&&Pals.isPal(s,d.id,o.id));
   pose.querySelector('[value=pair]').disabled=!pal;
   if(!pal&&pose.value==='pair')pose.value='sit';
   pose.disabled=x.disabled=y.disabled=!d;
   const friend=pose.value==='pair'?pal:null;
   const [,,code,...props]=scenes[+place.value],actual=code==='live';
   try{
    const [assets,dog,peer]=await Promise.all([
     actual?[]:Promise.all([code,...props].map(k=>load(k,()=>material(k)))),
     d&&load('pose-'+d.id+'-'+pose.value,()=>portrait(d,friend?'look':pose.value)),friend&&load('peer-'+friend.id,()=>portrait(friend,'hello'))
    ]);
    if(closed||token!==version||!live())return;
    const ratio=+aspect.value,size=+quality.value,w=paper.width=Math.round(size*Math.min(1,ratio)),h=paper.height=Math.round(size/Math.max(1,ratio));
    const g=paper.getContext('2d'),u=Math.min(w,h),f=+border.value,z=+zoom.value/100;
    function sprite(a,cx,base,height,mirror=false){
     if(!a?.source)return;
     const im=a.source,sw=im.width/a.frames,sh=im.height;
     height=Math.min(height,.49*w*sh/sw);const width=height*sw/sh;
     g.save();g.translate(cx,base);if(mirror)g.scale(-1,1);
     g.drawImage(im,sw*(a.frame||0),0,sw,sh,-width/2,-height,width,height);g.restore();
    }
    function cover(im){
     const scale=Math.max(w/im.width,h/im.height)*z;
     g.drawImage(im,(w-im.width*scale)*pan.value/100,(h-im.height*scale)*tilt.value/100,im.width*scale,im.height*scale);
    }
    if(actual)cover(shutter.image);
    else if(!props.length&&assets[0]?.source)cover(assets[0].source);
    else{
     const sky=g.createLinearGradient(0,0,0,h),season=Wild.season(s);
     sky.addColorStop(0,'#9bcfe2');sky.addColorStop(.48,'#fff4ce');sky.addColorStop(.49,['#b2d681','#93c875','#e1bd70','#edf6fb'][season]);sky.addColorStop(1,['#84b565','#67a759','#c89b50','#bddeeb'][season]);
     g.fillStyle=sky;g.fillRect(0,0,w,h);
     g.save();g.translate(w*(.5+(50-pan.value)/150),h*(.5+(50-tilt.value)/160));g.scale(z,z);
     sprite(assets[0],0,.14*h,.54*u);sprite(assets[1],-.35*w,.23*h,.34*u);sprite(assets[2],.35*w,.22*h,.32*u);g.restore();
    }
    if(dog)for(const offset of (friend?[-1,1]:[0])){
     const cx=w*x.value/100+offset*u*.13,base=h*y.value/100,H=u*(.21+.12*y.value/100);
     g.fillStyle='#3b301a40';g.beginPath();g.ellipse(cx,base-H*.06,H*.3,H*.055,0,0,7);g.fill();
     sprite(offset>0?peer:dog,cx,base,H,offset>0);

    }
    if(f){
     g.strokeStyle=colors[f];g.lineWidth=u*.064;g.strokeRect(0,0,w,h);
     g.strokeStyle='#fff6d9';g.lineWidth=u*.004;g.strokeRect(u*.027,u*.027,w-u*.054,h-u*.054);
     const mark=['','✿','☀','🍁','❄','🐾','◆','✦','🏆',s.year+' 年','❀','☕'][f];
     g.font='bold '+u*.048+'px sans-serif';g.fillStyle='#58351d';g.textAlign='center';
     for(const side of [.07,.93])g.fillText(mark,w*side,u*.09,u*.1);
    }
    function line(text,cy,font,max){
     if(!text)return;
     g.font='bold '+font+'px sans-serif';g.textAlign='center';g.lineWidth=font*.16;g.lineJoin='round';
     g.strokeStyle='#443320';g.fillStyle='#fffbed';g.strokeText(text,w/2,cy,max);g.fillText(text,w/2,cy,max);
    }
    line(title.value,h*.12,u*.06,w*.72);line(message.value,h*.875,u*.039,w*.87);
    line([s.meadow?.name||'四季牧場',[d,friend].filter(Boolean).map(v=>DOG_BY_ID[v.id].name).join('、'),'第 '+s.year+' 年 '+s.month+' 月 '+s.day+' 日',CONFIG.SEASONS[Wild.season(s)]+'季'].filter((v,i)=>v&&stamps[i].checked).join(' · '),h*.94,u*.032,w*.85);
    download.disabled=preview.disabled=false;
    say(dog?.fallback||peer?.fallback?'此犬未提供該動作，使用原站姿。':'');
   }catch(e){if(token===version&&!closed)say('暫時無法取景，請改選其他景點或降低解析度。')}
  }
  controls.oninput=e=>{
   if(e.target===occasion){
    title.value=occasion.value;
    const memory=occasion.value;
    const spot={'首犬相遇':1,'大賽奪冠':7,'搬進新居':6,'紀念樹初果':5,'村莊共建':7,'全犬集合':14,'滿心信賴':14}[memory];
    if(spot&&scenes[spot][1])place.value=spot;
    const partner=memory==='滿心信賴'?s.dogs.find(d=>d.trust===100)?.id:memory==='紀念樹初果'?s.orchard?.beds.find(t=>t?.dog&&t.fruit!==undefined)?.dog:memory==='大賽奪冠'?s.dogs.find(d=>d.honor)?.id:memory==='首犬相遇'?s.dogs[0]?.id:null;
    if(partner)pet.value=partner;
    if(occasion.value==='大賽奪冠')border.value=8;
    if(occasion.value.includes('年'))border.value=9;
   }
   draw();
  };
  draw();
 }
 return {settings,view};
})();
