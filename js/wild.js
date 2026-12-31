// 每天早上重新長出來的東西：小狗挖掘點、山產（純資料邏輯，不碰畫面；位置由 World.syncWild 找空地決定）
// 存在 s.wild = { day, dig: { a, x, z } | null, items: [{ a, id, x, z }] }，a＝地圖（farm / forest）
const FORAGE = {      // season：0 春 1 夏 2 秋 3 冬。圖的代號是 forage_<id>，還沒有圖時先顯示表情符號
  bamboo:     { name: '春筍',     emoji: '🎋', season: 0 },
  strawberry: { name: '野草莓',   emoji: '🍓', season: 0 },
  blueberry:  { name: '野藍莓',   emoji: '🫐', season: 1 },
  honey:      { name: '野蜂蜜',   emoji: '🍯', season: 1 },
  matsutake:  { name: '松茸',     emoji: '🍄', season: 2 },
  chestnut:   { name: '山栗子',   emoji: '🌰', season: 2 },
  yam:        { name: '山藥',     emoji: '🍠', season: 3 },
  radish:     { name: '雪地蘿蔔', emoji: '🥕', season: 3 }
};
const WILD = {
  DIG_CHANCE: 0.4,                                  // 每天出現挖掘點的機率（一天最多一處）
  DIG_FOREST: 0.5,                                  // 出現在山林的比例，其餘在莊園
  DIG_LOOT: { wood: 28, ore: 22, seed: 20, feed: 15, none: 15 },      // 挖到什麼（比重）
  DIG_TIER: [65, 27, 8],                            // 木材、礦石的普通／稀有／傳說比重
  DIG_SEEDS: [['tomato', 'corn'], ['pumpkin', 'season'], ['starberry']],      // 種子由普通到稀有；season＝當季限定的隨便一種
  DIG_SEED_TIER: [50, 30, 20],                      // 種子的普通／稀有／傳說比重
  DIG_AMOUNT: [[1, 3], [1, 2], [1, 1]],             // 各稀有度一次挖到幾個
  HUNT: { EVERY: 3, NEAR: [20, 10, 4, 1.5], KEEN: 1.5, HELP: 60, LEAD: 7 },      // 小狗尋寶：隔幾天一次、離寶物多近會有反應、「敏銳」隊長的距離倍數、走幾秒還找不到就帶路、一次帶多遠
  COUNT: { farm: [0, 2], forest: [2, 5] },          // 每天每張地圖長幾個山產（最少、最多）
  GEM: { id: 'gem_dustruby', name: '塵紅玉', emoji: '💎', chance: 0.005, title: '幸運之神眷顧' },   // 極稀有、全遊戲只有一顆：每次挖掘先抽 0.5%；挖到後 s.flags.gem 記下，之後不再掉（無法販賣，只能兌換服裝，並得到稱號）
  CLUE_COST: 3                                    // 同一種山產幾份，換一則傳奇小狗消息
};
const Wild = {
  season: s => Math.floor((s.month - 1) / CONFIG.MONTHS_PER_SEASON) % 4,
  seasonForage(season) { const k = Object.keys(FORAGE).filter(x => FORAGE[x].season === season); return 'forage_' + k[Math.floor(Math.random() * k.length)]; },      // 當季山產隨便一種的背包代號
  dayKey: s => `${s.year}-${s.month}-${s.day}`,
  between: ([a, b]) => a + Math.floor(Math.random() * (b - a + 1)),
  pick(w) { const k = Object.keys(w); let x = Math.random() * k.reduce((a, i) => a + w[i], 0); for (const i of k) { x -= w[i]; if (x < 0) return i; } return k[k.length - 1]; },
  // 換日才重抽；同一天讀檔不會變
  ensure(s) {
    if (s.wild && s.wild.day === this.dayKey(s)) return false;
    const kinds = Object.keys(FORAGE).filter(k => FORAGE[k].season === this.season(s)), items = [];
    for (const a in WILD.COUNT) for (let n = this.between(WILD.COUNT[a]); n > 0; n--) items.push({ a, id: kinds[Math.floor(Math.random() * kinds.length)] });
    s.wild = { day: this.dayKey(s), dig: Math.random() < WILD.DIG_CHANCE ? { a: Math.random() < WILD.DIG_FOREST ? 'forest' : 'farm' } : null, items };
    return true;
  },
  // 撿起一個山產；回傳背包代號
  take(s, it) {
    const i = s.wild.items.indexOf(it); if (i < 0) return null;
    s.wild.items.splice(i, 1);
    const k = 'forage_' + it.id; s.inventory[k] = (s.inventory[k] || 0) + 1; return k;
  },
  // 從清單挑一種種子；'season' 換成當季限定的作物
  seedOf(s, list) { list = [].concat(list); const c = list[Math.floor(Math.random() * list.length)]; if (c !== 'season') return c; const L = Object.keys(CROPS).filter(k => CROPS[k].season === this.season(s)); return L[Math.floor(Math.random() * L.length)] || list[0]; },
  // ---------- 小狗尋寶：地上沒有標記，跟著隊長的反應找。沒找到就一直留著，找到之後隔 EVERY 天再來 ----------
  // 每天早上呼叫；時間到了就在莊園或山林藏一個（位置由 World.syncWild 找空地）
  hunt(s) {
    const d = Requests.day(s), H = s.hunt && typeof s.hunt === 'object' ? s.hunt : (s.hunt = { next: d + 1, spot: null });
    if (!H.spot && d >= H.next && s.party.length) { H.spot = { a: Math.random() < 0.5 ? 'forest' : 'farm' }; H.day = this.dayKey(s); }
    return H.spot;
  },
  // 離寶物多近：0 沒反應、1 歪頭張望、2 低頭一直聞、3 警戒、4 開始挖
  huntTier(dist, keen) { const k = keen ? WILD.HUNT.KEEN : 1; return WILD.HUNT.NEAR.filter(n => dist < n * k).length; },
  // 挖出寶物：和挖掘點一樣的內容，但不會落空，稀有度高一級（飼料換成零食）
  digHunt(s) {
    if (!s.hunt || !s.hunt.spot) return null;
    s.hunt = { next: Requests.day(s) + WILD.HUNT.EVERY, spot: null };
    if (!(s.flags && s.flags.gem) && Math.random() < WILD.GEM.chance) { (s.flags = s.flags || {}).gem = 1; s.inventory[WILD.GEM.id] = (s.inventory[WILD.GEM.id] || 0) + 1; return { key: WILD.GEM.id, n: 1, tier: 3 }; }
    const { none, ...loot } = WILD.DIG_LOOT, kind = this.pick(loot);
    const tier = kind === 'feed' ? 0 : Math.min(2, 1 + +this.pick(kind === 'seed' ? WILD.DIG_SEED_TIER : WILD.DIG_TIER)), key = kind === 'feed' ? 'treat' : kind === 'seed' ? 'seed_' + this.seedOf(s, WILD.DIG_SEEDS[tier]) : kind + '_' + ['common', 'rare', 'legend'][tier], n = kind === 'feed' ? 1 : this.between(WILD.DIG_AMOUNT[tier]);
    s.inventory[key] = (s.inventory[key] || 0) + n; return { key, n, tier };
  },
  // 挖掘；回傳 { key, n, tier }，什麼都沒有時 key 是 null
  dig(s) {
    if (!s.wild.dig) return null;
    s.wild.dig = null;
    if (!(s.flags && s.flags.gem) && Math.random() < WILD.GEM.chance) { (s.flags = s.flags || {}).gem = 1; s.inventory[WILD.GEM.id] = (s.inventory[WILD.GEM.id] || 0) + 1; return { key: WILD.GEM.id, n: 1, tier: 3 }; }
    const kind = this.pick(WILD.DIG_LOOT); if (kind === 'none') return { key: null, n: 0 };
    if (kind === 'feed') { const n = this.between([1, 2]); s.inventory.feed = (s.inventory.feed || 0) + n; return { key: 'feed', n, tier: 0 }; }
    const tier = +this.pick(kind === 'seed' ? WILD.DIG_SEED_TIER : WILD.DIG_TIER), key = kind === 'seed' ? 'seed_' + this.seedOf(s, WILD.DIG_SEEDS[tier]) : kind + '_' + ['common', 'rare', 'legend'][tier], n = this.between(WILD.DIG_AMOUNT[tier]);
    s.inventory[key] = (s.inventory[key] || 0) + n; return { key, n, tier };
  },
  // 餵山產的信賴度：和小狗同一季的比較高
  feedGain: (dogId, id) => DOG_BY_ID[dogId].season === FORAGE[id].season ? DOG_RULES.FEED_FORAGE_SEASON : DOG_RULES.FEED_FORAGE,
  // 這位村民還有哪些你沒聽過的傳奇小狗消息
  freshClues(s, npcId) { const k = NPCS[npcId].kind; return DOGS.filter(d => d.legend && !Dogs.owned(s, d.id) && !s.hints[d.id] && (k === 'any' || k === 'season' || d.trigger === k)); },
  trade(s, npcId, id) {
    const key = 'forage_' + id, pool = this.freshClues(s, npcId);
    if (!pool.length || (s.req?.list?.length?Requests.available(s,key):s.inventory[key]||0) < WILD.CLUE_COST) return null;
    s.inventory[key] -= WILD.CLUE_COST; if (!s.inventory[key]) delete s.inventory[key];
    const d = pool[Math.floor(Math.random() * pool.length)]; Dogs.addHint(s, d.id); return d;
  }
};
