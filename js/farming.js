// 務農邏輯（純資料，不碰畫面，方便測試）
const Farming = {
  indices(s, st) { return s.farm.map((t, i) => t.state === st ? i : -1).filter(i => i >= 0); },
  empty(s) { return this.indices(s, 'empty'); },
  sown(s) { return this.indices(s, 'sown'); },
  ready(s) { return this.indices(s, 'ready'); },
  seeds(s) { return Object.keys(CROPS).filter(c => (s.inventory['seed_' + c] || 0) > 0); },

  // 播種：把空地種滿（受種子數量限制），回傳種了幾塊
  sow(s, crop) {
    let n = 0;
    for (const i of this.empty(s)) {
      if ((s.inventory['seed_' + crop] || 0) <= 0) break;
      s.inventory['seed_' + crop]--;
      s.farm[i] = { state: 'sown', crop, growth: 0, bug: false, farmed: false };
      n++;
    }
    return n;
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
  // 收成：回傳 { crop: 數量 }
  harvest(s, farmBonus = 0) {
    const got = {};
    for (const i of this.ready(s)) {
      const c = s.farm[i].crop;
      let n = FARM.HARVEST_YIELD + Math.floor(farmBonus) + (Math.random() < farmBonus - Math.floor(farmBonus) ? 1 : 0);   // 小狗務農加成：額外產量
      if (Math.random() < TOOLS.hoe.double[s.tools.hoe - 1]) n *= 2;                                                       // 秘銀農具：雙倍收成
      got[c] = (got[c] || 0) + n;
      s.inventory['crop_' + c] = (s.inventory['crop_' + c] || 0) + n;
      s.farm[i] = { state: 'empty' };
    }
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
    for (const t of s.farm) {
      if (t.state !== 'sown') continue;
      if (!t.farmed && !t.bug && Math.random() < FARM.BUG_CHANCE) t.bug = true;
      if (!t.bug) t.growth += (t.farmed ? FARM.FARMED_GROWTH : FARM.NORMAL_GROWTH) * TOOLS.hoe.growth[s.tools.hoe - 1];
      t.farmed = false;
      if (t.growth >= this.need(t.crop)) t.state = 'ready';
    }
  },
  // 圖像階段 0 嫩芽 / 1 成長 / 2 開花 / 3 成熟
  stage(t) {
    if (t.state === 'ready') return 3;
    const k = t.growth / this.need(t.crop) + 1e-9;      // 依成長比例換圖
    return k >= 2 / 3 ? 2 : k >= 1 / 3 ? 1 : 0;
  }
};
