// 👗 主角服裝：四季服裝一開始就有；特殊服裝用傳說魚兌換（消耗魚）或傳說小狗圖鑑數量開放。
// 美術：art_drop/outfit_<id>.png（4 格橫排：待機、走路、鋤地、釣魚）。還沒有圖的服裝會沿用舊的 hero 圖，功能照常運作。
// 存檔：s.wardrobe = { sel: 'auto' | 服裝id, owned: { 服裝id: true } }（只記兌換的；小狗數量開放的即時計算）。
const OUTFITS = [
  { id: 'spring', kind: 'season', season: 0, name: '春日花環裝', desc: '淺粉上衣配花環與小圍裙，和櫻花一起迎接新的一年。' },
  { id: 'summer', kind: 'season', season: 1, name: '夏日草帽裝', desc: '草帽、薄短袖與吊帶褲，田裡和溪邊都涼爽。' },
  { id: 'autumn', kind: 'season', season: 2, name: '楓葉秋收裝', desc: '楓紅色外套配針織帽，收成的季節最暖。' },
  { id:'tide', kind:'shrine', place:'pool', need:10, name:'流霞水蓮裝', desc:'古潭的粼光流過蓮色裙襬。' },
  { id:'cedar', kind:'shrine', place:'peak', need:40, name:'星莓古杉裝', desc:'杉葉披肩下，犬印仍留著暖意。' },
  { id: 'winter', kind: 'season', season: 3, name: '暖冬圍巾裝', desc: '厚外套、長圍巾和毛手套，雪天也不怕冷。' },
  // 傳說魚兌換：三套的魚種、數量都不同（數量與服裝名稱可在這裡直接調整）
  { id: 'koi_robe', kind: 'fish', name: '金鯉王袍', cost: { fish_goldking: 2 }, desc: '金色鯉王鱗片般閃耀的長袍。' },
  { id: 'star_cape', kind: 'fish', name: '星河斗篷', cost: { fish_stardragon: 3 }, desc: '披上就像把星河穿在身上。' },
  { id: 'dragon_koi', kind: 'fish', name: '龍鯉盛裝', cost: { fish_goldking: 3, fish_stardragon: 2 }, desc: '兩種傳說魚合力織成的最華麗禮服。' },
  // 塵紅玉（小狗刨土極低機率挖到，全遊戲只有一顆）兌換
  { id: 'inn_red', kind: 'gem', name: '紅塵客棧裝', cost: { gem_dustruby: 1 }, desc: '紅塵客棧的招牌服飾，彷彿沾著一點紅玉般的塵光。' },
  // 傳說小狗圖鑑累積數量（圖鑑總數與各套的開放門檻分開）
  { id: 'moon_guard', kind: 'dog', need: 2, name: '月影守護裝', desc: '和傳說小狗結下緣分的第一份禮物。' },
  { id: 'rainbow_walk', kind: 'dog', need: 5, name: '彩虹巡遊裝', desc: '五彩的披肩，走到哪裡都像在慶典。' },
  { id: 'legend_shepherd', kind: 'dog', need: 8, name: '傳說牧人裝', desc: '與八隻傳說小狗結緣的紀念正裝。' }
];
const OUTFIT_BY_ID = Object.fromEntries(OUTFITS.map(o => [o.id, o]));

const Outfits = (() => {
  const sheet = id => 'outfit_' + id;
  const ensure = s => { const w = s.wardrobe = s.wardrobe || {}; if (!w.sel) w.sel = 'auto'; if (!w.owned) w.owned = {}; return w; };
  const legendCount = s => DOGS.filter(d => d.legend && Dogs.owned(s, d.id)).length;
  const unlocked = (s, o) => (o.kind === 'shrine' && s.shrines?.[o.place] >= o.need) || o.kind === 'season' || ((o.kind === 'fish' || o.kind === 'gem') && !!ensure(s).owned[o.id]) || (o.kind === 'dog' && (legendCount(s) >= o.need || !!ensure(s).owned[o.id]));   // owned[id]：開發者模式可直接解鎖
  const ofSeason = s => OUTFITS.find(o => o.kind === 'season' && o.season === Game.seasonIndex(s));
  function current(s) {
    const w = ensure(s), pick = OUTFIT_BY_ID[w.sel];
    return pick && unlocked(s, pick) ? pick : ofSeason(s);
  }
  const canPay = (s, o) => Object.keys(o.cost).every(k => (s.inventory[k] || 0) >= o.cost[k]);
  // 兌換：扣魚、記下已擁有
  function redeem(s, id) {
    const o = OUTFIT_BY_ID[id], w = ensure(s); if (!o || (o.kind !== 'fish' && o.kind !== 'gem') || w.owned[id] || !canPay(s, o)) return false;
    for (const k in o.cost) { s.inventory[k] -= o.cost[k]; if (s.inventory[k] <= 0) delete s.inventory[k]; }
    w.owned[id] = true; return true;
  }
  const condText = o => o.kind === 'shrine' ? TITLE_DEFS.find(t=>t.id===o.place).hint : o.kind === 'gem' ? '兌換：塵紅玉 ×1（小狗刨土極低機率挖到）' : o.kind === 'fish' ? '兌換：' + Object.keys(o.cost).map(k => `${Village.itemInfo(k).name} ×${o.cost[k]}`).join('＋') : o.kind === 'dog' ? `傳說小狗圖鑑累積 ${o.need} 隻` : '四季服裝';
  // 把目前該穿的服裝換到主角身上；圖還沒載好就先用舊圖，載好再換
  let wanted = null;
  function apply() {
    const s = Game.s; if (!s || !World.actors || !World.actors.hero) return;
    const o = current(s); wanted = o;
    if (!Assets.get(sheet(o.id)) && Art.have(sheet(o.id))) Art.need('wd').then(ok => { if (ok && wanted === o) apply(); });
    World.setHeroSheet(Assets.get(sheet(o.id)) ? sheet(o.id) : 'hero');
  }

  // ---------- 衣櫃畫面 ----------
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  function preview(o) {
    const sh = Assets.get(sheet(o.id)) || Assets.get('hero'), c = el('canvas', 'wd-pic'); c.width = 72; c.height = 72;
    if (sh && sh.source) { const fw = sh.source.width / sh.frames; c.getContext('2d').drawImage(sh.source, 0, 0, fw, sh.source.height, 0, 0, 72, 72); }
    if (!Assets.get(sheet(o.id))) c.classList.add('wd-todo');      // 還沒有專屬圖
    return c;
  }
  function render() {
    const s = Game.s, w = ensure(s), cur = current(s), box = el('div', 'bag wardrobe');
    const top = el('div', 'bag-top'); top.append(el('h2', '', '衣櫃'));
    const x = el('button', 'bag-x', '✕'); x.setAttribute('aria-label', '關閉衣櫃'); x.onclick = close; top.appendChild(x); box.appendChild(top);
    const auto = el('label', 'wd-auto'), cb = el('input'); cb.type = 'checkbox'; cb.checked = w.sel === 'auto';
    cb.onchange = () => { w.sel = cb.checked ? 'auto' : cur.id; Game.save(); apply(); render(); };
    auto.append(cb, document.createTextNode(' 隨季節自動換上四季服裝')); box.appendChild(auto);
    const lc = legendCount(s); box.appendChild(el('p', 'wd-note', `傳說小狗圖鑑 ${lc} / ${DOGS.filter(d => d.legend).length}　傳說魚：金色鯉王 ${s.inventory.fish_goldking || 0}、星河龍魚 ${s.inventory.fish_stardragon || 0}`));
    const tt = Titles.worn(s); if (tt) box.appendChild(el('p', 'wd-note', '🏆 稱號：' + tt.name + '（在圖鑑的「稱號」頁更換）'));
    [['season', '四季服裝'], ['fish', '傳說魚兌換'], ['gem', '稀世寶石兌換'], ['dog', '傳說小狗開放'], ['shrine', '秘境供奉']].forEach(([kind, title]) => {
      box.appendChild(el('h4', '', title)); const grid = el('div', 'wd-grid');
      OUTFITS.filter(o => o.kind === kind).forEach(o => {
        const own = unlocked(s, o), row = el('div', 'wd-card' + (own ? '' : ' locked') + (cur.id === o.id ? ' on' : ''));
        row.append(preview(o), (() => { const t = el('div', 'wd-txt'); t.append(el('b', '', own || kind === 'season' ? o.name : '？？？？'), el('span', '', own ? o.desc : condText(o))); return t; })());
        const b = el('button', '', cur.id === o.id ? '穿著中' : own ? '穿上' : (kind === 'fish' || kind === 'gem') ? '兌換' : '未開放');
        b.disabled = cur.id === o.id || (!own && ((kind !== 'fish' && kind !== 'gem') || !canPay(s, o)));
      b.onclick = async () => {
        if (s !== Game.s || !box.isConnected || box.inert) return;
        if (!own) {
          box.inert = true;
          const ok = await Game.change(s, ['inventory','wardrobe'], state => {
            if (!redeem(state, o.id)) return false;
            state.wardrobe.sel = o.id; return true;
          });
          box.inert = false;
          if (s !== Game.s || !box.isConnected) return;
          if (ok) { apply(); UI.toast('👗 兌換了「'+o.name+'」'); }
          else UI.toast('兌換未保存，原有物品與服裝已保留。');
          render(); return;
        }
          w.sel = o.id; Game.save(); apply(); render();
        };
        row.appendChild(b); grid.appendChild(row);
      });
      box.appendChild(grid);
    });
    const sc = $('panel-box').scrollTop; $('panel-body').innerHTML = ''; $('panel-body').appendChild(box); $('panel').classList.remove('hidden'); $('panel-box').scrollTop = sc;
  }
  function close() { $('panel').classList.add('hidden'); $('panel-body').innerHTML = ''; }
  const isOpen = () => !$('panel').classList.contains('hidden') && !!document.querySelector('#panel-body .wardrobe');
  return { ensure, current, unlocked, redeem, apply, open: render, close, isOpen, legendCount, list: OUTFITS };
})();


// 丟球、拔河共用。每格 543×724，鞋底 y=699。依序為蓄力球心、放球、前拳、接球球心。
const PlayArt = (() => {
  const points = {
    spring:          [[88,211],[541,226],[422,366],[390,396]],
    summer:          [[104,226],[544,236],[434,342],[407,394]],
    autumn:          [[79,224],[524,231],[428,357],[401,397]],
    winter:          [[80,237],[536,222],[426,375],[406,383]],
    tide:            [[67,205],[534,230],[429,352],[414,402]],
    cedar:           [[99,218],[542,223],[435,353],[422,393]],
    koi_robe:        [[51,194],[549,232],[429,346],[406,392]],
    star_cape:       [[78,223],[543,233],[430,369],[408,393]],
    dragon_koi:      [[95,171],[552,238],[457,328],[402,409]],
    inn_red:         [[191,238],[542,249],[437,344],[423,406]],
    moon_guard:      [[98,206],[536,222],[449,332],[403,394]],
    rainbow_walk:    [[168,209],[522,246],[439,357],[416,388]],
    legend_shepherd: [[63,221],[542,228],[436,350],[413,389]]
  };
  async function load() {
    const id = Outfits.current(Game.s).id;
    const season = ['spring','summer','autumn','winter'][Game.seasonIndex()];
    async function image(key) {
      try {
        const src = await Art.pic(key);
        if (!src) return null;
        const im = new Image(); im.src = src; await im.decode(); return im;
      } catch { return null; }
    }
    const [source,bg] = await Promise.all([points[id] && image('outfit_'+id+'_play'), image('play_bg_'+season)]);
    const sheet = source && { source, frames:4, points:points[id], foot:699/724 };
    return { sheet, background(g, cam=0) {
      if (!bg) return;
      const x = -Math.round(cam*0.24)%768;
      g.drawImage(bg,x,0,768,340);
      if (x < -128) g.drawImage(bg,x+768,0,768,340);
    }};
  }
  return { load };
})();
