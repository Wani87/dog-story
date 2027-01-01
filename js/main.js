// 入口：把 Game（資料）、World（場景）、UI（介面）接起來
(function () {
  const wait = ms => new Promise(r => setTimeout(r, ms));
  // 只有玩家發起的接近路段允許手動接管。回傳 false 逐層取消。
  let route = null;
  function navigate(move, goal, interruptible = true) {
    return new Promise(resolve => {
      const finish = (arrived = true) => {
        if (interruptible && route !== finish) return;
        if (interruptible) route = null;
        resolve(arrived);
      };
      if (interruptible) route = finish;
      move(goal,finish);
    });
  }
  const goTo = (spot, allow) => navigate(World.heroGoTo,spot,allow);
  const goToPos = (pos, allow) => navigate(World.heroGoToPos,pos,allow);
  const syncWild = () => { if (World.syncWild(Game.s.wild, Game.s.hunt && Game.s.hunt.spot)) Game.save(); };      // 挖掘點、山產
  // 標題曲跟隨音訊時鐘，切到背景會暫停，離開莊園則提早結束。
  function setupRecordRoom(){
    const el=id=>document.getElementById('record-'+id);
    const filter=el('filter'),list=el('list'),auto=el('auto'),store='farm_music_stars_v1';
    const stars=new Set();
    try{
      const saved=JSON.parse(localStorage.getItem(store));
      if(Array.isArray(saved))for(const key of saved)if(Bgm.FILES.includes(key))stars.add(key);
    }catch{}
    const groups={title:'序曲',spring:'春',summer:'夏',autumn:'秋',winter:'冬',scene:'場景'};
    function status(){
      const key=Bgm.selected;
      el('count').textContent='♥ '+stars.size+' / '+Bgm.FILES.length;
      auto.setAttribute('aria-pressed',String(!key));
      const mode=key?'單曲循環 · '+Bgm.names[key]:'隨季節和場景自動換曲';
      el('mode').textContent=Sound.prefs.music?mode:'音樂已關閉，開啟後播放 · '+mode;
      for(const b of list.querySelectorAll('[data-track]'))b.setAttribute('aria-pressed',String(b.dataset.track===key));
    }
    function render(){
      list.replaceChildren();
      for(const key of Bgm.FILES){
        const group=Object.keys(groups).find(g=>key.startsWith(g))||'scene';
        if(filter.value==='star'?!stars.has(key):filter.value&&filter.value!==group)continue;
        const row=document.createElement('div'),play=document.createElement('button'),star=document.createElement('button');
        play.dataset.track=key;
        play.textContent=groups[group]+' · '+Bgm.names[key];
        play.onclick=()=>Bgm.selectTrack(key);
        const mark=()=>{
          star.textContent=stars.has(key)?'♥':'♡';
          star.setAttribute('aria-label','收藏 '+Bgm.names[key]);
          star.setAttribute('aria-pressed',String(stars.has(key)));
        };
        mark();
        star.onclick=()=>{
          if(stars.has(key))stars.delete(key);else stars.add(key);
          try{localStorage.setItem(store,JSON.stringify([...stars]))}catch{UI.toast('目前無法儲存收藏，下次開啟會重設')}
          if(filter.value==='star'){
            const next=(row.nextElementSibling||row.previousElementSibling)?.lastElementChild;
            row.remove();(next||filter).focus();
            if(!list.childElementCount)render();
          }else mark();
          status();
        };
        row.append(play,star);list.append(row);
      }
      if(!list.childElementCount)list.textContent='在曲名旁點 ♡，把喜歡的歌收進來。';
      status();
    }
    filter.onchange=()=>{render();list.scrollTop=0};
    auto.onclick=()=>Bgm.selectTrack('');
    document.addEventListener('music-selection',status);
    document.getElementById('btn-music').addEventListener('click',status);
    document.getElementById('vol-music').addEventListener('input',status);
    el('room').addEventListener('toggle',()=>{if(el('room').open)render()});
    status();
  }
  let intro = false, fishEnd = 0, contestOn = false, sleeping=false, overlayMusic='';
  function visibleMusic(){
    const dialog=document.getElementById('meadow');
    if(dialog?.open&&dialog.classList.contains('park'))return 'park';
    if(dialog?.open&&dialog.classList.contains('diary'))return 'album';
    const panel=document.getElementById('panel');
    if(!panel.classList.contains('hidden')&&panel.querySelector('.yearbook'))return 'album';
    return HomeUI.isOpen?'home':'';
  }
  const paintBgm = () => {
    Sound.refreshAmbience();
    overlayMusic=visibleMusic();
    if(!document.getElementById('start-overlay').classList.contains('hidden'))return;
    const special=sleeping?'sleep':contestOn?'contest':overlayMusic;
    if(special)intro=false;
    if(special||intro)return Bgm.play(special||'title');
    if(World.area==='village')return Bgm.play('village');
    if(World.area==='forest'&&Date.now()<fishEnd)return Bgm.play('fishing');
    Bgm.play(World.area==='forest'?'forest':Game.isNight()?'night':'farm');
  };
  // 小屋及各種選單有多個入口，關閉後以當前地圖與時間恢復音樂。
  setInterval(()=>{if(Game.s&&visibleMusic()!==overlayMusic)paintBgm()},150);
  const setArea = a => { if(a!=='village')KitchenUI.cancel(); if(a!=='forest')fishEnd=0; if(a==='forest'||a==='village')Game.s.flags['seen_'+a]=true; UI.setArea(a); syncWild(); intro = false; paintBgm(); UI.refresh(Game.s); };
  // 換地圖：先回到莊園，再從莊園的出入口淡出淡入進去（森林走拱門、村莊走告示牌）
  // 四季演出：這個時機抽到就播。since＝行動開始前播過幾段，中間已經有別的演出就讓位
  const SEASON_SUB = { react_spring_flower: '花瓣飄到手心裡了', react_spring_sneeze: '春天什麼都好，就是花粉太多', react_summer_melon: '休息一下，吃片西瓜', react_summer_splash: '溪水好涼！', react_autumn_harvest: '抱起來剛剛好', react_autumn_leaves: '落葉堆比想像中還深', react_winter_warm: '外面好冷，喝完再睡', react_winter_snow: '有沒有人可以拉我一把…' };
  async function seasonal(at, since = Moments.shown) {
    if (Moments.shown !== since) return; const code = Fun.season(Game.s, at); if (!code) return;
    Sound.play({ react_spring_sneeze: 'rustle', react_summer_splash: 'splash', react_autumn_leaves: 'rustle', react_winter_snow: 'dig' }[code] || 'sparkle'); await Moments.show(code, { quiet: true, sub: SEASON_SUB[code] });
  }
  let tripBack = false;      // 剛巡完山，下次回到莊園時有小狗來迎接
  async function leaveArea() {
    if (World.area === 'farm') return;
    const back = tripBack && World.area === 'forest'; tripBack = false;
    await UI.fade(400, 200, 500, () => { World.enterArea('farm'); setArea('farm'); });
    if (back) { const id = DogLife.event('home'); if (id && Fun.take(Game.s, 'react_welcome', 0.4, 2)) await Moments.show('react_welcome', { dog: id, quiet: true, sub: `${DOG_BY_ID[id].name}衝過來迎接你` }); else await seasonal('home'); }      // 巡山歸來：留守的小狗跑來迎接
  }
  async function travelTo(name) {
    if (World.area === name) return;
    if (World.area !== 'farm') await leaveArea();
    if (name === 'farm') return;
    await readyArea(name);
    if (name==='ranch'){
      const h=World.actors.hero.root.position,g=RanchMap.farmGate;
      if(Math.hypot(h.x-g.x,h.z-g.z)>3&&!await goToPos(new THREE.Vector3(g.x,0,g.z)))return false;
    }else if (!await goTo(name === 'forest' ? 'gate' : 'sign')) return false;
    await UI.fade(400, 200, 500, () => { World.enterArea(name); setArea(name); });
    if (name === 'forest' && !Game.isNight()) await seasonal('forest');
    const collie=Dogs.owned(Game.s,'collie_basket');
    if(name==='forest'&&collie?.after?.end&&Game.s.party.includes(collie.id)&&collie.after.route===1)
      World.dogEmote(collie.id,'fx_curious');
  }
  // 森林與村莊的美術在背景下載；如果玩家走得比下載快，就在這裡等
  async function readyArea(name) {
    if(name==='ranch'){World.ensureArea(name);return;}
    let done = false;
    setTimeout(() => { if (!done) UI.toast(name === 'forest' ? '🌲 森林載入中…' : '🏘️ 村莊載入中…', 4000); }, 150);
    const ok = await Art.need(name); done = true;
    if (!ok) { UI.toast('載入失敗，請確認網路後再試一次', 3500); throw new Error('area not loaded: ' + name); }
    World.ensureArea(name);
  }
  const sync = () => World.syncFarm(Game.s.farm);

  // 每個行動：precheck() 回傳錯誤訊息字串（或 null）表示能不能做；run() 是演出＋結果，回傳 true 表示消耗 1 小時
  async function cast(secret = false) {
    fishEnd=Infinity;paintBgm();
    try{return await fishRound(secret)}
    finally{
      // 普通釣魚和秘境釣魚都從拋竿開始計算，留六秒方便連續拋竿。
      fishEnd=Date.now()+6000;
      setTimeout(paintBgm,6050);
    }
  }
  async function fishRound(secret){
    const owner = Game.s, start = owner.hour;
    // 秘境垂釣沿用獨立竿數，不再扣一般行動時間。
    async function settle(apply) {
      const keys = ['inventory','fishLog','journal','flags'];
      const r = secret ? await Game.change(owner, keys, apply) : await Game.work(owner, start, keys, apply);
      if (!r) UI.toast('未能保存釣魚結果，已還原物品和時間。');
      return r;
    }
    const skill = secret ? null : WorkSkill.pick(Game.s,'fish');
    const bonus = Game.bonuses();
    const rod = Game.s.flags.legendRod;                            // 傳奇釣竿（取代鍛造釣竿的加成）
    const lv = Game.s.tools.rod - 1;
    bonus.fishBox += rod ? CONTEST.RODS.BOX : TOOLS.rod.boxBonus[lv];     // 釣竿等級：判定框
    bonus.fishRarity += rod ? CONTEST.RODS.SEARCH : TOOLS.rod.rarityBonus[lv];               // 非普通魚抽選權重
    if (!secret) World.setHeroPose('fish'); World.dogBounce(0.8);
    UI.toast('拋竿…', 1500); Sound.play('cast');
    await wait(1500 + Math.random() * 800);
    if (!secret && Math.random() > FISHING.BITE_CHANCE) { if (!await settle(() => true)) return false; UI.toast('今天魚兒不咬餌…沒有收穫'); await wait(600); return true; }
    Sound.play('bite');
    const fish = Fishing.rollFish(bonus.fishRarity, 1, Game.seasonIndex(), secret);
    const legend = fish.rarity === 3, key = 'fish_' + fish.id;
    if (legend) await Moments.show('react_fish_legend_meet');      // 點一下才開始拉竿，不會措手不及
    const params=Fishing.params(fish,bonus,Fishing.guide(Game.s),skill);
    const ok = await FishGame.play(params);
    const outcome = await settle(s => {
      if (params.assisted) Pals.cooperate(s, skill);
      if (!ok) return true;
      const rec = FishLog.record(s, fish);
      const count = fish.rarity === 0 && Math.random() < bonus.extraFish ? 2 : 1;
      Game.record('fish',count);
      s.inventory[key] = (s.inventory[key] || 0) + count;
      const title = rec.titles.length && Titles.all().find(x => x.name === rec.titles[0]);
      if (title && !Titles.worn(s)) s.flags.title = title.id;
      return {rec,count};
    });
    if (!outcome) return secret ? '未能保存本次漁獲。' : false;
    if (ok) {
      const {rec,count} = outcome;
      Sound.play('win');
      World.dogBounce(1.5);
      const poodle=Dogs.owned(Game.s,'poodle_wreath');
      if(poodle?.after?.end && Game.s.party.includes(poodle.id)){
        const pal=Game.s.party.find(id=>id!==poodle.id&&Pals.isPal(Game.s,id,poodle.id));
        const pos=pal?World.dogPos(pal):World.actors.hero.root.position;
        World.dogFace(poodle.id,pos.x,pos.z);World.dogEmote(poodle.id,poodle.after.route?'fx_happy':'fx_curious');
      }
      if (legend) await Moments.show(Moments.legendFish(Game.s), { item: key, sub: `${fish.name}　${rec.size.toFixed(1)} cm` });
      else if (fish.rarity === 2 || rec.first) await Moments.show('react_fish_rare', { item: key, quiet: true, sub: rec.first ? `第一次釣到${fish.name}！` : `${fish.name}　${rec.size.toFixed(1)} cm` });
      UI.toast(`釣到了 [[fish_${fish.id}|${fish.emoji}]]${fish.name}${count === 2 ? " ×2" : ""}！（${RARITY[fish.rarity].name}）${rec.size.toFixed(1)} cm${rec.first ? '　第一次釣到！' : rec.isMax ? '　最大紀錄！' : rec.isMin ? '　最小紀錄！' : ''}`, 3200);
      for (const t of rec.titles) { await wait(900); Sound.play('fanfare'); await UI.showOverlay(t === FISH_LEGEND_TITLE ? '👑 獲得傳奇稱號' : '🏆 獲得稱號', `「${t}」` + (t === FISH_LEGEND_TITLE ? '\n所有魚種的釣魚王，瀑布潭的魚都認得你了！' : `\n累計釣到 ${FishLog.get(Game.s, fish.id).n} 隻${fish.name}`)); }
    } else {
      UI.toast('魚脫鉤了…');
      if (legend) await Moments.show('react_fish_splash', { sub: '牠游回深處了…' }); else if (!await Moments.sad(['react_fish_splash'], { sub: '魚脫鉤了…' })) Sound.play('lose');
    }
    await wait(600);
    return ok ? '釣到了' + fish.name + '！' : '魚脫鉤了…';
  }
  const ACTIONS = {
    sow: {
      async run() {
        const s = Game.s;
        if (!Farming.empty(s).length) { UI.toast('農田已經沒有空地了'); return false; }
        const seeds = Farming.seeds(s);
        if (!seeds.length) { UI.toast(Farming.idleSeeds(s).length ? '背包裡的種子不是這一季的。村莊的雜貨商有賣當季的種子' : '背包裡沒有種子。晚上到村莊找雜貨商買吧'); return false; }
        if (await travelTo('farm') === false) return false;
        if (!await goTo('farm')) return false;
        World.setHeroPose('farm');
        const got = await FieldUI.sow(); if (!got) return false;
        if (got.partial) return true;      // 一次可以種好幾種，合起來 1 小時（js/fieldui.js）
        Game.emit('inv');
        const cs = Object.keys(got), nt = Farming.nights(cs[0], s.tools.hoe);
        UI.toast('播下了 ' + cs.map(c => `${CROPS[c].name} ${got[c]} 顆`).join('、') + (cs.length === 1 ? `，每天照顧 ${nt.tended} 晚成熟（沒照顧約 ${nt.idle} 晚）` : ''));
        await wait(500);
        return true;
      }
    },
    farm: {
      async run() {
        const s = Game.s, start = s.hour, all = Farming.sown(s);
        if (!all.length) { UI.toast('還沒有播種的作物，先去播種吧'); return false; }
        if (!Farming.remaining(s) && !await UI.choose('今天沒有需要照顧的作物，還要在田裡多待一會兒嗎？', [{ label: '🐾 找找看有沒有小狗 -1h', value: true }])) return false;
        const cap = TOOLS.hoe.cap[s.tools.hoe - 1];
        const skill = FieldSkill.info(s);
        const list = Farming.tendTargets(s, cap, skill);
        if (await travelTo('farm') === false) return false;
        if (!await goTo('farm')) return false;
        World.dogBounce(2.2);
        const phases = [['耕田', '⛏️'], ['澆水', '💧'], ['捉蟲', '🐛']];
        for (let k = 0; k < 3; k++) {
          const idx = list[Math.floor(k * (list.length - 1) / 2)];
          const p = World.tilePos(idx);
          UI.toast(`${phases[k][0]}中…`, 900);
          World.setHeroPose(null);
          await goToPos(new THREE.Vector3(p.x, 0, p.z + 0.9), false);
          World.setHeroPose('farm');
          list.forEach(i => { const q = World.tilePos(i); World.pop(phases[k][1], q.x, q.z, 1.0, 0.65); });
          await wait(480);
        }
        World.setHeroPose(null); await goTo('farm', false);          // 走出田地（避免站在田裡被擋住）
        const bugged = list.filter(i => s.farm[i].bug).length;
        const needed=list.filter(i=>Farming.needsCare(s.farm[i])).length;
        const tended=list.filter(i=>!s.farm[i].farmed).length;
        const done = await Game.work(s, start, ['farm','journal'], state => {
          if (tended) { FieldSkill.note(state,skill); Game.record('tended',tended); }
          if (bugged) Game.record('pests',bugged);
          Farming.tend(state,list);
          return true;
        });
        if (!done) { UI.toast('未能保存務農結果，已還原田地和時間。'); return false; }
        sync(); Sound.play('sparkle');
        if (bugged) await Moments.sad(['react_farm_bug'], { quiet: true, sub: `抓掉 ${bugged} 處蟲害` });
        const left = Farming.remaining(s);
        const detail = needed ? '照顧了 '+needed+' 塊田'+(bugged?'，抓掉 '+bugged+' 處蟲害':'') : '巡過田地，今天不用再照顧作物了';
        UI.toast(detail + (left ? '，還有 '+left+' 塊待照顧' : ''));
        return true;
      }
    },
    harvest: {
      async run() {
        const s = Game.s, list = Farming.ready(s);
        if (!list.length) { UI.toast('還沒有成熟的作物'); return false; }
        if (await travelTo('farm') === false) return false;
        if (!await goTo('farm')) return false;
        World.setHeroPose('farm');
        const bumper = Math.random() < FARM.BUMPER, r = await FieldUI.harvest({ bonus: Game.bonuses(), bumper }); if (!r) return false;
        if (r.partial) return true;      // 滑動採收（js/fieldui.js）
        const got = r.got; Sound.play('coin'); Game.emit('inv');
        if (bumper) await Moments.show('react_farm_bumper', { item: 'crop_' + Object.keys(got).sort((a, b) => got[b] - got[a])[0], sub: `每塊田都多收了 1 份` });
        else { const n = Object.values(got).reduce((a, b) => a + b, 0); if (n >= 24 && Fun.take(s, 'react_harvest_heavy', 1, 3)) await Moments.show('react_harvest_heavy', { quiet: true, sub: `一口氣收了 ${n} 個` }); }
        if (!DogLife.event('harvest') && s.party[0]) World.dogEmote(s.party[0], 'fx_happy');      // 附近一隻留守的狗有反應；沒有的話隊長開心一下
        UI.toast('收成 '+Object.values(got).reduce((a,b)=>a+b,0)+' 份 · ' + Object.entries(got).map(([c, n]) => `[[crop_${c}|${CROPS[c].emoji}]]${CROPS[c].name}×${n}`).join('、') + (r.extra ? `（連採多收 ${r.extra} 個）` : '') + (r.again ? '。草莓還會再長' : ''), 3200);
        await wait(500);
        return true;
      }
    },
    fish: {
      async run() {
        if (await travelTo('forest') === false) return false;
        if (!await goTo('stream')) return false;
        return !!await cast();
      }
    },
    // 巡山冒險：第一段一定成功，之後每段選一次（js/patrol.js 的 Trip、js/patrolui.js）。快速巡山只走第一段
    patrol: {
      async run(quick) {
        if (!Game.hasDog()) { UI.toast('🔒 需要小狗協助才能巡山'); return false; }
        if (await travelTo('forest') === false) return false;
        if (!await goTo('trail')) return false;
        World.setHeroVisible(false);
        try { encounterMult = await PatrolUI.play(quick === true); } finally { World.setHeroVisible(true); }
        World.actors.hero.root.position.copy(World.SPOTS.trail); tripBack = true;
        return true;
      }
    },
    patrolquick: { run: () => ACTIONS.patrol.run(true) },
    // 前往村莊：免費。和村民說話免費；交易/強化在 NPC 面板裡進入時才花 1 小時
    village: { async run() { if (await travelTo('village') === false) return false; UI.toast('🏘️ 村莊市集：' + (Mobile.on ? '點村民就能對話' : '點擊 NPC 或下方按鈕')); return false; } },
    // 陪伴小狗：開面板不花時間，每次互動才花 1 小時（面板內自行扣時）
    dogcare: { async run(dogId) { if (await travelTo('farm') === false) return false; if (!await goTo('doghouse')) return false; await DogUI.care(dogId); return false; } }
  };

  // 哪些行動會遇到野生小狗：播種、收成也算務農（值日小狗分擔照顧之後，務農型的狗才不會變難遇到）
  const MEET = { farm: 'farm', sow: 'farm', harvest: 'farm', fish: 'fish', patrol: 'patrol', patrolquick: 'patrol' };
  let work = { day: 0, n: 0 };              // 今天在田裡忙了幾次（累癱的演出用，不存檔）
  let encounterMult = 1;                    // 巡山跟著腳印走時，這趟的遇見機率倍數

  async function doAction(key, arg) {
    const a = ACTIONS[key], owner = Game.s, start = owner.hour;
    if (!a || Busy.is()) return;
    if (!Game.canSpend()) { UI.toast('時間不夠了，該休息囉'); return; }
    Busy.set(true);
    let spent = false, met = false, since = Moments.shown; encounterMult = 1;
    try { spent = await a.run(arg); } catch (e) { console.error(e); }
    if (owner !== Game.s || !Game.canWrite()) { Busy.set(false); return; }
    World.setHeroPose(null);
    sync();
    if (spent) {
      // 巡山保留原本的 tripOpen；其餘工作已將成果與時間寫在同一筆。
      if (MEET[key] === 'patrol') {Rota.credit(Game.s,'forest','',Rota.workers({...Game.s,flags:{...Game.s.flags,tripOpen:true}},'forest'));Game.spendHours();}
      else Game.emit(start < CONFIG.NIGHT_START && Game.isNight() ? 'nightfall' : 'time');
      if (MEET[key] && (key === MEET[key] || Game.s.dogs.length)) met = await checkEncounter(MEET[key], encounterMult);
      if (MEET[key] === 'farm') { const d = Requests.day(Game.s); if (work.day !== d) work = { day: d, n: 0 }; if (++work.n >= 4 && Fun.take(Game.s, 'react_tired', 0.5, 2)) { Game.save(); await Moments.show('react_tired', { quiet: true, sub: '休息一下再繼續吧' }); } }
      // 四季演出排在最後：這次行動已經有別的演出、或遇到新小狗，就不播
      if (!met && Moments.shown === since) {
        const at = key === 'fish' ? 'water' : MEET[key] === 'patrol' ? 'trail' : key === 'harvest' && Game.seasonIndex() === 2 ? 'harvest' : MEET[key] === 'farm' && Game.s.hour >= 12 && Game.s.hour <= 14 ? 'noon' : null;
        if (at) { if (at === 'water') await wait(1400); await seasonal(at, since); }      // 先讓玩家看完釣魚結果
      }
      if (key === 'fish' || MEET[key] === 'patrol') {
        try { await Secret.discover(key === 'fish' ? 'pool' : 'peak', cast); }
        catch (e) { console.error(e); UI.toast('山徑被霧遮住了…'); }
      }      // 第一隻小狗固定在第一次務農登場，播種不會提前觸發
    }
    Busy.set(false);
    await maybeContestNotice();
    if (Game.s.hour >= CONFIG.DAY_END) {
      await UI.showOverlay('夜深了', '已經 22:00，該去睡覺了。');
      await goToSleep();
    }
  }

  // 務農 / 釣魚 / 巡山之後：判定是否遇見野生小狗
  async function checkEncounter(action, mult = 1) {
    const s = Game.s, si = Game.seasonIndex(), was = Dogs.trailStep(s, action, si);
    const def = Dogs.rollEncounter(s, action, si, mult);
    if (!def) {
      Game.save(); const now = Dogs.trailStep(s, action, si);
      if (now > was) { Sound.play(now ? 'bark' : 'rustle',null); UI.toast(TRAIL.TEXT[now], 3600); }      // 剛出現新的線索
      return false;
    }
    const extras = Dogs.rollExtras();
    Game.s.flags.pendingDog = { id: def.id, extras }; Game.save();      // 登場畫面中途關掉也不會弄丟
    if (def.legend) await Moments.show('react_dog_legend_meet', { dog: def.id }); else Sound.play('bark',def.id);
    await DogUI.encounter(def, extras);

    Dogs.addDog(Game.s, def.id, extras); delete Game.s.flags.pendingDog;
    if (!def.legend && !Bgm.cue('welcome',def.id)) Sound.play('fanfare');
    Game.save();
    if (def.legend) await Moments.show('react_dog_legend_hug', { dog: def.id, sub: def.name });
    World.syncDogs(Game.s);
    World.dogJump(def.id, 2);
    UI.refresh(Game.s);
    UI.toast(`${Dogs.isShiny(extras) ? '✨異色 ' : ''}${def.name} 加入了牧場！` + (Game.s.dogs.length === 1 ? '（現在可以巡山了）' : ''), 3000);
    return true;
  }

  // ---------- 小狗大賽 ----------
  let pendingNotice = false;
  async function runContest() {
    Busy.set(true); contestOn = true; paintBgm();
    try { await ContestUI.run(); } finally { contestOn = false; paintBgm(); Busy.set(false); }
  }
  // 每月 15 日 18:00 以後：自動跳出開賽通知（在目前的行動結束後才跳出）
  async function maybeContestNotice() {
    if (!pendingNotice) return;
    pendingNotice = false;
    const s = Game.s;
    if (!Contest.canEnter(s)) return;
    Busy.set(true);
    const th = Contest.theme(s);
    const go = await UI.choose(`🏆 本月小狗大賽開賽通知！\n主題：${Contest.badge(th)}${th.name}　連勝 ${s.streak}/${CONTEST.WIN_TARGET}`,
      [{ label: '立刻參賽', value: true }, { label: '稍後（到村莊的比賽舞台參賽）', value: false }]);
    Busy.set(false);
    if (go) await runContest();
  }
  // 新的一天：月初預告主題 / 棄賽通知
  async function announceDay() {
    const s = Game.s;
    if (s.flags.missed) {
      s.flags.missed = false; Game.save();
      await UI.showOverlay('錯過了小狗大賽', '上個月沒有參加比賽，連勝紀錄歸零。');
    }
    if (s.flags.newTheme) {
      s.flags.newTheme = false; Game.save();
      const th = Contest.theme(s);
      await UI.showOverlay('🏆 本月小狗大賽主題', `${Contest.badge(th)} ${th.name}\n比賽在本月 15 日晚上舉行，還有 15 天可以培養對應的小狗！`);
    }
  }

  async function stageAction() {
    if (Busy.is()) return;
    Busy.set(true);
    contestOn=true;paintBgm();
    try { await ContestUI.stage(); } finally { contestOn=false;paintBgm();Busy.set(false); }
    if (Game.s.hour >= CONFIG.DAY_END) { await goToSleep(); }
  }
  async function ranchTravel(stop){
    if(Busy.is()||modalOpen())return;
    if(stop?.tab==='exit'||(!stop&&World.area==='ranch'))return backAction();
    Busy.set(true);
    let ok=false;
    try{
      if(!stop)ok=await travelTo('ranch')!==false;
      else if(World.area==='ranch')ok=await goToPos(new THREE.Vector3(stop.x,0,stop.z));
    }finally{Busy.set(false)}
    if(!ok||World.area!=='ranch')return;
    if(stop)RanchUI.open(stop.tab);
    else UI.toast(Game.s.ranch?'畜牧區 · 靠近圍欄放牧，點動物看近況。':'畜牧區 · 到紅色畜舍領養第一隻小羊。',3200);
  }
  async function backAction() {
    if (Busy.is()) return; Busy.set(true); await leaveArea(); Busy.set(false);
  }

  // ---------- WASD 走動 + 靠近提示 ----------
  const MODALS = ['moment', 'start-overlay', 'panel', 'choose', 'overlay', 'fish-overlay', 'log-overlay', 'field-overlay', 'fn-sheet'];
  const modalOpen = () => !!document.querySelector('dialog[open],.cloud-pick,.ask-box') || Walk.paused || !!document.getElementById('twig-story') || !!document.getElementById('spirit-show') || MODALS.some(id => !document.getElementById(id).classList.contains('hidden'));
  const ACTION_LABEL = { sow: '🌱 播種', farm: '🧑‍🌾 務農', harvest: '🌾 收成', fish: '🎣 釣魚', patrol: '⛰️ 巡山冒險', patrolquick: '⛰️ 快速巡山', dogcare: '🐶 陪伴小狗', village: '🏘️ 前往村莊' };
  const dist2 = (p, x, z) => Math.hypot(p.x - x, p.z - z);
  // 目前站的位置有哪些可以互動的東西：回傳 { id, title, items:[{label, hint, run}] } 或 null
  function currentZone() {
    const p = World.actors.hero.root.position, night = Game.isNight(), L = CONFIG.LAYOUT;
    const act = k => ({ label: ACTION_LABEL[k] + (k === 'dogcare' || k === 'village' ? '' : ' -1h'), run: () => doAction(k), disabled: false });
    const zones = [];
    const area = World.area;
    const trail = k => { const n = Dogs.trailStep(Game.s, k, Game.seasonIndex()); return n < 0 ? '' : '　' + TRAIL.SHORT[n]; };      // 遇狗線索，一直顯示到遇見為止
    if (area === 'ranch') {
      for(const stop of RanchMap.stops){
        const label=stop.tab==='exit'?'回莊園':!Game.s.ranch?'認識畜舍':stop.tab==='graze'&&!Ranch.check(Game.s,'graze')?'一起放牧 −1 小時':stop.tab==='team'?'安排牧犬':stop.tab==='store'?'補給與擴建':'查看畜舍';
        zones.push({id:'ranch_'+stop.id,d:dist2(p,stop.x,stop.z)/stop.r,title:stop.title,items:[
          {label,run:()=>stop.tab==='exit'?backAction():RanchUI.open(stop.tab)}
        ]});
      }
    } else if (area === 'village') {
      const o = World.VILLAGE_OFF;
      for (const id in NPCS) {
        const n = NPCS[id];
        zones.push({ id: 'npc_' + id, d: dist2(p, o.x + n.place[0], o.z + n.place[1] + 2.1) / 2.6, title: n.name + reqMark(id), items: [{ label: `💬 與${n.name}對話`, run: () => visitNpc(id) }] });
      }
      zones.push({ id: 'stage', d: dist2(p, o.x + VILLAGE_LAYOUT.stage.x, o.z + VILLAGE_LAYOUT.stage.z + 1.8) / 3.8, title: '🏆 比賽舞台', items: [{ label: '🏆 前往比賽舞台', run: stageAction }] });
      zones.push({ id: 'exit', d: dist2(p, World.SPOTS.vexit.x, World.SPOTS.vexit.z) / 2.6, title: '🏡 莊園出口', items: [{ label: '🏡 回莊園', run: backAction }] });
    } else if (area === 'forest') {
      const S = World.SPOTS;
      if (!night) {
        zones.push({ id: 'stream', d: dist2(p, S.stream.x, S.stream.z) / 2.6, title: '🎣 瀑布釣魚潭' + trail('fish'), items: [act('fish')] });
        zones.push({ id: 'trail', d: dist2(p, S.trail.x, S.trail.z) / 2.8, title: '⛰️ 巡山步道' + trail('patrol'), items: [act('patrol'), act('patrolquick'), {label:'⛏️ 苔蘚礦洞',run:MineUI.open}] });
      }
      zones.push({ id: 'fexit', d: dist2(p, S.fexit.x, S.fexit.z) / 2.6, title: '🏡 回莊園', items: [{ label: '🏡 回莊園', run: backAction }] });
    } else {
      const entry=RanchMap.farmGate;
      const spot=World.SPOTS.dogBoard;
      zones.push({id:'dogBoard',d:dist2(p,spot.x,spot.z)/2.5,title:'小狗留言板',items:[{label:'看留言、寫留言',run:()=>DogBoardView.open(Game.s)}]});
      zones.push({id:'ranch_gate',d:dist2(p,entry.x,entry.z)/3,title:'畜牧區入口',items:[{label:'前往畜牧區',run:()=>ranchTravel()}]});
      const S = World.SPOTS;
      if (!night) {
        zones.push({ id: 'field', d: World.fieldDist(p.x, p.z) / 3.2, title: `🌾 農田（${Game.s.farm.length} 塊）${trail('farm')}`, items: ['sow', 'farm', 'harvest'].map(act) });
        zones.push({ id: 'gate', d: dist2(p, S.gate.x, S.gate.z) / 3.2, title: '🌲 森林溪流（瀑布釣魚・巡山）', items: [{ label: '🌲 進入森林', run: () => enterForest() }] });
      } else {
        zones.push({ id: 'doghouse', d: dist2(p, L.doghouse.x, L.doghouse.z) / 2.9, title: '🏠 狗屋', items: [act('dogcare')] });
        zones.push({ id: 'sign', d: dist2(p, S.sign.x + 1.8, S.sign.z) / 3.2, title: '🏘️ 村莊入口', items: [act('village')] });
      }
      zones.push({ id: 'home', d: dist2(p, L.house.x, L.house.z) / 3.4, title: `🏠 小屋${Home.def(Game.s) ? `（${Home.def(Game.s).name}）` : ''}`, items: [{ label: '🌙 結束今天（睡覺）', run: () => { if (!Busy.is()) goToSleep(); } }, ...(Home.owned(Game.s) ? [{ label: '🏡 進屋', run: enterHome }, ...(Home.nextOf(Game.s) ? [{ label: `🏡 升級住宅（${Home.quote(Game.s, Home.nextOf(Game.s)).price.toLocaleString()} 金幣）`, run: upgradeHome }] : [])] : [{ label: `🏡 購買住宅（${HOMES.cabin.price.toLocaleString()} 金幣）`, run: buyHome }]), { label: '🏡 參觀樣品屋（免費）', run: visitSample }] });
      // 莊園裡走動的小狗：靠近就能互動、摸摸；白天叼著拉繩的可以直接拔河，正在玩球的可以一起丟球
      World.dogsNear(p.x, p.z, 3.2).slice(0, 1).forEach(({ id, d }) => {
        const guardian = Divine.byId(id);
        if (guardian) {
          zones.push({id:'dog_'+id,d:d/4,title:guardian.title+' · '+guardian.name,items:[{label:'🐾 陪伴',run:()=>dogYard(id)}]});
          return;
        }
        const o = Dogs.owned(Game.s, id), def = DOG_BY_ID[id];
        const rope = !night && ropeDog(id), ball = !night && ballDog(id);
        zones.push({ id: 'dog_' + id, d: d / 3.2 * (rope ? 0.3 : ball ? 0.5 : 0.8), title: rope ? `🐶 ${def.name}叼著拉繩，想跟你拔河！` : ball ? `🐶 ${def.name}在玩球，想跟你一起玩！` : `🐶 ${Dogs.prefix(o)}${def.name}　信賴 ${o.trust}/100`, items: [
          ...(rope ? [{ label: '[[brook_toy|🧸]] 一起拔河', run: () => tugDog(id) }] : []),
          ...(ball ? [{ label: `🎾 一起玩丟球（${Dogs.tossCost(Game.s, id) ? '-1 小時' : '免費'}）`, run: () => tossDog(id) }] : []),
          { label: '🤚 摸摸（免費）', run: () => petDog(id) },
          { label: '🐾 互動選單', run: () => dogYard(id) }] });
      });
    }
    // 挖掘點與山產：靠近就能挖、能撿，都不花時間。優先於旁邊跟著的小狗
    const w = Game.s.wild || { items: [] }, first = (o, r) => { const d = dist2(p, o.x, o.z) / r; return d < 1 ? d * 0.1 : 9; };
    w.items.forEach(it => { if (it.a === area && it.x !== undefined) { const f = FORAGE[it.id]; zones.push({ id: `wild_${it.x}_${it.z}`, d: first(it, 1.9), title: `[[forage_${it.id}|${f.emoji}]] ${f.name}`, items: [{ label: '撿起來', run: () => pickWild(it) }] }); } });
    if (w.dig && w.dig.a === area && w.dig.x !== undefined) zones.push({ id: 'dig', d: first(w.dig, 2.4), title: '🐾 泥土有翻動過的痕跡', items: [{ label: '🐾 讓小狗挖挖看', run: digWild }] });
    if (World.huntReady()) zones.push({ id: 'hunt', d: -1, title: `🐾 ${DOG_BY_ID[Game.s.party[0]].name}在這裡挖個不停！`, items: [{ label: '🐾 一起挖', run: digHunt }] });
    const best = zones.filter(z => z.d < 1).sort((a, b) => a.d - b.d)[0];
    return best || null;
  }
  // 村民名字後面的委託提示：有事拜託／東西湊齊了
  function reqMark(id) { const q = Requests.of(Game.s, id); return q ? (Requests.ready(Game.s, q) ? '　📜 可以交件' : '　📜 有事拜託') : ''; }
  let shownZone = null;
  let fieldMarks = [];
  const markPosition = new WeakMap();
  function positionMarks() {
    if (!fieldMarks.length) return;
    const { pts } = World.fieldPoints(0.65);
    for (const [i, node] of fieldMarks) {
      if (!pts[i]) continue;
      const x = pts[i].x, y = pts[i].y;
      const prev = markPosition.get(node);
      if (prev && prev.x === x && prev.y === y) continue;
      node.style.left = x + 'px';
      node.style.top = y + 'px';
      markPosition.set(node, {x,y});
    }
  }
  function showWorkSkill(box, skill) {
    const s = Game.s;
    const section = document.createElement('div');
    section.className = 'field-skill';
    const line = document.createElement('div');
    line.textContent = DOG_BY_ID[skill.dog.id].name + ' · ' + skill.name;
    section.appendChild(line);
    if (skill.stage >= 2) {
      const button = document.createElement('button');
      button.textContent = '換成'+skill.spec.names[+!skill.second];
      button.onclick = () => {
        if (Busy.is() || modalOpen() || !WorkSkill.toggle(Game.s,skill.dog.id)) return;
        Game.save(); shownZone = null; updatePrompt();
      };
      line.appendChild(button);
    }
    const say = text => {
      const p = document.createElement('div'); p.textContent = text; section.appendChild(p);
    };
    if (skill.job !== 'farm') {
      if(skill.pal) say(DOG_BY_ID[skill.pal].name+' · '+(skill.job==='fish' ? (skill.second?'再預告一次轉向':'救援時提醒魚的位置') : (skill.second?'辨認岔路操作':'用普通材料保護稀有木礦')));
      else say(skill.spec.hints[+skill.second]);
      box.appendChild(section);
      return;
    }
    const result = FieldSkill.preview(s, skill);
    const partner = skill.pal ? DOG_BY_ID[skill.pal].name : '';
    const planted = Farming.sown(s);
    if (!planted.length) {
      say('播種後就能一起照顧作物');
    } else if (skill.scout) {
      const pair = k => result.before[k].length + ' → ' + result.after[k].length + ' 株';
      say((partner ? partner + '一起看田' : '看苗預估') + '（不務農 → 務農一次）');
      say('明早 ' + pair('first') + (skill.pal ? '　後天 ' + pair('second') : '') + ' 新成熟');
      say((result.marks.length ? '圈內可提早成熟。' : '') + '預估未計新蟲害和促長。');
    } else if (!Farming.remaining(s)) {
      say('今天沒有需要照顧的作物');
    } else {
      say(partner ? partner + '幫忙分頭檢查' : '優先抓蟲，再照顧能提早成熟的作物');
      if (result.marks.length) {
        const i = result.urgent;
        say('下次先顧圈起的' + CROPS[s.farm[i].crop].name + '（' +
          ['有蟲','可提早成熟','還沒照顧'][FieldSkill.priority(s,i)] + '）');
      }
    }
    box.appendChild(section);
    fieldMarks = result.marks.map(i => {
      const node = document.createElement('div'); node.className = 'field-skill-mark';
      document.body.appendChild(node); return [i,node];
    });
    positionMarks();
  }
  function updatePrompt() {
    const box = document.getElementById('near-prompt');
    const z = (Busy.is() || modalOpen()) ? null : currentZone();
    const key = z ? z.id + '|' + z.title + '|' + World.area + '|' + Game.s.hour + '|' + Game.s.dogs.length + '|' + Game.s.farm.map(t => t.state).join('') + '|' + (Home.owned(Game.s) ? 1 : 0) : '';
    const job = {field:'farm',stream:'fish',trail:'patrol'}[z?.id];
    const skill = job ? WorkSkill.pick(Game.s,job) : null;
    const promptKey = skill?.active ? key + [skill.dog.id,skill.name, skill.stage, skill.pal, Game.s.tools.hoe,
      Game.s.helpers, Game.s.farm.map(t => [t.crop,t.growth,+!!t.bug,+!!t.farmed])].join('|') : key+(job==='farm'?String(Orchard.hints):'');
    if (promptKey === shownZone) { positionMarks(); return; }
    shownZone = promptKey;
    fieldMarks.forEach(([,node]) => node.remove());
    fieldMarks = [];
    if (!z) { box.classList.add('hidden'); box.innerHTML = ''; World.currentItems = []; return; }
    box.innerHTML = '';
    const t = document.createElement('div'); t.className = 'np-title'; Art.fill(t, z.title); box.appendChild(t);
    if (skill?.active) showWorkSkill(box, skill);
    if(job==='farm')Orchard.field(box,fieldMarks);
    if(job){
      const s=Game.s;
      const party=s.party.filter(id=>DOG_BY_ID[id].trigger===job);
      const favored=s.workPrefs?.[job];
      party.sort((a,b)=>Number(b===favored)-Number(a===favored));
      for(const id of party) if(TwigStory.invite(box,WorkSkill.info(s,id))) break;
    }
    const row = document.createElement('div'); row.className = 'np-row'; box.appendChild(row);
    z.items.forEach((it, i) => {
      const b = document.createElement('button');
      const kb = document.createElement('kbd'); kb.textContent = i === 0 ? Assist.interact+' / 1' : String(i + 1);
      b.appendChild(kb); b.appendChild(Art.fill(document.createElement('span'), it.label));
      b.onclick = () => it.run();
      row.appendChild(b);
    });
    box.classList.remove('hidden');
    World.currentItems = z.items;
  }
  function onInteractKey(e) {
    if (e.repeat || Busy.is() || modalOpen()) return;
    if(Assist.typing(e)||e.defaultPrevented)return;
    const idx = Assist.code(e) === 'KeyE' ? 0 : e.code.startsWith('Digit') ? +e.code.slice(5) - 1 : -1;
    if (idx < 0) return;
    const it = (World.currentItems || [])[idx];
    if (it) { e.preventDefault(); it.run(); }
  }

  function pickWild(it) {
    if (Busy.is()) return;
    const k = Wild.take(Game.s, it); if (!k) return;
    Game.save(); Game.emit('inv'); syncWild(); Sound.play('sparkle'); World.pop('✨', it.x, it.z, 0.8, 0.7);
    const f = FORAGE[it.id]; UI.toast(`撿到了 [[${k}|${f.emoji}]]${f.name}（持有 ${Game.s.inventory[k]}）`);
  }
  async function digWild() {
    const s = Game.s, d = s.wild.dig;
    if (Busy.is() || !d) return;
    if (!Game.hasDog()) { UI.toast('🔒 泥土有點硬，要有小狗幫忙才挖得開'); return; }
    Busy.set(true);
    const id = s.party[0], name = DOG_BY_ID[id].name;
    try {
      if (!await goToPos(new THREE.Vector3(d.x + 0.9, 0, d.z + 0.5))) return;
      const r = Wild.dig(s); Game.save();
      UI.toast(`${name}：沙沙沙…`, 1800); World.dogBounce(1.8);
      for (let i = 0; i < 3; i++) { World.pop('⛏️', d.x, d.z, 0.7, 0.6); await wait(480); }
      if (r.key === WILD.GEM.id) { await Moments.show('react_gem', { dog: id, item: r.key, sub: '全遊戲只有一顆的寶物' }); Titles.autoWear(s, 'gem'); UI.toast(`🏆 獲得稱號「${WILD.GEM.title}」！`, 4500); }
      if (r.key) { const it = Village.itemInfo(r.key); Sound.play('win'); World.pop('✨', d.x, d.z, 1.1, 0.8); UI.toast(`${name}挖到了 [[${it.code}|${it.emoji}]]${it.name} × ${r.n}${r.tier ? `（${['', '稀有', '傳說', '極稀有'][r.tier]}）` : ''}！`, 3200); }
      else { Sound.play('lose'); UI.toast(`${name}挖了好久…什麼都沒有。牠看起來還是很開心`, 3000); }
    } finally { syncWild(); Busy.set(false); Game.emit('inv'); }
  }
  // 小狗尋寶：隊長找到了，一起挖
  async function digHunt() {
    const s = Game.s; if (Busy.is() || !s.hunt || !s.hunt.spot) return;
    Busy.set(true);
    const p = s.hunt.spot, id = s.party[0], name = DOG_BY_ID[id].name;
    try {
      if (!await goToPos(new THREE.Vector3(p.x + 0.9, 0, p.z + 0.5))) return;
      const r = Wild.digHunt(s); Game.save(); World.setHeroPose('farm'); World.dogBounce(1.8);
      for (let i = 0; i < 4; i++) { World.pop('⛏️', p.x, p.z, 0.7, 0.6); Sound.play('dig'); await wait(420); }
      World.setHeroPose(null); World.pop('✨', p.x, p.z, 1.1, 0.9);
      const it = Village.itemInfo(r.key), w = Moments.treasure(s, [r.key]);
      if (r.key === WILD.GEM.id) { await Moments.show('react_gem', { dog: id, item: r.key, sub: '全遊戲只有一顆的寶物' }); Titles.autoWear(s, 'gem'); }
      else if (w) await Moments.show('react_patrol_rare', { dog: id, item: r.key, sub: `${name}找到了${it.name}！` }); else Sound.play('win');
      UI.toast(`🐾 尋寶成功！挖到 [[${it.code}|${it.emoji}]]${r.key === 'treat' ? '高級狗零食' : it.name} × ${r.n}。${WILD.HUNT.EVERY} 天後牠會再聞到新的寶物`, 4200);
    } finally { syncWild(); Busy.set(false); Game.emit('inv'); }
  }
  // 隊長第一次出現更激動的反應時，用一句話說明，之後看動作就好
  const HUNT_SAY = { 1: n => `🐾 ${n}停下來歪著頭，好像聞到了什麼…`, 2: n => `🐾 ${n}低著頭一直聞，寶物不遠了！`, 3: n => `🐾 ${n}叫了起來！就在附近`, lead: n => `🐾 ${n}跑了一小段，回頭看著你，要你跟上` };
  async function enterForest() {
    if (Busy.is()) return;
    Busy.set(true);
    try { if (await travelTo('forest') === false) return false; } catch (e) { return; } finally { Busy.set(false); }
    UI.toast('🌲 森林溪流：在碼頭釣魚、在步道巡山');
  }
  // 拔河：叼著紅白拉繩的小狗，或互動選單裡選（規則和畫面在 tug.js）
  const ropeDog = id => World.dogActors[id]?.doing === 'toy';
  async function tugDog(id) {
    if (Busy.is() || modalOpen()) return;
    Busy.set(true);
    try { if (await Tug.play(id)) await Moments.trust(id); } catch (e) { console.error(e); } finally { Busy.set(false); }
  }
  // 丟球：白天從互動選單、陪伴面板，或正在玩球的小狗開始（規則和畫面在 toss.js）
  const ballDog = id => World.dogActors[id]?.doing === 'ball';
  async function tossDog(id) {
    if (Busy.is() || modalOpen() || Game.isNight()) return;
    Busy.set(true);
    try { if (await Toss.play(id)) await DogUI.playful(id, 'react_chased', 0.35); } catch (e) { console.error(e); } finally { Busy.set(false); }
  }
  // 莊園裡的小狗：可以摸摸（免費，每隻每天加一次信賴度）與互動選單
  function petDog(id) {
    if (Busy.is()) return;
    World.dogFace(id, World.actors.hero.root.position.x, World.actors.hero.root.position.z);
    DogUI.pat(id);
  }
  // 邀請只留在當前畫面。玩家離開、開選單或換檔時撤掉，絕不自動扣時間。
  function visit(id) {
    const s=Game.s,d=Dogs.owned(s,id),a=World.dogActors[id];
    if(!d || !a || document.querySelector('.dog-visit') || document.querySelector('#toast.show'))return false;
    const expires=performance.now()+11000;
    const valid=()=>Game.s===s && !document.hidden && World.area==='farm' && !Game.isNight() &&
      performance.now()<expires && World.canMove() && World.dogActors[id]===a && a.root.visible &&
      a.root.position.distanceTo(World.actors.hero.root.position)<5.5;
    if(!valid())return false;
    const h=DogLife.invitation(s,d);
    const cost=h.action==='toss' && Dogs.tossCost(s,id);
    if((cost || h.action==='care') && !Game.canSpend())return false;
    const box=document.createElement('aside'), reply=document.createElement('button'), close=document.createElement('button');
    box.className='dog-visit';
    reply.append(DogUI.thumb(id,46,0,d.shiny));
    const label=document.createElement('span'), name=document.createElement('b');
    name.textContent=DOG_BY_ID[id].name+' · '+h.name;
    label.append(name,document.createTextNode(h.line));
    const hint=document.createElement('strong');
    hint.textContent=({toss:'丟球',tug:'拔河',pet:'摸摸',care:'去陪牠',quiet:'陪牠坐坐'})[h.action]+(cost?'\n−1 小時':h.action==='care'?' ›':'\n免費');
    reply.append(label,hint);
    close.textContent='×';close.setAttribute('aria-label','稍後再說');
    box.append(reply,close);document.body.append(box);
    const timer=setInterval(()=>{if(!valid() || !box.isConnected)dismiss();},200);
    function dismiss(){clearInterval(timer);box.remove();}
    close.onclick=dismiss;
    reply.onclick=()=>{
      if(!box.isConnected || !valid()){dismiss();return;}
      dismiss();
      if(h.action==='quiet'){
        if(!s.party.includes(id)||DogLife.invitation(s,d).action!=='quiet')return;
        DogLife.quiet(s,d,a);
        UI.toast(DOG_BY_ID[id].name+' 靠在你身邊，慢慢閉上眼睛。');
      }else if(h.action==='pet')petDog(id);
      else if(h.action==='care')doAction('dogcare',id);
      else if(h.action==='toss')tossDog(id);
      else tugDog(id);
    };
    return true;
  }
  async function dogYard(id) {
    if (Busy.is() || modalOpen()) return;
    Busy.set(true);
    const guardian = Divine.byId(id);
    if (guardian) {
      try { await Divine.interact(guardian); } finally { Busy.set(false); }
      return;
    }
    const act = await DogUI.yard(id);
    Busy.set(false);
    if (act === 'care') { await doAction('dogcare', id); }
    if (act === 'tug') await tugDog(id);
    if (act === 'toss') await tossDog(id);
  }

  function openKitchen() {
    if (Busy.is() || modalOpen() || !UI.inVillage || World.area !== 'village') return;
    if (!Kitchen.hours(Game.s)) return UI.toast('餐館每天 18:00 至 21:00 可開火。');
    // 餐館已在同一筆交易內扣時。最後一張收據關閉後才離村。
    KitchenUI.open(goToSleep);
  }

  async function visitNpc(id) {
    if (Busy.is() || !UI.inVillage) return;
    Busy.set(true);
    await VillageUI.npc(id);
    Busy.set(false);
    await maybeContestNotice();
    if (Game.s.hour >= CONFIG.DAY_END) {
      await UI.showOverlay('夜深了', '已經 22:00，該回去睡覺了。');
      await goToSleep();
    }
  }

  // 完整晨報留到當天結束，畫面只顯示最重要的三則。
  function prepareMorning() {
    const s = Game.s, Q = [], h = s.help, md = s.flags.moodDog, dg = s.wild.dig;
    const f=s.flags,date=Wild.dayKey(s);
    if(f.newsDate===date)return;
    f.newsDate=date;
    const ripe=Farming.ready(s).map(i=>i+'-'+s.farm[i].crop);
    const stories=s.flags.muteDogStories?[]:s.dogs.filter(d=>!d.twig?.mute&&(TwigStory.status(d).available||PromiseBook.next(d)!==null));
    const storyKey=stories.map(d=>d.id+(d.after?4:TwigStory.status(d).done)).join(',');
    const priority=[];
    const pending=Schedule.rows(s).filter(t=>!t.done&&Schedule.match(t,0,Life.day(s)));
    if(pending.length)priority.push('今日行程還有 '+pending.length+' 項，可到清單查看。');
    if(s.ranch?.last==='short')priority.push('畜舍牧草不夠，昨晚牧犬沒能代班。白天可以免費放牧。');
    if(s.ranch&&Ranch.total(s.ranch.basket))priority.push('畜舍有 '+Ranch.total(s.ranch.basket)+' 份產物可以領取。');
    if(s.day===CONTEST.DAY&&!s.contest.done)priority.push('今晚 18 點到村莊舞台參加「'+Contest.theme(s).name+'」');
    if(s.month%2===0&&s.day>=12)priority.push(Meadow.calendar(s).split('\n')[0]);
    if(ripe.length){ const g=s.farm.find((t,i)=>Farming.bigOf(s,i)); priority.push('有 '+ripe.length+' 塊田可以收成了'+(g?'，還長出一顆巨大的'+CROPS[g.crop].name+'！':'')); }
    const bugs=s.farm.filter(t=>t.bug).length;
    if(bugs)priority.push(bugs+' 塊田有蟲害，白天務農就能除蟲');
    const ready=Requests.readyCount(s);
    if(ready)priority.push('有 '+ready+' 件委託可以交件，晚上去村莊吧');
    if(stories.length && storyKey!==f.storySeen)priority.push(DOG_BY_ID[stories[0].id].name+'有新故事可以讀');
    f.ripeSeen=ripe.join(',');f.storySeen=storyKey;
    if (h && h.day === Wild.dayKey(s) && h.by.length) {
      const bugs = h.by.reduce((a, x) => a + x[2], 0);
      Q.push([`🌾 早上值日：${h.by.map(([id, n]) => `${DOG_BY_ID[id].name} ${n} 塊`).join('、')}${bugs ? `，抓到 ${bugs} 隻蟲` : ''}。${h.left ? `還有 ${h.left} 塊等你照顧` : '今天的田都照顧好了！'}`, 3800]);
    }
    const g = Surprise.today(s, 'gift'), an = Surprise.today(s, 'anniv');      // 收禮、紀念日的主角演出在 goToSleep 先播，這裡是文字
    if (s.flags.newPals) { const L = s.flags.newPals.filter(p => p.every(id => DOG_BY_ID[id])); if (L.length) Q.unshift([`[[icon_friendship|🐾]] ${L.slice(0, 2).map(p => p.map(id => DOG_BY_ID[id].name).join('和')).join('、')}${L.length > 2 ? '等' : ''}變成熟伴了！在莊園會更常一起玩`, 4200]); }
    if (g && DOG_BY_ID[g.dog]) { const it = g.key && Village.itemInfo(g.key); Q.push([g.key ? `🎁 ${DOG_BY_ID[g.dog].name}叼來一份早安禮物：[[${it.code}|${it.emoji}]]${it.name} ×1` : `🎁 ${DOG_BY_ID[g.dog].name}叼來了${SURPRISE.JOKE[g.joke]}`, 4000]); }
    if (an) { const L = an.ids.map(id => DOG_BY_ID[id].name); Q.push([`💖 相遇紀念日！${L.slice(0, 3).join('、')}${L.length > 3 ? `等 ${L.length} 隻` : ''}來到這裡滿一年了，今天工作能力 +5%`, 4400]); World.dogBounce(2); }
    if (Surprise.seasonFirst(s)) { const o = Outfits.current(s), si = Game.seasonIndex(s); Q.push([`${['🌸', '☀️', '🍁', '❄️'][si]} ${SURPRISE.SEASON[si]}${Outfits.ensure(s).sel === 'auto' ? `\n換上了「${o.name}」` : ''}`, 4000]); }
    if (Surprise.seasonFirst(s)) { const L = Object.keys(CROPS).filter(k => CROPS[k].season === Game.seasonIndex(s)); if (L.length) Q.push([`🛒 ${CONFIG.SEASONS[Game.seasonIndex(s)]}天到了！雜貨商開始賣當季種子：${L.map(c => `[[seed_${c}|${CROPS[c].emoji}]]${CROPS[c].name}（${CROPS[c].tip}）`).join('、')}`, 5600]); }
    if (s.flags.newReq && NPCS[s.flags.newReq]) Q.push([`📜 ${NPCS[s.flags.newReq].name}有事想拜託你，晚上到村莊看看（${Meadow.path('req')}可以看內容）`, 3800]);
    const leader=DOG_BY_ID[s.party[0]];
    if (leader && s.hunt?.spot && s.hunt.day === date) Q.push([`🐾 ${leader.name}聞到寶物的味道了！帶牠到${s.hunt.spot.a === 'forest' ? '山林' : '莊園'}走走，牠越激動就越近`, 4400]);
    if (md && DOG_BY_ID[md]) Q.push([`⛲ 許願噴泉：${DOG_BY_ID[md].name} 今天心情大好！（工作能力 +5%）`, 3200]);
    if (dg && leader) Q.push([`🐾 ${leader.name}一直往${dg.a === 'forest' ? '山林' : '莊園空地'}的方向聞，好像發現了什麼…`, 4000]);
    if (Home.def(s) && !bedOf(s) && !s.flags.bedTip) { s.flags.bedTip = true; Q.push(['🏡 在家裡擺一張單人床，之後每天早上都會在床邊醒來', 4200]); }
    const items=[...priority,...Q.map(([text])=>text),...Meadow.fieldNotes(s)];
    Meadow.saveBrief(s,items);
    Game.save();
    return s.meadow.brief;
  }
  function showMorning(brief){
    const s=Game.s;
    if(!brief || brief!==s.meadow?.brief || brief.date!==Wild.dayKey(s) ||
       s.flags.morningOff || !brief.items.length || Busy.is()&&!HomeUI.isOpen)return;
    const news=brief.items.slice(0,3).map(t=>{
      const line=Array.from(t.split('\n')[0]);
      return line.length>42?line.slice(0,40).join('')+'…':line.join('');
    });
    UI.toast('今日小日子 · '+Game.dateText()+' · '+Meadow.weather(s)+'　×\n'+news.join('\n'),6500,()=>{});
  }

  // 樣品屋：免費、不花時間，裡面的東西都是借用的，離開就還原，不寫存檔（homeui.js）
  async function visitSample() {
    if (Busy.is()) return; Busy.set(true);
    try { let left; await UI.fade(300, 120, 350, () => { left = HomeUI.open(); }); await left; } finally { Busy.set(false); }
  }

  // 買房：看規格和餘額 → 再確認一次 → 扣款和房子一起寫入（home.js），寫不進去就兩邊都不變。不花時間
  // 等到 ms 毫秒內都沒有再點，才繼續
  const quiet = ms => new Promise(r => { let t = setTimeout(end, ms); const again = () => { clearTimeout(t); t = setTimeout(end, ms); }; function end() { window.removeEventListener('pointerdown', again, true); r(); } window.addEventListener('pointerdown', again, true); });
  async function buyHome() {
    if (Busy.is()) return; Busy.set(true);
    try {
      const d = HOMES.cabin, q = Home.quote(Game.s, 'cabin'), r = HOME_ROOMS[d.room], n = v => v.toLocaleString();
      const go = await UI.choose(`🏡 ${d.name}\n${r.w} × ${r.d} 格，最多擺 ${d.max} 件家具\n\n價格　${n(q.price)} 金幣\n目前　${n(q.gold)} 金幣\n${q.short ? `還差　${n(q.short)} 金幣` : `買完剩　${n(q.left)} 金幣`}`, [{ label: q.short ? `金幣不足，還差 ${n(q.short)}` : `🪙 購買（${n(q.price)} 金幣）`, value: true, disabled: q.short > 0 }]);
      if (!go) return; await quiet(450);      // 連點的後幾下不會按到下一個確認
      if (!await UI.choose(`確定花 ${n(q.price)} 金幣買下${d.name}嗎？\n買完剩 ${n(q.left)} 金幣，不能退回`, [{ label: '確定購買', value: true }])) return;
      const res = await Home.buy('cabin'); UI.refresh(Game.s);
      if (res === 'ok') { Sound.play('fanfare'); await UI.showOverlay('🏡 買下小型木屋了！', `花了 ${n(q.price)} 金幣，剩下 ${n(Game.s.gold)} 金幣。\n附送 8 種基礎家具的圖紙，還有材料包：${packText(d)}，剛好做一張小狗睡墊。\n屋裡也幫你擺好一張單人床，之後每天早上都在床邊醒來。\n到小屋旁選「進屋」就能製作和布置。`); }
      else if (res === 'short' || res === 'owned') UI.toast(res === 'short' ? '金幣不足，沒有扣錢' : '你已經有房子了，沒有扣錢', 3000);
      else await UI.showOverlay('沒有買成', '存檔寫不進去，所以沒有扣金幣，也還沒有房子。\n請到' + Meadow.path('save') + '複製存檔碼備份，再試一次。');
    } finally { Busy.set(false); }
  }
  // 升級住宅：看規格和搬家試算 → 可以先走進新家看看 → 再確認一次 → 扣差額、換房型、搬家具一起寫入（home.js 的 upgrade）。不花時間
  async function upgradeHome() {
    if (Busy.is()) return; Busy.set(true);
    try {
      const type = Home.nextOf(Game.s), d = HOMES[type], n = v => v.toLocaleString(); if (!d) return;
      for (;;) {
        const v = await MoveUI.open(type); if (!v) return;
        if (v === 'look') {
          const items = Home.plan(Game.s, type).items; let left;
          await UI.fade(300, 120, 350, () => { left = HomeUI.open({ view: true, title: '新家預覽', tip: d.empty ? '搬進來時是全空的，還沒有付錢' : '家具照搬家試算擺好了，還沒有付錢', room: HOME_ROOMS[d.room], items, max: d.max, dogs: 0, residents: () => [] }); }); await left; continue;
        }
        await quiet(450); const q = Home.quote(Game.s, type);
        if (!await UI.choose(`確定花 ${n(q.price)} 金幣升級成${d.name}嗎？\n升級後剩 ${n(q.left)} 金幣，不能退回`, [{ label: '確定升級', value: true }], '再想想')) continue;
        const r = await Home.upgrade(type); UI.refresh(Game.s); houseLook();
        if (r.plan) { Sound.play('fanfare'); const z = d.empty ? '進屋按「布置家具」，可以擺家具，也可以自己放牆壁和門洞。' : `現在有${HOME_ROOMS[d.room].zones.map(z => z.name).join('、')}。`; await UI.showOverlay(`🏡 搬進${d.name}了！`, `花了 ${n(r.price)} 金幣，剩下 ${n(Game.s.gold)} 金幣。\n${MoveUI.moved(r.plan, d.empty).join('\n')}\n${z}\n可以擺 ${d.max} 件家具，住 ${d.dogs} 隻小狗。`); }
        else await UI.showOverlay('沒有升級', `${r.why}。\n房子、家具和入住的小狗都維持原狀。`);
        return;
      }
    } finally { Busy.set(false); }
  }
  const packText = d => Object.keys(d.pack).map(k => `${Village.itemInfo(k).name} ×${d.pack[k]}`).join('、');
  async function enterHome() {
    if (Busy.is()) return; Busy.set(true);
    try {
      const d = Home.def(Game.s); if (!d) { await UI.showOverlay('請更新遊戲頁面', '你的房子來自比較新的遊戲版本，這個頁面還不認識。房子和家具都還在，重新整理後就能進去。'); return; }
      const got = await Home.welcome(); if (got) { Sound.play('sparkle'); await UI.showOverlay(got.pack ? '可以製作家具了！' : '送你一張單人床！', [got.pack && `送你 8 種基礎家具的圖紙，還有材料包：${packText(HOMES.cabin)}，剛好做一張小狗睡墊。`, got.bed && '單人床放在倉庫裡。按「布置家具」擺出來，之後每天早上都在床邊醒來。'].filter(Boolean).join('\n')); }
      let left; await UI.fade(300, 120, 350, () => { left = openHome(); }); await left;
    } finally { Busy.set(false); }
  }
  // 打開正式住宅的畫面。wake＝床的家具編號：早上在床邊醒來
  function openHome(wake = null) {
      const d = Home.def(Game.s), mine = () => Game.s.home.items.map(i => ({ ...i }));
      return HomeUI.open({ wake, title: d.name, room: HOME_ROOMS[d.room], walls: (Game.s.home.walls || []).map(w => [...w]), items: mine(), max: d.max, apply: Home.apply, craft: async () => { await CraftUI.open(); return mine(); },
        dogs: d.dogs, residents: () => Home.residents(Game.s).map(id => { const o = Dogs.owned(Game.s, id); return { id, name: DOG_BY_ID[id].name, trait: o.trait, trust: o.trust || 0, shiny: !!o.shiny, bed: Home.bedOf(Game.s, id) }; }), manage: () => LiveUI.open(), setBed: Home.setBed, pals: (a, b) => Pals.isPal(Game.s, a, b), night: () => Game.isNight() });
  }

  // 買了房子、屋裡擺了床：每天早上從床邊開始。沒有房子或還沒擺床，照舊從小屋門口開始
  const bedOf = s => { const d = Home.def(s), b = d && s.home.items.find(i => i.kind === 'bed' && i.on); return b ? b.id : null; };
  async function goToSleep() {
    Busy.set(true); let left = null,brief;
    const today=Game.s;
    if(Assist.guard&&today.hour<CONFIG.DAY_END&&!FarmCalendar.urgent(today).length&&!await SaveUI.ask('結束今天並睡覺？')){Busy.set(false);return}
    if(!await FarmCalendar.beforeSleep(today)||today!==Game.s){Busy.set(false);return}
    await leaveArea();
    if (!await goTo('home', Game.s.hour < CONFIG.DAY_END)) { Busy.set(false); return; }
    if (Game.s.hour >= 21 && Fun.take(Game.s, 'react_sleepy', 0.35, 3)) await Moments.show('react_sleepy', { quiet: true, sub: '今天也辛苦了，睡吧' });
    else if (Game.isNight()) await seasonal('night');
    sleeping=!Game.s.flags.eveningOff;paintBgm();
    await Meadow.night(today);
    sleeping=false;
    if(!await Game.closeDay(today)){
      Busy.set(false);paintBgm();
      UI.toast('未能保存跨日進度，已保留原本的日子，請再試一次。',4200);return;
    }
    await UI.fade(500, 500, 700, () => {
      // 先保存晨報，避免在換季公告或小狗演出期間離開而遺失。
      brief=prepareMorning();
      World.teleportHeroHome();
      World.setTime(CONFIG.DAY_START, true);
      sync(); syncWild();
      const bed = bedOf(Game.s); if (bed) left = openHome(bed);
    });
    { const s = Game.s, g = Surprise.today(s, 'gift'), an = Surprise.today(s, 'anniv');      // 一天最多一段：紀念日優先
      if (an) await Moments.show('react_anniversary', { sub: an.ids.slice(0, 3).map(id => DOG_BY_ID[id].name).join('、') + (an.ids.length > 3 ? `等 ${an.ids.length} 隻` : '') });
      else if (g && DOG_BY_ID[g.dog] && (g.key || g.joke === 'sock')) await Moments.show(g.key ? 'react_gift' : 'react_badgift', { quiet: true, sub: `${DOG_BY_ID[g.dog].name}送的` }); }
    if (!left) Busy.set(false);      // 在屋裡醒來：走出門之前都算忙，戶外的按鍵才不會被觸發
    await announceDay();
    showMorning(brief);
    if (left) { await left; Busy.set(false); }
  }

  const houseLook = () => World.setHouse(Home.def(Game.s) ? Game.s.home.type : '');      // 牧場上的房子外觀跟著房型
  function syncAll(snap) {
    const s = Game.s;
    World.applySeason(Game.seasonIndex(s));
    World.syncRanch(s);
    World.setTime(s.hour, snap);
    World.syncFarm(s.farm);
    World.syncDogs(s);
    Outfits.apply();
    World.syncDeco(s.deco); houseLook();
    syncWild();
    UI.refresh(s);
  }

  function openReleaseHistory() {
    if (Busy.is() || document.getElementById('release-history')) return;
    const current = JSON.parse(document.getElementById('farm-release').textContent);
    const releases = [current,...(current.history || [])];
    const categories = {added:'新增',changed:'調整',fixed:'修正'};
    function add(parent,type,text) {
      const el=document.createElement(type);
      if (text) el.textContent=text;
      parent.append(el);
      return el;
    }
    const dialog=add(document.body,'dialog');
    dialog.id='release-history';
    dialog.setAttribute('aria-labelledby','history-heading');
    const head=add(dialog,'header'), name=add(head,'div');
    add(name,'h2','更新紀錄').id='history-heading';
    add(name,'span','目前版本 v'+current.version);
    const close=add(head,'button','✕');
    close.setAttribute('aria-label','關閉更新紀錄');
    close.onclick=()=>dialog.close();
    const filters=add(dialog,'nav'), list=add(dialog,'section');
    filters.setAttribute('aria-label','篩選更新類別');
    list.setAttribute('aria-label','歷次版本');
    function show(key) {
      for (const b of filters.children) b.setAttribute('aria-pressed',String(b.dataset.filter===key));
      list.replaceChildren();
      let first=true;
      for (const item of releases) {
        const kinds=Object.keys(categories).filter(k=>(!key || key===k) && item[k]?.length);
        if (!kinds.length) continue;
        const entry=add(list,'details'), summary=add(entry,'summary');
        entry.open=first; first=false;
        const info=add(summary,'div');
        add(info,'small',[item.date,item.version && 'v'+item.version].filter(Boolean).join('  ·  '));
        add(info,'strong',item.title || '版本更新');
        for (const k of kinds) for (const line of item[k]) {
          const row=add(entry,'p');
          add(row,'b',categories[k]).className=k;
          add(row,'span',line);
        }
      }
      if(first) add(list,'p','這個類別目前沒有紀錄。');
      list.scrollTop=0;
    }
    for(const [key,label] of Object.entries({'':'全部',...categories})) {
      const b=add(filters,'button',label);
      b.dataset.filter=key; b.onclick=()=>show(key);
    }
    show('');
    dialog.addEventListener('keydown',e=>e.stopPropagation());
    dialog.addEventListener('close',()=>{
      dialog.remove(); Busy.set(false);
      document.getElementById(document.body.classList.contains('touch')?'dock-more':'fn-btn')?.focus({preventScroll:true});
    },{once:true});
    dialog.showModal();
    Busy.set(true);
  }

  // Pages 以首頁的資源版本為準。下次發布只要照常遞增 ?v=YYYYMMDDa 即可。
  function watchUpdates() {
    if (!['wani87.github.io','localhost','127.0.0.1'].includes(location.hostname) || window.self !== window.top) return;
    const latest = text => {
      let version = 0;
      for (const [,day,suffix] of text.matchAll(/\?v=(\d{8})([a-z]{0,3})(?=["'&\s]|$)/g)) {
        let n = 0;
        for (const c of suffix) n = n * 26 + c.charCodeAt(0) - 96;
        version = Math.max(version, Number(day) * 20000 + n);
      }
      return version;
    };
    const assets = [...document.querySelectorAll('script[src],link[rel="stylesheet"]')].map(e=>e.src || e.href).join('\n');
    const current = latest(assets);
    if (!current) return;
    const here = new URL(location.href), refreshed = here.searchParams.has('_farmUpdate');
    if (refreshed) {
      here.searchParams.delete('_farmUpdate');
      history.replaceState(history.state,'',here);
    }
    const minute = 60000;
    let checking = false, saving = false, pending = null, snooze = 0, lastCheck = 0, banner;
    const syncing = () => typeof CloudSave !== 'undefined' && CloudSave.busy;
    const safe = () => !document.hidden && !Busy.is() && !modalOpen() && !Game.recovery && !syncing()
      && !HomeUI.isOpen && !document.querySelector('.cloud-pick,.ask-box,#secret');
    // 遠端公告只取純文字，未填或沿用舊公告時仍可通知更新。
    function release(version,raw,html) {
      const label = [...html.matchAll(/\?v=(\d{8}[a-z]{0,3})(?=["'&\s]|$)/g)].find(m=>latest(m[0])===version)?.[1];
      let notes = {};
      try { const data = JSON.parse(raw); if (label && data?.version===label) notes=data; } catch {}
      const lines = key => Array.isArray(notes[key]) ? notes[key].filter(t=>typeof t==='string' && t.trim()).slice(0,8) : [];
      return {version,label,added:lines('added'),changed:lines('changed'),fixed:lines('fixed')};
    }
    if (refreshed) pending = release(current,document.getElementById('farm-release')?.textContent,assets);
    async function readVersion() {
      const url = new URL('index.html',location.href);
      url.searchParams.set('_check',Math.floor(Date.now()/minute));
      const controller = new AbortController(), timer = setTimeout(()=>controller.abort(),10000);
      try {
        const res = await fetch(url,{cache:'no-store',signal:controller.signal});
        if (!res.ok) return null;
        const html = await res.text();
        if (!html.includes('<title>四季牧犬物語</title>') || !html.includes('</html>')) return null;
        const raw = html.match(/<script type="application\/json" id="farm-release">([\s\S]*?)<\/script>/)?.[1];
        return release(latest(html),raw,html);
      } finally { clearTimeout(timer); }
    }
    function close() { banner?.remove(); banner=null; }
    async function check() {
      if (checking || saving || document.hidden || Date.now()-lastCheck < 30000) return;
      checking=true; lastCheck=Date.now();
      try {
        const next=await readVersion();
        if (next?.version>current && next.version!==pending?.version) {
          close(); pending=next; snooze=0;
        } else if (next?.version===current && pending?.version>current) { close(); pending=null; }
      } catch { /* 斷線時保留進度 */ }
      finally { checking=false; }
      offer();
    }
    function offer() {
      if (!pending || saving || checking || Date.now()<snooze) return;
      if (!safe()) { if (banner) banner.hidden=true; return; }
      if (banner) { banner.hidden=false; return; }
      const installed=pending.version===current;
      banner=document.createElement('section');
      banner.id='farm-update';
      banner.setAttribute('aria-label','版本更新');
      banner.setAttribute('aria-live','polite');
      banner.addEventListener('keydown',e=>e.stopPropagation());
      function add(parent,type,text) {
        const el=document.createElement(type);
        if (text) el.textContent=text;
        parent.append(el); return el;
      }
      const details=add(banner,'details'), summary=add(details,'summary');
      details.open=true;
      add(summary,'strong',installed?'已更新至新版':'有新版本可用');
      add(summary,'span','v'+pending.label);
      const body=add(details,'div');
      for (const [label,list] of [['新增',pending.added],['調整',pending.changed],['修正',pending.fixed]]) {
        for (const text of list) {
          const row=add(body,'p');
          add(row,'b',label);add(row,'span',text);
        }
      }
      if (!body.childElementCount) add(body,'p',installed?'已載入最新版本。':'重新整理即可載入最新版本。');
      const actions=add(details,'footer');
      if (!installed) add(actions,'button','儲存並重新整理').onclick=refresh;
      add(actions,'button',installed?'知道了':'稍後提醒（10 分鐘後）').onclick=()=>{
        if (installed) pending=null;
        else snooze=Date.now()+10*minute;
        close();
      };
      document.body.append(banner);
    }
    async function refresh() {
      if (!safe() || saving || checking) return;
      saving=true; Busy.set(true); close();
      snooze=Date.now()+10*minute;
      try {
        const next=await readVersion();
        if (!next || next.version<=current) throw Error('version');
        if (syncing() || document.hidden || modalOpen() || HomeUI.isOpen) {
          snooze=Date.now()+minute;
          UI.toast('請稍候，遊戲會在操作完成後再提醒。'); return;
        }
        if (!await Game.flushForUpdate()) {
          UI.toast('無法確認存檔，已取消重新整理。請先備份存檔碼。',5000); return;
        }
        const url=new URL(location.href);
        url.searchParams.set('_farmUpdate',next.version);
        location.replace(url);
      } catch { UI.toast('暫時無法載入新版，請確認網路連線後再試。',4000); }
      finally { Busy.set(false); saving=false; }
    }
    setTimeout(check,15000);
    setInterval(check,5*minute);
    setInterval(offer,2000);
    document.addEventListener('visibilitychange',check);
    window.addEventListener('online',check);
    window.addEventListener('pageshow',check);
  }

  function start() {
    Assets.init();
    Art.watchLabels();
    Art.dress(document.body);          // 介面的表情符號換成美術圖
    Art.apply();                       // 用美術圖覆蓋佔位圖（沒有美術的項目維持佔位圖）
    World.init(document.getElementById('game'));
    World.onReturnHome=()=>setArea('farm');

    Game.onChange((s, kind) => {
      if (kind === 'init' || kind === 'reset' || kind === 'newday') KitchenUI.cancel();
      if(World.area==='ranch')World.syncRanch(s);
      if (kind === 'init' || kind === 'reset') { syncAll(true); paintBgm(); return; }
      World.applySeason(Game.seasonIndex(s));
      Outfits.apply();
      World.setTime(s.hour, kind === 'newday');
      UI.refresh(s);
      if (kind === 'nightfall') Sound.play('night');
      paintBgm();
      if (kind === 'newday') Sound.play('morning');
      if (kind === 'nightfall') { UI.toast('🌙 夜幕降臨，晚上的活動開始了'); if (Contest.isContestDay(s) && !s.contest.done) pendingNotice = true; }
    });
    SaveUI.watch();
    Game.init();
    if(Game.storageRestricted)UI.toast('瀏覽器限制了儲存權限，請到'+Meadow.path('save')+'備份或重試。',6000);
    else if(!Game.backupOK)UI.toast('備份空間不足，請到'+Meadow.path('save')+'下載存檔。',6000);
    if (Game.recovery) SaveUI.recover();
    else if (Game.rescued) UI.showOverlay('存檔已自動修復', `有一份存檔讀不出來，已改用另一份，目前進度是${Game.dateText()}。\n壞掉的那份有另外保留。如果進度不對，可以到${Meadow.path('save')}還原備份。`);
    const q =new URLSearchParams(location.search);
    if (q.has('hour') && !Review.on) document.getElementById('start-overlay').classList.add('hidden');   // 除錯網址跳過開始畫面
    if (q.has('hx')) { World.actors.hero.root.position.set(+q.get('hx'), 0, +q.get('hz')); }
    if (q.has('hour') && !Review.on) { Game.s.hour = +q.get('hour'); if (q.has('month')) Game.s.month = +q.get('month'); Game.emit('init'); }

    if (q.has('village')) Art.need('village').then(() => { World.enterArea('village'); setArea('village'); });
    if (q.has('forest')) Art.need('forest').then(() => { World.enterArea('forest'); setArea('forest'); });
    document.querySelectorAll('#actions [data-action]').forEach(b =>
      b.addEventListener('click', () => doAction(b.dataset.action)));
    document.getElementById('btn-sleep').addEventListener('click', () => {
      if (!Busy.is()) goToSleep();
    });
    if (!Sound.supported) {
      const note=document.createElement('small');
      note.id='audio-unavailable';
      note.textContent='此瀏覽器無法播放遊戲音訊。可在「操作輔助與練習」調整聲音字幕。';
      document.getElementById('fn-vol').prepend(note);
    }
    // 音量開關
    for(const [key,icon] of [['music','🎵'],['sfx','🔊'],['dog','🐾'],['ambient','🍃']]){
      const button=document.getElementById('btn-'+key), slider=document.getElementById('vol-'+key);
      const setter='set'+key[0].toUpperCase()+key.slice(1);
      const paint=()=>{
        const on=Sound.prefs[key],v=on?Sound.prefs[key+'Vol']:0;
        Art.fill(button,on?icon:key==='ambient'?'[[icon_ambient_off|🔇]]':'🔇');
        button.setAttribute('aria-pressed',String(on));
        button.setAttribute('aria-label',button.dataset.label);
        slider.value=v;slider.style.setProperty('--v',v+'%');
        slider.setAttribute('aria-valuetext',v?v+'%':'關');
        slider.nextElementSibling.textContent=v?v+'%':'關';
      };
      button.addEventListener('click',()=>{Sound[setter](!Sound.prefs[key]);paint()});
      slider.addEventListener('input',()=>{Sound[setter+'Vol'](slider.value);paint()});
      slider.addEventListener('keydown',e=>{if(e.code==='Escape')Mobile.close();e.stopPropagation()});
      slider.addEventListener('pointerup',()=>slider.blur());
      slider.addEventListener('change',()=>{
        if(key==='sfx')setTimeout(()=>Sound.play('click'),150);
        if(key==='dog' && Sound.prefs.dog)Sound.previewBark(Game.s.party[0]||Game.s.dogs[0]?.id||'shiba_sakura');
      });
      paint();
    }

    setupRecordRoom();
    // 所有按鈕共用的點擊音
    document.addEventListener('click', e => { if (e.target.closest('button') && !e.target.closest('button:disabled')) Sound.play('click'); }, true);
    document.getElementById('btn-inv').addEventListener('click', () => { if (!Busy.is()) BagUI.open(); });
    window.addEventListener('keydown', e => {      // I 開關背包、Esc 關閉
      if (Assist.typing(e)||e.defaultPrevented||e.repeat)return;
      if (BagUI.isOpen()) { if (Assist.code(e) === 'KeyI' || e.code === 'Escape') { e.preventDefault(); BagUI.close(); } }
      else if (Assist.code(e) === 'KeyI' && !Busy.is() && !modalOpen()) { e.preventDefault(); BagUI.open(); }
    });
    document.querySelectorAll('[data-npc]').forEach(b => b.addEventListener('click', () => visitNpc(b.dataset.npc)));
    World.onVisit=visit;
    World.canMove = () => !Busy.is() && !modalOpen();
    World.canSteer = () => (!!route || !Busy.is()) && !modalOpen();
    World.cancelRoute = () => {
      document.querySelectorAll('.tap-ring').forEach(el => el.remove());
      route?.(false);
    };
    World.walkTick = (meters, dt) => Walk.step(meters,dt,World.area);
    World.onHunt = (k, id) => { if (HUNT_SAY[k] && DOG_BY_ID[id]) UI.toast(HUNT_SAY[k](DOG_BY_ID[id].name), 3000); };
    Meadow.forest=enterForest;
    document.getElementById('btn-ranch-map').onclick=()=>ranchTravel();
    document.querySelectorAll('#ranch-actions [data-ranch]').forEach(b=>{
      b.onclick=()=>ranchTravel(RanchMap.stops.find(q=>q.id===b.dataset.ranch));
    });
    watchUpdates();
    setInterval(()=>{if(document.hidden)return;updatePrompt();const blocked=Busy.is()||modalOpen();Meadow.scene(blocked);DogBoardView.scene(blocked)},120);
    window.addEventListener('keydown', onInteractKey);
    document.getElementById('btn-stage').addEventListener('click', () => stageAction());
    document.getElementById('btn-kitchen').addEventListener('click', openKitchen);
    document.getElementById('btn-back').addEventListener('click', () => backAction());
    document.querySelector('#game').addEventListener('click', e => {
      if (World.area !== 'village') return;
      const id = World.pickNpc(e.clientX, e.clientY);
      if (id) visitNpc(id);
    });
    document.querySelector('#game').addEventListener('click', e => {
      if (World.area === 'village' || Busy.is() || modalOpen()) return;
      if(World.area==='ranch'){
        const a=World.pickStock(e.clientX,e.clientY);
        if(a){
          const b=Ranch.breeds[a.kind];
          UI.toast(b.name+' · '+(a.days<b.grow?'幼年':'成年')+'　♥ '+a.bond+'　'+Ranch.next(a)+' 晚後有'+b.good);
          return;
        }
      }
      const id = World.pickDog(e.clientX, e.clientY);
      if(World.pickDogBoard(e.clientX,e.clientY,!!id)){DogBoardView.open(Game.s);return}
      if (id) { if (!Game.isNight() && ropeDog(id)) tugDog(id); else dogYard(id); }
    });
    // 🆘 脫困：解除忙碌鎖、關掉所有視窗、把主角移到可站的位置
    document.getElementById('btn-unstick').addEventListener('click', () => {
      if (Game.committing) { UI.toast('正在存檔，請稍候再試。'); return; }
      ['panel', 'choose', 'overlay', 'fish-overlay', 'log-overlay'].forEach(id => document.getElementById(id).classList.add('hidden')); PatrolUI.abort(); FieldUI.abort(); Moments.abort(); FishGame.abort(); Tug.abort(); Toss.abort(); ContestUI.abort(); CraftUI.abort(); LiveUI.abort(); MoveUI.abort(); HomeUI.abort();
      World.cancelRoute(); World.unstick(); World.setHeroPose(null);
      Busy.set(false);
      UI.toast('已幫你脫困！如果還是不對，請用' + Meadow.path('save') + ' 複製存檔碼後重新整理頁面', 4000);
    });
    document.getElementById('btn-history').addEventListener('click',openReleaseHistory);
    LifeUI.bind(maybeContestNotice);
    document.getElementById('btn-coast').addEventListener('click',async()=>{
      if(!World.canMove()||!Life.daylight(Game.s))return;
      if(World.area!=='farm')await backAction();
      if(World.canMove()&&World.area==='farm'&&Life.daylight(Game.s))CoastUI.open();
    });
    document.getElementById('btn-save').addEventListener('click', () => { if (!Busy.is()) SaveUI.open(); });
    document.getElementById('btn-data').addEventListener('click', () => { if (!Busy.is()) GameData.openPanel(); });
    document.getElementById('btn-layout').addEventListener('click', () => { if (!Busy.is()) Layout.openPanel(); });
    // 滾輪拉近拉遠
    document.getElementById('game').addEventListener('wheel', e => { e.preventDefault(); World.setZoom(World.zoom * (e.deltaY > 0 ? 1.08 : 0.926)); }, { passive: false });
    // 畫質：標準 → 高畫質 → 省電，會記住選擇
    for(const [id,key,label] of [['btn-morning','morningOff','今日小日子'],['btn-evening','eveningOff','晚安回顧']]){
      const button=document.getElementById(id);
      const paint=()=>button.textContent=label+' · '+(Game.s.flags[key]?'關':'開');
      button.onclick=()=>{Game.s.flags[key]=!Game.s.flags[key];Game.save();paint();};
      Game.onChange(paint);paint();
    }
    const qb = document.getElementById('btn-quality'), QK = 'farm_quality';
    let chosen;
    try { chosen = localStorage.getItem(QK); } catch {}
    if (!Object.hasOwn(World.QUALITY,chosen)) chosen = 'auto';
    const paintQ = World.onQuality = () => Art.fill(qb, '🖥️ ' + (chosen==='auto' ? '自動 · ' : '') + World.QUALITY[World.quality].name);
    function applyQuality() {
      World.automatic(chosen==='auto');
      World.setQuality(chosen==='auto' ? 'std' : chosen);
      paintQ();
    }
    applyQuality();
    qb.addEventListener('click', () => {
      chosen = {auto:'std',std:'high',high:'eco',eco:'auto'}[chosen];
      applyQuality();
      try { localStorage.setItem(QK,chosen); } catch {}
      UI.toast('畫質 · '+qb.textContent);
    });
    Mobile.init(); PatrolUI.init();
    // 背景預載圖片，場景留到第一次進入時由 readyArea 建立。
    setTimeout(async () => {
      const giants = async () => { if (await Art.need('giant')) sync(); };      // 巨大作物的圖：載好前先畫成四棵普通的
      if (Game.s.farm.some(t => t.big !== undefined)) await giants();
      if (await Art.need('mb')) await Art.readyImgs(Object.keys(World.FX)); await Art.need('ct'); UI.refresh(Game.s);      // 小狗情緒特效、回憶簿
      await giants();
      for (const a of ['forest', 'village']) await Art.need(a);
      await Art.needSeason((Game.seasonIndex(Game.s) + 1) % 4);

    }, 1200);
    // 開始畫面：點一下才開始（取得鍵盤焦點並解鎖音訊）
    const startEl = document.getElementById('start-overlay');
    const go = () => { if (startEl.classList.contains('hidden')) return; startEl.classList.add('hidden'); Sound.ensure(); Sound.refreshAmbience();
      intro=true;Bgm.startTitle(()=>{intro=false;paintBgm()});window.focus();
      if (Game.s.flags.soldGame) { UI.toast(`野味不再收購了，背包裡的已經幫你換成 🪙${Game.s.flags.soldGame}`, 6000); delete Game.s.flags.soldGame; Game.save(); }
      if (!Game.storageOK) UI.toast('這個環境無法自動存檔，請用' + Meadow.path('save') + ' 複製存檔碼備份', 5000); };
    startEl.addEventListener('click', go);
    window.addEventListener('keydown', e => { if (!startEl.classList.contains('hidden') && (e.code === 'Enter' || e.code === 'Space')) go(); });
    document.getElementById('btn-wardrobe').addEventListener('click', () => { if (!Busy.is()) Outfits.open(); });
    document.getElementById('btn-req').addEventListener('click', () => { if (!Busy.is()) VillageUI.requests(); });
    document.getElementById('btn-dex').addEventListener('click', () => { if (!Busy.is()) DogUI.dex(() => UI.refresh(Game.s)); });
    document.getElementById('btn-new').addEventListener('click', async () => {
      if (Busy.is()) return;
      const old=Game.s,was=JSON.stringify(old);
      const ok = await UI.choose('確定要清除存檔重新開始嗎？'+(!Game.backupOK||!Game.storageOK?'備份空間不足，請先下載存檔。':'將先保留目前進度。'), [{ label: '是的，重新開始', value: true }]);
      if (!ok) return;
      const result=await Game.restartRecovery(()=>Game.s===old&&JSON.stringify(old)===was,true);
      if(result!=='ok')return UI.toast('未重新開始。請先下載存檔，確認空間與分頁狀態。');
      if (World.area !== 'farm') { World.enterArea('farm'); setArea('farm'); }
      World.teleportHeroHome();
      UI.toast('已重新開始');
    });

    // 除錯接口：在 console 輸入 Debug.setHour(17) 之類快速檢查光影
    window.Debug = {
      setHour(h) { Game.s.hour = h; Game.save(); Game.emit('time'); },
      addDay() { Game.sleep(); },
      addHint(id) { Dogs.addHint(Game.s, id); Game.save(); },
      giveDog(id, extras) { Dogs.addDog(Game.s, id, extras); Game.save(); World.syncDogs(Game.s); UI.refresh(Game.s); },
      Game, World
    };

    // 開發者模式（連點 6 下「功能」或網址 ?dev=1 才會啟用，見 js/dev.js；出錯也不能擋住遊戲）
    try { if (typeof Dev !== 'undefined') Dev.init({
      syncAll, syncWild,
      async travel(name) {
        if (Busy.is()) return;
        Busy.set(true);
        try {
          if (World.area !== 'farm') { World.enterArea('farm'); setArea('farm'); }
          if (name !== 'farm') { await readyArea(name); World.enterArea(name); setArea(name); }
        } catch (e) { console.error(e); } finally { Busy.set(false); }
      },
      async sleep() { if (!Busy.is()) await goToSleep(); },
      async encounter(id) {
        const def = DOG_BY_ID[id];
        if (!def || Busy.is() || Dogs.owned(Game.s, id)) { UI.toast('這隻已經在牧場了'); return; }
        Busy.set(true);
        try {
          const extras = Dogs.rollExtras();
          if (def.legend) await Moments.show('react_dog_legend_meet', { dog: id }); else Sound.play('bark',id);
          await DogUI.encounter(def, extras);
          Dogs.addDog(Game.s, id, extras); Game.save(); World.syncDogs(Game.s); UI.refresh(Game.s);
          if (!def.legend && !Bgm.cue('welcome',id)) Sound.play('fanfare');
          if (def.legend) await Moments.show('react_dog_legend_hug', { dog: id, sub: def.name });
        } finally { Busy.set(false); }
      },
      async contest() {
        const s = Game.s;
        if (Busy.is()) return;
        if (!s.dogs.length) { UI.toast('先給一隻小狗才能比賽'); return; }
        s.day = CONTEST.DAY; if (s.hour < CONFIG.NIGHT_START || s.hour >= CONFIG.DAY_END) s.hour = CONFIG.NIGHT_START;
        Contest.ensure(s); s.contest.done = false; s.contest.won = null; Wild.ensure(s);
        Game.save(); Game.emit('init'); Game.emit('time');
        await runContest();
      }
    }); } catch (e) { console.error('開發者模式啟動失敗（不影響遊戲）', e); }
  }

  function showSlotWarning(reason) {
    const dialog = document.createElement('dialog');
    dialog.id = 'save-tab-warning';
    dialog.setAttribute('aria-labelledby', 'save-tab-title');
    dialog.setAttribute('aria-describedby', 'save-tab-detail');
    dialog.onkeydown = e => e.stopPropagation();
    dialog.oncancel = e => e.preventDefault();
    const title = document.createElement('h2'), text = document.createElement('p');
    title.id = 'save-tab-title'; title.tabIndex = -1; title.autofocus = true;
    text.id = 'save-tab-detail';
    title.textContent = Game.s ? '這一頁已暫停存檔' : '牧場已在另一個分頁開啟';
    text.textContent = Game.s
      ? '為保護進度，這一頁已停止存檔與同步。若有想保留的進度，請先下載備份。關閉其他遊戲分頁後，再讀取最新存檔。'
      : '請回到原分頁繼續遊玩。要改用這一頁，請先關閉原分頁，再讀取最新存檔。';
    if (reason === 'storage' && Game.s && !Game.recovery)
      text.textContent = '儲存權限恢復後，發現另一份進度。請先下載這一頁的備份，再關閉其他遊戲分頁，重新讀取存檔。';
    dialog.append(title, text);
    const action = (label, fn) => {
      const b = document.createElement('button');
      b.type = 'button'; b.textContent = label; b.onclick = fn; dialog.append(b);
    };
    if (Game.s && !Game.recovery) action('下載這一頁的備份', () => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([Game.exportCode()], { type: 'text/plain' }));
      a.download = 'dog-story-tab-' + Date.now() + '.txt'; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    });
    action('讀取最新存檔', () => location.reload());
    document.body.append(dialog);
    dialog.showModal();
  }
  window.addEventListener('DOMContentLoaded', async () => {
    const btn = document.getElementById('start-btn'), bar = document.getElementById('load-fill'), box = document.getElementById('load-bar');
    Art.title();
    if (!await Game.openSlot(showSlotWarning)) return;
    Game.prime().catch(()=>null).then(snapshot=>Art.preload(p => { bar.style.width = Math.round(p * 100) + '%'; btn.textContent = `載入中… ${Math.round(p * 100)}%`; }, snapshot)).then(ok => {
      if (!ok) { btn.textContent = '載入失敗，點這裡重試'; btn.disabled = false; btn.onclick = () => location.reload(); return; }
      btn.textContent = '準備場景…';
      setTimeout(async () => { await Art.readyImgs(); if (!Game.canWrite()) return; start(); Meadow.title(); box.classList.add('hidden'); if(Game.s&&(Game.s.dogs.length||Game.s.year>1||Game.s.month>1||Game.s.day>1||Game.s.hour>6)){
        const lead=DOG_BY_ID[Game.s.party[0]];
        document.querySelector('#start-box p').textContent=Game.dateText()+(lead?' · '+lead.name+'在等你':' · 歡迎回家');
        Art.fill(btn,'▶ 繼續牧場生活');
      }else Art.fill(btn,'▶ 點擊開始'); btn.disabled = false; Review.start(); }, 30);
    });
  });
})();
