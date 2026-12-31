// 結果演出、特別時刻與紀念相簿。
// 播放：await Moments.show('代號', { dog, item, sub })；失手類用 Moments.sad([...代號])，每張一天最多一次。
// 圖：react_<名稱>.png 由 tools/build_react.py 打包成 js/art/react-<名稱>.js，用到才載入；還沒有圖時，改用小狗的動作圖加文字。
// 新增演出：在 SCENES 加一筆，再到觸發的地方呼叫 show 就好，相簿會自動多一格。
const Moments = (() => {
  // big＝停到玩家點一下、有金光；sad＝挫折圖；dog＝僅犬隻互動指定動作（sit／leap 是一般三格圖，其餘是動作圖）
  // at：有主角圖時，小狗（d）和東西（i）疊在圖上的位置 [中心 x%, 中心 y%, 寬 %, 旋轉度]。金色鯉王的皇冠較高，使用獨立位置與人物偏移
  const SCENES = {
    react_patrol_slip:       { t: '哎呀！', name: '滑了一跤', hint: '巡山時失手', sad: 1 },
    react_patrol_bush:       { t: '噗通！', name: '跌進草叢', hint: '巡山時失手', sad: 1 },
    react_patrol_mud:        { t: '滿臉都是泥…', name: '滿臉泥巴', hint: '巡山時失手', sad: 1 },
    react_patrol_rare:       { t: '找到好東西了！', name: '山裡的寶貝', hint: '巡山找到傳說材料，或第一次找到某種材料', at: { i: [50, 12, 22] } },
    react_fish_splash:       { t: '嘩啦！', name: '一臉水花', hint: '釣魚時讓魚跑掉', sad: 1 },
    react_fish_rare:         { t: '大收穫！', name: '開心的一天', hint: '釣到珍稀魚，或第一次釣到某種魚', at: { i: [53, 77, 40] } },
    react_fish_legend_meet:  { t: '這是…！', name: '水面下的光', hint: '傳說中的魚上鉤了', big: 1, ask: '點一下，開始拉竿' },
    react_fish_legend_lift:  { t: '釣到傳說的魚了！', name: '高高舉起', hint: '釣到傳說中的魚', big: 1, at: { i: [50, 26, 74], gold: [50, 26, 63], heroY: 10, goldY: 17 } },
    react_fish_legend_hug:   { t: '釣到傳說的魚了！', name: '抱緊緊', hint: '釣到傳說中的魚', big: 1, at: { i: [50, 62, 69], gold: [47, 68, 50] } },
    react_fish_legend_catch: { t: '釣到傳說的魚了！', name: '釣上來了', hint: '釣到傳說中的魚', big: 1, at: { i: [79, 33, 37, -62], gold: [81, 30, 32, -53] } },
    react_farm_bug:          { t: '哇！有蟲！', name: '嚇一跳', hint: '在田裡抓到蟲', sad: 1 },
    react_farm_bumper:       { t: '大豐收！', name: '大豐收', hint: '收成時偶爾會發生', at: { i: [84, 17, 20] } },
    react_dog_legend_meet:   { t: '這是…！', name: '傳說的身影', hint: '遇到傳說中的小狗', dog: 'sit', big: 1, shade: 1, ask: '點一下，靠近看看', at: { d: [24, 66, 50] } },
    react_dog_legend_hug:    { t: '從今天起，我們是一家人', name: '一家人', hint: '和傳說中的小狗成為夥伴', dog: 'sit', big: 1, at: { d: [33, 65, 60] } },
    react_trust_full:        { t: '最好的朋友', name: '最好的朋友', hint: '讓一隻小狗的信賴度到 100', dog: 'leap', big: 1, at: { d: [35, 59, 60] } },
    react_gem:               { t: '塵紅玉…！', name: '塵紅玉', hint: '全遊戲只有一顆，只有極幸運的人才會遇到', big: 1, at: { i: [50, 58, 28] } },
    react_contest_win:       { t: '我們贏了！', name: '冠軍', hint: '贏得一次小狗大賽', dog: 'sit', big: 1, at: { d: [27, 68, 48] } },
    react_contest_lose:      { t: '你已經很棒了', name: '下次再一起加油', hint: '小狗大賽輸了也沒關係', dog: 'lie', big: 1, at: { d: [34, 72, 54] } },
    // 主角的趣味演出（單格）。own＝只用事件裡的那隻狗，沒有就不放；hx 主角左右移 %、flip 小狗轉向左邊、tip 小狗的鼻尖要碰到哪裡 [x%, y%, 寬 %]。次數限制在 memories.js 的 Fun
    react_welcome:         { t: '我回來了！', name: '回家了', hint: '巡山回到莊園，有留守的小狗來迎接', dog: 'run', own: 1, at: { hx: -7, flip: 1, d: [80, 74, 43] } },
    react_licked:          { t: '哈哈，好癢！', name: '滿臉口水', hint: '摸摸信賴度 40 以上的小狗', dog: 'hello', own: 1, at: { hx: -15, flip: 1, tip: [52, 42, 58] } },
    react_chased:          { t: '等等我呀！', name: '你追我跑', hint: '白天和小狗玩丟球', dog: 'run', own: 1, at: { hx: 9, d: [19, 74, 42] } },
    react_gift:            { t: '給我的嗎？', name: '早安禮物', hint: '信賴度 80 以上的小狗，早上偶爾會送禮' },
    react_badgift:         { t: '這是…什麼味道？', name: '奇怪的禮物', hint: '小狗的禮物不一定都是好東西' },
    react_anniversary:     { t: '謝謝你來到我身邊', name: '一起一年了', hint: '和小狗相遇滿一年', big: 1 },
    react_sleepy:          { t: '呼…呼…', name: '撐不住了', hint: '忙到很晚才睡' },
    react_tired:           { t: '腰好痠…', name: '累癱了', hint: '一天之內在田裡忙很多次' },
    react_harvest_heavy:   { t: '抱、抱不動了！', name: '抱不動了', hint: '一次收成 24 個以上' },
    react_contest_nervous: { t: '好緊張…', name: '上場之前', hint: '參加小狗大賽' },
    react_perfect:         { t: '完美！', name: '完美表現', hint: '比賽小遊戲一次都沒失誤' },
    react_oops:            { t: '哎呀呀！', name: '摔個四腳朝天', hint: '比賽小遊戲表現得一團糟' },
    // 四季演出（單格、不疊狗）：時機和次數在 memories.js 的 SEASONAL
    react_spring_flower: { t: '好漂亮…', name: '春日賞花', hint: '春天走進山林' },
    react_spring_sneeze: { t: '哈、哈啾！', name: '花粉好多', hint: '春天巡山後回到莊園' },
    react_summer_melon: { t: '好甜！', name: '夏日西瓜', hint: '夏天中午在田裡忙完' },
    react_summer_splash: { t: '噗哇！', name: '清涼一下', hint: '夏天釣完魚' },
    react_autumn_harvest: { t: '今年的南瓜好大！', name: '秋天的收穫', hint: '秋天收成之後' },
    react_autumn_leaves: { t: '我在這裡！', name: '被落葉埋住了', hint: '秋天巡完山' },
    react_winter_warm: { t: '呼…好暖和', name: '冬夜的熱可可', hint: '冬天的晚上，睡覺之前' },
    react_winter_snow: { t: '……', name: '栽進雪堆', hint: '冬天巡完山' }
  };
  const LEGEND_FISH = ['react_fish_legend_catch', 'react_fish_legend_lift', 'react_fish_legend_hug'], PATROL_SAD = ['react_patrol_slip', 'react_patrol_bush', 'react_patrol_mud'];
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) Art.fill(e, text); return e; };
  const today = s => [s.year, s.month, s.day];
  const lead = s => s.party[0] || (s.dogs[0] && s.dogs[0].id) || null;
  let close = null, token = 0, shown = 0;      // shown＝這次開遊戲播過幾段（四季演出用來判斷要不要讓位）

  // 小狗畫布：兩格動作圖輪流播；動作圖還沒下載好之前先用一般三格圖。回傳 { node, stop }
  function dogNode(id, pose, shade, still, petting = false, tip = null) {      // still＝不動（相簿）；tip＝鼻尖要對準的位置（畫面上小狗已經轉向左邊）
    const c = document.createElement('canvas'), N = 320, g = c.getContext('2d'); c.width = c.height = N; c.className = 'mm-dog' + (shade ? ' shade' : '');
    const base = { leap: 2 }[pose] || 0, KIND = p => p === 'eat' || p === 'belly' ? 'night' : p === 'run' || p === 'walk' ? 'gait' : 'life'; let im = null, f = 0, dead = false;
    // 安慰時固定在抬頭的趴姿。量右半邊的頭頂，讓手掌落在耳根，腹部貼齊地面。
    function fitPet() {
      const pixels = g.getImageData(0, 0, N, N).data;
      let top = N, bottom = 0;
      for (let y = 0; y < N; y++) {
        let solid = 0;
        for (let x = N / 2; x < N; x++) if (pixels[(y * N + x) * 4 + 3] > 128) solid++;
        if (solid >= 8) { top = Math.min(top, y); bottom = y; }
      }
      if (bottom <= top) return;
      const width = Math.max(42, Math.min(64, 28 * N / (bottom - top)));
      c.style.width = width + '%';
      c.style.top = (95 - width * (bottom / N - .5)) + '%';
    }
    // 舔臉：不同犬種的頭高低差很多，量出鼻尖（身體上半部最前面的地方）再對準主角的臉頰。小狗原圖都面向右邊
    function fitTip() {
      const px = g.getImageData(0, 0, N, N).data, solid = (x, y) => px[(y * N + x) * 4 + 3] > 128; let top = N, bottom = 0;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x += 2) if (solid(x, y)) { top = Math.min(top, y); bottom = y; break; }
      if (bottom <= top) return; const low = top + (bottom - top) * 0.62;
      for (let x = N - 1; x > N / 2; x--) { let n = 0, sum = 0; for (let y = top; y < low; y++) if (solid(x, y)) { n++; sum += y; } if (n >= 7) { const w = tip[2]; c.style.width = w + '%'; c.style.left = tip[0] + w * (x / N - 0.5) + '%'; c.style.top = tip[1] - w * (sum / n / N - 0.5) + '%'; return; } }
    }
    const draw = () => {
      if (dead) return; g.clearRect(0, 0, N, N);
      const d = Dogs.owned(Game.s, id);
      if (im) {
        const w = im.naturalWidth / 2;
        g.drawImage(im, f * w, 0, w, im.naturalHeight, 0, 0, N, N);
        if (petting) fitPet();
      } else {
        if (!Art.dogReady(id)) return;
        const sh = Assets.get(Assets.dogSheetName(id, !!(d && d.shiny && CONFIG.SHINY_ENABLED))), w = sh.source.width / sh.frames;
        g.drawImage(sh.source, Math.min(base, sh.frames - 1) * w, 0, w, sh.source.height, 0, 0, N, N);
      }
      // 先量原犬圖的頭頂與鼻尖，避免花冠改變安慰、舔臉的對位。
      if (tip) fitTip();
      if (d && !shade) FineryUI.drawAt(g, id, im ? pose : 'main', im ? f : base, 0, 0, N);
    };
    draw(); if (!Art.dogReady(id)) Art.needDog(id).then(draw);
    if (pose !== 'sit' && pose !== 'leap') Art.needPoses(KIND(pose), id).then(u => { if (!u || !u[pose] || dead) return; const m = new Image(); m.onload = () => { im = m; draw(); }; m.src = u[pose]; }, () => { /* 沒有就維持一般圖 */ });
    const t = still ? 0 : setInterval(() => { f = 1 - f; if (im) draw(); }, { shake: 90, tail: 170, roll: 260, dig: 150, run: 130 }[pose] || 480);
    return { node: c, stop() { dead = true; clearInterval(t); } };
  }
  const itemUri = k => Art.bigIcon(k) || Art.icon((Village.itemInfo(k) || {}).code || k);

  // 相簿與重播共用圖層，舊存檔的隊長只在犬隻互動時顯示。
  function compose(stage, code, art, dog, item, still) {
    const S = SCENES[code], at = S.at || {};
    const put = (n, p) => { n.style.left = p[0] + '%'; n.style.top = p[1] + '%'; n.style.width = p[2] + '%'; n.style.transform = `translate(-50%, -50%) rotate(${p[3] || 0}deg)` + (p[4] ? ' scaleX(-1)' : ''); stage.appendChild(n); };
    const petting = !!art && code === 'react_contest_lose';
    const D = dog && DOG_BY_ID[dog] ? dogNode(dog, S.dog, S.shade, still || petting || !!(art && at.tip), petting, art ? at.tip : null) : null;
    const gold = item === 'fish_goldking';
    const heroY = gold ? at.goldY : at.heroY;
    const pic = i => { const n = el('div', 'mm-hero'); if (heroY || at.hx && D) n.style.transform = `translate(${D && at.hx || 0}%, ${heroY || 0}%)`; n.style.backgroundImage = `url("${art.uri}")`; n.style.backgroundSize = art.cells * 100 + '% 100%'; n.style.backgroundPosition = art.cells > 1 ? i * 100 + '% 0' : '0 0'; stage.appendChild(n); };
    const u = item && itemUri(item), I = u ? el('img', 'mm-item') : null; if (I) { I.src = u; I.alt = ''; }
    if (art) {      // 主角 → 小狗或東西 → 蓋在前面的手臂
      pic(0);
      if (D && (at.d || at.tip)) put(D.node, [...(at.d || at.tip), 0, at.flip].slice(0, 5));
      if (I) put(I, (gold && at.gold) || at.i || [82, 24, 26]);
      if (art.cells > 1) pic(1);
    } else {      // 還沒有主角圖：小狗當主角
      if (D) put(D.node, I ? [40, 56, 78] : [50, 54, 88]);
      if (I) put(I, D ? [77, 30, 40] : [50, 50, 60]);
    }
    return D;
  }

  // 播一段演出。o：dog 小狗 id（預設隊長）、item 背包代號（魚、材料、寶石）、sub 小字、replay 從相簿重看（不記錄）
  async function show(code, o = {}) {
    const S = SCENES[code], s = Game.s; if (!S) return;
    if (close) close();
    const my = ++token, dog = S.dog ? o.dog || (S.own && !o.replay ? null : lead(s)) : null;
    if (!o.replay) {
      if (S.big) s.flags.majorMoment = Wild.dayKey(s);
      shown++; record(s, code, dog, o.item);
    }
    const art = await Promise.race([Art.needReact(code), new Promise(r => setTimeout(r, 1500, null))]);      // 圖太慢就先不等，免得卡住流程
    if (my !== token) return;
    const ov = $('moment'), stage = $('mm-stage'); stage.innerHTML = '';
    ov.className = (S.big ? 'big' : S.sad ? 'sad' : 'happy') + (art ? ' art' : '');
    const D = compose(stage, code, art, dog, o.item, false);
    Art.fill($('mm-title'), S.t); Art.fill($('mm-sub'), o.sub || ''); $('mm-ask').textContent = S.big ? (o.replay ? '點一下關閉' : S.ask || '點一下繼續') : '';
    ov.classList.remove('hidden');
    const melody=LEGEND_FISH.includes(code)?'fish':({
      react_contest_win:'champion',react_trust_full:'trust',react_dog_legend_hug:'legend'
    })[code];
    const played=melody&&Bgm.cue(melody,dog);
    if (!played&&!o.quiet) Sound.play(S.sad ? 'lose' : S.big ? (S.ask ? 'bite' : 'fanfare') : 'win');
    return new Promise(r => {
      const born = performance.now(); let timer = null;
      const end = () => { clearTimeout(timer); close = null; ov.classList.add('hidden'); if (D) D.stop(); stage.innerHTML = ''; r(); };
      close = end; ov.onclick = () => { if (performance.now() - born > (S.big ? 350 : 120)) end(); };      // 剛跳出來時的連點不算，免得還沒看到就關掉
      if (!S.big && !o.replay) timer = setTimeout(end, S.sad ? 1300 : 1500);
    });
  }
  // 挫折圖：每張一天最多一次，先挑今天還沒出現、而且最少看到的；今天都出現過就不播
  async function sad(codes, o) {
    const s = Game.s, k = today(s).join('-'); if (!s.sadDay || s.sadDay.day !== k) s.sadDay = { day: k, seen: [] };
    const left = codes.filter(c => !s.sadDay.seen.includes(c)); if (!left.length) return false;
    const code = left.sort((a, b) => ((s.album[a] || {}).n || 0) - ((s.album[b] || {}).n || 0) || Math.random() - 0.5)[0];
    s.sadDay.seen.push(code); await show(code, o); return true;
  }
  // 傳說魚的成功圖：三張先各看過一次，之後隨機，不和上一張重複
  function legendFish(s) { const n = c => (s.album[c] || {}).n || 0, fresh = LEGEND_FISH.filter(c => !n(c)), pool = fresh.length ? fresh.slice(0, 1) : LEGEND_FISH.filter(c => c !== s.lastLegendFish); return s.lastLegendFish = pool[Math.floor(Math.random() * pool.length)]; }
  // 第一次找到某種材料（s.found 記下來）；回傳這批東西裡最值得慶祝的 { key, first }，沒有就是 null
  function treasure(s, keys) {
    let hit = null; s.found = s.found || {};
    for (const k of new Set(keys)) { const m = MATERIALS[k]; if (!m) continue; const first = !s.found[k]; s.found[k] = 1; if ((m.tier === 2 || first) && (!hit || m.tier > MATERIALS[hit.key].tier)) hit = { key: k, first }; }
    return hit;
  }
  // 信賴度滿 100：每隻狗只播一次。更新前就滿的狗，下次互動時補播（日期記成「很久以前」）
  async function trust(id) {
    const d = Dogs.owned(Game.s, id); if (!d || d.trust < 100 || d.hug) return false;
    d.hug = 1; if (d.full === undefined) d.full = 0; Game.save();
    await show('react_trust_full', { dog: id, sub: `${DOG_BY_ID[id].name} 的信賴度滿了` }); return true;
  }
  const abort = () => { token++; if (close) close(); };

  // ---------- 相簿 ----------
  function record(s, code, dog, item) { const A = s.album = s.album || {}, a = A[code]; if (a) a.n = (a.n || 1) + 1; else A[code] = { day: today(s), dog: dog || null, item: item || null, n: 1 }; Game.save(); }
  const dayText = d => Array.isArray(d) ? Game.dateText({ year: d[0], month: d[1], day: d[2] }) : '很久以前';
  const whoText = (a, scene) => a.item && Village.itemInfo(a.item) ? Village.itemInfo(a.item).name : scene.dog && a.dog && DOG_BY_ID[a.dog] ? DOG_BY_ID[a.dog].name : '';
  function album(box) {
    const s = Game.s, A = s.album || {}, codes = Object.keys(SCENES), n = codes.filter(c => A[c]).length;
    box.appendChild(el('h2', '', `💖 紀念相簿　${n} / ${codes.length}`));
    Yearbook.album(box);
    box.appendChild(el('h4', 'ttl-cat', '精彩時刻'));
    const pick=el('select','album-filter');pick.setAttribute('aria-label','精彩時刻分類');
    pick.add(new Option('全部時刻','all'));pick.add(new Option('重溫回憶 · '+n,'seen'));pick.add(new Option('探索線索 · '+(codes.length-n),'missing'));
    box.append(pick);
    const empty=el('p','sub','');box.append(empty);empty.hidden=true;
    pick.onchange=()=>{
      let count=0;
      for(const item of grid.children){
        const locked=item.classList.contains('locked');
        item.hidden=pick.value==='seen'?locked:pick.value==='missing'?!locked:false;
        if(!item.hidden)count++;
      }
      empty.hidden=count>0;empty.textContent=pick.value==='seen'?'還沒有收藏，選「探索線索」看看從哪裡開始。':'所有時刻都收齊了！';
    };
    const grid = el('div', 'al-grid'); box.appendChild(grid);
    codes.forEach(c => {
      const S = SCENES[c], a = A[c], card = el(a ? 'button' : 'div', 'al-card' + (a ? '' : ' locked')), pic = el('div', 'al-pic'); card.appendChild(pic);
      if (a) {
        const dog = S.dog ? a.dog : null;
        Art.needReact(c).then(art => compose(pic, c, art, dog, a.item, true));
        card.onclick = () => show(c, { dog: a.dog, item: a.item, sub: `${dayText(a.day)}　${whoText(a, S)}`, replay: true });
      } else pic.appendChild(el('span', 'al-q', '？'));
      card.appendChild(el('b', '', a ? S.name : '發現線索')); card.appendChild(el('span', '', a ? `${dayText(a.day)}\n${whoText(a, S)}` : S.hint)); grid.appendChild(card);
    });
    box.appendChild(el('h4', 'ttl-cat', `小狗回憶　${s.dogs.length} 隻`));
    const list = el('div', 'al-dogs'); box.appendChild(list);
    s.dogs.forEach(d => {
      const r = el('div', 'al-dog'), full = d.trust >= 100 || d.full !== undefined; r.appendChild(DogUI.thumb(d.id, 56, 0, d.shiny)); r.onclick = () => DogUI.book(d.id, () => DogUI.dex()); r.classList.add('tap');
      const t = el('div', 'al-txt'); t.appendChild(el('b', '', Dogs.prefix(d) + DOG_BY_ID[d.id].name)); t.appendChild(el('span', '', '相遇：' + dayText(d.met)));
      t.appendChild(el('span', '', full ? '信賴滿 100：' + dayText(d.full) : `信賴度 ${d.trust} / 100`)); r.appendChild(t); list.appendChild(r);
    });
    if (!s.dogs.length) list.appendChild(el('p', 'hint', '還沒有小狗，白天去田裡、溪邊、山上走走吧。'));
    box.appendChild(el('p', 'hint', '點看過的照片可以重看，點小狗可以翻牠的回憶簿。'));
  }
  return { SCENES, PATROL_SAD, show, sad, trust, treasure, legendFish, abort, album, dogNode, compose, get shown() { return shown; } };
})();
