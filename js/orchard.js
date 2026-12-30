// Presentation only. Keep UI preferences independent of save slots.
const Orchard = (() => {
  const $ = id => document.getElementById(id);
  function element(tag,id,parent) {
    const e=document.createElement(tag); if(id)e.id=id; parent.append(e);return e;
  }
  const card=element('aside','today-card',document.body);
  const fold=element('button','today-fold',card), hint=element('button','today-hint',card);
  const learn=element('button','today-learn',card);
  learn.hidden=true;
  learn.onclick=()=>{if(World.canMove?.())Meadow.handbook()};
  const setting=element('button','btn-hints',$('fn-set'));
  setting.className='small';
  function pref(k){try{return localStorage.getItem('orchard-'+k)==='1'}catch{return false}}
  function store(k,v){try{localStorage.setItem('orchard-'+k,v?'1':'0')}catch{}}
  function preference(key,cls,title,defaultOn){
    const button=element('button','btn-'+key,$('fn-set'));button.className='small';
    let active=defaultOn?!pref(key+'-normal'):pref(key);
    const apply=()=>{
      document.documentElement.classList.toggle(cls,active);
      button.textContent=title+' · '+(active?'開':'關');
      button.setAttribute('aria-pressed',String(active));
    };
    button.onclick=()=>{active=!active;store(key,active);store(key+'-normal',!active);apply()};
    apply();
  }
  preference('motion','quiet','減少動態',matchMedia('(prefers-reduced-motion: reduce)').matches);
  preference('large','readable','大字閱讀',false);
  $('toast').setAttribute('role','status');
  let closed=pref('fold'), off=pref('off'),last='';
  function paint(){
    card.hidden=off;setting.setAttribute('aria-pressed',String(!off));
    hint.hidden=closed;
    learn.hidden=closed||!learn.dataset.progress;
    fold.textContent='今日牧場 '+(closed?'＋':'－');
    fold.setAttribute('aria-expanded',String(!closed));
    setting.textContent='牧場提示 · '+(off?'關':'開');
  }
  fold.onclick=()=>{closed=!closed;store('fold',closed);paint()};
  setting.onclick=()=>{off=!off;store('off',off);paint()};
  paint();Meadow.init();
  function refresh(s){
    Meadow.update(s);
    const done=Meadow.firstSteps(s).filter(Boolean).length;
    const progress=s.year===1&&s.month===1&&s.day<=3&&done<3?String(done):'';
    if(learn.dataset.progress!==progress){
      learn.dataset.progress=progress;
      learn.textContent='新手指南 · '+progress+' / 3 ›';
      learn.hidden=closed||!progress;
    }
    if(World.area==='ranch'){
      const r=s.ranch;
      const text=!r?'到畜舍認識小羊':Ranch.total(r.basket)?'收取 '+Ranch.total(r.basket)+' 份產物':r.care?'今天已餵飽 '+r.care.count+' 隻':'畜舍 '+r.herd.length+' 隻 · 牧草 '+r.feed+' 份';
      Art.fill(hint,'畜牧區 · '+text+' ›');last='';
      hint.onclick=()=>{if(World.canMove?.())RanchUI.open()};return;
    }
    const {ripe,left,empty,task}=Meadow.fieldPlan(s);
    const [key,msg]=Game.isNight(s)||!Game.canSpend()?['menu',!Mobile.on?'🌙 查看下方夜間行動':Game.canSpend()?'🌙 今晚想去哪裡？':'🌙 該休息了']: 
      task==='harvest'?['harvest','🌾 收成 '+ripe+' 塊成熟作物']:
      task==='farm'?['farm',s.dogs.length?'💧 照顧 '+left+' 塊田':'🐾 務農，遇見第一隻小狗']:
      task==='sow'?['sow',s.dogs.length?'🌱 播種 · 空田 '+empty+' 塊':'🌱 點這裡播種，再務農遇見小狗']:
      Requests.readyCount(s)?['req','📜 委託可以交件了']:
      empty?['inv','🎒 查看種子 · 晚上逛雜貨商']:['fish','🎣 田裡忙完了，去釣魚'];
    if(last!==msg){Art.fill(hint,msg+' ›');last=msg}
    hint.onclick=()=>{
      if(!World.canMove?.())return;
      if(key==='menu'){if(Mobile.on)Mobile.open('act');else {const first=document.querySelector('#actions .action-row:not(.hidden) button:enabled')||$('btn-sleep');first.focus();UI.toast('夜間行動在畫面下方，可前往村莊、陪伴小狗或休息。')}}
      else (document.querySelector('#actions [data-action="'+key+'"]')||$('btn-'+key)).click();
    };
  }
  function menu(tab){
    $('fn-box').dataset.tab=tab;
    let diary=$('daily-log')||element('section','daily-log',$('fn-box'));
    diary.hidden=!['journal','all'].includes(tab);
    diary.textContent=Game.dateText()+' · 今日紀錄\n'+Game.recap().replace(/^晚安 · /,'')+'\n'+Meadow.summary(Game.s);
    $('fn-head').querySelector('h2').textContent=({act:'今天的行動',journal:'牧場日誌',more:'更多與設定'})[tab]||'功能';
  }
  function dock(){
    $('fn-btn').tabIndex=-1;
    const nav=element('nav','farm-dock',document.body);
    nav.setAttribute('aria-label','牧場捷徑');
    for(const [key,label,fn] of [
      ['act','🌱 行動',()=>Mobile.open('act')],
      ['dogs','🐾 夥伴',()=>DogUI.dex(()=>UI.refresh(Game.s),'dog')],
      ['bag','🎒 背包',()=>$('btn-inv').click()],
      ['journal','📖 日誌',()=>Mobile.open('journal')],
      ['more','🗺️ 更多',()=>Mobile.open('more')]
    ]){
      const b=element('button','dock-'+key,nav);Art.fill(b,label);
      b.onclick=()=>{if(World.canMove?.())fn()};
    }
    const album=element('button','btn-album',$('fn-main'));
    album.className='small';Art.fill(album,'💖 相簿');
    album.onclick=()=>DogUI.dex(()=>UI.refresh(Game.s),'album');
    $('btn-dex').after(album);Meadow.update(Game.s);
    $('fn-btn').setAttribute('aria-label','全部功能');
  }
  function field(box,marks){
    if(off)return;
    const s=Game.s, showGuide=!!learn.dataset.progress&&!closed;
    const text=element(showGuide?'button':'div','field-note',box);
    if(showGuide)text.onclick=learn.onclick;
    const bugs=s.farm.filter(t=>t.bug).length;
    const {task,empty,ripe}=Meadow.fieldPlan(s);
    const next=!s.dogs.length&&task==='farm'?'務農遇見小狗':
      '空田 '+empty+' · 可收 '+ripe+' · 蟲害 '+bugs;
    Art.fill(text,(showGuide?'新手指南 › ':'')+next);
    if(marks.length)return;
    const visited=new Set();
    for(const [i,t] of s.farm.entries()){
      const label=t.state==='ready'?'🌱':t.bug?'🐛':t.state==='sown'&&!t.farmed?'💧':t.state==='empty'?'🌱':'';
      if(!label||visited.has(label+t.state))continue;
      visited.add(label+t.state);
      const mark=element('div','',document.body);mark.className='plot-guide';
      Art.fill(mark,t.state==='ready'?'🌾':label);marks.push([i,mark]);
    }
  }
  return {refresh,dock,menu,field,get hints(){return !off}};
})();
