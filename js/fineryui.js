const FineryUI=(()=>{
  const {node,button}=LifeUI,cache=new Map(),materials=new Map(),watched=new WeakSet();
  function icon(key){
    if(cache.has(key))return cache.get(key);
    const c=document.createElement('canvas');c.width=c.height=96;
    const g=c.getContext('2d');g.lineWidth=4;g.strokeStyle='#67361d';g.lineJoin='round';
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
  function draw(g,size,id){
    const key=Game.s?.dogWear?.[id]||(id===Pilot.id?'pilot_bell':null);
    g.canvas.dataset.pet=id;g.canvas.dataset.charm=key||'';
    if(!key)return;
    const [x,y,w]=key==='wear_bloom'?[.3,.035,.36]:key==='wear_crystal'?[.43,.2,.2]:
      key==='pilot_bell'?[.5,.52,.25]:[.52,.48,.3];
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
      if(a.charm){a.root.remove(a.charm);delete a.charm}
      if(!key)continue;
      if(!materials.has(key)){
        const map=new THREE.CanvasTexture(icon(key));
        if(THREE.SRGBColorSpace)map.colorSpace=THREE.SRGBColorSpace;
        materials.set(key,new THREE.SpriteMaterial({map,transparent:true,depthWrite:false}));
      }
      const sp=new THREE.Sprite(materials.get(key)),high=key==='wear_bloom'||key==='wear_crystal';
      const width=key==='wear_crystal'?.21:key==='pilot_bell'?.24:.34;
      sp.name=key;sp.scale.setScalar(a.baseH*width);sp.position.y=a.baseH*(high?.78:.4);
      sp.center.set(high?.5:.07,.5);sp.renderOrder=a.sprite.renderOrder+1;
      a.root.add(sp);a.charm=sp;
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
        for(const [item,n] of Object.entries(r.cost))node(text,'small','',Village.itemInfo(item).name+' '+(s.inventory[item]||0)+' / '+n);
        const b=button(row,'fw-make','製作',()=>save(s=>Finery.act(s,'craft',key),show,r.name+' 已收進背包。'));
        b.dataset.item=key;b.disabled=!Finery.act(s,'craft',key);
      }
      if(!current){node(side,'p','','認識小狗後，就可以替牠戴上飾品。');return}
      const select=node(side,'select','fw-dogs');select.setAttribute('aria-label','選擇夥伴');
      for(const d of s.dogs){const o=node(select,'option','',DOG_BY_ID[d.id].name);o.value=d.id}
      select.value=current;select.onchange=()=>go(view(select.value));
      const worn=s.dogWear?.[current],portrait=node(side,'div','fw-preview');
      portrait.append(DogUI.thumb(current,116,0,!!s.dogs.find(d=>d.id===current)?.shiny));
      node(portrait,'div','',worn?Finery.goods[worn].name:'尚未佩戴');
      for(const [key,r] of Object.entries(Finery.goods))if(s.inventory[key]&&key!==worn){
        const b=button(side,'fw-wear','戴上'+r.name,()=>save(s=>Finery.act(s,'wear',key,current),show,'換下的飾品會放回背包。'));
        b.dataset.item=key;
      }
      if(worn)button(side,'fw-off','換下，放回背包',()=>save(s=>Finery.act(s,'wear',null,current),show));
    };
  }
  function entry(){return button(null,'fw-open','犬飾工坊',()=>LifeUI.open('夥伴換裝',view()))}
  return {draw,entry,view,bind,badge};
})();
