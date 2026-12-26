// 升級住宅的畫面：看規格 → 試算搬家 → 預覽新家 → 再確認。扣款和搬家的規則在 home.js 的 plan()、upgrade()；這裡只負責顯示和選擇。
const MoveUI = (() => {
  const $ = id => document.getElementById(id), el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x !== undefined) Art.fill(n, String(x)); return n; }, num = v => v.toLocaleString();
  let done = null;
  function close(v = null) { if (!done) return; const d = done; done = null; window.removeEventListener('keydown', key, true); $('panel').classList.add('hidden'); d(v); }
  const key = e => { if (e.code === 'Escape' && $('choose').classList.contains('hidden')) { e.preventDefault(); e.stopImmediatePropagation(); close(); } };
  const btn = (t, fn, c = '', off = false) => { const b = el('button', c, t); b.type = 'button'; b.disabled = off; b.addEventListener('click', fn); return b; };
  // 俯視的格局圖：和房間同一個斜角，門在左上那面牆。list＝要畫上去的家具，near＝稍微挪動的編號
  function map(room, list, near = []) {
    const W = 560, hw = (W - 24) / (room.w + room.d), hh = hw * 0.5625, c = document.createElement('canvas'); c.width = W; c.height = Math.ceil((room.w + room.d) * hh + 24); c.className = 'mv-map'; const g = c.getContext('2d'), P = (x, y) => [12 + (x - y + room.d) * hw, 12 + (x + y) * hh];
    const box = (x, y, w, d, fill, line, lw = 1.5) => { g.beginPath(); [[x, y], [x + w, y], [x + w, y + d], [x, y + d]].forEach((q, i) => i ? g.lineTo(...P(...q)) : g.moveTo(...P(...q))); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } if (line) { g.strokeStyle = line; g.lineWidth = lw; g.stroke(); } };
    const text = (t, x, y, n, col = '#4a3420') => { g.font = `700 ${n}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.lineWidth = n * 0.3; g.strokeStyle = 'rgba(255,255,255,.9)'; const q = P(x, y); g.strokeText(t, ...q); g.fillStyle = col; g.fillText(t, ...q); };
    box(0, 0, room.w, room.d, '#f0dfbd'); const tint = { living: '#f3dcae', bedroom: '#f3d3d6', study: '#d3e4d8' }; (room.zones || []).forEach(z => box(z.x, z.y, z.w, z.d, tint[z.id]));
    g.strokeStyle = 'rgba(90,60,30,.18)'; g.lineWidth = 1; g.beginPath(); for (let i = 1; i < room.w; i++) { g.moveTo(...P(i, 0)); g.lineTo(...P(i, room.d)); } for (let i = 1; i < room.d; i++) { g.moveTo(...P(0, i)); g.lineTo(...P(room.w, i)); } g.stroke();
    (room.segs || []).forEach(([a, b, y0, y1]) => box(a, y0, b - a, y1 - y0, '#8a5a34')); (room.gates || []).forEach(t => box(t.cells[0][0], t.cells[0][1] + 0.36, t.cells.length, 0.28, '#e9c791'));
    [...list].filter(i => i.on).sort((a, b) => (HOME_ITEMS[b.kind].layer === 'rug') - (HOME_ITEMS[a.kind].layer === 'rug')).forEach(i => { const [w, d] = HomeGrid.size(i.kind, i.dir), rug = HOME_ITEMS[i.kind].layer === 'rug'; box(i.x + 0.08, i.y + 0.08, w - 0.16, d - 0.16, rug ? 'rgba(214,150,110,.45)' : near.includes(i.id) ? '#ffcf5c' : '#c98d55', '#5f3f22'); });
    box(0, 0, room.w, room.d, null, '#6b4a2c', 4); box(-0.12, room.door, 0.3, 1, '#4f8ad0'); text('門', 0.75, room.door + 0.5, 20, '#2b5f9e'); if (room.zones) room.zones.forEach(z => text(z.name, z.x + z.w / 2, z.y + z.d / 2, 24)); else text(room.free ? '全空，格局自己排' : '起居、睡眠共用', room.w / 2, room.d / 2, 22); return c;
  }
  // 搬家結果的說明，預覽和升級完成共用
  function moved(p, empty) { if (empty) { const n = p.back.length + p.kept.length; return ['裡面是全空的，牆壁和門洞由你自己放', n ? `${n} 件家具都放進倉庫，一件都不會少` : '目前沒有家具']; } const L = [`${p.stay.length} 件照原本的位置搬進去`]; if (p.near.length) L.push(`${p.near.length} 件碰到新的牆，挪到旁邊`); L.push(`${p.back.length} 件放不下，移回倉庫`); if (p.kept.length) L.push(`倉庫原有的 ${p.kept.length} 件不變`); return L; }
  function names(p, ids) { const n = {}; ids.forEach(id => { const k = p.items.find(i => i.id === id).kind; n[k] = (n[k] || 0) + 1; }); return Object.keys(n).map(k => `${HOME_ITEMS[k].name}${n[k] > 1 ? ' ×' + n[k] : ''}`).join('、'); }
  function draw(type) {
    const s = Game.s, a = Home.def(s), b = HOMES[type], ra = HOME_ROOMS[a.room], rb = HOME_ROOMS[b.room], q = Home.quote(s, type), p = Home.plan(s, type), box = el('div', 'v-box wide mv'), bed = s.home.beds || {}, lost = p.back.filter(id => bed[id]).length;
    box.appendChild(el('h2', '', '升級住宅')); const main = el('div', 'mv-main'), info = el('div', 'mv-info'); main.append(map(rb, p.items, p.near), info);
    const t = el('table', 'mv-table'); [['', a.name, b.name], ['格局', `${ra.w} × ${ra.d}`, `${rb.w} × ${rb.d}`], ['房間', ra.zones ? ra.zones.map(z => z.name).join('、') : '一間', rb.free ? '自己隔間' : rb.zones.map(z => z.name).join('、')], ['擺放家具', `${a.max} 件`, `${b.max} 件`], ['小狗入住', `${a.dogs} 隻`, `${b.dogs} 隻`]].forEach((r, i) => { const tr = el('tr'); r.forEach((x, j) => tr.appendChild(el(i && j ? 'td' : 'th', '', x))); t.appendChild(tr); }); info.appendChild(t);
    const money = el('div', 'mv-money'); [['補差額', q.price], ['目前金幣', q.gold], q.short ? ['還差', q.short] : ['升級後剩', q.left]].forEach(([k, v], i) => { const r = el('div', i === 2 ? q.short ? 'lack' : 'yes' : ''); r.append(el('span', '', k), el('b', '', `${num(v)} 金幣`)); money.appendChild(r); }); info.appendChild(money);
    const mv = el('div', 'mv-plan'); mv.appendChild(el('b', '', '搬家試算')); moved(p, b.empty).forEach(x => mv.appendChild(el('div', '', x))); if (p.back.length && !b.empty) mv.appendChild(el('small', '', `移回倉庫：${names(p, p.back)}`)); mv.appendChild(el('small', '', `家具、圖紙和材料都不會少。入住的小狗一起搬${lost ? `，${lost} 張睡墊回倉庫後要重新指定` : ''}。`)); info.appendChild(mv);
    const act = el('div', 'mv-act'); act.append(btn(q.short ? `金幣不足，還差 ${num(q.short)}` : `升級（${num(q.price)}）`, () => close('go'), 'main', q.short > 0), btn('走進去看看', () => close('look')), btn('先不要', () => close())); box.append(main, act); $('panel-body').replaceChildren(box);
  }
  // 打開；關掉時 resolve：'go' 要升級、'look' 看預覽、null 不要
  function open(type) { if (done) return Promise.resolve(null); return new Promise(r => { done = r; draw(type); $('panel').classList.remove('hidden'); window.addEventListener('keydown', key, true); }); }
  return { open, map, moved, abort: () => close(), get isOpen() { return !!done; } };
})();
