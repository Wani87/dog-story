const Patrol = {
  // 回傳掉落 { 背包key: 數量 }（當季山產或六種材料）；bonus.patrol 是小狗巡山加成，season 是季節 0~3
  run(bonus, season = 0) {
    let n = 1;
    if (Math.random() < PATROL.BASE_EXTRA_CHANCE) n++;
    if (Math.random() < (bonus.patrol || 0)) n++;
    const specialty = 1 + (bonus.grade || 0);
    const total = PATROL.LOOT.reduce((a, l) => a + l.w, 0);
    const got = {};
    for (let i = 0; i < n; i++) {
      let x = Math.random() * total, pick = PATROL.LOOT[0].id;
      for (const l of PATROL.LOOT) { x -= l.w; if (x <= 0) { pick = l.id; break; } }
      if (pick === 'forage') pick = Wild.seasonForage(season);
      else {
        const seasonal = (pick === 'wood') === (season === 0 || season === 1) ? PATROL.SEASON_MULT : 1;
        const w = PATROL.TIER_W.map((v, t) => v * (t > 0 ? specialty * seasonal : 1));
        let r = Math.random() * w.reduce((a, c) => a + c, 0), tier = 0;
        for (let t = 0; t < w.length; t++) { r -= w[t]; if (r <= 0) { tier = t; break; } }
        pick = pick + '_' + ['common', 'rare', 'legend'][tier];
      }
      const amt = pick === 'wood_common' ? 1 + Math.floor(Math.random() * 2) : 1;
      got[pick] = (got[pick] || 0) + amt;
    }
    return got;
  },
  name(k) { return k.startsWith('forage_') ? `[[${k}|${FORAGE[k.slice(7)].emoji}]] ${FORAGE[k.slice(7)].name}` : `[[${k}|${MATERIALS[k].icon}]] ` + MATERIALS[k].name + '（' + MATERIALS[k].rarity + '）'; }
};

// ---------- 巡山小冒險 ----------
// 第一段（山腳）＝上面的 Patrol.run，一定成功；第二段（深林）、第三段（山頂）各遇到一個事件，選一種做法。
// 成功：得到東西（FORAGE 的比例是當季山產，其餘照 PATROL.LOOT 抽）；失手：掉 1 件就回家，手上至少留 1 件。
// 畫面在 js/patrolui.js，這裡只有規則。
const TRIP = {
  BASE: [0.65, 0.45], CAP: [0.95, 0.90],       // 第二、三段的基本成功率與上限
  SAFE: { p: 0.15, n: 1 }, BOLD: { p: -0.10, n: 2, rare: 2.5 }, DOG: { p: 0.20, n: 1 },      // 穩、拚、小狗專長
  FORAGE: 0.6, PEAK_RARE: 1.5,                 // 山產比例；山頂稀有材料的比重倍數
  FOLLOW: 3, FOLLOW_DOG: 4,                    // 跟著腳印走：這趟遇到小狗的機率倍數（自己走／巡山犬帶路）
  STAR_SEED: [0.05, 0.10]                      // 第二、三段成功時，另外找到 1 顆星莓種子的機率（「拚」是兩倍）
};
// 每個事件用哪一種小動作（js/actgame.js）：[穩, 拚, 小狗]。上面的成功率現在是「把握」，決定小動作有多容易，成不成功看玩家的手
const TRIP_ACT = {
  fork: ['time', 'time', 'hold'], log: ['time', 'mash', 'time'], stream: ['time', 'time', 'time'], tracks: ['time'], cave: ['time', 'hold', 'hold'], fog: ['hold', 'time', 'hold'],
  soil: ['time', 'mash', 'mash'], rock: ['time', 'hold', 'time'], bamboo: ['time', 'mash', 'time'], hive: ['time', 'hold', 'hold'], leaves: ['mash', 'hold', 'mash'], ice: ['hold', 'time', 'time']
};
// 事件：season 沒寫＝全年；peak＝只在山頂。safe／bold／dog 各是 { t 按鈕, ok 成功, no 失手 }，{狗} 會換成小狗的名字。
// dog.need：stat＝隊伍裡這項能力最好的狗、trait＝有這個性格的狗、trust＝信賴度夠的狗、legend＝傳說犬
const TRIP_EVENTS = [
  { id: 'fork', title: '岔路', text: '山路在這裡分成兩條。左邊走過很多次，右邊的石頭閃著光。',
    safe: { t: '走熟悉的路', ok: '沿路都是認得的樹，順手撿了不少。', no: '熟到邊走邊發呆，袋子勾破了都不知道。' },
    bold: { t: '走會發光的那條', ok: '亮亮的真的是好東西！', no: '走近一看，是一灘水。你還踩了進去。' },
    dog: { need: { trait: 'keen' }, t: '讓{狗}看看哪條比較好', ok: '{狗}盯著右邊看了一會兒，頭也不回地往左走。牠是對的。', no: '{狗}選了有蝴蝶的那條。只有蝴蝶。' } },
  { id: 'log', title: '倒下的大樹', text: '一棵大樹橫在路中間，樹幹比你還高。',
    safe: { t: '繞過去', ok: '繞遠了一點，樹根旁邊剛好有收穫。', no: '繞著繞著，又繞回原來的地方。' },
    bold: { t: '從底下鑽過去', ok: '鑽到一半，手摸到了好東西。', no: '卡住了。小狗在另一頭搖著尾巴等你。' },
    dog: { need: { stat: 'patrol' }, t: '讓{狗}找缺口', ok: '{狗}叫了兩聲，樹枝後面真的有路。', no: '{狗}找到的缺口，只有{狗}過得去。' } },
  { id: 'stream', title: '溪水漲了', text: '昨晚大概下過雨，平常跨得過去的小溪變寬了。',
    safe: { t: '沿著溪走', ok: '水邊沖上來一些東西。', no: '走到一半沒路了，只好折回來。' },
    bold: { t: '踩石頭過溪', ok: '一、二、三，跳過去了！對岸很少有人來。', no: '第二顆石頭是滑的。你坐在溪裡，小狗以為要玩水。' },
    dog: { need: { stat: 'fish' }, t: '跟著{狗}過溪', ok: '{狗}很懂水，挑的石頭每一顆都穩。', no: '{狗}看到魚，忘了帶路。' } },
  { id: 'tracks', title: '新鮮的腳印', text: '泥地上有一串小小的腳印，還沒乾。', track: true,
    safe: { t: '先繼續採集', ok: '把附近找了一遍，收穫不錯。', no: '太在意腳印，腳下絆了一跤。' },
    bold: { t: '跟著腳印走', ok: '你放輕腳步，跟著腳印走了好一段。前面的草動了一下…' },
    dog: { need: { stat: 'patrol' }, t: '讓{狗}追蹤', ok: '{狗}鼻子貼著地，一路追了過去。前面傳來窸窸窣窣的聲音…' } },
  { id: 'cave', title: '山洞', text: '岩壁上有個洞，裡面黑黑的，吹出涼涼的風。',
    safe: { t: '在洞口找', ok: '洞口堆著風吹進來的東西，挑了好的帶走。', no: '一隻蝙蝠飛出來，你和小狗一起跑了。' },
    bold: { t: '走進去', ok: '越往裡面走，牆上越亮。', no: '回音把你自己嚇了一跳，東西掉了也不敢撿。' },
    dog: { need: { stat: 'patrol' }, t: '讓{狗}先進去探路', ok: '{狗}在裡面叫了一聲：可以進來！', no: '{狗}進去又出來，一臉什麼都沒看到。' } },
  { id: 'fog', title: '起霧了', text: '白白的霧從谷底升上來，一下子就看不清楚路。',
    safe: { t: '等霧散', ok: '坐著等了一會兒。霧散了，腳邊就有好東西。', no: '等太久，不小心睡著了。' },
    bold: { t: '憑感覺走', ok: '走對了！還走到一塊沒來過的空地。', no: '走了半天，前面的人影是一棵樹。' },
    dog: { need: { trust: 60 }, t: '讓{狗}帶你走', ok: '{狗}走幾步就回頭看你一眼，帶你走出了霧。', no: '{狗}帶你走了最近的路。回家的路。' } },
  { id: 'soil', title: '翻動過的泥土', text: '這裡的土鬆鬆的，好像有誰埋過東西。',
    safe: { t: '撿表面的', ok: '不用挖，露在外面的就很好了。', no: '撿起來一看，是別人家小狗埋的骨頭。放回去吧。' },
    bold: { t: '用力挖', ok: '越挖越深，值得！', no: '挖到一顆大石頭，手好痠。' },
    dog: { need: { trait: 'diligent' }, t: '換{狗}來挖', ok: '沙沙沙沙，{狗}挖得比你快三倍。', no: '{狗}挖得很開心，把你剛撿的也埋進去了。' } },
  { id: 'rock', title: '山頂的大岩石', text: '山頂有一塊很大的岩石，風從四面八方吹過來。', peak: true,
    safe: { t: '在旁邊找', ok: '岩石縫裡塞著不少東西。', no: '一陣風把袋子吹翻了。' },
    bold: { t: '爬上去', ok: '上面看得到整座莊園！還有一件好東西。', no: '爬到一半往下看了一眼。下來吧。' },
    dog: { need: { legend: true }, t: '跟著{狗}走', ok: '{狗}繞到岩石後面，那裡有一個只有牠知道的地方。', no: '{狗}停下來看著遠方。今天好像不是時候。' } },
  { id: 'bamboo', season: 0, title: '竹林', text: '風吹過竹林，沙沙地響。地上冒出幾個小尖尖。',
    safe: { t: '撿露出土的', ok: '輕輕一扳就起來了。', no: '看準了才拔，結果是一根竹枝。' },
    bold: { t: '往深處挖', ok: '挖出好大一支！', no: '用力過頭，整個人往後坐倒。' },
    dog: { need: { stat: 'farm' }, t: '讓{狗}聞出嫩筍', ok: '{狗}用鼻子點了點地上，就是這裡。', no: '{狗}聞著聞著打了個噴嚏。' } },
  { id: 'hive', season: 1, title: '蜂巢', text: '樹上掛著一個大蜂巢，蜜蜂忙進忙出，沒空理你。',
    safe: { t: '撿掉下來的', ok: '樹下掉了一小塊，香香甜甜。', no: '一隻蜜蜂停在你的鼻子上。你退後了十步。' },
    bold: { t: '伸手拿', ok: '動作夠輕，蜜蜂沒發現。', no: '被發現了！快跑！' },
    dog: { need: { stat: 'farm' }, t: '跟著{狗}輕輕靠近', ok: '{狗}走得好慢好慢，你也跟著好慢好慢。成功！', no: '{狗}搖了一下尾巴，打到樹。快跑！' } },
  { id: 'leaves', season: 2, title: '落葉堆', text: '一大堆落葉，軟綿綿的，看起來很好跳。',
    safe: { t: '慢慢翻', ok: '一層一層翻開，底下藏著秋天的東西。', no: '翻到最底下，還是落葉。' },
    bold: { t: '整個人跳進去', ok: '嘩！葉子飛起來，好東西也飛起來了。', no: '嘩！什麼都沒有，但是很好玩。頭髮上都是葉子。' },
    dog: { need: { stat: 'farm' }, t: '讓{狗}聞聞看', ok: '{狗}鑽進去，只露出尾巴。尾巴搖了，找到了！', no: '{狗}鑽進去就不想出來了。' } },
  { id: 'ice', season: 3, title: '結冰的坡', text: '前面的坡結了一層冰，亮得像鏡子。',
    safe: { t: '慢慢走', ok: '一步一步，走過去了。', no: '走得夠慢了，還是滑了一下。' },
    bold: { t: '溜下去', ok: '咻——！停下來的地方剛好有收穫。', no: '你滑了一跤。小狗以為是新遊戲，也跟著滑下來。' },
    dog: { need: { stat: 'fish' }, t: '跟著{狗}走', ok: '{狗}走慣了濕滑的石頭，這點冰難不倒牠。', no: '{狗}四隻腳往四個方向滑。' } }
];
const Trip = {
  dayKey: s => `${s.year}-${s.month}-${s.day}`,
  // 出發：第一段的收穫已經放進背包。got＝這趟拿到的東西，一件一格（失手時從裡面掉一件）
  start(s, bonus, season, skill = null) {
    const got = []; let g = Patrol.run(bonus, season);
    for (const k in g) { s.inventory[k] = (s.inventory[k] || 0) + g[k]; for (let i = 0; i < g[k]; i++) got.push(k); }
    s.flags.tripOpen = true;                  // 途中關掉遊戲時，讀檔會補扣這 1 小時
    return { got, first: g, bonus, skill, power: bonus.lead || 0, season, stage: 0, mult: 1, used: [], over: false };
  },
  // 下一段會遇到的事件；同一天遇過的先不再出現，全部遇過才重來
  nextEvent(s, t) {
    const day = Trip.dayKey(s); if (!s.trip || s.trip.day !== day || !Array.isArray(s.trip.seen)) s.trip = { day, seen: [] };
    const all = TRIP_EVENTS.filter(e => (e.season === undefined || e.season === t.season) && (!e.peak || t.stage === 1) && !t.used.includes(e.id) && (!e.track || Dogs.wildPool(s, 'patrol', t.season).length));
    let pool = all.filter(e => !s.trip.seen.includes(e.id)); if (!pool.length) { s.trip.seen = []; pool = all; }
    const w = e => e.track && Dogs.trailStep(s, 'patrol', t.season) >= 0 ? 4 : 1;      // 已經有線索時，更容易看到腳印
    const draw = choices => {
      let r = Math.random() * choices.reduce((a,e)=>a+w(e),0);
      return choices.find(e => (r -= w(e)) <= 0) || choices[0];
    };
    const ev = draw(pool);
    if (t.skill?.second && !t.stage && !t.used.length) {
      const other = (pool.length>1 ? pool : all).filter(e=>e!==ev);
      if (other.length) t.fork = draw(other);
    }
    t.used.push(ev.id); s.trip.seen.push(ev.id); return ev;
  },
  takeFork(s,t) {
    if (!t.fork || t.stage || t.over || t.used.length!==1) return null;
    const ev=t.fork;
    delete t.fork;
    // 只記下實際選擇的事件，保留原有的今日紀錄。
    s.trip.seen.pop();
    if (!s.trip.seen.includes(ev.id)) s.trip.seen.push(ev.id);
    t.used[0]=ev.id;
    return ev;
  },
  // 隊伍裡最適合這個事件的小狗；沒有就是 null
  dogFor(s, need) {
    const val = id => { const d = Dogs.owned(s, id), b = DOG_BY_ID[id].stats;
      return need.stat === 'fish' ? (b.fishBox || 0) + (b.fishRarity || 0) : need.stat ? b[need.stat] || 0 : need.trait ? +(d.trait === need.trait) : need.trust ? (d.trust >= need.trust ? d.trust : 0) : +!!DOG_BY_ID[id].legend; };
    return s.party.map(id => [id, val(id)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1]).map(x => x[0])[0] || null;
  },
  // 這個事件現在能選的做法：[{ key, t, p 成功率, n 件數, dog }]
  options(s, t, ev) {
    const i = t.stage, chance = o => Math.max(0.05, Math.min(TRIP.CAP[i], TRIP.BASE[i] + t.power + o.p)), id = Trip.dogFor(s, ev.dog.need), out = [];
    if (id) out.push(ev.track ? { key: 'dog', t: ev.dog.t, dog: id, follow: TRIP.FOLLOW_DOG } : { key: 'dog', t: ev.dog.t, dog: id, p: chance(TRIP.DOG), n: TRIP.DOG.n });
    out.push({ key: 'safe', t: ev.safe.t, p: chance(TRIP.SAFE), n: TRIP.SAFE.n });
    out.push(ev.track ? { key: 'bold', t: ev.bold.t, follow: TRIP.FOLLOW } : { key: 'bold', t: ev.bold.t, p: chance(TRIP.BOLD), n: TRIP.BOLD.n, rare: TRIP.BOLD.rare });
    const name = id ? DOG_BY_ID[id].name : ''; out.forEach(o => { if (!o.follow) o.act = TRIP_ACT[ev.id][['safe', 'bold', 'dog'].indexOf(o.key)] || 'time'; o.t = o.t.replace(/{狗}/g, name); }); return out;
  },
  // 找到一件東西的背包代號
  find(t, rare = 1) {
    if (Math.random() < TRIP.FORAGE) return Wild.seasonForage(t.season);
    let x = Math.random() * PATROL.LOOT.reduce((a, l) => a + l.w, 0), pick = PATROL.LOOT[0].id;
    for (const l of PATROL.LOOT) { x -= l.w; if (x <= 0) { pick = l.id; break; } }
    if (pick === 'forage') return Wild.seasonForage(t.season);
    const k = (1 + (t.bonus.grade || 0)) * ((pick === 'wood') === (t.season < 2) ? PATROL.SEASON_MULT : 1) * rare, w = PATROL.TIER_W.map((v, i) => v * (i ? k : 1));
    let r = Math.random() * w.reduce((a, c) => a + c, 0), tier = 0; for (; tier < 2; tier++) if ((r -= w[tier]) <= 0) break;
    return pick + '_' + ['common', 'rare', 'legend'][tier];
  },
  // 選了某個做法：直接改背包，回傳 { ok, text, items, lost }。win＝小動作的結果；沒給就依把握抽（平衡模擬用）
  resolve(s, t, ev, o, win = Math.random() < o.p) {
    const line = k => (ev[o.key][k] || '').replace(/{狗}/g, o.dog ? DOG_BY_ID[o.dog].name : '');
    if (o.follow) { t.mult = Math.max(t.mult, o.follow); t.stage++; t.over = t.stage >= 2; return { ok: true, follow: true, text: line('ok'), items: [] }; }
    if (win) {
      const items = []; for (let i = 0; i < o.n; i++) items.push(Trip.find(t, (o.rare || 1) * (t.stage === 1 ? TRIP.PEAK_RARE : 1)));
      if (Math.random() < Math.min(.25, TRIP.STAR_SEED[t.stage] * (o.key === 'bold' ? 2 : 1) + (t.stage ? t.bonus.star || 0 : 0))) items.push('seed_starberry');
      items.forEach(k => { s.inventory[k] = (s.inventory[k] || 0) + 1; t.got.push(k); });
      t.stage++; t.over = t.stage >= 2; return { ok: true, text: line('ok'), items };
    }
    let lost = null, caught = null, protectedItem=null;
    if (t.got.length > 1 && Math.random() >= (t.bonus.guard || 0)) {
      const i = Math.floor(Math.random() * t.got.length), item=t.got[i];
      if (t.skill && !t.skill.second && ['wood_common','ore_common'].includes(item)) caught=item;
      else {
        const reserve = t.skill?.pal && !t.skill.second && /^(wood|ore)_(rare|legend)$/.test(item)
          ? t.got.findIndex(k=>k==='wood_common'||k==='ore_common') : -1;
        if(reserve>=0) protectedItem=item;
        lost = t.got.splice(reserve>=0 ? reserve : i,1)[0];
        if (--s.inventory[lost] <= 0) delete s.inventory[lost];
      }
    }
    t.over = true; return { ok: false, text: line('no'), items: [], lost, caught, protectedItem };
  }
};
