// 拔河：白天小狗叼著紅白拉繩時陪牠玩。規則（create／hold／step）和畫面分開，方便測試。
// 按住＝拉；小狗要用力前會有提示，這時放開，等牠累了再拉。贏或輸都算陪牠玩，信賴度每天加一次（Dogs.tug）。
const TUG = {
  PULL: 0.17, TIRED: 1.7,                     // 按住時每秒拉過來多少；小狗累的時候幾倍
  DRAG: 0.1,                                  // 沒按時，小狗每秒拖走多少
  JERK: 0.46, EASE: 0.07,                     // 小狗用力時：還按著、已經放開，每秒被拖走多少
  CALM: [1.4, 2.5], WARN: 0.65, HARD: 0.95, REST: 0.9,      // 平靜、提示、用力、累了各幾秒
  TENSE: { calm: 0.1, hard: 1.25, off: 1.1 }, // 繩子每秒變緊、變鬆多少；滿了就滑手
  SLIP: 0.24, STUN: 0.7,                      // 滑手退多少、幾秒不能拉
  MAX: 40                                     // 最久幾秒，到了看繩子在哪一邊
};
const Tug = (() => {
  // ---------- 規則：x 從 -1（小狗贏）到 1（你贏） ----------
  const rnd = (st, [a, b]) => a + st.rnd() * (b - a);
  function create(power = 1, random = Math.random) {
    const st = { x: 0, t: 0, tense: 0, power, rnd: random, on: false, stun: 0, phase: 'ready', left: 0, held: 0, note: '', result: null };
    return st;
  }
  function hold(st, on) { st.on = on; if (on && st.phase === 'ready') { st.phase = 'calm'; st.left = rnd(st, TUG.CALM); } }
  function next(st) {
    if (st.phase === 'calm') { st.phase = 'warn'; st.left = TUG.WARN; st.note = 'warn'; }
    else if (st.phase === 'warn') { st.phase = 'hard'; st.left = TUG.HARD; st.held = 0; st.note = 'hard'; }
    else if (st.phase === 'hard' && st.held < TUG.HARD * 0.4) { st.phase = 'tired'; st.left = TUG.REST; st.note = 'tired'; }      // 放得夠快，小狗會累一下
    else { st.phase = 'calm'; st.left = rnd(st, TUG.CALM); }
  }
  function step(st, dt) {
    if (st.result || st.phase === 'ready') return st;
    st.t += dt; const pull = st.on && !(st.stun > 0), hard = st.phase === 'hard'; if (st.stun > 0) st.stun -= dt;
    if (hard && pull) st.held += dt;
    st.x += dt * (hard ? -(pull ? TUG.JERK : TUG.EASE) * st.power : pull ? TUG.PULL * (st.phase === 'tired' ? TUG.TIRED : 1) / st.power : -TUG.DRAG * st.power);
    st.tense = Math.max(0, st.tense + dt * (pull ? (hard ? TUG.TENSE.hard : TUG.TENSE.calm) : -TUG.TENSE.off));
    if (st.tense >= 1) { st.tense = 0.2; st.stun = TUG.STUN; st.x -= TUG.SLIP; st.note = 'slip'; }
    if ((st.left -= dt) <= 0) next(st);
    if (st.x >= 1) st.result = 'win'; else if (st.x <= -1) st.result = 'lose'; else if (st.t >= TUG.MAX) st.result = st.x >= 0 ? 'win' : 'lose';
    if (st.result) st.x = Math.max(-1, Math.min(1, st.x));
    return st;
  }

  // ---------- 畫面 ----------
  const W = 640, H = 340, FOOT = 306, GAP = 150, RANGE = 104;
  const FIST = [0.33, 0.43];                             // 主角走路那格左右翻過來後，前面那隻手的位置（每套服裝都差不多）
  const ROPE = { a: [0.055, 0.635], b: [0.83, 0.401] };      // 拉繩圖上，小狗咬的地方和手抓的地方
  const SAY = { ready: '按住就能拉，小狗用力時放開', calm: '按住，慢慢拉過來', warn: '牠要用力了，快放開！', hard: '先放開，不要硬拉！', tired: '牠累了，趁現在拉！', slip: '滑手了，等一下再拉' };
  let quit = null;
  const image = src => new Promise(ok => { if (!src) return ok(null); const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });

  async function pictures(id, shiny) {
    const odd = shiny && CONFIG.SHINY_ENABLED;             // 異色犬沒有專屬動作圖，用一般三格圖
    const slow = new Promise(r => setTimeout(r, 4000, null));      // 網路慢就先用一般三格圖開始
    const poses = odd ? null : Art.needPoses('life', id).catch(() => null);
    const ok = await Promise.race([Promise.all([Art.needDog(id), Art.need('core')]), slow]);
    const o = await Promise.race([poses, slow]) || {}, sh = Art.dogReady(id) && Assets.get(Assets.dogSheetName(id, shiny));
    const [stand, strain, rope] = await Promise.all([image(o.alert), image(o.stretch), image(Art.icon('brook_toy'))]);
    return { sheet: ok || sh ? sh : null, stand, strain, rope };
  }

  // 回傳 'win'／'lose'；中途離開是 null
  function play(id) {
    return new Promise(async res => {
      const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) Art.fill(e, text); return e; };
      const $ = x => document.getElementById(x), s = Game.s, d = Dogs.owned(s, id), def = DOG_BY_ID[id], actor = World.dogActors[id];
      const quiet = document.documentElement.classList.contains('quiet') || matchMedia('(prefers-reduced-motion: reduce)').matches;
      const big = actor ? actor.baseH / 1.6675 : 1, power = Math.max(0.92, Math.min(1.1, 0.92 + (big - 0.95) * 0.35));      // 大狗力氣大一點
      let st = create(power), last = 0, raf = 0, done = false, over = false, ended = 0, pic = null, played = null;
      const box = el('div', 'tug'); box.appendChild(el('h2', '', `[[brook_toy|🧸]] 和${def.name}拔河`));
      const view = el('canvas', 'tug-view'); view.width = W; view.height = H; box.appendChild(view);
      const say = el('div', 'tug-say', '小狗正在咬好繩子…'); say.setAttribute('role', 'status'); box.appendChild(say);
      const line = el('div', 'tug-line'); line.append(el('span', '', '繩子'), el('i')); const fill = el('b'); line.lastChild.appendChild(fill); box.appendChild(line);
      const btn = el('button', 'tug-btn', '按住拉'); btn.type = 'button'; btn.disabled = true; box.appendChild(btn);
      const row = el('div', 'tug-row'), again = el('button', 'tug-again hidden', '再玩一次'), leave = el('button', 'ok', '先不玩了'); again.type = leave.type = 'button'; row.append(again, leave); box.appendChild(row);
      $('panel-body').innerHTML = ''; $('panel-body').appendChild(box); $('panel').classList.remove('hidden');
      if (actor) World.dogFace(id, World.actors.hero.root.position.x, World.actors.hero.root.position.z);

      const K = p => ((ART_MANIFEST.poseK || {})[id] || {})[p] || 1, g = view.getContext('2d'), size = 218 * Math.max(0.9, Math.min(1.14, 0.75 + big * 0.25));
      let lean = 0, back = 0;
      function dogFrame() {      // 用力時身體壓低往後拖
        const hard = st.phase === 'hard' && !over, p = hard ? 'strain' : 'stand', im = pic[p];
        if ((over && st.result === 'win') || !im) return pic.sheet && { im: pic.sheet.source, n: pic.sheet.frames, f: over ? (Math.floor(performance.now() / 260) % 2 && !quiet ? 2 : 0) : 1, k: 1 };
        return { im, n: 2, f: 0, k: K(hard ? 'stretch' : 'alert'), pose: hard ? 'stretch' : 'alert' };
      }
      function draw(now) {
        g.clearRect(0, 0, W, H); if (!pic) return;
        pic.playArt.background(g);
        const cx = W / 2 + st.x * RANGE, shake = !quiet && !over && st.phase === 'hard' ? Math.sin(now / 28) * 4 : 0;
        // 地上三條線：中間虛線是起點，繩子中間的小箭頭過了左右哪一條，那邊就贏
        g.lineWidth = 4; [-1, 0, 1].forEach(k => { g.setLineDash(k ? [] : [7, 6]); g.strokeStyle = k > 0 ? '#5f9a45' : k ? '#c9713f' : 'rgba(110,76,36,.4)'; g.beginPath(); g.moveTo(W / 2 + k * RANGE, FOOT + 6); g.lineTo(W / 2 + k * RANGE, FOOT + 28); g.stroke(); }); g.setLineDash([]);
        g.fillStyle = '#6e4c24'; g.beginPath(); g.moveTo(cx, FOOT + 9); g.lineTo(cx - 9, FOOT + 25); g.lineTo(cx + 9, FOOT + 25); g.fill();
        const F = dogFrame(), mouth = [cx - GAP / 2 + shake, FOOT - 100], fist = [cx + GAP / 2, FOOT - 120];
        g.fillStyle = 'rgba(90,60,20,.16)';
        if (F) {
          const fw = F.im.width / F.n, S = size * F.k, m = PlayMouth(id, F.pose, F.im, F.n, F.f), x = Math.max(over ? 6 : -40, mouth[0] - m.x * S), y = FOOT - 0.94 * S; mouth[0] = x + m.x * S; mouth[1] = y + m.y * S;
          g.beginPath(); g.ellipse(x + S * 0.5, FOOT, S * 0.34, 9, 0, 0, 7); g.fill(); g.drawImage(F.im, F.f * fw, 0, fw, F.im.height, x, y, S, S);
          FineryUI.drawAt(g, id, F.pose, F.f, x, y, S);
        }
        const action = pic.playArt.sheet, hs = action || Assets.get(World.actors.hero.sheet || 'hero') || Assets.get('hero'), hh = 262; lean += ((st.on && !over && !(st.stun > 0) ? (action ? 0.055 : 0.13) : 0.02) - lean) * 0.2;
        const fw = hs.source.width / hs.frames, hw = hh * fw / hs.source.height, grip = action ? [1-action.points[2][0]/543, action.points[2][1]/724] : FIST;
        // 保留後仰空間，拉到最右邊時頭髮和披風也不裁切。繩端跟著拳頭移動。
        if (action) fist[0] = Math.min(fist[0], W - (1 - grip[0]) * hw - 15);
        const hx = fist[0] - grip[0] * hw, foot = action ? action.foot : 0.9375;
        g.beginPath(); g.ellipse(hx + hw * 0.52, FOOT, 50, 9, 0, 0, 7); g.fill();
        const px = hx + hw * 0.5, turn = (x, y) => { const X = x - px, Y = y - FOOT, c = Math.cos(lean), n = Math.sin(lean); return [px + X * c - Y * n, FOOT + X * n + Y * c]; }, hand = turn(fist[0], FOOT - (foot - grip[1]) * hh);
        const drop = over && !action && st.result === 'win'; if (pic.rope && !drop) {
          if (over && st.result === 'lose') { hand[0] = mouth[0] + 78; hand[1] = Math.min(FOOT - 18, mouth[1] + 88); }
          else if (over) { mouth[0] = hand[0] - 54; mouth[1] = hand[1] + 100; }
          const s0 = 122, len = Math.hypot(ROPE.b[0] - ROPE.a[0], ROPE.b[1] - ROPE.a[1]) * s0, dx = hand[0] - mouth[0], dy = hand[1] - mouth[1];
          g.save(); g.translate(mouth[0], mouth[1]); g.rotate(Math.atan2(dy, dx)); g.scale(Math.hypot(dx, dy) / len, 1); g.rotate(Math.atan2(ROPE.a[1] - ROPE.b[1], ROPE.b[0] - ROPE.a[0])); g.drawImage(pic.rope, -ROPE.a[0] * s0, -ROPE.a[1] * s0, s0, s0); g.restore();
        }
        g.save(); g.translate(px, FOOT); g.rotate(lean); g.scale(-1, 1); g.drawImage(hs.source, (action ? 2 : over ? 0 : 1) * fw, 0, fw, hs.source.height, -hw * 0.5, -foot * hh, hw, hh); g.restore();
        if (pic.rope && drop) { const z = 118; g.drawImage(pic.rope, hand[0] - z / 2, hand[1] - z / 2 + 6, z, z); }      // 結束後繩子留在贏的那邊
      }
      function mood() {
        const k = st.stun > 0 ? 'slip' : st.phase; if (say.dataset.k !== k && !over) { say.dataset.k = k; Art.fill(say, Assist.toggle?SAY[k].replace('按住','點一下拉，再點放開'):SAY[k]); }
        box.dataset.phase = over ? 'over' : k; fill.style.width = Math.min(1, st.tense) * 100 + '%'; fill.classList.toggle('hot', st.tense > 0.6);
      }
      function finish() {
        over = true; ended = performance.now(); release(); played = st.result; const win = st.result === 'win', msg = Dogs.tug(s, id); Game.save(); UI.refresh(s);
        say.dataset.k = 'over'; Art.fill(say, `${win ? '你贏了！' + def.name + '還想再來一次' : def.name + '贏了！叼著繩子好得意'}\n${msg}`);
        Sound.play(win ? 'win' : 'bark', id); if (win) setTimeout(() => Sound.play('bark', id, 'play'), 650); World.dogEmote(id, 'fx_happy');
        btn.classList.add('gone'); again.classList.remove('hidden'); Art.fill(leave, '結束');
      }
      function frame(now) {
        if (done) return; if(document.hidden){last=now;raf=requestAnimationFrame(frame);return}
        const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
        if (!over) {
          step(st, dt); const n = st.note; st.note = '';
          if (n === 'warn') Sound.play('bark', id, 'play'); else if (n === 'hard') Sound.play('rustle'); else if (n === 'tired') Sound.play('pick', 6); else if (n === 'slip') Sound.play('bug');
          if (st.result) finish();
        }
        mood(); draw(now); raf = requestAnimationFrame(frame);
      }
      const press = e => { if (over || btn.disabled || e.button) return; if (e.cancelable) e.preventDefault(); if(Assist.toggle&&st.on)return release(); hold(st, true); btn.classList.add('on'); };
      const release = e => { if(Assist.toggle&&e?.type==='pointerup')return; hold(st, false); btn.classList.remove('on'); };
      const key = e => {
        if (e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); if (e.type === 'keydown') end(); return; }
        if (!['Space', 'Enter', 'KeyE'].includes(e.code)) return;
        if (over || document.activeElement === leave) return;      // 結束後讓按鈕照常用鍵盤按
        e.preventDefault(); e.stopPropagation(); if (e.type === 'keydown') { if (!e.repeat) press(e); } else release();
      };
      const stop = e => e.preventDefault();      // 手機長按不要跳出選單
      function end() {
        if (done) return; done = true; quit = null; cancelAnimationFrame(raf);
        ['pointerup', 'pointercancel', 'blur'].forEach(k => window.removeEventListener(k, release)); ['keydown', 'keyup'].forEach(k => window.removeEventListener(k, key, true));
        $('panel').classList.add('hidden'); $('panel-body').innerHTML = ''; res(played);
      }
      const early = () => over && performance.now() - ended < 500;      // 剛結束時手指可能還按著，放開不算按到按鈕
      quit = end; leave.onclick = () => { if (!early()) end(); };
      again.onclick = () => { if (early()) return; st = create(power); over = false; say.dataset.k = ''; btn.classList.remove('gone'); again.classList.add('hidden'); Art.fill(leave, '先不玩了'); };
      [btn, view].forEach(n => { n.addEventListener('pointerdown', press); n.addEventListener('contextmenu', stop); });
      ['pointerup', 'pointercancel', 'blur'].forEach(k => window.addEventListener(k, release)); ['keydown', 'keyup'].forEach(k => window.addEventListener(k, key, true));
      const [dog, playArt] = await Promise.all([pictures(id, d.shiny).catch(e => { console.warn(e); return {}; }), PlayArt.load()]); pic = { ...dog, playArt }; if (done) return;
      btn.disabled = false; last = performance.now(); raf = requestAnimationFrame(frame);
    });
  }
  return { create, hold, step, play, abort: () => { if (quit) quit(); } };
})();
