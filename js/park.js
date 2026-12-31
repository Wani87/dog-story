// 公園沿用同一個遊戲日期和約朋友玩的友情額度，不改動隨行名單。
const DogPark=(()=>{
  const {sheet,add,link}=Meadow;
  const name=id=>DOG_BY_ID[id].name;
  function open(){
    if(Busy.is()||document.querySelector('#meadow[open]'))return;
    const s=Game.s,season=Game.seasonIndex(s);
    const d=sheet('小狗公園 · '+CONFIG.SEASONS[season]+'季');
    d.classList.add('park');
    if(!s.dogs.length){
      add(d,'p','公園等著你和第一隻小狗。先播種，再到田裡務農，就能認識牠。');
      link(d,'打開新手指南',Meadow.handbook);return;
    }
    const picks=add(d,'div','',null,'park-picks');
    function picker(label){
      const wrap=add(picks,'label',label);
      const select=add(wrap,'select');select.setAttribute('aria-label',label);return select;
    }
    const lead=picker('帶誰出門'),peer=picker('邀請玩伴');
    for(const dog of s.dogs)lead.add(new Option(name(dog.id),dog.id));
    if(s.party[0])lead.value=s.party[0];
    const field=add(d,'div','',null,'park-field');
    const target=add(field,'button','',null,'park-target');
    target.setAttribute('aria-label','點草地丟球');
    const ball=add(field,'span','',null,'park-ball');ball.hidden=true;
    const seasonId=['spring','summer','autumn','winter'][season];
    async function picture(code){
      const url=Art.icon(code)||await Art.pic(code);
      if(!url)return;
      const img=new Image();img.src=url;
      try{await img.decode();return 'url("'+url+'")'}catch{return null}
    }
    // 同一季的場景和草叢共用請求。慢載圖不重設尋寶、換犬或跑動。
    picture('park_'+seasonId).then(url=>url||picture('play_bg_'+seasonId)).then(url=>{
      if(url&&field.isConnected)field.style.backgroundImage=url;
    });
    picture('park_bush_'+seasonId).then(url=>{
      if(url&&field.isConnected){
        field.style.setProperty('--park-bush',url);
        field.classList.add('park-grass');
      }
    });
    picture('prop_ball').then(url=>{
      if(url&&ball.isConnected)ball.style.background='center / contain no-repeat '+url;
    });
    const note=add(d,'p','',null,'park-note');note.setAttribute('role','status');
    const retry=add(d,'button','重新載入小狗',reset,'park-retry');
    retry.hidden=true;
    const controls=add(d,'div','',null,'park-controls');
    const toss=add(controls,'button','丟球',()=>play('parkBall',.2+Math.random()*.6));
    const seek=add(controls,'button','嗅聞尋寶',()=>hunt?reset():startHunt());
    const friendship=add(d,'p','',null,'park-bond');
    add(d,'small','不花時間或金幣。和「約朋友玩」共用每日友情，每隻小狗一天最多增加一次。');
    let actors=[],hunt=null,running=false,frame,turn=0,selection=0,ready=false;
    const alive=()=>d.open&&d.isConnected&&Game.s===s;
    const ids=()=>actors.map(a=>a.dog.id);
    function bond(result=''){
      const [a,b]=ids();
      friendship.textContent=b?result+(Pals.isPal(s,a,b)?'已成為熟伴！':
        '友情 '+Pals.points(s,a,b)+' / '+PALS.NEED+
        (actors.some(x=>Pals.played(s,x.dog))?' · 今天已加過友情':' · 一起玩可增進友情')):
        name(a)+' · '+(Dogs.traitText(actors[0].dog)||'喜歡和你一起玩');
    }
    function position(a,x,lift,f,direction=.5-x){
      a.pic.style.left=x*100+'%';
      a.pic.style.transform='translate(-50%,'+(-lift)+'px) scaleX('+(direction<0?-1:1)+')';
      a.pic.setFrame(f);
    }
    function lock(on){
      running=on;
      lead.disabled=toss.disabled=seek.disabled=on;
      peer.disabled=on||s.dogs.length===1;
      target.disabled=on||!!hunt;
      for(const b of field.querySelectorAll('.park-spot'))b.disabled=on||b.dataset.tried==='yes';
    }
    async function reset(){
      if(running)return;
      const ticket=++selection;
      hunt=null;turn=0;ball.hidden=true;seek.textContent='嗅聞尋寶';
      field.querySelectorAll('.park-spot,canvas').forEach(el=>el.remove());
      const selected=[lead.value,peer.value].filter(Boolean);
      ready=false;retry.hidden=true;
      lead.disabled=false;peer.disabled=s.dogs.length===1;
      toss.disabled=target.disabled=seek.disabled=true;
      friendship.textContent='';note.textContent='小狗正在前往公園…';
      const loaded=await Promise.all(selected.map(id=>Art.needDog(id).catch(()=>false)));
      if(!alive()||ticket!==selection)return;
      if(loaded.includes(false)){
        note.textContent=name(selected[loaded.indexOf(false)])+'的圖片載入失敗，可以重試或換一隻小狗。';
        retry.hidden=false;return;
      }
      ready=true;
      actors=selected.map((id,i)=>{
        const dog=Dogs.owned(s,id),pic=DogUI.thumb(id,120,0,dog.shiny);
        pic.setAttribute('aria-label',name(id));field.append(pic);
        const a={dog,pic,home:selected.length===1 ? .5 : i ? .73 : .27};
        position(a,a.home,0,0);return a;
      });
      note.textContent='點草地選落點，或按「丟球」。';
      lock(false);bond();
    }
    function partners(){
      const a=Dogs.owned(s,lead.value);
      peer.replaceChildren(new Option('單獨玩',''));
      const others=s.dogs.filter(o=>o!==a).sort((x,y)=>Pals.rank(a,y.id)-Pals.rank(a,x.id));
      for(const o of others)peer.add(new Option(name(o.id)+(Pals.isPal(s,a.id,o.id)?' · 熟伴':''),o.id));
      peer.value=others[0]?.id||'';reset();
    }
    function startHunt(){
      const spots=['左邊','中間','右邊'];
      hunt={answer:Math.floor(Math.random()*3)};
      note.textContent='小狗聞到了藏起來的球！選一處草叢找找看。';
      seek.textContent='取消尋寶';toss.disabled=target.disabled=true;
      spots.forEach((label,i)=>{
        const x=.17+i*.33;
        const b=add(field,'button','？',()=>play('parkFind',x,i),'park-spot');
        b.style.left=x*100+'%';b.setAttribute('aria-label','找找'+label);
      });
    }
    function finish(kind,index,runner){
      if(!alive())return;
      if(hunt&&index!==hunt.answer){
        const b=field.querySelectorAll('.park-spot')[index];
        b.dataset.tried='yes';b.textContent=index<hunt.answer?'→':'←';
        b.setAttribute('aria-label',b.getAttribute('aria-label')+'，已找過，往'+(index<hunt.answer?'右':'左')+'邊找');
        note.textContent=name(runner.id)+'朝'+(index<hunt.answer?'右':'左')+'邊嗅了嗅，再找找看！';
        lock(false);toss.disabled=true;return;
      }
      const [a,b]=ids();
      const gained=b&&Pals.playTogether(s,a,b);
      for(const {dog} of actors){
        Dogs.together(s,dog.id);
        dog.parkDay??=[s.year,s.month,s.day];
      }
      Game.record(kind,1);Game.save();
      Sound.play('bark',runner.id,'play'); Bgm.cue('pet',runner.id);
      note.textContent=name(runner.id)+(hunt?'找到藏起來的球了！':'把球帶回來了！')+
        (Sound.prefs.dog?'':'（犬聲已關閉）');
      if(gained&&Pals.isPal(s,a,b))peer.selectedOptions[0].textContent=name(b)+' · 熟伴';
      hunt=null;turn++;seek.textContent='嗅聞尋寶';
      field.querySelectorAll('.park-spot').forEach(el=>el.remove());
      lock(false);bond(gained?'友情 ＋1 · ':'');
    }
    function play(kind,x,index){
      if(!ready||!alive()||running||!!hunt!==(kind==='parkFind'))return;
      lock(true);
      const runner=actors[turn%actors.length];let elapsed=0,last=performance.now();
      const quiet=document.documentElement.classList.contains('quiet');
      const found=!hunt||index===hunt.answer;
      function move(now){
        if(!alive())return;
        if(document.hidden){last=now;frame=requestAnimationFrame(move);return}
        elapsed+=Math.max(0,Math.min(80,now-last));last=now;
        const t=quiet?1:Math.min(1,elapsed/1450);
        const out=Math.min(1,t*2),back=Math.max(0,t*2-1);
        for(const a of actors){
          const active=a===runner;
          const destination=active?x:x+(x>.5?-.22:.22);
          const u=(out-back)*(active?1:.8);
          const direction=(destination-a.home)*(t<.5?1:-1);
          position(a,a.home+(destination-a.home)*u,
            t===1?0:Math.abs(Math.sin(t*Math.PI*6))*7, t===1?0:1+Math.floor(t*12)%2,
            t===1?undefined:direction);
        }
        ball.hidden=t===1||!!hunt&&(!found||t<.5);
        ball.style.left=(t<.5 ? .5+(x-.5)*out : x+(runner.home-x)*back)*100+'%';
        ball.style.bottom=(t<.5?12+53*4*out*(1-out):17)+'%';
        if(t<1)frame=requestAnimationFrame(move);
        else finish(kind,index,runner.dog);
      }
      frame=requestAnimationFrame(move);
    }
    target.onclick=e=>{
      const rect=target.getBoundingClientRect();
      play('parkBall',e.detail?Math.max(.14,Math.min(.86,(e.clientX-rect.left)/rect.width)):.75);
    };
    DogSearch.attach(lead,s);DogSearch.attach(peer,s);
    lead.onchange=partners;peer.onchange=reset;
    d.addEventListener('close',()=>{cancelAnimationFrame(frame);if(s===Game.s)UI.refresh(s)},{once:true});
    partners();
  }
  document.getElementById('btn-park').onclick=open;
  return {open};
})();
