// 小狗大賽的四個小遊戲（每個約 20 秒）：回傳表現 0～1，計分在 contest.js。規則（create／step／tap）和畫面分開，方便測試。
// farm 抓蟲、fish 限時拉竿（沿用 minigame.js 的釣魚畫面）、patrol 障礙跑、trust 口令記憶
const CGAME = {
  SEC: 20,
  INFO: {
    farm:   { name: '抓蟲', how: '點冒出來的蟲；點到作物會扣分' },
    fish:   { name: '限時拉竿', how: '左右移動木框，讓魚留在框裡越久越高分' },
    patrol: { name: '障礙跑', how: '小狗自己跑，點一下跳過木頭和石頭' },
    trust:  { name: '口令記憶', how: '記住小狗做的動作，照順序點回來' }
  },
  farm: { CELLS: 8, BUGS: 17, CROPS: 7, STAY: [1.3, 0.85], FULL: 17 },      // 冒出幾隻蟲、幾株作物；停留幾秒（開頭→結尾）；淨抓到幾隻算滿分
  fish: { BOX: 0.28, STAGES: ['calm', 'sway', 'dash'], RARITY: 1, ZERO: 0.15, FULL: 0.8 },      // 在框裡的時間比例：ZERO 以下 0 分，FULL 以上滿分
  patrol: { V: [0.55, 0.75], GAP: [1.15, 1.75], TIGHT: 0.8, JUMP: 0.72, NEED: 0.34, REACH: 0.075, DOG: 0.18, BUFFER: 0.14 },      // 速度（每秒幾個畫面寬）、障礙間隔秒數（結尾 ×TIGHT）、跳多久、跳多高才過得去、碰撞半寬、小狗位置、落地前多早按也算
  trust: { ROUNDS: [3, 4, 5], SHOW: 0.75, BLANK: 0.2, REST: 0.9, CMD: [['lie', '趴下'], ['roll', '打滾'], ['look', '歪頭'], ['belly', '翻肚子']] }
};
const ContestGame = (() => {
  const clamp = v => Math.max(0, Math.min(1, v)), mix = (a, k) => a[0] + (a[1] - a[0]) * k;
  // ---------- 規則 ----------
  function create(kind, rnd = Math.random) {
    const st = { kind, rnd, t: 0, over: false, note: [] };
    if (kind === 'farm') {
      const C = CGAME.farm, n = C.BUGS + C.CROPS, L = Array.from({ length: n }, (_, i) => i < C.BUGS ? 'bug' : 'crop');
      for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; }
      const last = CGAME.SEC - 0.7 - C.STAY[1]; let prev = -1; const free = Array(C.CELLS).fill(0);
      st.pops = L.map((what, i) => {
        const at = 0.7 + (last - 0.7) * i / (n - 1), stay = mix(C.STAY, i / (n - 1)), ok = free.map((f, c) => f <= at && c !== prev ? c : -1).filter(c => c >= 0), cell = ok[Math.floor(rnd() * ok.length)];
        free[cell] = at + stay + 0.25; prev = cell; return { at, stay, what, cell, state: 'wait' };
      });
      st.hit = st.wrong = 0;
    } else if (kind === 'patrol') {
      const C = CGAME.patrol; st.obs = []; let t = 1.9;
      while (t < CGAME.SEC - 0.7) { st.obs.push({ at: t, what: rnd() < 0.5 ? 'wood' : 'rock', state: 'wait' }); t += mix(C.GAP, rnd()) * mix([1, C.TIGHT], t / CGAME.SEC); }
      st.j = -1; st.h = 0; st.want = 0; st.clear = 0;
    } else {
      const C = CGAME.trust; st.seqs = C.ROUNDS.map(n => { const s = []; while (s.length < n) { const k = Math.floor(rnd() * C.CMD.length); if (s[s.length - 1] !== k) s.push(k); } return s; });
      st.round = 0; st.phase = 'show'; st.p = -C.REST; st.pos = 0; st.right = 0;
    }
    return st;
  }
  // 障礙現在離小狗多遠（畫面寬為 1）
  const speed = t => mix(CGAME.patrol.V, clamp(t / CGAME.SEC)), gapTo = (st, o) => (o.at - st.t) * speed((o.at + st.t) / 2);
  function step(st, dt) {
    if (st.over) return st; st.t += dt;
    if (st.kind === 'farm') {
      for (const p of st.pops) { if (p.state === 'wait' && st.t >= p.at) p.state = 'up'; else if (p.state === 'up' && st.t >= p.at + p.stay) p.state = p.what === 'bug' ? 'gone' : 'safe'; }
    } else if (st.kind === 'patrol') {
      const C = CGAME.patrol;
      if (st.j >= 0) { st.j += dt; if (st.j >= C.JUMP) st.j = -1; }
      if (st.want > 0) { if (st.j < 0) { st.j = 0; st.want = 0; st.note.push('jump'); } else st.want -= dt; }
      const u = st.j < 0 ? 0 : st.j / C.JUMP; st.h = 4 * u * (1 - u);
      for (const o of st.obs) {
        if (o.state !== 'wait') continue; const d = gapTo(st, o);
        if (d < -C.REACH) { o.state = 'clear'; st.clear++; st.note.push('clear'); } else if (d <= C.REACH && st.h < C.NEED) { o.state = 'hit'; st.note.push('hit'); }
      }
    } else {
      const C = CGAME.trust; st.p += dt;
      if (st.phase === 'show' && st.p >= st.seqs[st.round].length * (C.SHOW + C.BLANK)) { st.phase = 'input'; st.pos = 0; st.note.push('turn'); }
      if (st.phase === 'rest' && st.p >= C.REST) { if (++st.round >= st.seqs.length) { st.over = true; st.round--; } else { st.phase = 'show'; st.p = -0.3; } }
      return st;
    }
    if (st.t >= CGAME.SEC) st.over = true;
    return st;
  }
  // 口令記憶：小狗現在正在做第幾個動作（-1＝沒有）
  function showing(st) { const C = CGAME.trust, w = C.SHOW + C.BLANK, i = Math.floor(st.p / w); return st.phase !== 'show' || st.p < 0 || i >= st.seqs[st.round].length || st.p - i * w > C.SHOW ? -1 : st.seqs[st.round][i]; }
  // 玩家的動作：farm 傳格子編號、patrol 不用傳、trust 傳口令編號
  function tap(st, k) {
    if (st.over) return;
    if (st.kind === 'farm') { const p = st.pops.find(p => p.cell === k && p.state === 'up'); if (!p) return; if (p.what === 'bug') { p.state = 'hit'; st.hit++; st.note.push('hit'); } else { p.state = 'wrong'; st.wrong++; st.note.push('wrong'); } st.last = k; }
    else if (st.kind === 'patrol') st.want = CGAME.patrol.BUFFER;
    else if (st.phase === 'input') {
      const s = st.seqs[st.round]; if (s[st.pos] === k) { st.right++; st.pos++; st.note.push('right'); if (st.pos >= s.length) { st.phase = 'rest'; st.p = 0; st.note.push('round'); } }
      else { st.phase = 'rest'; st.p = 0; st.note.push('wrong'); }      // 這一輪到此為止，直接進下一輪
    }
  }
  // 表現 0～1
  function perf(st) {
    if (st.kind === 'farm') return clamp((st.hit - st.wrong) / CGAME.farm.FULL);
    if (st.kind === 'patrol') return clamp(st.clear / st.obs.length);
    return clamp(st.right / CGAME.trust.ROUNDS.reduce((a, b) => a + b, 0));
  }
  const fishPerf = r => clamp((r - CGAME.fish.ZERO) / (CGAME.fish.FULL - CGAME.fish.ZERO));

  // ---------- 畫面：放在 #panel ----------
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) Art.fill(e, text); return e; };
  const pic = (code, cls) => { const u = Art.icon(code); if (!u) return null; const im = el('img', cls); im.src = u; im.alt = ''; im.draggable = false; return im; };
  const bg = (node, code) => { const u = Art.icon(code); if (u) { node.style.backgroundImage = `url("${u}")`; node.classList.add('art'); } return !!u; };
  let quit = null;
  async function play(kind, dog, practice) {
    // 圖平常在背景就載好了；還沒好就等一下，太久就先用替代樣式開始
    { let gone = false; quit = () => { gone = true; }; await Promise.race([Art.need('ct'), new Promise(r => setTimeout(r, 2500))]); quit = null; if (gone) return null; }
    if (kind === 'fish') {
      const C = CGAME.fish; $('panel').classList.add('hidden');
      const r = await FishGame.play(Fishing.timed(CGAME.SEC, C.BOX, C.STAGES, C.RARITY, Fishing.guide({ party: [dog] })));
      return r === null ? null : fishPerf(r);
    }
    const st = create(kind), I = CGAME.INFO[kind], root = el('div', 'v-box wide cg cg-' + kind), top = el('div', 'cg-top'), num = el('span', 'cg-num'); top.append(el('b', '', (practice ? '練習・' : '') + I.name), num);
    const clock = el('div', 'cg-clock'), fill = el('i'); clock.appendChild(fill); root.append(top, clock); if (kind === 'trust') clock.classList.add('hidden');
    const stops = [], V = { farm: farmView, patrol: patrolView, trust: trustView }[kind](st, root, dog, stops);
    const foot = el('div', 'cg-foot'); foot.appendChild(el('div', 'sub cg-how', I.how)); root.appendChild(foot);
    if (practice) { const b = el('button', 'cg-quit', '結束練習'); b.type = 'button'; b.onclick = () => quit && quit(); foot.appendChild(b); }
    $('panel-body').innerHTML = ''; $('panel-body').appendChild(root); $('panel').classList.remove('hidden'); $('panel-box').scrollTop = 0;
    return new Promise(res => {
      let last = performance.now(), raf = 0, ended = false;
      const key = e => { if (e.repeat) return; if (V.key && V.key(e)) { e.preventDefault(); e.stopPropagation(); } };
      const end = v => { if (ended) return; ended = true; quit = null; cancelAnimationFrame(raf); stops.forEach(f => f()); window.removeEventListener('keydown', key, true); res(v); };
      quit = () => end(null);
      window.addEventListener('keydown', key, true);
      const frame = now => {
        if(document.hidden){last=now;raf=requestAnimationFrame(frame);return}
        const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
        step(st, dt); V.paint(num); fill.style.width = (1 - Math.min(1, st.t / CGAME.SEC)) * 100 + '%'; st.note.length = 0;
        if (st.over) { root.classList.add('over'); setTimeout(() => end(perf(st)), 600); return; }
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    });
  }
  const pop = (box, text, bad) => { const n = el('span', 'cg-pop' + (bad ? ' bad' : ''), text); box.appendChild(n); setTimeout(() => n.remove(), 600); };
  // 失誤：紅叉配原本的文字，不擋點擊
  const miss = box => { const n = pic('ui_judge_miss', 'cg-miss'); if (n) { box.appendChild(n); setTimeout(() => n.remove(), 520); } };
  const redo = (e, c) => { e.classList.remove(c); void e.offsetWidth; e.classList.add(c); };

  function farmView(st, root) {
    const grid = el('div', 'cg-grid'), cells = Array.from({ length: CGAME.farm.CELLS }, (_, i) => {
      const b = el('button', 'cg-cell'); b.type = 'button'; b.appendChild(el('span', 'cg-thing'));
      b.addEventListener('pointerdown', e => { e.preventDefault(); const n = st.note.length; tap(st, i); if (st.note.length > n) { const good = st.note[st.note.length - 1] === 'hit'; pop(b, good ? '+1' : '−1', !good); if (!good) miss(b); Sound.play(good ? 'pick' : 'error', st.hit % 10); } });
      grid.appendChild(b); return { b, thing: b.firstChild, code: '' };
    });
    bg(grid, 'contest_farm_bg'); root.appendChild(grid);
    return { paint(num) {
      num.textContent = `抓到 ${st.hit} 隻` + (st.wrong ? `　點錯 ${st.wrong}` : '');
      cells.forEach((c, i) => {
        const k = st.pops.findIndex(p => p.cell === i && p.state === 'up'), p = st.pops[k], code = !p ? '' : p.what === 'bug' ? '[[contest_bug|🐛]]' : '[[contest_seedling|🌱]]';
        if (code !== c.code) { c.code = code; c.b.dataset.what = p ? p.what : ''; if (code) { Art.fill(c.thing, code); redo(c.thing, 'up'); } else c.thing.classList.remove('up'); }
      });
    } };
  }

  // 跑道背景：同一張圖交替水平鏡像接成一長條，所以左右接縫一定對得上。地面和障礙物同速，遠景慢一些。回傳 (跑了幾個畫面寬) => 更新
  function scenery(sc) {
    const u = Art.icon('contest_patrol_bg'); if (!u) return d => sc.style.setProperty('--x', -d * 100 + '%');
    sc.classList.add('art'); const L = [['far', 0.35], ['near', 1]].map(([k, v]) => { const n = el('div', 'cg-layer ' + k), s = el('div', 'cg-strip'); n.appendChild(s); sc.prepend(n); return { s, v }; }); let w = 0, h = 0, W = 0;
    const lay = () => {
      w = sc.clientWidth; h = sc.clientHeight; W = Math.round(h * 3); const n = Math.ceil(w / W) + 3;
      L.forEach(({ s }) => { s.innerHTML = ''; s.style.height = h + 'px'; for (let i = 0; i < n; i++) { const t = el('i'); t.style.cssText = `left:${i * W}px;width:${W + 1}px;background-image:url("${u}")` + (i % 2 ? ';transform:scaleX(-1)' : ''); s.appendChild(t); } });
    };
    return d => { if (sc.clientWidth !== w || sc.clientHeight !== h) lay(); if (W) L.forEach(({ s, v }) => { s.style.transform = `translateX(${-((d * w * v) % (W * 2))}px)`; }); };
  }

  function patrolView(st, root, dog, stops) {
    const sc = el('div', 'cg-run'), D = Moments.dogNode(dog, 'run'), who = el('div', 'cg-dog'); who.appendChild(D.node); stops.push(D.stop); sc.appendChild(who); who.style.left = CGAME.patrol.DOG * 100 + '%'; const ground = scenery(sc);
    const obs = st.obs.map(o => { const e = el('span', 'cg-ob ' + o.what, o.what === 'wood' ? '[[contest_log|🪵]]' : '[[contest_rock|🪨]]'); sc.appendChild(e); return e; }), btn = el('button', 'act-btn cg-jump', '跳！'); btn.type = 'button';
    const go = e => { if (e.target.closest && e.target.closest('.cg-quit')) return; e.preventDefault(); tap(st); };
    root.append(sc, btn); root.addEventListener('pointerdown', go);
    return { key(e) { if (!['Space', 'Enter', 'KeyE', 'ArrowUp', 'KeyW'].includes(e.code)) return false; tap(st); return true; }, paint(num) {
      num.textContent = `跳過 ${st.clear} / ${st.obs.length}`;
      who.style.transform = `translateY(${-st.h * 78}%)`; ground(st.t * speed(st.t / 2));
      st.obs.forEach((o, i) => { const x = CGAME.patrol.DOG + gapTo(st, o), on = x > -0.15 && x < 1.15; obs[i].style.display = on ? '' : 'none'; if (on) obs[i].style.left = x * 100 + '%'; obs[i].classList.toggle('hit', o.state === 'hit'); });
      st.note.forEach(n => { if (n === 'jump') Sound.play('pick', 3); if (n === 'clear') pop(who, '讚！'); if (n === 'hit') { redo(who, 'bump'); pop(who, '絆到了', true); miss(who); Sound.play('bug'); } });
    } };
  }

  function trustView(st, root, dog, stops) {
    const C = CGAME.trust, sc = el('div', 'cg-stage'), D = ['sit', ...C.CMD.map(c => c[0])].map(p => { const d = Moments.dogNode(dog, p); stops.push(d.stop); sc.appendChild(d.node); return d.node; }), say = el('div', 'cg-say'), dots = el('div', 'cg-dots'); sc.appendChild(say); bg(sc, 'contest_trust_bg');
    const row = el('div', 'cg-cmds'), btns = C.CMD.map((c, i) => { const b = el('button'); b.type = 'button'; const im = pic('contest_cmd_' + c[0], 'cg-cmd'); if (im) b.appendChild(im); b.appendChild(el('span', '', c[1])); b.addEventListener('pointerdown', e => { e.preventDefault(); press(i); }); row.appendChild(b); return b; }); root.append(sc, dots, row);
    let hold = 0, mine = -1; const press = i => { if (st.phase !== 'input' || st.over) return; tap(st, i); mine = i; hold = 0.4; };
    let lastShow = -1, lastT = 0;
    return { key(e) { const i = ['Digit1', 'Digit2', 'Digit3', 'Digit4'].indexOf(e.code); if (i < 0) return false; press(i); return true; }, paint(num) {
      const dt = st.t - lastT; lastT = st.t; hold -= dt;
      const now = showing(st), k = now >= 0 ? now : hold > 0 ? mine : -1, seq = st.seqs[st.round];
      D.forEach((n, i) => { n.style.visibility = i === k + 1 ? 'visible' : 'hidden'; });
      if (now >= 0 && now !== lastShow) Sound.play('pick', now * 2); lastShow = now;
      num.textContent = `第 ${st.round + 1} / ${st.seqs.length} 輪`;
      const t = now >= 0 ? C.CMD[now][1] + '！' : st.phase === 'input' ? '換你了' : st.phase === 'rest' ? (st.pos >= seq.length ? '全對！' : '記錯了，沒關係') : '看好囉…'; if (say.textContent !== t) say.textContent = t;
      dots.textContent = '●'.repeat(st.phase === 'show' ? 0 : st.pos) + '○'.repeat(seq.length - (st.phase === 'show' ? 0 : st.pos));
      btns.forEach(b => { b.disabled = st.phase !== 'input'; });
      st.note.forEach(n => { if (n === 'right') Sound.play('pick', st.right % 10); if (n === 'round') Sound.play('sparkle'); if (n === 'wrong') Sound.play('error'); });
    } };
  }
  return { create, step, tap, perf, fishPerf, showing, speed, gapTo, play, abort: () => { if (quit) quit(); } };
})();
