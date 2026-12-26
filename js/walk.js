// 散步奇遇。每列是標題、敘述、相對權重、獎勵（占位名稱在結算時才抽）。
const Walk = (() => {
  const events = {
    F01: ["散落的種子", "小狗在田埂旁發現散落的種子", 15, {"seed_tomato": 2}],
    F02: ["烏鴉的收藏", "小狗找到烏鴉藏在草叢裡的玉米", 15, {"seed_corn": 2}],
    F03: ["意外的收穫", "在田地角落發現遺漏的成熟作物", 15, {"crop_basic": 2}],
    F04: ["滾出來的南瓜", "一顆南瓜從草叢中滾出來", 15, {"crop_pumpkin": 1}],
    F05: ["小鳥的回禮", "小狗幫助掉出鳥巢的雛鳥", 8, {"seed_season": 2}],
    F06: ["逃跑的小雞", "小狗協助把迷路的小雞趕回雞舍", 8, {"gold": 50}],
    F07: ["蜜蜂的指引", "跟著蜜蜂找到一小片野生作物", 6, {"crop_season": 3}],
    F08: ["藏在木桶裡的包裹", "小狗從舊木桶後面叼出種子袋", 6, {"seed_pumpkin": 3}],
    F09: ["豐收的四葉草", "找到一株散發微光的四葉草", 4, {"seed_season": 4}],
    F10: ["農夫的遺產", "挖出以前農夫收藏的物資", 3, {"wood_common": 3, "ore_common": 2}],
    F11: ["神祕的種子", "在田埂下挖出閃亮的種子", 3, {"seed_starberry": 1}],
    F12: ["大地精靈的祝福", "柔和的金色光芒籠罩整座農莊", 2, {"seed_starberry": 2, "seed_season": 5, "gold": 150}],
    V01: ["路邊的零錢", "小狗在石板路的縫隙發現金幣", 15, {"gold": 20}],
    V02: ["老奶奶的謝禮", "小狗幫忙找回掉落的手帕", 15, {"gold": 30}],
    V03: ["雜貨店試用品", "老闆熱情地送你一些種子", 15, {"seed_basic": 2}],
    V04: ["搬運小幫手", "幫忙村民撿起散落的貨物", 15, {"gold": 40}],
    V05: ["鐵匠的剩料", "鐵匠送出用不完的材料", 8, {"ore_common": 2}],
    V06: ["木匠的贈禮", "幫忙整理木材後獲得謝禮", 8, {"wood_common": 3}],
    V07: ["迷路的孩子", "小狗帶著孩子找到家人", 6, {"gold": 80}],
    V08: ["商人的好心情", "路過的商人送你一份紀念品", 6, {"seed_season": 2, "gold": 30}],
    V09: ["找回失物", "小狗找到村民遺失的重要錢包", 4, {"gold": 150}],
    V10: ["神祕旅行商人", "遠方來的商人分享珍貴材料", 3, {"rare": 1}],
    V11: ["村長的表揚", "村長感謝你和小狗對村莊的幫助", 3, {"gold": 200}],
    V12: ["幸運大抽獎", "意外抽中村莊舉辦的神祕大獎", 2, {"gold": 500, "wood_rare": 1, "ore_rare": 1}],
    W01: ["倒木下的發現", "小狗在倒木底下找到能使用的木材", 15, {"wood_common": 1}],
    W02: ["發亮的小石頭", "溪流旁出現閃亮的礦石", 15, {"ore_common": 1}],
    W03: ["松鼠的秘密倉庫", "松鼠離開後留下一些收藏", 15, {"seed_basic": 2}],
    W04: ["獵人的補給包", "發現獵人留下的野外補給", 15, {"forage": 1}],
    W05: ["河狸的建築材料", "河狸在溪流旁留下多餘的木材", 8, {"wood_common": 3}],
    W06: ["岩壁的小裂縫", "小狗在岩石縫隙發現礦脈", 8, {"ore_common": 2}],
    W07: ["廢棄的露營地", "在熄滅的營火旁找到補給箱", 6, {"forage": 2, "gold": 30}],
    W08: ["樹洞裡的寶物", "小狗從空心倒木中叼出小包裹", 6, {"wood_common": 2, "ore_common": 1}],
    W09: ["百年古木", "巨木旁散發出淡淡的木頭香氣", 4, {"wood_rare": 1}],
    W10: ["星光礦脈", "岩壁中出現銀白色的光芒", 3, {"ore_rare": 1}],
    W11: ["精靈的足跡", "跟著發光的腳印找到神祕植物", 3, {"seed_starberry": 1, "forage": 1}],
    W12: ["森林守護者的寶箱", "巨木根部浮現一個古老的寶箱", 2, {"legend": 1, "gold": 200}],
  };
  const prefix = { farm:'F', village:'V', forest:'W' };
  const tier = id => id.endsWith('12') ? 'legend' : ['common','special','rare'][Math.floor((+id.slice(1)-1)/4)];
  function pick(area, seen, lucky, rnd) {
    const pool = Object.keys(events).filter(id => id[0] === prefix[area] && !seen.includes(id));
    const weight = id => events[id][2] + (lucky ? tier(id)==='common' ? -.25 : tier(id)==='legend' ? 1 : 0 : 0);
    let n = rnd() * pool.reduce((v,id) => v + weight(id),0);
    return pool.find(id => (n -= weight(id)) < 0) || pool.at(-1);
  }
  function resolve(s, area, id, season, rnd = Math.random) {
    const [title,story,,items] = events[id], rewards = {}, winter = id==='F07' && season===3;
    const any = a => a[Math.floor(rnd()*a.length)];
    const crop = ['strawberry','sunflower','sweetpotato','radish'][season];
    for (let [key,n] of Object.entries(items)) {
      if (key==='forage') key = Wild.seasonForage(season);
      if (key==='rare' || key==='legend') key = any(['wood_', 'ore_']) + key;
      key = key.replace('season',crop);
      if (key.endsWith('_basic')) key = key.replace('basic',any(['tomato','corn','pumpkin']));
      rewards[key] = n;
    }
    const has = job => s.party.some(k => DOG_BY_ID[k].trigger === job);
    const eligible = area==='farm' && has('farm') ? Object.keys(rewards).filter(k=>k.startsWith('seed_'))
      : area==='forest' && has('patrol') ? Object.keys(rewards).filter(k=>['wood_common','ore_common'].includes(k))
      : ['V08','V10'].includes(id) && has('fish') ? ['gold'] : [];
    if (eligible.length && rnd()<.1) {
      const k = any(eligible);
      rewards[k] = (rewards[k] || 0) + (k==='gold' ? 20 : 1);
    }
    const rank = tier(id), code = 'react_walk_'+rank+'_'+(rank==='legend' ? area : id.toLowerCase())+(winter?'_winter':'');
    return {id,rank,code,rewards,title:winter?'雪地裡的腳印':title,story:winter?'跟著兔子腳印找到白蘿蔔':s.party.length?story:story.replace('你和小狗','你').replace('小狗','你').replace('叼出','拿出')};
  }
  function grant(s, next, rewards) {
    const old = s.walk, gold = s.gold, inv = s.inventory, before = {};
    s.walk = next;
    for (const [k,n] of Object.entries(rewards)) {
      if (k==='gold') s.gold += n;
      else { before[k] = inv[k]; inv[k] = (inv[k]||0)+n; }
    }
    return () => {
      s.walk = old; s.gold = gold;
      for (const [k,v] of Object.entries(before)) if (v===undefined) delete inv[k]; else inv[k]=v;
    };
  }
  let pending = false, paused = false;
  function defer(distance) {
    if (!distance) return;
    const s = Game.s;
    if (s.walk?.day!==Wild.dayKey(s)) s.walk={day:Wild.dayKey(s),seen:[],left:0,meters:0};
    if (!pending && !s.walk.left && s.walk.seen.length<3) s.walk.meters += distance;
  }
  async function step(distance,dt,area,rnd=Math.random) {
    if (pending || paused || !prefix[area] || document.hidden) return;
    const s = Game.s, day = Wild.dayKey(s);
    if (!distance && s.walk?.day!==day) return;
    if (s.walk?.day!==day) s.walk = {day,seen:[],left:0,meters:0};
    const w = s.walk;
    if (w.left>0) { w.left=Math.max(0,w.left-dt); return; }
    if (w.seen.length>=3) return;
    if (!distance) return;
    w.meters += distance;
    if (w.meters<20) return;
    const dogs = s.party.map(k=>Dogs.owned(s,k));
    while (w.meters>=20) {
      w.meters -= 20;
      if (rnd() >= (dogs[0]?.trust>=100 ? .17 : .15)) continue;
      const id = pick(area,w.seen,dogs.some(d=>d.trait==='lucky'),rnd);
      const event = resolve(s,area,id,Game.seasonIndex(),rnd);
      pending = true;
      paused = event.rank==='legend';
      try {
        const ok = await Game.commit(state => state===s && state.walk===w && grant(s,{day,seen:[...w.seen,id],meters:w.meters,left:60},event.rewards));
        if (ok==='ok' && Game.s===s) await show(event,s.party[0]);
      } finally { pending = paused = false; }
      return;
    }
  }
  async function show(e,dog) {
    const modal = e.rank==='legend', card = document.createElement(modal?'dialog':'aside');
    card.className='walk-card '+e.rank;
    const pic = new Image(), title=document.createElement('strong'), note=document.createElement('span'), prize=document.createElement('b');
    title.textContent=e.title; note.textContent=e.story;
    for (const [k,n] of Object.entries(e.rewards)) {
      const part=document.createElement('span');
      const it=Village.itemInfo(k);
      Art.fill(part,k==='gold' ? '🪙 金幣 ×'+n : '[['+it.code+'|'+it.emoji+']] '+it.name+' ×'+n);
      prize.append(part);
    }
    card.append(pic,title,note,prize);
    if (dog && e.rank==='common') { const p=World.dogPos(dog); World.pop('❗',p.x,p.z,1.7); }
    if (e.rank==='special') { if(dog) World.dogJump(dog); else World.actors.hero.bounce=1; }
    if (modal || e.rank==='rare') Sound.play('fanfare');
    const art = await Art.needReact(e.code);
    if (art) pic.src=art.uri; else pic.hidden=true;
    document.body.append(card);
    if (!modal) { setTimeout(()=>card.remove(),e.rank==='rare'?5000:3600); return; }
    const btn=document.createElement('button'); btn.textContent='繼續散步'; card.append(btn);
    await new Promise(done=>{
      card.oncancel=ev=>ev.preventDefault();
      btn.onclick=()=>{card.close();card.remove();done();};
      card.showModal();
    });
  }
  return {events,defer,pick,resolve,grant,step,show,get paused(){return paused;}};
})();
