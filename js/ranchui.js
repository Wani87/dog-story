// 畜牧手帳與放牧。用既有畜舍、犬種定稿，跟小狗公園共用可關閉的對話框。
const RanchUI = (() => {
  const {sheet,add}=Meadow;
  const name=id=>DOG_BY_ID[id]?.name||'小狗';
  const dayArt=()=>['spring','summer','autumn','winter'][Game.seasonIndex()];
  function picture(parent,key,alt='',cls=''){
    const url=Art.icon(key);
    if(!url)return add(parent,'span',alt,null,cls);
    const img=add(parent,'img','',null,cls);img.alt=alt;img.src=url;return img;
  }
  function open(tab='barn'){
    if(Busy.is()||document.querySelector('#meadow[open]'))return;
    const s=Game.s,d=sheet('畜牧手帳');
    d.classList.add('ranch');
    const body=add(d,'div','',null,'rn-body');
    let saving=false,frame=0,turn=0,controlsLife;
    const alive=()=>d.isConnected&&d.open&&Game.s===s;
    d.addEventListener('close',()=>{controlsLife?.abort();cancelAnimationFrame(frame);if(Game.s===s)UI.refresh(s)},{once:true});
    d.addEventListener('cancel',e=>{if(saving)e.preventDefault()});
    function head(text){
      d.querySelector('header strong').textContent=text;
      controlsLife?.abort();d.scrollTop=0;body.replaceChildren();turn++;cancelAnimationFrame(frame);
    }
    const btn=(box,id,text,fn,cls='')=>{
      const b=add(box,'button',text,fn,cls);b.id='rn-'+id;return b;
    };
    async function run(op,arg,message,page=tab){
      if(!alive()||saving)return;
      const reason=Ranch.check(s,op,arg);
      if(reason)return draw(reason);
      saving=true;body.inert=true;d.querySelector('header button').disabled=true;
      const hour=s.hour;
      const result=await Game.commit(state=>{
        if(state!==s||Ranch.check(s,op,arg))return null;
        const {lead,helper}=Ranch.team(s);
        const prior={gold:s.gold,hour,inventory:{...s.inventory},ranch:s.ranch&&structuredClone(s.ranch)};
        if(s.journal)prior.journal={...s.journal};
        const dogs=op==='graze'?s.dogs.filter(x=>x.id===lead||x.id===helper).map(x=>[x,{...x}]):[];
        const daily={...s.dogDaily}, grew=s.grew?.slice();
        const rollback=()=>{
          Object.assign(s,prior);
          if(!prior.ranch)delete s.ranch;
          if(!prior.journal)delete s.journal;
          if(!dogs.length)return;
          s.dogDaily=daily;if(grew)s.grew=grew;else delete s.grew;
          for(const [dog,old] of dogs){for(const k in dog)if(!(k in old))delete dog[k];Object.assign(dog,old)}
        };
        try {
          if(Ranch.act(s,op,arg)){
            if(prior.gold>s.gold)Game.record('shopping',prior.gold-s.gold);
            return rollback;
          }
        }
        catch(e){rollback();throw e}
        return null;
      });
      saving=false;body.inert=false;d.querySelector('header button').disabled=false;
      if(!alive())return;
      if(result!=='ok')return draw('這次沒能存檔，已保留原本的進度。請再試一次。');
      if(s.hour!==hour)Game.emit(Game.isNight()?'nightfall':'time');
      tab=page;draw(message);
    }
    function strip(box,k,title,sub){
      const row=add(box,'div','',null,'rn-line');
      picture(row,k);
      const label=add(row,'div');add(label,'strong',title);add(label,'small',sub);
      return row;
    }
    function banner(box,start){
      const card=add(box,'div','',null,'rn-banner');
      const text=add(card,'div');
      add(text,'strong',start?'小羊等你帶牠回家':'我的畜舍');
      add(text,'span',start?'第一隻綿羊和 6 份牧草免費':s.ranch.herd.length+' / '+Ranch.size(s.ranch)+' 隻　牧草 '+s.ranch.feed+' 份');
      picture(card,start?'farm_lamb':'farm_barn');
    }
    function draw(msg){
      head('畜牧手帳');
      const r=s.ranch;
      const notice=()=>{if(msg)add(body,'div',msg,null,'rn-msg').setAttribute('role','status')};
      if(!r){
        banner(body,true);notice();
        add(body,'p','帶小狗一起趕羊，或用牧草餵整群動物。照顧小羊兩晚，就能剪下第一份羊毛。');
        if(s.dogs.length)btn(body,'start','免費領養小羊',()=>run('start','',Game.isNight()?'小羊到家了！明早再和小狗一起放牧吧。':'小羊到家了！今天就能和小狗一起放牧。','barn'),'rn-main rn-wide');
        else {add(body,'p',Ranch.check(s,'start'));Meadow.link(d,'打開新手指南',Meadow.handbook)}
        return;
      }
      const nav=add(body,'div','',null,'rn-tabs');
      for(const [key,label] of [['barn','畜舍'],['team','牧犬'],['store','補給與擴建']]){
        btn(nav,key,label,()=>{tab=key;draw()}).setAttribute('aria-pressed',tab===key);
      }
      notice();
      if(tab==='store')return store(r);
      if(tab==='team')return team(r);
      barn(r);
    }
    function barn(r){
      banner(body,false);btn(body,'memories','畜舍合照與履歷',Neighbors.barn);
      const n=r.herd.length,{lead,helper}=Ranch.team(s,r),today=r.care;
      const ready=Ranch.total(r.basket);
      if(ready){
        const row=add(body,'div','',null,'rn-harvest');
        const goods=Object.entries(r.basket).map(([k,v])=>Ranch.goods[k].name+' ×'+v).join('、');
        const list=add(row,'strong','',null,'rn-products');
        for(const [key,n] of Object.entries(r.basket)){
          const it=Ranch.goods[key];
          add(list,'span','[['+key+'|'+it.emoji+']] '+it.name+' ×'+n);
        }
        btn(row,'collect','全部收取',()=>run('collect','','已收進背包 · '+goods+'。晚上可到村莊出售。'));
      }
      if(today){
        const later=n-today.count;
        add(body,'p','今天已'+(today.kind==='graze'?'放牧':'餵食')+' '+today.count+' 隻。'+(later?'新來的 '+later+' 隻明天加入。':'明早再來看看牠們吧！'));
      }else{
        if(r.last==='short')add(body,'p','昨晚牧草不夠，牧犬沒有餵食。動物都平安。',null,'rn-warn');
        if(r.last==='fed')add(body,'small','昨晚牧犬已幫忙餵食。');
        add(body,'p','牧犬 · '+[lead,helper].filter(Boolean).map(name).join('、')+(r.auto?'　夜間代班已開':''));
        if(!Game.isNight()){
          const row=add(body,'div','',null,'rn-actions');
          btn(row,'ridge','石坡挑戰',()=>graze('ridge')).disabled=!!Ranch.check(s,'graze');
          btn(row,'graze','一起放牧',graze,'rn-main').disabled=!!Ranch.check(s,'graze');
          btn(row,'feed','餵食 −'+n+' 份',()=>run('feed','','全都吃飽了，明早會長大一點。')).disabled=!!Ranch.check(s,'feed');
          add(body,'small','每天選一次，花 1 小時。放牧免消耗牧草，親密度 +8。餵食 +4。');
        }else add(body,'small',r.auto?(r.feed<n?'存糧不足，請到補給添購。':'入睡時牧犬會用 '+n+' 份牧草餵食。'):'明早 6 點起可以照顧動物。');
      }
      add(body,'h3','動物近況');
      r.herd.forEach((a,i)=>{
        const b=Ranch.breeds[a.kind],little=a.days<b.grow;
        const cared=today&&i<today.count;
        const when=Ranch.next(a)===1&&cared?'明早':cared?'含今晚共 '+Ranch.next(a)+' 晚':'還要照顧 '+Ranch.next(a)+' 晚';
        const line=strip(body,little?Ranch.youngArt(b,Art.icon):b.art,b.name+' · '+(little?'幼年':'成年'),when+' · '+b.good);
        if(a.nickname){const label=document.createElement('strong');label.textContent=a.nickname;line.querySelector("div").prepend(label)}
        const heart=add(line,'span','♥ '+a.bond,null,'rn-bond');heart.setAttribute('aria-label','親密度 '+a.bond);
      });
      add(body,'small','親密度達 50 會產出優質畜產品。沒照顧只會暫停成長，收成籃會替你留著每份產物。');
    }
    function store(r){
      add(body,'p','金幣 '+s.gold.toLocaleString()+'　牧草 '+r.feed+' 份　可用玉米 '+Requests.available(s,'crop_corn')+' 個');
      const reserved=Requests.stock(s,'crop_corn').held;
      if(reserved)add(body,'small','玉米已有 '+reserved+' 個預留給委託。');
      const supply=add(body,'div','',null,'rn-actions');
      btn(supply,'stock','60 金幣換 12 份',()=>run('stock','','添了 12 份牧草。')).disabled=!!Ranch.check(s,'stock');
      btn(supply,'mill','1 玉米換 5 份',()=>run('mill','','磨好了 5 份飼糧，已放進牧草庫。')).disabled=!!Ranch.check(s,'mill');
      add(body,'h3','迎接新夥伴　'+r.herd.length+' / '+Ranch.size(r));
      add(body,'small','每種最多 3 隻。'+(r.care?'今天照顧過了，新夥伴明天開始成長。':'成年時會有第一份收穫。'));
      for(const [k,b] of Object.entries(Ranch.breeds)){
        const preview=k==='sheep'?b.art:Ranch.youngArt(b,Art.icon);
        const row=strip(body,preview,b.name+' · '+b.grow+' 晚成年','每 '+b.cycle+' 晚產'+b.good+' · '+b.price+' 金幣');
        const reason=Ranch.check(s,'buy',k);
        const button=btn(row,'buy-'+k,(reason&&reason!=='金幣不足')?reason:b.cost+' 金幣',()=>confirm('迎接'+b.name,'花 '+b.cost+' 金幣，讓'+b.name+'住進畜舍？','buy',k,b.name+'到家了！'));
        button.disabled=!!reason;
      }
      const lv=Ranch.levels[r.level+1];if(!lv)return;
      add(body,'h3','擴建到 '+lv.cap+' 隻');
      const cost=[lv.cost+' 金幣',...Object.entries(lv.items).map(([k,v])=>MATERIALS[k].name+' 可用 '+Requests.available(s,k)+'/'+v)].join('、');
      add(body,'p',cost);
      const reason=Ranch.check(s,'expand');
      btn(body,'expand',reason||'擴建畜舍',()=>confirm('擴建畜舍',cost+'，確定施工？','expand','','擴建完成！畜舍能住 '+lv.cap+' 隻了。'),'rn-wide').disabled=!!reason;
    }
    function confirm(title,question,op,arg,msg){
      head(title);add(body,'p',question);
      const row=add(body,'div','',null,'rn-actions');
      btn(row,'back','再想想',()=>draw());btn(row,'confirm','確定',()=>run(op,arg,msg),'rn-main');
    }
    function team(r){
      const chosen=Ranch.baseTeam(s),duty=Ranch.team(s);
      if(duty.lead!==chosen.lead||duty.helper!==chosen.helper)add(body,'p','今日輪值 · '+([duty.lead,duty.helper].filter(Boolean).map(name).join('、')||'無可用牧犬')+'。以下調整常設隊伍。');
      add(body,'p','每隻小狗都能當牧犬，換班不會更動隨行隊伍或農田值日。');
      for(const [role,title] of [['lead','領隊'],['helper','守門夥伴']]){
        const row=add(body,'div','',null,'rn-team'),id=chosen[role];
        if(id)row.append(DogUI.thumb(id,112,0,Dogs.owned(s,id).shiny));
        else picture(row,'farm_hay_bale');
        const label=add(row,'label',title);
        const sel=add(label,'select');sel.setAttribute('aria-label',title);
        if(role==='helper')sel.add(new Option('單獨放牧',''));
        for(const dog of s.dogs)if(role==='lead'||dog.id!==chosen.lead)sel.add(new Option(name(dog.id),dog.id));
        sel.value=id;DogSearch.attach(sel,s);
        sel.onchange=()=>run(role,sel.value,'已調整放牧夥伴。');
        if(id)add(label,'small','放牧 '+(r.training[id]||0)+' 次 · 信賴 '+Dogs.owned(s,id).trust);
      }
      add(body,'small','領隊越熟練，吠叫能傳得越遠。守門夥伴會把偏離入口的羊帶回羊圈。兩隻都能增加信賴。');
      add(body,'h3','睡前代班');
      add(body,'small','今天忘了照顧，入睡時才會消耗牧草，每隻 1 份。牧草不夠就全群休息，不扣金幣。');
      btn(body,'auto',r.rounds<3?'一起放牧 '+r.rounds+' / 3 次後開放':r.auto?'已開啟代班 · 按此關閉':'交給牧犬代班',()=>run('auto','','已變更睡前代班。'),'rn-wide').disabled=!!Ranch.check(s,'auto');
    }
    function graze(mode){
      const hard=mode==='ridge';
      if(Ranch.check(s,'graze'))return;
      head(hard?'石坡挑戰 · 繞過岩石':'趕羊回家');
      const session=turn,{lead,helper}=Ranch.team(s);
      const count=(hard?5:3)+Math.min(2,s.ranch.level);
      const header=add(body,'div','',null,'rn-score');
      add(header,'strong',name(lead));const score=add(header,'b','');
      score.setAttribute('role','status');
      const field=add(body,'div','',null,'rn-field');field.tabIndex=0;field.setAttribute('aria-label','點羊後方讓小狗驅趕，也可用方向鍵移動、空白鍵吠叫。');
      const ground=Art.icon('ground_grass_'+dayArt());
      if(ground)field.style.backgroundImage='url("'+ground+'")';
      add(field,'span','',null,'rn-pen');picture(field,'farm_barn','','rn-house');
      add(field,'b','羊圈',null,'rn-gate');
      const dog=(id,x,y)=>{
        const pic=DogUI.thumb(id,120,0,Dogs.owned(s,id).shiny);
        pic.className='rn-runner';field.append(pic);return {x,y,pic};
      };
      const pup=dog(lead,14,52),buddy=helper&&dog(helper,90,82);
      const flock=Array.from({length:count},(_,i)=>{
        const a=picture(field,i===1?'farm_lamb':'farm_sheep_stand','🐑','rn-sheep');
        const [x,y]=[[42,30],[58,51],[36,74],[57,80],[61,21],[25,48],[26,81]][i];
        return {pic:a,x:x+Math.random()*6-3,y,vx:0,vy:0};
      });
      let tx=pup.x,ty=pup.y,prev=performance.now(),wait=0,done=false;
      const keys=new Set(),clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
      const controls=add(body,'div','',null,'rn-actions');
      const bark=btn(controls,'bark','吠叫',woof,'rn-main');
      btn(controls,'cancel','先回畜舍',()=>draw('已回畜舍，沒有扣時間。'));
      add(body,'small','點草地或拖曳，讓小狗從左邊靠近羊，吠叫能趕得更遠。把草場的 '+count+' 隻練習羊趕進右側羊圈，家裡的動物就都吃飽了。');
      btn(controls,'guide','走到羊後方',()=>{
        const a=flock.find(x=>!x.home);
        if(a){tx=Math.max(5,a.x-9);ty=a.y}
      });
      const rocks=hard?[[46,52],[60,34]]:[];
      for(const [x,y] of rocks){
        const stone=add(field,'span','🪨',null,'rn-rock');
        stone.style.left=x+'%';stone.style.top=y+'%';
      }
      const mark=add(field,'i','',null,'rn-mark');
      const place=a=>{
        a.pic.style.left=a.x+'%';a.pic.style.top=a.y+'%';
        a.pic.style.zIndex=String(Math.round(a.y));
      };
      function point(e){
        const rect=field.getBoundingClientRect();
        tx=clamp((e.clientX-rect.left)/rect.width*100,5,91);
        ty=clamp((e.clientY-rect.top)/rect.height*100,13,92);
      }
      // 轉向、鎖屏或切換 App 可能收不到原手勢的放開事件。
      let pointer=null;
      controlsLife=new AbortController();
      const options={signal:controlsLife.signal};
      function interrupt(){
        keys.clear();pointer=null;tx=pup.x;ty=pup.y;
        prev=performance.now();
      }
      document.addEventListener('visibilitychange',interrupt,options);
      for(const event of ['blur','resize','pagehide'])window.addEventListener(event,interrupt,options);
      field.onpointerdown=e=>{
        if(!e.isPrimary||document.hidden)return;
        pointer=e.pointerId;field.setPointerCapture(pointer);point(e);
      };
      field.onpointermove=e=>{if(pointer===e.pointerId&&field.hasPointerCapture(pointer))point(e)};
      field.onpointerup=e=>{if(pointer===e.pointerId)pointer=null};
      field.onpointercancel=field.onlostpointercapture=e=>{if(pointer===e.pointerId)interrupt()};
      field.onkeydown=e=>{
        if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].includes(e.key))return;
        e.preventDefault();e.stopPropagation();
        if(e.key===' '){if(!e.repeat)woof()}else keys.add(e.key);
      };
      field.onkeyup=e=>keys.delete(e.key);field.onblur=()=>keys.clear();
      function push(a,dx,dy,power){
        // 水平驅趕為主，靠近圍欄時往入口收攏，邊角不會卡羊。
        const m=Math.max(.5,Math.hypot(dx,dy));
        a.vx+=(dx/m)*power;a.vy+=dy/m*power*.52;
      }
      function woof(){
        if(wait>0||done||document.hidden)return;
        wait=1.15;Sound.play('bark',lead,'play');
        pup.pic.classList.add('rn-call');
        for(const a of flock)if(!a.home){
          const dx=a.x-pup.x,dy=(a.y-pup.y)*.60;
          if(Math.hypot(dx,dy)<37+Math.min(10,s.ranch.training[lead]||0))push(a,dx,dy,56);
        }
      }
      const quiet=document.documentElement.classList.contains('quiet');
      function tick(t){
        if(!alive()||session!==turn||done)return;
        if(document.hidden){prev=t;frame=requestAnimationFrame(tick);return}
        const dt=clamp((t-prev)/1000,0,.06);prev=t;
        wait=Math.max(0,wait-dt);
        if(wait<.82)pup.pic.classList.remove('rn-call');
        bark.disabled=wait>0;
        if(keys.size){
          tx=clamp(pup.x+12*(keys.has('ArrowRight')-keys.has('ArrowLeft')),5,91);
          ty=clamp(pup.y+20*(keys.has('ArrowDown')-keys.has('ArrowUp')),13,92);
        }
        const x=tx-pup.x,y=ty-pup.y,dist=Math.hypot(x,y*.60),speed=Math.min(1,dt*56/(dist||1));
        pup.x+=x*speed;pup.y+=y*speed;
        pup.pic.setFrame(dist<.5||quiet?0:1+Math.floor(t/130)%2);
        if(Math.abs(x)>.1)pup.pic.style.scale=x<0?'-1 1':'1';
        place(pup);mark.hidden=dist<1;place({x:tx,y:ty,pic:mark});
        const lost=flock.filter(a=>!a.home).sort((a,b)=>b.x-a.x);
        if(buddy){
          const target=lost[0],yy=target?.x>59?(target.y<50?17:87):80;
          buddy.y+=(yy-buddy.y)*Math.min(1,dt*5);buddy.pic.style.scale='-1 1';place(buddy);
        }
        for(const a of lost){
          const dx=a.x-pup.x,dy=(a.y-pup.y)*.60,range=Math.hypot(dx,dy);
          if(range<23)push(a,dx,dy,(23-range)*dt*13);
          for(const b of lost)if(a!==b&&Math.hypot(a.x-b.x,(a.y-b.y)*.60)<10)push(a,a.x-b.x,(a.y-b.y)*.60,dt*42);
          const drag=Math.exp(-dt*4);
          a.vx*=drag;a.vy*=drag;
          a.x=clamp(a.x+a.vx*dt,13,84);a.y=clamp(a.y+a.vy*dt,18,88);
          for(const [cx,cy] of rocks){
            const u=a.x-cx,v=(a.y-cy)*.6,r=Math.hypot(u,v);
            if(r<6){a.x=cx+6*u/(r||1);a.y=cy+10*(v||.01)/(r||1);a.vy+=Math.sign(v||1)*dt*65}
          }
          if(a.x>=64){
            a.y+=(52-a.y)*Math.min(1,dt*(helper?3:1.35));
            if(a.x>76)a.x+=dt*8;
          }
          if(a.x>=80&&Math.abs(a.y-52)<19){
            a.home=true;a.pic.hidden=true;
          }else{
            a.pic.style.scale=a.vx<-.3?'-1 1':'1';place(a);
          }
        }
        const n=flock.filter(a=>a.home).length;
        if(score.dataset.n!==String(n)){score.dataset.n=n;score.textContent='入圈 '+n+' / '+count+(Assist.guide?' → 右側羊圈，還有 '+(count-n)+' 隻':'')}
        if(n===count){
          done=true;
          run('graze',hard?'ridge':'','羊都回家了！今晚結算親密度 +8，不用餵草。'+(s.ranch.rounds===2?'牧犬可以代班了。':''),'barn');
        }else frame=requestAnimationFrame(tick);
      }
      field.focus({preventScroll:true});frame=requestAnimationFrame(tick);
    }
    if(tab==='graze'){
      tab='barn';
      if(s.ranch&&!Ranch.check(s,'graze'))graze();else draw(s.ranch?Ranch.check(s,'graze'):'');
    }else draw();
  }
  document.getElementById('btn-ranch').onclick=()=>open();
  return {open};
})();
