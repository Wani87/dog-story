// 村莊資料與規則（純資料邏輯）：NPC、對話與傳奇犬情報、雜貨商、鐵匠
// NPC 的 id 就是美術檔案代號：npc_mayor 等（之後把 PNG 放進來即可取代佔位圖）
// kind：聊天時給哪一類傳奇犬情報（fish / farm / patrol / any）；kid 會講季節八卦
const NPCS = {
  mayor:      { name: '白鬍子老村長', hat: '👓', beard: '#f6f6f6', c: { body: '#6fa05a', skin: '#ffe0bd' }, place: [-8.4, -4.2], awning: 0x8a5cc0, kind: 'any',    pre: ['年輕人，老夫告訴你一件事：', '這是村裡流傳很久的傳說：'] },
  merchant:   { name: '旅行雜貨商', hat: '👒', c: { body: '#e08a3c', skin: '#ffe0bd' }, place: [-4.2, -4.2], awning: 0xe5634d, kind: 'any',    pre: ['我走遍各地聽來的傳聞：', '外地的商旅都在說：'] },
  blacksmith: { name: '矮人鐵匠大叔', hat: '🥽', beard: '#a4502e', c: { body: '#7a4a32', skin: '#f0c7a0' }, place: [0, -4.2], awning: 0x6d7a88, kind: 'patrol', pre: ['礦脈深處有傳聞：', '敲礦的時候我聽到：'] },
  trainer:    { name: '寵物訓練師', hat: '🧢', c: { body: '#4a9a8a', skin: '#ffe0bd' }, place: [4.2, -4.2], awning: 0x3fa37a, kind: 'any',    pre: ['訓練場上流傳著：', '養狗的人都在討論：'] },
  fisher:     { name: '老釣客伯伯', hat: '🎣', c: { body: '#e8c84a', skin: '#f0c7a0' }, place: [8.4, -4.2], awning: 0x4a90c8, kind: 'fish',   pre: ['在瀑布潭邊釣了一輩子，我看過：', '水邊的老傳說：'] },
  farmer:     { name: '農婦奶奶', hat: '🌸', c: { body: '#9cc7e8', skin: '#ffe0bd' }, place: [-8.4, 1.0], awning: 0xe48fb0, kind: 'farm',   pre: ['在田裡忙的時候，我瞧見：', '花田的老人家都說：'] },
  lumberjack: { name: '山林伐木工青年', hat: '🪓', c: { body: '#b8402e', skin: '#f0c7a0' }, place: [8.4, 1.0], awning: 0x8a6a3a, kind: 'patrol', pre: ['我在後山伐木時聽到：', '深山裡有個說法：'] },
  kid:        { name: '愛狗小男孩', hat: '🐶', c: { body: '#78b6ec', skin: '#ffe0bd' }, place: [3.8, 4.8], awning: 0xf0b84a, kind: 'season', pre: ['我跟你說喔！', '嘘，偷偷告訴你：'] }
};
const NPC_LINES = {
  mayor:      ['年輕人，農場經營得還順利嗎？', '每個月的第 15 天，村裡都會舉辦小狗大賽。', '四季更迭，每個季節都有不同的驚喜。', '傳說有好幾隻稀有的傳奇犬，各在不同的季節現身。幫村民的忙，也許有人會告訴你消息。', '慶典的規則很簡單：把小狗養好，就有機會贏。'],
  merchant:   ['歡迎光臨！今天的種子很新鮮喔。', '作物和魚都可以賣給我，價錢公道！', '聽說小狗吃了高級狗零食，會特別開心呢。', '我從外地帶了不少貨，下次也許有新東西。', '種得越多賺得越多，不過別忘了照顧小狗。', '每季都有兩款限定種子。想種西瓜的話，記得夏天來找我！'],
  blacksmith: ['想升級工具？帶足木材和礦物來找我。', '山上的稀有礦物，打出來的東西最耐用。', '好的釣竿能讓魚乖乖留在線上。', '田不夠種？帶木材、礦石和工錢來，我幫你把農田擴大。', '礦脈越深越危險，不過礦也越好。', '叮叮噹噹…今天的火候剛剛好。'],
  trainer:    ['小狗的信賴度越高，能力就越強喔。', '玩球、餵食、撫摸，每天都要陪陪牠們。', '每隻小狗每天能培養的感情有上限，別操之過急。', '每個月的比賽主題不同，先看看哪些小狗擅長。', '不同性格的小狗，反應也不一樣喔。'],
  fisher:     ['釣魚要有耐心，魚兒自然會上鉤。', '瀑布潭的水最清，春天的魚特別多。', '好的釣竿，判定框會寬一點，輕鬆不少。', '有尋魚能力的小狗跟著來的話，魚會更容易遇到稀有的喔。', '我的竹魚簍，今天還是空的…呵呵。'],
  farmer:     ['四季的花都有不同的香氣呢。', '田裡的作物要常照顧，蟲害才不會找上門。', '來，吃顆草莓！今年的特別甜。', '夏夜的田裡，偶爾會有奇妙的光點。', '向日葵跟著太陽轉，真是可愛。', '向日葵旁邊的菜，總是長得特別快。', '地瓜熟了先別急著挖，多等幾天，一串會變成一大串。', '草莓採完別拔掉，它還會再長。', '豌豆收完的那塊田最肥，接著種什麼都長得快。', '忙不過來的冬天，就種冬甘藍吧，它自己會長大。', '胡蘿蔔別全賣掉，留幾根給小狗，牠會高興得轉圈圈。', '西瓜急不得，等到最後才最甜。'],
  lumberjack: ['後山的樹木又高又密，要小心別迷路。', '帶小狗去巡山，能找到更多木材和礦石。', '冬天的山裡，風聲特別大。', '我這把斧頭，是爺爺傳下來的。', '深山裡有時候會傳來奇怪的聲音…', '我在山裡撿過一種藍藍的種子，種出來的果子頂端有一顆星星。'],
  kid:        ['我最喜歡小狗了！你有幾隻呀？', '春天的小狗戴著花環，好可愛！', '聽說秋天的小狗毛茸茸的，像楓葉一樣。', '我的布偶小狗叫小白，牠是我的好朋友。', '每個季節都有不同的小狗出現喔！']
};
const SEASON_NAME = ['春', '夏', '秋', '冬'];
const NPC_CLUE_PREFIX = ['對了，我偷偷告訴你…', '你有聽說嗎？', '這是我剛聽來的消息：', '悄悄話：'];

const SHOP = {
  seeds: { tomato: 12, corn: 15, pumpkin: 28, strawberry: 40, sunflower: 22, sweetpotato: 20, radish: 12, pea: 12, watermelon: 26, carrot: 14, cabbage: 12 },      // 當季限定的只在那一季上架（CROPS.season）；星莓買不到
  treat: 60,            // 高級狗零食
  WILD_CLUE: 0.2,       // 每天第一次和某位村民說話時，聽到這一季一般犬情報的機率。傳奇犬情報不在這裡，要靠山產（WILD.CLUE_COST）或完成委託（REQ.CLUE）
  SELL_ALL: true
};
// 工具等級（鍛造）。cost[lv] = 從 lv 升到 lv+1 的花費：{ gold, items:{ 材料key: 數量 } }
// 農具：cap = 務農一次可處理的田數（Lv.4 = 全部，農田擴建後也成立）、growth = 作物成長倍率、double = 雙倍收成機率
// 釣竿：boxBonus = 判定框加寬、rarityBonus = 稀有魚機率；Lv.4 是小狗大賽 10 連勝的「傳奇釣竿」，不能鍛造
const TOOLS = {
  hoe: { name: '農具', icon: '⛏️', maxLv: 4, cap: [3, 8, 16, 999], growth: [1, 1, 1.2, 1.2], double: [0, 0, 0, 0.25],
    names: ['基礎木柄工具', '精鋼強化工具', '黃金星銀工具', '秘銀大師農具'],
    cost: [null, { gold: 800, items: { wood_common: 5, ore_common: 5 } }, { gold: 4000, items: { wood_rare: 5, ore_rare: 5 } }, { gold: 12000, items: { wood_legend: 3, ore_legend: 3 } }],
    desc: lv => ['每次務農處理 3 塊田', '每次務農處理 8 塊田', '每次務農處理 16 塊田，作物成長速度 +20%', '一鍵處理全部農田，成長 +20%，收成 25% 機率雙倍'][lv - 1] },
  rod: { name: '釣竿', icon: '🎣', maxLv: 3, boxBonus: [0, 0.02, 0.04], rarityBonus: [0, 0.08, 0.16],
    names: ['基礎竹製釣竿', '碳纖維強化釣竿', '星銀大師釣竿'],
    cost: [null, { gold: 1000, items: { wood_common: 4, ore_common: 6 } }, { gold: 5000, items: { wood_rare: 4, ore_rare: 6 } }],
    desc: lv => ['基礎綠色判定框', '判定框 +2 個百分點，非普通魚權重 +8%', '判定框 +4 個百分點，非普通魚權重 +16%'][lv - 1] }
};
// 農田擴建（鐵匠）：花巡山材料和金幣（第一階只收材料）。steps[0] 是開局大小，cost[i] = 從第 i 階升到第 i+1 階。
// 舊的田位置不變，新的田往西（多一欄）或往南（多一排）加，順序見 plots()；目前大小由 s.farm.length 決定
const FIELD = {
  steps: [[3, 3], [4, 3], [4, 4], [5, 4], [5, 5], [6, 5]],
  cost: [
    { gold: 0, items: { wood_common: 6, ore_common: 3 } }, { gold: 500, items: { wood_common: 10, ore_common: 5 } }, { gold: 1500, items: { wood_rare: 6, ore_common: 8 } },
    { gold: 4000, items: { wood_rare: 14, ore_rare: 10 } }, { gold: 10000, items: { wood_legend: 10, ore_legend: 6 } }
  ],
  size: i => FIELD.steps[i][0] * FIELD.steps[i][1],
  level(n) { let i = 0; while (i + 1 < FIELD.steps.length && FIELD.size(i + 1) <= n) i++; return i; },
  // 每塊田的格子座標 [欄, 列]：欄 0～2、列 0～2 是開局的田，往西是 -1、-2…，往南是 3、4…
  plots(level) {
    const [c0, r0] = FIELD.steps[0], out = [];
    for (let r = 0; r < r0; r++) for (let c = 0; c < c0; c++) out.push([c, r]);
    for (let i = 1, pc = c0, pr = r0; i <= level; i++) {
      const [c1, r1] = FIELD.steps[i];
      for (let c = pc; c < c1; c++) for (let r = 0; r < pr; r++) out.push([c0 - 1 - c, r]);
      for (let r = pr; r < r1; r++) for (let c = 0; c < c1; c++) out.push([c0 - 1 - c, r]);
      pc = c1; pr = r1;
    }
    return out;
  }
};
// 莊園裝飾（鐵匠 / 木匠鋪販售）
const DECOS = {
  bench:    { name: '木質休閒長椅', icon: '🪑', cost: { items: { wood_common: 10 } }, desc: '放在狗屋旁，晚上休息時小狗會跑去長椅旁趴著' },
  cabin:    { name: '溫馨原木小狗屋', icon: '🛖', cost: { items: { wood_rare: 8, ore_common: 4 } }, desc: '替換狗屋外觀，所有小狗每日信賴度上限 +3' },
  lamp:     { name: '復古鐵藝花園路燈', icon: '🏮', cost: { items: { ore_common: 8, ore_rare: 2 } }, desc: '18:00 後在莊園小路旁自動亮起暖黃光暈' },
  fountain: { name: '星光水晶許願噴泉', icon: '⛲', cost: { gold: 20000, items: { wood_legend: 5, ore_legend: 5 } }, desc: '莊園地標。每天早上讓一隻隨機小狗心情大好（工作能力 +5%）' }
};

const Village = {
  dayKey: s => `${s.year}-${s.month}-${s.day}`,
  sellPrice(key, npcId) {
    const m = (npcId && NPCS[npcId] && NPCS[npcId].shop && NPCS[npcId].shop.sellMult) || 1;
    let p = 0;
    if (key.startsWith('crop_')) p = CROPS[key.slice(5)] ? CROPS[key.slice(5)].price : 0;
    else if (key.startsWith('fish_')) { const f = FISH.find(f => f.id === key.slice(5)); p = f ? f.price : 0; }
    else if(typeof Ranch!=='undefined'&&Ranch.goods[key])p=Ranch.goods[key].price;
    else if(typeof Life!=='undefined'&&Life.goods[key])p=Life.goods[key].price;
    return Math.round(p * m);
  },
  sellables(s, npcId) {
    return Object.keys(s.inventory).filter(k => s.inventory[k] > 0 && this.sellPrice(k, npcId) > 0);
  },
  // 商品資訊（名稱、圖示代號、emoji）；key：seed_x / crop_x / fish_x / treat / 材料 id
  itemInfo(key) {
    if(typeof Life!=='undefined'&&Life.goods[key])return Life.goods[key];
    if(typeof Ranch!=='undefined'&&Ranch.goods[key])return Ranch.goods[key];
    if (key.startsWith('seed_') && CROPS[key.slice(5)]) { const c = CROPS[key.slice(5)]; return { name: c.name + '種子', code: key, emoji: c.emoji }; }
    if (key.startsWith('crop_') && CROPS[key.slice(5)]) { const c = CROPS[key.slice(5)]; return { name: c.name, code: key, emoji: c.emoji }; }
    if (key.startsWith('fish_')) { const f = FISH.find(f => f.id === key.slice(5)); if (f) return { name: f.name, code: key, emoji: f.emoji }; }
    if (MATERIALS[key]) return { name: MATERIALS[key].name, code: key, emoji: MATERIALS[key].icon };
    if (key.startsWith('forage_') && FORAGE[key.slice(7)]) { const f = FORAGE[key.slice(7)]; return { name: f.name, code: key, emoji: f.emoji }; }
    if (key === WILD.GEM.id) return { name: WILD.GEM.name, code: key, emoji: WILD.GEM.emoji };
    if (key === 'feed') return { name: '寵物飼料', code: 'item_feed', emoji: '🥣' };
    if (key === 'treat') return { name: '高級狗零食（可突破每日信賴度上限）', code: 'treat', emoji: '🦴' };
    return { name: key, code: key, emoji: '📦' };
  },
  sell(s, key, n, npcId) {
    const price=this.sellPrice(key,npcId);
    if(!Number.isSafeInteger(n)||n<=0||price<=0)return 0;
    n = Math.min(n, typeof Requests==='undefined' ? s.inventory[key]||0 : Requests.forSale(s,key).free);
    if (!n || !Number.isSafeInteger(s.gold+n*price)) return 0;
    s.inventory[key] -= n; if (!s.inventory[key]) delete s.inventory[key];
    const g = n * price;
    if(typeof Books!=='undefined')Books.mark(s,Books.sale(key));
    s.gold += g;
    return g;
  },
  // key: 'seed_tomato' / 'treat'；回傳是否成功
  buy(s, key, n, unit) {
    if (!Number.isSafeInteger(n) || n < 1 || !Number.isSafeInteger(unit) || unit < 0 ||
        !Number.isSafeInteger(unit * n) || !Number.isSafeInteger((s.inventory[key] || 0) + n) ||
        s.gold < unit * n) return false;
    if(typeof Books!=='undefined')Books.mark(s,key.startsWith('seed_')?'種子':['feed','treat'].includes(key)?'飼料':'材料');
    s.gold -= unit * n;
    s.inventory[key] = (s.inventory[key] || 0) + n;
    return true;
  },
  afford(s, cost) {
    return s.gold >= (cost.gold || 0) && Object.keys(cost.items || {}).every(k => (s.req?.list?.length?Requests.available(s,k):s.inventory[k]||0) >= cost.items[k]);
  },
  pay(s, cost, category='設施') {
    if(!this.afford(s,cost))return false;
    if(typeof Books!=='undefined')Books.mark(s,category);
    s.gold -= cost.gold || 0;
    for (const k in cost.items || {}) { s.inventory[k] -= cost.items[k]; if (!s.inventory[k]) delete s.inventory[k]; }
    return true;
  },
  costText(cost) {
    const o = [];
    if (cost.gold) o.push('🪙' + cost.gold);
    for (const k in cost.items || {}) o.push(`[[${k}|${MATERIALS[k].icon}]]${MATERIALS[k].name}×${cost.items[k]}`);
    return o.join('　');
  },
  canUpgrade(s, id) {
    const lv = s.tools[id];
    return lv < TOOLS[id].maxLv && this.afford(s, TOOLS[id].cost[lv]);
  },
  upgrade(s, id) {
    if (!this.canUpgrade(s, id)) return false;
    this.pay(s, TOOLS[id].cost[s.tools[id]],'農具');
    s.tools[id]++;
    return true;
  },
  // 農田擴建：下一階的花費；已經最大就是 null
  fieldCost(s) { return FIELD.cost[FIELD.level(s.farm.length)] || null; },
  expandField(s) {
    const c = this.fieldCost(s); if (!c || !this.afford(s, c)) return false;
    this.pay(s, c);
    const n = FIELD.size(FIELD.level(s.farm.length) + 1);
    while (s.farm.length < n) s.farm.push({ state: 'empty' });
    return true;
  },
  canBuild(s, id) { return !s.deco[id] && this.afford(s, DECOS[id].cost); },
  build(s, id) {
    if (!this.canBuild(s, id)) return false;
    this.pay(s, DECOS[id].cost);
    s.deco[id] = true;
    return true;
  },
  // 打開村民面板時自動說的話：{ text, clue }。每天第一次見面有機會聽到這一季一般犬的情報（記到 s.hints）；傳奇犬不會在這裡說
  greet(s, npcId) {
    const key = this.dayKey(s), n = NPCS[npcId], C = s.flags.chats = s.flags.chats || {}, D = s.flags.clueDay = s.flags.clueDay || {}, first = !C[npcId] || C[npcId].day !== key;
    C[npcId] = { day: key, n: 1 };
    if (first && D[npcId] !== key && Math.random() < SHOP.WILD_CLUE) {
      const near = DOGS.filter(d => !d.legend && !d.storyOnly && !Dogs.owned(s, d.id) && !s.hints[d.id] && d.season === Wild.season(s) && (n.kind === 'any' || n.kind === 'season' || d.trigger === n.kind));     // 專長：釣魚 / 農田 / 巡山
      if (near.length) { const d = Requests.any(near); D[npcId] = key; Dogs.addHint(s, d.id); return { text: `${Requests.any(n.pre)}\n${Dogs.clueText(d)}`, clue: d.id }; }
    }
    return { text: Story.season(s, npcId) || (typeof Neighbors!=='undefined'&&Neighbors.greeting(s,npcId)) || Requests.any(NPC_LINES[npcId].concat(n.greet || [])), clue: null };
  }
};
