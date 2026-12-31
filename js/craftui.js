// 製作家具的畫面（在正式住宅裡打開）。配方、扣料、入庫的規則在 home.js；這裡只負責顯示和確認。
const CraftUI = (() => {
  const $ = id => document.getElementById(id), el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x !== undefined) Art.fill(n, String(x)); return n; };
  const from = k => MATERIALS[k] ? '巡山' : k.startsWith('crop_') ? '種田收成' : k.startsWith('forage_') ? '撿山產' : '';
  const tag = k => { const i = Village.itemInfo(k); return `[[${i.code}|${i.emoji}]]${i.name}`; };
  let done = null, wait = false;
  function close() { if (!done) return; const d = done; done = null; window.removeEventListener('keydown', key, true); $('panel').classList.add('hidden'); d(); }
  const key = e => { if (e.code === 'Escape' && !wait && $('choose').classList.contains('hidden')) { e.preventDefault(); e.stopImmediatePropagation(); close(); } };
  function card(kind) {
    const s = Game.s, f = HOME_ITEMS[kind], r = HOME_RECIPES[kind], can = Home.makeable(s, kind), n = s.home.items.filter(i => i.kind === kind).length, box = el('div', 'cf-item' + (can ? '' : ' no')); box.dataset.craft = kind;
    const u = HomeUI.thumbOf(kind), pic = el(u ? 'img' : 'i'); if (u) { pic.src = u; pic.alt = ''; } box.appendChild(pic);
    const mid = el('div', 'cf-mid'); mid.append(el('b', '', f.name), el('small', '', `占 ${f.w}×${f.d} 格　已有 ${n} 件`)); const need = el('div', 'cf-need');
    for (const k in r.items) { const have = Requests.available(s,k); need.appendChild(el('span', have >= r.items[k] ? 'yes' : 'lack', `${tag(k)} ${have}／${r.items[k]}`)); } mid.appendChild(need); box.appendChild(mid);
    const b = el('button', '', can ? '製作' : '材料不足'); b.type = 'button'; b.disabled = !can || wait; b.addEventListener('click', () => make(kind)); const side = el('div', 'cf-side'); side.append(b, el('small', '', can ? `可做 ${can} 件` : '')); box.appendChild(side); return box;
  }
  function draw() {
    const list = $('panel-body').querySelector('.cf-list'), top = list ? list.scrollTop : 0, box = el('div', 'v-box wide cf'); box.append(el('h2', '', '製作家具'), el('div', 'sub', '做好的家具直接放進倉庫，同一種可以做很多件。擺放、收回都不花材料。'));
    const L = el('div', 'cf-list'), K = Object.keys(HOME_RECIPES).filter(k => HOME_ITEMS[k] && Home.knows(Game.s, k)), where = {}; K.forEach(k => Object.keys(HOME_RECIPES[k].items).forEach(m => { if (Requests.available(Game.s,m) < HOME_RECIPES[k].items[m]) (where[from(m)] = where[from(m)] || new Set()).add(Village.itemInfo(m).name); }));
    if(Object.keys(Game.s.inventory).some(k=>Requests.stock(Game.s,k).held&&K.some(id=>HOME_RECIPES[id].items[k])))box.append(el('small','reserve-count','可用數量已扣除委託預留。'));
    if (Object.keys(where).length) box.append(el('div', 'sub cf-from', '還缺的材料：' + Object.keys(where).map(w => `${[...where[w]].join('、')}（${w}）`).join('，')));      // 去哪裡找
    K.forEach(k => L.appendChild(card(k))); box.appendChild(L); { const n = Home.plansFor().filter(k => !Home.knows(Game.s, k)).length; if (n) L.appendChild(el('div', 'sub', `還有 ${n} 種家具的圖紙，晚上到村莊找伐木工買`)); }
    const c = el('button', 'ok', '回到房間'); c.type = 'button'; c.addEventListener('click', close); box.appendChild(c); $('panel-body').replaceChildren(box); L.scrollTop = top;
  }
  // 按一次製作 → 確認 → 扣一份材料、多一件家具。確認視窗按完就關，連點不會多做
  async function make(kind) {
    if (wait || !done) return; wait = true; const me = done;
    try {
      const f = HOME_ITEMS[kind], r = HOME_RECIPES[kind], s = Game.s, go = await UI.choose(`製作 1 件${f.name}\n${Object.keys(r.items).map(k => `${tag(k)} ×${r.items[k]}（做完仍可用 ${Requests.available(s,k) - r.items[k]}）`).join('\n')}`, [{ label: '確定製作', value: true }]);
      if (!go || done !== me) return; const why = await Home.craft(kind); if (done !== me) return;
      if (why) { Sound.play('error'); UI.toast(`⚠️ ${why}`, 4200); } else { Sound.play('win'); UI.toast(`做好了！${f.name}放進倉庫了`, 2400); }
    } finally { wait = false; if (done === me) draw(); }
  }
  // 打開製作清單，關掉時 resolve
  function open() { if (done) return Promise.resolve(); return new Promise(r => { done = r; wait = false; draw(); $('panel').classList.remove('hidden'); window.addEventListener('keydown', key, true); }); }
  return { open, abort: close, get isOpen() { return !!done; } };
})();
