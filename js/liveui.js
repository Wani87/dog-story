// 小狗入住的管理畫面（在正式住宅裡打開）。名單和睡墊的規則、存檔在 home.js；這裡只負責顯示和選擇。
const LiveUI = (() => {
  const $ = id => document.getElementById(id), el = (t, c, x) => { const n = document.createElement(t); if (c) n.className = c; if (x !== undefined) Art.fill(n, String(x)); return n; };
  const TABS = [['all', '全部', () => true], ['party', '隨行', (d, s) => s.party.includes(d.id)], ['s0', '春', d => !DOG_BY_ID[d.id].legend && DOG_BY_ID[d.id].season === 0], ['s1', '夏', d => !DOG_BY_ID[d.id].legend && DOG_BY_ID[d.id].season === 1], ['s2', '秋', d => !DOG_BY_ID[d.id].legend && DOG_BY_ID[d.id].season === 2], ['s3', '冬', d => !DOG_BY_ID[d.id].legend && DOG_BY_ID[d.id].season === 3], ['legend', '傳說', d => DOG_BY_ID[d.id].legend]];
  let done = null, wait = false, tab = 'all';
  function close(v = null) { if (!done) return; const d = done; done = null; window.removeEventListener('keydown', key, true); $('panel').classList.add('hidden'); d(v); }
  const key = e => { if (e.code === 'Escape' && !wait && $('choose').classList.contains('hidden')) { e.preventDefault(); e.stopImmediatePropagation(); close(); } };
  const btn = (t, fn, c = '', off = false) => { const b = el('button', c, t); b.type = 'button'; b.disabled = off || wait; b.addEventListener('click', fn); return b; };
  async function save(ids, text) {
    if (wait || !done) return; wait = true; const me = done; try { const why = await Home.setLive(ids); if (done !== me) return; if (why) { Sound.play('error'); UI.toast(`⚠️ ${why}`, 4000); } else { Sound.play('sparkle'); UI.toast(text, 2200); } } finally { wait = false; if (done === me) draw(); }
  }
  // 選一隻入住；滿了就問要換掉誰
  async function pick(id) {
    if (wait || !done) return; const s = Game.s, live = Home.residents(s), name = DOG_BY_ID[id].name, max = Home.def(s).dogs; if (live.includes(id)) return;
    if (live.length < max) { await save([...live, id], `${name}住進來了`); return; } wait = true; const me = done, v = await UI.choose(`已經住了 ${max} 隻，要讓誰搬出去？\n換${name}住進來`, live.map(o => ({ label: `換掉${DOG_BY_ID[o].name}${Home.bedOf(s, o) ? '（牠的睡墊會空出來）' : ''}`, value: o }))); wait = false; if (done !== me) return;
    if (v) await save(live.map(o => o === v ? id : o), `${name}住進來了，${DOG_BY_ID[v].name}搬回莊園`);
  }
  // 三隻以上：一隻一列，才留得住下面的清單
  function row(id) {
    const s = Game.s, c = el('div', 'lv-row' + (id ? '' : ' empty')); if (!id) { c.append(el('span', '', '空位')); return c; } c.dataset.live = id;
    const o = Dogs.owned(s, id), bed = Home.bedOf(s, id), mats = s.home.items.filter(i => i.kind === 'mat' && i.on).length, name = DOG_BY_ID[id].name, mid = el('div', 'lv-mid'), a = btn(bed ? '換睡墊' : '指定睡墊', () => close(id), 'main', !mats), b = btn('搬出去', () => save(Home.residents(Game.s).filter(x => x !== id), `${name}搬回莊園了`));
    mid.append(el('b', '', `${Dogs.prefix(o)}${name}`), el('small', bed ? 'yes' : 'lack', bed ? '✔ 有自己的睡墊' : mats ? '還沒指定睡墊' : '還沒擺睡墊')); const act = el('div', 'lv-act'); act.append(a, b); c.append(DogUI.thumb(id, 96, 0, o.shiny), mid, act); return c;
  }
  function slot(id) {
    const s = Game.s; if (!id) { const c = el('div', 'lv-slot empty'); c.append(el('span', '', '空位'), el('small', '', s.dogs.length ? '在清單點一隻小狗' : '還沒有小狗')); return c; }
    const o = Dogs.owned(s, id), bed = Home.bedOf(s, id), mats = s.home.items.filter(i => i.kind === 'mat' && i.on).length, c = el('div', 'lv-slot'); c.dataset.live = id; const mid = el('div', 'lv-mid');
    mid.append(el('b', '', `${Dogs.prefix(o)}${DOG_BY_ID[id].name}`), el('small', '', `${TRAITS[o.trait] ? TRAITS[o.trait].name + '　' : ''}信賴 ${o.trust || 0}${s.party.includes(id) ? '　隨行中' : ''}`), el('small', bed ? 'yes' : 'lack', bed ? '✔ 有自己的睡墊' : mats ? '還沒有自己的睡墊' : '房間裡還沒擺睡墊'));
    const act = el('div', 'lv-act'); act.append(btn(bed ? '換睡墊' : '指定睡墊', () => close(id), 'main', !mats), btn('搬出去', () => save(Home.residents(Game.s).filter(x => x !== id), `${DOG_BY_ID[id].name}搬回莊園了`))); mid.appendChild(act); c.append(DogUI.thumb(id, 128, 0, o.shiny), mid); return c;
  }
  function draw() {
    const old = $('panel-body').querySelector('.lv-grid'), top = old ? old.scrollTop : 0, s = Game.s, live = Home.residents(s), max = Home.def(s).dogs, box = el('div', 'v-box wide lv' + (max > 2 ? ' lv4' : '')), out = $('home-live'); if (out) out.textContent = `小狗入住 ${live.length}／${max}`;      // 後面房間的按鈕一起更新
    box.appendChild(el('h2', '', `小狗入住　${live.length}／${max}`));
    const many = max > 2, slots = el('div', 'lv-slots' + (many ? ' many' : '')); for (let i = 0; i < max; i++) slots.appendChild((many ? row : slot)(live[i])); box.appendChild(slots); const list = el('div', 'lv-list');
    if (!s.dogs.length) list.appendChild(el('div', 'sub', '還沒有小狗。去務農、釣魚，遇見第一隻小狗之後就能接牠回家。'));
    else {
      const tabs = el('div', 'lv-tabs'); TABS.forEach(([k, t, f]) => { const n = s.dogs.filter(d => f(d, s)).length; if (!n && k !== 'all') return; const b = btn(`${t} ${n}`, () => { tab = k; draw(); $('panel-body').querySelector('.lv-grid').scrollTop = 0; }, k === tab ? 'on' : ''); b.dataset.tab = k; tabs.appendChild(b); }); list.appendChild(tabs);
      const f = (TABS.find(x => x[0] === tab) || TABS[0])[2], grid = el('div', 'lv-grid'); s.dogs.filter(d => f(d, s)).sort((a, b) => live.includes(b.id) - live.includes(a.id) || s.party.includes(b.id) - s.party.includes(a.id) || (b.trust || 0) - (a.trust || 0)).forEach(d => {
        const on = live.includes(d.id), b = btn('', () => pick(d.id), on ? 'on' : '', on); b.dataset.dog = d.id; b.append(DogUI.thumb(d.id, 96, 0, d.shiny), el('span', '', `${Dogs.prefix(d)}${DOG_BY_ID[d.id].name}`), el('small', '', on ? '已入住' : s.party.includes(d.id) ? '隨行中' : `信賴 ${d.trust || 0}`)); grid.appendChild(b);
      }); list.appendChild(grid); requestAnimationFrame(() => { grid.scrollTop = top; });
    }
    box.append(list, btn('回到房間', () => close(), 'ok')); $('panel-body').replaceChildren(box);
  }
  // 打開；關掉時 resolve。回傳小狗 id＝要去房間裡替牠挑睡墊，null＝沒事
  function open() { if (done) return Promise.resolve(null); return new Promise(r => { done = r; wait = false; tab = 'all'; draw(); $('panel').classList.remove('hidden'); window.addEventListener('keydown', key, true); }); }
  return { open, abort: () => close(), get isOpen() { return !!done; } };
})();
