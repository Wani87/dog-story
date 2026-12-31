// 留在莊園的小狗：自己過日子（隨行的五隻由 world.js 的 updateParty 控制，只共用這裡的走路、奔跑圖）
// 每隻狗一次做一件事，每件事是一個 generator：yield 一次＝等下一格畫面。新增動作：在 ACTS 加一筆，寫一個 generator 就好。
//   w＝平常多常做；trait＝哪些性格更愛做；use＝會用到的專屬圖（開始前先載入）；near＝主角站在旁邊時也能原地做
//   can(a)＝現在能不能做（場地被占用、沒有同伴時回傳 false）
// 姿勢寫法：{ p 專屬圖, f 第幾格(0/1), alt 圖還沒載入時的替代姿勢, rot 旋轉, sx/sy 伸縮, y 離地 }；沒寫 p 就是一般三格圖（坐 0、走 1、跳 2）。
const DogLife = (() => {
  let W = null;                                    // world.js 傳進來的操作（見 World 裡的 DogLife.init）
  const SIT = 0, WALK = 1, LEAP = 2;
  const R = (a, b) => a + Math.random() * (b - a);
  const P = a => a.root.position, dist = (a, b) => Math.hypot(P(a).x - P(b).x, P(a).z - P(b).z);
  const hash = s => { let h = 7; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
  // 工作性格不變；同一犬種在同一性格下總有相同的生活習慣。
  const habits = {
    greedy: [
      ['小饞嘴','聞到香味就湊過來','sniff bowl dig','sniff','care','嗅嗅你的口袋，想讓你陪牠吃飯'],
      ['愛睏鬼','吃飽了愛在身旁打盹','nap lie snooze','lie','pet','趴在你腳邊，想被摸摸']
    ],
    diligent: [
      ['小守衛','喜歡巡田，也會守在你身旁','guard field alert','alert','pet','巡完一圈，抬頭等你摸摸'],
      ['拔河高手','最愛邀你比比力氣','toy stretch chase','stretch','tug','壓低前腳，想和你拔河']
    ],
    keen: [
      ['探險家','愛聞草叢，也愛追球','look sniff ball','look','toss','豎起耳朵，等你把球丟出去'],
      ['慢熟派','先歪頭觀察，熟了才靠近','look sunbathe hello','look','pet','歪著頭，想讓你摸摸']
    ],
    lucky: [
      ['開心果','總愛翻滾、追球和逗同伴','roll ball chase','tail','toss','搖著尾巴，想玩丟球'],
      ['小跟班','喜歡靠在你和熟伴身邊','hello tail snooze','tail','pet','靠到你身邊，想撒個嬌']
    ]
  };
  function habit(d) {
    const choices=Object.prototype.hasOwnProperty.call(habits,d.trait)?habits[d.trait]:habits.lucky;
    const [name,desc,likes,pose,action,line]=choices[hash(d.id) % 2];
    return {name,desc,likes:likes.split(' '),pose,action,line};
  }
  const pop = (a, ch, y = 1.7, size = 0.5) => { if (W.heroDist(P(a)) < 13) W.pop(ch, P(a).x, P(a).z, y, size, true); };      // 太遠看不到就不畫；true＝不出聲

  const emo = (a, code, sec) => { if (W.heroDist(P(a)) < 13) W.emote(a, code, sec); };      // 頭頂的情緒特效（fx_*），太遠看不到就不畫
  const friends = (a, b) => !!(a && b && Game.s && Pals.isPal(Game.s, a.dogId, b.dogId));

  // ---------- 專屬動作圖 ----------
  // 檔案分三包（gait 走跑、life 日常、night 吃和翻肚子），主角靠近才下載；真正要畫時才解碼成貼圖，
  // 貼圖同時最多留 cap 張，太久沒用的先釋放（35 隻全部動作都留著要 200 MB 以上，手機撐不住）。
  const touch = window.matchMedia('(pointer: coarse)').matches, cap = touch ? 36 : 80;
  function KIND(p,id) {
    if (p==='walk' || p==='run') return 'gait';
    if (p==='eat' || p==='belly' || p==='bell' || p==='lotus' || p==='nuzzle' ||
        (p==='shake' && id==='divine_lotus')) return 'night';
    return 'life';
  }
  const uris = {}, tex = {}; let busy = 0, clock = 0;      // uris['life-id']＝{ 動作: 網址 } 或 null（沒有）；tex['id:動作']＝{ sheet, used }
  function fetchPack(kind, id) {
    const k = kind + '-' + id; if (k in uris || busy >= 2) return;
    busy++; uris[k] = undefined;      // 下載失敗就 20 秒後再試
    Art.needPoses(kind, id).then(o => { uris[k] = o; }, () => { uris[k] = null; setTimeout(() => { delete uris[k]; }, 20000); }).finally(() => { busy--; });
  }
  // 取某隻某動作的貼圖；還沒好就回傳 null 並開始準備
  function sheet(a, p) {
    if (a.shiny && CONFIG.SHINY_ENABLED) return null;      // 異色犬沒有專屬圖，免得顏色不一樣
    const id = a.dogId, k = id + ':' + p, t = tex[k];
    if (t) { t.used = clock; return t.sheet; }
    const u = uris[KIND(p,id) + '-' + id]; if (!u) { fetchPack(KIND(p,id), id); return null; }
    if (!u[p]) return null;
    const n = tex[k] = { sheet: null, used: clock }, im = new Image();
    im.onload = () => { if (tex[k] === n) { n.sheet = Assets.register('dogpose_' + k, im, 2); n.used = clock; trim(); } };
    im.onerror = () => { u[p] = null; delete tex[k]; };
    im.src = u[p]; return null;
  }
  // 這隻有沒有這個動作的圖（未下載時不知道，回傳 undefined）
  const has = (a, p) => { const k = KIND(p,a.dogId) + '-' + a.dogId; return uris[k] === undefined ? undefined : !!(uris[k] && uris[k][p]); };
  function trim() {
    const L = Object.entries(tex).filter(([, t]) => t.sheet); let over = L.length - cap; if (over <= 0) return;
    for (const [k] of L.filter(([, t]) => clock - t.used > 2).sort((x, y) => x[1].used - y[1].used)) { if (over-- <= 0) break; Assets.drop('dogpose_' + k); delete tex[k]; }
  }
  // 各張圖的狗畫得大小不一，依量測結果校正（tools/dog_pose_scale.json）
  const K = (a, p) => { const m = typeof ART_MANIFEST !== 'undefined' && ART_MANIFEST.poseK, d = m && m[a.dogId]; return d && d[p] || 1; };
  const seen = a => W.heroDist(P(a)) < (touch ? 14 : 18);
  function prefetch(a) { if (!seen(a)) return; fetchPack('gait', a.dogId); fetchPack('life', a.dogId); }
  // 移動時的步態：回傳 { sheet, f }；沒有圖就回傳 null，由 world.js 用一般三格圖
  function gait(a) {
    if (!a.dogId || !W || !seen(a)) return null;
    const run = a.speed >= 2.8, p = run ? 'run' : 'walk', s = sheet(a, p); if (!s) return null;
    const k = K(a, p); return { sheet: s, sx: k, sy: k, f: Math.floor(a.t * (run ? 7.5 : 2 + a.speed * 1.3)) % 2, y: run ? Math.abs(Math.sin(a.t * 7.5 * Math.PI / 2)) * 0.12 : 0 };
  }

  // ---------- 積木 ----------
  // 把姿勢換成 world.js 看得懂的：有專屬圖就附上貼圖，沒有就用 alt
  function resolve(a, c) {
    if (!c.p) return c;
    const s = seen(a) && sheet(a, c.p), old = a.shown;
    if (s) { const k = K(a, c.p); a.shown = { at: clock, p: c.p, c: { ...c, sheet: s, sx: (c.sx || 1) * k, sy: (c.sy || 1) * k } }; return a.shown.c; }
    // 下一張還在解碼：先維持前一個專屬姿勢，免得閃一下坐姿
    if (old && clock - old.at < 0.2 && has(a, c.p) !== false && seen(a) && sheet(a, old.p) === old.c.sheet) { old.at = clock; return old.c; }
    return { f: SIT, ...c.alt };
  }
  // 擺姿勢 sec 秒；fn(t) 每格回傳一個姿勢
  function* act(a, sec, fn) { for (let t = 0; t < sec; t += yield) a.act = resolve(a, typeof fn === 'function' ? fn(t) : fn); a.act = null; }
  // 等專屬圖準備好再開始，最多 1.5 秒；看不到的狗不用等
  function* ready(a, use) { for (let t = 0; t < 1.5 && seen(a) && use.some(p => has(a, p) !== false && !sheet(a, p)); t += yield) if (!a.act) a.act = { f: a.stopT < 1 ? WALK : SIT }; a.act = null; }
  function* go(a, spot, speed, limit = 14) {      // spot 要給實際座標
    a.speed = speed; W.steer(a, spot);
    let foot = 0.2; for (let t = 0, d = 0; t < limit; t += (d = yield)) { if (speed >= 4.2 && (foot -= d) < 0 && W.heroDist(P(a)) < 13) { foot = 0.3; W.paws(a); } if (!a.target) { if (Math.hypot(P(a).x - spot.x, P(a).z - spot.z) < 0.7) return true; if (t > 1.2) return false; W.steer(a, spot); } }
    stop(a); return false;
  }
  const stop = a => { a.target = null; a.path = null; };
  const face = (a, p) => W.faceBy(a, p.x - P(a).x, p.z - P(a).z);
  const BASE = 1.6675, big = (a, b) => (a.baseW + (b || a).baseW) / 2 / BASE;      // 體型倍率（1＝原本統一大小），靠近別隻狗或東西時的距離要跟著變
  const flip = a => { a.facing = -a.facing; };
  const around = (a, r0, r1) => W.spot(P(a).x, P(a).z, r0, r1);
  const breathe = (t, k = 0.018) => ({ sy: 1 + Math.sin(t * 2.2) * k, sx: 1 - Math.sin(t * 2.2) * k * 0.5 });
  const wagging = t => ({ rot: Math.sin(t * 16) * 0.035 });
  const swap = (t, hz) => Math.floor(t * hz) % 2;                       // 兩格輪流，每秒換 hz 次
  const STAND = { p: 'walk', f: 0, alt: { f: WALK } };
  const sitting = t => ({ f: SIT, ...breathe(t) });
  const tilt = t => ({ p: 'look', f: 1, alt: { f: SIT, ...breathe(t) } });      // 坐著歪頭看鏡頭
  const SLEEP = t => ({ p: 'sleep', f: swap(t, 0.6), alt: { f: SIT, rot: 0.05, sy: 0.97 + Math.sin(t * 1.6) * 0.015 } });
  // 睡覺：隔幾秒冒一次 💤
  function* sleep(a, sec, first = 1.5) { let z = first; yield* act(a, sec, t => { if (t > z) { z = t + R(3.4, 6); pop(a, '💤', 1.3, 0.45); } return SLEEP(t); }); }

  // ---------- 動作 ----------
  let ballBy = null, bowlBy = null, ropeAt = -30;
  const ACTS = {
    // —— 安靜的 ——
    look: { name: '東張西望', w: 1.2, near: 1, trait: ['keen'], use: ['look'], *run(a) {
      for (let i = 0; i < 2; i++) { yield* act(a, R(0.8, 1.6), sitting); yield* act(a, R(1.2, 2), t => ({ p: 'look', f: 0, alt: sitting(t) })); if (i && Math.random() < 0.5) emo(a, 'fx_curious'); yield* act(a, R(0.8, 1.4), tilt); if (Math.random() < 0.5) flip(a); }
    } },
    scratch: { name: '抓癢', w: 1, near: 1, use: ['scratch'], *run(a) {
      yield* act(a, 0.4, sitting);
      for (let i = 0; i < 2; i++) { yield* act(a, 1.3, t => ({ p: 'scratch', f: swap(t, 9), alt: { f: SIT, rot: 0.1 * a.facing + Math.sin(t * 38) * 0.035, sy: 0.96 } })); yield* act(a, 0.5, { p: 'scratch', f: 1, alt: { f: SIT } }); }
      yield* act(a, 0.8, sitting);
    } },
    stretch: { name: '伸懶腰', w: 0.9, near: 1, use: ['stretch', 'walk'], *run(a) {
      yield* act(a, 0.5, STAND);
      yield* act(a, 0.8, { p: 'stretch', f: 0, alt: { f: WALK, sy: 0.92, sx: 1.06 } });
      yield* act(a, 1.5, t => { const k = Math.sin(Math.min(1, t / 1.5) * Math.PI) * 0.05; return { p: 'stretch', f: 1, sx: 1 + k, sy: 1 - k, alt: { f: WALK, sy: 0.88, sx: 1.1 } }; });
      yield* act(a, 0.6, STAND);
    } },
    shake: { name: '抖抖身體', w: 0.8, near: 1, use: ['shake', 'walk'], *run(a) { yield* act(a, 0.3, STAND); yield* act(a, 1, t => ({ p: 'shake', f: swap(t, 13), alt: { f: WALK, rot: Math.sin(t * 48) * 0.07 * (1 - t / 1.2) } })); yield* act(a, 0.6, STAND); } },
    sunbathe: { name: '翻肚子曬太陽', w: 1.1, near: 1, use: ['belly', 'shake', 'walk'], trait: ['lucky'], *run(a) { yield* act(a, R(6, 11), t => ({ p: 'belly', f: t % 5 > 4.3 ? 1 : 0, ...breathe(t, 0.022), alt: sitting(t) })); yield* ACTS.shake.run(a); } },
    roll: { name: '在草地打滾', w: 1, near: 1, use: ['roll', 'belly', 'shake', 'walk'], trait: ['lucky'], *run(a) {
      const st = (p, f) => ({ p, f, alt: { f: SIT } });
      for (let i = 0; i < 2; i++) {      // 側躺 → 半仰 → 四腳朝天 → 從另一邊翻回來
        yield* act(a, 0.45, st('roll', 0)); yield* act(a, 0.28, st('roll', 1)); yield* act(a, 0.3, st('belly', 0)); yield* act(a, 0.3, st('belly', 1));
        flip(a); yield* act(a, 0.28, st('roll', 1)); yield* act(a, 0.45, st('roll', 0));
      }
      if (Math.random() < 0.5) pop(a, '💖', 1.4, 0.4); yield* ACTS.shake.run(a);
    } },
    lie: { name: '趴著休息', w: 1, near: 1, use: ['lie'], *run(a) { yield* act(a, R(3, 5), t => ({ p: 'lie', f: 0, ...breathe(t, 0.012), alt: sitting(t) })); yield* act(a, R(3, 6), t => ({ p: 'lie', f: 1, ...breathe(t, 0.012), alt: sitting(t) })); } },
    nap: { name: '打瞌睡', w: 0.8, near: 1, use: ['lie', 'sleep', 'stretch'], *run(a) { yield* act(a, 1.4, { p: 'lie', f: 0, alt: { f: SIT } }); yield* act(a, 1.6, { p: 'lie', f: 1, alt: { f: SIT, rot: 0.03 } }); yield* sleep(a, R(8, 14)); if (Math.random() < 0.5) yield* ACTS.stretch.run(a); } },
    // —— 自己找事做 ——
    stroll: { name: '散步', w: 1.6, use: ['walk'], *run(a) { for (let i = 0, n = 1 + Math.floor(R(0, 3)); i < n; i++) { yield* go(a, around(a, 2, 6), R(1.6, 2.2)); yield* act(a, R(0.6, 1.6), STAND); } } },
    sniff: { name: '聞聞草地', w: 1.4, near: 1, use: ['sniff', 'walk'], trait: ['keen', 'greedy'], *run(a) {
      for (let i = 0; i < 3; i++) { if (i !== 1) emo(a, 'fx_sniff', 1.4); yield* act(a, R(1.4, 2.2), t => ({ p: 'sniff', f: swap(t, 2.2), alt: { f: WALK, rot: -0.06 * a.facing } })); if (W.heroDist(P(a)) > 3) yield* go(a, around(a, 0.5, 1.3), 1.0, 4); }
    } },
    dig: { name: '挖土', w: 0.9, use: ['dig', 'sniff', 'walk'], trait: ['diligent', 'greedy'], *run(a) {
      yield* go(a, around(a, 1, 4), 1.9); yield* act(a, 1, t => ({ p: 'sniff', f: swap(t, 2.5), alt: { f: WALK } })); let n = 0;
      const p = P(a), hole = W.dirt(p.x + 0.32 * a.facing, p.z - 0.32 * a.facing);
      yield* act(a, 3.4, t => { if (t > n * 0.24) { n++; W.clod(p.x + 0.3 * a.facing, p.z - 0.3 * a.facing, -a.facing); hole.grow(n / 14); } return { p: 'dig', f: swap(t, 7), y: Math.abs(Math.sin(t * 11)) * 0.03, alt: { f: WALK, rot: Math.sin(t * 26) * 0.03 - 0.06 * a.facing } }; });
      yield* act(a, 1.4, { p: 'sniff', f: 0, alt: { f: WALK } }); if (Math.random() < 0.35) { pop(a, '✨'); a.bounce = 0.7; yield* act(a, 1, wagging); }
    } },
    tail: { name: '追尾巴', w: 0.8, trait: ['lucky'], near: 1, use: ['tail'], *run(a) {
      yield* act(a, 0.6, tilt);
      yield* act(a, 2.8, t => { const k = swap(t, 5); return { p: 'tail', f: k, y: Math.abs(Math.sin(t * 5 * Math.PI)) * 0.06, alt: { f: k ? LEAP : WALK } }; });
      emo(a, 'fx_dizzy', 1.8); yield* act(a, 1.6, t => ({ f: SIT, rot: Math.sin(t * 7) * 0.09 * (1 - t / 1.6) }));      // 轉暈了
    } },
    zoom: { name: '興奮狂奔', w: 0.6, trait: ['lucky', 'diligent'], use: ['run', 'walk'], can: () => count('zoom') < 2, *run(a) { const c = { x: P(a).x, z: P(a).z }; for (let i = 0; i < 5; i++) yield* go(a, W.spot(c.x, c.z, 3, 6), 6.2, 4); emo(a, Surprise.celebrating(Game.s, a.dogId) ? 'fx_excited' : 'fx_sweat', 1.6); yield* act(a, 1.8, t => ({ ...STAND, sy: 1 + Math.sin(t * 13) * 0.025 })); } },      // 最後站著喘氣
    guard: { name: '看家巡邏', w: 0.9, trait: ['diligent'], use: ['walk', 'look', 'alert'], *run(a) {
      for (const s of W.posts().sort(() => Math.random() - 0.5).slice(0, 2)) { if (!(yield* go(a, W.spot(s.x, s.z, 0.3, 1.8), 2.4, 25))) break; yield* act(a, R(1.5, 2.5), sitting); yield* act(a, R(1.5, 2.5), t => ({ p: 'look', f: 0, alt: sitting(t) })); flip(a); yield* act(a, R(1.5, 2.5), sitting); }
      if (Math.random() < 0.6) yield* bark(a);
    } },
    field: { name: '看農田', w: 0.7, trait: ['diligent', 'greedy'], use: ['walk', 'lie'], *run(a) {
      const s = W.fieldEdge(a.dogId);
      if (!(yield* go(a, W.spot(s.x, s.z, 0.2, 1.6), 2.2, 25))) return;
      face(a, W.field()); yield* act(a, R(2, 3.5), sitting);
      const dog = a.dogId === TwigStory.id && Dogs.owned(Game.s,a.dogId);
      if (dog && TwigStory.status(dog).stage >= 4) {
        if (TwigStory.status(dog).habit === 1) yield* go(a, W.spot(s.x,s.z,2,3), 4, 3);
        face(a,W.hero()); yield* act(a, 4, sitting);
        if (W.heroDist(P(a)) < 6) emo(a,'fx_happy',1.8);
        yield* act(a, 2, t => ({p:'tail', f:swap(t,5), alt:{f:SIT,...wagging(t)}}));
      } else yield* act(a, R(4, 7), t => ({ p: 'lie', f: t % 6 > 4 ? 1 : 0, alt: sitting(t) }));
    } },
    bowl: { name: '去狗碗吃飯', w: 0.8, use: ['walk', 'eat'], trait: ['greedy'], can: () => !bowlBy, *run(a) {
      bowlBy = a;
      try { const b = W.bowl(); emo(a, 'fx_hungry', 2); if (yield* go(a, { x: b.x - 0.62 * big(a), y: 0, z: b.z + 0.62 * big(a) }, 2.6, 25)) {
        face(a, b); yield* ready(a, ['eat']); const s = sheet(a, 'eat'), m = s && HomeEat.of(a.dogId, s.source);
        if (m) {      // 依這隻狗的嘴巴位置靠過去，嘴巴剛好在碗裡；稍微站後面一點，碗才會在嘴巴前面
          const off = (m.mx - 0.5) * a.baseW * K(a, 'eat') * Math.SQRT1_2, x0 = P(a).x, z0 = P(a).z, x1 = b.x - off - 0.16, z1 = b.z + off - 0.16;
          yield* act(a, 0.3, t => { const k = Math.min(1, t / 0.25); P(a).x = x0 + (x1 - x0) * k; P(a).z = z0 + (z1 - z0) * k; return STAND; });
        }
        yield* act(a, R(4, 6), t => ({ p: 'eat', f: m && m.lift ? +(t % 1.5 > 0.95) : swap(t, 3.4), alt: { f: WALK, rot: -0.06 * a.facing } })); pop(a, '💖', 1.7, 0.4); yield* act(a, 1, wagging); } } finally { bowlBy = null; }
    } },
    ball: { name: '玩球', w: 1, trait: ['lucky', 'keen'], use: ['ball', 'run', 'walk'], can: () => !ballBy && !!W.ball(), *run(a) {
      ballBy = a;
      try {
        const b = W.ball(); emo(a, 'fx_play', 2);
        for (let i = 0; i < 4; i++) {
          if (!(yield* go(a, { x: b.x - 0.42 * big(a) * a.facing, y: 0, z: b.z + 0.42 * big(a) * a.facing }, i ? 4.2 : 2.8, i ? 5 : 25)) && !i) return;
          face(a, b); yield* act(a, 0.45, { p: 'ball', f: 0, alt: { f: WALK } }); b.kick(P(a)); yield* act(a, R(0.5, 0.8), { p: 'ball', f: 1, alt: { f: LEAP } });
        }
        yield* act(a, 1.6, t => ({ f: SIT, ...wagging(t) }));
      } finally { ballBy = null; }
    } },
    // 叼著紅白拉繩來找主人拔河（畫繩子的在 world.js，doing 是 toy 就會畫）：一次一隻，每隻每天來一次，兩次之間隔一下
    toy: { name: '叼拉繩找人玩', w: 2.4, invite: 1, near: 1, use: ['walk'], can: a => clock - ropeAt > 45 && a.ropeDay !== Wild.dayKey(Game.s) && W.heroDist(P(a)) < 12 && !count('toy'), *run(a) { ropeAt = clock; a.ropeDay = Wild.dayKey(Game.s); yield* reunion(a, 'toy'); ropeAt = clock; } },
    bench: { name: '到長椅旁休息', w: 0.5, use: ['walk'], can: () => !!W.bench(), *run(a) { const b = W.bench(); if (yield* go(a, W.spot(b.x, b.z + 1.1, 0.2, 0.9), 2, 25)) { const k = ['nap', 'lie', 'sunbathe'][Math.floor(R(0, 3))]; yield* ready(a, ACTS[k].use); yield* ACTS[k].run(a); } } },
    // —— 找同伴 ——
    hello: { name: '碰鼻子打招呼', w: 1, pair: 1, use: ['hello', 'walk'], *run(a, b) {
      if (!(yield* go(a, { x: P(b).x + 0.95 * big(a, b), y: 0, z: P(b).z - 0.95 * big(a, b) }, 2.4, 12)) || !b.with) return;
      face(a, P(b)); face(b, P(a));
      yield* act(a, 2.2, t => ({ p: 'hello', f: swap(t, 2.6), alt: { f: WALK, rot: Math.sin(t * 5) * 0.05 } })); if (friends(a, b)) { emo(a, 'fx_friend', 2); emo(b, 'fx_friend', 2); } else pop(a, '💖', 1.8, 0.45); a.bounce = 0.6; yield* act(a, 1.4, sitting);
    }, *partner(b, a) { for (let t = 0; t < 16 && a.with === b; t += yield) { stop(b); face(b, P(a)); b.act = resolve(b, dist(a, b) < 1.35 * big(a, b) + 0.75 ? { p: 'hello', f: swap(t + 0.2, 2.6), alt: { f: WALK, ...wagging(t) } } : sitting(t)); } b.act = null; } },
    chase: { name: '追逐遊戲', w: 1, pair: 1, trait: ['lucky'], use: ['run', 'stretch', 'walk'], can: () => count('chase') < 2, *run(a, b) {
      emo(a, 'fx_play', 1.5); yield* act(a, 0.9, { p: 'stretch', f: 0, alt: { f: WALK } }); a.bounce = 0.4; yield* act(a, 0.5, STAND);      // 先趴低邀請對方玩
      const c = { x: P(a).x, z: P(a).z }; for (let i = 0; i < 6 && b.with === a; i++) yield* go(a, W.spot(c.x, c.z, 2.5, 6), 4.6, 4);
      face(a, P(b)); emo(a, 'fx_dizzy', 1.5); if (b.with === a) emo(b, friends(a, b) ? 'fx_friend' : 'fx_angry', 1.5); yield* act(a, 1.6, t => ({ ...STAND, sy: 1 + Math.sin(t * 12) * 0.02 }));      // 追不到有點不服氣；熟伴只是開心
    }, *partner(b, a) { let n = 1.2; for (let t = 0, d = 0; t < 24 && a.with === b; t += (d = yield)) { n -= d; if (dist(a, b) > 1.3) { if (n <= 0) { n = 0.35; b.speed = 4.3; W.steer(b, P(a).clone()); } } else { stop(b); face(b, P(a)); } } stop(b); } },
    snooze: { name: '靠在一起曬太陽', w: 0.8, pair: 1, use: ['sleep', 'lie', 'walk'], *run(a, b) {
      if (!(yield* go(a, { x: P(b).x + 0.8 * big(a, b), y: 0, z: P(b).z - 0.8 * big(a, b) }, 2, 12)) || !b.with) return;
      if (friends(a, b)) { emo(a, 'fx_friend', 2); emo(b, 'fx_friend', 2); }
      yield* act(a, 1.5, { p: 'lie', f: 0, alt: { f: SIT } }); yield* sleep(a, R(9, 13));
    }, *partner(b, a) { for (let t = 0; t < 30 && a.with === b; t += yield) { stop(b); b.act = resolve(b, { p: 'lie', f: dist(a, b) < 1.15 * big(a, b) + 0.75 && t % 9 > 4 ? 1 : 0, ...breathe(t, 0.012), alt: sitting(t) }); } b.act = null; } }
  };
  // 同一對只使用一個動作時鐘。主動方走近後才開始同步，任何一方中斷就釋放。
  for(const [key,name,pose] of [['inspect','一起挖寶','dig'],['echo','跟著伸懶腰','stretch'],['sunset','並肩看夕陽','look'],['welcome','一起迎接','tail']]){
    ACTS[key]={name,pair:1,onlyPals:true,w:key==='welcome'?0:.65,use:['walk',pose,'sniff'],
      *run(a,b){
        const near=key==='welcome'?W.hero():P(b);
        if(!(yield* go(a,{x:near.x+big(a,b),y:0,z:near.z-big(a,b)},key==='welcome'?5:2.6,12)) || a.with!==b)return;
        if(key==='welcome') face(a,W.hero());
        else if(key==='sunset') face(a,{x:P(a).x-5,z:P(a).z-2});
        else face(a,P(b));
        emo(a,'fx_friend',1.5);
        for(let t=0;t<5 && a.with===b;t+=yield){
          a.duet=t;
          a.act=resolve(a,t>3.5?sitting(t):{p:pose,f:swap(t,key==='echo'?1:3),alt:tilt(t).alt});
        }
        delete a.duet;
      },
      *partner(b,a){
        stop(b);
        if(key==='welcome'){
          const h=W.hero();
          if(!(yield* go(b,{x:h.x-big(a,b),y:0,z:h.z+big(a,b)},5,10)))return;
        }
        for(let t=0;t<19 && a.with===b;t+=yield){
          const u=(a.duet??0)-.75;
          face(b,key==='welcome'?W.hero():key==='sunset'?{x:P(b).x-5,z:P(b).z-2}:P(a));
          b.act=resolve(b,u<0?sitting(t):{p:key==='inspect'?'sniff':pose,f:swap(u,key==='echo'?1:3),alt:sitting(t)});
        }
      }
    };
  }
  // 熟伴輪流邀玩。兩犬共用主動方的時鐘，不另開計時器。
  function duetPose(t) {
    if(t<0)return sitting(0);
    const turn=t%2.4;
    if(turn<.85)return {p:'stretch',f:turn<.3?0:1,alt:tilt(t).alt};
    if(turn<1.25)return {f:LEAP,y:.24*Math.sin(Math.PI*(turn-.85)/.4)};
    return {p:'tail',f:swap(t,5),alt:{f:SIT,...wagging(t)}};
  }
  ACTS.playBow={name:'你跳我也跳',pair:1,onlyPals:true,w:1.2,use:['walk','stretch','tail'],
    *run(a,b){
      const gap=big(a,b), p=P(b), side=P(a).x>=p.x?1:-1;
      if(!(yield* go(a,{x:p.x+side*gap,z:p.z-side*gap},3,8)) || a.with!==b)return;
      face(a,p);emo(a,'fx_play',1.6);
      for(let t=0;t<5.9 && a.with===b;t+=yield){
        a.duet=t;
        a.act=resolve(a,t<4.8?duetPose(t):sitting(t));
      }
      if(a.with===b){emo(a,'fx_friend',2);emo(b,'fx_friend',2);}
    },
    *partner(b,a){
      stop(b);
      for(let t=0;t<17 && b.with===a;t+=yield){
        face(b,P(a)); b.act=resolve(b,duetPose((a.duet??0)-1.1));
      }
    }
  };
  const count = k => W.list().filter(a => a.doing === k).length;
  function* bark(a) { pop(a, '❕'); yield* act(a, 0.8, { p: 'alert', f: 0, alt: { f: WALK } }); yield* act(a, 1.1, t => ({ p: 'alert', f: swap(t, 4.5), alt: { f: WALK, y: Math.abs(Math.sin(t * 14)) * 0.06 } })); yield* act(a, 0.5, { p: 'alert', f: 0, alt: { f: WALK } }); }

  // 值日的早晨：到田邊聞一聞、挖一挖，最後趴著看田（今天真的有照顧田的留守小狗，早上 10 點前做一次）
  const dutyToday = id => { const s = Game.s, h = s && s.help; return !!(h && h.day === Wild.dayKey(s) && h.by.some(x => x[0] === id)); };
  function* duty(a) {
    const say = (ch, y) => pop(a, ch, y, 0.5); let sniffed = false;
    yield* ready(a, ['walk', 'sniff', 'dig', 'lie']);
    for (let i = 0; i < 2; i++) {
      const s = W.fieldEdge(a.dogId); if (!(yield* go(a, W.spot(s.x, s.z, 0.2, 2.2), 3.2, 25))) break;
      face(a, W.field()); say(i ? '🐛' : '💧', 1.7);
      if (!sniffed) { sniffed = true; emo(a, 'fx_sniff'); }
      yield* act(a, R(1.6, 2.4), t => ({ p: 'sniff', f: swap(t, 3), alt: { f: WALK } }));
      yield* act(a, R(1.6, 2.2), t => ({ p: 'dig', f: swap(t, 7), alt: { f: WALK, rot: Math.sin(t * 20) * 0.05 } })); say('✨', 1.7);
    }
    face(a, W.field()); yield* act(a, R(5, 8), t => ({ p: 'lie', f: t % 6 > 4 ? 1 : 0, alt: sitting(t) }));
  }
  // 晚上：回狗屋附近，各有各的睡姿（固定，同一隻狗每晚都一樣），偶爾翻身
  function* sleepNight(a) {
    if (W.homeDist(P(a)) > 5) { yield* go(a, W.home(), 2.6, 30); }
    const h = hash(a.dogId) % 6, pose = a.guardian ? 'sleep' : h === 0 ? 'belly' : h === 1 ? 'lie' : 'sleep'; let z = R(0.5, 4);
    yield* ready(a, [pose]);
    yield* act(a, R(14, 26), t => { if (t > z) { z = t + R(4, 7); pop(a, '💤', 1.4, 0.5); } const alt = SLEEP(t).alt; return pose === 'sleep' ? SLEEP(t) : { p: pose, f: pose === 'lie' ? 1 : 0, ...breathe(t * 0.7, 0.02), alt }; });
    flip(a);
  }
  // 主角走近：抬頭看你，然後繼續做自己的事
  function* greet(a) {
    stop(a); face(a, W.hero()); pop(a, '❕', 1.9, 0.5);
    yield* act(a, 0.9, { p: 'alert', f: 0, alt: { f: WALK } });
    if (Math.random() < 0.5) a.bounce = 0.45;
    const d = Dogs.owned(Game.s, a.dogId); if (d?.after?.end) {
        emo(a,'fx_heart',1.4);
        yield* act(a,0.65,tilt);
        a.bounce=0.36;
      } else if (d && d.trust >= 40) emo(a, 'fx_happy');
    yield* act(a, 1.8, tilt);
  }

  // ---------- 回應主人剛做的事：收成、巡山歸來、在莊園停留。一次只有一隻，選附近有空的；做到一半可以隨時中止 ----------
  const COOL = { harvest: 25, home: 20, stay: 45 }, last = {};      // 同一種反應隔幾秒才會再來（連續收成只算一次）
  const beside = (a, r = 1.15) => { const h = W.hero(), s = P(a).x - P(a).z >= h.x - h.z ? 1 : -1; return { x: h.x + s * r * big(a) * 0.75, y: 0, z: h.z - s * r * big(a) * 0.75 }; };      // 站在主人左邊或右邊，看牠從哪邊來
  function* follow(a, speed, legs) { for (let i = 0; i < legs; i++) { if (W.heroDist(P(a)) < 1.9 * big(a)) return true; yield* go(a, beside(a), speed, 3); } return W.heroDist(P(a)) < 2.6 * big(a); }      // 主人會走動，分幾段追上
  const REACT = {
    *harvest(a) {
      const greedy = a.trait === 'greedy', work = a.trait === 'diligent' || a.trait === 'keen'; emo(a, greedy ? 'fx_hungry' : work ? 'fx_curious' : 'fx_happy', 2);
      if (!greedy && !work) { a.bounce = 0.9; yield* act(a, 1, wagging); yield* follow(a, 4.6, 2); face(a, W.hero()); yield* act(a, 2, t => ({ f: SIT, ...wagging(t) })); return; }
      const s = W.fieldEdge(a.dogId); if (!(yield* go(a, W.spot(s.x, s.z, 0.2, 1.8), 3.4, 14))) return; face(a, W.field());
      if (greedy) { emo(a, 'fx_sniff', 2); yield* act(a, 2.6, t => ({ p: 'sniff', f: swap(t, 2.6), alt: { f: WALK, rot: -0.06 * a.facing } })); emo(a, 'fx_hungry', 1.8); yield* act(a, 1.8, tilt); }
      else { yield* act(a, 1.4, STAND); yield* act(a, 2, t => ({ p: 'look', f: 0, alt: sitting(t) })); flip(a); yield* act(a, 1.4, sitting); emo(a, 'fx_happy'); yield* act(a, 1.4, tilt); }
    },
    *home(a) { emo(a, 'fx_excited', 1.4); yield* act(a, 0.5, { p: 'alert', f: 0, alt: { f: WALK } }); const ok = yield* follow(a, 6, 5); face(a, W.hero()); if (!ok) return; emo(a, 'fx_happy', 2.2); a.bounce = 0.8; yield* act(a, 2.6, t => ({ p: 'tail', f: swap(t, 5), alt: { f: SIT, ...wagging(t) } })); yield* act(a, 1.6, tilt); },
    *stay(a) {
      const d=Dogs.owned(Game.s,a.dogId);
      if(!d)return;
      const h=habit(d);
      if(h.name==='慢熟派' && d.trust<40){
        if(!(yield* go(a,beside(a,2.5),2.1,6)))return;
      }else if (!(yield* follow(a, h.action==='pet'?2.4:4.4, 3))) return;
      const gone = () => W.heroDist(P(a)) > 4.5;
      face(a, W.hero());
      if(gone())return;
      emo(a,h.action==='care'?'fx_hungry':h.action==='pet'?'fx_heart':'fx_play',2);
      W.invite?.(a);
      yield* act(a,2.1,t=>({p:h.pose,f:swap(t,h.pose==='tail'?5:1.5),alt:tilt(t).alt}));
      for (let t = 0; t < 9; t += yield) { if (gone()) { a.act = null; if (t < 4) { emo(a, 'fx_sad', 2); yield* act(a, 2, t => ({ p: 'lie', f: 1, alt: sitting(t) })); } return; } a.act = resolve(a, t < 2 ? tilt(t) : { p: 'lie', f: t % 6 > 4 ? 1 : 0, ...breathe(t, 0.012), alt: sitting(t) }); if (t > 5 && !a.said) { a.said = true; emo(a, a.trait === 'greedy' ? 'fx_hungry' : 'fx_happy', 2); } }      // 主人馬上走掉：有點失落
      a.act = null;
    }
  };
  // 回傳有反應的小狗 id，沒有適合的就是 null
  function event(kind) {
    if (!REACT[kind] || !Game.s || W.hour() >= CONFIG.NIGHT_START || last[kind] !== undefined && clock - last[kind] < COOL[kind]) return null;
    const L = W.list(); if (L.some(a => a.doing === 'react')) return null;
    const trust = a => (Dogs.owned(Game.s, a.dogId) || {}).trust || 0, free = L.filter(a => a.root.visible && !a.with && a.dogId && !['duty', 'attend', 'sleep', 'greet', 'bowl','toy','visit','door','shelter'].includes(a.doing) && W.heroDist(P(a)) < (kind === 'home' ? 60 : 16)); if (!free.length) return null;
    const a = free.sort((x, y) => kind === 'home' ? trust(y) - trust(x) : W.heroDist(P(x)) - W.heroDist(P(y)))[0];
    last[kind] = clock; a.greeted = true; a.said = false;
    if(kind==='home' && perform(a,'welcome'))return a.dogId;
    start(a, 'react', REACT[kind](a)); a.reactTo = kind; return a.dogId;
  }
  // 玩家正在跟牠互動：乖乖看著主角
  function* attend(a) { stop(a); yield* act(a, 3, t => { face(a, W.hero()); return t % 2.4 < 1.4 ? tilt(t) : sitting(t); }); }

  // ---------- 排程 ----------
  function start(a, name, gen) { end(a); a.doing = name; a.job = gen; a.job.next(); }
  function end(a) {
    a.company=null;
    delete a.duet;
    if (a.job) { const j = a.job; a.job = null; j.return(); }
    if (a.with) {
      const b=a.with;
      a.with=null;
      if(b.with===a){
        b.with=null;
        // 主動方可能正在等動作圖或走向同伴，不能等到抵達才停止。
        if(b.doing==='playBow' || b.doing==='playBow*')end(b);
      }
    }
    a.doing = null; a.act = null; stop(a);
  }
  // 每隻狗固定有兩件特別愛做的事，加上性格，所以大家的日常不一樣
  const solo = Object.keys(ACTS).filter(k => !ACTS[k].pair && !ACTS[k].invite);      // 邀請類不算在內，每隻固定愛做的事才不會變
  const loves = id => { const h = hash(id); return [solo[h % solo.length], solo[(h >> 5) % solo.length]]; };
  // 找同伴：熟伴遠一點也會去找，而且優先
  function mate(a) {
    const d=Dogs.owned(Game.s,a.dogId);
    const rank=b=>Pals.rank(d,b.dogId)+Number(friends(a,b));
    return W.list().filter(b => b !== a && !b.with && (!b.job || ['look', 'stroll', 'lie'].includes(b.doing)) && W.heroDist(P(b)) > 3 && dist(a, b) < (friends(a, b) ? 18 : 9)).sort((x, y) => rank(y) - rank(x) || dist(a, x) - dist(a, y))[0]; }
  function choose(a) {
    const near = W.heroDist(P(a)) < 3.2, L = loves(a.dogId), H = W.hour(), pal = !near && friends(a, mate(a)); let sum = 0;
    const tale=DogTales.info(a.dogId), owned=tale && Dogs.owned(Game.s,a.dogId);
    const story=owned && TwigStory.status(owned);
    const after=Dogs.owned(Game.s,a.dogId)?.after;
    const favorite=after?.end&&PromiseBook.tales[a.dogId]?.actions[after.route];
    const likes=habit({id:a.dogId,trait:a.trait}).likes;
    const opts = Object.entries(ACTS).map(([k, A]) => {
      if(A.onlyPals && (!pal || k==='welcome' || (k==='sunset' && H<16)))return null;
      if (near && !A.near || a.last === k || a.last2 === k || A.can && !A.can(a)) return null;
      let w = A.w * (A.trait && A.trait.includes(a.trait) ? 2 : 1) * (L.includes(k) ? 2.2 : 1);
      if(likes.includes(k))w*=2.6;
      if (k === 'field' && a.dogId === TwigStory.id && Dogs.growth(Dogs.owned(Game.s,a.dogId) || {}).stage >= 4) w *= 4;
      if(k===favorite)w*=6;
      if(story && story.stage>=4){
        if(k===tale.act)w*=4;
        if(story.habit!=null && k===tale.mood[3+story.habit])w*=2;
      }
      if (A.pair && pal) w *= 2.5;      // 熟伴就在附近：更常約著玩、一起休息
      if ((k === 'zoom' || k === 'tail' || k === 'chase') && Surprise.celebrating(Game.s, a.dogId)) w *= 5;      // 相遇紀念日：特別興奮
      if ((k === 'nap' || k === 'lie' || k === 'sunbathe' || k === 'snooze') && H >= 11 && H < 15) w *= 2;      // 中午比較懶
      if ((k === 'zoom' || k === 'chase' || k === 'stretch') && H < 9) w *= 1.8;                   // 早上比較有精神
      sum += w; return [k, w];
    }).filter(Boolean);
    let r = Math.random() * sum; for (const [k, w] of opts) if ((r -= w) <= 0) return k;
    return 'look';
  }
  function* prepared(a, A, b) { if (A.use) yield* ready(a, A.use); yield* A.run(a, b); }
  // 開始做某件事；同伴型的找不到同伴就回傳 false
  function perform(a, k) {
    const A = ACTS[k]; if (!A || A.can && !A.can(a)) return false;
    if (A.pair) {
      const b = mate(a); if (!b || (A.onlyPals && !friends(a,b))) return false;
      end(b); end(a); a.with = b; b.with = a; b.nightJob = a.nightJob;
      a.doing = k; a.job = prepared(a, A, b); b.doing = k + '*'; b.job = A.partner(b, a);
      a.job.next(); b.job.next();
    } else start(a, k, prepared(a, A));
    a.last2 = a.last; a.last = k; return true;
  }
  const RESTING = ['sunbathe', 'nap', 'lie', 'snooze', 'snooze*'];
  // 任何一隻出錯都不能拖垮整個畫面：停下來發呆 5 秒再試
  function update(a, dt, night) { try { tick(a, dt, night); } catch (e) { console.error('小狗動作出錯', a.dogId, a.doing, e); a.job = null; end(a); a.restT = 5; } }
  // 神犬沿用牧場路徑、貼圖快取和休息機制，但不派工、不尋寶也不觸發熟伴與獎勵。
  function* divineMotion(a, pose) {
    if (pose==='manifest') {
      const d=a.guardian;
      Art.need('spirit');
      if (W.heroDist(P(a))>4) {
        const h=W.hero();
        yield* go(a,W.spot(h.x,h.z,1.6,3),5,22);
      }
      for (let t=0;t<4 && !Assets.get('spirit_'+d.place);t+=yield) a.act={f:SIT};
      const sheet=Assets.get('spirit_'+d.place);
      if (!sheet) return;
      const k=d.spiritSize/d.size;
      a.rite=3; Spirits.sound(d.place);
      yield* act(a,5.5,{sheet,f:0,sx:k,sy:k});
      return;
    }
    if (pose==='come') {
      const h=W.hero();
      yield* go(a,W.spot(h.x,h.z,1.1,1.8),5.4,24);
      a.rite=2.8; Spirits.sound(a.guardian.place);
      pose=a.guardian.place==='peak'?'nuzzle':'lotus';
    }
    if (pose==='run') {
      const here=P(a).clone();
      yield* go(a,around(a,3,6),5,6);
      yield* go(a,here,5,6);
      return;
    }
    if (pose==='sleep') { yield* ready(a,['sleep']); yield* sleep(a,8); return; }
    face(a,W.hero());
    yield* ready(a,[pose]);
    const gift=pose==='lotus'||pose==='nuzzle';
    yield* act(a,3.2,t=>({p:pose,f:gift?+(t>.6):swap(t,pose==='belly'?1.8:4)}));
    emo(a,'fx_happy',1.2);
    yield* act(a,1.4,sitting);
  }
  function divineAct(a,pose) {
    a.nightJob=Game.isNight();
    a.greeted=true;
    if (pose==='come') { a.rite=2.4; Spirits.sound(a.guardian.place); }
    if (pose==='belly' && Math.random()<.03) {
      start(a,'manifest',(function*(){ yield* divineMotion(a,'belly'); yield* divineMotion(a,'manifest'); })());
    } else start(a,pose,divineMotion(a,pose));
  }
  function* reunion(a,kind){
    if(kind==='shelter'||kind==='door'){
      const spot=kind==='shelter'?{x:CONFIG.LAYOUT.doghouse.x+1.5,z:CONFIG.LAYOUT.doghouse.z+1.0}:CONFIG.LAYOUT.home;
      yield* go(a,spot,3.5,15);
      face(a,W.hero());emo(a,kind==='shelter'?'fx_sleep':'fx_heart',2);
      yield* act(a,kind==='shelter'?14:6,t=>kind==='shelter'?sitting(t):{p:'tail',f:swap(t,5),alt:sitting(t)});
      return;
    }
    if(kind==='toy'){emo(a,a.trait==='keen'?'fx_curious':'fx_play',3)}
    yield* follow(a,a.trait==='keen'?4.3:a.trait==='greedy'?3.1:3.7,5);face(a,W.hero());
    if(kind==='toy'){      // 叼著繩子等主人回應，主人走遠就算了
      Sound.play('bark',a.dogId);let next=5;
      for(let t=0;t<16&&W.heroDist(P(a))<6;t+=yield){if(t>next){next+=5;emo(a,'fx_play',2)}face(a,W.hero());a.act={f:0,...breathe(t,.012)}}
      a.act=null;return;
    }
    emo(a,'fx_heart',2);
    yield* act(a,3,t=>({p:'tail',f:swap(t,5),alt:sitting(t)}));
  }
  function tick(a, dt, night) {
    const d = W.heroDist(P(a));
    if (a.nightJob !== night) { if (a.job) end(a); a.nightJob = night; }      // 天黑／天亮
    if (!night) {
      if (d < 3 && !a.greeted) { a.greeted = true; if (!['toy','visit','shelter','door'].includes(a.doing) && a.doing !== 'manifest' && a.doing !== 'come' && !RESTING.includes(a.doing) && a.doing !== 'react') start(a, 'greet', a.guardian ? divineMotion(a,a.guardian.place==='peak'?'bell':'shake') : greet(a)); }      // 正在躺著休息的就繼續躺，不特地爬起來
      else if (d > 4.5) a.greeted = false;
    }
    prefetch(a);
    if (a.job) { if (a.job.next(dt).done) { end(a); a.restT = night ? 0 : R(0.3, 1.6); } return; }
    if ((a.restT = (a.restT || 0) - dt) > 0) return;
    if (a.guardian && !night) {
      const routine=['stroll',a.guardian.place==='peak'?'bell':'shake','run','belly','stroll','bowl',a.guardian.place==='peak'?'nuzzle':'lotus','sleep'];
      const i=a.stepIndex ?? (a.guardian.place==='peak'?0:3);
      a.stepIndex=(i+1)%routine.length;
      const pose=routine[i];
      if (pose==='bowl'||pose==='stroll') { if (!perform(a,pose)) perform(a,'stroll'); }
      else start(a,pose,divineMotion(a,pose));
      return;
    }
    if (!night && W.hour() < 10 && dutyToday(a.dogId) && a.dutyDay !== Game.s.help.day) { a.dutyDay = Game.s.help.day; start(a, 'duty', duty(a)); return; }
    if(!night&&!a.guardian&&typeof Meadow!=='undefined'){
      const s=Game.s,day=Wild.dayKey(s),d= Dogs.owned(s,a.dogId);
      const kind=Meadow.routine(s,d,W.hour(),['雨','雪'].includes(Meadow.weather?.(s)));
      if(kind&&a.meetDay!==day+kind&&(kind==='door'||kind==='shelter'||(W.heroDist(P(a))<10&&W.list().every(b=>b.doing!=='toy'&&b.doing!=='visit')))){
        a.meetDay=day+kind;start(a,kind,reunion(a,kind));return;
      }
    }
    if (night) start(a, 'sleep', sleepNight(a)); else { const k = choose(a); if (!perform(a, k)) perform(a, 'look'); }
  }

  // 只記住這次遊玩一起走過的路。換檔後的小狗物件不會繼承舊記憶。
  const walks=new WeakMap();
  function remember(s,place){
    if(!['forest','village','ranch'].includes(place))return;
    for(const id of s.party){
      const d=Dogs.owned(s,id);
      if(!d)continue;
      const m=walks.get(d)||{};
      m[place]=(m[place]||0)+1;
      walks.set(d,m);
    }
  }
  function invitation(s,d){
    const h=habit(d),m=walks.get(d)||{},sky=Meadow.weather(s);
    const place=Object.keys(m).filter(k=>k!=="quietDay").sort((a,b)=>m[b]-m[a])[0];
    if(s.party.includes(d.id)&&d.trust>=100&&m.quietDay!==Wild.dayKey(s)){
      const line=sky==='雪'?'把鼻尖藏進你掌心，想和你一起看雪':sky==='雨'?'貼著你的腳踝，想陪你聽一會兒雨聲':'輕輕把下巴擱在你手上，想陪你坐一會兒';
      return {...h,action:'quiet',name:'最好的朋友',line};
    }
    const memory={forest:'又朝森林小徑望了望',village:'還記得村口的香味',ranch:'聽見羊叫就望向畜舍'};
    const prefix=Surprise.celebrating(s,d.id)?'今天是相遇紀念日':place&&m[place]>=2?memory[place]:
      sky==='雪'?'鼻尖沾著雪':sky==='雨'?'甩甩耳朵上的雨水':s.hour>=16?'踩著長長的影子':'';
    return prefix?{...h,line:prefix+'，'+h.line}:h;
  }
  function quiet(s,d,a){
    const m=walks.get(d)||{};
    m.quietDay=Wild.dayKey(s);walks.set(d,m);
    a.company={kind:'quiet',t:0,duration:10};
    a.idleT=1;
    emo(a,'fx_heart',2);
  }
  // 跟隨、尋寶和玩家移動優先。只在停穩時借用已有的動作貼圖。
  function company(a,dt,hp){
    const c=a.company;
    if(!c)return false;
    const t=c.t+=dt;
    if(t>=c.duration){a.company=null;a.act=null;return false}
    const other=c.pal;
    if(other&&other.company?.pal!==a){a.company=null;a.act=null;return false}
    const target=other?P(other):hp;
    face(a,target);
    let pose;
    if(c.kind==='quiet')pose=t<1.6?tilt(t):t<8?SLEEP(t):{p:'tail',f:swap(t,4),alt:wagging(t)};
    else if(c.kind==='together'){
      const beat=t-(c.second ? .65 : 0);
      pose=beat<0?tilt(t):beat<1.6?{p:'stretch',f:swap(beat,1.4),alt:sitting(t)}:
        beat<3?{p:'tail',f:swap(beat,4),alt:wagging(t)}:SLEEP(t);
    }else if(c.kind==='nap')pose=SLEEP(t);
    else if(c.kind==='snow')pose=t<1.3?tilt(t):{p:'sniff',f:swap(t,2),alt:sitting(t)};
    else pose={p:c.kind,f:swap(t,c.kind==='tail'?4:1.3),alt:sitting(t)};
    a.act=resolve(a,pose);
    return true;
  }
  function settle(a,list){
    const s=Game.s,sky=Meadow.weather(s);
    const b=list.find(b=>b!==a&&!b.target&&!b.company&&!b.act&&!b.bounce&&dist(a,b)<2.6&&friends(a,b));
    if(b){
      a.company={kind:'together',pal:b,t:0,duration:7};
      b.company={kind:'together',pal:a,second:true,t:0,duration:7};
      a.idleT=b.idleT=1;
      emo(a,'fx_heart',1.6);
      return;
    }
    const pose={diligent:'alert',keen:'sniff',greedy:'lie',lucky:'tail'}[a.trait]||'look';
    const kind=sky==='雨'?'lie':sky==='雪'?'snow':s.hour>=11&&s.hour<15?'nap':
      a.lastPose===pose?habit({id:a.dogId,trait:a.trait}).pose:pose;
    a.lastPose=kind;
    a.company={kind,t:0,duration:kind==='nap'?6:3.6};
    a.idleT=1;
  }
  // 隊長尋寶時的反應，見 Wild.huntTier。
  function huntPose(a, tier) {
    const t = a.t, c = tier === 1 ? tilt(t) : tier === 2 ? { p: 'sniff', f: swap(t, 2.6), alt: { f: WALK, rot: -0.06 * a.facing } } : tier === 3 ? { p: 'alert', f: swap(t, 4), alt: { f: WALK, y: Math.abs(Math.sin(t * 12)) * 0.05 } }
      : { p: 'dig', f: swap(t, 7), y: Math.abs(Math.sin(t * 11)) * 0.03, alt: { f: WALK, rot: Math.sin(t * 26) * 0.04 } };
    return resolve(a, c);
  }
  return {
    huntPose, divineAct, habit, remember, invitation, quiet, company, settle,
    ACTS, REACT, event, mate, resetEvents() { for (const k in last) delete last[k]; }, update, end, perform, loves, gait, tex, uris, init(w) { W = w; }, frame(dt) { clock += dt; },
    attend(a) { if (a.job || a.dogId) { start(a, 'attend', attend(a)); } },
    names: () => Object.entries(ACTS).map(([k, A]) => [k, A.name])
  };
})();
