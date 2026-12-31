// 室內畫面：樣品屋和正式住宅共用。格網規則在 homegrid.js，買房和存檔規則在 home.js。
// HomeUI.open() 不傳東西＝樣品屋：借用家具加示範犬，擺設離開就丟掉。
// HomeUI.open({ title, room, items, max, apply, craft })＝正式住宅：items 是複本，按「套用並儲存」才呼叫 apply(items)；craft() 打開製作清單，回傳製作後的全部家具。
// 入住的小狗：residents() 回傳 [{ id, name, trait, trust, shiny, bed 睡墊的家具編號 }]，manage(睡墊挑選) 打開入住管理，setBed(睡墊, 小狗) 存檔。牠們做什麼在 homelife.js。
// HomeUI.open({ view: true, ... })＝只看不動（升級前的格局預覽）：沒有布置、沒有小狗、不存檔，按鈕只有「看完了」。
// 有隔間的房子（room.zones）：多了看各房間的按鈕，鏡頭會跟著主角。內牆、門框目前用現有牆圖切矮，正式圖的需求見 溫暖的新家_美術規格/第4階段/。
// 大型木屋（room.free）：open 多給 walls（牆的複本），布置時多一頁「牆壁」，apply(items, walls) 一起存。S.base 是空的格網，S.room 是加上牆之後的。
// open({ wake: 床的家具編號 })＝早上在床邊醒來。
// 整個檔案不可以寫 Game.s、不可以呼叫 Game.save()，也不推進時間。
// 鏡頭和戶外一樣：45° 斜側、向下約 34°。一格的地面菱形寬 : 高 = 160 : 90，角色比例沿用戶外（1 格＝1 個場景單位）。
// 有正式圖（代號見 HOME_ITEMS 的 code、下面的 SURFACE）就用圖，沒有或載入失敗才畫占位方塊。
const HomeUI = (() => {
  const LOW = 1.125, POST = 1.45;      // 內牆、門框柱子的高度（格）
  const ZONE = { living: '#d9a24a', bedroom: '#d9809a', study: '#5f9a86' };      // 各房間地板的淡色，和格線模式的標示
  const TINT = ['#d9a24a', '#d9809a', '#5f9a86', '#7d8fd0', '#b98ac9', '#c98a5a', '#6aa9c2'];      // 自己排的房間，依序上色
  const TILT = 0.5625, RISE = 0.829, WALL = 3.75;      // 菱形高寬比、垂直高度的縮短比例、牆高（格）
  const DOGS3 = [['小', 'pomeranian_spring'], ['中', 'shiba_sakura'], ['大', 'saintbernard_maple']];
  const COLOR = { lowtable: '#c98d55', nightstand: '#b98652', lamp: '#e9d9a8', runner: '#4f8f80', desk: '#c98d55', bookcase: '#a9713f', armchair: '#8fa874', wardrobe: '#b98652', sofa: '#8fa874', bed: '#8fb3d9', chair: '#d9a066', table: '#c98d55', mat: '#e58fa6', bowl: '#e3c34f', toybox: '#a58ad6', plant: '#7fbf6a', rug: '#e8b89a', basket: '#d9b06a', doll: '#d8a0a0', bench: '#c98d55', screen: '#e6d3ae', showcase: '#a9713f', yarn: '#d9707f', doghouse: '#c98d55', fireplace: '#a89c8e' };
  const SURFACE = { floor: 'home_floor', wall: 'home_wall', door: 'home_door', window: 'home_window', low: 'home_wall_low', cap: 'home_wall_cap', post: 'home_wall_post', post2: 'home_wall_post_r', sill: 'home_door_sill' };      // 後五張是內牆，還沒有圖時用牆圖下半截和木色代替
  // 正式圖在遊戲裡一格菱形寬 160 px；圖的底邊中央往上 pad 是占地範圍的最低點那條線（見美術規格）
  const ART = { CELL: 160, PAD: 0.03 };
  // 本機 #decor 可在樣品屋借用未交圖的擺飾，離屋即清除。
  const START = [['bed', 7, 0], ['table', 3, 3], ['chair', 5, 4], ['bowl', 8, 5], ['toybox', 0, 8], ['plant', 0, 0], ['rug', 5, 6], ['mat', 0, 0, 0, false]];
  if (location.hash === '#decor') for (const kind of ['desk','nightstand','lowtable','desklamp','vase','photo','walllamp','clock','picture','pennant']) START.push([kind,0,0,0,false]);
  const $ = id => document.getElementById(id), R = (a, b) => a + Math.random() * (b - a);
  const el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x !== undefined) n.textContent = x; return n; };
  let S = null;      // 開著的時候才有；{ room, items, hero, dog 示範犬, dogs 房間裡的全部小狗, edit, held, ... }
  let cur = null;      // 正在演算哪一隻小狗（行為 generator 每次往下走之前設定）

  // ---------- 座標 ----------
  const pt = (x, y, z = 0) => [S.ox + (x - y) * S.hw, S.oy + (x + y) * S.hh - z * S.vz];
  const back = (px, py) => { const a = (px - S.ox) / S.hw, b = (py - S.oy) / S.hh; return [(a + b) / 2, (b - a) / 2]; };
  function layout() {
    const box = $('home-stage').getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2), c = S.cv, r = S.room; if (!box.width) return;
    if (c.width !== Math.round(box.width * dpr) || c.height !== Math.round(box.height * dpr)) { c.width = Math.round(box.width * dpr); c.height = Math.round(box.height * dpr); }
    S.dpr = dpr; S.w = box.width; S.h = box.height;
    const uw = (r.w + r.d) * Math.SQRT1_2, uh = uw * TILT + WALL * RISE;      // 整間房的寬高（格）
    S.u = Math.min(S.w / (uw + 0.3), S.h / (uh + 0.5)) * S.zoom; S.hw = S.u * Math.SQRT1_2; S.hh = S.hw * TILT; S.vz = S.u * RISE;
    if (S.zoom === 1) S.px = S.py = 0;
    const fw = uw * S.u, fh = uh * S.u, mx = Math.max(0, (fw - S.w) / 2 + 20), my = Math.max(0, (fh - S.h) / 2 + 20);
    S.px = Math.max(-mx, Math.min(mx, S.px)); S.py = Math.max(-my, Math.min(my, S.py));
    S.ox = S.w / 2 + S.px + (r.d - r.w) / 2 * S.hw; S.oy = (S.h - fh) / 2 + WALL * S.vz + S.py;
  }
  // 房間越大，整間看得越小，所以放大的上限跟著提高：家具最大都能放到和小木屋一樣大
  const zoomMax = () => 2.7 * (S.room.w + S.room.d) / 18;
  function zoomTo(z, x = S.w / 2, y = S.h / 2) { const g = back(x, y); S.zoom = Math.max(1, Math.min(zoomMax(), z)); if (S.zoom < 1.03) { S.zoom = 1; S.px = S.py = 0; } layout(); const q = pt(...g); S.px += x - q[0]; S.py += y - q[1]; layout(); }
  // 看某個房間（id）或整棟（all）
  function look(id) {
    const r = S.room, z = (r.zones || []).find(o => o.id === id); S.follow = false; if (id === 'me') { near(); viewBar('me'); return; } if (!z) { zoomTo(1); viewBar('all'); return; }
    S.zoom = 1; layout(); const zw = (z.w + z.d) * Math.SQRT1_2, k = Math.min(S.w / (zw + 0.6) / S.u, S.h / (zw * TILT + 2.6) / S.u); S.zoom = Math.max(1, Math.min(zoomMax(), k)); layout(); centerOn(z.x + z.w / 2 - 0.7, z.y + z.d / 2 - 0.7); viewBar(id);
  }
  // 放大時鏡頭跟著主角：走到畫面邊緣才慢慢移過去。自己拖曳過畫面就先不跟，下次走路再跟
  function follow2(dt) {
    if (!S.follow || S.zoom <= 1 || S.press || S.pinch || !S.hero.moving) return; const q = pt(S.hero.x, S.hero.y, 0.9), mx = S.w * 0.28, my = S.h * 0.3, k = Math.min(1, dt * 5), dx = Math.max(mx - q[0], 0) + Math.min(S.w - mx - q[0], 0), dy = Math.max(my - q[1], 0) + Math.min(S.h - my - q[1], 0);
    if (dx || dy) { S.px += dx * k; S.py += dy * k; layout(); }
  }
  // 大房子平常看多近：一格大約和小木屋一樣大，主角在中間
  const wide = () => S.room.w > 9;
  function near() { S.zoom = 1; layout(); zoomTo(S.w < 900 ? 1.55 * (S.room.w + S.room.d) / 24 : 1.45); centerOn(S.hero.x - 0.5, S.hero.y - 0.5); S.follow = true; }
  // 左上角看各房間的按鈕。自己排格局的房子，房間會變，名字也會跟著擺設變
  function views() {
    const n = $('home-view'), r = S.room; if (!n) return; const L = r.zones || r.free ? [['all', '全景'], ...(r.free ? [['me', '主角']] : []), ...(r.zones || []).filter(z => !z.cells || z.cells.length > 3).map(z => [z.id, z.name])] : [], k = L.join('|'); if (S.viewKey === k) return; S.viewKey = k;
    n.replaceChildren(...L.map(([id, t]) => { const b = el('button', '', t); b.type = 'button'; b.dataset.view = id; b.addEventListener('click', () => { if (S) look(id); }); return b; })); viewBar();
  }
  // 牆改過之後重算格網
  function rebuild() { S.room = HomeGrid.build(S.base, S.walls); S.parts = null; S.bgKey = null; moved(); }
  function viewBar(look) {      // 目前看的是哪個房間
    const n = $('home-view'); if (!n) return; if (look) { [...n.children].forEach(b => b.classList.toggle('on', b.dataset.view === look)); return; } const c = back(S.w / 2, S.h / 2 + 0.6 * S.vz).map(Math.floor), z = S.zoom > 1 && HomeGrid.zoneAt(S.room, ...c), id = z ? z.id : S.zoom === 1 ? 'all' : ''; [...n.children].forEach(b => b.classList.toggle('on', b.dataset.view === id));
  }
  function centerOn(x, y) { const q = pt(x, y); S.px += S.w / 2 - q[0]; S.py += S.h / 2 - q[1]; layout(); }

  // ---------- 畫圖 ----------
  const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); return `rgb(${[16, 8, 0].map(b => Math.max(0, Math.min(255, Math.round((n >> b & 255) * k)))).join()})`; };
  function poly(P, fill, line, w = 1.5) { const g = S.g; g.beginPath(); P.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (line) { g.strokeStyle = line; g.lineWidth = w; g.stroke(); } }
  const quad = (x, y, w, d, z = 0) => [pt(x, y, z), pt(x + w, y, z), pt(x + w, y + d, z), pt(x, y + d, z)];
  const wallX = (y, d, z0, z1) => [pt(0, y + d, z0), pt(0, y, z0), pt(0, y, z1), pt(0, y + d, z1)], wallY = (x, w, z0, z1) => [pt(x, 0, z0), pt(x + w, 0, z0), pt(x + w, 0, z1), pt(x, 0, z1)];
  const pics = {};
  function pic(code) { if (code in pics) return pics[code].naturalWidth ? pics[code] : null; const u = Art.icon(code); if (!u) return null; pics[code] = new Image(); pics[code].src = u; return null; }
  // 先把正式圖都解好再畫，才不會閃一下占位方塊；載入失敗就用占位方塊
  async function load() {
    if ((ART_MANIFEST.parts || {}).hm) try {
      await Art.need('hm'); const L = Object.values(SURFACE); for (const k in HOME_ITEMS) L.push(...(HOME_ITEMS[k].dirs > 1 ? ['_l', '_r'] : ['']).map(d => HOME_ITEMS[k].code + d), ...(HOME_ITEMS[k].parts || []));
      await Promise.all(L.map(c => { pic(c); return pics[c] && pics[c].decode().catch(() => { /* 這張用占位 */ }); }));
    } catch (e) { /* 用占位方塊 */ }
  }
  async function ready(me) {
    await load(); if (S === me) { S.ready = true; panel(); }
  }
  // 大圖縮得很小又貼成斜面時，細線會變成虛線：先縮成接近實際大小的版本。w＝這張圖在螢幕上的寬度（px）
  const minis = new Map();
  function mini(im, w) {
    let n = im.naturalWidth, k = 1; while (n / 2 >= w * S.dpr * 0.8 && k < 8) { n /= 2; k *= 2; } if (k === 1) return im;
    let m = minis.get(im); if (!m) minis.set(im, m = {}); if (!m[k]) { const c = m[k] = document.createElement('canvas'); c.width = im.naturalWidth / k; c.height = im.naturalHeight / k; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height); } return m[k];
  }
  // 清單縮圖：裁掉四周的透明留白，小東西才看得清楚
  const thumbs = new Map();
  function thumb(im) {
    if (thumbs.has(im)) return thumbs.get(im); const n = 128, k = n / Math.max(im.naturalWidth, im.naturalHeight), c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, im.naturalWidth * k, im.naturalHeight * k);
    const D = g.getImageData(0, 0, n, n).data; let x0 = n, y0 = n, x1 = 0, y1 = 0; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (D[(y * n + x) * 4 + 3] > 24) { x0 = Math.min(x0, x); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y); y1 = Math.max(y1, y + 1); }
    let u = im.src; if (x1 > x0) { const w = x1 - x0, h = y1 - y0, s = Math.max(w, h), o = document.createElement('canvas'); o.width = o.height = 128; const q = 128 / s, G = o.getContext('2d'); G.imageSmoothingQuality = 'high'; G.drawImage(im, x0 / k, y0 / k, w / k, h / k, (s - w) / 2 * q, (s - h) / 2 * q, w * q, h * q); u = o.toDataURL(); }
    thumbs.set(im, u); return u;
  }
  // 把一張正面圖貼到平行四邊形上：o 左上角、a 右上角、b 左下角
  function skew(im, o, a, b, sx = 0, sy = 0, sw = im.naturalWidth || im.width, sh = im.naturalHeight || im.height) { const g = S.g; g.save(); g.transform((a[0] - o[0]) / sw, (a[1] - o[1]) / sw, (b[0] - o[0]) / sh, (b[1] - o[1]) / sh, o[0], o[1]); g.drawImage(im, sx, sy, sw, sh, 0, 0, sw, sh); g.restore(); }
  // 房間格數不一定是貼圖（一張 4 格）的倍數，超出的部分裁掉
  function within(P, fn) { const g = S.g; g.save(); g.beginPath(); P.forEach((p, i) => i ? g.lineTo(...p) : g.moveTo(...p)); g.closePath(); g.clip(); fn(); g.restore(); }
  function drawRoom() {
    const g = S.g, r = S.room, get = (k, n) => { const im = pic(SURFACE[k]); return im && mini(im, n * S.u); }, fl = get('floor', 4), wa = get('wall', 4), dr = get('door', 1), wi = get('window', 2);
    if (fl) within(quad(0, 0, r.w, r.d), () => { for (let y = 0; y < r.d; y += 4) for (let x = 0; x < r.w; x += 4) skew(fl, pt(x, y), pt(x + 4.02, y), pt(x, y + 4.02)); }); else poly(quad(0, 0, r.w, r.d), '#e9d6b4');
    if (wa) { within(wallX(0, r.d, 0, WALL), () => { for (let y = 0; y < r.d; y += 4) skew(wa, pt(0, y + 4.02, WALL), pt(0, y, WALL), pt(0, y + 4.02)); }); within(wallY(0, r.w, 0, WALL), () => { for (let x = 0; x < r.w; x += 4) skew(wa, pt(x, 0, WALL), pt(x + 4.02, 0, WALL), pt(x, 0)); }); poly(wallY(0, r.w, 0, WALL), 'rgba(70,45,25,.1)'); }
    else { poly(wallX(0, r.d, 0, WALL), '#f3e8d2'); poly(wallY(0, r.w, 0, WALL), '#e6d8bd'); }
    [wallX(0, r.d, 0, WALL), wallY(0, r.w, 0, WALL), quad(0, 0, r.w, r.d)].forEach(P => poly(P, null, '#8a6a4a', 2));
    if (dr) skew(dr, pt(0, r.door + 1, 3), pt(0, r.door, 3), pt(0, r.door + 1)); else { poly(wallX(r.door + 0.04, 0.92, 0, 2.95), '#b98a5a', '#7a5636', 2); tag('門', ...pt(0, r.door + 0.5, 1.6), 0.34); }
    for (const [wx, ww] of r.windows || [r.window]) if (wi) skew(wi, pt(wx, 0, 2.8), pt(wx + ww, 0, 2.8), pt(wx, 0, 1.3)); else { poly(wallY(wx + 0.05, ww - 0.1, 1.35, 2.75), '#bfe3f2', '#7a5636', 2); tag('窗', ...pt(wx + ww / 2, 0, 2.05), 0.34); }
    (r.zones || []).forEach((z, i) => { g.globalAlpha = S.edit ? 0.16 : 0.07; if (z.cells) { g.fillStyle = TINT[i % TINT.length]; g.beginPath(); z.cells.forEach(([x, y]) => quad(x, y, 1, 1).forEach((p, j) => j ? g.lineTo(...p) : g.moveTo(...p))); g.fill(); } else poly(quad(z.x, z.y, z.w, z.d), ZONE[z.id]); g.globalAlpha = 1; });
    for (const t of r.gates || []) {      // 門檻。自己排的門洞一格一格畫，圖取一半
      const [x, y] = t.cells[0], sill = get('sill', 2), P = t.v ? quad(x + 0.34, y, 0.32, 1) : quad(x, y + 0.34, t.cells.length, 0.32);
      if (!sill) poly(P, 'rgba(90,55,25,.28)'); else within(P, () => t.v ? skew(sill, pt(x + 0.34, y + 1), pt(x + 0.34, y - 1), pt(x + 0.66, y + 1)) : skew(sill, pt(x, y + 0.34), pt(x + 2, y + 0.34), pt(x, y + 0.66)));
    }
    if (S.edit || !fl) { g.strokeStyle = S.edit ? 'rgba(90,60,30,.5)' : 'rgba(90,60,30,.18)'; g.lineWidth = 1; g.beginPath(); for (let i = 1; i < r.w; i++) { g.moveTo(...pt(i, 0)); g.lineTo(...pt(i, r.d)); } for (let i = 1; i < r.d; i++) { g.moveTo(...pt(0, i)); g.lineTo(...pt(r.w, i)); } g.stroke(); }
    if (S.edit) for (const t of r.gates || []) { t.cells.forEach(([x, y]) => poly(quad(x, y, 1, 1), 'rgba(80,120,200,.28)')); }
    if (S.edit) (r.wall || []).forEach(([x, y]) => poly(quad(x, y, 1, 1), 'rgba(70,45,25,.3)'));
    if (S.edit) { r.entry.forEach(([x, y]) => poly(quad(x, y, 1, 1), 'rgba(80,120,200,.28)')); tag('門口留空', ...pt(1, r.door + 0.5), 0.26); }
  }
  // 矮內牆和門框柱子：正面朝左下（+y）、朝右下（+x）和頂面。有正式圖以前，牆面用現有牆圖的下半截
  function drawSeg([x0, x1, y0, y1], post) {
    const h = post ? POST : LOW, lo = pic(SURFACE.low), im = lo || pic(SURFACE.wall), wa = im && mini(im, 4 * S.u), T = lo ? LOW : WALL, ca = pic(SURFACE.cap), side = post && x1 - x0 > y1 - y0, own = side && pic(SURFACE.post2), ps = post && (own || pic(SURFACE.post)), A = [pt(x0, y1), pt(x1, y1), pt(x1, y1, h), pt(x0, y1, h)], B = [pt(x1, y1), pt(x1, y0), pt(x1, y0, h), pt(x1, y1, h)], ln = '#8a6a4a';
    if (ps) { const k = S.hw * 2 / ART.CELL, W = ps.naturalWidth * k, H = ps.naturalHeight * k, cx = (pt(x0, y1)[0] + pt(x1, y0)[0]) / 2, by = pt(x1, y1)[1]; const g = S.g; g.save(); if (side && !own) { g.translate(cx * 2, 0); g.scale(-1, 1); } g.drawImage(ps, cx - W / 2, by - H * (1 - ART.PAD), W, H); g.restore(); return; }      // 柱子的圖和家具一樣對位。直向門洞還沒有專用圖時，左右鏡射頂著用
    if (wa && !post) {
      within(A, () => { for (let x = Math.floor(x0 / 4) * 4; x < x1; x += 4) skew(wa, pt(x, y1, T), pt(x + 4.02, y1, T), pt(x, y1)); }); poly(A, 'rgba(70,45,25,.1)', ln);
      within(B, () => { for (let y = Math.floor(y0 / 4) * 4; y < y1; y += 4) skew(wa, pt(x1, y + 4.02, T), pt(x1, y, T), pt(x1, y + 4.02)); }); poly(B, null, ln);
    } else { poly(A, '#a9713f', ln); poly(B, '#bd8450', ln); }
    const top = [pt(x0, y0, h), pt(x1, y0, h), pt(x1, y1, h), pt(x0, y1, h)];
    if (ca && !post) { const m = mini(ca, 4 * S.u); within(top, () => { if (x1 - x0 > y1 - y0) for (let x = Math.floor(x0 / 4) * 4; x < x1; x += 4) skew(m, pt(x, y0, h), pt(x + 4.02, y0, h), pt(x, y1, h)); else for (let y = Math.floor(y0 / 4) * 4; y < y1; y += 4) skew(m, pt(x0, y + 4.02, h), pt(x0, y, h), pt(x1, y + 4.02, h)); }); poly(top, null, ln); return; }
    poly(top, post ? '#d3a06a' : '#c9925c', ln);
  }
  const partition = r => S.parts || (S.parts = [...(r.segs || []).map(q => [q, false]), ...(r.posts || []).map(q => [q, true])].map(([q, p]) => ({ x0: q[0], x1: q[1], y0: q[2], y1: q[3], wall: true, draw: () => drawSeg(q, p) })));
  function tag(text, x, y, k = 0.3) { const g = S.g, f = Math.max(9, S.u * k); g.font = `700 ${f}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = f * 0.28; g.strokeStyle = 'rgba(255,255,255,.85)'; g.lineJoin = 'round'; g.strokeText(text, x, y); g.fillStyle = '#4a3420'; g.fillText(text, x, y); }
  const artOf = it => pic(HOME_ITEMS[it.kind].code + (HOME_ITEMS[it.kind].dirs > 1 ? (it.dir % 2 ? '_r' : '_l') : ''));
  // 食物碗前緣（原圖座標，512 px）：沿著最前面幾顆飼料的上緣切開。小狗吃的時候夾在碗的後半和前緣中間，嘴巴才會埋進飼料裡
  const BOWL = { n: 512, bite: [256, 379], front: [[150, 362], [196, 362], [207, 372], [222, 380], [227, 380], [231, 373], [240, 370], [249, 370], [255, 376], [262, 371], [268, 371], [278, 379], [281, 378], [286, 365], [294, 361], [302, 363], [307, 370], [316, 360], [362, 360], [362, 512], [150, 512]] };
  // 碗的原圖座標換成畫面座標
  function bowlAt(it, [bx, by]) { const k = S.hw * 2 / ART.CELL / 2, q = pt(it.x + 1, it.y + 1); return [pt(it.x + 0.5, it.y + 0.5)[0] + (bx - BOWL.n / 2) * k, q[1] + (by - BOWL.n * (1 - ART.PAD)) * k]; }
  function bowlFront(it) { const g = S.g; if (!artOf(it)) return; g.save(); g.beginPath(); BOWL.front.forEach((c, i) => { const q = bowlAt(it, c); i ? g.lineTo(...q) : g.moveTo(...q); }); g.closePath(); g.clip(); drawItem(it, 1, true); g.restore(); }
  // 以 160×90 格量出的左向素材。x、y 是前角相對於舊圖底錨點的位置，
  // lift 是前角離佔格尖端的高度。正、側面各記錄原圖斜率，直立邊保持垂直。
  // 桌椅與床用整張仿射變換，避免切線穿過桌面、軟墊和床單。
  const FIT = {
    bed:        { x:-29, y:-50, lift:33, slope:.37, sx:1.04, sy:1.14 },
    chair:      { x:-2, y:-15, lift:17, slope:.46, sy:1.02 },
    toybox:     { x:4, y:-11, lift:9, slope:.49 },
    lowtable:   { x:45, y:-20, lift:23, slope:.48 },
    nightstand: { x:8, y:-15, lift:14, slope:.49 },
    runner:     { x:-39, y:-7, lift:7, slope:.54, sy:1.04 },
    desk:       { x:40, y:-22, lift:22, slope:.47 },
    bookcase:   { x:65, y:-27, lift:10, slope:.405, side:.55, sx:.9, depth:1.43 },
    armchair:   { x:12, y:-18, lift:16, slope:.35, sy:1.08 },
    wardrobe:   { x:44, y:-32, lift:10, slope:.38, side:.63, sx:1, depth:1.12 },
    sofa:       { x:41, y:-33, lift:21, slope:.35, sy:1.1 },
    bench:      { x:61, y:-10, lift:16, slope:.41, side:.68, sx:.88, depth:1.26 },
    screen:     { x:33, y:-9, lift:10, slope:.41, side:.25, sx:.94, depth:.84 },
    showcase:   { x:75, y:-10, lift:10, slope:.12, side:.57, sx:.81, depth:1.52 }
  };
  // 櫃角兩側在整數像素交接，預先合成一次，縮放及半透明拖曳時不會露縫。
  const fitted = new WeakMap();
  function fittedArt(im, kind, dir) {
    if (fitted.has(im)) return fitted.get(im);
    const {x, y, lift, slope, side, sx = 1, sy = 1, depth} = FIT[kind];
    const f = HOME_ITEMS[kind], sign = dir % 2 ? -1 : 1;
    const cv = document.createElement('canvas');
    cv.width = im.naturalWidth; cv.height = im.naturalHeight + 96;
    const g = cv.getContext('2d'), tip = cv.width / 2 + sign * (f.w - f.d) * ART.CELL / 4;
    function face(scale, shear, half) {
      g.save();
      if (half) {
        g.beginPath(); g.rect(tip, 0, cv.width * sign * half, cv.height); g.clip();
      }
      g.translate(tip, cv.height - 24 - lift);
      g.transform(scale, sign * shear, 0, sy, 0, 0);
      g.drawImage(im, -im.naturalWidth / 2 - sign * x, -im.naturalHeight * (1 - ART.PAD) - y);
      g.restore();
    }
    face(sx, TILT * sx - slope * sy, side ? -1 : 0);
    if (side) face(depth, side * sy - TILT * depth, 1);
    fitted.set(im, cv);
    return cv;
  }
  function drawItem(it, alpha = 1, bare = false) {
    const g = S.g, f = HOME_ITEMS[it.kind], [w, d] = HomeGrid.size(it.kind, it.dir), { x, y } = it, im = artOf(it); g.save(); g.globalAlpha = alpha;
    if (im) {
      const k = S.hw * 2 / ART.CELL, W = im.naturalWidth * k, H = im.naturalHeight * k, cx = (pt(x, y + d)[0] + pt(x + w, y)[0]) / 2, by = pt(x + w, y + d)[1]; if (bare) { /* 只要圖，不要影子 */ } else if (f.round) { const [ex, ey] = pt(x + w / 2, y + d / 2), er = f.round * S.hw * Math.SQRT2; g.fillStyle = 'rgba(60,40,20,.2)'; g.beginPath(); g.ellipse(ex, ey + er * 0.12, er, er * TILT, 0, 0, 7); g.fill(); } else if (f.layer !== 'rug') { const m = f.inset || 0.06; poly(quad(x + m, y + m, w - m * 2, d - m * 2), 'rgba(60,40,20,.18)'); }
      if (FIT[it.kind]) {
        const art = fittedArt(im, it.kind, it.dir);
        g.drawImage(art, cx - W / 2, by - (art.height - 24) * k, W, art.height * k);
      } else g.drawImage(im, cx - W / 2, by - H * (1 - ART.PAD), W, H);
      g.restore(); return;
    }
    const c = COLOR[it.kind], m = f.layer === 'rug' ? 0.06 : f.flat ? 0.05 : 0.08, X = x + m, Y = y + m, w2 = w - m * 2, d2 = d - m * 2, h = f.h, ln = 'rgba(70,45,25,.75)';
    if (h) { poly([pt(X, Y + d2, 0), pt(X + w2, Y + d2, 0), pt(X + w2, Y + d2, h), pt(X, Y + d2, h)], shade(c, 0.86), ln); poly([pt(X + w2, Y + d2, 0), pt(X + w2, Y, 0), pt(X + w2, Y, h), pt(X + w2, Y + d2, h)], shade(c, 0.7), ln); }
    poly(quad(X, Y, w2, d2, h), c, ln); if (f.layer === 'rug') { g.setLineDash([5, 4]); poly(quad(X + 0.15, Y + 0.15, w2 - 0.3, d2 - 0.3), null, ln, 1); g.setLineDash([]); }
    if (f.dirs > 1 && !f.flat) { const P = it.dir % 2 ? [pt(X + w2, Y + d2 / 2 + 0.2, h * 0.5), pt(X + w2, Y + d2 / 2 - 0.2, h * 0.5), pt(X + w2, Y + d2 / 2, h * 0.12)] : [pt(X + w2 / 2 - 0.2, Y + d2, h * 0.5), pt(X + w2 / 2 + 0.2, Y + d2, h * 0.5), pt(X + w2 / 2, Y + d2, h * 0.12)]; poly(P, '#fff', ln, 1); }      // 白色三角形＝正面
    tag(f.name.replace('小狗', ''), ...pt(x + w / 2, y + d / 2, h), w * d === 1 ? 0.25 : 0.32); g.restore();
  }
  // 疊在家具上的另一張圖（狗屋前層）：和本體同尺寸、同定位
  function drawOver(it, code) { const im = pic(code); if (!im) return; const g = S.g, [w, d] = HomeGrid.size(it.kind, it.dir), k = S.hw * 2 / ART.CELL, W = im.naturalWidth * k, H = im.naturalHeight * k; g.drawImage(mini(im, W), (pt(it.x, it.y + d)[0] + pt(it.x + w, it.y)[0]) / 2 - W / 2, pt(it.x + w, it.y + d)[1] - H * (1 - ART.PAD), W, H); }
  // 狗屋：本體 → 在裡面的小狗 → 前層（門洞是透明的）
  const DEN_HEIGHT = 1.03; // 門洞內的顯示高度上限，不改入屋資格
  const DEN_IN = 0.14;      // 狗屋外牆從占格往內縮多少，和 dev_tools/home_guides6.py 的樣板一致
  function drawDen(it) { drawItem(it); const L = S.dogs.filter(d => d.den === it.id); if (!L.length) return; const g = S.g, m = DEN_IN, [w, d] = HomeGrid.size(it.kind, it.dir), [x0, y0, x1, y1] = [it.x + m, it.y + m, it.x + w - m, it.y + d - m], h = HOME_ITEMS[it.kind].h;
    g.save(); g.beginPath(); [pt(x0, y0, h), pt(x1, y0, h), pt(x1, y0), pt(x1, y1), pt(x0, y1), pt(x0, y1, h)].forEach((q, i) => i ? g.lineTo(...q) : g.moveTo(...q)); g.clip(); L.forEach(drawDog); g.restore();      // 身體長的狗，尾巴不會穿出牆外
    drawOver(it, `${HOME_ITEMS[it.kind].code}_${it.dir % 2 ? 'r' : 'l'}_front`); }
  // 壁爐的火：秋冬整天、其他季節晚上才點。火底在爐膛口，離地 FIRE.z 格
  const FIRE = { z: 0.36, w: 0.54, inset: 0 }, winter = () => Wild.season(Game.s) === 3, lit = () => !!S.real && (Wild.season(Game.s) >= 2 || S.real.night());
  function drawFire(it) {
    drawItem(it); if (!lit()) return; const g = S.g, [w, d] = HomeGrid.size(it.kind, it.dir), r = it.dir % 2, c = r ? [it.x + w, it.y + d / 2] : [it.x + w / 2, it.y + d], q = pt(...(r ? [c[0] - FIRE.inset, c[1]] : [c[0], c[1] - FIRE.inset]), FIRE.z), t = document.documentElement.classList.contains('quiet') ? 0 : performance.now() / 1000 + it.x, f = 1 + Math.sin(t * 9) * 0.04 + Math.sin(t * 5.3) * 0.05, im = pic('home_fire');
    const o = pt(c[0] + (r ? 0.7 : 0), c[1] + (r ? 0 : 0.7)), R0 = S.u * 1.7 * (0.96 + f * 0.04); g.save(); g.translate(...o); g.scale(1, TILT); const G = g.createRadialGradient(0, 0, 0, 0, 0, R0); G.addColorStop(0, 'rgba(255,176,82,.36)'); G.addColorStop(1, 'rgba(255,176,82,0)'); g.fillStyle = G; g.beginPath(); g.arc(0, 0, R0, 0, 7); g.fill(); g.restore();      // 地上的暖光
    const W = FIRE.w * S.u; if (im) { const H = W * im.naturalHeight / im.naturalWidth; g.save(); g.translate(...q); g.scale(2 - f, f); g.drawImage(im, -W / 2, -H, W, H); g.restore(); } else { g.fillStyle = '#ff9a3c'; g.beginPath(); g.ellipse(q[0], q[1] - W * 0.3, W * 0.25, W * 0.34 * f, 0, 0, 7); g.fill(); }
  }
  const DRAW = { doghouse: drawDen, fireplace: drawFire }, drawSolid = it => (DRAW[it.kind] || drawItem)(it);
  // 影子、角色。a＝{ x, y 格座標, face 1 右 -1 左 }，腳底中心站在 (x, y)
  function shadow(a, r, dy = -0.08, flat = 0.55) { const g = S.g, [x, y0] = pt(a.x, a.y), y = y0 + dy * S.u; g.fillStyle = 'rgba(60,40,20,.22)'; g.beginPath(); g.ellipse(x, y, r * S.u, r * S.u * flat, 0, 0, 7); g.fill(); }
  function sprite(src, sx, sw, sh, x, y, h, face, o = {}) {
    const g = S.g, w = h * sw / sh;
    g.save(); g.translate(x, y - (o.y || 0) * S.u); g.scale(face * (o.sx || 1), o.sy || 1);
    g.drawImage(src, sx, 0, sw, sh, -w / 2, -h * 0.96, w, h);
    // 和犬圖一起鏡射，仍受狗屋前層、家具與碗緣遮擋。樣品屋的示範犬不讀玩家裝備。
    if (o.dog?.real) FineryUI.drawAt(g, o.dog.id, o.pose, sx / sw, -w / 2, -h * 0.96, w, h);
    g.restore();
  }
  function drawHero() {
    const a = S.hero, o = Outfits.current(Game.s), sh = o && Assets.get('outfit_' + o.id) || Assets.get('hero'), fw = sh.source.width / sh.frames, f = a.moving ? (Math.floor(a.t * 6) % 2 ? 1 : 0) : 0;
    shadow(a, 0.42); sprite(sh.source, f * fw, fw, sh.source.height, ...pt(a.x, a.y), 2.2 * (sh.artScale || 1) * S.u, a.face, { y: a.moving ? Math.abs(Math.sin(a.t * 12)) * 0.08 : 0 });
  }
  function drawDog(a) {
    const p = a.pose, im = p && a.img[p.p], K = ((ART_MANIFEST.poseK || {})[a.id] || {})[p && p.p] || 1, h = Math.min(tall(a), a.den ? DEN_HEIGHT : Infinity) * S.u, at = pt(a.x, a.y, a.z || 0);
    const low = a.low = (a.low || 0) + ((a.rest ? 0.16 + h / S.u * 0.13 : 0) - (a.low || 0)) * 0.15;      // 趴著時身體壓在睡墊正中央，慢慢移過去
    if (a.rest || p && (p.p === 'lie' || p.p === 'sleep')) shadow(a, h / S.u * 0.38, low - 0.12, 0.28); else { if (a.meal) drawItem(a.meal.it); shadow(a, 0.36); } if (!Art.dogReady(a.id)) { tag(S.real ? '小狗準備中' : '示範犬載入中', at[0], at[1] - S.u * 0.4, 0.26); return; }
    let top = h * 0.7;      // 頭頂離腳底多高，情緒圖示放在這上面
    if (im) { const w = im.naturalWidth / 2; top = h * K * (0.96 - crown(im, (p.f || 0) * w, w, im.naturalHeight)) + (p.y || 0) * S.u - low * S.u; const m = a.meal && p.p === 'eat' && p.f ? a.meal.m : null, H = h * K; if (m) { at[0] += m.dx * H * a.face; at[1] += m.dy * H; }      // 抬頭那格對齊後半身，換格時身體不跳
      sprite(im, (p.f || 0) * w, w, im.naturalHeight, ...at, H, a.face, { dog: a, pose: p.p, sy: p.sy, y: (p.y || 0) - low }); }
    else {
      const sh = Assets.get(Assets.dogSheetName(a.id, a.shiny)), w = sh.source.width / sh.frames;
      top = h * (0.96 - crown(sh.source, 0, w, sh.source.height));
      const f3 = a.moving || p && /^(walk|sniff|eat|stretch|hello)$/.test(p.p) ? 1 : p && p.p === 'ball' && p.f ? 2 : 0;
      sprite(sh.source, Math.min(f3, sh.frames - 1) * w, w, sh.source.height, ...at, h, a.face, { dog: a, pose: 'main' });
    }
    if (a.meal) { if (p && p.f && a.meal.m.lift) drawItem(a.meal.it, 1, true); else bowlFront(a.meal.it); }      // 頭抬起來時整個碗都在前面，才不會像踩在碗上
    if (a.emo) drawEmo(a, at, h, top);
  }
  // 圖的一格裡，最高的不透明點在多高（0＝最上面）。每張圖只量一次
  const crowns = new WeakMap();
  function crown(src, sx, sw, sh) {
    let m = crowns.get(src); if (!m) crowns.set(src, m = {}); if (m[sx] !== undefined) return m[sx]; const n = 48, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, sx, 0, sw, sh, 0, 0, n, n);
    let y = 0; try { const D = g.getImageData(0, 0, n, n).data; while (y < n - 1 && ![...Array(n).keys()].some(x => D[(y * n + x) * 4 + 3] > 90)) y++; } catch (e) { y = n * 0.2; } return m[sx] = y / n;
  }
  // 頭頂的情緒特效（和戶外同一組圖），圖還沒載入就不畫
  function drawEmo(a, at, h, top) {
    const e = a.emo; if (a.t - e.t > e.sec) { a.emo = null; return; } const im = pic(e.code); if (!im) return; const g = S.g, t = a.t - e.t, nose = e.code === 'fx_sniff', k = Math.min(1, t / 0.18) * (nose ? 0.42 : 0.6) * S.u, x = at[0] + a.face * h * (nose ? 0.36 : 0.14), y = nose ? at[1] - h * 0.12 : at[1] - top - (0.3 + Math.sin(t * 4) * 0.05) * S.u;
    g.save(); g.globalAlpha = Math.max(0, Math.min(1, (e.sec - t) / 0.3)); g.translate(x, y); if (nose && a.face < 0) g.scale(-1, 1); g.drawImage(im, -k / 2, -k / 2, k, k); g.restore();
  }
  // 球：圖和戶外同一顆，離地高度 z
  function drawBall() {
    const b = S.ball, g = S.g, im = b.it ? pic('home_yarn') : pic('prop_ball') || pic('icon_toy'), [x, y0] = pt(b.x, b.y), y = pt(b.x, b.y, b.z)[1], r = (b.it ? 0.28 : 0.24) * S.u; g.fillStyle = 'rgba(60,40,20,.22)'; g.beginPath(); g.ellipse(x, y0, r * 0.85, r * 0.45, 0, 0, 7); g.fill();
    g.save();
    if (im && b.it) {
      // 原稿球心 (246,345)，排除右側線頭。靜止與滾動共用同一個落點。
      const W = im.naturalWidth * S.hw * 2 / ART.CELL, cx = W * 246 / 512, cy = W * 345 / 512;
      g.translate(x + cx - W / 2, y + S.hh + cy - W * (1 - ART.PAD));
      g.rotate(b.r); g.drawImage(im, -cx, -cy, W, W);
      g.restore(); return;
    }
    g.translate(x, y - r * 0.8); g.rotate(b.r); if (im) g.drawImage(im, -r, -r, r * 2, r * 2); else { g.fillStyle = '#e8d34a'; g.beginPath(); g.arc(0, 0, r * 0.9, 0, 7); g.fill(); } g.restore();
  }
  // 睡墊的使用者：前角放小狗的頭像；挑選睡墊時每一張都標出來
  // 睡墊頭像不是面板內的 DOM，隨入住犬保留一張，換裝時就地重畫。
  function face(d) {
    const c = d.portrait;
    if (!c || c.dataset.pet !== d.id || d.portraitShiny !== d.shiny) {
      d.portraitShiny = d.shiny;
      d.portrait = DogUI.thumb(d.id, 96, 0, d.shiny);
    } else if (c.dataset.charm !== FineryUI.worn(d.id)) c.paint();
    return d.portrait;
  }
  function drawOwner(it) {
    const g = S.g, d = S.dogs.find(a => a.bed === it.id), q = pt(it.x + 1.86, it.y + 1.86), r = Math.max(9, S.u * 0.3), y = q[1] - r * 0.5; if (S.assign) { poly(quad(it.x + 0.04, it.y + 0.04, 1.92, 1.92), 'rgba(70,180,80,.32)', '#2f7a1e', 3); }
    if (d && Art.dogReady(d.id)) { g.save(); g.beginPath(); g.arc(q[0], y, r, 0, 7); g.fillStyle = '#fff8e8'; g.fill(); g.save(); g.clip(); g.drawImage(face(d), q[0] - r * 1.15, y - r * 1.05, r * 2.3, r * 2.3); g.restore(); g.strokeStyle = '#b5563f'; g.lineWidth = Math.max(1.5, r * 0.14); g.stroke(); g.restore(); }
    if (S.assign || S.edit) tag(d ? d.name : '還沒指定', q[0], pt(it.x + 1, it.y + 1)[1], 0.26);
  }
  // 前後順序：兩兩比較占地範圍，誰完全在後面就先畫（x、y 都越大越靠前）
  function sorted(L) {
    const E = 1e-6, behind = (a, b) => a.x1 <= b.x0 + E || a.y1 <= b.y0 + E, n = L.length, out = [], N = new Int16Array(n), gone = new Uint8Array(n), after = L.map(() => []);
    const before = (a, b) => behind(a, b) && !behind(b, a) || behind(a, b) && behind(b, a) && a.x0 + a.x1 + a.y0 + a.y1 < b.x0 + b.x1 + b.y0 + b.y1;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) if (i !== j && before(L[j], L[i])) { N[i]++; after[j].push(i); }
    while (out.length < n) { let k = -1; for (let i = 0; i < n; i++) if (!gone[i] && !N[i]) { k = i; break; } if (k < 0) for (let i = 0; i < n; i++) if (!gone[i] && (k < 0 || L[i].x1 + L[i].y1 < L[k].x1 + L[k].y1)) k = i; gone[k] = 1; out.push(L[k]); after[k].forEach(i => N[i]--); }
    return out;
  }
  const actorBox = (a, draw) => ({ x0: a.x - 0.25, x1: a.x + 0.25, y0: a.y - 0.25, y1: a.y + 0.25, draw });
  const { decor, table, child } = HomeGrid;
  const isTop = i => HomeGrid.layer(i) === 'top';
  const tables = () => S.items.filter(i => i.on && table(i));
  function slots(i) {
    if (isTop(i)) return tables().map(({x,y}) => ({...i,x,y}));
    const L = [];
    for (let x=1; x<S.room.w; x++) L.push({...i,x,y:0});
    for (let y=1; y<S.room.d; y++) L.push({...i,x:0,y});
    return L;
  }
  function anchor(i, host) {
    if (!isTop(i)) return i.x ? pt(i.x+.5,0,2.35) : pt(0,i.y+.5,2.35);
    const t = host || tables().find(t => t.x===i.x && t.y===i.y);
    if (!t) return pt(i.x+.5,i.y+.5);
    const [w,d] = HomeGrid.size(t.kind,t.dir);
    // 依桌板中心校正，與碰撞高度分開。
    const height = {table:1.16,desk:1.09,nightstand:.65,lowtable:.62};
    return pt(t.x+w/2,t.y+d/2,height[t.kind]);
  }
  function wallFrame(i) {
    return i.x ? wallY(i.x+.04,.92,1.89,2.81) : wallX(i.y+.04,.92,1.89,2.81);
  }
  function drawDecor(i,host) {
    const [x,y] = anchor(i,host), im = artOf(i), W = S.u * .92;
    if (!im) { tag(HOME_ITEMS[i.kind].name + (i.kind==='photo' ? i.dir?'↘':'↙':''),x,y-(isTop(i)?W*.27:0),.21); return; }
    // 相框的最低角在原稿中央，底邊中點則偏 50 px。旋轉時讓底邊中點留在桌心。
    if (isTop(i)) {
      const dx = i.kind==='photo' ? (i.dir ? -50 : 50)/512 : 0;
      S.g.drawImage(mini(im,W),x-W/2+dx*W,y-W*(i.kind==='photo' ? .91 : .97),W,W);
    }
    else { const q = wallFrame(i); skew(mini(im,W),q[3],q[2],q[0]); }
  }
  function furnished(t) {
    drawSolid(t);
    const i = child(S.items,t);
    if (i && i.id !== S.held?.id) drawDecor(i,t);
  }
  function preview(i) {
    for (const s of slots(i)) {
      if (HomeGrid.check(S.room,S.items,s)) continue;
      const [x,y] = anchor(s);
      if (isTop(s)) { S.g.beginPath(); S.g.ellipse(x,y,S.u*.36,S.u*.18,0,0,7); S.g.fillStyle='rgba(66,189,96,.55)'; S.g.fill(); }
      else poly(wallFrame(s),'rgba(66,189,96,.3)','#357f43');
    }
    if (!i.why) drawDecor(i);
  }
  function snap(i,p) {
    let best = Infinity, target;
    for (const s of slots(i)) {
      const [x,y] = anchor(s), dist = Math.hypot(p[0]-x,p[1]-y);
      if (dist < best) { best=dist; target=s; }
    }
    i.x=i.y=0;
    if (target && best <= Math.max(16,S.u*(isTop(i) ? .8 : .59))) { i.x=target.x; i.y=target.y; }
    recheck();
  }
  function solids(withActors) {
    const L = HomeGrid.placed(S.items).filter(i => !decor(i) && !HOME_ITEMS[i.kind].flat && !(S.held && S.held.id === i.id) && !(withActors && S.dogs.some(d => d.meal && d.meal.it === i)) && !(withActors && S.ball && S.ball.it === i.id)).map(i => { const [w, d] = HomeGrid.size(i.kind, i.dir); return { x0: i.x, x1: i.x + w, y0: i.y, y1: i.y + d, it: i, draw: () => furnished(i) }; });
    if (withActors) { L.push(...partition(S.room)); L.push(actorBox(S.hero, drawHero)); S.dogs.forEach(d => { if (!d.den) L.push(actorBox(d, () => drawDog(d))); }); if (S.ball) L.push({ x0: S.ball.x - 0.12, x1: S.ball.x + 0.12, y0: S.ball.y - 0.12, y1: S.ball.y + 0.12, draw: drawBall }); } return sorted(L);
  }
  // 地板和牆不會動：畫面位置、大小、模式沒變就用上次畫好的
  function background() {
    const k = [S.dpr, S.w, S.h, S.ox, S.oy, S.u, S.edit].join(); if (!S.bg) S.bg = document.createElement('canvas'); const c = S.bg;
    if (S.bgKey !== k) { S.bgKey = k; c.width = S.cv.width; c.height = S.cv.height; const main = S.g; S.g = c.getContext('2d'); S.g.setTransform(S.dpr, 0, 0, S.dpr, 0, 0); S.g.imageSmoothingQuality = 'high'; try { drawRoom(); } finally { S.g = main; } }
    const g = S.g; g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(c, 0, 0); g.restore();
  }
  function draw() {
    const g = S.g; g.setTransform(S.dpr, 0, 0, S.dpr, 0, 0); g.clearRect(0, 0, S.w, S.h); g.imageSmoothingQuality = 'high'; if (!S.ready) { g.font = '700 16px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#fff4d6'; g.fillText('準備房間…', S.w / 2, S.h / 2); return; } background();
    const flat = HomeGrid.placed(S.items).filter(i => HOME_ITEMS[i.kind].flat && !(S.held && S.held.id === i.id)); ['rug', 'floor'].forEach(l => flat.filter(i => HomeGrid.layer(i) === l).forEach(i => drawItem(i))); if (S.real) flat.filter(i => i.kind === 'mat').forEach(drawOwner);
    if (S.tapAt && S.tapAt.t > 0) { S.tapAt.t -= 0.03; g.globalAlpha = S.tapAt.t; poly(quad(S.tapAt.x, S.tapAt.y, 1, 1), 'rgba(255,255,255,.6)', '#8a6a4a'); g.globalAlpha = 1; }
    for (const i of S.items) if (i.on && HomeGrid.layer(i)==='wall' && i.id!==S.held?.id) drawDecor(i);
    const H = S.held; if (H) { HomeGrid.cells(H).forEach(([x, y]) => { if (HomeGrid.inside(S.room, x, y)) poly(quad(x, y, 1, 1), H.why ? 'rgba(220,60,50,.42)' : 'rgba(70,180,80,.42)', H.why ? '#b3261e' : '#2f7a1e', 2); }); if (HOME_ITEMS[H.kind].flat) drawItem(H, 0.8); }
    solids(true).forEach(o => o.draw());
    if (S.line) S.line.cells.forEach(([x, y]) => { const bad = wallWhy(x, y), del = S.tool === 'erase'; poly(quad(x, y, 1, 1), bad ? 'rgba(220,60,50,.5)' : del ? 'rgba(90,90,90,.45)' : S.tool === 'door' ? 'rgba(80,120,200,.5)' : 'rgba(70,180,80,.5)', bad ? '#b3261e' : '#4a3420', 1.5); });
    if (S.edit) for (const z of S.room.zones || []) { if (z.cells) { const mx = z.cells.reduce((a, c) => a + c[0], 0) / z.cells.length, my = z.cells.reduce((a, c) => a + c[1], 0) / z.cells.length, c = z.cells.reduce((a, c) => Math.hypot(c[0] - mx, c[1] - my) < Math.hypot(a[0] - mx, a[1] - my) ? c : a); tag(z.name, ...pt(c[0] + 0.5, c[1] + 0.5), 0.42); continue; } const q = z.y ? pt(z.x + z.w / 2 - 2, z.y + z.d + 0.45) : pt(z.x + z.w / 2, 0, 0.55); tag(z.name, q[0], q[1], 0.42); }
    if (H && decor(H)) preview(H);
    else if (H) { if (!HOME_ITEMS[H.kind].flat) drawItem(H, 0.78);
      const attached = child(S.items,byId(H.id)); if (attached) drawDecor(attached,H); const [w, d] = HomeGrid.size(H.kind, H.dir), q = pt(H.x + w / 2, H.y + d / 2, HOME_ITEMS[H.kind].h + 0.75), s = Math.max(11, S.u * 0.32); g.beginPath(); g.arc(q[0], q[1], s, 0, 7); g.fillStyle = H.why ? '#c9372c' : '#3c9a35'; g.fill(); g.strokeStyle = '#fff'; g.lineWidth = s * 0.24; g.lineCap = 'round'; g.beginPath(); if (H.why) { g.moveTo(q[0] - s * 0.38, q[1] - s * 0.38); g.lineTo(q[0] + s * 0.38, q[1] + s * 0.38); g.moveTo(q[0] + s * 0.38, q[1] - s * 0.38); g.lineTo(q[0] - s * 0.38, q[1] + s * 0.38); } else { g.moveTo(q[0] - s * 0.42, q[1]); g.lineTo(q[0] - s * 0.1, q[1] + s * 0.34); g.lineTo(q[0] + s * 0.44, q[1] - s * 0.34); } g.stroke(); }
  }

  // ---------- 走路 ----------
  const cellOf = a => [Math.max(0, Math.min(S.room.w - 1, Math.floor(a.x))), Math.max(0, Math.min(S.room.d - 1, Math.floor(a.y)))];
  const turn = (a, dx, dy) => { const s = dx - dy; if (Math.abs(s) > 0.01) a.face = s > 0 ? 1 : -1; };
  function follow(a, dt) {      // 沿著 a.path 走，走完回傳 true
    let left = a.speed * dt; a.moving = false;
    while (a.path && a.path.length && left > 0) { const [x, y] = a.path[0], dx = x - a.x, dy = y - a.y, d = Math.hypot(dx, dy); turn(a, dx, dy); if (d <= left) { a.x = x; a.y = y; a.path.shift(); left -= d; } else { a.x += dx / d * left; a.y += dy / d * left; left = 0; } a.moving = true; }
    return !a.path || !a.path.length;
  }
  // 家具沒動就不重算：占住的格子、走得到的格子
  const solid = () => S.solid || (S.solid = HomeGrid.solid(S.items, S.room)), reachable = () => S.reach || (S.reach = HomeGrid.reach(S.room, solid()));
  function moved() { S.solid = S.reach = null; HomeGrid.nameZones(S.room, S.items); views(); }
  const others = a => S.dogs.filter(d => d !== a), taken = (a, c) => others(a).some(d => [cellOf(d), d.goal].some(q => q && q[0] === c[0] && q[1] === c[1]));
  // 先避開別隻狗停著和要去的格子；只剩一條窄路時就直接走過去，不會互相堵死
  // 站在睡墊、碗那一格時被叫去別的地方：先走到旁邊的地板再算路，睡墊靠牆角才不會被自己的墊子困住
  function footing(a) {
    const c = cellOf(a); if (!solid().has(HomeGrid.key(...c))) return c; const z = HomeGrid.zoneAt(S.room, ...c); let best = null, n = 1e9;
    reachable().forEach(k => { const q = k.split(',').map(Number), v = Math.hypot(q[0] + 0.5 - a.x, q[1] + 0.5 - a.y); if (v < n && (!z || HomeGrid.zoneAt(S.room, ...q) === z)) { n = v; best = q; } }); return best || c;
  }
  function route(a, to) {
    const from = footing(a);
    let L = null; if (S.dogs.length > 1) { const B = new Set(solid()); others(a).forEach(d => { if (!d.moving) B.add(HomeGrid.key(...cellOf(d))); if (d.goal) B.add(HomeGrid.key(...d.goal)); }); B.delete(HomeGrid.key(...from)); L = HomeGrid.path(S.room, B, from, to); }
    if (!L) L = HomeGrid.path(S.room, solid(), from, to); if (!L) return false; a.path = L.map(([x, y]) => [x + 0.5, y + 0.5]); if (a.path.length > 1 && from.join() === cellOf(a).join()) a.path.shift(); return true; }
  function stepHero(dt) {
    const a = S.hero, k = S.keys, sx = (k.right ? 1 : 0) - (k.left ? 1 : 0), sy = (k.down ? 1 : 0) - (k.up ? 1 : 0); a.t += dt;
    if (!sx && !sy) { const was = a.path && a.path.length; if (follow(a, dt) && was && a.leave) { a.leave = false; exit(); } return; }
    a.path = null; a.leave = false; S.follow = true; const n = Math.hypot(sx, sy) * Math.SQRT2, dx = (sx + sy) / n * a.speed * dt, dy = (sy - sx) / n * a.speed * dt, B = solid(), rad = 0.28; turn(a, dx, dy); a.moving = true;
    const ok = (x, y) => x >= rad && y >= rad && x <= S.room.w - rad && y <= S.room.d - rad && ![[-1, -1], [1, -1], [-1, 1], [1, 1]].some(([p, q]) => B.has(HomeGrid.key(Math.floor(x + p * rad), Math.floor(y + q * rad))));
    if (!ok(a.x, a.y)) { const c = HomeGrid.safe(S.room, S.items, a.x, a.y); a.x = c[0] + 0.5; a.y = c[1] + 0.5; return; }
    if (ok(a.x + dx, a.y)) a.x += dx; if (ok(a.x, a.y + dy)) a.y += dy;
  }

  // ---------- 示範小狗 ----------
  // 有睡墊：走到旁邊 → 聞一聞 → 站上去轉身 → 趴下 → 睡著；睡飽後去看看食物碗、玩具箱再回來。沒有睡墊或走不到：在附近散步、坐著
  const say = t => { cur.say = t; if (S.real) { who(); return; } const n = $('home-dog'); if (n && n.textContent !== t) n.textContent = t; };
  const idle = () => S.real && S.real.wake ? '剛睡醒' : '剛進門';
  function who() { const n = $('home-who'); if (!n) return; S.dogs.forEach((d, i) => { const e = n.children[i], t = `${d.name}：${d.say || idle()}`; if (e && e.textContent !== t) e.textContent = t; }); }      // 入住的小狗現在在做什麼，一隻一行
  const pose = (p, f = 0, o = {}) => { cur.pose = p ? { p, f, ...o } : null; };
  const swap = (t, hz) => Math.floor(t * hz) % 2;
  function* stay(sec, fn) { for (let t = 0; t < sec; t += yield) fn(t); }
  function* walk(to) {
    const a = cur; a.speed = 1.9 * (a.pace ? 1.25 - a.pace * 0.25 : 1); a.goal = to; if (!route(a, to)) { a.goal = null; return false; }
    let hold = 0, again = false;
    for (;;) {
      const dt = yield, b = hold < 1.1 && inWay(a); if (b) { hold += dt; pose('walk', 0); if (hold > 0.4 && !again && !b.moving) { again = true; route(a, to); } continue; }      // 前面有別隻：停一下讓路，最多等 1.1 秒
      const end = follow(a, dt); pose('walk', swap(a.t, 4)); if (end) return true;
    }
  }
  function inWay(a) { if (!a.path || !a.path.length) return null; const [x, y] = a.path[0], i = S.dogs.indexOf(a); return S.dogs.find((d, j) => { if (d === a || d.moving && j > i) return false; const dx = d.x - a.x, dy = d.y - a.y, r = Math.hypot(dx, dy); return r < 0.95 && r > 0.05 && dx * (x - a.x) + dy * (y - a.y) > 0; }) || null; }
  function* slide(x, y, v = 1.4) { const a = cur; a.path = [[x, y]]; a.speed = v; for (;;) { const dt = yield; const end = follow(a, dt); pose('walk', swap(a.t, 4)); if (end) return; } }
  const mid = it => { const [w, d] = HomeGrid.size(it.kind, it.dir); return [it.x + w / 2, it.y + d / 2]; };
  function nearest(it, only) { const a = cur, B = solid(); let best = null, n = 1e9; HomeGrid.spots(S.room, S.items, it).filter(c => !only || only.some(o => o[0] === c[0] && o[1] === c[1])).forEach(c => { if (taken(a, c)) return; const L = HomeGrid.path(S.room, B, footing(a), c), v = L ? HomeGrid.length(L) : 1e9; if (v < n) { n = v; best = c; } }); return best; }
  // 吃東西的站位：由進食圖量出的嘴尖（homeeat.js）倒推腳要踩在哪裡，讓嘴剛好落在飼料上。左右兩邊都試，選走得到、地板夠的
  function mealSpot(it, m) {
    const a = cur, K = ((ART_MANIFEST.poseK || {})[a.id] || {}).eat || 1, H = World.dogActorHeight(a.id) * 1.45 * K * S.u, bite = bowlAt(it, BOWL.bite), B = solid(), Rr = reachable(), own = HomeGrid.key(it.x, it.y); let best = null;
    [1, -1].forEach(face => {
      const [x, y] = back(bite[0] - (m.mx - 0.5) * H * face, bite[1] - (m.my - 0.96) * H); if (x < 0.15 || y < 0.15 || x > S.room.w - 0.15 || y > S.room.d - 0.15) return;
      let c = [Math.floor(x), Math.floor(y)]; if (HomeGrid.key(...c) === own) c = face > 0 ? [it.x - 1, it.y] : [it.x, it.y - 1];      // 很小的狗會站到碗那一格的邊上，先走到旁邊再靠過去
      if (!Rr.has(HomeGrid.key(...c)) || taken(a, c)) return; const L = HomeGrid.path(S.room, B, footing(a), c); if (!L) return;
      const tail = HomeGrid.key(Math.floor(x - 0.6 * face), Math.floor(y + 0.6 * face)), v = HomeGrid.length(L) + (B.has(tail) && tail !== own ? 6 : 0); if (!best || v < best.v) best = { x, y, c, face, v };
    });
    return best;
  }
  // 回傳 true 吃完、false 走不到、null 這裡不能好好吃（圖還沒到、或碗的左右都沒地方站），改成只聞一聞
  function* eatAt(it) {
    const a = cur; yield* stay(0.01, () => { }); for (let t = 0; t < 4 && !a.img.eat && !a.plain; t += yield) a.pose = null; if (!a.img.eat) return null;
    const m = HomeEat.of(a.id, a.img.eat), q = m && artOf(it) && mealSpot(it, m); if (!q) return null;
    say(`正走向${HOME_ITEMS[it.kind].name}`); if (!(yield* walk(q.c))) return false;
    yield* slide(q.x, q.y); a.face = q.face; yield* stay(0.3, () => pose('walk', 0)); a.meal = { it, m };
    say('低頭吃東西'); yield* stay(5.4, t => pose('eat', t % 1.5 < 0.95 ? 0 : 1)); yield* stay(0.35, () => pose('walk', 0)); a.meal = null; yield* slide(q.c[0] + 0.5, q.c[1] + 0.5); return true;
  }
  function* useItem(it) {
    const f = HOME_ITEMS[it.kind]; if (f.use === 'eat') { const r = yield* eatAt(it); if (r !== null) return r; }
    const c = nearest(it), a = cur; if (!c) return false; const [mx, my] = mid(it);
    say(`正走向${f.name}`); if (!(yield* walk(c))) return false; turn(a, mx - a.x, my - a.y);
    say(`聞聞${f.name}`); yield* stay(1.6, t => pose('sniff', swap(t, 2.2))); return true;
  }
  function* mind() {
    const a = cur, find = k => HomeGrid.placed(S.items).find(i => HOME_ITEMS[i.kind].use === k);
    for (;;) {
      const mat = find('sleep');
      if (mat && (yield* useItem(mat))) {
        const from = cellOf(a), [mx, my] = mid(mat); say('站上睡墊'); a.z = 0.1; yield* slide(mx, my); say('轉個身'); for (let i = 0; i < 2; i++) { a.face = -a.face; yield* stay(0.35, () => pose('walk', 0)); }
        a.rest = mat.id; say('在睡墊上趴下休息'); const br = t => ({ sy: 1 + Math.sin(t * 2) * 0.012 }); yield* stay(5, t => pose('lie', t > 2.6 ? 1 : 0, br(t))); say('在睡墊上睡著了'); yield* stay(R(9, 13), t => pose('sleep', swap(t, 0.6)));
        say('睡飽了，伸個懶腰'); yield* stay(1.6, t => pose('stretch', t > 0.6 ? 1 : 0)); a.rest = null; yield* slide(from[0] + 0.5, from[1] + 0.5); a.z = 0;
      } else say(mat ? '找不到路去睡墊' : '還沒有睡墊，在屋裡走走');
      const it = find(Math.random() < 0.5 ? 'eat' : 'sniff'); if (it) yield* useItem(it);
      if (!mat) { const L = [...reachable()]; say('還沒有睡墊，在屋裡走走'); yield* walk(L[Math.floor(Math.random() * L.length)].split(',').map(Number)); yield* stay(R(1.5, 3), () => { a.pose = null; }); } else yield* stay(1, () => { a.pose = null; });
    }
  }
  function rethink(a = S.dog, want = null) { if (!a) return; release(a); a.moving = false; a.path = null; a.goal = null; a.rest = null; a.meal = null; a.den = null; a.z = 0; a.pose = null; a.doing = null; a.want = want; cur = a; a.brain = a.real ? LIFE.live(a) : mind(); a.brain.next(); }

  // ---------- 入住的小狗 ----------
  // 預約：同一張睡墊、同一個碗、同一個玩具箱、球，一次只有一隻能用。S.book：家具編號 → 小狗
  const claim = (k, a) => { const o = S.book.get(k); if (o && o !== a) return false; S.book.set(k, a); return true; };
  function release(a) { S.book.forEach((o, k) => { if (o === a) S.book.delete(k); }); if (S.ball && S.ball.by === a) S.ball = null; }
  const DEN_MAX = 2.8;      // 站起來高過幾格就鑽不進狗屋
  const tall = a => World.dogActorHeight(a.id) * 1.45, gap = (a, b) => 0.85 + 0.2 * (tall(a) + tall(b));      // 兩隻停下來時至少隔幾格，大狗要遠一點
  const usable = (use, a) => HomeGrid.placed(S.items).filter(i => HOME_ITEMS[i.kind].use === use && (!S.book.has(i.id) || S.book.get(i.id) === a));
  // 找一格可以停的地方。near＝要靠近誰，r0～r1 格；close＝可以靠近別隻狗
  function cell(a, near = null, r0 = 0, r1 = 99, close = false) {
    const h = S.hero, zone = p => HomeGrid.zoneAt(S.room, Math.floor(p.x), Math.floor(p.y)), nz = near && zone(near); let L = [...reachable()].map(k => k.split(',').map(Number)).filter(c => { const x = c[0] + 0.5, y = c[1] + 0.5, n = near ? Math.hypot(x - near.x, y - near.y) : 1; return n >= r0 && n <= r1 && !S.room.entry.some(e => e[0] === c[0] && e[1] === c[1]) && !taken(a, c) && Math.hypot(x - h.x, y - h.y) > 0.8 && (x - a.x || y - a.y) && !HomeGrid.isGate(S.room, ...c) && (!nz || HomeGrid.zoneAt(S.room, ...c) === nz); });      // 不停在門洞；要靠近誰就待在同一個房間
    if (!near && S.room.zones && Math.random() < 0.45) { const n = z => others(a).filter(d => zone(d.goal ? { x: d.goal[0], y: d.goal[1] } : d) === z).length, z = [...S.room.zones].sort((p, q) => n(p) - n(q) || Math.random() - 0.5)[0], M = L.filter(c => HomeGrid.zoneAt(S.room, ...c) === z); if (M.length) L = M; }      // 有時候去比較少狗的房間
    const roomy = L.filter(c => others(a).every(d => { const g = d.goal || cellOf(d); return Math.hypot(c[0] - g[0], c[1] - g[1]) >= gap(a, d) * (close ? 0.72 : 1); })), P = roomy.length ? roomy : near ? [] : L; return P.length ? P[Math.floor(Math.random() * P.length)] : null;
  }
  // 玩球的直線：從玩具箱附近找，沿途每一格都要空。reach＝狗到球的距離，travel＝球能再滾多遠（單位都是 dir 的步數）
  function lane(a, it, near = 4.5) {
    const B = solid(), Rr = reachable(), [mx, my] = mid(it), home = HomeGrid.zoneAt(S.room, it.x, it.y), open = (x, y) => HomeGrid.zoneAt(S.room, x, y) === home && HomeGrid.inside(S.room, x, y) && !B.has(HomeGrid.key(x, y)) && !taken(a, [x, y]); let best = null;
    Rr.forEach(k => {
      const [cx, cy] = k.split(',').map(Number), far = Math.hypot(cx + 0.5 - mx, cy + 0.5 - my); if (far > near || HomeGrid.zoneAt(S.room, cx, cy) !== home || taken(a, [cx, cy]) || S.room.entry.some(e => e[0] === cx && e[1] === cy)) return;
      for (const [dx, dy] of [[1, -1], [-1, 1], [1, 0], [0, -1], [-1, 0], [0, 1]]) {
        const u = dx && dy ? Math.SQRT2 : Math.SQRT1_2, reach = (tall(a) * 0.36 + 0.16) / u; let n = 0; while (n < 7 && open(cx + dx * (n + 1), cy + dy * (n + 1)) && (!dx || !dy || open(cx + dx * (n + 1), cy + dy * n) && open(cx + dx * n, cy + dy * (n + 1)))) n++;
        const travel = Math.min(n + 0.25 - reach, 3.2 / u); if (travel * u < 1) continue; const v = Math.min(travel * u, 2.6) - far * 0.25 + (dx && dy ? 0.5 : 0) + Math.random() * 0.4; if (!best || v > best.v) best = { v, cell: [cx, cy], x: cx + 0.5, y: cy + 0.5, dir: [dx, dy], reach, travel };
      }
    });
    return best;
  }
  // id：是哪一顆毛線球（擺著的那顆先不畫）
  function ball(a, x, y, z = 0, id = null) { if (x === null) { S.ball = null; return; } const b = S.ball || (S.ball = { x, y, z, r: 0, it: id }); b.r += ((x - b.x) - (y - b.y)) * 2.4; b.x = x; b.y = y; b.z = Math.max(0, z); b.by = a; }
  // 狗屋的門：正面中間。sill 門檻、bed 趴下的位置、cells 門前可以站的格子、face 頭朝外
  // 趴下時整隻往後挪一點（隨體型），頭才會剛好在門洞中間
  function door(it, a) { const [w, d] = HomeGrid.size(it.kind, it.dir), r = it.dir % 2, m = [it.x + w / 2, it.y + d / 2], k = Math.min(tall(a), DEN_HEIGHT) * 0.19; return r ? { sill: [it.x + w - 0.05, m[1]], bed: [m[0] + 0.82 - k, m[1] + k], cells: HomeGrid.front(S.room, it), face: 1 } : { sill: [m[0], it.y + d - 0.05], bed: [m[0] + k, m[1] + 0.82 - k], cells: HomeGrid.front(S.room, it), face: -1 }; }
  // 點著火的壁爐前面，離火一格、沒有別隻狗的位置
  function hearth(a) {
    if (!lit()) return null; const B = solid(), Rr = reachable(), L = [];
    HomeGrid.placed(S.items).filter(i => HOME_ITEMS[i.kind].use === 'warm').forEach(it => { const n = HomeGrid.front(S.room, it), far = n.map(([x, y]) => it.dir % 2 ? [x + 1, y] : [x, y + 1]); if ([...S.book.keys()].filter(k => String(k).startsWith(it.id + '@')).length >= 2) return;
      [...far, ...n].forEach((c, i) => { const key = it.id + '@' + c, w = i < far.length ? 0 : 1; if (Rr.has(HomeGrid.key(...c)) && !B.has(HomeGrid.key(...n[i % n.length])) && !taken(a, c) && !S.room.entry.some(e => e[0] === c[0] && e[1] === c[1]) && !HomeGrid.isGate(S.room, ...c) && !others(a).some(d => Math.hypot(d.x - c[0] - 0.5, d.y - c[1] - 0.5) < 0.95) && (!S.book.has(key) || S.book.get(key) === a)) L.push({ it, c, key, v: w * 9 + Math.hypot(c[0] - a.x, c[1] - a.y) }); }); });
    return L.sort((p, q) => p.v - q.v)[0] || null;
  }
  const LIFE = HomeLife.create({
    door, hearth, winter, fits: a => tall(a) <= DEN_MAX,
    stay, pose, say, walk, slide, claim, release, cell, lane, ball, mid, others, eat: it => eatAt(it), beside: (a, it, only) => nearest(it, only), free: usable, nameOf: it => HOME_ITEMS[it.kind].name, hero: () => S.hero,
    emo: (code, sec = 1.7) => { cur.emo = { code, sec, t: cur.t }; }, faceTo: (a, it) => { const [x, y] = mid(it); turn(a, x - a.x, y - a.y); }, facePoint: (a, x, y) => turn(a, x - a.x, y - a.y),
    bedFor: a => { const L = usable('sleep', a), own = L.find(i => i.id === a.bed); return own || L.filter(i => !S.dogs.some(d => d.bed === i.id)).sort((p, q) => Math.hypot(p.x + 1 - a.x, p.y + 1 - a.y) - Math.hypot(q.x + 1 - a.x, q.y + 1 - a.y))[0] || null; },      // 自己的優先，不睡別隻的
    buddy: a => { const L = others(a).filter(d => !d.moving && !d.meal && !d.rest && !(S.ball && S.ball.by === d)), P = L.filter(d => S.real.pals(a.id, d.id)); const d=Dogs.owned(Game.s,a.id); P.sort((x,y)=>Pals.rank(d,y.id)-Pals.rank(d,x.id)); return P[0] || L[Math.floor(a.t / 20) % L.length] || null; }, pals: (a, b) => S.real.pals(a.id, b.id), night: () => S.real.night()
  });
  // 只邀請正在空地休息的小狗，保留原本的家具預約和睡墊指派。
  function roommates(){
    const pairs=[];
    S.dogs.forEach((a,i)=>{
      for(const b of S.dogs.slice(i+1))if(S.real.pals(a.id,b.id))pairs.push([a,b]);
    });
    return pairs;
  }
  function freeForDuo(a){
    return !a.moving&&!a.path?.length&&!a.rest&&!a.meal&&!a.den&&!a.want&&
      (!a.doing||['sit','look','lie','scratch'].includes(a.doing))&&
      ![...S.book.values()].includes(a);
  }
  function startDuo(a,b,rest){
    if(S.duo||!freeForDuo(a)||!freeForDuo(b))return false;
    let dest=cell(a,b,1.3,2.3,true);
    if(!dest){[a,b]=[b,a];dest=cell(a,b,1.3,2.3,true)}
    if(!dest)return false;
    const p=S.duo={a,b,cell:dest,rest,elapsed:0};
    for(const dog of [a,b]){
      cur=dog;dog.wait=0;dog.emo=null;
      dog.brain=LIFE.duet(dog,dog===a?b:a,p,dog===a);
      dog.brain.next();
    }
    S.lastPair=[a.id,b.id];
    if(S.choosing&&wide()&&S.zoom>1){S.follow=false;centerOn(b.x,b.y);viewBar()}
    duoLabel();return true;
  }
  function stopDuo(){
    const p=S.duo;if(!p)return;
    S.duo=null;S.nextDuo=32;
    for(const a of [p.a,p.b]){
      a.wait=.7;a.say='休息一下';a.emo=null;a.moving=false;rethink(a);
    }
    who();duoLabel();
  }
  function duoLabel(){
    const b=$('home-duo');
    if(b)b.textContent=S.duo?'結束陪伴':'熟伴時光';
  }
  function duoClock(dt){
    if(!S.real||S.dogs.length<2||S.wait||S.assign||S.choosing)return;
    if(S.duo){
      if(S.duo.done||(S.duo.elapsed+=dt)>32)stopDuo();
      return;
    }
    S.nextDuo=(S.nextDuo??2)-dt;
    if(S.nextDuo>0)return;
    S.nextDuo=4;
    const recent=pair=>pair.filter(d=>S.lastPair?.includes(d.id)).length;
    const pairs=roommates().sort((a,b)=>recent(a)-recent(b));
    for(const [a,b] of pairs)if(startDuo(a,b,S.real.night()||winter()||Math.random()<.35))break;
  }
  async function inviteDuo(){
    if(!S||S.wait||S.edit||S.choosing)return;
    if(S.duo){stopDuo();return}
    const me=S,pairs=roommates();
    S.choosing=true;S.keys={};
    try{
      const options=[];
      for(const [a,b] of pairs){
        const label=a.name+'、'+b.name,free=freeForDuo(a)&&freeForDuo(b);
        if(!free)options.push({label:label+' · 正忙，稍後再約',disabled:true});
        else for(const rest of [false,true])options.push({label:label+(rest?' · 一起打盹':' · 模仿遊戲'),value:{a,b,rest}});
      }
      const v=await UI.choose('熟伴時光｜不花時間或物品',options);
      if(v&&S===me&&!S.edit&&!startDuo(v.a,v.b,v.rest))UI.toast('附近沒有足夠的空地，稍後再試。');
    }finally{me.choosing=false}
  }
  // 依入住名單更新房間裡的小狗：留下的照舊，新來的從門口走進來，搬走的清掉預約
  function sync(first = false) {
    if(S.duo)stopDuo();
    if (first) ['prop_ball', 'fx_happy', 'fx_curious', 'fx_sniff', 'fx_hungry', 'fx_play', 'fx_friend'].forEach(pic);      // 先解碼，用到時才不會少圖
    const L = S.real.residents(), old = S.dogs; old.filter(d => !L.some(r => r.id === d.id)).forEach(release); S.dogs = [];
    L.forEach((r, i) => {
      let a = old.find(d => d.id === r.id); const bed = a && a.bed;
      if (!a) {
        a = { real: true, x: 0.5, y: S.room.door + 0.5, face: 1, speed: 1.9, t: Math.random() * 9, img: {}, did: {}, ...HomeLife.habits(r.id) }; Object.assign(a, r); S.dogs.push(a); const c = first && cell(a); if (c) { a.x = c[0] + 0.5; a.y = c[1] + 0.5; } a.face = Math.random() < 0.5 ? 1 : -1;
        showDog(r.id, a); a.wait = first ? i * 3 + Math.random() * 1.5 : 0.2; rethink(a, r.bed && (!first || i < 2) ? 'bed' : null);      // 有自己的睡墊：先去找它。四隻時只有前兩隻，免得一進門全部一起睡
      } else { Object.assign(a, r); S.dogs.push(a); if (r.bed !== bed) { a.wait = 0; if (a.rest !== r.bed || !r.bed) rethink(a, r.bed ? 'bed' : 'look'); } }
    });
    S.dogs.forEach(a => { if (a.rest && a.rest !== a.bed && S.dogs.some(d => d !== a && d.bed === a.rest)) rethink(a, 'look'); })
  }
  async function manage() {
    if (S.wait || S.edit) return; const me = S; S.wait = true; S.keys = {}; S.hero.path = null; S.hero.moving = false; panel(); const go = await S.real.manage(); if (S !== me) return; S.wait = false; sync(); S.assign = go || null; panel();
  }
  // 替睡墊指定使用者：從入住管理選了小狗再點睡墊，或直接點睡墊再選小狗
  async function setBed(it, id) { const me = S; S.wait = true; const why = await S.real.setBed(it.id, id); if (S !== me) return; S.wait = false; if (why) { Sound.play('error'); UI.toast(`⚠️ ${why}`, 3600); } else { Sound.play('sparkle'); const d = S.dogs.find(a => a.id === id); UI.toast(d ? `這張睡墊是${d.name}的了` : '這張睡墊沒有指定給誰', 2400); S.assign = null; } sync(); panel(); }
  async function askBed(it) {
    if (!S.dogs.length) { UI.toast('還沒有小狗入住，先到「小狗入住」選一隻', 2600); return; } const me = S, now = S.dogs.find(a => a.bed === it.id); S.wait = true;
    const v = await UI.choose(`這張睡墊給誰睡？\n現在：${now ? now.name : '沒有指定'}`, [...S.dogs.map(a => ({ label: `${a.name}${a === now ? '（現在）' : a.bed ? '（原本的睡墊會空出來）' : ''}`, value: a.id, disabled: a === now })), ...(now ? [{ label: '不指定', value: 'none' }] : [])]); if (S !== me) return; S.wait = false; if (v) await setBed(it, v === 'none' ? null : v); }
  // 家具變動後：被壓到或被圍住的角色，移到最近的安全格
  function settle() {
    moved(); const Rr = reachable(), rests = S.dogs.filter(d => { const mat = d.rest && S.items.find(i => i.id === d.rest); return mat && mat.on && mid(mat).every((v, i) => Math.abs(v - [d.x, d.y][i]) < 0.01); }), used = new Set();
    [S.hero, ...S.dogs].forEach(a => {
      a.path = null; a.leave = false; if (rests.includes(a)) return; const k = HomeGrid.key(...cellOf(a)); if (Rr.has(k) && !(a !== S.hero && used.has(k))) { if (a !== S.hero) used.add(k); return; }
      const block = a === S.hero ? S.items : [...S.items, ...[...used].map((u, i) => { const [x, y] = u.split(',').map(Number); return { id: 'dog' + i, kind: 'chair', x, y, dir: 0, on: true }; })], c = HomeGrid.safe(S.room, block, a.x, a.y); a.x = c[0] + 0.5; a.y = c[1] + 0.5; if (a !== S.hero) used.add(HomeGrid.key(...c));
    });
    return S.real ? rests : rests.includes(S.dog);
  }
  function settleHero() { if (S.real) settle(); }
  function setDog(i) {
    S.size = i; showDog(DOGS3[i][1]); const b = $('home-size'); if (b) b.textContent = `示範犬：${DOGS3[i][0]}型`;
  }
  function showDog(id, a = S.dog) {
    const me = S; a.id = id; a.img = {}; Art.needDog(id); a.plain = !!(a.shiny && CONFIG.SHINY_ENABLED); if (a.plain) return;      // 異色犬沒有專屬動作圖，和戶外一樣用一般三格圖
    ['gait', 'life', 'night'].forEach(k => Art.needPoses(k, id).then(o => { if (!o || S !== me || a.id !== id) return; ['walk', 'sniff', 'lie', 'sleep', 'stretch', 'eat', ...(a.real ? ['look', 'scratch', 'ball', 'hello'] : [])].forEach(p => { if (o[p]) { const m = new Image(); m.onload = () => { if (a.id === id) a.img[p] = m; }; m.src = o[p]; } }); }).catch(() => { /* 沒有就用一般三格圖 */ }));
  }

  // ---------- 布置 ----------
  const byId = id => S.items.find(i => i.id === id);
  const full = () => S.real && HomeGrid.placed(S.items).length >= S.real.max;
  function recheck() { const H = S.held; if (H) H.why = H.isNew && full() ? `最多擺 ${S.real.max} 件，先收回別件` : HomeGrid.check(S.room, S.items, H); panel(); }
  // 復原上一步：每次放下、收回之前留一份（只有正式住宅有這個按鈕）
  const wcopy = () => S.walls.map(w => [...w]), wsig = L => L.map(w => w.join()).sort().join(' ');
  function remember() { S.hist.push({ items: copy(), walls: wcopy() }); if (S.hist.length > 100) S.hist.shift(); }
  function undo() { if (!S.hist.length || S.held || S.wait) return; const h = S.hist.pop(); S.items = h.items; if (S.base.free) { S.walls = h.walls; rebuild(); } settle(); Sound.play('click'); panel(); }
  const sig = L => JSON.stringify(L.map(i => [i.id, i.on, ...(i.on ? [i.x, i.y, i.dir] : [])])), dirty = () => !!S && !!S.real && S.edit && (sig(S.items) !== sig(S.before) || wsig(S.walls) !== wsig(S.wallsWas));
  function clampHeld() { const H = S.held, [w, d] = HomeGrid.size(H.kind, H.dir); H.x = Math.max(0, Math.min(S.room.w - w, H.x)); H.y = Math.max(0, Math.min(S.room.d - d, H.y)); }
  function pick(id) {
    if (S.held && S.held.id === id) return; const it = byId(id); S.held = { ...it, isNew: !it.on };
    if (!it.on) { const eye = wide() && S.zoom > 1 ? back(S.w / 2, S.h / 2 + 0.6 * S.vz) : S.room.zones && !S.room.free ? [6.5, 8] : null, c = HomeGrid.findSpot(S.room, S.items, S.held, eye) || [3, 3]; S.held.x = c[0]; S.held.y = c[1]; } recheck();
  }
  function put() {
    const H = S.held; if (!H) return false; if (H.why) { Sound.play('error'); UI.toast(`放不下：${H.why}`, 1800); return false; }
    const it = byId(H.id); if (!it.on || it.x !== H.x || it.y !== H.y || it.dir !== H.dir) remember();
    const attached = child(S.items,it);
    if (attached) { attached.x=H.x; attached.y=H.y; }
    it.x = H.x; it.y = H.y; it.dir = H.dir; it.on = true; S.held = null; settle(); Sound.play('plant'); panel(); return true;
  }
  function drop() { S.held = null; panel(); }      // 取消：原本擺著的留在原位，新拿的回到清單
  function store() { const it = byId(S.held.id); remember(); const attached = child(S.items,it); if (attached) attached.on=false; it.on = false; S.held = null; settle(); panel(); }
  function rotate() { const H = S.held; if (!H || HOME_ITEMS[H.kind].dirs < 2) return; H.dir = 1 - H.dir; clampHeld(); recheck(); }
  function nudge(x, y) { if (!S.held) return; S.held.x += x; S.held.y += y; clampHeld(); recheck(); }
  const copy = () => S.items.map(i => ({ ...i }));
  function editOn() { stopDuo(); S.assign = null; S.dogs.forEach(d => { d.meal = null; d.moving = false; if (S.real && !d.rest) { release(d); d.pose = null; d.path = null; d.goal = null; } }); S.before = copy(); S.wallsWas = wcopy(); S.mode = 'item'; S.line = null; S.hist = []; S.edit = true; S.hero.path = null; S.hero.moving = false; S.keys = {}; panel(); }
  function editOff(keep) {
    if (!keep) { S.items = S.before; if (S.base.free) { S.walls = S.wallsWas; rebuild(); } } S.held = null; S.line = null; S.edit = false; const was = S.before; S.before = null; const resting = settle(); if (S.real) after(was, resting); else if (!resting) rethink(); panel();
  }

  // 布置結束：還躺在原地睡墊上的繼續睡；睡墊被移走的去找新位置，被收走的先東張西望，其他的重新決定要做什麼
  function after(was, resting) {
    const bed = new Map(S.dogs.map(d => [d, d.bed])), rest = new Map(S.dogs.map(d => [d, d.rest])); S.real.residents().forEach(r => { const d = S.dogs.find(a => a.id === r.id); if (d) Object.assign(d, r); });
    const at = (L, id) => { const i = id && L.find(x => x.id === id); return i && i.on ? i.x + ',' + i.y : ''; };
    S.dogs.forEach((d, i) => { if (resting.includes(d)) return; const id = rest.get(d) || bed.get(d), moved = at(was, id) !== at(S.items, id); d.wait = i * 0.6; rethink(d, moved ? at(S.items, id) ? 'bed' : 'look' : null); });
  }

  // ---------- 牆壁（大型木屋） ----------
  // 這一格為什麼不能放牆或門洞；可以就是 ''
  function wallWhy(x, y) { if (!HomeGrid.inside(S.base, x, y)) return '超出房間了'; if (S.tool === 'erase') return ''; if (!HomeGrid.wallOk(S.base, x, y)) return '門口要留空，不然進不來'; const it = HomeGrid.placed(S.items).find(i => HomeGrid.cells(i).some(c => c[0] === x && c[1] === y)); return it ? `先把${HOME_ITEMS[it.kind].name}移開` : ''; }
  // 從起點到終點的直線：只沿著一個方向，手抖也不會歪
  function lineTo(P, p) { const g = back(...p).map(Math.floor), [x0, y0] = P.cell, x = Math.max(0, Math.min(S.base.w - 1, g[0])), y = Math.max(0, Math.min(S.base.d - 1, g[1])), h = Math.abs(x - x0) >= Math.abs(y - y0), a = h ? x0 : y0, b = h ? x : y, L = []; for (let i = Math.min(a, b); i <= Math.max(a, b); i++) L.push(h ? [i, y0] : [x0, i]); S.line = { cells: L }; }
  function paint(L) {
    const M = new Map(S.walls.map(w => [HomeGrid.key(w[0], w[1]), w[2]])), t = S.tool === 'door' ? 1 : 0; let skip = '', n = 0;
    L.forEach(([x, y]) => { const k = HomeGrid.key(x, y), why = wallWhy(x, y); if (why) { skip = skip || why; return; } if (S.tool === 'erase' ? M.delete(k) : M.get(k) !== t && !!M.set(k, t)) n++; });
    if (n) { remember(); S.walls = [...M].map(([k, v]) => [...k.split(',').map(Number), v]); rebuild(); settle(); Sound.play(S.tool === 'erase' ? 'click' : 'plant'); } else if (skip) Sound.play('error'); if (skip) UI.toast(`有些格子沒有放：${skip}`, 2200); panel();
  }
  function wallMode(on) { if (S.held) drop(); S.mode = on ? 'wall' : 'item'; S.line = null; panel(); }

  // 正式住宅：套用＝重新檢查後寫入存檔，成功才算數；失敗留在布置畫面，草稿不會不見
  async function applyAll() {
    if (S.wait) return false; if (S.held) { if (S.held.why) { put(); return false; } put(); } const me = S;
    if (!dirty()) { editOff(true); return true; }
    S.wait = true; panel(); const why = await S.real.apply(copy(), S.base.free ? wcopy() : undefined); if (S !== me) return false; S.wait = false;
    if (why) { panel(); Sound.play('error'); UI.toast(`⚠️ ${why}`, 4200); return false; }
    editOff(true); Sound.play('sparkle'); UI.toast('布置已儲存', 2000); return true;
  }
  async function cancelAll() {
    if (S.wait) return; S.held = null; const me = S;
    if (dirty()) { S.wait = true; const v = await UI.choose('要取消這次的修改嗎？\n家具會回到開始布置前的樣子', [{ label: '取消修改，全部還原', value: true }], '繼續布置'); if (S !== me) return; S.wait = false; if (!v) { panel(); return; } }
    editOff(false);
  }
  // 製作家具：只在沒有布置草稿的時候開，做完把新家具接進來
  async function craft() { if (S.wait || S.edit) return; const me = S; S.wait = true; S.keys = {}; S.hero.path = null; S.hero.moving = false; const L = await S.real.craft(); if (S !== me) return; S.wait = false; S.items = L; moved(); panel(); }
  // 按離開：還沒套用就先問
  async function leave() {
    if (!S || S.wait) return; if (!S.real || !S.edit) { exit(); return; } const me = S; S.held = null; panel();
    if (dirty()) {
      S.wait = true; const v = await UI.choose('布置還沒有儲存', [{ label: '套用並儲存，然後離開', value: 'save' }, { label: '不儲存，直接離開', value: 'drop' }], '繼續布置'); if (S !== me) return; S.wait = false;
      if (v === 'save') { if (!await applyAll()) return; } else if (v === 'drop') editOff(false); else { panel(); return; }
    }
    exit();
  }
  const warn = e => { if (dirty()) { e.preventDefault(); e.returnValue = ''; } };      // 直接關掉分頁或重新整理

  // ---------- 面板 ----------
  function panel() {
    if (!S) return; const box = $('home-panel'), seen = box.querySelector('.home-tray'), top = seen ? seen.scrollTop : 0; requestAnimationFrame(() => { const n = box.querySelector('.home-tray'); if (n && top) n.scrollTop = top; }); box.replaceChildren(); $('home').classList.toggle('edit', S.edit);
    const btn = (t, fn, c = '', off = false) => { const b = el('button', c, t); b.type = 'button'; b.disabled = off; b.addEventListener('click', fn); return b; }, row = c => box.appendChild(el('div', c));
    if (S.assign) { const d = S.dogs.find(a => a.id === S.assign); row('home-tip good').textContent = `點一張睡墊，給${d ? d.name : '牠'}當床`; row('home-row').append(btn('先不指定', () => { S.assign = null; panel(); })); return; }
    if (S.real && S.real.view) { row('home-tip').textContent = S.real.tip || ''; row('home-row').append(btn('看完了', exit, 'main')); return; }
    if (S.real && !S.edit) { Yearbook.display(box); Almanac.showcase(box,Game.s); const n = HomeGrid.placed(S.items).length; row('home-tip').textContent = S.items.length ? `擺了 ${n}／${S.real.max} 件，倉庫 ${S.items.length - n} 件` : '還沒有家具，先用材料做一件吧'; if (S.dogs.length) { const w = row('home-who' + (S.dogs.length > 4 ? ' two' : '')); w.id = 'home-who'; S.dogs.forEach(a => { const d = w.appendChild(el('div')); d.addEventListener('click', () => { if (!S || !wide() || S.wait) return; S.follow = false; if (S.zoom < 1.8) zoomTo(Math.min(zoomMax(), 2)); centerOn(a.x - 0.4, a.y - 0.4); viewBar(); }); }); who(); } row('home-row').append(btn('布置家具', editOn, S.items.length ? 'main' : '', !!S.wait), btn('製作家具', craft, S.items.length ? '' : 'main', !!S.wait), Object.assign(btn(`小狗入住 ${S.dogs.length}／${S.real.dogs}`, manage, '', !!S.wait), { id: 'home-live' })); if(roommates().length){const b=btn('',inviteDuo,'',!!S.wait);b.id='home-duo';box.querySelector('.home-tip').prepend(b);duoLabel()} return; }
    if (!S.edit) {
      const mat = S.items.find(i => i.kind === 'mat'); row('home-tip').textContent = mat.on ? (Mobile.on ? '點地板走動。移動睡墊，小狗會重新找過去' : '點地板或按 WASD 走動。移動睡墊，小狗會重新找過去') : '試試看：打開布置，把小狗睡墊放到窗邊';
      const r = row('home-row'); r.append(btn('布置家具', editOn, 'main'), Object.assign(btn('', () => { setDog((S.size + 1) % 3); rethink(); }), { id: 'home-size' })); $('home-size').textContent = `示範犬：${DOGS3[S.size][0]}型`; return;
    }
    const H = S.held;
    if (S.base.free) { const r = row('home-row home-tabs'); [['item', '家具'], ['wall', '牆壁']].forEach(([m, t]) => { const b = btn(t, () => wallMode(m === 'wall'), S.mode === m ? 'on' : '', !!S.wait); b.setAttribute('aria-pressed', S.mode === m); r.append(b); }); }
    if (walling()) {
      const shut = HomeGrid.sealed(S.room), n = S.walls.length, t = row('home-tip' + (shut ? ' bad' : '')); t.textContent = S.wait ? '儲存中…' : shut ? `「${shut.name}」沒有門，走不進去。請在牆上加一個門洞` : { wall: '在地板上拖曳，畫出一道牆', door: '點牆的位置，開一個門洞', erase: '點牆或拖過去拆掉，不用花錢' }[S.tool];
      const w = row('home-row home-tools'); [['wall', '牆壁'], ['door', '門洞'], ['erase', '拆除']].forEach(([k, x]) => { const b = btn(x, () => { S.tool = k; panel(); }, S.tool === k ? 'on' : ''); b.dataset.tool = k; b.setAttribute('aria-pressed', S.tool === k); w.append(b); }); w.append(btn('全部拆掉', () => { remember(); S.walls = []; rebuild(); settle(); panel(); }, '', !n));
      row('home-row').append(btn('套用並儲存', applyAll, 'main', !!S.wait || !!shut), btn('復原上一步', undo, '', !S.hist.length || !!S.wait), btn('取消修改', cancelAll, '', !!S.wait)); return;
    }
    if (H) {
      const f = HOME_ITEMS[H.kind], t = row('home-tip ' + (H.why ? 'bad' : 'good')); t.textContent = H.why ? `✕ ${f.name}：${H.why}` : `✓ ${f.name}：可以放在這裡`; if (decor(H)) t.textContent += isTop(H) ? ' · 點桌面綠點' : ' · 點綠色牆位'; else if (child(S.items,byId(H.id))) t.textContent += ' · 擺飾會一起移動或收回';
      const r = row('home-row'); r.append(btn('放這裡', put, 'main', !!H.why)); if (f.dirs > 1) r.append(btn('旋轉', rotate)); if (!H.isNew) r.append(btn('收回', store)); r.append(btn('取消', drop));
    } else if (S.real) {
      const n = HomeGrid.placed(S.items).length; row('home-tip').textContent = S.wait ? '儲存中…' : `已擺 ${n}／${S.real.max} 件${S.items.length ? Mobile.on ? '。點家具再點格子' : '。拖曳家具，或點家具再點格子' : '。倉庫裡還沒有家具，先去製作'}`;
      row('home-row').append(btn('套用並儲存', applyAll, 'main', !!S.wait), btn('復原上一步', undo, '', !S.hist.length || !!S.wait), btn('取消修改', cancelAll, '', !!S.wait));
    } else {
      row('home-tip').textContent = Mobile.on ? '點一件家具，再點地板的格子' : '拖曳家具到格子上，或點家具再點格子';
      const r = row('home-row'); r.append(btn('完成', () => editOff(true), 'main'), btn('全部還原', () => editOff(false)));
    }
    const tr = row('home-tray');
    if (S.real) { stock(tr, H, btn); return; }
    S.items.forEach(i => { const f = HOME_ITEMS[i.kind], b = btn('', () => pick(i.id), i.on ? 'on' : ''); b.dataset.item = i.id; const im = artOf({ kind: i.kind, dir: 0 }), s = el(im ? 'img' : 'i'); if (im) { s.src = thumb(im); s.alt = ''; } else s.style.background = COLOR[i.kind]; b.append(s, el('span', '', f.name), el('small', '', i.on ? '已擺放' : decor(i) ? isTop(i) ? '桌面' : '牆面' : `${f.w}×${f.d} 格`)); if (H && H.id === i.id) b.classList.add('sel'); tr.appendChild(b);
      b.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button === 0) S.press = { id: e.pointerId, x: e.clientX, y: e.clientY, item: i.id, tray: true }; }); });
  }

  // 正式住宅的倉庫：同一種家具一格，顯示倉庫剩幾件、擺了幾件。點了拿倉庫的；倉庫沒有就選房間裡已經擺的，再點換下一件
  function stock(tr, H, btn) {
    const bar=el('div','room-search'),q=el('input'),sel=el('select');
    q.type='search';q.placeholder='搜尋家具';q.value=S.query||'';
    for(const name of ['全部','倉庫','已擺','睡墊'])sel.add(new Option(name,name));
    sel.value=S.category||'全部';bar.append(q,sel);tr.append(bar);
    q.oninput=sel.onchange=()=>{
      S.query=q.value;S.category=sel.value;
      for(const b of tr.querySelectorAll('[data-kind]')){
        const k=b.dataset.kind;
        b.hidden=!HOME_ITEMS[k].name.includes(q.value.trim())||!S.items.some(i=>i.kind===k&&
          (sel.selectedIndex===0||[false,!i.on,i.on,k==='mat'][sel.selectedIndex]));
      }
    };
    for (const k in HOME_ITEMS) {
      const all = S.items.filter(i => i.kind === k); if (!all.length) continue; const inn = all.filter(i => !i.on), out = all.filter(i => i.on), f = HOME_ITEMS[k];
      const next = () => { if (H && H.kind === k && !H.isNew) { const j = out.findIndex(i => i.id === H.id); return inn[0] || out[(j + 1) % out.length]; } return inn[0] || out[0]; };
      const b = btn('', () => { if (S.wait) return; if (H && H.isNew && H.kind === k) return; pick(next().id); }, inn.length ? '' : 'on'); b.dataset.kind = k; const im = artOf({ kind: k, dir: 0 }), s = el(im ? 'img' : 'i'); if (im) { s.src = thumb(im); s.alt = ''; } else s.style.background = COLOR[k];
      b.append(s, el('span', '', f.name), el('small', '', `倉庫 ${inn.length}・擺 ${out.length}`)); if (H && H.kind === k) b.classList.add('sel'); tr.appendChild(b);
      b.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button === 0 && inn.length && !S.wait) S.press = { id: e.pointerId, x: e.clientX, y: e.clientY, item: inn[0].id, tray: true }; });
    }
    q.oninput();
  }

  // ---------- 滑鼠、手指 ----------
  const walling = () => S.edit && S.mode === 'wall';
  const local = e => { const b = S.cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
  function inPoly(p, P) { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > p[1]) !== (P[j][1] > p[1]) && p[0] < (P[j][0] - P[i][0]) * (p[1] - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) c = !c; return c; }
  const bodyOf = i => { const [w, d] = HomeGrid.size(i.kind, i.dir), h = HOME_ITEMS[i.kind].h; return [pt(i.x, i.y, h), pt(i.x + w, i.y, h), pt(i.x + w, i.y), pt(i.x + w, i.y + d), pt(i.x, i.y + d), pt(i.x, i.y + d, h)]; };
  function hit(p) {      // 點到哪件家具：先看前面的，再看睡墊、地毯
    const onDecor = i => {
      if (!isTop(i)) return inPoly(p,wallFrame(i));
      const [x,y] = anchor(i);
      return Math.abs(p[0]-x)<S.u*.32 && p[1]<=y+S.u*.055 && p[1]>y-S.u*(i.kind==='photo' ? .49:.76);
    };
    if (S.held && (decor(S.held) ? onDecor(S.held) : inPoly(p,bodyOf(S.held)))) return S.held.id;
    const L = solids(false).map(o => o.it).reverse(), flat = HomeGrid.placed(S.items).filter(i => HOME_ITEMS[i.kind].flat && !(S.held && S.held.id === i.id)).sort((a, b) => (HomeGrid.layer(a) === 'rug') - (HomeGrid.layer(b) === 'rug'));
    // 依繪製順序反查，桌飾在所屬桌板之前，牆飾在家具之後。
    for (const t of L) {
      const i = child(S.items,t);
      if (i && i.id!==S.held?.id && onDecor(i)) return i.id;
      if (inPoly(p,bodyOf(t))) return t.id;
    }
    const floor = flat.find(i => inPoly(p,bodyOf(i)));
    if (floor) return floor.id;
    return S.items.find(i => i.on && HomeGrid.layer(i)==='wall' && onDecor(i))?.id ?? null;
  }
  function holdAt(p, off, clamp) { if (decor(S.held)) return snap(S.held,p); const H = S.held, g = back(...p), [w, d] = HomeGrid.size(H.kind, H.dir), [ox, oy] = off || [w / 2, d / 2]; H.x = Math.round(g[0] - ox); H.y = Math.round(g[1] - oy); if (clamp) clampHeld(); recheck(); }
  function down(e) {
    e.preventDefault(); S.ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if (S.ptr.size === 2) { const [a, b] = [...S.ptr.values()]; S.press = null; S.line = null; if (S.drag) endDrag(true); S.pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: S.zoom, x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 }; return; }
    if (S.ptr.size > 1 || e.button > 0 || S.wait) return; const p = local(e), item = S.edit && !walling() ? hit(p) : null; if (walling()) { const c = back(...p).map(Math.floor); if (HomeGrid.inside(S.base, ...c) && !S.wait) { S.press = { id: e.pointerId, x: e.clientX, y: e.clientY, cell: c }; S.line = { cells: [c] }; return; } } if (S.real && S.real.view) { S.press = { id: e.pointerId, x: e.clientX, y: e.clientY, item: null, px: S.px, py: S.py, touch: e.pointerType !== 'mouse' }; return; }
    S.press = { id: e.pointerId, x: e.clientX, y: e.clientY, item, px: S.px, py: S.py, touch: e.pointerType !== 'mouse' };
  }
  function move(e) {
    if (!S) return; if (S.ptr.has(e.pointerId)) S.ptr.set(e.pointerId, [e.clientX, e.clientY]);
    if (S.pinch && S.ptr.size === 2) { const [a, b] = [...S.ptr.values()], r = S.cv.getBoundingClientRect(), Q = S.pinch, cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2; S.follow = false; S.px += cx - Q.x; S.py += cy - Q.y; Q.x = cx; Q.y = cy; layout(); zoomTo(S.pinch.z * Math.hypot(a[0] - b[0], a[1] - b[1]) / Math.max(20, S.pinch.d), (a[0] + b[0]) / 2 - r.left, (a[1] + b[1]) / 2 - r.top); viewBar(); return; }
    const P = S.press; if (!P || P.id !== e.pointerId) return; if (P.cell) { lineTo(P, local(e)); return; }
    if (!P.moved) { if (Math.hypot(e.clientX - P.x, e.clientY - P.y) < (P.touch ? 10 : 5)) return; P.moved = true;
      // 滑鼠可以直接拖任何一件；手指要先選起來才拖得動，免得捲動、縮放時誤觸
      if (P.item && (!P.touch || S.held && S.held.id === P.item)) { const was = byId(P.item), fresh = !(S.held && S.held.id === P.item); if (fresh) pick(P.item); const H = S.held, b = S.cv.getBoundingClientRect(), g = back(P.x - b.left, P.y - b.top); S.drag = { off: P.tray || !was.on && fresh ? null : [g[0] - H.x, g[1] - H.y], back: { x: H.x, y: H.y }, fresh }; S.swallow = !!P.tray; } }
    if (S.drag) holdAt(local(e), S.drag.off, false);
    else if (!P.tray && S.zoom > 1) { S.follow = false; S.px = P.px + e.clientX - P.x; S.py = P.py + e.clientY - P.y; layout(); viewBar(); }
  }
  function endDrag(cancel) {      // 放開：放得下就放；放不下就回到拖之前的位置
    const D = S.drag, H = S.held; S.drag = null; if (!H) return; if (cancel || H.why) { const why = H.why; if (D.fresh) drop(); else { H.x = D.back.x; H.y = D.back.y; recheck(); } if (why && !cancel) { Sound.play('error'); UI.toast(`放不下：${why}`, 1800); } } else put();
  }
  function up(e) {
    if (!S) return; S.ptr.delete(e.pointerId); if (S.swallow) setTimeout(() => { if (S) S.swallow = false; }, 0); if (S.pinch) { if (S.ptr.size < 2) S.pinch = null; S.press = null; return; }
    const P = S.press; if (!P || P.id !== e.pointerId) return; S.press = null; if (P.cell) { const L = S.line; S.line = null; if (L && e.type !== 'pointercancel') paint(L.cells); return; } if (S.drag) { endDrag(e.type === 'pointercancel'); return; } if (P.moved || P.tray || e.type === 'pointercancel') return;
    const p = local(e), g = back(...p), c = g.map(Math.floor), on = HomeGrid.inside(S.room, ...c);
    if (S.edit) {
      if (S.held) { if (P.item === S.held.id && !P.touch && !S.held.isNew) return; if (on || decor(S.held)) { holdAt(p, null, true); if (!P.touch) put(); } else drop(); }      // 滑鼠點一下就放；手指先看預覽，再按「放這裡」
      else if (P.item) pick(P.item);
      return;
    }
    if (S.real && S.real.view) return;
    if (S.real && !S.wait) {      // 點睡墊＝指定誰睡；點小狗＝看牠在做什麼
      const it = on && HomeGrid.placed(S.items).find(i => i.kind === 'mat' && HomeGrid.cells(i).some(q => q[0] === c[0] && q[1] === c[1]));
      if (S.assign) { if (it) setBed(it, S.assign); else UI.toast('請點地上的小狗睡墊', 1600); return; }
      const d = [...S.dogs].sort((a, b) => b.x + b.y - a.x - a.y).find(a => { const q = pt(a.x, a.y), h = tall(a) * S.u; return Math.abs(p[0] - q[0]) < h * 0.3 && p[1] < q[1] + h * 0.05 && p[1] > q[1] - h * 0.5; });
      if (d && !it) { d.emo = { code: 'fx_happy', sec: 1.7, t: d.t }; UI.toast(`${d.name}${d.bed ? '（有自己的睡墊）' : ''}：${d.say || idle()}`, 2200); return; }
      if (it) { eatClick(); askBed(it); return; }
    }
    if (!on) { const [dx, dy] = pt(0, S.room.door + 0.5, 1.2); if (Math.hypot(p[0] - dx, p[1] - dy) < S.u * 1.1 && route(S.hero, S.room.entry[0])) { S.hero.leave = true; if (S.hero.path.length === 1 && Math.hypot(S.hero.path[0][0] - S.hero.x, S.hero.path[0][1] - S.hero.y) < 0.05) exit(); } return; }
    let to = c; if (solid().has(HomeGrid.key(...c))) to = HomeGrid.safe(S.room, S.items, ...g); if (route(S.hero, to)) { S.hero.leave = false; S.follow = true; S.tapAt = { x: to[0], y: to[1], t: 1 }; }
  }
  const KEY = { KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down', KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right' };
  function keydown(e) {
    if(e.target.closest?.('.room-search'))return;
    if (!S || S.wait || $('twig-story') || !$('overlay').classList.contains('hidden') || !$('choose').classList.contains('hidden')) return; const k = KEY[e.code]; if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (k || /^(KeyR|KeyZ|KeyE|KeyI|Enter|Escape|Delete|Backspace|Digit[1-9])$/.test(e.code)) { if (e.code === 'Enter' && e.target.tagName === 'BUTTON') return; e.preventDefault(); e.stopImmediatePropagation(); } else return;
    if (!S.edit) { if (k) S.keys[k] = true; else if (e.code === 'Escape' && !e.repeat) exit(); return; }
    if (S.real && e.code === 'KeyZ') { if (!e.repeat) undo(); return; }
    if (walling() && /^Digit[1-3]$/.test(e.code)) { S.tool = ['wall', 'door', 'erase'][e.code.slice(5) - 1]; panel(); return; }
    if (S.held) { if (k) nudge(...{ up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[k]); else if (e.code === 'KeyR') rotate(); else if (e.code === 'Enter') put(); else if (e.code === 'Escape') drop(); else if (/^(Delete|Backspace)$/.test(e.code) && !S.held.isNew) store(); }
    else if (e.code === 'Escape' && !e.repeat) { if (S.real) leave(); else editOff(true); }
  }
  const keyup = e => { if (S && KEY[e.code]) S.keys[KEY[e.code]] = false; };
  const swallow = e => { if (S && S.swallow) { S.swallow = false; e.stopPropagation(); e.preventDefault(); } };      // 從清單拖出去後，不要再算一次點擊
  // 手指點一下，瀏覽器隨後還會補一個 click；選單剛好彈在手指下面時會被當成選了，所以吃掉那一個
  function eatClick() { const f = e => { e.stopPropagation(); e.preventDefault(); off(); }, off = () => { window.removeEventListener('click', f, true); clearTimeout(t); }, t = setTimeout(off, 350); window.addEventListener('click', f, true); }
  const blur = () => { if (S) { S.keys = {}; S.ptr.clear(); S.pinch = null; S.line = null; if (S.drag) endDrag(true); S.press = null; } };
  const wheel = e => { e.preventDefault(); const p = local(e); zoomTo(S.zoom * (e.deltaY > 0 ? 0.9 : 1.11), ...p); viewBar(); };

  // ---------- 開關 ----------
  function build(title) {
    const n = el('div'); n.id = 'home'; n.setAttribute('role', 'dialog'); n.setAttribute('aria-label', title);
    n.innerHTML = '<div id="home-top"><b></b><span id="home-dog"></span><button type="button" id="home-zoom">放大</button><button type="button" id="home-exit">離開</button></div><div id="home-stage"><canvas></canvas><div id="home-view"></div></div><div id="home-panel"></div>';
    n.querySelector('b').textContent = title; document.body.appendChild(n); return n;
  }
  const BIND = [['pointermove', move], ['pointerup', up], ['pointercancel', up], ['keyup', keyup], ['blur', blur], ['beforeunload', warn]];
  function loop(now) {
    if (!S) return; S.raf = requestAnimationFrame(loop); const dt = Math.min(0.05, Math.max(0, (now - S.last) / 1000)); S.last = now; layout();
    if (!S.edit&&!S.choosing) { stepHero(dt); if (!S) return; follow2(dt);duoClock(dt); S.dogs.forEach(a => { cur = a; a.t += dt; a.moving = false; try { a.brain.next(dt); } catch (e) { console.warn('小狗的動作出錯，重新開始', e); if(a.doing==='duet')stopDuo();else rethink(a); } }); } draw();
  }
  // 打開房間，離開時 resolve。不傳 real 就是樣品屋，每次進來都是同一套借用家具
  function open(real = null) {
    if (S) return Promise.resolve();
    const n = build(real ? real.title : '樣品屋'), cv = n.querySelector('canvas'), room = real ? real.room : HOME_ROOMS.sample;
    S = { real, hist: [], wait: false, dogs: [], book: new Map(), ball: null, assign: null, solid: null, reach: null, room, base: room, walls: real && real.walls ? real.walls : [], mode: 'item', tool: 'wall', line: null, cv, g: cv.getContext('2d'), zoom: 1, px: 0, py: 0, keys: {}, ptr: new Map(), edit: false, held: null, size: 1, last: performance.now(), items: real ? real.items : START.map(([kind, x, y, dir = 0, on = true], i) => ({ id: 'try' + i, kind, x, y, dir, on })),
      hero: { x: 1.5, y: room.door + 0.5, face: 1, speed: 3.4, t: 0 }, dog: real ? null : { x: 3.5, y: 6.5, face: -1, speed: 1.9, t: 0, img: {} } };
    S.follow = true; if (room.free) { S.room = HomeGrid.build(room, S.walls); HomeGrid.nameZones(S.room, S.items); } if (S.room.zones || room.free) views(); else $('home-view').remove(); if (real && real.wake) wakeAt(real.wake); if (S.dog) S.dogs = [S.dog]; cur = S.dog; n.classList.toggle('real', !!real); layout(); if (real) sync(true); panel(); if (!real) { setDog(1); rethink(); } settleHero(); if (wide()) { if (S.w < 900 && !(real && real.view)) near(); viewBar(S.zoom === 1 ? 'all' : ''); } ready(S);
    cv.addEventListener('pointerdown', down); cv.addEventListener('wheel', wheel, { passive: false }); window.addEventListener('keydown', keydown, true); n.addEventListener('click', swallow, true); BIND.forEach(([k, f]) => window.addEventListener(k, f));
    $('home-exit').addEventListener('click', leave); $('home-zoom').addEventListener('click', () => { const big = wide(), z = S.zoom < 1.4 ? 1.5 : S.zoom < 1.9 ? 2 : big && S.zoom < 2.6 ? 2.8 : 1, H = S.held; zoomTo(z); if (z > 1) centerOn(...(H ? mid(H) : [S.hero.x, S.hero.y])); viewBar(); });
    document.body.classList.add('in-home'); World.setHold(true); S.raf = requestAnimationFrame(loop);
    return new Promise(r => { S.done = r; });
  }
  // 早上醒來：站在床邊，選看得最清楚的那一側（靠畫面前面的格子）
  function wakeAt(id) {
    const it = byId(id); if (!it || !it.on) return; const [mx, my] = mid(it), L = HomeGrid.spots(S.room, S.items, it).sort((a, b) => (b[0] + b[1]) - (a[0] + a[1]) || Math.abs(a[0] - mx) - Math.abs(b[0] - mx)); if (!L.length) return;
    S.hero.x = L[0][0] + 0.5; S.hero.y = L[0][1] + 0.5; turn(S.hero, S.hero.x - mx, S.hero.y - my);
  }
  function shut() {
    if (!S) return; const s = S; cancelAnimationFrame(s.raf); S = null; window.removeEventListener('keydown', keydown, true); BIND.forEach(([k, f]) => window.removeEventListener(k, f)); $('home').remove(); document.body.classList.remove('in-home'); World.setHold(false); s.done();
  }
  async function exit() { if (!S || S.leaving) return; S.leaving = true; await UI.fade(300, 120, 350, shut); }
  // 給 dev_tools/home_eat.js 用
  const sizeName = id => { const v = World.dogShoulder(id); return v < 47 ? '小型' : v < 56 ? '中型' : v < 72 ? '大型' : '超大型'; };
  const test = { draw, sizeName, look, zoomTo: (z, x, y) => { zoomTo(z); if (x !== undefined) centerOn(x, y); viewBar(); }, run: () => { if (S) { cancelAnimationFrame(S.raf); S.last = performance.now(); S.raf = requestAnimationFrame(loop); } }, eat: it => { cur = S.dog; return eatAt(it); }, dog: id => { cur = S.dog; showDog(id); const b = $('home-size'); if (b) b.textContent = `示範犬：${DOG_BY_ID[id].name}（${sizeName(id)}）`; }, force: (id, k) => { const a = S.dogs.find(d => d.id === id); a.wait = 0; a.play = k === 'toy'; rethink(a, k); }, step: (dt, n = 1) => { while (n--) {duoClock(dt); S.dogs.forEach(a => { cur = a; a.t += dt; a.moving = false; a.brain.next(dt); });} }, lane: a => lane(a, S.items.find(i => i.kind === 'toybox')), bite: it => bowlAt(it, BOWL.bite), mouth: (a = S.dog) => { const m = a.meal.m, H = World.dogActorHeight(a.id) * 1.45 * (((ART_MANIFEST.poseK || {})[a.id] || {}).eat || 1) * S.u, q = pt(a.x, a.y); return [q[0] + (m.mx - 0.5) * H * a.face, q[1] + (m.my - 0.96) * H]; } };
  const thumbOf = kind => { const im = artOf({ kind, dir: 0 }); return im && thumb(im); };
  return { open, load, thumbOf, abort: shut, test, get isOpen() { return !!S; },
    get fireLit() { return !!S && lit() && HomeGrid.placed(S.items).some(it=>it.kind==='fireplace'); }, get peek() { return S; }, screen: (x, y, z) => { const b = S.cv.getBoundingClientRect(), p = pt(x, y, z); return [p[0] + b.left, p[1] + b.top]; }, ART, WALL };
})();
