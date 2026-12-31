const FineryUI=(()=>{
  const {node,button}=LifeUI,cache=new Map(),materials=new Map(),watched=new WeakSet();
  function icon(key){
    if(cache.has(key))return cache.get(key);
    const c=document.createElement('canvas');c.width=c.height=96;
    const g=c.getContext('2d');g.lineWidth=4;g.strokeStyle='#67361d';g.lineJoin='round';
    // 工坊、背包中的犬隻縮圖與場景共用美術，維持原先 96 px 的對齊基準。
    const sprite=Art.img('garden_'+key);
    if(sprite){
      g.drawImage(sprite,0,0,c.width,c.height);
      cache.set(key,c);return c;
    }
    function oval(x,y,w,h,fill,angle=0){
      g.beginPath();g.ellipse(x,y,w,h,angle,0,Math.PI*2);g.fillStyle=fill;g.fill();g.stroke();
    }
    function polygon(points,color){
      g.beginPath();for(const [x,y] of points)g.lineTo(x,y);g.closePath();g.fillStyle=color;g.fill();g.stroke();
    }
    if(key==='pilot_bell'){
      oval(48,47,42,42,'#67dcca');oval(48,25,7,10,'#ffcb44');
      oval(48,71,8,9,'#f59b33');
      polygon([[21,65],[28,56],[31,35],[40,28],[56,28],[65,35],[68,56],[75,65],[75,70],[21,70]],'#ffca43');
      oval(40,42,4,8,'#fff9d7',.25);
      g.beginPath();g.moveTo(28,57);g.lineTo(68,57);g.stroke();
    }else if(key==='wear_bloom'){
      for(const x of [17,79,48]){
        const y=x===48?36:55;
        for(let i=0;i<5;i++)oval(x+10*Math.cos(1.257*i),y+10*Math.sin(1.257*i),7,8,x===48?'#fffbe3':'#f797ba');
        oval(x,y,6,6,'#ffba36');
      }
    }else if(key==='wear_bow'){
      for(const sign of [-1,1]){
        g.save();g.translate(48,46);g.scale(sign,1);
        polygon([[0,1],[18,38],[23,29],[37,31],[16,1]],'#ec6150');
        oval(21,-5,18,22,'#ff8572',.48);oval(25,-14,6,3,'#fff1c5',-.5);g.restore();
      }
      oval(48,45,11,12,'#ffc034');
    }else if(key==='wear_crystal'){
      oval(48,18,13,13,'#ffca43');
      polygon([[48,23],[79,49],[48,91],[17,49]],'#65afdc');
      polygon([[48,23],[58,49],[48,91],[38,49]],'#d5f9ff');
      g.beginPath();g.moveTo(17,49);g.lineTo(79,49);g.stroke();
    }else{
      oval(48,49,40,40,'#f0a535');oval(48,49,32,32,'#34917a');
      polygon(Array.from({length:10},(_,i)=>{const a=i*Math.PI/5,r=i%2?13:29;return [48+Math.sin(a)*r,49-Math.cos(a)*r]}),'#fff4a6');
    }
    cache.set(key,c);return c;
  }
  function badge(parent,key){
    const glyph=node(parent,'canvas');glyph.width=glyph.height=96;
    glyph.getContext('2d').drawImage(icon(key),0,0);
  }
  // 領航犬的花冠與胸章中心，按 116 像素方格量測。每格依序為頭頂 x、y 和領巾 x、y。
  const pilotAnchors={
    main:[[76,26,80,76],[86,26,83,72],[82,26,78,67]],
    walk:[[80,26,82,71],[77,26,80,72]],
    run:[[79,38,77,80],[83,35,79,72]],
    sniff:[[88,72,70,88],[81,26,82,73]],
    alert:[[79,25,83,71],[76,24,81,70]],
    look:[[71,31,77,75],[73,31,79,75]],
    tail:[[81,30,80,72],[74,28,77,68]],
    lie:[[71,46,77,89],[83,63,67,88]],
    sleep:[[79,61,59,84],[78,57,59,79]],
    stretch:[[77,49,75,89],[80,54,76,88]],
    scratch:[[74,30,84,76],[75,28,82,76]],
    shake:[[71,30,78,76],[76,37,74,77]],
    roll:[[77,44,82,85],[41,33,37,68]],
    hello:[[74,27,81,72],[76,37,81,76]],
    dig:[[79,54,70,87],[79,54,70,87]],
    ball:[[88,73,67,87],[72,31,72,77]],
    eat:[[86,65,68,88],[83,40,74,85]],
    belly:[[85,66,71,89],[84,65,72,89]]
  };
  function placement(key,id,pose='main',frame=0){
    if(id===Pilot.id){
      const [hx,hy,cx,cy]=(pilotAnchors[pose]||pilotAnchors.main)[frame]||pilotAnchors.main[0];
      if(key==='wear_bloom')return [hx/116-.16,hy/116-.16,.32];
      if(key==='wear_crystal')return [hx/116-.18,hy/116+.01,.18];
      const w=key==='pilot_bell'?.22:.27;
      return [cx/116-w/2,cy/116-w/2,w];
    }
    return key==='wear_bloom'?[.3,.035,.36]:key==='wear_crystal'?[.43,.2,.2]:[.52,.48,.3];
  }
  function currentPose(a){
    if(a.frames!==2)return 'main';
    if(a.act?.sheet?.texture===a.tex)return a.act.p;
    return Assets.get('dogpose_isle_lantern:run')?.texture===a.tex?'run':'walk';
  }
  function draw(g,size,id){
    const key=Game.s?.dogWear?.[id]||(id===Pilot.id?'pilot_bell':null);
    g.canvas.dataset.pet=id;g.canvas.dataset.charm=key||'';
    if(!key)return;
    const [x,y,w]=placement(key,id);
    g.drawImage(icon(key),size*x,size*y,size*w,size*w);
  }
  // 隨角色的群組移動，使用共用材質，不修改原圖與動作圖。
  let frame;
  function sync(tries=160){
    cancelAnimationFrame(frame);
    const wear={...Game.s?.dogWear};
    wear[Pilot.id]??='pilot_bell';
    const missing=new Set(Object.keys(wear));
    for(const c of document.querySelectorAll('#panel canvas[data-pet]'))
      if(c.dataset.charm!==(wear[c.dataset.pet]||''))c.paint?.();
    for(const [id,a] of Object.entries(World.dogActors)){
      missing.delete(id);
      const key=wear[id];
      if(a.charm?.name===key)continue;
      if(a.charm){a.sprite.remove(a.charm);delete a.charm}
      if(!key)continue;
      if(!materials.has(key)){
        const map=new THREE.CanvasTexture(icon(key));
        if(THREE.SRGBColorSpace)map.colorSpace=THREE.SRGBColorSpace;
        materials.set(key,new THREE.SpriteMaterial({map,transparent:true,depthWrite:false}));
      }
      const sp=new THREE.Sprite(materials.get(key));
      const w=placement(key,id)[2];
      // 犬圖有獨立的景深位移。讓飾品跟著犬圖前後移動，仍受前景建物遮擋。
      sp.name=key;sp.scale.set(w,w,1);sp.position.set(.002,.002,.002);
      sp.renderOrder=a.sprite.renderOrder+1;
      let lastPose,lastFrame,lastFace;
      sp.onBeforeRender=()=>{
        const pose=id===Pilot.id?currentPose(a):'main';
        if(lastPose===pose&&lastFrame===a.frame&&lastFace===a.facing)return;
        lastPose=pose;lastFrame=a.frame;lastFace=a.facing;
        const [x,y]=placement(key,id,pose,a.frame);
        const left=a.facing<0?1-x-w:x;
        sp.center.set((a.sprite.center.x-left)/w,1-(1-a.sprite.center.y-y)/w);
      };
      a.sprite.add(sp);a.charm=sp;
      if(!watched.has(a)){
        watched.add(a);
        a.sprite.material.addEventListener('dispose',()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>sync())});
      }
    }
    if(tries>0&&[...missing].some(id=>Game.s.dogs.some(d=>d.id===id)))frame=requestAnimationFrame(()=>sync(tries-1));
  }
  function bind(){Game.onChange((s,k)=>{if(['inv','init','reset','newday'].includes(k))sync()});sync()}
  function view(id){
    return function show({root,s,save,go}){
      const grid=node(root,'div','lf-split'),left=node(grid,'div','lf-stack'),side=node(grid,'div','lf-stack');
      const current=id||s.party[0]||s.dogs[0]?.id;
      node(left,'h3','','犬飾工坊');
      node(left,'small','',Life.daylight(s)?'製作一件用 1 小時，佩戴和換下免費。':'白天可製作，夜間仍可換裝。');
      for(const [key,r] of Object.entries(Finery.recipes)){
        const row=node(left,'div','fw-row');
        badge(row,key);
        const text=node(row,'div');node(text,'strong','',r.name+' × '+(s.inventory[key]||0));
        for(const [item,n] of Object.entries(r.cost)){
          const it=Village.itemInfo(item),line=node(text,'small','',it.name+' '+(s.inventory[item]||0)+' / '+n);
          if(/^(mine_|garden_)/.test(it.code))Art.fill(line,LifeUI.iconTag(item)+line.textContent);
        }
        const b=button(row,'fw-make','製作',()=>save(s=>Finery.act(s,'craft',key),show,r.name+' 已收進背包。'));
        b.dataset.item=key;b.disabled=!Finery.act(s,'craft',key);
      }
      if(!current){node(side,'p','','認識小狗後，就可以替牠戴上飾品。');return}
      const select=node(side,'select','fw-dogs');select.setAttribute('aria-label','選擇夥伴');
      for(const d of s.dogs){const o=node(select,'option','',DOG_BY_ID[d.id].name);o.value=d.id}
      select.value=current;select.onchange=()=>go(view(select.value));
      const worn=s.dogWear?.[current],portrait=node(side,'div','fw-preview');
      portrait.append(DogUI.thumb(current,116,0,!!s.dogs.find(d=>d.id===current)?.shiny));
      node(portrait,'div','',worn?Finery.goods[worn].name:current===Pilot.id?'領航鈴章（預設）':'尚未佩戴');
      for(const [key,r] of Object.entries(Finery.goods))if(s.inventory[key]&&key!==worn){
        const b=button(side,'fw-wear','戴上'+r.name,()=>save(s=>Finery.act(s,'wear',key,current),show,'換下的飾品會放回背包。'));
        Art.fill(b,LifeUI.iconTag(key)+b.textContent);
        b.dataset.item=key;
      }
      if(worn)button(side,'fw-off','換下，放回背包',()=>save(s=>Finery.act(s,'wear',null,current),show));
    };
  }
  function entry(){return button(null,'fw-open','犬飾工坊',()=>LifeUI.open('夥伴換裝',view()))}
  return {draw,entry,view,bind,badge};
})();
