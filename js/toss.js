// 丟球：白天按住蓄力、放開把球丟出去，小狗追出去咬回來，一場三球。規則（create／press／release／step）和畫面分開，方便測試。
// 力道停在綠色區，小狗會跳起來在空中接住；不到就落地去撿，太大力會掉進草叢，要找一下。三種都算陪牠玩，信賴度一樣（Dogs.toss）。
const TOSS = {
  BALLS: 3, CHARGE: 1.25,                     // 一場幾球；力道從空到滿幾秒（滿了會往回走，再放開也行）
  ZONE: 0.17, FROM: [0.52, 0.76],             // 綠色區多寬、起點範圍（每球換位置）
  NEAR: 4, FAR: 28,                           // 最小力、最大力各丟幾公尺
  AIR: [0.9, 0.05], TOP: [0.9, 2.4], HAND: 2.1, CATCH: 2.2,      // 飛多久＝AIR0＋距離×AIR1；弧線多高；手、空中接球的高度（公尺）
  WAIT: 2.5, HOME: 2.2,                       // 小狗在哪裡等、把球送回哪裡
  RUN: 9, BACK: 7.5, DELAY: 0.25,             // 追球、回來每秒幾公尺；丟出去後多久起跑
  ROLL: 1.4, SEEK: 1.5, PICK: 0.45, GIVE: 0.7 // 落地滾多遠；草叢裡找、撿起來、交還各幾秒
};
const Toss = (() => {
  // ---------- 規則：x 是離主角幾公尺，y 是離地幾公尺 ----------
  function create(random = Math.random) { const st = { rnd: random, n: 0, caught: 0, best: 0, phase: '', t: 0, power: 0, note: '', done: false, dog: { x: TOSS.WAIT, y: 0 }, ball: null }; aim(st); return st; }
  const go = (st, phase, note = '') => { st.phase = phase; st.t = 0; st.note = note; };
  function aim(st) { st.zone = TOSS.FROM[0] + st.rnd() * (TOSS.FROM[1] - TOSS.FROM[0]); st.power = 0; st.ball = null; go(st, 'aim'); }
  function press(st) { if (st.phase === 'aim' && !st.done) go(st, 'charge'); }
  function cancel(st) { if (st.phase === 'charge') { st.power = 0; go(st, 'aim'); } }
  function release(st) {
    if (st.phase !== 'charge') return; const p = st.power;
    st.kind = p < st.zone ? 'short' : p <= st.zone + TOSS.ZONE ? 'catch' : 'over';
    st.dist = TOSS.NEAR + (TOSS.FAR - TOSS.NEAR) * p; st.air = TOSS.AIR[0] + TOSS.AIR[1] * st.dist; st.top = TOSS.TOP[0] + TOSS.TOP[1] * p;
    st.ball = { x: 0, y: TOSS.HAND }; go(st, 'fly', 'throw');
  }
  const at = (st, k) => ({ x: st.dist * k, y: TOSS.HAND * (1 - k) + st.top * 4 * k * (1 - k) });
  // 空中接球的時間點：球往下掉到嘴巴的高度（弧線比這還低就在最高點附近接）
  function meet(st) { for (let k = 0.5; k < 1; k += 0.01) if (at(st, k).y <= TOSS.CATCH) return k; return 1; }
  function step(st, dt) {
    if (st.done) return st; st.t += dt; const T = st.t, d = st.dog;
    if (st.phase === 'charge') { const k = T / TOSS.CHARGE % 2; st.power = k > 1 ? 2 - k : k; }
    else if (st.phase === 'fly') {
      if (st.kind === 'catch') {
        const m = meet(st), end = m * st.air, k = Math.min(1, T / end), run = Math.max(0, (T - TOSS.DELAY) / (end - TOSS.DELAY)); Object.assign(st.ball, at(st, Math.min(m, T / st.air)));
        d.x = TOSS.WAIT + (st.dist * m - TOSS.WAIT) * Math.min(1, run); d.y = Math.max(0, 1 - (1 - k) * end / 0.42) * 1.1;      // 最後 0.42 秒跳起來
        if (k >= 1) { st.caught++; go(st, 'land', 'catch'); }
      } else {
        const k = Math.min(1, T / st.air), r = Math.max(0, Math.min(1, (T - st.air) / 0.8)); Object.assign(st.ball, at(st, k));
        if (r > 0) { st.ball.x = st.dist + TOSS.ROLL * (1 - (1 - r) ** 2); st.ball.y = Math.abs(Math.sin(r * Math.PI * 2)) * 0.5 * (1 - r); if (!st.hit) { st.hit = true; st.note = st.kind === 'over' ? 'grass' : 'bounce'; } }
        const goal = st.dist + TOSS.ROLL - 0.5; if (T > TOSS.DELAY) d.x = d.x < goal ? Math.min(goal, d.x + TOSS.RUN * dt) : Math.max(goal, d.x - TOSS.RUN * dt);
        if (r >= 1 && d.x === goal) { st.hit = false; go(st, st.kind === 'over' ? 'seek' : 'pick', st.kind === 'over' ? 'seek' : ''); }
      }
    }
    else if (st.phase === 'land') { d.y = Math.max(0, 1.1 - T / 0.25 * 1.1); if (T >= 0.35) go(st, 'back'); }
    else if (st.phase === 'seek') { if (T >= TOSS.SEEK) go(st, 'pick', 'found'); }
    else if (st.phase === 'pick') { if (T >= TOSS.PICK) go(st, 'back', 'pick'); }
    else if (st.phase === 'back') { d.x = Math.max(TOSS.HOME, d.x - TOSS.BACK * dt); if (d.x <= TOSS.HOME) { st.best = Math.max(st.best, st.dist); st.n++; go(st, 'give', 'give'); } }
    else if (st.phase === 'give' && T >= TOSS.GIVE) { d.x = TOSS.WAIT; if (st.n >= TOSS.BALLS) { st.done = true; go(st, 'over'); } else aim(st); }
    return st;
  }

  // ---------- 畫面 ----------
  const W = 640, H = 340, FOOT = 300, HERO = 118, PX = 42, HH = 214;      // HERO＝主角站的位置；PX＝一公尺幾點；HH＝主角圖高
  const FIST = [0.67, 0.43];                             // 走路那格前面那隻手（每套服裝都差不多）
  const SAY = { aim: '按住蓄力，放開就丟出去', charge: '停在綠色區放開！', fly: '丟出去了！', land: '漂亮！空中接住，咬回來了！', seek: '太大力了，球掉進草叢，牠正在找…', pick: '找到球了！', back: '咬回來了！', give: '好乖！把球還給你' };
  let quit = null;
  const image = src => new Promise(ok => { if (!src) return ok(null); const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });

  async function pictures(id, shiny) {
    const odd = shiny && CONFIG.SHINY_ENABLED, slow = new Promise(r => setTimeout(r, 4000, null));      // 異色犬沒有專屬動作圖；網路慢就先用一般三格圖開始
    const pack = k => odd ? null : Promise.race([Art.needPoses(k, id).catch(() => null), slow]);
    const [gait, life] = await Promise.all([pack('gait'), pack('life'), Promise.race([Promise.all([Art.needDog(id), Art.need('core')]), slow])]);
    const [run, bow, sniff, stand, ball] = await Promise.all([gait && gait.run, life && life.ball, life && life.sniff, life && life.alert, Art.icon('prop_ball')].map(image));
    return { sheet: Art.dogReady(id) ? Assets.get(Assets.dogSheetName(id, shiny)) : null, run, ball: bow, sniff, alert: stand, toy: ball };
  }

  // 玩完一場回傳 true；沒玩完離開是 null；被「脫困」關掉是 undefined
  function play(id) {
    return new Promise(async res => {
      const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) Art.fill(e, text); return e; };
      const $ = x => document.getElementById(x), s = Game.s, d = Dogs.owned(s, id), def = DOG_BY_ID[id], actor = World.dogActors[id];
      const quiet = document.documentElement.classList.contains('quiet') || matchMedia('(prefers-reduced-motion: reduce)').matches;
      const big = actor ? actor.baseH / 1.6675 : 1, size = 172 * Math.max(0.9, Math.min(1.14, 0.75 + big * 0.25)), season = ['spring', 'summer', 'autumn', 'winter'][Game.seasonIndex()];
      let st = create(), last = 0, raf = 0, shut = false, over = false, ended = 0, pic = null, played = null, cam = 0, lean = 0;
      const box = el('div', 'tug toss'); box.appendChild(el('h2', '', `🎾 和${def.name}玩丟球`));
      const view = el('canvas', 'tug-view toss-view'); view.width = W; view.height = H; view.dataset.season = season; box.appendChild(view);
      const say = el('div', 'tug-say', '小狗正在跑過來…'); say.setAttribute('role', 'status'); box.appendChild(say);
      const line = el('div', 'tug-line toss-line'), bar = el('i'), zone = el('u'), fill = el('b'), left = el('span', '', ''); bar.append(zone, fill); line.append(el('span', '', '力道'), bar, left); box.appendChild(line);
      const btn = el('button', 'tug-btn', '按住蓄力'); btn.type = 'button'; btn.disabled = true; box.appendChild(btn);
      const row = el('div', 'tug-row'), again = el('button', 'tug-again hidden', ''), leave = el('button', 'ok', '先不玩了'); again.type = leave.type = 'button'; row.append(again, leave); box.appendChild(row);
      $('panel-body').innerHTML = ''; $('panel-body').appendChild(box); $('panel').classList.remove('hidden');

      const g = view.getContext('2d'), K = p => ((ART_MANIFEST.poseK || {})[id] || {})[p] || 1, sx = x => HERO + x * PX - cam;
      const TREES = [`tree_${season}`, `tree_oak_${season}`, `tree_birch_${season}`].map(n => Assets.get(n)).filter(Boolean), art = n => Assets.get(season === 'winter' ? n + '_winter' : n) || Assets.get(n);
      const put = (sh, x, foot, h) => { if (!sh) return; const im = sh.source, w = h * im.width / im.height; if (x > -w && x < W + w) g.drawImage(im, x - w / 2, foot - h, w, h); };
      function dogFrame(now) {
        const f = quiet ? 0 : Math.floor(now / 120) % 2, P = st.phase, pose = (p, n) => pic[p] && { im: pic[p], n: 2, f: n, k: K(p), p }, three = n => pic.sheet && { im: pic.sheet.source, n: pic.sheet.frames, f: n, k: 1 };
        if (P === 'fly' && st.kind === 'catch' && st.dog.y > 0 || P === 'land') return pose('run', 0) || three(2);
        if (P === 'fly' && st.t < TOSS.DELAY || P === 'charge') return pose('ball', 0) || three(1);
        if (P === 'fly' && st.dog.x === st.dist + TOSS.ROLL - 0.5) return pose('alert', 0) || three(1);
        if (P === 'fly' || P === 'back') return pose('run', f) || three(1 + f);
        if (P === 'seek') return pose('sniff', Math.floor(now / 260) % 2) || three(1);
        if (P === 'pick') return pose('ball', 0) || three(1);
        if (P === 'aim' || P === 'give' || P === 'over') return pose('alert', 0) || three(1);
        return three(!quiet && Math.floor(now / 240) % 2 ? 2 : 0) || pose('alert', 0);
      }
      function draw(now, dt) {
        g.clearRect(0, 0, W, H); if (!pic) return;
        const P = st.phase, follow = P === 'fly' ? (st.kind === 'catch' ? st.ball.x : Math.max(st.ball.x, st.dog.x)) : ['land', 'seek', 'pick', 'back'].includes(P) ? st.dog.x : 0;
        cam += (Math.max(0, HERO + follow * PX - W * (P === 'back' ? 0.42 : 0.6)) - cam) * Math.min(1, dt * 7);
        pic.playArt.background(g, cam);
        // 遠處的樹動得慢一點，看得出球飛多遠
        for (let i = 0; i < 14 && TREES.length; i++) put(TREES[i * 7 % TREES.length], 60 + i * 118 + i * 53 % 41 - cam * 0.55, 226 + i * 5 % 9, 118 + i * 29 % 38);
        for (let i = 0; i < 9; i++) put(art('farm_fence'), 90 + i * 170 - cam * 0.8, 246, 44);
        g.textAlign = 'center'; g.font = '700 15px sans-serif';
        for (let m = 5; m <= 30; m += 5) { const x = sx(m); g.strokeStyle = g.fillStyle = 'rgba(80,58,24,.62)'; g.lineWidth = 3; g.beginPath(); g.moveTo(x, FOOT + 8); g.lineTo(x, FOOT + 18); g.stroke(); g.fillText(m + ' 公尺', x, FOOT + 34); }
        const grass = st.kind === 'over' && ['fly', 'seek', 'pick'].includes(P) ? st.dist + TOSS.ROLL : null;
        // 主角：蓄力時身體往後，丟出去往前
        const action = pic.playArt.sheet, hs = action || Assets.get(World.actors.hero.sheet || 'hero') || Assets.get('hero'), fw = hs.source.width / hs.frames, hw = HH * fw / hs.source.height, hold = P === 'aim' || P === 'charge', want = action ? (P === 'charge' && !quiet ? -0.045 * st.power : 0) : P === 'charge' ? -0.06 - 0.16 * st.power : P === 'fly' && st.t < 0.35 ? 0.2 : 0;
        lean += (want - lean) * Math.min(1, dt * 16); const px = sx(0) - 14;
        g.fillStyle = 'rgba(90,60,20,.16)'; g.beginPath(); g.ellipse(px, FOOT, 42, 8, 0, 0, 7); g.fill();
        const poseIndex = hold ? 0 : ['give','back','over'].includes(P) ? 3 : 1;
        const frameIndex = action ? poseIndex : (hold || P === 'fly' && st.t < 0.35 ? 1 : 0);
        const footY = action ? action.foot : 0.9375;
        const anchor = action ? action.points[poseIndex] : null;
        g.save(); g.translate(px, FOOT); g.rotate(lean); g.drawImage(hs.source, frameIndex * fw, 0, fw, hs.source.height, -hw * 0.5, -footY * HH, hw, HH); g.restore();
        const X = ((anchor ? anchor[0]/543 : FIST[0]) - 0.5) * hw, Y = ((anchor ? anchor[1]/724 : FIST[1]) - footY) * HH, hand = [px + X * Math.cos(lean) - Y * Math.sin(lean), FOOT + X * Math.sin(lean) + Y * Math.cos(lean)];
        // 小狗：出去朝右，回來朝左
        const F = dogFrame(now), face = ['back', 'give', 'aim', 'over'].includes(P) ? -1 : 1, bob = !quiet && (P === 'back' || P === 'fly' && st.t > TOSS.DELAY) ? Math.abs(Math.sin(now / 120 * Math.PI / 2)) * 5 : 0, wag = st.done && !quiet ? Math.abs(Math.sin(now / 240 * Math.PI / 2)) * 5 : 0;
        // 留出接球手臂的空間，離開主角後平滑回到原本的追球座標。
        const dx = sx(st.dog.x) + (action ? 52 * Math.max(0, Math.min(1, (4 - st.dog.x) / 1.5)) : 0), dy = FOOT - st.dog.y * PX - bob - wag; let mouth = [dx, dy - 60];
        g.fillStyle = 'rgba(90,60,20,.16)'; g.beginPath(); g.ellipse(dx, FOOT, size * 0.32, 7, 0, 0, 7); g.fill();
        if (F) {
          const w = F.im.width / F.n, S = size * F.k, m = PlayMouth(id, F.p, F.im, F.n, F.f), foot = dy - 0.94 * S;
          mouth = [dx + face * (m.x - 0.5) * S, foot + m.y * S];
          g.save(); g.translate(dx, foot); g.scale(face, 1);
          g.drawImage(F.im, F.f * w, 0, w, F.im.height, -S / 2, 0, S, S);
          FineryUI.drawAt(g, id, F.p, F.f, -S / 2, 0, S);
          g.restore();
        }
        // 球：手上 → 空中 → 嘴裡 → 手上
        let b = null, turn = 0; const Z = 34;
        // 嘴部是咬住球的內側，球心要稍微往外、往下，才不會遮住鼻子。
        const biteX = mouth[0] + face * 9, biteY = mouth[1] + 6;
        if (hold || P === 'over') b = hand;
        // 新圖的手伸得較遠，沿整段飛行消去起點偏移，輕拋也不會倒飛。
        else if (P === 'fly') { b = [sx(st.ball.x), FOOT - Z / 2 - st.ball.y * PX]; const k = Math.min(1, st.t / (action ? st.air : 0.18)), y0 = FOOT - Z / 2 - TOSS.HAND * PX; b[0] += (hand[0] - sx(0)) * (1 - k); b[1] += (hand[1] - y0) * (1 - k); if (st.kind === 'catch') { const e = Math.max(0, 1 - (meet(st) * st.air - st.t) / 0.2); b[0] += (biteX - b[0]) * e; b[1] += (biteY - b[1]) * e; } turn = st.ball.x * 1.4; }
        else if (P === 'seek' || P === 'pick') {
          // 撿起時從地面移向嘴邊，別讓低頭的犬把球壓到地底。
          const k = P === 'pick' ? Math.min(1, st.t / (TOSS.PICK * 0.65)) : 0;
          const x = sx(st.dist + TOSS.ROLL), y = FOOT - Z / 2;
          b = [x + (biteX - x) * k, y + (Math.min(FOOT - 8, biteY) - y) * k];
        }
        else if (P === 'land' || P === 'back') b = [biteX, biteY];
        else if (P === 'give') { const k = Math.min(1, st.t / 0.4); b = [biteX + (hand[0] - biteX) * k, biteY + (hand[1] - biteY) * k - Math.sin(k * Math.PI) * 34]; }
        if (b) { if (P === 'fly') { g.fillStyle = 'rgba(90,60,20,.16)'; g.beginPath(); g.ellipse(b[0], FOOT, 13, 4, 0, 0, 7); g.fill(); } g.save(); g.translate(b[0], b[1]); g.rotate(turn); if (pic.toy) g.drawImage(pic.toy, -Z / 2, -Z / 2, Z, Z); else { g.fillStyle = '#d9473a'; g.beginPath(); g.arc(0, 0, Z / 2, 0, 7); g.fill(); } g.restore(); }
        if (grass !== null) [-34, 6, 44].forEach((o, i) => put(art('deco_grass_tall') || art('deco_grass_tuft'), sx(grass) + o, FOOT + 12 + i % 2 * 5, 66));      // 草叢畫在球前面
      }
      function mood() {
        const k = st.phase === 'fly' && st.kind === 'over' && st.hit ? 'seek' : st.phase === 'back' && st.kind === 'catch' ? 'land' : st.phase;
        if (!over && say.dataset.k !== k && SAY[k]) { say.dataset.k = k; Art.fill(say, k === 'aim' && st.n ? `第 ${st.n + 1} 球，${SAY.aim}` : SAY[k]); }
        if(Assist.guide&&k==='charge')say.textContent=st.power<st.zone?'↗ 落點偏近':st.power<=st.zone+TOSS.ZONE?'◎ 接球區 · 現在放開':'↘ 落點太遠';
        box.dataset.phase = over ? 'over' : k; fill.style.width = st.power * 100 + '%'; zone.style.left = st.zone * 100 + '%'; zone.style.width = TOSS.ZONE * 100 + '%';
        const n = `${Math.min(TOSS.BALLS, st.n + (['aim', 'charge', 'fly', 'land', 'seek', 'pick', 'back'].includes(st.phase) ? 1 : 0))}／${TOSS.BALLS} 球`; if (left.textContent !== n) left.textContent = n;
        const can = !over && (st.phase === 'aim' || st.phase === 'charge'); if (btn.disabled === can) btn.disabled = !can;
      }
      function finish() {
        over = true; ended = performance.now(); played = true; const cost = Dogs.tossCost(s, id), msg = Dogs.toss(s, id); if (!cost || !Game.spendHours()) { Game.save(); UI.refresh(s); }      // 一場 1 小時；信賴度加不了的時候不花時間
        say.dataset.k = 'over'; Art.fill(say, `${st.caught ? `空中接住 ${st.caught} 球，` : ''}最遠丟了 ${Math.round(st.best)} 公尺！\n${msg}`);
        Sound.play('win'); setTimeout(() => Sound.play('bark', id, 'play'), 650); World.dogEmote(id, 'fx_happy');
        btn.classList.add('gone'); Art.fill(leave, '結束'); if (!Game.isNight()) { Art.fill(again, Dogs.tossCost(s, id) ? '再玩一次（-1 小時）' : '再玩一次（免費）'); again.classList.remove('hidden'); }
      }
      const NOTE = { throw: () => Sound.play('rustle'), bounce: () => Sound.play('plant'), grass: () => Sound.play('rustle'), catch: () => { Sound.play('heart'); }, found: () => Sound.play('bark', id, 'play'), pick: () => Sound.play('pick', 3), give: () => { Sound.play('pick', 6); Sound.play('bark', id, 'play'); } };
      function frame(now) {
        if (shut) return; if(document.hidden){last=now;raf=requestAnimationFrame(frame);return}
        const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
        step(st, dt); const n = st.note; st.note = ''; if (NOTE[n]) NOTE[n](); if (st.done && !over) finish();
        mood(); draw(now, dt); raf = requestAnimationFrame(frame);
      }
      const down = e => { if (over || btn.disabled || e.button) return; if (e.cancelable) e.preventDefault(); if(Assist.toggle&&st.phase==='charge')return up();press(st); btn.classList.add('on'); };
      const up = e => { if(Assist.toggle&&e?.type==='pointerup')return; btn.classList.remove('on'); if (st.phase === 'charge') { release(st); if (NOTE[st.note]) { NOTE[st.note](); st.note = ''; } } };
      const drop = () => { btn.classList.remove('on'); cancel(st); };      // 來電、切換視窗：這球不算，重新蓄力
      const key = e => {
        if (e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); if (e.type === 'keydown') end(); return; }
        if (!['Space', 'Enter', 'KeyE'].includes(e.code)) return;
        if (over || document.activeElement === leave) return;      // 結束後讓按鈕照常用鍵盤按
        e.preventDefault(); e.stopPropagation(); if (e.type === 'keydown') { if (!e.repeat) down(e); } else up();
      };
      const stop = e => e.preventDefault();      // 手機長按不要跳出選單
      function end(forced) {
        if (shut) return; shut = true; quit = null; cancelAnimationFrame(raf);
        window.removeEventListener('pointerup', up); ['pointercancel', 'blur'].forEach(k => window.removeEventListener(k, drop)); ['keydown', 'keyup'].forEach(k => window.removeEventListener(k, key, true));
        $('panel').classList.add('hidden'); $('panel-body').innerHTML = ''; res(forced === true ? undefined : played);
      }
      const early = () => over && performance.now() - ended < 500;
      quit = () => end(true); leave.onclick = () => { if (!early()) end(); };
      again.onclick = () => { if (early() || Game.isNight()) return; st = create(); over = false; say.dataset.k = ''; btn.classList.remove('gone'); again.classList.add('hidden'); Art.fill(leave, '先不玩了'); };
      [btn, view].forEach(n => { n.addEventListener('pointerdown', down); n.addEventListener('contextmenu', stop); });
      window.addEventListener('pointerup', up); ['pointercancel', 'blur'].forEach(k => window.addEventListener(k, drop)); ['keydown', 'keyup'].forEach(k => window.addEventListener(k, key, true));
      const [dog, playArt] = await Promise.all([pictures(id, d.shiny).catch(e => { console.warn(e); return {}; }), PlayArt.load()]); pic = { ...dog, playArt }; if (shut) return;
      last = performance.now(); raf = requestAnimationFrame(frame);
    });
  }
  return { create, press, cancel, release, step, play, abort: () => { if (quit) quit(); } };
})();
