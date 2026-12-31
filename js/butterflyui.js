const ButterflyUI=(()=>{
  const {node,button,art,dog,open}=LifeUI;
  const count=s=>Butterfly.catalog.filter(k=>s.butterflies?.[k.id]).length;
  const bookTitle=s=>'蝴蝶圖鑑　'+count(s)+' / '+Butterfly.catalog.length;
  const time=h=>String(Math.floor(h)).padStart(2,'0')+':'+String(Math.round(h%1*60)).padStart(2,'0');
  const stamp=f=>f.year+' 年 '+f.month+' 月 '+f.day+' 日 · '+Game.seasonName(f)+'季 '+time(f.hour);
  function wings(parent,k,locked=false){
    const box=node(parent,'span','bf-wings'+(locked?' locked':''));
    box.setAttribute('aria-hidden','true');
    const code='garden_wing_'+k.id;
    if(Art.icon(code)){art(box,code,'');return box}
    if(k.id==='lemon'){art(box,'meadow_prop_0','');return box}
    // 遊戲中的小圖示，兩側共用翅形，鳳蝶的後翅延伸成尾突。
    const dawn=k.id==='dawn',plum=k.id==='plum',tail=k.id==='dusk'||plum;
    const [edge,fill]=dawn?['#b84566','#ffc4d7']:plum?['#482770','#b697fa']:tail?['#51344a','#f66c51']:['#38517c','#54c7ef'];
    const pair='<path fill="'+edge+'" d="'+(tail?'M51 44 Q15 31 17 54 Q17 67 27 67 L23 82 Q36 79 39 68 Q51 70 51 44Z':'M50 44 C12 28 6 71 32 72 Q48 75 50 44Z')+'"/>'+
      '<path fill="'+edge+'" d="M50 49 C30 -7 -3 1 6 33 Q12 54 50 49Z"/>'+
      '<path fill="'+fill+'" stroke="none" d="M47 46 Q20 1 14 22 Q9 43 47 46M46 50 Q18 49 25 60 Q35 71 46 50"/>'+
      '<path stroke="#fff6ce" stroke-width="4" d="M20 24 Q22 20 28 26M15 15l1 1M36 57l1 1"/>'+
      (dawn?'<g stroke="#c16c52" stroke-width="1.2" fill="#fff6e7"><circle cx="29" cy="34" r="6"/><circle cx="19" cy="30" r="3"/><circle cx="29" cy="57" r="4"/></g>':
       plum?'<path fill="#ffdf80" stroke-width="1.4" d="M28 23l3 8 8 3-8 3-3 8-3-8-8-3 8-3Z M32 50l6 8-10 2Z"/>':'');
    box.innerHTML='<svg viewBox="0 0 100 86" fill="none" stroke="#533019" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">'+
      pair+'<g transform="translate(100 0) scale(-1 1)">'+pair+'</g><path d="M50 40Q45 13 37 17M50 40Q55 13 63 17"/>'+
      '<ellipse cx="50" cy="52" rx="5" ry="17" fill="#b67631"/><circle cx="50" cy="38" r="6" fill="#ffce57"/></svg>';
    return box;
  }
  function bookButton(){
    return button(null,'bf-book-link',bookTitle(Game.s),()=>open('蝴蝶圖鑑',book(false)));
  }
  function book(field){
    return function render({root,s,go,save}){
      node(root,'h3','',bookTitle(s));
      node(root,'p','','放生後仍保留首次相遇和累計紀錄。');
      for(const k of Butterfly.catalog){
        const r=s.butterflies?.[k.id],row=node(root,'article','bf-entry');
        wings(row,k,!r);
        const info=node(row,'div');
        node(info,'strong','',(Butterfly.kinds.includes(k)?'':'稀有 · ')+(r?k.name:'尚未發現'));
        node(info,'div','',k.seasons.map(i=>CONFIG.SEASONS[i]).join('')+'　'+time(k.from)+'–'+time(k.to)+' · 喜歡'+k.color+'花');
        if(!r){node(info,'small','',k.hint);continue}
        node(info,'div','','初遇　'+stamp(r.first));
        node(info,'div','','累計 '+r.caught+'　持有 '+(r.caught-r.released)+'　放生 '+r.released);
        if(r.released<r.caught)button(info,'bf-release','放生一隻',()=>save(s=>Butterfly.release(s,k.id),render,k.name+' 飛回花叢了。'));
      }
      if(field&&Life.daylight(s))button(root,'life-primary','回到草叢',()=>go(trail));
    };
  }
  function grass(parent){
    const season=Game.seasonIndex(),winter=season===3;
    const field=node(parent,'div',winter?'bf-field bf-winter':'bf-field');
    const ground='ground_grass_'+['spring','summer','autumn','winter'][season];
    const bush=winter?'deco_bush_b_winter':'deco_bush_b';
    const tuft=winter?'deco_grass_tuft_winter':'deco_grass_tuft';
    // 保留花叢提示。特殊訪花蝶會用自己的蜜源花取代第四格。
    const codes=[bush,winter?tuft:'deco_grass_tall',bush,'deco_flowers',tuft];
    const leaves=codes.map((code,i)=>art(field,code,'bf-leaf leaf'+i));
    function paint(){
      const bg=Art.icon(ground);
      if(bg)field.style.backgroundImage='url("'+bg+'")';
      return !!bg;
    }
    if(!paint())Art.needSeason(season).then(()=>{
      if(!field.isConnected)return;
      paint();
      leaves.forEach((img,i)=>{
        const url=Art.icon(codes[i]);
        if(!img.hasAttribute('src')&&url)img.src=url;
      });
      const fallback=winter&&Art.icon(tuft);
      if(fallback)for(const img of field.querySelectorAll('.bf-patch img:not([src])'))img.src=fallback;
    });
    return field;
  }
  function trail({root,s,go}){
    if(!Life.daylight(s))return go(book(false));
    const list=Butterfly.patches(s),withDog=s.party.length>0;
    const best=Math.max(0,list.findIndex(k=>!s.butterflies?.[k.id]));
    const winter=Game.seasonIndex(s)===3;
    const grid=node(root,'section','bf-layout'),field=grass(grid),help=node(grid,'div','bf-help');
    const order=['左','中','右'];
    list.forEach((k,i)=>{
      const b=button(field,'bf-patch p'+i,'',()=>go(hunt(k,i)));
      b.dataset.slot=i;
      b.setAttribute('aria-label',order[i]+'邊草叢，'+k.hint);
      art(b,winter?'deco_grass_tuft_winter':'deco_grass_tall','');
      node(b,'span','',order[i]+' · '+k.hint);
      if(i===best&&withDog){b.classList.add('sniff');b.dataset.focus='';dog(field,'bf-dog p'+i)}
    });
    // 冬季先用當季枯草，積雪草叢到齊後只換圖，保留按鈕焦點與小狗提示。
    if(winter)Art.pic('park_bush_winter').then(async src=>{
      if(!src||!field.isConnected)return;
      const img=new Image();img.src=src;
      try{await img.decode()}catch{return}
      if(field.isConnected)for(const patch of field.querySelectorAll('.bf-patch img'))patch.src=src;
    });
    node(help,'h3','',Game.seasonName()+'季 '+time(s.hour)+'　觀察草叢');
    node(help,'p','',withDog?'小狗在'+order[best]+'邊聞到了花香，會在圈外等你。':'選一處晃動的草叢，看看是誰躲在裡面。');
    if(typeof Garden!=='undefined'&&Garden.colors(s).includes(list[2].color))
      node(help,'small','','右側有被'+list[2].color+'花吸引來的蝴蝶。');
    node(help,'small','','捕獲才花 1 小時，揮空可再試。');
    const rare=Butterfly.visitor(s);
    if(rare)button(help,'life-primary bf-rare','去'+rare.color+'花旁找稀有蝶',()=>go(hunt(rare,3)));
    button(help,'bf-book-link',bookTitle(s),()=>go(book(true)));
  }
  function hunt(k,i){
    return function render({root,dlg,go,save,signal,say}){
      const grid=node(root,'section','bf-layout'),field=grass(grid),help=node(grid,'div','bf-help');
      const title=node(help,'h3','',i===3?'花間訪客 · '+k.color+'花':k.hint);
      if(i===3){
        const bloom='garden_flower_'+(k.id==='dawn'?2:5);
        // 特殊訪花蝶的花種留在網圈外，原先上緣的草叢定位會把整朵花裁掉。
        if(Art.icon(bloom)){
          const flower=field.querySelector('.leaf3');
          flower.src=Art.icon(bloom);flower.className='bf-leaf bf-bloom';
        }else art(field,'deco_flowers','bf-leaf leaf1');
      }
      const text=node(help,'p','','按住下方按鈕或空白鍵慢慢靠近，鬆開可停步。');
      const step=button(help,'life-primary bf-step','按住靠近',()=>{});
      const meter=node(help,'progress','bf-meter');meter.max=1;meter.value=0;
      meter.setAttribute('aria-label','靠近進度');
      button(help,'bf-back','換一處草叢',()=>go(trail));
      node(field,'span','bf-ring');dog(field,'bf-dog waiting');
      const bug=node(field,'span','bf-fly');wings(bug,k);
      const net=node(field,'span','bf-net');net.hidden=true;
      field.tabIndex=-1;field.setAttribute('role','group');field.setAttribute('aria-label','揮網區');
      let ready=false,held=null,last=0,frame,x=50,y=43;
      const listen=(el,type,fn)=>el.addEventListener(type,fn,{signal});
      function stop(){
        cancelAnimationFrame(frame);held=null;field.classList.remove('aim');
      }
      signal.addEventListener('abort',stop);
      listen(window,'blur',stop);listen(document,'visibilitychange',stop);listen(window,'pagehide',stop);
      // 轉向後原觸點已不對應新場地，保留靠近進度，等下一次按住才繼續。
      listen(window,'resize',()=>{stop();if(ready)aim(50,43)});
      function walk(now){
        if(held===null)return;
        meter.value+=Math.min(80,now-last)/850;last=now;
        bug.style.setProperty('--near',.55+meter.value*.45);
        if(meter.value<1){frame=requestAnimationFrame(walk);return}
        stop();ready=true;step.hidden=meter.hidden=true;net.hidden=false;
        field.classList.add('ready');field.tabIndex=0;field.focus({preventScroll:true});
        title.textContent='等牠飛進網圈';
        text.textContent='按住蝴蝶、拖曳瞄準，放開揮網。也可用方向鍵移動，按住空白鍵再放開。';
      }
      function start(id){
        if(held!==null)return;
        held=id;
        if(ready)field.classList.add('aim');
        else{last=performance.now();frame=requestAnimationFrame(walk)}
      }
      function aim(a,b){
        x=Math.min(99,Math.max(1,a));y=Math.min(99,Math.max(1,b));
        net.style.left=x+'%';net.style.top=y+'%';
      }
      function point(e){
        const r=field.getBoundingClientRect();aim(100*(e.clientX-r.left)/r.width,100*(e.clientY-r.top)/r.height);
      }
      function cast(id,e){
        if(held!==id)return;
        stop();if(!ready||document.hidden)return;
        const r=field.getBoundingClientRect(),a=bug.getBoundingClientRect(),b=net.getBoundingClientRect();
        if(e&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))return;
        const dist=Math.hypot(a.x+a.width/2-b.x-b.width/2,a.y+a.height/2-b.y-b.height/2);
        if(dist<=b.width/2)save(s=>Butterfly.catchAt(s,i,k.id),caught(k));
        else{title.textContent='差一點！再試一次';say('揮空不扣時間，等蝴蝶飛回圈內再鬆開。')}
      }
      for(const el of [step,field]){
        // 在指標放開時會換頁。阻止觸控手勢再送出合成 click 或吞掉下一次點擊。
        el.addEventListener('touchstart',e=>{if(e.cancelable)e.preventDefault()},{passive:false,signal});
        listen(el,'pointerdown',e=>{
          if(!e.isPrimary||e.button!==0||held!==null||ready!==(el===field))return;
          e.preventDefault();el.setPointerCapture(e.pointerId);start(e.pointerId);if(ready)point(e);
        });
        listen(el,'pointermove',e=>{if(ready&&e.pointerId===held)point(e)});
        listen(el,'pointerup',e=>{if(ready&&e.pointerId===held)point(e);cast(e.pointerId,e)});
        for(const type of ['lostpointercapture','pointercancel'])listen(el,type,e=>{if(held===e.pointerId)stop()});
        listen(el,'blur',stop);
        listen(el,'keydown',e=>{
          const vec={ArrowLeft:[-4,0],ArrowRight:[4,0],ArrowUp:[0,-5],ArrowDown:[0,5]}[e.code];
          if(ready&&vec){e.preventDefault();aim(x+vec[0],y+vec[1])}
          if(['Space','Enter'].includes(e.code)){e.preventDefault();if(!e.repeat)start(e.code)}
        });
        listen(el,'keyup',e=>{if(held===e.code){e.preventDefault();cast(e.code)}});
      }
    };
  }
  function caught(k){
    return function receipt({root,s,go,save}){
      const r=s.butterflies[k.id],box=node(root,'div','bf-receipt');
      wings(box,k);
      node(box,'h3','',(r.caught===1?'新發現 · ':'捕獲 · ')+k.name);
      node(box,'p','','喜歡'+k.color+'花　·　累計 '+r.caught+' 隻');
      node(box,'small','','首次相遇　'+stamp(r.first));
      node(box,'p','',time(s.hour)+'　已用 1 小時'+(Game.isNight()?'，蝴蝶休息了。':''));
      button(box,'bf-release','放生這一隻，保留圖鑑',()=>save(s=>Butterfly.release(s,k.id),book(true),k.name+' 回到花叢了。'));
      button(box,'bf-book-link',bookTitle(s),()=>go(book(true)));
      if(Life.daylight(s))button(box,'life-primary','繼續找蝴蝶',()=>go(trail));
    };
  }
  return {bookButton,open:()=>open('草叢捕蟲',trail)};
})();
