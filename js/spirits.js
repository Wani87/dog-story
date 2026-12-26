// 神犬演出只讀收藏，已看過的夜間事件另外記在 flags。
const Spirits = (() => {
  const titles = {peak:'鈴森 · 古杉之主',pool:'澪 · 水蓮之主',pair:'一聲鈴，兩道水紋'};
  const lines = {
    peak:'鈴聲穿過杉林。你抬起頭，金色枝椏間，還是那雙熟悉的眼睛。',
    pool:'潭水忽然靜了。浪花在澪的尾尖捲起，托起一整條星河。',
    pair:'百年前，牠們隔著山林與流水，守護著同一個孩子。\n百年後，牠們終於能在同一個屋簷下，安心地睡去。'
  };
  function sound(key) { Sound.play(key==='peak'?'cedarBell':'lotusDrop'); }
  function show(key,kind='form') {
    if (document.getElementById('spirit-show')) return Promise.resolve(false);
    const s=Game.s, pair=key==='pair', arrival=kind==='arrival';
    if (pair ? Divine.home(s).length!==2 : !s.divine[key] || (arrival && !s.divine[key].home) || s.divine[key].given<Divine.list.find(d=>d.place===key).need) return Promise.resolve(false);
    return new Promise(resolve=>{
      const box=document.createElement('dialog');
      box.id='spirit-show'; box.className=key+' '+kind;
      box.setAttribute('aria-labelledby','spirit-name');
      box.innerHTML='<small></small><h2 id="spirit-name"></h2><div class="spirit-stage"><img alt=""><div class="dust"></div></div><p></p><button>收起</button>';
      box.querySelector('small').textContent=pair?'神犬回憶　·　百年重逢':arrival?'特殊收藏　·　降臨牧場':'神獸姿態　·　上貢圓滿';
      box.querySelector('h2').textContent=titles[key];
      const message=box.querySelector('p'), stage=box.querySelector('.spirit-stage');
      const img=stage.querySelector('img');
      img.alt=titles[key];
      message.textContent=arrival ? (key==='peak'?'一聲清鈴，嫩芽沿著牧場小徑冒出。鈴森把下巴擱在你掌心。':'腳邊泛起水紋，澪銜著一朵水蓮，在新家的門前等你。') : lines[key];
      if (arrival) stage.append(Divine.portrait(Divine.list.find(d=>d.place===key)));
      for(let i=0;i<18;i++){
        const mote=document.createElement('i');
        mote.style.cssText='left:'+((i*37+5)%99)+'%;animation-delay:-'+(i*.41)+'s;animation-duration:'+(2+i%5*.4)+'s';
        stage.querySelector('.dust').append(mote);
      }
      const timers=[];
      box.onkeydown=e=>e.stopPropagation();
      box.querySelector('button').onclick=()=>box.close();
      box.onclose=()=>{timers.forEach(clearTimeout);box.remove();resolve(true);};
      document.body.append(box);box.showModal();
      sound(pair?'peak':key);
      if (pair) timers.push(setTimeout(()=>sound('pool'),950));
      Art.need('spirit').then(ok=>{
        if (!box.open) return;
        if (ok) img.src=Art.icon('spirit_'+key);
        else img.alt='插圖載入失敗，可在圖鑑重看';
      });
      if (pair) {
        // 先在月色中搖鈴、銜花，再揭開重逢插圖。關閉後不保留計時器。
        Promise.all(Divine.list.map(d=>Art.needNight(d.id))).then(([cedar,lotus])=>{
          if (!box.open || !cedar.bell || !lotus.lotus) return;
          const c=document.createElement('canvas');c.width=800;c.height=460;
          const g=c.getContext('2d');stage.append(c);
          const pose=(src,f,x,mirror)=>{
            g.save();g.translate(x,40);if(mirror)g.scale(-1,1);
            g.drawImage(src,f*src.width/2,0,src.width/2,src.height,0,0,406,406);g.restore();
          };
          for(let i=0;i<7;i++)timers.push(setTimeout(()=>{
            g.clearRect(0,0,800,460);
            pose(cedar.bell,i<4?i%2:1,10,false);pose(lotus.lotus,i<4?1:0,790,true);
          },230*i));
          stage.classList.add('meeting');
        });
      }
    });
  }
  function replay(parent,key,kind,label){
    const b=document.createElement('button');
    b.textContent=label; b.onclick=()=>show(key,kind); parent.append(b);
  }
  function gallery(box,s){
    if (Divine.home(s).length!==2) return;
    const p=document.createElement('article');p.className='divine-card reunion';
    if(s.flags.divineReunion) replay(p,'pair','memory','重看「百年重逢」');
    else p.textContent='月夜的約定　·　入夜後，在牧場靜候兩隻神犬。';
    box.append(p);
  }

  // 在牧場停留才計時，避免打斷釣魚、對話或玩家手動操作。
  let save, day, elapsed=0, done=false;
  function night(dt,s,actors,random=Math.random){
    const stamp=s.year+'-'+s.month+'-'+s.day;
    if(save!==s || stamp!==day){save=s;day=stamp;elapsed=0;done=false;}
    if(done || !Game.isNight() || !World.canMove?.() || document.hidden || document.body.classList.contains('in-home') || document.querySelector('dialog[open]'))return;
    elapsed+=dt;
    if(elapsed<6)return;
    const dogs=Divine.home(s);
    if(!dogs.length || dogs.some(d=>!actors[d.id]))return;
    done=true;
    if(dogs.length===2 && s.flags.divineNight!==stamp && (!s.flags.divineReunion || random()<.18)){
      s.flags.divineNight=stamp;s.flags.divineReunion=true;Game.save();
      show('pair','memory');return;
    }
    if(s.flags.divineNight===stamp)return;
    s.flags.divineNight=stamp;Game.save();
    for(const d of dogs) if(random()<.25) DogLife.divineAct(actors[d.id],'manifest');
  }
  return {show,replay,gallery,night,sound};
})();
