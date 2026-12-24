// 佈局覆蓋：讀取「地圖編輯器」匯出的 JSON（格式 farm-layout v1），覆蓋預設的位置與碰撞體。
// 來源（後者優先）：js/layout_data.js 的 LAYOUT_DATA（由 tools/apply_layout.py 寫入）→ 瀏覽器 localStorage 'farm_layout_v1'（遊戲內 🗺️ 按鈕貼上，方便先試玩）。
// 座標：farm＝世界座標；forest、village＝相對該地圖中心（和 VILLAGE_LAYOUT 一樣，x 向東、z 向南）。
// 必須在 world.js 之前載入（會直接改 CONFIG.LAYOUT / VILLAGE_LAYOUT / NPCS[].place）。
const Layout = (() => {
  const LS_KEY = 'farm_layout_v1';
  let data = (typeof LAYOUT_DATA !== 'undefined' && LAYOUT_DATA) || null, source = data ? 'file' : 'none';
  try { const s = localStorage.getItem(LS_KEY); if (s) { const d = JSON.parse(s); if (d && d.format === 'farm-layout') { data = d; source = 'local'; } } } catch (e) { /* 沙盒不能用 localStorage 就略過 */ }
  if (data && data.format !== 'farm-layout') data = null;

  // 2026-12-22 地圖放大：舊編輯器匯出的檔案（沒有 mapVersion: 2）自動把位置換算到新地圖
  if (data && data.mapVersion !== 2) {
    data = JSON.parse(JSON.stringify(data));
    for (const m in data.maps || {}) (data.maps[m].objects || []).forEach(o => { if (typeof o.x === 'number') { o.x *= 1.5; o.z = o.z * 1.5 - (m === 'forest' ? 5.5 : 0); } });
    data.mapVersion = 2;
  }
  const idx = { farm: {}, forest: {}, village: {} };      // map -> id -> object
  const lists = { farm: [], forest: [], village: [] };
  if (data) for (const m in idx) ((data.maps && data.maps[m] && data.maps[m].objects) || []).forEach(o => { if (o && o.id) { idx[m][o.id] = o; lists[m].push(o); } });
  const get = (m, id) => idx[m][id] || null;
  const num = v => typeof v === 'number' && isFinite(v);

  // 物件位置：有覆蓋就用，沒有用預設
  function pos(m, id, dx, dz) { const o = get(m, id); return o && num(o.x) && num(o.z) ? { x: o.x, z: o.z } : { x: dx, z: dz }; }
  // 碰撞體：回傳 {kind:'rect'|'circle'|'none', x,z, hx,hz | r}（世界座標用 ox/oz 加上地圖偏移）；沒有覆蓋回傳 null（呼叫端用預設）
  // 旋轉：o.rot＝順時針角度（螢幕上看，度）。碰撞體的偏移與矩形都跟著物件轉；美術是立牌轉不了，改用鏡像（見 mirror）。
  const rotRad = o => ((o && num(o.rot) ? o.rot : 0) * Math.PI) / 180;
  function col(m, id, ox = 0, oz = 0) {
    const o = get(m, id), c = o && o.collider; if (!c) return null;
    if (c.shape === 'none') return { kind: 'none' };
    const a = rotRad(o), ca = Math.cos(a), sa = Math.sin(a), dx = c.dx || 0, dz = c.dz || 0;
    const x = ox + o.x + dx * ca - dz * sa, z = oz + o.z + dx * sa + dz * ca;
    if (c.shape === 'circle') return { kind: 'circle', x, z, r: c.r };
    if (c.shape === 'rect') {
      const q = Math.round(a / (Math.PI / 2));
      if (Math.abs(a - q * Math.PI / 2) < 1e-3) { const sw = (q % 2 + 2) % 2 === 1; return { kind: 'rect', x, z, hx: sw ? c.hz : c.hx, hz: sw ? c.hx : c.hz }; }   // 90° 倍數：直接交換寬深，不用斜矩形
      return { kind: 'rect', x, z, hx: c.hx, hz: c.hz, rot: a };
    }
    return null;
  }
  // 美術要不要左右鏡像：flip 與「90°/270° 朝向」互斥相加（立牌只有正面圖，90° 轉向用鏡像圖代替）
  function mirror(m, id) { const o = get(m, id); if (!o) return false; const q = ((Math.round((o.rot || 0) / 90) % 4) + 4) % 4; return !!o.flip !== (q % 2 === 1); }
  // 額外／自訂物件（tree、rock、log、block）。treesExplicit：這張地圖的樹由 JSON 指定（不再隨機生成）
  const extras = m => lists[m].filter(o => ['tree', 'rock', 'log', 'block', 'decor'].includes(o.type));
  // 擺設（type: decor，art＝美術代號、w＝寬）。decorExplicit：村莊的擺設完全以佈局檔為準
  const decorExplicit = m => !!(data && data.maps && data.maps[m] && data.maps[m].decorExplicit);
  const treesExplicit = m => !!(data && data.maps && data.maps[m] && data.maps[m].treesExplicit);

  // ---- 套用到資料表（world.js 載入前）----
  function applyData() {
    if (!data) return;
    const L = CONFIG.LAYOUT, VL = VILLAGE_LAYOUT;
    const set = (target, id, kx = 'x', kz = 'z') => { const o = get('farm', id); if (o && num(o.x) && num(o.z)) { target[kx] = o.x; target[kz] = o.z; } };
    set(L.home, 'hero_spawn'); set(L.house, 'house'); set(L.doghouse, 'doghouse'); set(L.gate, 'gate'); set(L.sign, 'sign'); set(L.farm, 'field');
    // 村莊
    VL.lots.forEach(l => { const o = get('village', l.id); if (o && num(o.x) && num(o.z)) { l.x = o.x; l.z = o.z; } });
    for (const id in VL.places) { const o = get('village', 'stall_' + id); if (o && num(o.x) && num(o.z)) { VL.places[id][0] = o.x; VL.places[id][1] = o.z; } }
    ['plaza', 'stage', 'exit'].forEach(id => { const o = get('village', id); if (o && num(o.x) && num(o.z)) { VL[id].x = o.x; VL[id].z = o.z; } });
    for (const id in VL.places) if (NPCS[id]) NPCS[id].place = VL.places[id];
  }
  applyData();

  // ---- 遊戲內 🗺️ 面板：貼上 JSON 試玩 ----
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) Art.fill(e, text); return e; };
  function openPanel() {
    const $ = id => document.getElementById(id);
    const box = el('div', 'v-box wide');
    box.appendChild(el('h2', '', '🗺️ 地圖佈局'));
    box.appendChild(el('div', 'sub', source === 'none' ? '目前使用預設佈局。' : source === 'file' ? '目前使用 js/layout_data.js 的佈局檔。' : '目前使用你貼上的佈局（存在這個瀏覽器）。'));
    box.appendChild(el('h4', '', '貼上編輯器匯出的 JSON，試玩看看'));
    const inp = el('textarea', 'code'); inp.rows = 6; inp.placeholder = '{"format":"farm-layout",...}'; box.appendChild(inp);
    const msg = el('div', 'sub', '');
    const ok = el('button', 'cp', '✔ 套用並重新載入');
    ok.onclick = () => {
      try {
        const d = JSON.parse(inp.value);
        if (!d || d.format !== 'farm-layout' || !d.maps) throw new Error('格式不對（要有 format: "farm-layout"）');
        localStorage.setItem(LS_KEY, JSON.stringify(d)); location.reload();
      } catch (e) { msg.textContent = '無法套用：' + e.message; }
    };
    const clr = el('button', 'cp', '↩ 還原預設佈局');
    clr.onclick = () => { try { localStorage.removeItem(LS_KEY); } catch (e) { } location.reload(); };
    box.appendChild(ok); box.appendChild(clr); box.appendChild(msg);
    const c = el('button', 'ok', '關閉'); c.onclick = () => $('panel').classList.add('hidden'); box.appendChild(c);
    $('panel-body').innerHTML = ''; $('panel-body').appendChild(box); $('panel').classList.remove('hidden');
  }
  return { get, pos, col, mirror, extras, treesExplicit, decorExplicit, openPanel, source, get data() { return data; } };
})();
