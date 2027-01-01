// 每月小狗大賽規則（純資料邏輯）
const CONTEST = {
  THEMES: [
    { id: 'farm',   name: '務農達人賽',     icon: '🌾' },
    { id: 'fish',   name: '釣魚王大賽',     icon: '🎣' },
    { id: 'patrol', name: '山林野性大賽',   icon: '⛰️' },
    { id: 'trust',  name: '最高信賴度親密賽', icon: '💖' }
  ],
  DAY: 15,                 // 每月第 15 天
  WIN_TARGET: 10,          // 連勝 10 個月 → 傳奇釣竿
  ABILITY_FLOOR: 0.2,      // 非專長小狗的底子，避免分數為 0
  HONOR_BONUS: 12,         // 榮譽稱號加成（分）
  RANDOM_PCT: 0.10,        // 自動比賽的臨場發揮：隨機，最高 +10%（幸運性格 ×1.5）
  PLAY_PCT: 0.20, PLAY_PCT_LUCKY: 0.25,      // 自己操作：照小遊戲的表現，最高 +20%（幸運性格 +25%）
  OPP_BASE: 20, OPP_PER_STREAK: 4, OPP_PER_MONTH: 0.5,   // 對手強度：隨連勝與月份溫和提升
  OPP_NAMES: ['隔壁村的柴犬', '山下的牧羊犬', '商隊的哈士奇', '鎮上的柯基', '路過的黃金獵犬', '神祕的黑犬'],
  OPP_DOGS: ['shiba_sakura', 'collie_basket', 'husky_scarf', 'corgi_straw', 'retriever_sun', 'bernese_barrel'],      // 對手的圖，順序對應 OPP_NAMES
  RODS: { BOX: 0.05, SEARCH: 0.20, LEGEND_DOG_MULT: 2 }   // 傳奇釣竿效果
};

const Contest = {
  badge: t => `[[contest_${t.id}_badge|${t.icon}]]`,      // 主題盾徽；圖還沒載入時用原本的表情
  absMonth: s => (s.year - 1) * CONFIG.MONTHS_PER_YEAR + s.month - 1 + (s.calAdd || 0),      // calAdd：換過曆法的舊存檔，見 state.js
  theme(s) { return CONTEST.THEMES.find(t => t.id === s.contest.theme); },
  // 每月月初預告主題。回傳 true 表示這是新的一個月（剛抽出新主題）
  ensure(s) {
    const m = this.absMonth(s);
    if (s.contest && s.contest.absMonth === m) return false;
    const t = CONTEST.THEMES[Math.floor(Math.random() * CONTEST.THEMES.length)];
    s.contest = { absMonth: m, theme: t.id, done: false, won: null };
    return true;
  },
  isContestDay: s => s.day === CONTEST.DAY,
  // 不能參賽的原因（可以參賽時回傳 null）
  reason(s) {
    if (s.day !== CONTEST.DAY) return `比賽在每月 ${CONTEST.DAY} 日晚上舉行（今天是 ${s.day} 日）`;
    if (s.contest.done) return '這個月的比賽已經結束了';
    if (s.hour < 18) return '要等到晚上 18:00 才開賽';
    if (s.hour >= 22) return '比賽時間已過';
    if (!s.dogs.length) return '需要有小狗才能參賽';
    return null;
  },
  canEnter(s) { return !this.reason(s); },
  // 參賽能力值（依主題）：只看小狗的基礎能力，信賴度與榮譽另外計算
  ability(s, dogId, themeId) {
    const b = DOG_BY_ID[dogId].stats, d = Dogs.owned(s, dogId);
    if (themeId === 'farm') return b.farm || 0;
    if (themeId === 'fish') return (b.fishRarity || 0) + (b.fishBox || 0) * 1.5;
    if (themeId === 'patrol') return b.patrol || 0;
    return d.trust / 100;
  },
  // 分數 =（能力值 × 信賴度倍率）+ 榮譽稱號加成，再加臨場發揮。
  // luck：自動比賽是 0～1 的隨機數；play 為 true 時是小遊戲的表現 0～1（js/contestgame.js）
  score(s, dogId, themeId, luck = Math.random(), play = false) {
    const d = Dogs.owned(s, dogId);
    const raw = this.ability(s, dogId, themeId) + CONTEST.ABILITY_FLOOR;
    const trustMult = 0.5 + d.trust / 100;
    const sub = raw * 100 * trustMult + (d.honor ? CONTEST.HONOR_BONUS : 0);
    return Math.round(sub * (1 + luck * this.maxPct(d, play)) * 10) / 10;
  },
  maxPct: (d, play) => d.trait === 'lucky' ? (play ? CONTEST.PLAY_PCT_LUCKY : CONTEST.RANDOM_PCT * 1.5) : play ? CONTEST.PLAY_PCT : CONTEST.RANDOM_PCT,
  // 分數的組成：養成（能力 × 信賴度）、稱號。臨場＝總分減掉這兩項
  parts(s, dogId, themeId) { const d = Dogs.owned(s, dogId); return { grow: Math.round((this.ability(s, dogId, themeId) + CONTEST.ABILITY_FLOOR) * 100 * (0.5 + d.trust / 100) * 10) / 10, title: d.honor ? CONTEST.HONOR_BONUS : 0 }; },
  opponent(s, rnd = Math.random()) {
    const base = CONTEST.OPP_BASE + CONTEST.OPP_PER_STREAK * s.streak + CONTEST.OPP_PER_MONTH * this.absMonth(s);
    const i = Math.floor(Math.random() * CONTEST.OPP_NAMES.length);
    return { name: CONTEST.OPP_NAMES[i], dog: CONTEST.OPP_DOGS[i],
             score: Math.round(base * (0.9 + rnd * 0.2) * 10) / 10 };
  },
  // 比賽結算（會修改存檔）：回傳結果摘要。perf：小遊戲的表現 0～1，自動比賽不用給
  resolve(s, dogId, perf = null) {
    const themeId = s.contest.theme, d = Dogs.owned(s, dogId);
    const play = perf !== null, player = play ? this.score(s, dogId, themeId, perf, true) : this.score(s, dogId, themeId), opp = this.opponent(s);
    const win = player >= opp.score;
    const res = { dogId, theme: themeId, player, opp, win, gold: 0, newHonor: false, rod: false, parts: this.parts(s, dogId, themeId), perf, pct: play ? perf * this.maxPct(d, true) : 0, streakBefore: s.streak };
    s.contest.done = true; s.contest.won = win;
    if (win) {
      s.streak++;
      res.newHonor = !d.honor; d.honor = true;
      res.gold = 100 + 20 * s.streak;
      if (s.streak >= CONTEST.WIN_TARGET && !s.flags.legendRod) { s.flags.legendRod = true; res.rod = true; }
    } else { s.streak = 0; res.gold = 20; }
    if(typeof Books!=='undefined')Books.mark(s,'大賽');
    s.gold += res.gold;
    res.streak = s.streak;
    return res;
  },
  // 睡覺前：第 15 天沒參賽視同棄賽，連勝歸零
  endOfDay(s) {
    if (s.day === CONTEST.DAY && !s.contest.done) {
      s.contest.done = true; s.contest.won = false;
      if (s.streak > 0 || true) { s.streak = 0; s.flags.missed = true; }
    }
  }
};
