// 釣魚資料與「橫向拉竿小遊戲」。物理與輸入分開：createState / step 是純函式，介面層另外接。
const Fishing = {
  rollFish(rarityBonus = 0, rareMult = 1, season = null) {        // season 沒給就只有全年的魚
    const w = RARITY.map((r, i) => r.weight * (1 + rarityBonus * i * 3) * (i > 0 ? rareMult : 1));
    let x = Math.random() * w.reduce((a, b) => a + b, 0), rar = 0;
    for (let i = 0; i < w.length; i++) { x -= w[i]; if (x <= 0) { rar = i; break; } }
    const pool = FISH.filter(f => f.rarity === rar && (f.season === undefined || f.season === season)), wt = f => f.season === undefined ? 1 : FISHING.SEASON_WEIGHT;
    let y = Math.random() * pool.reduce((a, f) => a + wt(f), 0);
    for (const f of pool) { y -= wt(f); if (y < 0) return f; }
    return pool[pool.length - 1];
  },
  // 小遊戲參數：判定框寬度與魚速。guide＝隊伍裡會提醒的釣魚犬 id（沒有就是 null）
  params(fish, bonus, guide = null) {
    return { fish, boxWidth: Math.min(0.6, FISHING.BOX_BASE + (bonus.fishBox || 0)),
             speed: RARITY[fish.rarity].speed, swim: fish.swim || 'calm', stages: fish.fight || null, guide };
  },
  // 隊伍裡最會釣魚的小狗；沒有會釣魚的就是 null
  guide(s) {
    const can = id => { const b = DOG_BY_ID[id].stats; return (b.fishBox || 0) + (b.fishRarity || 0); };
    return s.party.filter(id => can(id) > 0).sort((a, b) => can(b) - can(a))[0] || null;
  },
  // 比賽用：限時 sec 秒，不會提早結束，看魚在框裡多久（held 才算）
  timed(sec, boxWidth, stages, rarity, guide = null) {
    return { timed: sec, boxWidth, stages, swim: 'fight', speed: RARITY[rarity].speed, fish: { rarity }, guide };
  },
  createState(p, rnd = Math.random) {
    return { p, rnd, fish: 0.5, target: 0.5, retarget: 0, box: 0.5, progress: p.timed ? 0 : p.stages ? FISHING.FIGHT_START : FISHING.START_PROGRESS,
             time: 0, result: null, stage: 0, style: null, m: null, cue: null, hidden: false, warned: false, changed: false, inTime: 0 };
  },
  // 現在是哪一種游法：三段搏鬥照進度換（比賽照時間換），其他魚從頭到尾一種
  styleOf(st) { return st.p.stages ? st.p.stages[st.stage] : st.p.swim || 'calm'; },
  // 魚怎麼動。會改 st.fish、st.target（往哪邊）、st.cue（'shake' 抖一抖）、st.hidden（消失中）、st.warned（釣魚犬這一刻叫了）
  swim(st, dt) {
    const id = this.styleOf(st), W = SWIM[id], r = st.rnd, k = st.p.stages && !st.p.timed ? st.p.fish.pace || 1 : W.pace ? W.pace[st.p.fish.rarity] : 1, among = a => (a[0] + r() * (a[1] - a[0]));
    if (st.style !== id) {      // 剛換成這種游法：從牠現在的位置接著游，不會瞬間移動
      st.changed = st.style !== null; st.style = id; st.cue = null; st.hidden = false; st.retarget = 0; st.m = { at: 'rest', t: W.rest ? W.rest[0] : 0, hops: 0 };
      if (id === 'blink') st.m.t = among(W.show);
      if (id === 'sway') { const x = Math.max(-1, Math.min(1, (st.fish - 0.5) / W.wide)); st.m.a = Math.asin(x); if (r() < 0.5) st.m.a = Math.PI - st.m.a; st.m.w = 1; }
    }
    const m = st.m;
    if (id === 'calm' || id === 'blink') {      // 隨機亂游（改版前的游法）；閃爍只是多了消失
      const f = id === 'blink' ? k : 1;
      st.retarget -= dt * f;
      if (st.retarget <= 0) { st.target = r(); st.retarget = 0.5 + r() * 0.9; }
      st.fish += (st.target - st.fish) * Math.min(1, dt * f * (st.p.stages ? RARITY[1].speed : st.p.speed));
      if (id === 'blink') { m.t -= dt; if (m.t <= 0) { st.hidden = !st.hidden; m.t = st.hidden ? W.hide : among(W.show); } }
    } else if (id === 'sway') {
      const s0 = Math.sin(m.a) > 0; m.a += dt * k * Math.PI * 2 / W.turn; if (Math.sin(m.a) > 0 !== s0) m.w = among(W.vary);      // 每次游過中間，這一趟的寬度略有不同
      const x = 0.5 + Math.sin(m.a) * W.wide * m.w, d = x - st.fish, max = dt * 3;      // 換游法時慢慢接上，不跳
      st.fish += Math.max(-max, Math.min(max, d)); st.target = Math.cos(m.a) > 0 ? 1 : 0;
    } else {      // 衝刺、裝死：停 →（衝刺會抖）→ 一口氣移到別處
      if (m.at === 'go') {
        const d = st.target - st.fish, v = W.speed * k * dt; if (Math.abs(d) <= v) { st.fish = st.target; m.at = 'rest'; if (m.hops > 0) { m.hops--; m.t = W.gap; } else { m.t = among(W.rest); m.told = false; m.hops = 0; } } else st.fish += Math.sign(d) * v;
      } else {
        m.t -= dt * k;
        const lead = id === 'dash' ? W.shake : W.warn;
        if (m.t <= lead && !m.told) { m.told = true; if (st.p.guide) st.warned = true; if (id === 'dash') st.cue = 'shake'; }
        if (m.t <= 0) {
          let x = st.fish; if (id === 'dash') { const room = 0.5 - 0.06; x = st.fish < 0.5 ? 0.5 + r() * room : 0.5 - r() * room; } else x = 0.06 + r() * 0.88;
          if (Math.abs(x - st.fish) < W.far) x = st.fish + (st.fish < 0.5 ? 1 : -1) * W.far;
          if (id === 'still' && !m.hopping) m.hops = Math.floor(r() * W.hops);
          st.target = Math.max(0.04, Math.min(0.96, x)); st.cue = null; m.at = 'go'; m.hopping = m.hops > 0;
        }
      }
    }
  },
  // input: { x: 0~1 滑鼠位置（判定框中心）, held: 是否按住 }
  step(st, dt, input) {
    if (st.result) return st;
    const p = st.p;
    st.time += dt; st.warned = st.changed = false;
    this.swim(st, dt);
    const half = p.boxWidth / 2;
    st.box = Math.min(1 - half, Math.max(half, input.x));
    const inside = Math.abs(st.fish - st.box) <= half;
    st.inside = inside;
    if (p.timed) {
      if (inside && input.held) st.inTime += dt;
      st.progress = st.inTime / p.timed; st.stage = Math.min(p.stages.length - 1, Math.floor(st.time / p.timed * p.stages.length));
      if (st.time >= p.timed) st.result = 'end';
      return st;
    }
    st.progress += (inside && input.held ? FISHING.GAIN * (SWIM[st.style].gain || 1) : -FISHING.LOSS) * dt;
    if (p.stages) {      // 過了的段落不會掉回去
      const n = p.stages.length; while (st.stage < n - 1 && st.progress >= (st.stage + 1) / n) st.stage++;
      if (st.stage) st.progress = Math.max(st.progress, st.stage / n);
    }
    if (st.progress >= 1) st.result = 'win';
    else if (st.progress <= 0 || st.time > FISHING.TIME_LIMIT) st.result = 'lose';
    return st;
  }
};

// 畫面層
const FishGame = (() => {
  const $ = id => document.getElementById(id);
  // 小遊戲外框：四張 ui_fish_* 都有才換上（樣式在 style.css 的 #fish-box.art），缺圖時維持原本的樣式
  function skin() {
    const box = $('fish-box'), C = { water: 'ui_fish_water', zone: 'ui_fish_zone', on: 'ui_fish_zone_on', prog: 'ui_fish_progress' }; if (box.classList.contains('art')) return;
    if (!Object.values(C).every(c => Art.icon(c))) return;
    for (const k in C) box.style.setProperty('--' + k, `url("${Art.icon(C[k])}")`);
    box.classList.add('art');
  }
  const SHOW = 260;      // 釣魚犬叫的泡泡留多久（毫秒，之後淡出）
  // 水裡的特效（fish_fx_*）。畫兩份：一份在判定框底下，一份只在框的內側，所以不會蓋到木框；魚永遠在最上面。
  // 每種特效都由「已經發生的動作」觸發，不預告裝死的跳開；閃爍消失時只留在消失的那一點，不跟著魚走。
  function effects(bar, P) {
    const under = $('fish-fx'), inner = $('fish-fx-in'), top = inner.firstElementChild, live = new Set(); Art.need('ct');
    const drop = e => { e.n.forEach(x => x.remove()); live.delete(e); };
    // x 位置 0～1、dx 再偏幾個像素、w 寬（像素）、flip 左右翻、sec 秒（0＝一直留著）、follow 跟著魚、kind 動態
    function add(code, x, { w = 56, dx = 0, flip = false, sec = 0.45, follow = false, kind = 'pop' } = {}) {
      const u = Art.icon('fish_fx_' + code); if (!u) return null;
      const e = { x, dx, sec, follow, t: 0, n: [under, top].map(L => { const im = document.createElement('img'); im.src = u; im.alt = ''; im.className = kind + (flip ? ' flip' : ''); im.style.width = w + 'px'; if (sec) im.style.animationDuration = sec + 's'; im.dataset.fx = code; L.appendChild(im); return im; }) }; live.add(e); return e;
    }
    let was = {}, charge = null;
    return {
      add, live, clear() { [...live].forEach(drop); charge = null; },
      frame(st, dt) {
        const dir = st.target < st.fish ? -1 : 1, go = !!st.m && st.m.at === 'go' && st.fish !== was.fish, now = { style: st.style, go, dir, hidden: st.hidden }, same = was.style === st.style;
        if (st.cue === 'shake' && !charge) charge = add('charge', st.fish, { w: 74, sec: 0, kind: 'ring' }); else if (st.cue !== 'shake' && charge) { drop(charge); charge = null; }
        if (same && go && !was.go) { if (st.style === 'dash') add('dash', st.fish, { w: 62, dx: -dir * 46, flip: dir < 0, sec: 0.32, follow: true, kind: 'fade' }); if (st.style === 'still') add('fake', was.fish, { w: 46, sec: 0.55, kind: 'rise' }); }
        if (same && st.style === 'sway' && was.dir !== dir) add('turn', st.fish, { w: 44, dx: was.dir * 30, flip: was.dir < 0, kind: 'fade' });
        if (same && st.style === 'blink' && was.hidden !== st.hidden) add('swirl', st.hidden ? was.fish : st.fish, { w: 58, kind: 'spin' });
        if (st.changed && P.stages && !P.timed) add('struggle', st.fish, { w: 96, sec: 0.6 });
        was = now; was.fish = st.fish;
        const W = bar.clientWidth, half = P.boxWidth / 2, edge = parseFloat(getComputedStyle($('fish-zone'), '::before').borderLeftWidth) || 0, l = (st.box - half) * W + edge;
        inner.style.left = l + 'px'; inner.style.width = Math.max(0, P.boxWidth * W - edge * 2) + 'px'; top.style.width = W + 'px'; top.style.left = -l + 'px';
        live.forEach(e => { e.t += dt; if (e.sec && e.t >= e.sec) { drop(e); return; } const x = (e.follow ? st.fish : e.x) * W + e.dx; e.n.forEach(n => { n.style.left = x + 'px'; }); });
      }
    };
  }
  let quit = null;
  // params 來自 Fishing.params（一般釣魚：回傳 true／false）或 Fishing.timed（比賽：回傳 0～1 的「在框裡的時間比例」，中途脫困是 null）
  function play(params) {
    return new Promise(resolve => {
      const ov = $('fish-overlay'), bar = $('fish-bar'), mark = $('fish-mark'), tip = $('fish-tip'), dog = $('fish-dog'), P = params, timed = P.timed;
      skin(); ov.classList.remove('hidden');
      const st = Fishing.createState(P), FX = effects(bar, P);
      const input = { x: 0.5, held: false };
      const fish = timed ? FISH[1] : P.fish, known = !timed && FishLog.get(Game.s, fish.id).n > 0, R = RARITY[fish.rarity];
      $('fish-zone').style.width = (P.boxWidth * 100) + '%';
      Art.fill(mark, `[[fish_${fish.id}|${fish.emoji}]]`); mark.className = '';
      Art.fill($('fish-title'), timed ? '🎣 限時拉竿' : '🎣 魚上鉤了！');
      $('fish-rarity').textContent = timed ? '' : '??? · ' + R.name;
      $('fish-rarity').style.color = timed ? '' : R.color;
      $('fish-prog').classList.toggle('thirds', !!P.stages && !timed);
      // 釣魚犬：這種魚會突然移動時才站出來
      const alert = P.guide && (P.stages || [P.swim]).some(k => k === 'dash' || k === 'still'); dog.innerHTML = ''; dog.className = alert ? '' : 'hidden';
      if (alert) { const d = Dogs.owned(Game.s, P.guide); dog.appendChild(DogUI.thumb(P.guide, 52, 0, d && d.shiny)); const b = document.createElement('b'); b.textContent = '汪！'; dog.appendChild(b); }
      // 提示：釣到過的魚才寫出游法；三段搏鬥寫現在第幾段
      let said = '';
      const say = () => {
        const W = SWIM[Fishing.styleOf(st)]; let t;
        if (timed) t = st.on ? `還有 ${Math.ceil(timed - st.time)} 秒　讓魚留在框裡越久越高分` : '按住就開始';
        else if (P.stages) t = `三段搏鬥　第 ${st.stage + 1} 段${known ? '：' + W.name : ''}　還有 ${Math.max(0, Math.ceil(FISHING.TIME_LIMIT - st.time))} 秒`;
        else t = known ? `${W.name}：${W.tip}` : '第一次遇到，看看牠怎麼游';
        if (t !== said) tip.textContent = said = t;
      };
      let barkT = 0; const bark = () => { Sound.play('bark'); dog.classList.add('bark'); clearTimeout(barkT); barkT = setTimeout(() => dog.classList.remove('bark'), SHOW + 340); };
      const move = e => {
        const r = bar.getBoundingClientRect();
        input.x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      };
      const down = e => { input.held = true; st.on = true; move(e); };
      const up = () => { input.held = false; };
      ov.addEventListener('pointermove', move);
      ov.addEventListener('pointerdown', down);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up); window.addEventListener('blur', up);
      let last = performance.now(), ended = false, seenX = null;
      const end = v => {
        if (ended) return; ended = true; quit = null; clearTimeout(barkT); FX.clear(); $('fish-box').classList.remove('lost'); const sp = $('fish-box').querySelector('.fish-lost'); if (sp) sp.remove();
        ov.classList.add('hidden');
        ov.removeEventListener('pointermove', move);
        ov.removeEventListener('pointerdown', down);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up); window.removeEventListener('blur', up);
        resolve(v);
      };
      quit = () => end(timed ? null : false);
      // 真的跑掉了：水花濺起來，再交給後面的失敗演出。取消、限時結束不會走到這裡
      function escape() {
        const u = Art.icon('fish_fx_escape'); if (!u) { end(false); return; }
        FX.clear(); const im = document.createElement('img'); im.src = u; im.alt = ''; im.className = 'fish-lost'; im.style.left = bar.offsetLeft + st.fish * bar.clientWidth + 'px'; im.style.top = bar.offsetTop + bar.offsetHeight + 'px'; $('fish-box').appendChild(im); $('fish-box').classList.add('lost'); Sound.play('splash'); setTimeout(() => end(false), 620);
      }
      function frame(now) {
        if (ended) return;
        const dt = Math.min(0.05, (now - last) / 1000); last = now;
        if (!timed || st.on) Fishing.step(st, dt, input); else st.box = Math.min(1 - P.boxWidth / 2, Math.max(P.boxWidth / 2, input.x));
        if (st.warned && alert) bark();
        if (st.changed && !timed) { tip.classList.remove('pop'); void tip.offsetWidth; tip.classList.add('pop'); Sound.play('splash'); }
        $('fish-zone').style.left = ((st.box - P.boxWidth / 2) * 100) + '%';
        if (!st.hidden) $('fish-zone').classList.toggle('on', !!st.inside);      // 魚消失時判定框不變色，免得洩漏位置
        mark.style.left = (st.fish * 100) + '%';
        const wait1 = !!st.m && st.m.at === 'go' && st.fish === seenX; seenX = st.fish;      // 決定要跳、但還沒動的那一格：畫面先不變，等魚真的動了才一起變
        if (!wait1) mark.classList.toggle('back', st.target < st.fish);      // 魚圖朝右，往左游時翻面
        mark.classList.toggle('shake', st.cue === 'shake'); mark.classList.toggle('gone', st.hidden); if (!wait1) mark.classList.toggle('breath', st.style === 'still' && st.m.at === 'rest');
        $('fish-prog-fill').style.width = Math.max(0, Math.min(1, st.progress)) * 100 + '%';
        say(); FX.frame(st, dt);
        if (st.result === 'lose' && !timed) { escape(); return; }
        if (st.result) end(timed ? st.inTime / timed : st.result === 'win');
        else requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
  }
  return { play, abort: () => { if (quit) quit(); } };
})();
