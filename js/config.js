// 遊戲常數集中放這裡，之後的 Step 直接調整即可
const CONFIG = {
  SAVE_KEY: 'seasonal_dog_story_save_v1',
  DAYS_PER_MONTH: 15,
  MONTHS_PER_SEASON: 2, MONTHS_PER_YEAR: 8,      // 每季 2 個月（30 天），一年 8 個月。改這裡也要改 state.js 的 newCalendar()，舊存檔才會跟著換算
  SEASONS: ['春', '夏', '秋', '冬'],
  DAY_START: 6,                   // 06:00 起床
  NIGHT_START: 18,                // 18:00 進入晚上
  DAY_END: 22,                    // 22:00 強制就寢
  ACTION_HOURS: 1,
  SHINY_ENABLED: false,           // 異色小狗開關（false＝不出現、不顯示；存檔內的異色旗標保留，改回 true 即恢復）
  START_GOLD: 100,                // 開局金幣（可由「資料編輯器」覆蓋）
  HERO_SPEED: 6.2,                // 主角 WASD 移動速度

  // 季節草地顏色
  GRASS: [0x8fd36b, 0x6fc24f, 0xd0a64a, 0xdfe9ee],
  // 場景佈局（世界座標，x 向右、z 向前/向下）
  LAYOUT: {
    ground: { w: 94, d: 68 },                                   // 莊園可走範圍（x ±47、z ±34），外圍是走不進去的樹林
    farm:   { x: -18, z: 0, cols: 3, rows: 3, tile: 2.0 },       // 農田：改 cols / rows 就能擴大（西側與北側留有空地）
    home:   { x: 4.5, z: 9 },                                      // 主角出生點 / 小屋前
    house:  { x: 12.5, z: 12 },                                  // 小屋
    doghouse: { x: -6, z: 16 },                                  // 狗屋
    gate:   { x: 0, z: -31 },                                  // 通往森林溪流的入口拱門（莊園北邊）
    sign:   { x: 41, z: 10 },                                   // 村莊告示牌（莊園東邊）
    forest: { w: 66, d: 46 }                                     // 森林溪流地圖大小
  }
};

// 每個小時的光照設定 (小時 -> 太陽色 / 強度 / 環境光 / 天空色 / 太陽高度)
// 中間的小時會自動線性插值
const LIGHT_KEYS = [
  { h: 6,  sun: 0xffc99a, sunI: 0.7, amb: 0xbfc8ff, ambI: 0.55, sky: 0xf6c9a0, el: 0.35 },
  { h: 9,  sun: 0xfff3d6, sunI: 0.8, amb: 0xdfe8ff, ambI: 0.5,  sky: 0xa9dcf5, el: 0.8 },
  { h: 13, sun: 0xffffff, sunI: 0.85, amb: 0xe8f0ff, ambI: 0.5, sky: 0x8fd0f2, el: 1.0 },
  { h: 17, sun: 0xffd09a, sunI: 0.75, amb: 0xffe3c8, ambI: 0.5, sky: 0xf0b98a, el: 0.5 },
  { h: 18, sun: 0xff9a66, sunI: 0.6, amb: 0xc8a8d8, ambI: 0.5,  sky: 0xd98a78, el: 0.28 },
  { h: 19, sun: 0x8f8fe8, sunI: 0.25, amb: 0x6a73c8, ambI: 0.6, sky: 0x4a4a8a, el: 0.2 },
  { h: 22, sun: 0x6f7fe0, sunI: 0.2, amb: 0x4a55a8, ambI: 0.55, sky: 0x1f2250, el: 0.2 }
];

// ---------- Step 2：作物 / 魚 / 巡山 ----------
// grow：成熟需要的成長點數（沒照顧每晚 +1，照顧過 +2）。season：0 春 1 夏 2 秋 3 冬，只有那一季買得到、種得下去（已經種下的會繼續長）；沒寫＝全年
// 特色：times／regrow＝種一次收幾次、收完再長幾點；boost＝旁邊（上下左右）的其他作物每晚多長幾點；
//       fatten＝成熟後不收，每晚每塊多 1 個，最多多幾個；noBug＝不會有蟲害。tip 是給玩家看的說明
//       feed＝餵小狗的信賴度（沒寫用 DOG_RULES.FEED_CROP）；enrich＝收完那塊田變肥，下一種作物（不含同樣會養地的）第一晚多長幾點；
//       hardy＝沒照顧也和照顧過長得一樣快
//       save：2＝2026-12-27 新增的作物。種下去時存檔版本會改成 2，舊程式看不懂就不會寫壞它（見 state.js 的 SAVE_VERSION）
const CROPS = {
  tomato:  { name: '番茄', emoji: '🍅', color: '#e0392b', price: 14, grow: 2 },
  corn:    { name: '玉米', emoji: '🌽', color: '#f2c230', price: 20, grow: 3 },
  pumpkin: { name: '南瓜', emoji: '🎃', color: '#f08a24', price: 30, grow: 4 },
  strawberry:  { name: '草莓',   emoji: '🍓', color: '#e8384f', price: 18, grow: 4, season: 0, times: 3, regrow: 2, tip: '種一次可以收 3 次' },
  sunflower:   { name: '向日葵', emoji: '🌻', color: '#f5b921', price: 24, grow: 4, season: 1, boost: 1, tip: '旁邊的作物會長得更快' },
  sweetpotato: { name: '地瓜',   emoji: '🍠', color: '#a8385a', price: 20, grow: 4, season: 2, fatten: 4, tip: '熟了先不收，會越長越多' },
  radish:      { name: '白蘿蔔', emoji: '🥬', color: '#f1efe2', price: 15, grow: 2, season: 3, noBug: true, tip: '不怕蟲害' },
  pea: { name:'豌豆', emoji:'🫛', color:'#90bd49', price:13, grow:2, season:0, enrich:1, save:2, tip:'長得快，收完田會變肥，下一種作物長得更快' },
  watermelon: { name:'西瓜', emoji:'🍉', color:'#569a46', price:32, grow:6, season:1, save:2, tip:'長得慢但賣價高，種在向日葵旁能快一點' },
  carrot: { name:'胡蘿蔔', emoji:'🥕', color:'#ef8536', price:18, grow:3, season:2, feed:9, save:2, tip:'小狗最愛吃，餵牠時信賴度加得比較多' },
  cabbage: { name:'冬甘藍', emoji:'🥬', color:'#93be80', price:20, grow:5, season:3, hardy:true, noBug:true, save:2, tip:'不用照顧也長得一樣快，也不怕蟲害' },
  starberry:   { name: '星莓',   emoji: '🫐', color: '#3c62c9', price: 90, grow: 6, tip: '種子買不到，要靠小狗挖掘、巡山或散步奇遇才找得到' }
};
const FARM = {
  RIPE_GROWTH: 2,        // 作物沒寫 grow 時的預設成長點數
  FARMED_GROWTH: 2,      // 當天有務農的作物，當晚成長 2 點（加速）
  NORMAL_GROWTH: 1,
  BUG_CHANCE: 0.3,       // 沒務農的作物每晚被蟲害的機率（蟲害中不成長）
  HARVEST_YIELD: 2,
  BUMPER: 0.05,          // 大豐收：每次收成的機率，每塊田多收 1 份
  COMBO: 5, COMBO_MS: 1600      // 滑動收成：連續採幾株多 1 份；隔多久沒採就重新算
};
// 巨大作物：2 × 2 四塊同種作物，最後一塊成熟的那晚有機會長成一顆大的，四塊一起收、每塊收成變 TIMES 倍。
// 圖是 farm_giant_<作物>，還沒打包進遊戲之前不會出現（Farming.giantOK）。要加別種作物：先有圖，再加進 CROPS；草莓（收多次）、地瓜（越放越多）不適合
const GIANT = { CROPS: ['pumpkin', 'watermelon', 'cabbage'], CHANCE: 0.1, TIMES: 2 };
const RARITY = [
  { name: '普通', color: '#7c8a96', weight: 60, speed: 1.6 },
  { name: '稀有', color: '#3d9be0', weight: 28, speed: 2.4 },
  { name: '珍稀', color: '#a45ee0', weight: 10, speed: 3.4 },
  { name: '傳說', color: '#f0a020', weight: 2,  speed: 4.6 }
];
const FISH = [            // season：0 春 1 夏 2 秋 3 冬，只在那一季釣得到；沒寫＝全年。swim：游法（見下面的 SWIM）；fight、pace：三段搏鬥依序用哪三種、快慢
  { id: 'carp_s',   name: '小鯽魚', emoji: '🐟', rarity: 0, price: 20, swim: 'calm' },
  { id: 'carp',     name: '鯉魚',   emoji: '🐟', rarity: 0, price: 36, swim: 'calm' },
  { id: 'trout',    name: '虹鱒',   emoji: '🐠', rarity: 1, price: 76, swim: 'dash' },
  { id: 'eel',      name: '鰻魚',   emoji: '🐍', rarity: 1, price: 96, swim: 'still' },
  { id: 'koi',      name: '錦鯉',   emoji: '🎏', rarity: 2, price: 200, swim: 'sway' },
  { id: 'goldking', name: '金色鯉王', emoji: '👑', rarity: 3, price: 520, swim: 'fight', fight: ['sway', 'dash', 'still'], pace: 1.06 },
  { id: 'zacco',    name: '溪哥',       emoji: '🐟', rarity: 0, price: 26, swim: 'calm' },
  { id: 'mandarin', name: '桃花鱖',     emoji: '🐠', rarity: 1, price: 84,  season: 0, swim: 'sway' },
  { id: 'sakura',   name: '櫻鮭',       emoji: '🐠', rarity: 2, price: 220, season: 0, swim: 'dash' },
  { id: 'ayu',      name: '香魚',       emoji: '🐟', rarity: 1, price: 80,  season: 1, swim: 'dash' },
  { id: 'firefly',  name: '螢光燈魚',   emoji: '🐡', rarity: 2, price: 210, season: 1, swim: 'blink' },
  { id: 'maple',    name: '楓葉鱸',     emoji: '🐠', rarity: 1, price: 88,  season: 2, swim: 'sway' },
  { id: 'mooncat',  name: '月光鯰',     emoji: '🐡', rarity: 2, price: 230, season: 2, swim: 'still' },
  { id: 'smelt',    name: '冰晶公魚',   emoji: '🐟', rarity: 1, price: 82,  season: 3, swim: 'blink' },
  { id: 'snowchar', name: '雪花鮭鱒',   emoji: '🐠', rarity: 2, price: 220, season: 3, swim: 'dash' },
  { id: 'stardragon', name: '星河龍魚', emoji: '🐉', rarity: 3, price: 600, swim: 'fight', fight: ['blink', 'sway', 'dash'], pace: 0.93 }
];
// 游法：同一個拉竿小遊戲，不同的魚動法不一樣（規則在 minigame.js 的 Fishing.swim）
// pace：[普通, 稀有, 珍稀, 傳說] 的快慢，1＝表裡的秒數，越大越難。改了任何一個數字都要重跑 dev_tools/fishsim.js，
//       讓成功率和「改版前同稀有度」差不到 5%。悠哉就是改版前的游法，快慢看 RARITY 的 speed
const SWIM = {
  calm:  { name: '悠哉', tip: '慢慢晃來晃去，跟著牠就好' },
  dash:  { name: '衝刺', tip: '停下來抖一抖，就要衝到另一邊了', pace: [1, 1.01, 1.03, 1], rest: [0.7, 1.3], shake: 0.42, speed: 1.7, far: 0.38 },      // 停多久、抖多久（秒）、衝多快（每秒幾條長度）、至少衝多遠
  still: { name: '裝死', tip: '動也不動，會突然跳開，別放鬆', pace: [1, 0.97, 1, 1], rest: [1.4, 2.7], warn: 0.7, speed: 1.7, far: 0.3, hops: 3, gap: 0.43, gain: 0.6 },      // warn：釣魚犬提早幾秒叫；一次連跳 1～hops 下、中間停多久；gain：進度長得多慢
  sway:  { name: '來回', tip: '左右來回很規律，抓到節奏就容易', pace: [1, 0.96, 0.98, 1], turn: 6, wide: 0.4, vary: [0.7, 1] },      // 來回一趟幾秒、離中間多遠、每趟寬度的變化
  blink: { name: '閃爍', tip: '偶爾會消失一下，猜猜牠往哪裡游', pace: [1, 0.91, 0.98, 1], show: [1.3, 2.4], hide: 0.5 },      // 看得見多久、消失多久
  fight: { name: '三段搏鬥', tip: '每過三分之一就換一種游法，過了的不會掉回去' }
};
const FISHING = {
  BITE_CHANCE: 0.8,      // 拋竿後有魚上鉤的機率
  BOX_BASE: 0.22,        // 綠色判定框寬度（占長條比例）
  START_PROGRESS: 0.35, FIGHT_START: 0.2,      // FIGHT_START：三段搏鬥從第一段中間開始
  GAIN: 0.30, LOSS: 0.22, // 每秒
  TIME_LIMIT: 25,
  SEASON_WEIGHT: 2       // 同一種稀有度裡，當季限定魚被釣到的比重（全年魚是 1）
};
const PATROL = {
  BASE_EXTRA_CHANCE: 0.5,  // 基礎有 50% 多一件掉落
  LOOT: [ { id: 'forage', w: 45 }, { id: 'wood', w: 35 }, { id: 'ore', w: 20 } ],
  TIER_W: [60, 30, 10],      // 普通 / 稀有 / 傳說 的掉落比例
  SEASON_MULT: 1.5           // 季節加成：春夏木材、秋冬礦物 的稀有/傳說掉落率 ×1.5
};
// 巡山材料（存在背包 inventory 裡，key 就是 id）
const MATERIALS = {
  wood_common: { name: '結實原木', icon: '🪵', kind: 'wood', tier: 0, rarity: '普通' },
  wood_rare:   { name: '芳香樟木', icon: '🌳', kind: 'wood', tier: 1, rarity: '稀有' },
  wood_legend: { name: '千年靈木', icon: '🌲', kind: 'wood', tier: 2, rarity: '傳說' },
  ore_common:  { name: '粗製鐵礦', icon: '⛏️', kind: 'ore', tier: 0, rarity: '普通' },
  ore_rare:    { name: '閃耀星銀礦', icon: '✨', kind: 'ore', tier: 1, rarity: '稀有' },
  ore_legend:  { name: '秘銀水晶礦', icon: '🔮', kind: 'ore', tier: 2, rarity: '傳說' }
};
const START_SEEDS = { tomato: 5, corn: 4, pumpkin: 2 };
