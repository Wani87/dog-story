// 美術檢查模式：網址加 ?review 才會啟動（例：index.html?review=waterfall&season=2&hour=20&ui=0）
// 給人或 AI 檢查畫面用：不用玩，直接跳到各場景，切四季、日夜。不會讀寫玩家的存檔。
// 其他參數：zoom=0.7~1.35（小＝拉近）、motion=waterfall|woods|sign|zoom（自動播放動態檢查）
// 確認有沒有真的畫出來：Review.status()，或看 document.body.dataset.reviewReady / reviewRendered / reviewError
// 程式呼叫：await Review.go('waterfall', { season: 2, hour: 20 })；清單：Review.spots
const Review = (() => {
  const q = new URLSearchParams(location.search), on = q.has('review');
  if (on) CONFIG.SAVE_KEY += '_review';         // 用獨立的存檔名稱，玩家的進度完全不受影響
  // id: [名稱, 地圖, x, z（相對地圖中心）, 要看的重點]
  const spots = {
    home: ['莊園・小屋', 'farm', 5, 9, '小屋、泥土路交會、草地、路燈'],
    field: ['莊園・農田', 'farm', -13, 5, '農田、圍籬、稻草人、長椅、草地'],
    doghouse: ['莊園・狗屋', 'farm', -3, 18, '狗屋、狗碗、南側樹林邊界'],
    fountain: ['莊園・許願噴泉', 'farm', 13, -4, '噴泉、花叢、小樹林'],
    gate: ['莊園・森林拱門', 'farm', 0, -27, '拱門、北側樹林邊界、路延伸進樹林'],
    waterfall: ['森林・瀑布與碼頭', 'forest', -2.4, -12.4, '瀑布水幕、岩石、岩壁、水潭、碼頭、小船'],
    stream: ['森林・溪流', 'forest', 9.5, 3, '河岸碎石、蘆葦、鳶尾花、溪水'],
    trail: ['森林・巡山步道', 'forest', -18, 2, '密林、樹種變化、步道路標、林地小物'],
    exit: ['森林・出口', 'forest', 0, 20, '回莊園路標、南側樹林邊界'],
    plaza: ['村莊・廣場', 'village', 3, 4, '石板廣場、噴泉、花圃、街道樹、公佈欄'],
    market: ['村莊・攤位街', 'village', -16, -3, '攤位、村民、花車、石板路'],
    houses: ['村莊・房屋', 'village', 3, -12.6, '房屋比例、屋前巷子、盆栽'],
    stage: ['村莊・比賽舞台', 'village', 17, 19, '舞台、雕像、伐木工小屋、外圍樹'],
    vexit: ['村莊・出口', 'village', -28, 22, '出口路標、樹林邊界']
  };
  const SN = ['春', '夏', '秋', '冬'], OFF = () => ({ farm: { x: 0, z: 0 }, forest: World.FOREST_OFF, village: World.VILLAGE_OFF });
  const st = { spot: 'home', season: 0, hour: 12, ui: true, labels: false };
  // 自動播放的動態檢查：[說明, 場景, 季節, 時間, 縮放, 走動路線（相對地圖中心）]
  const motions = {
    waterfall: ['瀑布捲動：看水幕循環處有沒有跳接、水花自不自然', 'waterfall', 0, 12, 1.25, []],
    woods: ['穿過樹林：看角色走到樹後面、樹變半透明的過程', 'trail', 0, 12, 0.85, [[-10, 6], [-2, 12], [0, 18], [-6, 9], [-18, 2]]],
    sign: ['夜間接近路標：看路燈光暈、路標明暗、地面紋理', 'home', 0, 20, 0.85, [[16, 9.6], [28, 9.8], [39, 11.4], [28, 9.8]]],
    zoom: ['拉近拉遠：看不同距離下地面紋理會不會太搶眼', 'field', 0, 12, 1, []]
  };
  let playing = 0;
  const V = (x, z) => new THREE.Vector3(x, 0, z);
  const here = () => { const f = OFF()[spots[st.spot][1]], p = World.actors.hero.root.position; return { x: +(p.x - f.x).toFixed(1), z: +(p.z - f.z).toFixed(1) }; };
  // 走到指定位置（相對地圖中心），走到了才結束；走不到的話 20 秒後放棄
  function walk(x, z) { const f = OFF()[spots[st.spot][1]]; return Promise.race([new Promise(r => World.heroGoToPos(V(f.x + x, f.z + z), r)), wait(20000)]).then(here); }
  function zoom(z) { World.setZoom(+z || 1); return World.zoom; }
  async function play(name) {
    const m = motions[name]; if (!m) return false;
    const id = ++playing; await go(m[1], { season: q.has('season') ? undefined : m[2], hour: q.has('hour') ? undefined : m[3], keep: true }); zoom(m[4]);
    document.body.dataset.reviewMotion = name;
    while (id === playing) {
      if (name === 'zoom') { for (let t = 0; t < 1 && id === playing; t += 0.02) { zoom(1.02 - 0.32 * Math.cos(t * Math.PI * 2)); await wait(120); } }
      else if (!m[5].length) await wait(500);
      else for (const [x, z] of m[5]) { if (id !== playing) break; await walk(x, z); }
    }
    return true;
  }
  // 真的讀畫面像素：colors 太少代表畫面是空白的
  function status() {
    const r = { ready: document.body.dataset.reviewReady === '1', webgl: false, rendered: false, colors: 0, error: document.body.dataset.reviewError || null };
    const cv = World.canvas; if (!cv) return r;
    const gl = cv.getContext('webgl2') || cv.getContext('webgl'); r.webgl = !!gl && !gl.isContextLost(); if (!r.webgl) return r;
    const ex = gl.getExtension('WEBGL_debug_renderer_info'); r.renderer = ex ? gl.getParameter(ex.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    World.step(0);                                            // 重畫一次，馬上讀
    const c = document.createElement('canvas'); c.width = 64; c.height = 40; const g = c.getContext('2d'); g.drawImage(cv, 0, 0, 64, 40);
    const d = g.getImageData(0, 0, 64, 40).data, S = new Set(); for (let i = 0; i < d.length; i += 4) S.add((d[i] >> 4) << 8 | (d[i + 1] >> 4) << 4 | d[i + 2] >> 4);
    r.colors = S.size; r.rendered = S.size > 20; r.size = cv.width + 'x' + cv.height;
    return Object.assign(r, { spot: st.spot, season: SN[st.season], hour: st.hour, zoom: World.zoom, hero: here() });
  }
  function fail(msg) {
    if (document.body.dataset.reviewError) return;
    document.body.dataset.reviewError = msg; document.body.dataset.reviewReady = '0'; document.title = 'REVIEW ERROR｜' + msg;
    const e = document.createElement('div'); e.id = 'review-error'; e.textContent = '畫面沒有渲染：' + msg + '。無頭 Chrome 請加上參數 --use-angle=swiftshader --enable-unsafe-swiftshader，或改用一般視窗開啟。'; document.body.appendChild(e);
  }
  if (on) window.addEventListener('DOMContentLoaded', () => {
    let ok = false; try { const c = document.createElement('canvas'); ok = !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { /* 視為不支援 */ }
    if (!ok) fail('這個瀏覽器沒有 WebGL');
    window.addEventListener('error', e => { if (document.body.dataset.reviewReady !== '1' && e.message) fail(e.message); });
  });
  const wait = ms => new Promise(r => setTimeout(r, ms));
  async function go(id, o = {}) {
    document.body.dataset.reviewReady = '0'; if (!o.keep) { playing++; delete document.body.dataset.reviewMotion; }
    if (spots[id]) st.spot = id;
    if (o.season !== undefined) st.season = Math.max(0, Math.min(3, +o.season || 0));
    if (o.hour !== undefined) st.hour = +o.hour || 12;
    if (o.labels !== undefined) st.labels = !!o.labels;
    if (o.zoom !== undefined) zoom(o.zoom);
    const [, area, x, z] = spots[st.spot];
    await Art.needSeason(st.season);
    if (area !== 'farm') { await Art.need(area); if (st.season === 3) await Art.needWinter(area); World.ensureArea(area); }
    World.enterArea(area); World.applySeason(st.season); World.setLabels(st.labels);
    World.syncDeco({ bench: 1, cabin: 1, lamp: 1, fountain: 1 });
    const f = OFF()[area], h = World.actors.hero; h.target = null; h.path = null; h.root.position.set(f.x + x, 0, f.z + z);
    if (World.blocked(f.x + x, f.z + z)) World.unstick();
    World.setTime(st.hour, true);
    for (let i = 0; i < 60; i++) World.step(0.1, true);      // 讓鏡頭立刻到位
    World.step(0.016); await wait(350);
    paint(); document.body.dataset.reviewReady = '1';
    { const s = status(); document.body.dataset.reviewRendered = s.rendered ? '1' : '0'; document.title = `REVIEW ${s.rendered ? 'READY' : 'BLANK'}｜${st.spot}｜${SN[st.season]}｜${st.hour}:00`; }
    return { spot: st.spot, name: spots[st.spot][0], season: SN[st.season], hour: st.hour, look: spots[st.spot][4] };
  }
  let bar;
  function paint() {
    if (!bar) return;
    bar.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.k === 'spot' ? b.dataset.v === st.spot : b.dataset.k === 'season' ? +b.dataset.v === st.season : b.dataset.k === 'hour' ? +b.dataset.v === st.hour : st.labels));
    bar.querySelector('#rv-look').textContent = `${spots[st.spot][0]}｜${SN[st.season]}｜${st.hour}:00｜檢查重點：${spots[st.spot][4]}`;
  }
  function start() {
    if (!on) return;
    Game.save = () => {};                       // 檢查模式不動玩家的存檔
    document.body.classList.add('review'); document.getElementById('start-overlay').classList.add('hidden');
    World.canMove = () => true;
    st.ui = q.get('ui') !== '0'; document.body.classList.toggle('review-clean', !st.ui);
    bar = document.createElement('div'); bar.id = 'review-bar';
    const row = (k, list) => `<div>${list.map(([v, t]) => `<button data-k="${k}" data-v="${v}">${t}</button>`).join('')}</div>`;
    bar.innerHTML = `<p id="rv-look"></p>` + row('spot', Object.keys(spots).map(id => [id, spots[id][0]])) +
      `<div>${SN.map((t, i) => `<button data-k="season" data-v="${i}">${t}</button>`).join('')}<button data-k="hour" data-v="12">白天</button><button data-k="hour" data-v="18">黃昏</button><button data-k="hour" data-v="20">夜晚</button><button data-k="labels" data-v="1">名稱標籤</button></div>` + `<div>${Object.keys(motions).map(k => `<button data-k="motion" data-v="${k}">▶ ${motions[k][0].split('：')[0]}</button>`).join('')}<button data-k="zoom" data-v="0.7">拉近</button><button data-k="zoom" data-v="1">標準</button><button data-k="zoom" data-v="1.35">拉遠</button></div>`;
    bar.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; const { k, v } = b.dataset; if (k === 'motion') play(v); else if (k === 'zoom') zoom(v); else if (k === 'spot') go(v); else if (k === 'labels') go(st.spot, { labels: !st.labels }); else go(st.spot, { [k]: +v }); });
    document.body.appendChild(bar);
    go(spots[q.get('review')] ? q.get('review') : 'home', { season: q.get('season') || 0, hour: q.get('hour') || 12, labels: q.get('labels') === '1', zoom: q.get('zoom') || undefined }).then(() => { if (q.get('motion')) play(q.get('motion')); });
  }
  return { on, spots, motions, go, play, walk, zoom, status, stop: () => { playing++; }, start, state: st };
})();
