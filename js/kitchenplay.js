// 料理檯只管理一份的三次操作。食材、金幣、時間和食譜皆由 KitchenUI 處理。
const KitchenPlay=(()=>{
  const steps={
    cut:['切配','切下','刀線進入白框時，按一下切下。','切點'],
    heat:['控火','按住加熱','按住升溫，火候進入白框時放開。','火候'],
    flip:['翻面','翻面','熟度線進入白框時，按一下翻面。','熟度'],
    serve:['盛盤','盛盤','湯勺移到碗口白框時，按一下盛盤。','碗口']
  };
  const produce={
    tomato_soup:['crop_tomato','番茄'],corn_cake:['crop_corn','玉米'],
    carp_soup:['fish_carp_s','小鯽魚'],tomato_egg:['crop_tomato','番茄'],
    milk_corn:['crop_corn','玉米'],duck_pumpkin:['crop_pumpkin','南瓜']
  };
  function mount(root,model,onDone){
    const events=new AbortController();
    const listen=(target,name,fn,capture=false)=>target.addEventListener(name,fn,{signal:events.signal,capture});
    const hits=[];
    let state='play',step,phase=0,pressed=null,used=false,frame,last=performance.now(),delay=0;
    root.innerHTML=`<div class="kp-heading"><strong></strong><ol></ol></div>
      <div class="kp-bench" aria-hidden="true">
        <div class="kp-pan"><div class="kp-food"></div></div>
        <div class="kp-track"><span class="kp-zone">目標</span><i class="kp-hand"></i></div>
      </div>
      <div class="kp-pad">
        <div class="kp-note" role="status"></div>
        <button type="button" class="lk-primary kp-act"></button>
        <div class="kp-options" hidden><button type="button" class="lk-primary kp-retry">再試這一步</button><button type="button" class="kp-next">繼續</button></div>
        <button type="button" class="kp-cancel">取消料理</button>
      </div>`;
    const get=s=>root.querySelector(s),act=get('.kp-act'),note=get('.kp-note'),options=get('.kp-options');
    const progress=model.steps.map(key=>{
      const item=document.createElement('li');
      item.textContent=steps[key][0];get('ol').append(item);return item;
    });
    // 固定菜只擺主食材，自由配方按配方順序擺兩種。作物共用餐館的採收圖。
    const mix=model.recipeId?.startsWith('special_')?Kitchen.recipe(model.recipeId):typeof Bistro!=='undefined' && Bistro.resolve(model.recipeId);
    const items=mix?Object.keys(model.items||mix.items).map(key=>{
      const {code,name,emoji}=Village.itemInfo(key);
      return [code,name,emoji];
    }):[produce[model.recipeId]||['','食材']];
    const food=get('.kp-food');
    const ingredient=document.createElement('span');
    ingredient.className='kp-ingredient';food.append(ingredient);
    root.dataset.dish=model.recipeId;
    for(const [code,label,emoji] of items){
      if(/^crop_/.test(code)&&typeof Art!=='undefined'&&Art.kitchenCrop){
        Art.kitchenCrop(ingredient,code,label);
        continue;
      }
      const src=typeof Art!=='undefined'&&Art.icon(code);
      if(src){
        const im=new Image();im.src=src;im.alt=label;
        ingredient.append(im);
      }else ingredient.append(emoji||label);
    }
    // 先用原有料理檯。圖片解碼成功再套上，避免翻面或取消後還換到上一個步驟的圖。
    if(typeof Art!=='undefined'&&Art.pic){
      const bench=get('.kp-bench');
      async function load(code){
        const url=Art.icon(code)||await Art.pic(code);
        if(!url)return;
        const img=new Image();img.src=url;
        try{await img.decode();return 'url("'+url+'")'}catch{return null}
      }
      function set(name,url){
        if(!url||state==='closed'||!bench.isConnected)return;
        bench.style.setProperty('--'+name,url);
        bench.classList.add('kp-has-'+name);
      }
      for(const id of ['room','board','knife','pot'])
        load('kitchen_'+id).then(url=>set(id,url));
      if(model.steps.includes('flip')){
        Promise.all([load('kitchen_pan'),load('kitchen_cake')]).then(([pan,cake])=>{
          if(pan&&cake){set('pan',pan);set('cake',cake)}
        });
      }else{
        load('kitchen_ladle').then(url=>set('ladle',url));
        const dish=mix?mix.dishArt:'dish_'+model.recipeId;
        Promise.resolve(Art.icon(dish)||Art.needDishes?.()).then(ok=>{
          if(ok&&state!=='closed')load(dish).then(url=>set('plate',url));
        });
      }
    }
    function dispose(){
      if(state==='closed')return;
      state='closed';
      cancelAnimationFrame(frame);events.abort();
      root.replaceChildren();
      for(const k of ['step','phase','ready','result','dish'])delete root.dataset[k];
      root.style.removeProperty('--pos');
    }
    function finish(result){
      if(state==='closed')return;
      dispose();
      onDone({token:model.token,...result});
    }
    const cancel=()=>finish({status:'cancel'});
    function draw(){
      const pos=phase<=2000?phase:4000-phase;
      root.style.setProperty('--pos',pos/20+'%');
      root.dataset.ready=String(pos>=800&&pos<=1400);
    }
    function play(){
      step=model.steps[hits.length];phase=0;last=performance.now();
      root.dataset.step=step;root.dataset.phase=state='play';
      delete root.dataset.result;
      get('.kp-heading strong').textContent='第 '+(hits.length+1)+' 步／3';
      get('.kp-zone').textContent=steps[step][3];
      progress.forEach((item,i)=>{
        item.textContent=(i<hits.length?(hits[i]?'✓ ':'· '):'')+steps[model.steps[i]][0];
        if(i===hits.length)item.setAttribute('aria-current','step');else item.removeAttribute('aria-current');
      });
      act.hidden=act.disabled=false;options.hidden=true;
      act.textContent=steps[step][1];note.textContent=(Assist.guide?'第 '+(hits.length+1)+' 步 · '+steps[step][0]+' · ':'')+steps[step][2];
      act.focus({preventScroll:true});draw();
    }
    function advance(hit){
      hits.push(hit);
      if(hits.length===3)finish({status:'done',hits:hits.slice()});
      else play();
    }
    function feedback(){
      if(root.dataset.result==='hit')return advance(true);
      if(!model.dogId||used)return advance(false);
      used=true;root.dataset.phase=state='choice';
      act.hidden=true;options.hidden=false;
      note.textContent='領隊汪了一聲，提醒你看白框。要再試一次嗎？';
      if(typeof DogUI!=='undefined'&&typeof DOG_BY_ID!=='undefined'&&DOG_BY_ID[model.dogId]){
        note.prepend(DogUI.thumb(model.dogId,60));
      }
      get('.kp-retry').focus({preventScroll:true});
    }
    // 同一條時間軸，切換分頁時連回饋和翻面動作一起暫停。
    function tick(){
      const now=performance.now(),dt=now-last;
      last=now;
      if(!document.hidden){
        if(state==='feedback'){
          delay-=dt;if(delay<=0)feedback();
        }else if(state==='play'){
          if(step!=='heat')phase=(phase+dt)%4000;
          else if(pressed!==null)phase=Math.min(2000,phase+dt);
          draw();
        }
      }
      if(state!=='closed')frame=requestAnimationFrame(tick);
    }
    function commit(){
      if(state!=='play'||document.hidden)return;
      pressed=null;act.disabled=true;
      const hit=root.dataset.ready==='true';
      root.dataset.result=hit?'hit':'miss';
      root.dataset.phase=state='feedback';delay=460;last=performance.now();
      note.textContent=hit?'正好！這一步命中了。':'差一點，餐點還是能完成。';
    }
    function begin(id){
      if(state!=='play'||pressed!==null||document.hidden)return;
      if(step!=='heat')return commit();
      pressed=id;last=performance.now();act.textContent=id==='toggle'?'進入白框再點一下':'進入白框就放開';
    }
    function reset(){
      if(pressed===null)return;
      pressed=null;phase=0;draw();act.textContent=steps.heat[1];
    }
    listen(act,'pointerdown',e=>{
      if(!e.isPrimary||e.button!==0||state!=='play')return;
      if(Assist.toggle&&step==='heat'){e.preventDefault();if(pressed==='toggle')commit();else begin('toggle');return}
      if(pressed!==null)return;
      e.preventDefault();act.focus({preventScroll:true});
      if(step==='heat')act.setPointerCapture(e.pointerId);
      begin(e.pointerId);
    });
    listen(act,'pointerup',e=>{if(pressed===e.pointerId)commit()});
    for(const ev of ['pointercancel','lostpointercapture'])listen(act,ev,e=>{if(pressed===e.pointerId)reset()});
    listen(act,'contextmenu',e=>e.preventDefault());
    // 輔助操作與鍵盤產生的 click 沒有配對的 pointerdown。
    listen(act,'click',e=>{
      if(e.detail!==0||state!=='play')return;
      if(pressed==='toggle')commit();else begin('toggle');
    });
    listen(document,'keydown',e=>{
      if(e.code==='Escape'){
        e.preventDefault();e.stopPropagation();if(!e.repeat)cancel();return;
      }
      if(e.code!=='Space'||state==='choice'||e.target.closest?.('button')&&e.target!==act)return;
      e.preventDefault();e.stopPropagation();if(!e.repeat)begin('space');
    },true);
    listen(document,'keyup',e=>{
      if(e.code!=='Space'||pressed!=='space')return;
      e.preventDefault();e.stopPropagation();commit();
    },true);
    listen(get('.kp-retry'),'click',()=>{if(state==='choice')play()});
    listen(get('.kp-next'),'click',()=>{if(state==='choice')advance(false)});
    listen(get('.kp-cancel'),'click',cancel);
    listen(document,'visibilitychange',()=>{last=performance.now();reset()});
    listen(window,'blur',reset);listen(window,'resize',reset);
    listen(act,'blur',()=>{if(pressed==='space')reset()});
    play();frame=requestAnimationFrame(tick);
    return dispose;
  }
  return {mount};
})();
