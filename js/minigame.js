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
  // 小遊戲參數：判定框寬度與魚速。預留給小狗與傳說釣竿（Step 3 / 5）
  params(fish, bonus) {
    return { fish, boxWidth: Math.min(0.6, FISHING.BOX_BASE + (bonus.fishBox || 0)),
             speed: RARITY[fish.rarity].speed };
  },
  createState(p) {
    return { p, fish: 0.5, target: 0.5, retarget: 0, box: 0.5, progress: FISHING.START_PROGRESS,
             time: 0, result: null };
  },
  // input: { x: 0~1 滑鼠位置（判定框中心）, held: 是否按住 }
  step(st, dt, input) {
    if (st.result) return st;
    st.time += dt;
    st.retarget -= dt;
    if (st.retarget <= 0) { st.target = Math.random(); st.retarget = 0.5 + Math.random() * 0.9; }
    st.fish += (st.target - st.fish) * Math.min(1, dt * st.p.speed);
    const half = st.p.boxWidth / 2;
    st.box = Math.min(1 - half, Math.max(half, input.x));
    const inside = Math.abs(st.fish - st.box) <= half;
    st.inside = inside;
    st.progress += (inside && input.held ? FISHING.GAIN : -FISHING.LOSS) * dt;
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
  function play(params) {
    return new Promise(resolve => {
      const ov = $('fish-overlay'), bar = $('fish-bar');
      skin(); ov.classList.remove('hidden');
      const st = Fishing.createState(params);
      const input = { x: 0.5, held: false };
      $('fish-zone').style.width = (params.boxWidth * 100) + '%';
      Art.fill($('fish-mark'), `[[fish_${params.fish.id}|${params.fish.emoji}]]`);
      $('fish-rarity').textContent = '??? · ' + RARITY[params.fish.rarity].name;
      $('fish-rarity').style.color = RARITY[params.fish.rarity].color;
      const move = e => {
        const r = bar.getBoundingClientRect();
        input.x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      };
      const down = e => { input.held = true; move(e); };
      const up = () => { input.held = false; };
      ov.addEventListener('pointermove', move);
      ov.addEventListener('pointerdown', down);
      window.addEventListener('pointerup', up);
      let last = performance.now();
      function frame(now) {
        const dt = Math.min(0.05, (now - last) / 1000); last = now;
        Fishing.step(st, dt, input);
        $('fish-zone').style.left = ((st.box - params.boxWidth / 2) * 100) + '%';
        $('fish-zone').classList.toggle('on', !!st.inside);
        $('fish-mark').style.left = (st.fish * 100) + '%';
        $('fish-mark').classList.toggle('back', st.target < st.fish);      // 魚圖朝右，往左游時翻面
        $('fish-prog-fill').style.width = Math.max(0, Math.min(1, st.progress)) * 100 + '%';
        if (st.result) {
          ov.classList.add('hidden');
          ov.removeEventListener('pointermove', move);
          ov.removeEventListener('pointerdown', down);
          window.removeEventListener('pointerup', up);
          resolve(st.result === 'win');
        } else requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
  }
  return { play };
})();
