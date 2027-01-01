const Assist=(()=>{
 const {node,btn}=Daybook;
 const key='farm-assist-1',defaults=['W','S','A','D','E','I','Q','L'];
 const options={contrast:'高對比',backdrop:'文字底色',outline:'互動輪廓',right:'右側搖桿',big:'放大控制',toggle:'丟球、拔河、控火點按切換',guard:'防連點與睡前確認',guide:'遊戲引導',cc:'聲音字幕'};
 let prefs={keys:defaults};
 try{
  const a=JSON.parse(localStorage.getItem(key));
  if(Array.isArray(a?.keys)&&a.keys.length===8&&new Set(a.keys).size===8&&a.keys.every(v=>typeof v==='string'&&/^[A-Z]$/.test(v)))prefs=a;
 }catch{}
 function apply(save=true){
  for(const k in options)document.documentElement.classList.toggle('aid-'+k,prefs[k]===true);
  if(save)try{localStorage.setItem(key,JSON.stringify(prefs))}catch{UI.toast('設定僅本次有效')}
 }
 // 沒有 Web Audio 時預設以字幕提示，沿用玩家明確設定。
 if(typeof prefs.cc!=='boolean'&&!Sound.supported)prefs.cc=true;
 apply(false);
 const code=e=>e.code?.startsWith('Key')?'Key'+(defaults[prefs.keys.indexOf(e.code.slice(3))]||'_'):e.code;
 const typing=e=>e.target.closest?.('input,select,textarea,[contenteditable],dialog,.ask-box')||e.isComposing||e.ctrlKey||e.altKey||e.metaKey;
 window.addEventListener('keydown',e=>{
  if(e.defaultPrevented||e.repeat||!Game.s)return;
  if(e.code==='Escape'&&e.target.closest?.('#panel .bag input')){e.preventDefault();BagUI.close();return}
  if(typing(e))return;
  if(e.code==='Escape'&&document.querySelector('.save-progress')&&!document.getElementById('panel').classList.contains('hidden')){e.preventDefault();document.getElementById('panel').classList.add('hidden');return}
  if(!['KeyL','KeyQ'].includes(code(e))||!World.canMove?.()||Busy.is()||Game.committing)return;
  e.preventDefault();
  if(code(e)==='KeyL')return Meadow.board();
  const list=[...document.querySelectorAll('#actions button:enabled')].filter(b=>b.getClientRects().length);
  list[(list.indexOf(document.activeElement)+1)%list.length]?.focus();
 });
 let last,at=0,timer;
 document.addEventListener('click',e=>{
  const b=e.target.closest?.('button');if(!prefs.guard||!b||!e.isTrusted)return;
  if(b===last&&performance.now()-at<350&&b.closest('.save-progress,.db,#actions,.life-sheet')&&!b.closest('.db-grid,.db-row')){e.preventDefault();e.stopImmediatePropagation();return}
  last=b;at=performance.now();
 },true);
 const captions={bite:'魚咬鉤了',sparkle:'發現亮光',error:'操作未完成',heart:'親密互動',pick:'採收',cedarBell:'杉林鐘聲',lotusDrop:'水滴聲',night:'入夜',bark:'小狗吠叫',morning:'天亮了',splash:'水花聲',coin:'金幣聲',win:'勝利',fail:'未成功',level:'成長了',fanfare:'慶祝樂聲',lose:'落敗',bug:'注意',catch:'接到了',success:'完成',bell:'鈴聲',harvest:'收成'};
 function caption(name){
  if(document.hidden||!prefs.cc||!Object.hasOwn(captions,name))return;
  const parent=document.querySelector('dialog[open]')||document.body;
  const el=document.getElementById('audio-caption')||node(parent,'output');
  parent.append(el);el.id='audio-caption';el.textContent='♪ '+captions[name];clearTimeout(timer);timer=setTimeout(()=>el.remove(),1800);
 }
 const lessons=[
  ['釣魚','移動木框跟著魚。魚向左時向左，向右時向右。',['←','→'],[0,1,1,0]],
  ['丟球','蓄力至接球區再放開，過早會落在腳邊。',['蓄力','放開'],[0,1,0,1]],
  ['拔河','平穩時拉，警告時鬆開，牠累了再拉。',['拉','鬆開'],[0,1,0]],
  ['牧羊','先到羊的左後方，再吠叫，把羊趕進右側羊圈。',['到左側','吠叫'],[0,1,0,1]],
  ['料理','切配點白框，控火按住至白框放開，盛盤點碗口。',['切配','控火','盛盤'],[0,1,2]],
  ['大賽','田間只點蟲，巡山跳障礙，信賴賽按順序回答。',['點蟲','跳躍','照口令'],[0,1,2]],
  ['雙犬口令','兩隻小狗輪流演出，依序按六個口令。',['坐下','握手','轉圈'],[0,1,2,1,0,2]],
  ['石燈','點選石燈，翻轉周邊燈光，全部亮起就完成。'],
  ['航道','沿相鄰水面經過①、②，再到港。避開 ⚠ 礁石。']
 ];
 // Use disposable game models. No Game.s reference, inventory or reward callback.
 function drill(index,field,status,speed,signal){
  let tick,finished=false;
  const bar=node(field,'progress');bar.max=1;bar.style.width='100%';
  if(index===0){
   const f=Fishing.createState(Fishing.timed(12,.28,['calm','sway'],1));
   const control=node(field,'input');control.type='range';control.value=50;control.style.width='100%';control.setAttribute('aria-label','木框位置');
   for(const n of [-1,1])btn(field,n<0?'← 左移':'右移 →',()=>control.value=+control.value+n*8);
   tick=dt=>{Fishing.step(f,dt,{x:+control.value/100});bar.value=f.fish;
    status.textContent=(f.inside?'◆ 框內':'◇ 框外')+' · 魚 '+Math.round(f.fish*100)+'% '+(f.target<f.fish?'←':'→')+' · 跟上 '+f.inTime.toFixed(1)+' 秒';finished=!!f.result};
  }else if(index===1){
   const t=Toss.create();btn(field,'蓄力',()=>Toss.press(t));btn(field,'放開',()=>Toss.release(t));
   tick=dt=>{Toss.step(t,dt);bar.value=t.power;finished=t.done;
    status.textContent='接到 '+t.caught+' 球 · '+(t.phase==='charge'?t.power<t.zone?'落點偏近':t.power<=t.zone+TOSS.ZONE?'◎ 放開！':'太遠了':t.phase==='aim'?'點蓄力':'等待小狗回來')};
  }else if(index===2){
   const t=Tug.create();btn(field,'拉',()=>Tug.hold(t,true));btn(field,'鬆開',()=>Tug.hold(t,false));
   tick=dt=>{Tug.step(t,dt);bar.value=.5+t.x/2;finished=!!t.result;
    status.textContent=({ready:'點一下拉',calm:'保持拉力',warn:'快鬆開',hard:'讓牠拉',tired:'現在拉！'})[t.phase]+(t.on?' · 拉住中':' · 放鬆中')};
  }else if(index===3){
   let x=35,y=50,px=15,py=50;
   for(const [label,dx,dy] of [['←',-10,0],['→',10,0],['↑',0,-10],['↓',0,10]])btn(field,label,()=>{px=Math.max(0,Math.min(100,px+dx));py=Math.max(0,Math.min(100,py+dy))});
   btn(field,'吠叫',()=>{if(Math.hypot(x-px,y-py)<37)x=Math.max(5,x+(px<x?20:-20))});
   tick=()=>{bar.value=x/100;finished=x>=90;status.textContent='犬 ('+px+','+py+') · 羊 ('+x+','+y+') · 入口在右側 90'};
  }else if(index===4){
   let step=0,phase=0,hot=false,ready=false;
   const act=btn(field,'切配',()=>{
    if(finished)return;
    if(step===1&&!hot){hot=true;act.textContent='停止加熱';return}
    if(ready)step++;phase=0;ready=hot=false;
    act.textContent=['切配','開始加熱','盛盤','完成'][step];
   });
   tick=dt=>{if(step===3){status.textContent='三步料理完成';finished=true;return}
    if(step!==1||hot)phase=(phase+dt)%4;const pos=Math.min(phase,4-phase);
    bar.value=pos/2;ready=pos>=.8&&pos<=1.4;
    status.textContent='步驟 '+(step+1)+' · '+(ready?'◎ 現在按':'目標 40–70%')+' · '+Math.round(pos*50)+'%'};
  }else{
   const c=ContestGame.create('patrol');
   btn(field,'跳過障礙',()=>ContestGame.tap(c));
   tick=dt=>{ContestGame.step(c,dt);const next=c.obs.find(o=>o.state==='wait'),gap=next?next.at-c.t:9;
    finished=c.over;bar.value=1-Math.min(1,Math.max(0,gap));
    status.textContent='巡山賽 · 已跳過 '+c.clear+' 個 · '+(gap<.45?'跳！':'下個障礙 '+gap.toFixed(1)+' 秒')};
  }
  function advance(dt){
   if(finished||signal.aborted)return;
   tick(dt);
   if(finished){status.textContent+=' · 練習結束';field.inert=true;clearInterval(timer)}
  }
  const timer=speed?setInterval(()=>{if(!document.hidden)advance(.05*speed)},50):null;
  signal.addEventListener('abort',()=>clearInterval(timer),{once:true});
  if(!speed)btn(field,'往前一步',()=>{for(let n=0;n<4;n++)advance(.05)});
  advance(0);
 }
 function practice(index,speed=1){
  return ({root,go,signal})=>{
   const box=node(root,'section','','db'),[title,help,choices,steps]=lessons[index];
   btn(box,'‹ 返回輔助',()=>go(menu));
   node(box,'h3',title+' · 自由練習');node(box,'p',help);
   for(const v of index>=7||index===3?[0]:[0,0.5,1,1.5])btn(box,(speed===v?'✓ ':'')+(v?v+' 倍速':'逐步'),()=>go(practice(index,v)));
   const status=node(box,'p'),field=node(box,'div','','db-row');
   status.setAttribute('role','status');
   let i=0,moves=[],handle;
   if(index<6)drill(index,field,status,speed,signal);
   else if(!choices){
    const mine=index===7;
    field.className='db-grid';field.style.setProperty('--n',mine?3:4);
    const render=()=>{
     const active=new Set();
     if(mine)for(const k of moves){if(active.has(k))active.delete(k);else active.add(k)}
     const state=mine?Trails.lamps(0,[...active]):Trails.sail(0,moves);
     status.textContent=state.solved?'練習完成！':'足跡 · '+moves.map(k=>k+1).join(' → ');
     field.replaceChildren();
     for(let k=0;k<(mine?9:16);k++){
      const label=mine?(state.on[k]?'✦':'○'):k===state.pos?'船':state.reefs.includes(k)?'⚠':['起','①','②','港'][state.stops.indexOf(k)]||'～';
      btn(field,label,()=>{moves.push(k);render()}).disabled=state.solved||(!mine&&!state.legal(k));
     }
    };
    btn(box,'退一步',()=>{moves.pop();render()});render();
   }else{
    const cue=()=>{
     const n=steps[i];
     status.textContent=i===steps.length?'✓ 練習完成！':(i+1)+' / '+steps.length+' · '+(index===6?(i%2?'夥伴乙':'夥伴甲')+' · ':'')+choices[n];
     if(speed&&i<steps.length)handle=setTimeout(()=>{status.textContent='換你了 · 第 '+(i+1)+' 步'},1500/speed);
    };
    choices.forEach((label,k)=>btn(field,label,()=>{
     if(i===steps.length)return;
     clearTimeout(handle);
     if(k===steps[i]){i++;cue()}else status.textContent='再試一次 · '+choices[steps[i]];
    }));
    cue();signal.addEventListener('abort',()=>clearTimeout(handle),{once:true});
   }
   btn(box,'重看教學並重來',()=>go(practice(index,speed)));
  };
 }
 function menu({root,go,say}){
  const box=node(root,'section','','db');
  node(box,'h3','舒適遊玩');
  const redraw=()=>{apply();go(menu)};
  btn(box,'套用舒適預設',()=>{
   Object.assign(prefs,{backdrop:true,outline:true,big:true,guide:true,cc:true,toggle:true});
   for(const id of ['motion','large']){const b=document.getElementById('btn-'+id);if(b.getAttribute('aria-pressed')!=='true')b.click()}
   redraw();
  },'db-primary');
  for(const [k,v] of Object.entries(options))btn(box,(prefs[k]?'✓ ':'○ ')+v,()=>{prefs[k]=!prefs[k];redraw()}).setAttribute('aria-pressed',String(!!prefs[k]));
  for(const id of ['motion','large','music','sfx','ambient','dog']){
   const b=document.getElementById('btn-'+id);
   btn(box,['motion','large'].includes(id)?b.textContent:b.dataset.label+' · '+(Sound.prefs[id]?'開':'關'),()=>{b.click();go(menu)});
  }
  node(box,'h3','自由練習 · 不扣工時、不留成績');
  lessons.forEach(([title],i)=>btn(box,title,()=>go(practice(i)),'aid-practice'));
  node(box,'h3','鍵盤 · 切換行動後按 Enter 使用');
  const inputs=['上','下','左','右','互動','背包','切換行動','清單'].map((v,i)=>{
   const label=node(box,'label',v+' '),e=node(label,'input');
   e.maxLength=1;e.style.width='3em';e.value=prefs.keys[i];return e;
  });
  btn(box,'套用按鍵',()=>{
   const keys=inputs.map(e=>e.value.toUpperCase());
   if(keys.some(k=>!/^[A-Z]$/.test(k))||new Set(keys).size!==8)return say('按鍵重複或無效，請用不同的 A 到 Z。');
   prefs.keys=keys;redraw();
  });
  btn(box,'重設按鍵',()=>{prefs.keys=defaults;redraw()});
 }
 return {code,typing,caption,get guard(){return prefs.guard===true},get interact(){return prefs.keys[4]},get toggle(){return !!prefs.toggle},get guide(){return !!prefs.guide},open:d=>{d.close();d.remove();LifeUI.open('操作輔助與練習',menu)}};
})();
