// 巡山的小動作：選了做法之後，成不成功由玩家的手決定。規則（create／step／press／release）和畫面分開，方便測試。
// 三種：time 看準時機點、mash 快速連點、hold 按住再放開。每個事件用哪一種寫在 patrol.js 的 TRIP_ACT。
const ACT = {
  NAME: { time: '看準時機', mash: '快速連點', hold: '按住再放開' },
  HINT: { time: '跑進菱形框的時候，點一下！', mash: '連點或持續按住，填滿木條！', hold: '按住往前走，停在綠色範圍時放開' },
  BTN: { time: '點！', mash: '連點或按住', hold: '按住' },
  LEVEL: [[0.8, '容易'], [0.6, '普通'], [0.42, '有點難'], [0, '很難']],     // 按鈕上的難度字
  NEED: { time: { safe: 2, bold: 3, dog: 2 }, hold: { safe: 1, bold: 2, dog: 1 } },      // 要成功幾次
  MISS: 1,                                    // 可以失手幾次（連點沒有）
  // p＝這個做法的把握（0～1，隊伍巡山能力、小狗專長都會提高）：把握越高，綠色範圍越大、跑得越慢、要點的次數越少
  time: { W: [0.10, 0.24], SPEED: [1.65, -0.75], FASTER: 1.08 },      // 範圍寬度＝W0+W1×p；速度＝S0+S1×p（每秒幾條長度）
  hold: { W: [0.06, 0.22], SEC: 1.7, CURVE: 1.5, FROM: 0.5, TO: 0.94 },      // 按住幾秒會衝過頭；綠色範圍出現在哪一段
  mash: { TAPS: [22, -14], SEC: 4, DRAIN: 0.04 }                     // 幾秒內要點幾下；沒點的時候每秒退多少
};
const ActGame = (() => {
  const level = p => ACT.LEVEL.find(l => p >= l[0])[1];
  // ---------- 規則 ----------
  function create(kind, p, key = 'safe', rnd = Math.random) {
    const st = { kind, p, rnd, x: 0, t: 0, need: 1, hit: 0, miss: ACT.MISS, wait: 0, result: null, note: '' };
    if (kind === 'mash') { st.gain = 1 / Math.round(ACT.mash.TAPS[0] + ACT.mash.TAPS[1] * p); st.miss = 0; st.on = false; }
    else { const C = ACT[kind]; st.need = ACT.NEED[kind][key]; st.w = C.W[0] + C.W[1] * p; st.dir = 1; if (kind === 'time') st.v = C.SPEED[0] + C.SPEED[1] * p; zone(st); }
    return st;
  }
  function zone(st) {
    if (st.kind === 'hold') { const H = ACT.hold; st.z = H.FROM + st.rnd() * (H.TO - H.FROM - st.w); return; }
    let far = -1; for (let i = 0; i < 6; i++) { const z = 0.04 + st.rnd() * (0.92 - st.w), d = Math.min(0.3, Math.abs(z + st.w / 2 - st.x) - st.w / 2); if (d > far) { far = d; st.z = z; } }      // 試幾個位置，挑離腳下夠遠的，不會一出現就在腳下
    if (far < 0) st.z = st.x < 0.5 ? 0.96 - st.w : 0.04;
  }
  const inside = st => st.x >= st.z - 0.008 && st.x <= st.z + st.w + 0.008;
  function judge(st) {
    if (inside(st)) { st.hit++; st.note = 'hit'; if (st.hit >= st.need) { st.result = 'win'; return; } if (st.kind === 'time') st.v *= ACT.time.FASTER; }
    else { st.note = 'miss'; if (--st.miss < 0) { st.result = 'lose'; return; } }
    st.wait = 0.32; if (st.kind === 'hold') { st.down = false; st.held = false; st.t = st.x = 0; } zone(st);
  }
  function press(st) {
    st.down = true;
    if (st.result || st.wait > 0) return;
    if (st.kind === 'time') judge(st);
    else if (st.kind === 'mash') { st.on = true; st.x = Math.min(1, st.x + st.gain); st.note = 'tap'; if (st.x >= 1 - 1e-9) st.result = 'win'; }
    else { st.held = true; st.t = st.x = 0; }
  }
  function release(st) {
    st.down = false;
    if (st.result || st.kind !== 'hold' || !st.held) return;
    if (st.x < 0.08) { st.held = false; st.t = st.x = 0; return; }      // 不小心碰一下不算
    judge(st);
  }
  function step(st, dt) {
    if (st.result) return st;
    if (st.wait > 0) { st.wait -= dt; if (st.wait <= 0 && st.kind === 'hold' && st.down) press(st); return st; }      // 等待時就先按住了：時間一到直接開始
    if (st.kind === 'time') { st.x += st.dir * st.v * dt; if (st.x > 1) { st.x = 2 - st.x; st.dir = -1; } if (st.x < 0) { st.x = -st.x; st.dir = 1; } }
    else if (st.kind === 'mash') { if (st.on) { st.t += dt; st.x = Math.max(0, st.x - ACT.mash.DRAIN * dt); if (st.t >= ACT.mash.SEC) st.result = 'lose'; } }
    else if (st.held) { st.t += dt; st.x = Math.pow(st.t / ACT.hold.SEC, ACT.hold.CURVE); if (st.x >= 1) { st.x = 1; judge(st); } }
    return st;
  }

  // ---------- 畫面：放在巡山日誌的選項區。o：{ kind, p, key, dog }；回傳 true／false，中途脫困是 null ----------
  let quit = null;
  function play(box, o) {
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) Art.fill(e, text); return e; };
    const st = create(o.kind, o.p, o.key), root = el('div', 'act ' + o.kind), ov = document.getElementById('log-overlay');
    const top = el('div', 'act-top'), dots = el('span', 'act-dots'); top.append(el('b', '', ACT.NAME[o.kind]), dots); root.append(top, el('div', 'act-hint', ACT.HINT[o.kind]));
    const bar = el('div', 'act-bar'), fill = el('i', 'act-fill'), green = el('i', 'act-zone'), mark = el('span', 'act-mark'), btn = el('button', 'act-btn', ACT.BTN[o.kind]); btn.type = 'button';
    const D = o.dog ? Moments.dogNode(o.dog, o.kind === 'mash' ? 'dig' : 'run') : null; if (D) mark.appendChild(D.node); else Art.fill(mark,'🐾');
    bar.append(fill, green, mark); root.append(bar, btn); box.innerHTML = ''; box.appendChild(root);
    if (o.kind === 'mash') green.remove(); else fill.remove();
    const paint = () => {
      mark.style.left = st.x * 100 + '%'; mark.classList.toggle('back', st.kind === 'time' && st.dir < 0);
      if (st.kind === 'mash') { fill.style.width = st.x * 100 + '%'; const s = Math.max(0, ACT.mash.SEC - st.t); dots.textContent = st.on ? s.toFixed(1) + ' 秒' : '點了就開始'; return; }
      green.textContent='◆';
      btn.textContent=inside(st)?(st.kind==='hold'?'◆ 放開':'◆ 點！'):ACT.BTN[st.kind];
      green.style.left = st.z * 100 + '%'; green.style.width = st.w * 100 + '%';
      dots.textContent = '●'.repeat(st.hit) + '○'.repeat(st.need - st.hit) + (st.miss ? '　可以失手 1 次' : '　不能再失手了');
    };
    const flash = (c, t) => { root.classList.remove('hit', 'miss', 'tap'); void root.offsetWidth; root.classList.add(c); if (t) { const n = el('div', 'act-pop ' + c, t); bar.appendChild(n); setTimeout(() => n.remove(), 600); } };
    const noted = () => {
      if (!st.note) return; const n = st.note; st.note = '';
      if (n === 'tap') { flash('tap'); Sound.play('pick', Math.round(st.x * 10)); }
      else if (n === 'hit') { flash('hit', '讚！'); Sound.play('pick', st.hit * 3); }
      else { flash('miss', st.kind === 'hold' && st.x >= 1 ? '衝過頭了' : '差一點！'); Sound.play('bug'); }
    };
    return new Promise(res => {
      let last = performance.now(), raf = 0, ended = false;
      let repeatAt=0;const down = e => { if (e.button) return; e.preventDefault(); repeatAt=performance.now()+180; press(st); btn.classList.add('on'); noted(); };
      const up = () => { btn.classList.remove('on'); release(st); noted(); };
      const key = e => { if (!['Space', 'Enter', 'KeyE'].includes(e.code)) return; e.preventDefault(); e.stopPropagation(); if (e.type === 'keydown') { if (!e.repeat) down(e); } else up(); };
      const end = v => {
        if (ended) return; ended = true; quit = null; cancelAnimationFrame(raf); if (D) D.stop();
        ov.removeEventListener('pointerdown', down); ['pointerup', 'pointercancel', 'blur'].forEach(k => window.removeEventListener(k, up)); ['keydown', 'keyup'].forEach(k => window.removeEventListener(k, key, true));
        box.innerHTML = ''; res(v);
      };
      quit = () => end(null);
      ov.addEventListener('pointerdown', down); ['pointerup', 'pointercancel', 'blur'].forEach(k => window.addEventListener(k, up)); ['keydown', 'keyup'].forEach(k => window.addEventListener(k, key, true));
      const frame = now => {
        if(document.hidden){last=now;raf=requestAnimationFrame(frame);return}
        const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
        if(st.kind==='mash'&&btn.classList.contains('on')&&now>=repeatAt){press(st);repeatAt=now+145}
        step(st, dt); noted(); paint();
        if (st.result) { root.classList.add(st.result); const win = st.result === 'win'; if (st.kind === 'mash') flash(win ? 'hit' : 'miss', win ? '讚！' : '時間到'); setTimeout(() => end(win), 480); return; }
        raf = requestAnimationFrame(frame);
      };
      paint(); st.wait = o.kind === 'time' ? 0.45 : 0; raf = requestAnimationFrame(frame);
    });
  }
  return { create, step, press, release, inside, level, play, abort: () => { if (quit) quit(); } };
})();
