// 住宅：房價、買房、家具倉庫、套用布置的規則。只算資料，不碰畫面（畫面在 homeui.js，購屋的對話在 main.js）。
// 存檔欄位（選填，沒有就是還沒買）：state.home = { type 房型, items: [{ id, kind, x, y, dir, on }], next 下一個家具編號, odd: [不認識的家具，原樣保留], pack: 1 已領材料包, plans: [學會的額外圖紙],
//   live: [入住的小狗 id], beds: { 睡墊的家具編號: 小狗 id }, liveOdd: [這個版本還不認識的入住小狗] }
//   住進中型住宅後多兩個選填欄位：每件擺出來的家具有 room（在哪個房間，由座標算出來，座標為準）；before＝升級前的樣子 { type, gold, day, items: [[id, x, y, dir, on]], live, beds }，只用來還原，遊戲不會讀
//   walls: [[x, y, 0 牆／1 門洞]] 只有大型木屋有，玩家自己排的格局
//   on＝有沒有擺出來；false 就是在倉庫裡，x、y 留著上次的位置。items 就是玩家擁有的全部家具，數量不會因為布置而改變。
// 樣品屋（HomeUI 不傳參數打開）完全不經過這裡。
const HOMES = {
  // room：homegrid.js 的 HOME_ROOMS；max：最多同時擺幾件；store：總共能擁有幾件（含倉庫）；dogs：最多幾隻小狗入住
  // pack：買房時送一次的材料包，剛好夠做一張小狗睡墊。bed：另外送一張擺好的單人床，在 [x, y]，當晚就能在床邊醒來
  cabin: { name: '小型木屋', price: 5000, room: 'cabin', max: 25, store: 100, dogs: 2, pack: { wood_common: 4, crop_corn: 3 }, bed: [7, 0], next: 'house' },
  // from：只能從這個房型升級，付兩者的差價；price 是累計房價。升級不再送材料包
  // shift：搬家時每件家具往哪裡移。木屋靠後牆的 3 排進書房、臥室（貼著後牆不動），其他跟著入口往前 2 格，中間讓出內牆
  house: { name: '中型住宅', price: 25000, room: 'house', max: 60, store: 100, dogs: 4, from: 'cabin', next: 'large', shift: (x, y, w, d) => y + d / 2 <= 3 ? [x, y] : [x, y + 2] },
  // empty：搬進去時裡面是全空的，家具全部先放進倉庫，格局（牆、門洞）由玩家自己排
  large: { name: '大型木屋', price: 100000, room: 'large', max: 120, store: 200, dogs: 6, from: 'house', empty: true }
};
// 家具配方：items 的代號和背包相同。basic＝圖紙隨房子贈送；在村莊伐木工那裡買的圖紙寫 plan，學會的記在 state.home.plans。改完跑 dev_tools/balance.js home
const HOME_RECIPES = {
  mat:    { basic: true, items: { wood_common: 4, crop_corn: 3 } },
  bowl:   { basic: true, items: { ore_common: 2 } },
  chair:  { basic: true, items: { wood_common: 5 } },
  plant:  { basic: true, items: { ore_common: 1, crop_tomato: 3 } },
  toybox: { basic: true, items: { wood_common: 8, ore_common: 1 } },
  rug:    { basic: true, items: { wood_common: 2, crop_corn: 8 } },
  table:  { basic: true, items: { wood_common: 12 } },
  bed:    { basic: true, items: { wood_common: 20 } },
  // plan：圖紙的金幣。以下價格和配方都是暫定，等房屋系統做完再一起算
  lowtable:   { plan: 800,  items: { wood_common: 10 } },
  nightstand: { plan: 800,  items: { wood_common: 8, ore_common: 1 } },
  lamp:       { plan: 1000, items: { ore_common: 8, wood_common: 2 } },
  runner:     { plan: 1000, items: { wood_common: 3, crop_corn: 12 } },
  desk:       { plan: 1200, items: { wood_common: 16, ore_common: 2 } },
  bookcase:   { plan: 1500, items: { wood_common: 25, ore_common: 5 } },
  armchair:   { plan: 1500, items: { wood_rare: 6, ore_common: 3 } },
  wardrobe:   { plan: 1800, items: { wood_common: 28, ore_common: 4 } },
  sofa:       { plan: 3000, items: { wood_rare: 15, ore_common: 10 } },
  // 第二批 2A：多用稀有木材和礦石，後期才有地方花
  basket:     { plan: 400,  items: { wood_common: 6, crop_corn: 6 } },
  doll:       { plan: 500,  items: { wood_rare: 2, crop_corn: 8 } },
  bench:      { plan: 600,  items: { wood_common: 14 } },
  screen:     { plan: 1000, items: { wood_rare: 12 } },
  showcase:   { plan: 1300, items: { wood_rare: 14, ore_rare: 6 } },
  // 第二批 2B
  yarn:       { plan: 400,  items: { crop_corn: 8 } },
  doghouse:   { plan: 1500, items: { wood_rare: 20, ore_common: 6 } },
  // 第三批材料沿用規格表草案，正式圖未齊前不開放購買。
  desklamp: { plan: 600, items: { wood_common: 2, ore_rare: 4 } },
  vase: { plan: 500, items: { ore_rare: 3 } },
  photo: { plan: 500, items: { wood_rare: 3 } },
  walllamp: { plan: 800, items: { ore_rare: 6 } },
  clock: { plan: 1300, items: { wood_rare: 6, ore_rare: 8 } },
  picture: { plan: 800, items: { wood_rare: 5 } },
  pennant: { plan: 1000, items: { wood_legend: 2, ore_rare: 2 } },
  fireplace:  { plan: 2000, items: { ore_common: 8, ore_rare: 15 } }
};
const Home = (() => {
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v), def = s => isObj(s.home) && HOMES[s.home.type] || null;
  const owned = s => isObj(s.home), known = it => isObj(it) && typeof it.kind === 'string' && Object.prototype.hasOwnProperty.call(HOME_ITEMS, it.kind);
  const count = items => items.filter(i => i.on).length;
  // 這間房子的格網。大型木屋要加上玩家排的牆；walls 可以給還沒存檔的草稿
  const roomOf = (type, walls) => { const r = HOME_ROOMS[HOMES[type].room]; return r.free ? HomeGrid.build(r, walls) : r; }, room = s => def(s) ? roomOf(s.home.type, s.home.walls) : null;
  // 有隔間的房子：記下家具在哪個房間（座標為準，這裡只是標記）
  function tag(room, i) { const z = !room.free && i.on && HomeGrid.zoneAt(room, i.x, i.y); if (z) i.room = z.id; else delete i.room; return i; }
  // 讀檔時整理：看不懂的留著，位置不合法的收回倉庫，絕對不刪家具
  function ensure(s) {
    if (s.home === undefined) return;
    if (!isObj(s.home)) { if (s.home !== null) s.homeLost = s.home; delete s.home; return; }      // 整個欄位壞掉：原樣移到 homeLost
    const h = s.home; if (typeof h.type !== 'string' || !h.type) h.type = 'cabin';
    const all = [...(Array.isArray(h.items) ? h.items : []), ...(Array.isArray(h.odd) ? h.odd : [])]; if (h.items !== undefined && !Array.isArray(h.items)) all.push(h.items);
    const d = HOMES[h.type]; if (!d) return;      // 比較新的房型：這個版本不認識，一個字都不動，也不能再買
    const odd = all.filter(i => !known(i)), items = all.filter(known), base = HOME_ROOMS[d.room], used = new Set(), done = [];
    if (base.free) { const seen = new Set(); h.walls = (Array.isArray(h.walls) ? h.walls : []).filter(w => Array.isArray(w) && HomeGrid.wallOk(base, w[0], w[1]) && !seen.has(HomeGrid.key(w[0], w[1])) && seen.add(HomeGrid.key(w[0], w[1]))).map(w => [w[0], w[1], w[2] === 1 ? 1 : 0]); }
    const room = roomOf(h.type, h.walls); let top = 0; all.forEach(i => { const m = /^h(\d+)$/.exec(isObj(i) && i.id); if (m) top = Math.max(top, +m[1]); }); let next = Math.max(top + 1, Number.isSafeInteger(h.next) ? h.next : 1);
    HomeGrid.ordered(items).forEach(i => {
      if (typeof i.id !== 'string' || !i.id || used.has(i.id)) i.id = 'h' + next++; used.add(i.id);
      const fine = Number.isInteger(i.x) && Number.isInteger(i.y) && Number.isInteger(i.dir) && i.dir >= 0 && i.dir < HOME_ITEMS[i.kind].dirs;
      if (!fine) { i.x = 0; i.y = 0; i.dir = 0; i.on = false; }
      i.on = i.on === true && done.length < d.max && !HomeGrid.check(room, done, i); if (i.on) done.push(i); tag(room, i);
    });
    h.items = items; h.next = next; if (odd.length) h.odd = odd; else delete h.odd;
    settleDogs(s, h, d, all);
  }
  // 入住名單和睡墊指派：重複的、已經不在的拿掉；不認識的小狗（strayDogs）和牠的睡墊留著，之後認得了再放回來
  function settleDogs(s, h, d, all) {
    if (h.live === undefined && h.beds === undefined && h.liveOdd === undefined) return;
    const stray = id => (Array.isArray(s.strayDogs) ? s.strayDogs : []).some(x => x && x.id === id), want = [...(Array.isArray(h.live) ? h.live : []), ...(Array.isArray(h.liveOdd) ? h.liveOdd : [])].filter((id, i, a) => typeof id === 'string' && a.indexOf(id) === i);
    h.live = want.filter(id => DOG_BY_ID[id] && Dogs.owned(s, id)).slice(0, d.dogs); const away = want.filter(id => !DOG_BY_ID[id] && stray(id)); if (away.length) h.liveOdd = away; else delete h.liveOdd;
    const beds = {}, used = new Set(); if (isObj(h.beds)) for (const k in h.beds) { const id = h.beds[k]; if (all.some(i => isObj(i) && i.id === k && (i.kind === 'mat' || !known(i))) && (h.live.includes(id) || away.includes(id)) && !used.has(id)) { beds[k] = id; used.add(id); } } h.beds = beds;
  }
  const residents = s => def(s) && Array.isArray(s.home.live) ? s.home.live.filter(id => DOG_BY_ID[id] && Dogs.owned(s, id)) : [], beds = s => def(s) && isObj(s.home.beds) ? s.home.beds : {};
  const bedOf = (s, id) => Object.keys(beds(s)).find(k => beds(s)[k] === id) || null;
  const saved = r => r === 'ok' ? '' : r === 'busy' ? '正在存檔，請稍候再按一次' : '存檔寫不進去，沒有改變';
  // 換入住名單（整份）。回傳 '' 成功，否則是原因。搬走的小狗，睡墊指派一起解除；不動隨行隊伍和小狗資料
  async function setLive(ids) {
    const s = Game.s, d = def(s); if (!d) return '還沒有房子'; if (!Array.isArray(ids) || new Set(ids).size !== ids.length) return '同一隻小狗不能重複入住'; if (ids.length > d.dogs) return `最多 ${d.dogs} 隻小狗入住`; if (ids.some(id => !DOG_BY_ID[id] || !Dogs.owned(s, id))) return '還沒有這隻小狗';
    return saved(await Game.commit(s => { const h = s.home, live = h.live, old = h.beds, odd = h.liveOdd || []; h.live = [...ids]; h.beds = Object.fromEntries(Object.entries(beds(s)).filter(([, id]) => ids.includes(id) || odd.includes(id))); return () => { if (live === undefined) delete h.live; else h.live = live; if (old === undefined) delete h.beds; else h.beds = old; }; }));
  }
  // 把已經擺出來的一張睡墊指定給入住的小狗（id 給 null 就是解除）。一隻一張、一張一隻
  async function setBed(mat, id) {
    const s = Game.s; if (!def(s)) return '還沒有房子'; const it = s.home.items.find(i => i.id === mat && i.kind === 'mat'); if (!it || !it.on) return '這張睡墊沒有擺出來'; if (id !== null && !residents(s).includes(id)) return '這隻小狗沒有入住';
    return saved(await Game.commit(s => { const h = s.home, old = h.beds; h.beds = Object.fromEntries(Object.entries(beds(s)).filter(([k, v]) => k !== mat && v !== id)); if (id !== null) h.beds[mat] = id; return () => { if (old === undefined) delete h.beds; else h.beds = old; }; }));
  }
  // 買房或升級要付多少。已經有房子就是補差額
  const quote = (s, type) => { const p = HOMES[type].price - (def(s) ? def(s).price : 0); return { price: p, gold: s.gold, left: s.gold - p, short: Math.max(0, p - s.gold) }; };
  // 背包加減材料，回傳還原用的函式。sign 給 -1 就是扣掉
  function gain(s, items, sign = 1) { const old = {}; for (const k in items) { old[k] = s.inventory[k]; const n = (s.inventory[k] || 0) + sign * items[k]; if (n > 0) s.inventory[k] = n; else delete s.inventory[k]; } return () => { for (const k in old) if (old[k] === undefined) delete s.inventory[k]; else s.inventory[k] = old[k]; }; }
  // 買房禮物改過，早一點買的人第一次進屋時補送：沒領過的材料包，和一張單人床（一件床都沒有才送，家具不會消失，所以只會送一次）。床先放倉庫，不動玩家的擺設
  // 回傳補送了什麼 { pack, bed }，沒有就是 null
  async function welcome() {
    const s = Game.s, d = def(s); if (!d) return null; const got = { pack: !s.home.pack, bed: !!HOMES.cabin.bed && !s.home.items.some(i => i.kind === 'bed') && s.home.items.length < d.store }; if (!got.pack && !got.bed) return null;
    const r = await Game.commit(s => { const h = s.home, items = h.items, next = h.next, back = got.pack ? gain(s, HOMES.cabin.pack) : null, pack = h.pack; if (got.pack) h.pack = 1; if (got.bed) { h.items = [...items]; give(s, 'bed'); } return () => { if (back) { back(); if (pack === undefined) delete h.pack; else h.pack = pack; } h.items = items; h.next = next; }; });
    return r === 'ok' ? got : null;
  }
  // ---- 製作 ----
  const knows = (s, kind) => !!HOME_RECIPES[kind] && !!def(s) && (!!HOME_RECIPES[kind].basic || Array.isArray(s.home.plans) && s.home.plans.includes(kind));
  // 村莊賣的圖紙。買一次就永遠學會；要先有房子，因為記在 state.home.plans
  const drawn = k => typeof Art === 'undefined' || (HOME_ITEMS[k].dirs > 1 ? ['_l', '_r'] : ['']).every(d => Art.have(HOME_ITEMS[k].code + d)) && (HOME_ITEMS[k].parts || []).every(Art.have);      // 圖都打包進遊戲了才賣，玩家不會看到占位方塊
  const plansFor = () => Object.keys(HOME_RECIPES).filter(k => HOME_RECIPES[k].plan && HOME_ITEMS[k] && drawn(k));
  // 買圖紙：扣金幣和學會一起寫入。回傳 '' 成功，否則是原因
  async function buyPlan(kind) {
    const s = Game.s, r = HOME_RECIPES[kind]; if (!def(s)) return '要先有自己的房子'; if (!r || !r.plan) return '沒有這張圖紙'; if (knows(s, kind)) return '已經學會了'; if (!(s.gold >= r.plan)) return '金幣不足';
    return saved(await Game.commit(s => { const h = s.home, old = h.plans; if(typeof Books!=='undefined')Books.mark(s,'住宅'); s.gold -= r.plan; h.plans = [...(Array.isArray(old) ? old : []), kind]; return () => { s.gold += r.plan; if (old === undefined) delete h.plans; else h.plans = old; }; }));
  }
  // 現在的材料可以做幾件
  const makeable = (s, kind) => knows(s, kind) ? Math.max(0, Math.min(def(s).store - s.home.items.length, ...Object.entries(HOME_RECIPES[kind].items).map(([k, n]) => Math.floor((s.req?.list?.length?Requests.available(s,k):s.inventory[k]||0) / n)))) : 0;
  // 做一件：扣一份材料、倉庫多一件，一起寫入。回傳 '' 成功，否則是原因（材料和家具都維持原狀）
  async function craft(kind) {
    const s = Game.s, d = def(s); if (!d || !HOME_ITEMS[kind] || !knows(s, kind)) return '還沒有這張圖紙'; if (s.home.items.length >= d.store) return `家具已經有 ${d.store} 件，放不下了`; if (!makeable(s, kind)) return '材料不足，沒有扣材料';
    const r = await Game.commit(s => { const back = gain(s, HOME_RECIPES[kind].items, -1), items = s.home.items, next = s.home.next; s.home.items = [...items]; give(s, kind); return () => { back(); s.home.items = items; s.home.next = next; }; });
    return r === 'ok' ? '' : r === 'busy' ? '正在存檔，請稍候再按一次' : '存檔寫不進去，沒有做成，材料沒有扣';
  }
  // 買房。回傳 'ok'、'owned' 已經有了、'short' 金幣不足、'fail' 存檔寫不進去（金幣和房子都維持原狀）、'busy' 正在處理
  async function buy(type) {
    const s = Game.s; if (owned(s)) return 'owned'; if (!HOMES[type] || HOMES[type].from) return 'fail'; if (!(s.gold >= HOMES[type].price)) return 'short';
    const r = await Game.commit(s => { const gold = s.gold; if(typeof Books!=='undefined')Books.mark(s,'住宅'); s.gold = gold - HOMES[type].price; const b = HOMES[type].bed; s.home = { type, items: b ? [{ id: 'h1', kind: 'bed', x: b[0], y: b[1], dir: 0, on: true }] : [], next: b ? 2 : 1, pack: 1 }; const back = gain(s, HOMES[type].pack); return () => { back(); s.gold += HOMES[type].price; delete s.home; }; });
    return r === 'ok' ? 'ok' : r === 'busy' ? 'busy' : 'fail';
  }
  // ---- 升級、搬家 ----
  // 可以升級到哪一型；沒有就是 null
  const nextOf = s => { const d = def(s), n = d && d.next; return n && HOMES[n] && HOMES[n].from === s.home.type ? n : null; };
  // 試算搬家（不改任何資料）。回傳 { items 搬家後的全部家具, stay 照原本位置搬進去的, near 稍微挪動的, back 移回倉庫的, kept 本來就在倉庫的 }，後面四個是家具編號
  // 家具不會變多變少，編號、種類、朝向都不變。沒有必須綁在一起的家具；之後有桌面擺飾時要整組搬
  function plan(s, type) {
    const h = s.home, d = HOMES[type], room = roomOf(type, []), items = h.items.map(i => ({ ...i, on: false })), by = new Map(items.map(i => [i.id, i])), done = [], stay = [], near = [], back = [], late = [], beds = isObj(h.beds) ? h.beds : {};
    const rank = i => beds[i.id] ? 0 : HOME_ITEMS[i.kind].need ? 1 : HomeGrid.layer(i) === 'rug' ? 3 : 2, out = d.empty ? [] : h.items.filter(i => i.on && !HomeGrid.decor(i)).sort((a, b) => rank(a) - rank(b)); if (d.empty) h.items.forEach(i => { if (i.on) back.push(i.id); });      // 有主人的睡墊先搬，再來是要留走道的
    const fits = (i, x, y) => done.length < d.max && !HomeGrid.check(room, done, { ...i, x, y, on: true }), place = (i, x, y, L) => { Object.assign(i, { x, y, on: true }); done.push(i); L.push(i.id); };
    out.forEach(o => { const i = by.get(o.id), [w, dd] = HomeGrid.size(o.kind, o.dir), [x, y] = d.shift(o.x, o.y, w, dd); if (fits(i, x, y)) place(i, x, y, stay); else late.push([i, x, y]); });
    late.forEach(([i, x, y]) => {      // 剛好卡到內牆或門洞：在兩格內找最近的空位，找不到就回倉庫
      const L = []; for (let a = -2; a < 3; a++) for (let b = -2; b < 3; b++) if (a || b) L.push([x + a, y + b, Math.hypot(a, b)]); const c = L.sort((p, q) => p[2] - q[2]).find(p => fits(i, p[0], p[1])); if (c) place(i, c[0], c[1], near); else back.push(i.id);
    });
    if (!d.empty) for (const o of h.items.filter(i => i.on && HomeGrid.decor(i))) {
      const i = by.get(o.id), parent = h.items.find(t => HomeGrid.child(h.items,t) === o);
      const target = parent ? by.get(parent.id) : o;
      if (target.on && fits(i,target.x,target.y)) place(i,target.x,target.y,stay);
      else back.push(i.id);
    }
    items.forEach(i => tag(room, i)); return { items, stay, near, back, kept: h.items.filter(i => !i.on).map(i => i.id) };
  }
  // 升級：扣差額、換房型、搬家具、保留入住和睡墊，一次寫入。回傳 { why } 失敗原因（全部維持原狀），或 { plan } 搬家結果
  async function upgrade(type) {
    const s = Game.s, d = HOMES[type]; if (!def(s)) return { why: '還沒有房子' }; if (s.home.type === type) return { why: `已經是${d.name}了` }; if (nextOf(s) !== type) return { why: '不能升級成這種房子' }; const q = quote(s, type); if (!(s.gold >= q.price)) return { why: '金幣不足' };
    const p = plan(s, type), list = L => L.map(i => i.id + ':' + i.kind).sort().join(), sum = p.stay.length + p.near.length + p.back.length + p.kept.length;
    if (list(p.items) !== list(s.home.items) || sum !== s.home.items.length || new Set(p.items.map(i => i.id)).size !== sum) return { why: '家具數量對不起來' };      // 逐件核對編號和種類
    if(!Game.keepCopy('_bakhome'))return {why:'無法備份，請先下載存檔並清出空間'};      // 另外留一份升級前的完整存檔，在「存檔」畫面可以還原；存不下也沒關係，下面的 before 會跟著存檔一起寫入
    const r = await Game.commit(s => {
      const h = s.home, gold = s.gold, on = new Set(p.items.filter(i => i.on).map(i => i.id)); if(typeof Books!=='undefined')Books.mark(s,'住宅'); s.gold = gold - q.price;
      s.home = { ...h, type, items: p.items, ...(HOME_ROOMS[d.room].free ? { walls: [] } : {}), before: { type: h.type, gold, day: [s.year, s.month, s.day], items: h.items.map(i => [i.id, i.x, i.y, i.dir, i.on ? 1 : 0]), live: h.live || [], beds: h.beds || {} } };
      if (isObj(h.beds)) s.home.beds = Object.fromEntries(Object.entries(h.beds).filter(([k]) => on.has(k) || !h.items.some(i => i.id === k)));      // 回倉庫的睡墊，指派一起解除
      return () => { s.home = h; s.gold += q.price; };
    });
    return r === 'ok' ? { plan: p, price: q.price } : { why: r === 'busy' ? '正在存檔，請稍候再按一次' : '存檔寫不進去，沒有升級，也沒有扣金幣' };
  }
  // 檢查一份布置：回傳 '' 可以，否則是原因。家具的編號、種類、數量要和現在擁有的完全一樣
  function verify(s, items, walls = s.home && s.home.walls) {
    const d = def(s); if (!d) return '找不到住宅資料'; const base = HOME_ROOMS[d.room]; if (base.free) { const why = HomeGrid.checkWalls(base, walls || []); if (why) return why; } const room = roomOf(s.home.type, walls); HomeGrid.nameZones(room, items || []); const have = new Map(s.home.items.map(i => [i.id, i.kind]));
    if (!Array.isArray(items) || items.length !== have.size || new Set(items.map(i => i.id)).size !== items.length || items.some(i => have.get(i.id) !== i.kind)) return '家具數量和倉庫對不起來，請重新進屋';
    if (count(items) > d.max) return `最多只能擺 ${d.max} 件家具`;
    const done = [];
    for (const i of HomeGrid.ordered(items)) { if (!i.on) continue; if (![i.x, i.y, i.dir].every(Number.isInteger) || i.dir < 0 || i.dir >= HOME_ITEMS[i.kind].dirs) return `${HOME_ITEMS[i.kind].name}：方向或位置不對`; const why = HomeGrid.check(room, done, i); if (why) return `${HOME_ITEMS[i.kind].name}：${why}`; done.push(i); }
    return '';
  }
  // 套用布置並存檔。回傳 '' 成功，否則是原因（正式資料維持原狀）
  async function apply(items, walls) {
    if (!def(Game.s)) return '找不到住宅資料'; const free = HOME_ROOMS[def(Game.s).room].free; if (!free || walls === undefined) walls = Game.s.home.walls; const why = verify(Game.s, items, walls); if (why) return why;
    const r = await Game.commit(s => { const old = s.home.items, oldW = s.home.walls, by = new Map(items.map(i => [i.id, i])); if (free) s.home.walls = (walls || []).map(w => [...w]); s.home.items = old.map(o => { const { x, y, dir, on } = by.get(o.id); return tag(room(s), { ...o, x, y, dir, on: !!on }); }); const b = s.home.beds; if (isObj(b)) s.home.beds = Object.fromEntries(Object.entries(b).filter(([k]) => { const i = by.get(k); return !i || i.on; })); return () => { s.home.items = old; if (free) { if (oldW === undefined) delete s.home.walls; else s.home.walls = oldW; } if (b === undefined) delete s.home.beds; else s.home.beds = b; }; });      // 收回倉庫的睡墊，指派一起解除
    return r === 'ok' ? '' : r === 'busy' ? '正在存檔，請稍候再按一次' : '存檔寫不進去，布置還沒有儲存';
  }
  // 放一件家具進倉庫。呼叫的人負責存檔：玩家的製作走 craft()，直接呼叫的只有開發者面板
  function give(s, kind, n = 1) { if (!def(s) || !HOME_ITEMS[kind]) return false; for (let k = 0; k < n; k++) s.home.items.push({ id: 'h' + s.home.next++, kind, x: 0, y: 0, dir: 0, on: false }); return true; }
  return { tag, room, roomOf, nextOf, plan, upgrade, ensure, owned, def, quote, buy, welcome, verify, apply, give, count, plansFor, buyPlan, knows, makeable, craft, residents, bedOf, setLive, setBed };
})();


// 四季配置只記錄擺出的家具。先保留原編號，缺編號時以同款未占用的家具補足。
const SeasonRooms=(()=>{
  function capture(s){
    const h=s.home;
    return {type:h.type,items:h.items.filter(i=>i.on).map(({id,kind,x,y,dir})=>({id,kind,x,y,dir})),
      walls:HOME_ROOMS[Home.def(s).room].free?(h.walls||[]).map(w=>[...w]):[],
      live:[...Home.residents(s)],beds:{...h.beds}};
  }
  function inspect(s,p){
    const h=s.home,d=Home.def(s);
    if(!d||p?.type!==h.type)return {why:'房型不同，保留原方案。可另存目前住宅。'};
    const base=HOME_ROOMS[d.room];
    if(!Array.isArray(p.items)||!p.items.every(i=>i&&typeof i.id==='string'&&Object.hasOwn(HOME_ITEMS,i.kind))||
       new Set(p.items.map(i=>i.id)).size!==p.items.length||!Array.isArray(p.walls)||!Array.isArray(p.live)||
       !p.beds||typeof p.beds!=='object')return {why:'方案資料不完整'};
    const why=base.free?HomeGrid.checkWalls(base,p.walls):p.walls.length?'這個房型不支援自訂牆壁':'';
    if(why)return {why};
    const items=h.items.map(i=>({...i,on:false})),map=new Map(),missing={};
    for(const i of p.items){
      const it=items.find(x=>x.id===i.id&&x.kind===i.kind);
      if(it){it.on=true;map.set(i.id,it)}
    }
    for(const i of p.items){
      const it=map.get(i.id)||items.find(x=>!x.on&&x.kind===i.kind);
      if(!it){missing[i.kind]=(missing[i.kind]||0)+1;continue}
      Object.assign(it,{x:i.x,y:i.y,dir:i.dir,on:true});map.set(i.id,it);
    }
    if(Object.keys(missing).length)return {why:'缺少 '+Object.entries(missing).map(([k,n])=>HOME_ITEMS[k].name+' × '+n).join('、')};
    if(p.live.length>d.dogs||new Set(p.live).size!==p.live.length||p.live.some(id=>!Dogs.owned(s,id)))return {why:'入住名單超出上限或缺少夥伴'};
    const beds={},used=new Set();
    for(const [k,id] of Object.entries(h.beds||{}))if(h.liveOdd?.includes(id)||h.odd?.some(x=>x?.id===k)){beds[k]=id;used.add(id)}
    for(const [k,id] of Object.entries(p.beds)){
      if(beds[k]===id)continue;
      const mat=map.get(k);
      if(mat?.kind!=='mat'||!p.live.includes(id)||used.has(id)||Object.hasOwn(beds,mat.id))return {why:'睡墊重複、缺少睡墊或入住夥伴'};
      beds[mat.id]=id;used.add(id);
    }
    const reason=Home.verify(s,items,p.walls);if(reason)return {why:reason};
    const home={...h,items,live:p.live.slice(),beds};
    if(base.free)home.walls=p.walls.map(w=>w.slice());
    const room=Home.roomOf(h.type,p.walls);
    for(const i of items)Home.tag(room,i);
    return {home};
  }
  function store(s,k){
    if(!Home.def(s)||!Life.valid(k,3))return;
    const p=capture(s);if(inspect(s,p).why)return;
    return {patch:{roomPlans:{...s.roomPlans,[k]:p}}};
  }
  function apply(s,k){
    if(!Life.valid(k,3)||typeof HomeUI!=='undefined'&&HomeUI.isOpen)return;
    const {home}=inspect(s,s.roomPlans?.[k]);
    if(home)return {patch:{home}};
  }
  return {capture,inspect,store,apply};
})();
