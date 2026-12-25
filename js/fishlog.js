// 釣魚圖鑑：每種魚釣過幾隻、大小紀錄與稱號（FishLog 是純資料，FishDexUI 是圖鑑分頁）
// 存在 s.fishLog = { 魚id: { n: 累計隻數, min, max, last } }，單位公分。隻數是「釣過」的總數，賣掉或餵掉不會減少
const FISH_SIZE = { carp_s: [8, 18], carp: [30, 75], trout: [20, 55], eel: [40, 100], koi: [35, 90], goldking: [90, 160],
  zacco: [7, 16], mandarin: [22, 60], sakura: [35, 70], ayu: [12, 28], firefly: [4, 10], maple: [25, 58], mooncat: [50, 120], smelt: [6, 14], snowchar: [30, 80], stardragon: [120, 220] };
const FISH_TITLES = [      // n：各稀有度需要的隻數 [普通, 稀有, 珍稀, 傳說]
  { n: [15, 15, 8, 3], name: '初級釣客' }, { n: [35, 35, 18, 7], name: '高級釣客' }, { n: [50, 50, 25, 10], name: '釣魚王' }
];
const FISH_LEGEND_TITLE = '魚類毀滅者';        // 每一種魚都拿到「釣魚王」
const FishLog = {
  rollSize(id) { const [a, b] = FISH_SIZE[id] || [10, 50], r = (Math.random() + Math.random() + Math.random()) / 3; return Math.round((a + (b - a) * r) * 10) / 10; },      // 中等大小最常見，特別小、特別大的少見
  get(s, id) { return (s.fishLog && s.fishLog[id]) || { n: 0 }; },
  need: (fish, t) => t.n[fish.rarity],
  level(fish, n) { return FISH_TITLES.filter(t => n >= this.need(fish, t)).length; },
  title(s, fish) { const l = this.level(fish, this.get(s, fish.id).n); return l ? fish.name + FISH_TITLES[l - 1].name : ''; },
  kings(s) { return FISH.filter(f => this.level(f, this.get(s, f.id).n) === FISH_TITLES.length).length; },
  legend(s) { return this.kings(s) === FISH.length; },
  // 記錄一次釣獲；回傳 { size, first, isMin, isMax, titles: [新拿到的稱號] }
  record(s, fish) {
    if (!s.fishLog) s.fishLog = {};
    const had = this.legend(s), o = s.fishLog[fish.id] || (s.fishLog[fish.id] = { n: 0 }), first = !o.n, size = this.rollSize(fish.id), lv = this.level(fish, o.n);
    const isMax = !first && size > o.max, isMin = !first && size < o.min;
    o.n++; o.last = size; o.max = first ? size : Math.max(o.max, size); o.min = first ? size : Math.min(o.min, size);
    const titles = this.level(fish, o.n) > lv ? [this.title(s, fish)] : [];
    if (!had && this.legend(s)) titles.push(FISH_LEGEND_TITLE);
    return { size, first, isMin, isMax, titles };
  }
};
const FishDexUI = (() => {
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) Art.fill(e, text); return e; };
  const cm = v => v.toFixed(1) + ' cm';
  // 把魚類分頁的內容放進圖鑑面板
  function render(box) {
    const s = Game.s, seen = FISH.filter(f => FishLog.get(s, f.id).n).length, legend = FishLog.legend(s);
    box.appendChild(el('h2', '', `🎣 釣魚圖鑑　${seen} / ${FISH.length}`));
    box.appendChild(el('div', 'fish-legend' + (legend ? ' on' : ''), legend ? `👑 傳奇稱號：${FISH_LEGEND_TITLE}` : `🔒 傳奇稱號「${FISH_LEGEND_TITLE}」：拿到所有魚種的釣魚王　${FishLog.kings(s)} / ${FISH.length}`));
    const grid = el('div', 'dex-grid');
    [...FISH].sort((a, b) => a.rarity - b.rarity).forEach(f => {
      const o = FishLog.get(s, f.id), R = RARITY[f.rarity], lv = FishLog.level(f, o.n), next = FISH_TITLES[lv], goal = next && FishLog.need(f, next), u = Art.icon('fish_' + f.id);
      const card = el('div', 'dex-card fish' + (o.n ? '' : ' locked') + (lv === FISH_TITLES.length ? ' legend' : ''));
      const im = u ? el('img', 'fish-pic') : el('span', 'fish-pic emo', f.emoji); if (u) { im.src = u; im.alt = ''; } if (!o.n) im.style.filter = 'brightness(0) opacity(.35)'; card.appendChild(im);
      const info = el('div', 'dex-info'); info.appendChild(el('b', '', o.n ? f.name : '？？？'));
      const rar = el('span', 'fish-rar', R.name); rar.style.background = R.color; info.firstChild.appendChild(rar); if (f.season !== undefined) info.firstChild.appendChild(el('span', 'fish-season', ['🌸 春', '☀️ 夏', '🍁 秋', '❄️ 冬'][f.season]));
      if (o.n) {
        const W = SWIM[f.swim]; if (W) info.appendChild(el('div', 'fish-swim', `游法：${W.name}${f.fight ? '（' + f.fight.map(k => SWIM[k].name).join('→') + '）' : ''}`)).title = W.tip;
        info.appendChild(el('div', 'sub', `釣過 ${o.n} 隻　最近一隻 ${cm(o.last)}`));
        const sz = el('div', 'fish-size'); [['最小', o.min], ['最大', o.max]].forEach(([t, v]) => { const c = el('span', t === '最大' ? 'max' : ''); c.append(el('i', '', t), el('b', '', cm(v))); sz.appendChild(c); }); info.appendChild(sz);
      } else info.appendChild(el('div', 'sub', '還沒釣到過'));
      if (lv) info.appendChild(el('div', 'fish-title lv' + lv, `🏆 ${FishLog.title(s, f)}`));
      if (next) {
        const bar = el('div', 'trust'), i = el('i'); i.style.width = Math.min(100, o.n / goal * 100) + '%'; bar.appendChild(i); info.appendChild(bar);
        info.appendChild(el('div', 'sub', o.n ? `再 ${goal - o.n} 隻：${f.name}${next.name}` : `釣到 ${goal} 隻可以獲得第一個稱號`));
      }
      card.appendChild(info); grid.appendChild(card);
    });
    box.appendChild(grid);
    box.appendChild(el('p', 'hint', `同一種魚累計釣到 ${FISH_TITLES.map(t => `${t.n[0]} 隻「${t.name}」`).join('、')}；珍稀魚是 ${FISH_TITLES.map(t => t.n[2]).join('、')} 隻，傳說魚是 ${FISH_TITLES.map(t => t.n[3]).join('、')} 隻。標有季節的魚只在那一季出現。賣掉或餵掉的魚也算數。每種魚的游法不同，釣到一次就會記下來。`));
  }
  return { render };
})();
