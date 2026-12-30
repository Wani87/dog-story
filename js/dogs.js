// 小狗圖鑑資料、遇見規則、夜間互動規則（純資料邏輯，不碰畫面）
// 能力值為「滿」數值：farm=收成額外產量機率、fishRarity=稀有魚機率、fishBox=判定框加寬、patrol=額外掉落率
const DOGS = [
  // 春
  { id: 'shiba_sakura', name: '櫻花柴犬', season: 0, trigger: 'farm',  legend: false, acc: '🌸', c: { body: '#f0b46a', belly: '#fff0d4', ear: '#c47a3a', leg: '#f3c88a', tail: '#e8a85c' }, stats: { farm: 0.25 } },
  { id: 'poodle_wreath', name: '花環貴賓', season: 0, trigger: 'fish',  legend: false, acc: '🌼', c: { body: '#f6e3d0', belly: '#ffffff', ear: '#e7c3a4', leg: '#fff1e2', tail: '#eed2b8' }, stats: { fishRarity: 0.12, fishBox: 0.04 } },
  // 夏
  { id: 'corgi_straw', name: '草帽柯基', season: 1, trigger: 'fish',  legend: false, acc: '👒', c: { body: '#ee9b4d', belly: '#fff6e6', ear: '#b86a2b', leg: '#f6c58f', tail: '#e08a3f' }, stats: { fishBox: 0.08, fishRarity: 0.08 } },
  { id: 'retriever_sun', name: '向日葵黃金獵犬', season: 1, trigger: 'patrol', legend: false, acc: '🌻', c: { body: '#f2c46a', belly: '#fff3cf', ear: '#d19a3c', leg: '#f7d792', tail: '#e9b650' }, stats: { patrol: 0.3 } },
  // 秋
  { id: 'collie_basket', name: '竹簍邊境牧羊犬', season: 2, trigger: 'patrol', legend: false, acc: '🧺', c: { body: '#4a4a52', belly: '#ffffff', ear: '#2f2f36', leg: '#6a6a74', tail: '#3b3b42' }, stats: { patrol: 0.35 } },
  { id: 'akita_leaf', name: '楓葉秋田犬', season: 2, trigger: 'farm',  legend: false, acc: '🍁', c: { body: '#d98a4a', belly: '#fff0dc', ear: '#a85d2a', leg: '#e8a874', tail: '#cf7a3a' }, stats: { farm: 0.35 } },
  // 冬
  { id: 'husky_scarf', name: '紅圍巾哈士奇', season: 3, trigger: 'patrol', legend: false, acc: '🧣', c: { body: '#8a95a3', belly: '#ffffff', ear: '#5b6674', leg: '#b6bfca', tail: '#7a8593' }, stats: { patrol: 0.4 } },
  { id: 'samoyed_snow', name: '雪球薩摩耶', season: 3, trigger: 'fish',  legend: false, acc: '⛄', c: { body: '#f4f8fb', belly: '#ffffff', ear: '#d6e0ea', leg: '#ffffff', tail: '#e8eef4' }, stats: { fishBox: 0.1, fishRarity: 0.1 } },
  // 傳奇
  { id: 'rainbow_hound', name: '彩虹獵犬', season: 0, trigger: 'fish', legend: true, acc: '🌈', c: { body: '#e9b6f0', belly: '#fff4ff', ear: '#8fc7ff', leg: '#ffe48a', tail: '#9be8b4' }, stats: { fishRarity: 0.25, fishBox: 0.1 },
    clue: '春天在瀑布潭邊釣魚時，似乎有彩色的光閃過…' },
  { id: 'moon_dog', name: '月光犬', season: 1, trigger: 'farm', legend: true, acc: '🌙', c: { body: '#dfe6ff', belly: '#ffffff', ear: '#aab6f0', leg: '#f1f4ff', tail: '#c8d2ff' }, stats: { farm: 0.7 },
    clue: '夏夜的田裡，有人看見銀白色的影子在田間跳躍…' },
  { id: 'thunder_wolf', name: '雷霆狼犬', season: 3, trigger: 'patrol', legend: true, acc: '⚡', c: { body: '#5a6fb5', belly: '#dfe8ff', ear: '#2f3f80', leg: '#7a8fd5', tail: '#4658a0' }, stats: { patrol: 0.8 },
    clue: '冬天巡山時，深處傳來雷鳴般的犬吠…' }
];
const DOG_BY_ID = Object.fromEntries(DOGS.map(d => [d.id, d]));
const TRIGGER_NAMES = { farm: '務農', fish: '釣魚', patrol: '巡山' };
const DOG_RULES = {
  WILD_CHANCE: 0.05,       // 一般犬遇見率：同一季、同一種工作的一般犬加起來算，狗變多也不會幾天就收集完
  WILD_HINT: 0.10,         // 其中有聽過情報的：合計提高到這麼高，而且遇到的就是有情報的那幾隻
  LEGEND_BASE: 0.001,      // 傳奇犬沒有情報時的遇見率（每隻）
  HINT_CHANCE: 0.03,       // 傳奇犬有情報且季節/動作符合時（每隻）
  STARTER: 'shiba_sakura', // 第一天務農必遇見
  CABIN_BONUS: 3,          // 原木小狗屋：每日上限額外 +3
  DAILY_CAP: 15,           // 每隻小狗每天互動可獲得的信賴度上限
  PLAY: 5, PET: 1, TUG: 2, FEED_CROP: 6, FEED_FISH: 8,      // PLAY＝白天丟球一場；TUG＝白天拔河，不花時間，每隻每天加一次
  FEED_FORAGE: 7, FEED_FORAGE_SEASON: 15,   // 山產：一般／和小狗同一季
  FEED_PET: 12,            // 寵物飼料（小狗挖到的）
  TREAT_GAIN: 12           // 高級狗零食（Step 4 販售），可突破每日上限
};

// 性格詞條（領養時隨機賦予）與異色機率
const TRAITS = {
  greedy:   { name: '貪吃', icon: '🍖', desc: '餵食時信賴度 +50%' },
  diligent: { name: '勤奮', icon: '💪', desc: '務農與巡山工作能力 +5%' },
  keen:     { name: '敏銳', icon: '👁️', desc: '釣魚能力 +5%' },
  lucky:    { name: '幸運', icon: '🍀', desc: '比賽臨場發揮上限提高（自己操作 25%、自動 15%）；野生小狗遇見率 ×1.5，散步傳說權重 3%' }
};
const SHINY_CHANCE = 0.05;
// 隊伍：最多帶 5 隻。能力加成合併方式＝「遞減加總」：
// 每一項能力各自由高到低排序，第 1 名算 100%、其後依序 30%、15%、10%、5%
const PARTY = { MAX: 5, WEIGHTS: [1, .30, .15, .10, .05] };

// 值日小狗：每天早上先幫忙照顧一部分農田。每隻顧「務農能力 × PER」塊（四捨五入，最少 1 塊），留守的多顧 HOME 塊
const HELP = { SLOTS: 3, PER: 6, HOME: 1 };
// 遇狗有跡可循（只管一般犬，務農／釣魚／巡山各記各的）：連續 STEPS[0] 次沒遇到看見腳印、STEPS[1] 次聽到叫聲、SURE 次一定遇到
const TRAIL = { STEPS: [30, 45], BONUS: [0.03, 0.10], SURE: 60,      // 91 隻時的數值：第 30 天約 12 隻、一年約 75 隻，用 dev_tools/pace.js 估
  TEXT: ['🐾 地上有新的小腳印…好像有誰來過', '🐾 草叢裡傳來小小的叫聲…牠就在附近！'], SHORT: ['🐾 有新腳印', '🐾 草叢有叫聲'] };

const WORK = {
  shiba_sakura: {"farm":0.12,"saveSeed":0.04},
  akita_leaf: {"farm":0.14,"pest":0.1},
  moon_dog: {"grow":0.1,"pest":0.16,"farm":0.07},
  bichon_clover: {"saveSeed":0.08,"farm":0.06},
  maltese_spring: {"pest":0.18,"saveSeed":0.03},
  bichon_strawberry: {"repeat":0.09,"farm":0.06},
  pug_bee: {"farm":0.16},
  corgi_watermelon: {"repeat":0.08,"pest":0.1},
  bernese_barrel: {"farm":0.12,"grow":0.04},
  pomeranian_xmas: {"saveSeed":0.07,"grow":0.03},
  qilin_crimson: {"farm":0.18,"pest":0.14,"saveSeed":0.03},
  westie_lily: {"pest":0.2},
  schnauzer_tulip: {"saveSeed":0.06,"pest":0.1},
  chihuahua_flower: {"grow":0.06,"saveSeed":0.03},
  bichon_rabbit: {"grow":0.06,"farm":0.04},
  boston_soda: {"grow":0.05,"pest":0.08},
  chihuahua_pineapple: {"repeat":0.1,"saveSeed":0.02},
  samoyed_sailor: {"pest":0.16,"farm":0.06},
  dachshund_shell: {"saveSeed":0.09},
  kai_chestnut: {"farm":0.15,"repeat":0.03},
  bulldog_pumpkin: {"repeat":0.12},
  akita_ginkgo: {"grow":0.07},
  pomeranian_squirrel: {"saveSeed":0.07,"farm":0.08},
  pyrenees_snow: {"pest":0.18,"grow":0.03},
  bichon_snowman: {"grow":0.05,"repeat":0.05},
  shihtzu_gingerbread: {"repeat":0.08,"saveSeed":0.05},
  yorkie_newyear: {"saveSeed":0.06,"grow":0.04},
  spirit_sakura: {"repeat":0.14,"grow":0.05,"farm":0.08},
  spirit_sun: {"grow":0.09,"farm":0.12,"repeat":0.05},
  spirit_pumpkin: {"saveSeed":0.12,"repeat":0.08,"pest":0.1},
  poodle_wreath: {"fishBox":0.03,"fishRarity":0.06},
  corgi_straw: {"slow":0.05,"fishBox":0.02},
  samoyed_snow: {"slow":0.07,"line":0.04},
  rainbow_hound: {"fishRarity":0.16,"fishBox":0.03,"line":0.05},
  beagle_spring: {"fishRarity":0.12,"fishBox":0.01},
  pomeranian_spring: {"fishBox":0.04,"line":0.03},
  maltese_strawberry: {"fishRarity":0.14},
  jrt_sailor: {"fishBox":0.04,"slow":0.02},
  cavalier_beret: {"fishRarity":0.1,"line":0.05},
  schnauzer_earmuff: {"line":0.09,"fishBox":0.02},
  unicorn_crystal: {"fishBox":0.05,"line":0.08,"fishRarity":0.06},
  fox_three: {"fishRarity":0.15,"patrol":0.08,"slow":0.04},
  papillon_daisy: {"fishBox":0.04,"fishRarity":0.04},
  cocker_cherry: {"extraFish":0.05,"fishRarity":0.06},
  shiba_rain: {"line":0.08,"slow":0.03},
  labrador_sprout: {"extraFish":0.06,"fishBox":0.01},
  dalmatian_wave: {"slow":0.08},
  labrador_rescue: {"line":0.12},
  bullterrier_dive: {"fishRarity":0.11,"slow":0.03},
  poodle_mango: {"slow":0.06,"fishRarity":0.05},
  scottie_mushroom: {"fishRarity":0.09,"extraFish":0.04},
  cocker_caramel: {"fishBox":0.03,"extraFish":0.03},
  rottweiler_coffee: {"extraFish":0.06,"line":0.03},
  beagle_harvest: {"extraFish":0.08},
  malamute_aurora: {"fishRarity":0.12,"slow":0.03},
  newfoundland_hearth: {"line":0.1,"slow":0.02},
  poodle_cocoa: {"line":0.08,"extraFish":0.03},
  frenchie_penguin: {"slow":0.06,"extraFish":0.03},
  spirit_ocean: {"extraFish":0.09,"fishRarity":0.1,"fishBox":0.02},
  spirit_frost: {"slow":0.1,"line":0.06,"fishBox":0.02},
  retriever_sun: {"patrol":0.14,"guard":0.06},
  collie_basket: {"grade":0.12,"patrol":0.07},
  husky_scarf: {"lead":0.05,"guard":0.08},
  thunder_wolf: {"lead":0.07,"patrol":0.14,"guard":0.06},
  shiba_bandana: {"lead":0.04,"patrol":0.08},
  dachshund_spring: {"grade":0.1,"guard":0.06},
  frenchie_goggles: {"guard":0.14,"lead":0.02},
  beagle_acorn: {"grade":0.14,"patrol":0.06},
  pomeranian_pinecone: {"patrol":0.12,"star":0.01},
  deer_forest: {"grade":0.16,"guard":0.1,"star":0.01},
  dachshund_plaid: {"grade":0.12,"lead":0.03},
  clockwork_astral: {"lead":0.06,"star":0.02,"grade":0.08},
  sheltie_lavender: {"guard":0.12,"star":0.01},
  chow_peach: {"guard":0.16},
  collie_apple: {"lead":0.05,"grade":0.06},
  oldenglish_cotton: {"guard":0.12,"patrol":0.07},
  italiangreyhound_lemon: {"lead":0.06},
  basset_hawaii: {"star":0.02,"grade":0.05},
  husky_ice: {"patrol":0.15,"lead":0.02},
  aussie_surf: {"star":0.02,"guard":0.05},
  roughcollie_wheat: {"grade":0.1,"star":0.01},
  saintbernard_maple: {"guard":0.15,"patrol":0.04},
  doberman_forest: {"grade":0.17},
  cardigan_yam: {"patrol":0.17},
  retriever_reindeer: {"star":0.02,"patrol":0.06},
  saintbernard_santa: {"guard":0.12,"grade":0.08},
  gsd_cedar: {"lead":0.05,"star":0.01},
  japanesespitz_ice: {"star":0.03},
  spirit_butterfly: {"star":0.03,"guard":0.1,"grade":0.06},
  spirit_maple: {"guard":0.2,"lead":0.04,"grade":0.08},
  spirit_galaxy: {"patrol":0.2,"grade":0.1,"star":0.01},
};
const WORK_CAP = {"farm":0.35,"saveSeed":0.2,"pest":0.45,"grow":0.18,"repeat":0.28,"fishBox":0.08,"fishRarity":0.3,"slow":0.15,"line":0.2,"extraFish":0.15,"patrol":0.4,"grade":0.35,"lead":0.1,"guard":0.35,"star":0.05};
const WORK_NAME = {"farm":"加收","saveSeed":"省種","pest":"防蟲","grow":"促長","repeat":"續收","fishBox":"框寬","fishRarity":"尋魚","slow":"緩游","line":"穩線","extraFish":"加魚","patrol":"拾取","grade":"鑑材","lead":"領路","guard":"護包","star":"尋星"};
// 一起長大的日子。相處日和信賴只增不減，階段由兩者推算，不另存解鎖旗標。
const DOG_GROWTH = [
  { name: '初次相遇', trust: 0, days: 0 },
  { name: '漸漸熟悉', trust: 15, days: 3 },
  { name: '有了默契', trust: 40, days: 8 },
  { name: '心意相通', trust: 65, days: 14 },
  { name: '最好的朋友', trust: 100, days: 24 }
];
const Dogs = {
  restoreDays(d) {
    if (!Number.isSafeInteger(d.togetherDays) || d.togetherDays < 0) d.togetherDays = 0;
    if (!d.togetherDays || typeof d.togetherLast !== 'string' || !/^\d+-\d+-\d+$/.test(d.togetherLast)) delete d.togetherLast;
  },
  growth(d) {
    const days = d.togetherDays || 0;
    let stage = 0;
    for (const [i, step] of DOG_GROWTH.entries()) {
      if (days >= step.days || d.trust >= step.trust) stage = i;
    }
    return { days, stage, name: DOG_GROWTH[stage].name, next: DOG_GROWTH[stage + 1] };
  },
  together(s, id) {
    const d = this.owned(s, id), today = `${s.year}-${s.month}-${s.day}`;
    if (!d || d.togetherLast === today) return;
    const priorStage=this.growth(d).stage;
    d.togetherDays = (d.togetherDays || 0) + 1;
    if (this.growth(d).stage>priorStage && !(s.grew ||= []).includes(id)) s.grew.push(id);
    d.togetherLast = today;
  },
  rollExtras() {
    const keys = Object.keys(TRAITS);
    return { trait: keys[Math.floor(Math.random() * keys.length)], shiny: !!CONFIG.SHINY_ENABLED && Math.random() < SHINY_CHANCE };
  },
  // 顯示用名字前綴與詞條文字
  isShiny(d) { return !!(CONFIG.SHINY_ENABLED && d && d.shiny); },
  prefix(d) { const sh = Dogs.isShiny(d); return (sh ? '✨' : '') + (d.honor ? '👑' : '') + (sh || d.honor ? ' ' : ''); },
  traitText(d) { const t = TRAITS[d.trait]; return t ? `${t.icon}${t.name}` : ''; },
  owned(s, id) { return s.dogs.find(d => d.id === id) || null; },
  // 小狗目前的實際能力（信賴度每 +10 → 能力 +10%；榮譽稱號 +20%，Step 5 使用）
  stats(s, id) {
    const d = this.owned(s, id), base = DOG_BY_ID[id].stats;
    const m = (1 + Math.floor(d.trust / 10) * 0.1) * (d.honor ? 1.2 : 1) * (s.flags && s.flags.moodDog === id ? 1.1 : 1) * (Surprise.celebrating(s, id) ? SURPRISE.ANNIV : 1);
    const dil = d.trait === 'diligent' ? 1.15 : 1, keen = d.trait === 'keen' ? 1.2 : 1;
    return { farm: (base.farm || 0) * m * dil, fishRarity: (base.fishRarity || 0) * m * keen,
             fishBox: (base.fishBox || 0) * m * keen, patrol: (base.patrol || 0) * m * dil };
  },
  // 隊伍成員（依加入順序，第 1 隻是隊長）；舊存檔沒有 party 時，用出戰犬補上
  presets(s) {
    const old=Array.isArray(s.teams)?s.teams:null;
    s.teams=['日常散步','農場幫手','釣魚時光','森林探險'].map((label,i)=>{
      const t=old?.[i], ids=Array.isArray(t?.ids)?t.ids:!old&&!i?s.party:[];
      const name=typeof t?.name==='string' ? t.name.trim().slice(0,16) : '';
      return {name:name||label,ids:[...new Set(ids)].filter(id=>typeof id==='string'&&this.owned(s,id)).slice(0,PARTY.MAX)};
    });
    return s.teams;
  },
  fixParty(s) {
    s.dogs = s.dogs.filter(d => DOG_BY_ID[d.id]);      // 舊存檔裡已移除的小狗（例如九尾狐犬）直接略過
    if (!Array.isArray(s.party)) s.party = s.activeDogId ? [s.activeDogId] : [];
    s.party = s.party.filter((id, i, a) => this.owned(s, id) && a.indexOf(id) === i).slice(0, PARTY.MAX);
    if (!s.party.length && s.dogs.length) s.party = [s.dogs[0].id];
    s.activeDogId = s.party[0] || null;
  },
  inParty(s, id) { return s.party.includes(id); },
  // 加入/移出隊伍；回傳訊息字串（失敗時）或 null
  toggleParty(s, id) {
    if (this.inParty(s, id)) {
      if (s.party.length <= 1) return '隊伍至少要帶 1 隻小狗';
      s.party = s.party.filter(x => x !== id);
    } else {
      if (s.party.length >= PARTY.MAX) return `隊伍最多 ${PARTY.MAX} 隻，先讓其他小狗留在家`;
      s.party.push(id);
    }
    s.activeDogId = s.party[0];
    return null;
  },
  workStats(s, id) {
    const d = this.owned(s, id), out = {};
    const base = 1 + Math.min(10, Math.floor(d.trust / 10)) * .03
      + .05 * [d.honor, s.flags?.moodDog === id, Surprise.celebrating(s, id)].filter(Boolean).length;
    for (const [key, value] of Object.entries(WORK[id])) {
      const trait = ['fishBox','fishRarity','slow','line','extraFish'].includes(key) ? 'keen' : 'diligent';
      out[key] = value * Math.min(1.5, base + (d.trait === trait ? .05 : 0));
    }
    return out;
  },
  partyStats(s) {
    const all = (s.party || []).map(id => this.workStats(s, id)), out = {};
    for (const [k, cap] of Object.entries(WORK_CAP)) {
      const values = all.map(d => d[k] || 0).sort((a,b) => b-a);
      out[k] = Math.min(cap, values.reduce((n,v,i) => n + v * PARTY.WEIGHTS[i], 0));
    }
    const f = Math.max(1, (out.fishBox/.08 + out.slow/.15 + out.line/.20)/1.5);
    for (const k of ['fishBox','slow','line']) out[k] /= f;
    return out;
  },
  addDog(s, id, extras) {
    if (this.owned(s, id)) return null;
    const x = extras || this.rollExtras();
    const d = { id, trust: 0, honor: false, trait: x.trait, shiny: !!x.shiny, met: [s.year, s.month, s.day] };      // met＝相遇的日子（相簿）
    d.togetherDays = 0;
    s.dogs.push(d);
    if (!Array.isArray(s.party)) s.party = [];
    if (s.party.length < PARTY.MAX) s.party.push(id);     // 新夥伴自動加入隊伍（滿 5 隻則留在家）
    s.activeDogId = s.party[0] || id;
    return d;
  },
  // 情報（村民對話、山產、委託會呼叫）：記錄小狗線索（傳奇犬、一般犬都用 s.hints）
  addHint(s, id) { s.hints[id] = true; },

  // ---------- 值日 ----------
  helpPlots(s, id) { return Math.max(1, Math.round(this.stats(s, id).farm * HELP.PER)) + (this.inParty(s, id) ? 0 : HELP.HOME); },
  // 今天誰值日：玩家指定過就照名單，沒有就自動挑照顧最多塊的 3 隻
  helpers(s) {
    if (Array.isArray(s.helpers)) return s.helpers.filter((id, i, a) => this.owned(s, id) && a.indexOf(id) === i).slice(0, HELP.SLOTS);
    return s.dogs.map((d, i) => [d.id, this.helpPlots(s, d.id), i]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).slice(0, HELP.SLOTS).map(x => x[0]);
  },
  // 加入／移出值日（從自動名單開始改）；回傳失敗訊息或 null
  toggleHelper(s, id) {
    const L = this.helpers(s);
    if (L.includes(id)) s.helpers = L.filter(x => x !== id);
    else { if (L.length >= HELP.SLOTS) return `一天最多 ${HELP.SLOTS} 隻值日，先讓其他小狗休息`; s.helpers = L.concat(id); }
    return null;
  },

  // ---------- 遇見野生小狗 ----------
  // 圖鑑和聊天用的線索文字：傳奇犬有自己的句子，一般犬由季節和工作組成
  clueText(d) { return d.clue || `${CONFIG.SEASONS[d.season]}天${{ farm: '務農', fish: '釣魚', patrol: '巡山' }[d.trigger]}的時候，有人在${{ farm: '田邊', fish: '溪邊', patrol: '山路上' }[d.trigger]}看過「${d.name}」。`; },
  // 這一季、這種工作還沒遇過的一般犬
  wildPool(s, action, seasonIdx) { return DOGS.filter(d => !d.legend && !d.storyOnly && !this.owned(s, d.id) && d.trigger === action && d.season === seasonIdx); },
  // 線索到哪一階：-1 沒有、0 腳印、1 叫聲
  trailStep(s, action, seasonIdx) {
    const n = (s.trail || {})[action] || 0; if (n < TRAIL.STEPS[0] || !this.wildPool(s, action, seasonIdx).length) return -1;
    return n >= TRAIL.STEPS[1] ? 1 : 0;
  },
  // 沒遇到就累積一次；累積夠了會多一點機會，第 SURE 次一定遇到
  followTrail(s, action, seasonIdx) {
    const pool = this.wildPool(s, action, seasonIdx); if (!pool.length) return null;
    const T = s.trail = s.trail || {}, n = T[action] = (T[action] || 0) + 1, step = n >= TRAIL.STEPS[1] ? 1 : n >= TRAIL.STEPS[0] ? 0 : -1;
    if (n < TRAIL.SURE && !(step >= 0 && Math.random() < TRAIL.BONUS[step])) return null;
    T[action] = 0; return pool[Math.floor(Math.random() * pool.length)];
  },

  // 執行務農/釣魚/巡山後呼叫，回傳遇到的小狗定義或 null。mult＝這次的機率倍數（巡山跟著腳印走時會變高）
  rollEncounter(s, action, seasonIdx, mult = 1) {
    if (action === 'farm' && !s.flags.starterDone && s.dogs.length === 0) {
      s.flags.starterDone = true;
      return DOG_BY_ID[DOG_RULES.STARTER];
    }
    const pool = DOGS.filter(d => !d.storyOnly && !this.owned(s, d.id) && d.trigger === action && d.season === seasonIdx);
    const wild = pool.filter(d => !d.legend), known = wild.filter(d => s.hints[d.id]);      // 有情報的一般犬會先遇到
    for (const d of pool) {
      let p = d.legend ? (s.hints[d.id] ? DOG_RULES.HINT_CHANCE : DOG_RULES.LEGEND_BASE) : !known.length ? DOG_RULES.WILD_CHANCE / wild.length : s.hints[d.id] ? DOG_RULES.WILD_HINT / known.length : 0;
      if (d.legend && action === 'fish' && s.flags.legendRod) p *= CONTEST.RODS.LEGEND_DOG_MULT;   // 傳奇釣竿
      if (s.party.some(pid => (this.owned(s, pid) || {}).trait === 'lucky')) p *= 1.5;                                                   // 幸運性格
      if (Math.random() < p * mult) { if (!d.legend && s.trail) s.trail[action] = 0; return d; }
    }
    return this.followTrail(s, action, seasonIdx);
  },

  // ---------- 夜間互動 ----------
  remainingToday(s, id) { return Math.max(0, DOG_RULES.DAILY_CAP + (s.deco && s.deco.cabin ? DOG_RULES.CABIN_BONUS : 0) - (s.dogDaily[id] || 0)); },
  // 摸摸：白天晚上都可以，不花時間；每隻每天第一次才加信賴度。回傳要顯示的文字
  pet(s, id) {
    this.together(s, id); // 即使信賴已滿，摸摸仍算相處。
    const d = this.owned(s, id), name = DOG_BY_ID[id].name, day = `${s.year}-${s.month}-${s.day}`, m = s.flags.petted = s.flags.petted || {};
    if (d.trust >= 100) return `🤚 摸摸 ${name}～ 牠對你的信賴已滿！`;
    if (m[id] === day) return `🤚 摸摸 ${name}～ 牠很開心（信賴度每天只加一次）`;
    const g = this.gainTrust(s, id, DOG_RULES.PET);
    if (!g) return `🤚 摸摸 ${name}～ 今天的信賴度已經加滿了`;
    m[id] = day; return `🤚 摸摸 ${name}　信賴度 +${g}`;
  },
  // 拔河：不花時間，贏或輸都一樣；每隻每天第一次才加信賴度（tugged 是選填，舊存檔沒有就當作還沒玩）
  tug(s, id) {
    this.together(s, id);
    const d = this.owned(s, id), day = `${s.year}-${s.month}-${s.day}`, m = s.flags.tugged = s.flags.tugged || {};
    if (d.trust >= 100) return '牠對你的信賴已滿，玩得很開心！';
    if (m[id] === day) return '今天的信賴度已經加過了，純粹玩得開心';
    const g = this.gainTrust(s, id, DOG_RULES.TUG); m[id] = day;
    return g ? `信賴度 +${g}` : '今天的信賴度已經加滿了';
  },
  // 丟球：白天玩，一場 1 小時、信賴度 +5（和以前晚上玩球一樣）。信賴度已滿或今天加滿了就不花時間，純粹玩
  tossCost(s, id) { return this.owned(s, id).trust < 100 && this.remainingToday(s, id) > 0 ? 1 : 0; },
  toss(s, id) {
    this.together(s, id);
    if (this.owned(s, id).trust >= 100) return '牠對你的信賴已滿，玩得很開心！';
    const g = this.gainTrust(s, id, DOG_RULES.PLAY);
    return g ? `信賴度 +${g}` : '今天的信賴度已經加滿了，這場不花時間';
  },
  // 增加信賴度；回傳實際增加量（受每日上限限制，ignoreCap 為 true 時不受限）
  gainTrust(s, id, amount, ignoreCap = false) {
    const d = this.owned(s, id);
    let g = ignoreCap ? amount : Math.min(amount, this.remainingToday(s, id));
    g = Math.min(g, 100 - d.trust);
    const priorStage=this.growth(d).stage;
    d.trust += g;
    if (this.growth(d).stage>priorStage && !(s.grew ||= []).includes(id)) s.grew.push(id); if (g && d.trust >= 100 && d.full === undefined) d.full = [s.year, s.month, s.day];      // full＝信賴度滿 100 的日子
    if (!ignoreCap) s.dogDaily[id] = (s.dogDaily[id] || 0) + g;
    return g;
  },
  // 餵食選項：背包內可餵的東西
  feedOptions(s, dogId) {
    const o = [], inv = s.inventory;
    if (inv.treat) o.push({ key: 'treat', label: '🦴 高級狗零食', n: inv.treat, gain: DOG_RULES.TREAT_GAIN, ignoreCap: true });
    if (inv.feed) o.push({ key: 'feed', label: '[[item_feed|🥣]] 寵物飼料', n: inv.feed, gain: DOG_RULES.FEED_PET });
    for (const k in FORAGE) if (inv['forage_' + k]) { const same = DOG_BY_ID[dogId].season === FORAGE[k].season; o.push({ key: 'forage_' + k, label: `[[forage_${k}|${FORAGE[k].emoji}]] ${FORAGE[k].name}${same ? '（牠的季節）' : ''}`, n: inv['forage_' + k], gain: Wild.feedGain(dogId, k) }); }
    for (const k in CROPS) if (inv['crop_' + k]) o.push({ key: 'crop_' + k, label: `[[crop_${k}|${CROPS[k].emoji}]] ${CROPS[k].name}`, n: inv['crop_' + k], gain: CROPS[k].feed || DOG_RULES.FEED_CROP });
    FISH.forEach(f => { if (inv['fish_' + f.id]) o.push({ key: 'fish_' + f.id, label: `[[fish_${f.id}|${f.emoji}]] ${f.name}`, n: inv['fish_' + f.id], gain: DOG_RULES.FEED_FISH }); });
    return o;
  }
};
