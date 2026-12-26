// 務農邏輯（純資料，不碰畫面，方便測試）
const Farming = {
  indices(s, st) { return s.farm.map((t, i) => t.state === st ? i : -1).filter(i => i >= 0); },
  empty(s) { return this.indices(s, 'empty'); },
  sown(s) { return this.indices(s, 'sown'); },
  ready(s) { return this.indices(s, 'ready'); },
  inSeason: (s, c) => CROPS[c].season === undefined || CROPS[c].season === Wild.season(s),
  // 現在種得下去的種子（背包裡有、而且是當季或全年的）
  seeds(s) { return Object.keys(CROPS).filter(c => (s.inventory['seed_' + c] || 0) > 0 && this.inSeason(s, c)); },
  // 不是當季、先留著的種子
  idleSeeds(s) { return Object.keys(CROPS).filter(c => (s.inventory['seed_' + c] || 0) > 0 && !this.inSeason(s, c)); },

  // 在第 i 塊種一顆；種不了（不是空地、沒種子、不是當季）回傳 false
  plant(s, i, crop, bonus = Dogs.partyStats(s)) {
    if (!s.farm[i] || s.farm[i].state !== 'empty' || (s.inventory['seed_' + crop] || 0) <= 0 || !this.inSeason(s, crop)) return false;
    s.inventory['seed_' + crop]--;
    if (SHOP.seeds[crop] && Math.random() < bonus.saveSeed) s.inventory['seed_' + crop]++;
    s.farm[i] = { state: 'sown', crop, growth: 0, bug: false, farmed: false };
    return true;
  },
  // 播種：把空地種滿（受種子數量限制），回傳種了幾塊
  sow(s, crop, bonus = Dogs.partyStats(s)) { return this.empty(s).filter(i => this.plant(s, i, crop, bonus)).length; },
  // 旁邊（上下左右）的田：[塊的編號]
  beside(s, i) {
    const P = FIELD.plots(FIELD.level(s.farm.length)); if (!P[i]) return [];
    const [c, r] = P[i]; return P.slice(0, s.farm.length).map((p, k) => Math.abs(p[0] - c) + Math.abs(p[1] - r) === 1 ? k : -1).filter(k => k >= 0);
  },
  // 旁邊的向日葵讓這塊每晚多長幾點（不累加；向日葵自己不受影響）
  boost(s, i) {
    if (CROPS[s.farm[i].crop].boost) return 0;
    return Math.max(0, ...this.beside(s, i).map(k => { const t = s.farm[k]; return t.state !== 'empty' && CROPS[t.crop] && CROPS[t.crop].boost || 0; }));
  },
  // 務農（耕田→澆水→捉蟲）：清除蟲害並標記今天已照顧
  // 本次務農實際處理的田：受農具等級限制，優先處理還沒照顧過的
  tendTargets(s, cap) {
    const all = this.sown(s);
    return all.filter(i => !s.farm[i].farmed).concat(all.filter(i => s.farm[i].farmed)).slice(0, cap);
  },
  tend(s, list) {
    list.forEach(i => { s.farm[i].bug = false; s.farm[i].farmed = true; });
    return list.length;
  },
  // 值日小狗的早晨：各自照顧幾塊田（澆水＋捉蟲，等於玩家務農一次），有蟲害的先顧。睡覺換日後呼叫一次
  // 結果留在 s.help = { day, by: [[小狗id, 塊數, 捉到幾隻蟲]], left: 還沒照顧的塊數 }，給早上的提示和田邊的動作用
  help(s) {
    const todo = this.sown(s).filter(i => !s.farm[i].farmed).sort((a, b) => (s.farm[b].bug ? 1 : 0) - (s.farm[a].bug ? 1 : 0)), by = [];
    for (const id of Dogs.helpers(s)) {
      const list = todo.splice(0, Dogs.helpPlots(s, id)); if (!list.length) break;
      const bugs = list.filter(i => s.farm[i].bug).length; this.tend(s, list); by.push([id, list.length, bugs]);
    }
    s.help = { day: `${s.year}-${s.month}-${s.day}`, by, left: todo.length };
    return s.help;
  },
  // 還會越長越多的作物（地瓜還沒長到最大）
  growing(s, i) { const t = s.farm[i]; return t.state === 'ready' && (t.fat || 0) < (CROPS[t.crop].fatten || 0); },
  // 採第 i 塊：回傳 { crop, n 個數, again 還會再長 }。bumper＝大豐收，多 1 份；extra＝連採多的份數
  pick(s, i, farmBonus = Dogs.partyStats(s), bumper = false, extra = 0) {
    const t = s.farm[i]; if (!t || t.state !== 'ready') return null;
    const c = t.crop, C = CROPS[c];
    let n = FARM.HARVEST_YIELD + (t.fat || 0) + (bumper ? 1 : 0);
    if (Math.random() < TOOLS.hoe.double[s.tools.hoe - 1]) n *= 2;                                                       // 秘銀農具：雙倍收成
    const rate = typeof farmBonus === 'number' ? farmBonus : farmBonus.farm + (t.cut ? farmBonus.repeat : 0);
    if (Math.random() < Math.min(.45, rate)) n++;
    n += extra; s.inventory['crop_' + c] = (s.inventory['crop_' + c] || 0) + n;
    const again = C.times > 1 && (t.cut || 0) + 1 < C.times;      // 草莓：收完留在田裡再長
    s.farm[i] = again ? { state: 'sown', crop: c, growth: this.need(c) - C.regrow, bug: false, farmed: false, cut: (t.cut || 0) + 1 } : { state: 'empty' };
    return { crop: c, n, again };
  },
  // 一次收全部：回傳 { crop: 數量 }。list 沒給就是所有成熟的
  harvest(s, farmBonus = Dogs.partyStats(s), bumper = false, list = this.ready(s)) {
    const got = {};
    for (const i of list) { const r = this.pick(s, i, farmBonus, bumper); if (r) got[r.crop] = (got[r.crop] || 0) + r.n; }
    return got;
  },
  // 成熟需要的成長點數；作物沒寫 grow 就用 FARM.RIPE_GROWTH
  need(crop) { return (CROPS[crop] && CROPS[crop].grow) || FARM.RIPE_GROWTH; },
  // 幾晚成熟：tended = 每天照顧，idle = 完全沒照顧（不算蟲害）
  nights(crop, hoeLv = 1) {
    const g = TOOLS.hoe.growth[hoeLv - 1], n = v => Math.ceil(this.need(crop) / (v * g) - 1e-9);
    return { tended: n(FARM.FARMED_GROWTH), idle: n(FARM.NORMAL_GROWTH) };
  },
  // 睡覺時結算成長
  nightly(s) {
    const bonus = Dogs.partyStats(s);
    const near = s.farm.map((t, i) => t.state === 'sown' ? this.boost(s, i) : 0);
    s.farm.forEach((t, i) => {
      if (t.state === 'ready' && this.growing(s, i)) t.fat = (t.fat || 0) + 1;
      if (t.state !== 'sown') return;
      if (!t.farmed && !t.bug && !CROPS[t.crop].noBug && Math.random() < FARM.BUG_CHANCE * (1 - bonus.pest)) t.bug = true;
      const early = !t.cut && !t.firstNight && !t.growth && !t.bug && Math.random() < bonus.grow;
      t.firstNight = true;
      if (!t.bug) t.growth += (early ? 2 : 1) * ((t.farmed ? FARM.FARMED_GROWTH : FARM.NORMAL_GROWTH) + near[i]) * TOOLS.hoe.growth[s.tools.hoe - 1];
      t.farmed = false;
      if (t.growth >= this.need(t.crop)) t.state = 'ready';
    });
  },
  // 圖像階段 0 嫩芽 / 1 成長 / 2 開花 / 3 成熟
  stage(t) {
    if (t.state === 'ready') return 3;
    const k = t.growth / this.need(t.crop) + 1e-9;      // 依成長比例換圖
    return k >= 2 / 3 ? 2 : k >= 1 / 3 ? 1 : 0;
  }
};
