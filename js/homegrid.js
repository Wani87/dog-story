// 室內格網的規則：房間、家具占格、能不能放、會不會把路堵死、小狗怎麼走。只算資料，不碰畫面，也不碰存檔。
// 座標：x 往畫面右下、y 往畫面左下，左上角牆角是 (0,0)。家具記左上角那一格（x、y 最小的格子）。
// 畫面見 homeui.js；美術規格見 溫暖的新家_美術規格/README.md
const HOME_ROOMS = {
  // door：門在左後牆（x=0）的第幾格；entry：入屋要留空的格子；window：右後牆（y=0）窗戶從第幾格開始、占幾格
  sample: { name: '樣品屋', w: 9, d: 9, door: 5, entry: [[0, 5], [1, 5]], window: [2, 2] },
  cabin: { name: '小型木屋', w: 9, d: 9, door: 5, entry: [[0, 5], [1, 5]], window: [2, 2] },      // 正式住宅，價格和件數上限在 home.js
  // 有隔間的房子：zones 各房間的範圍；gates 門洞（cells 是門洞的格子，inner 是門洞裡側那一格要走得到）；wall 內牆占住的格子，不能放也不能走
  //   內牆只畫矮牆（homeui.js 的 LOW 格高），才不會擋住後面房間。segs：內牆薄板 [x0, x1, y0, y1]；posts：門框柱子。門洞裡面什麼都不能放，兩格寬讓小狗錯身
  //   入口和小型木屋對齊：木屋的 (0,5) ＝ 這裡的 (0,7)，搬家的對應見 home.js 的 HOMES.house.shift
  house: { name: '中型住宅', w: 13, d: 11, door: 7, entry: [[0, 7], [1, 7]], windows: [[1.5, 2], [8.5, 2]],
    zones: [{ id: 'living', name: '客廳', x: 0, y: 5, w: 13, d: 6 }, { id: 'bedroom', name: '臥室', x: 6, y: 0, w: 7, d: 4 }, { id: 'study', name: '書房', x: 0, y: 0, w: 5, d: 4 }],
    gates: [{ zone: 'study', cells: [[2, 4], [3, 4]], inner: [[2, 3], [3, 3]] }, { zone: 'bedroom', cells: [[8, 4], [9, 4]], inner: [[8, 3], [9, 3]] }],
    wall: [[0, 4], [1, 4], [4, 4], [5, 4], [6, 4], [7, 4], [10, 4], [11, 4], [12, 4], [5, 0], [5, 1], [5, 2], [5, 3]],
    segs: [[0, 1.72, 4.34, 4.66], [4.28, 7.72, 4.34, 4.66], [10.28, 13, 4.34, 4.66], [5.34, 5.66, 0, 4.34]],
    posts: [[1.72, 2, 4.28, 4.72], [4, 4.28, 4.28, 4.72], [7.72, 8, 4.28, 4.72], [10, 10.28, 4.28, 4.72]] },
  // free：格局由玩家自己排。牆和門洞存在 state.home.walls，用 HomeGrid.build() 算出 wall、gates、segs、posts、zones，其他地方不用分辨是固定隔間還是自己排的
  large: { name: '大型木屋', w: 17, d: 15, door: 9, entry: [[0, 9], [1, 9]], windows: [[1.5, 2], [6, 2], [11, 2]], free: true }
};
// w、d＝朝向 0 時沿 x、y 各占幾格；h＝高度（格）；dirs＝有幾個朝向（0 正面朝左下、1 正面朝右下）
// layer：rug 鋪在最底下，可以踩、可以和家具疊；floor 一般家具。flat＝矮的，角色畫在它上面
// round＝圓底家具的影子半徑（格）；inset＝方形影子從占格內縮多少（圖的腳有內縮）
// use：小狗怎麼用（走到旁邊一格再做）；need＝旁邊至少要留一格走得到
const HOME_ITEMS = {
  bed:    { name: '單人床',   code: 'home_bed',    w: 2, d: 3, h: 0.75, dirs: 2, inset: 0.24, need: true },
  chair:  { name: '小木椅',   code: 'home_chair',  w: 1, d: 1, h: 1.2,  dirs: 2, inset: 0.14 },
  table:  { name: '圓木桌',   code: 'home_table',  w: 2, d: 2, h: 0.95, dirs: 1, round: 0.62 },
  mat:    { name: '小狗睡墊', code: 'home_mat',    w: 2, d: 2, h: 0.12, dirs: 1, inset: 0.1, flat: true, need: true, use: 'sleep' },
  bowl:   { name: '食物碗',   code: 'home_bowl',   w: 1, d: 1, h: 0.25, dirs: 1, round: 0.36, need: true, use: 'eat' },
  toybox: { name: '玩具箱',   code: 'home_toybox', w: 1, d: 1, h: 0.7,  dirs: 2, need: true, use: 'sniff' },
  plant:  { name: '盆栽',     code: 'home_plant',  w: 1, d: 1, h: 1.6,  dirs: 1, round: 0.32 },
  rug:    { name: '小地毯',   code: 'home_rug',    w: 2, d: 2, h: 0,    dirs: 1, layer: 'rug', flat: true },
  // 第二批圖紙：在村莊的伐木工那裡買（價格和配方在 home.js）
  lowtable:   { name: '茶几',     code: 'home_lowtable',   w: 2, d: 1, h: 0.5,  dirs: 2, inset: 0.12 },
  nightstand: { name: '床頭櫃',   code: 'home_nightstand', w: 1, d: 1, h: 0.75, dirs: 2, inset: 0.1 },
  lamp:       { name: '立燈',     code: 'home_lamp',       w: 1, d: 1, h: 1.6,  dirs: 1, round: 0.24 },
  runner:     { name: '長地毯',   code: 'home_runner',     w: 2, d: 3, h: 0,    dirs: 2, layer: 'rug', flat: true },
  desk:       { name: '書桌',     code: 'home_desk',       w: 2, d: 1, h: 1,    dirs: 2, inset: 0.12 },
  bookcase:   { name: '書櫃',     code: 'home_bookcase',   w: 2, d: 1, h: 1.9,  dirs: 2, inset: 0.1 },
  armchair:   { name: '扶手椅',   code: 'home_armchair',   w: 1, d: 1, h: 1.15, dirs: 2, inset: 0.08 },
  wardrobe:   { name: '衣櫃',     code: 'home_wardrobe',   w: 2, d: 1, h: 1.9,  dirs: 2, inset: 0.1 },
  sofa:       { name: '雙人沙發', code: 'home_sofa',       w: 2, d: 1, h: 1.15, dirs: 2, inset: 0.08 },
  // 第二批 2A（2026-12-27）：圖打包進遊戲之前，村莊不會賣圖紙（home.js 的 plansFor）
  basket:   { name: '收納籃', code: 'home_basket',   w: 1, d: 1, h: 0.6,  dirs: 1, round: 0.36 },
  doll:     { name: '玩偶',   code: 'home_doll',     w: 1, d: 1, h: 0.75, dirs: 1, round: 0.3 },
  bench:    { name: '長椅',   code: 'home_bench',    w: 2, d: 1, h: 0.5,  dirs: 2, inset: 0.1 },
  screen:   { name: '屏風',   code: 'home_screen',   w: 2, d: 1, h: 1.7,  dirs: 2, inset: 0.2 },
  showcase: { name: '展示櫃', code: 'home_showcase', w: 2, d: 1, h: 1.7,  dirs: 2, inset: 0.1 },
  // 第二批 2B：有互動。front＝小狗只從正面用，正面至少一格要走得到；parts＝除了本體還要的圖
  yarn:      { name: '毛線球',   code: 'home_yarn',      w: 1, d: 1, h: 0.45, dirs: 1, round: 0.24, need: true, use: 'yarn' },
  doghouse:  { name: '室內狗屋', code: 'home_doghouse',  w: 2, d: 2, h: 1.9,  dirs: 2, inset: 0.12, need: true, front: true, use: 'den', parts: ['home_doghouse_l_front', 'home_doghouse_r_front'] },
  desklamp: { name: '桌燈', code: 'home_desklamp', w: 1, d: 1, h: 0, dirs: 1, layer: 'top' },
  vase: { name: '花瓶', code: 'home_vase', w: 1, d: 1, h: 0, dirs: 1, layer: 'top' },
  photo: { name: '相框', code: 'home_photo', w: 1, d: 1, h: 0, dirs: 2, layer: 'top' },
  walllamp: { name: '壁燈', code: 'home_walllamp', w: 1, d: 1, h: 0, dirs: 1, layer: 'wall' },
  clock: { name: '時鐘', code: 'home_clock', w: 1, d: 1, h: 0, dirs: 1, layer: 'wall' },
  picture: { name: '牧場掛畫', code: 'home_picture', w: 1, d: 1, h: 0, dirs: 1, layer: 'wall' },
  pennant: { name: '紀念旗', code: 'home_pennant', w: 1, d: 1, h: 0, dirs: 1, layer: 'wall' },
  fireplace: { name: '壁爐',     code: 'home_fireplace', w: 2, d: 1, h: 1.6,  dirs: 2, inset: 0.06, need: true, front: true, use: 'warm', parts: ['home_fire'] }
};
const HomeGrid = (() => {
  const key = (x, y) => x + ',' + y, layer = it => HOME_ITEMS[it.kind].layer || 'floor';
  const size = (kind, dir) => { const f = HOME_ITEMS[kind]; return dir % 2 ? [f.d, f.w] : [f.w, f.d]; };
  function cells(it) { if (decor(it)) return []; const [w, d] = size(it.kind, it.dir), L = []; for (let y = 0; y < d; y++) for (let x = 0; x < w; x++) L.push([it.x + x, it.y + y]); return L; }
  const inside = (room, x, y) => x >= 0 && y >= 0 && x < room.w && y < room.d;
  // 桌面沿用桌子的左上格，牆位沿用外牆邊格。兩者都不占地。
  const decor = i => ['top','wall'].includes(layer(i));
  const table = i => ['table','desk','lowtable','nightstand'].includes(i.kind);
  const same = (a,b) => a.x === b.x && a.y === b.y;
  const child = (items,i) => table(i) && i.on && items.find(o => o.on && layer(o) === 'top' && same(i,o));
  const ordered = items => [...items].sort((a,b) => Number(decor(a)) - Number(decor(b)));
  const placed = items => items.filter(i => i.on);
  const has = (L, x, y) => !!L && L.some(c => c[0] === x && c[1] === y);
  const isWall = (room, x, y) => has(room.wall, x, y), isGate = (room, x, y) => !!room.gates && room.gates.some(g => has(g.cells, x, y));
  // 這一格在哪個房間；內牆、門洞和沒有隔間的房子回傳 null
  const zoneAt = (room, x, y) => room.zoneMap ? room.zoneMap.get(key(x, y)) || null : (room.zones || []).find(z => x >= z.x && y >= z.y && x < z.x + z.w && y < z.y + z.d) || null;
  // 走不過去的格子（地毯以外的家具；給了 room 就連內牆一起算）
  function solid(items, room) { const S = new Set((room && room.wall || []).map(c => key(...c))); placed(items).forEach(i => { if (layer(i) === 'floor') cells(i).forEach(([x, y]) => S.add(key(x, y))); }); return S; }
  // 從門口走得到的格子
  function reach(room, S) {
    const [sx, sy] = room.entry[0], R = new Set(); if (S.has(key(sx, sy))) return R; const Q = [[sx, sy]]; R.add(key(sx, sy));
    while (Q.length) { const [x, y] = Q.pop(); [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([a, b]) => { const nx = x + a, ny = y + b, k = key(nx, ny); if (inside(room, nx, ny) && !S.has(k) && !R.has(k)) { R.add(k); Q.push([nx, ny]); } }); }
    return R;
  }
  // 家具四周（不含斜角）的格子
  function around(room, it) { const C = cells(it), own = new Set(C.map(c => key(...c))), L = []; C.forEach(([x, y]) => [[0, 1], [1, 0], [-1, 0], [0, -1]].forEach(([a, b]) => { const k = key(x + a, y + b); if (inside(room, x + a, y + b) && !own.has(k)) { own.add(k); L.push([x + a, y + b]); } })); return L; }
  // 正面那一排的格子：朝向 0 在 y 大的那邊（畫面左下），朝向 1 在 x 大的那邊（畫面右下）
  function front(room, it) { const [w, d] = size(it.kind, it.dir), L = []; if (it.dir % 2) for (let y = 0; y < d; y++) L.push([it.x + w, it.y + y]); else for (let x = 0; x < w; x++) L.push([it.x + x, it.y + d]); return L.filter(c => inside(room, ...c)); }
  const access = (room, it) => HOME_ITEMS[it.kind].front ? front(room, it) : around(room, it);      // 要用這件家具得走到哪裡
  // 小狗要用這件家具時可以站的格子
  function spots(room, items, it) { const R = reach(room, solid(items, room)); return access(room, it).filter(c => R.has(key(...c))); }
  // ---- 自己排的格局 ----
  // walls：[[x, y, t]]，t：0 牆、1 門洞。牆佔一整格，畫成薄板，和旁邊的牆、門洞、房子外牆自動接起來
  const wallOk = (base, x, y) => Number.isInteger(x) && Number.isInteger(y) && inside(base, x, y) && !has(base.entry, x, y);
  function build(base, walls) {
    const M = new Map((walls || []).map(w => [key(w[0], w[1]), w[2] === 1 ? 1 : 0])), r = { ...base, wall: [], gates: [], segs: [], posts: [] }, A = 0.34, B = 0.66, at = (x, y) => M.get(key(x, y));
    const link = (x, y) => !inside(base, x, y) || M.has(key(x, y)), flat = (x, y) => link(x - 1, y) || link(x + 1, y), door = (x, y, v) => at(x, y) === 1 && upright(x, y) === v, P = 0.28, E = 0.28;
    // 門洞的方向：左右兩邊有牆就是橫的，否則直的。v＝直的（牆沿著 y 走）
    const solidAt = (x, y) => !inside(base, x, y) || at(x, y) === 0, upright = (x, y) => { const h = solidAt(x - 1, y) + solidAt(x + 1, y), v = solidAt(x, y - 1) + solidAt(x, y + 1); return v > h || v === h && !flat(x, y); };
    const post = (x0, x1, y0, y1) => r.posts.push([x0, x1, y0, y1]);
    for (let y = 0; y < base.d; y++) for (let x = 0; x < base.w; x++) {
      const t = at(x, y); if (t === undefined) continue; if (t === 1) { r.gates.push({ cells: [[x, y]], v: upright(x, y) }); continue; } r.wall.push([x, y]);
      // 四個方向各伸到哪裡：接著就伸到格子邊，接到門洞就留一根柱子的寬度
      const L = link(x - 1, y) && !door(x - 1, y, true), R = link(x + 1, y) && !door(x + 1, y, true), U = link(x, y - 1) && !door(x, y - 1, false), D = link(x, y + 1) && !door(x, y + 1, false), dl = door(x - 1, y, false), dr = door(x + 1, y, false), du = door(x, y - 1, true), dd = door(x, y + 1, true), h = L || R || !U && !D;
      if (h) r.segs.push([L ? x + (dl ? P : 0) : x + A, R ? x + 1 - (dr ? P : 0) : x + B, y + A, y + B]);
      if (U) r.segs.push([x + A, x + B, y + (du ? P : 0), h ? y + A : D ? y + 0.5 : y + B]); if (D) r.segs.push([x + A, x + B, h ? y + B : U ? y + 0.5 : y + A, y + 1 - (dd ? P : 0)]);
      if (dl) post(x, x + P, y + E, y + 1 - E); if (dr) post(x + 1 - P, x + 1, y + E, y + 1 - E); if (du) post(x + E, x + 1 - E, y, y + P); if (dd) post(x + E, x + 1 - E, y + 1 - P, y + 1);
    }
    r.segs = join(r.segs); r.zoneMap = zones(r, M); return r;
  }
  // 頭尾相接的薄板併成一段，畫起來才不會有接縫
  function join(L) {
    const S = L.map(q => [...q]), near = (a, b) => Math.abs(a - b) < 1e-6; for (let go = true; go;) { go = false; for (let i = 0; i < S.length && !go; i++) for (let j = 0; j < S.length; j++) { if (i === j) continue; const a = S[i], b = S[j]; if (near(a[2], b[2]) && near(a[3], b[3]) && near(a[1], b[0])) a[1] = b[1]; else if (near(a[0], b[0]) && near(a[1], b[1]) && near(a[3], b[2])) a[3] = b[3]; else continue; S.splice(j, 1); go = true; break; } } return S;
  }
  // 牆和門洞隔出來的房間。只有一間就不分。回傳 格子 → 房間；房間記在 r.zones，大門那間排第一
  function zones(r, M) {
    const Z = new Map(), L = [], order = [r.entry[0]]; for (let y = 0; y < r.d; y++) for (let x = 0; x < r.w; x++) order.push([x, y]);
    order.forEach(([a, b]) => { if (M.has(key(a, b)) || Z.has(key(a, b))) return; const z = { id: 'r' + (L.length + 1), name: '', cells: [] }, Q = [[a, b]]; L.push(z); Z.set(key(a, b), z); while (Q.length) { const [x, y] = Q.pop(); z.cells.push([x, y]); [[1, 0], [-1, 0], [0, 1], [0, -1]].forEach(([p, q]) => { const n = key(x + p, y + q); if (inside(r, x + p, y + q) && !M.has(n) && !Z.has(n)) { Z.set(n, z); Q.push([x + p, y + q]); } }); } });
    L.forEach(z => { const X = z.cells.map(c => c[0]), Y = z.cells.map(c => c[1]); z.x = Math.min(...X); z.y = Math.min(...Y); z.w = Math.max(...X) - z.x + 1; z.d = Math.max(...Y) - z.y + 1; }); if (L.length > 1) r.zones = L; else delete r.zones; return L.length > 1 ? Z : null;
  }
  // 依擺設替房間取名字：有床是臥室、有睡墊或食物碗是小狗房，大門那間是客廳，其他依序編號。重複的加上編號
  function nameZones(room, items) {
    if (!room.zoneMap) return; const use = {}, of = new Map(room.zones.map(z => [z, new Set()])); placed(items).forEach(i => { const z = room.zoneMap.get(key(i.x, i.y)); if (z) of.get(z).add(i.kind); });
    room.zones.forEach((z, i) => { const K = of.get(z), n = !i ? '客廳' : K.has('bed') ? '臥室' : K.has('mat') || K.has('bowl') ? '小狗房' : '房間'; use[n] = (use[n] || 0) + 1; z.name = n + (use[n] > 1 ? use[n] : ''); });
  }
  // 有沒有房間沒有門、走不進去（只看牆，不看家具）
  const sealed = room => { if (!room.zoneMap) return null; const R = reach(room, solid([], room)); return room.zones.find(z => !z.cells.some(c => R.has(key(...c)))) || null; };
  // 家具把某個房間的門口整個堵死。整間都擺滿的小房間不算
  const shutZone = (room, items, R) => { if (!room.zoneMap) return null; const S = solid(items, room), open = sealed(room); return room.zones.find(z => z !== open && !z.cells.some(c => R.has(key(...c))) && z.cells.some(c => !S.has(key(...c)))) || null; };
  // 檢查牆的排法。回傳 '' 可以，否則是原因
  function checkWalls(base, walls) {
    if (!Array.isArray(walls) || walls.some(w => !Array.isArray(w) || !wallOk(base, w[0], w[1]) || w[2] !== 0 && w[2] !== 1)) return '牆的位置不對'; if (new Set(walls.map(w => key(w[0], w[1]))).size !== walls.length) return '牆重疊了';
    return sealed(build(base, walls)) ? '有房間沒有門，走不進去。請在牆上加一個門洞' : '';
  }
  // 能不能放。回傳 '' 可以，否則是原因
  function check(room, items, it) {
    if (decor(it)) {
      const {x,y} = it, rest = placed(items).filter(o => o.id !== it.id);
      if (!Number.isInteger(x) || !Number.isInteger(y) || !inside(room,x,y)) return '超出房間了';
      if (layer(it) === 'wall') {
        if ((x === 0) === (y === 0)) return '請選兩側外牆，避開牆角';
        if (!x && y === room.door) return '門口要留空';
        if (!y && (room.windows || [room.window]).some(([a,w]) => x < a+w && x+1 > a)) return '窗戶要留空';
      } else if (!rest.some(o => table(o) && same(it,o))) return '請選圓木桌、茶几、床頭櫃或書桌';
      return rest.some(o => layer(it) === layer(o) && same(it,o)) ? '這個位置已有擺飾' : '';
    }
    const C = cells(it); if (C.some(([x, y]) => !inside(room, x, y))) return '超出房間了';
    if (C.some(([x, y]) => isWall(room, x, y))) return '這裡是牆壁'; if (C.some(([x, y]) => isGate(room, x, y))) return '門洞要留空，才走得過去';
    const mine = new Set(C.map(c => key(...c))), rest = placed(items).filter(o => o.id !== it.id);
    const hit = rest.find(o => layer(o) === layer(it) && cells(o).some(c => mine.has(key(...c)))); if (hit) return `和${HOME_ITEMS[hit.kind].name}重疊了`;
    if (layer(it) === 'rug') return '';
    if (room.entry.some(c => mine.has(key(...c)))) return '門口要留空，不然進不來';
    const all = [...rest, { ...it, on: true }], R = reach(room, solid(all, room));
    const gate = (room.gates || []).find(g => g.inner && !g.inner.some(c => R.has(key(...c)))); if (gate) return `會把${room.zones.find(z => z.id === gate.zone).name}的門口堵死`;
    const blocked = shutZone(room, all, R); if (blocked) return `會把${blocked.name}堵死，走不進去`;
    const shut = all.find(o => HOME_ITEMS[o.kind].need && !access(room, o).some(c => R.has(key(...c)))); if (shut) return shut.id === it.id ? HOME_ITEMS[it.kind].front ? '正面要留空，小狗才用得到' : '四周都被擋住，走不到這裡' : `會把${HOME_ITEMS[shut.kind].name}的路堵死`;
    return '';
  }
  // 最短路：八方向，不從家具的角切過去。回傳格子清單（含起點、終點），走不到是 null
  function path(room, S, from, to) {
    const T = key(...to), F = key(...from); if (S.has(T) || !inside(room, ...to)) return null; if (T === F) return [from];
    const cost = { [F]: 0 }, prev = {}, Q = [[0, from]], done = new Set(), free = (x, y) => inside(room, x, y) && !S.has(key(x, y));
    while (Q.length) {
      let m = 0; for (let i = 1; i < Q.length; i++) if (Q[i][0] < Q[m][0]) m = i;
      const [c, [x, y]] = Q.splice(m, 1)[0], k = key(x, y); if (done.has(k)) continue; done.add(k);
      if (k === T) { const L = [to]; let p = k; while (prev[p]) { L.unshift(prev[p]); p = key(...prev[p]); } return L; }
      for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) {
        if (!a && !b || !free(x + a, y + b) || a && b && (!free(x + a, y) || !free(x, y + b))) continue;
        const n = key(x + a, y + b), v = c + (a && b ? 1.4143 : 1); if (!(n in cost) || v < cost[n] - 1e-9) { cost[n] = v; prev[n] = [x, y]; Q.push([v, [x + a, y + b]]); }
      }
    }
    return null;
  }
  const length = L => L.reduce((s, c, i) => i ? s + Math.hypot(c[0] - L[i - 1][0], c[1] - L[i - 1][1]) : 0, 0);
  // 離 (x, y) 最近、而且走得到門口的格子：角色被家具壓到時移過去
  function safe(room, items, x, y) { let best = room.entry[0], d = 1e9; reach(room, solid(items, room)).forEach(k => { const c = k.split(',').map(Number), v = Math.hypot(c[0] + 0.5 - x, c[1] + 0.5 - y); if (v < d) { d = v; best = c; } }); return best; }
  // 幫新拿出來的家具找一個放得下的位置，從房間中間往外找（near：改成從這一點往外找）
  function findSpot(room, items, it, near = null) {
    const L = []; for (let y = 0; y < room.d; y++) for (let x = 0; x < room.w; x++) L.push([x, y]); const [w, d] = size(it.kind, it.dir), m = ([x, y]) => Math.hypot(x + w / 2 - (near ? near[0] : room.w / 2), y + d / 2 - (near ? near[1] : room.d / 2));
    return L.sort((a, b) => m(a) - m(b)).find(([x, y]) => !check(room, items, { ...it, x, y })) || null;
  }
  return { decor, table, child, ordered, build, wallOk, checkWalls, sealed, nameZones, isWall, isGate, zoneAt, key, size, cells, layer, inside, placed, solid, reach, around, front, spots, check, path, length, safe, findSpot };
})();
