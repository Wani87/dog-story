// 務農邏輯（純資料，不碰畫面，方便測試）
// 本領只改工作流程，不參與 Dogs.partyStats 或大賽計分。
const WorkSkill = {
  jobs: {
    farm: {label:'田間', names:['細心巡田','看苗'], key:'fieldSkill', second:'scout',
      hints:['優先抓蟲，再顧能提早成熟的作物。','比較務農一次與不務農的收成預估。']},
    fish: {label:'釣魚', names:['穩住','聽水'], key:'workSkill', second:'listen',
      hints:['每竿首次流失進度時保護 0.6 秒，魚和時間照常走。','每竿提示一次轉向。若魚隨機游動，則提示當下方向。']},
    patrol: {label:'巡山', names:['接住','認路'], key:'workSkill', second:'route',
      hints:['完整巡山失手時，救回原本會掉的普通木材或礦石。','完整巡山可預覽深林事件，改走一次岔路。']}
  },
  restore(s) {
    const prefs = {};
    for (const job of Object.keys(this.jobs)) {
      const id = s.workPrefs?.[job];
      if (typeof id==='string' && Dogs.owned(s,id) && DOG_BY_ID[id].trigger===job) prefs[job]=id;
    }
    if (Object.keys(prefs).length) s.workPrefs=prefs; else delete s.workPrefs;
    for (const d of s.dogs) {
      const spec = this.jobs[DOG_BY_ID[d.id].trigger];
      for (const k of ['fieldSkill','workSkill']) if (k!==spec.key || d[k]!==spec.second) delete d[k];
    }
  },
  info(s,id) {
    const dog = Dogs.owned(s,id);
    if (!dog || !DOG_BY_ID[id]) return null;
    const job = DOG_BY_ID[id].trigger, spec = this.jobs[job];
    const {stage} = Dogs.growth(dog);
    const active = stage >= 1 && s.party.includes(id);
    const second = stage >= 2 && dog[spec.key] === spec.second;
    const pal = active && stage>=3 && Pals.partner(s,dog);
    return {dog,job,spec,stage,active,second,scout:job==='farm' && second,pal,name:spec.names[+second]};
  },
  pick(s,job) {
    const choices = (s.party || []).filter(id=>DOG_BY_ID[id]?.trigger===job).map(id=>this.info(s,id)).filter(x=>x?.active);
    return choices.find(x=>x.dog.id===s.workPrefs?.[job]) || choices.find(x=>x.pal) || choices[0] || null;
  },
  toggle(s,id) {
    const x=this.info(s,id);
    if (!x || x.stage<2) return false;
    if (x.second) delete x.dog[x.spec.key]; else x.dog[x.spec.key]=x.spec.second;
    return true;
  },
  prefer(s,id) {
    const x=this.info(s,id);
    if (!x || x.stage<1) return;
    const prefs=s.workPrefs ||= {};
    if (prefs[x.job]===id) delete prefs[x.job]; else prefs[x.job]=id;
  }
};
const FieldSkill = {
  id: 'shiba_sakura',
  restore(d) {
    const m = d.fieldPair;
    if (!m || typeof m.with !== 'string' || !Object.hasOwn(DOG_BY_ID,m.with) || m.with === d.id ||
        !Array.isArray(m.day) || m.day.length !== 3 || !m.day.every(n => Number.isSafeInteger(n) && n > 0)) delete d.fieldPair;
  },
  info(s) {
    return WorkSkill.pick(s,'farm') || WorkSkill.info(s,this.id);
  },
  toggle(s) {
    return WorkSkill.toggle(s,this.info(s)?.dog.id);
  },
  note(s, skill) {
    Pals.cooperate(s,skill);
    if (!skill?.pal) return;
    for (const [id, other] of [[skill.dog.id, skill.pal], [skill.pal, skill.dog.id]]) {
      const d = Dogs.owned(s, id);
      if (d && !d.fieldPair) d.fieldPair = { with: other, day: [s.year, s.month, s.day] };
    }
  },
  // 只更動副本，明早沿用當前值日配置，不抽蟲害和促長，不預先收割。
  predict(s, list, second) {
    const copy = { ...s, farm: s.farm.map(t => ({ ...t })) };
    Farming.tend(copy, list);
    Farming.nightly(copy, true);
    const first = Farming.sown(s).filter(i => copy.farm[i].state === 'ready');
    if (!second) return { first };
    Farming.help(copy, true);
    const remaining = Farming.sown(copy);
    Farming.nightly(copy, true);
    return { first, second: remaining.filter(i => copy.farm[i].state === 'ready') };
  },
  priority(s, i) {
    const t = s.farm[i];
    if (t.bug) return 0;
    const boost = Farming.boost(s, i), factor = TOOLS.hoe.growth[s.tools.hoe - 1];
    const ripe = growth => t.growth + (t.rich || 0) + (growth + boost) * factor >= Farming.need(t.crop);
    return !CROPS[t.crop].hardy && !ripe(FARM.NORMAL_GROWTH) && ripe(FARM.FARMED_GROWTH) ? 1 : 2;
  },
  preview(s, skill) {
    const list = Farming.tendTargets(s, TOOLS.hoe.cap[s.tools.hoe - 1], skill);
    if (!skill.scout) {
      const rest = Farming.sown(s).filter(i => Farming.needsCare(s.farm[i]) && !list.includes(i));
      const urgent = skill.pal ? rest.sort((a,b) => this.priority(s,a) - this.priority(s,b))[0] : undefined;
      return { list, urgent, marks: Number.isInteger(urgent) ? [urgent] : [] };
    }
    const before = this.predict(s, [], skill.pal), after = this.predict(s, list, skill.pal);
    return { list, before, after, marks: after.first.filter(i => !before.first.includes(i)) };
  }
};

const Farming = {
  indices(s, st) { return s.farm.map((t, i) => t.state === st ? i : -1).filter(i => i >= 0); },
  empty(s) { return this.indices(s, 'empty'); },
  sown(s) { return this.indices(s, 'sown'); },
  ready(s) { return this.indices(s, 'ready'); },
  inSeason: (s, c) => CROPS[c].season === undefined || CROPS[c].season === Wild.season(s),
  // 現在種得下去的種子（背包裡有、而且是當季或全年的）
  seeds(s) { return Object.keys(CROPS).filter(c => (s.inventory['seed_' + c] || 0) > 0 && this.inSeason(s, c)); },
  // 不是當季、先留著的種子
  supply(s) {
    const empty=this.empty(s).length;
    const stock=this.seeds(s).reduce((n,c)=>n+(c==='starberry'?0:s.inventory['seed_'+c]),0);
    const gap=Math.max(0,empty-stock);
    return {empty,stock,gap,text:`空田 ${empty} 塊 · 可播 ${stock} 顆 · 還差 ${gap} 顆`};
  },
  idleSeeds(s) { return Object.keys(CROPS).filter(c => (s.inventory['seed_' + c] || 0) > 0 && !this.inSeason(s, c)); },

  // 在第 i 塊種一顆；種不了（不是空地、沒種子、不是當季）回傳 false
  plant(s, i, crop, bonus = Dogs.partyStats(s), note) {
    if (!s.farm[i] || s.farm[i].state !== 'empty' || (s.inventory['seed_' + crop] || 0) <= 0 || !this.inSeason(s, crop)) return false;
    if (note) note(crop,0); else if(typeof Meadow!=='undefined')Meadow.count(s,crop,0);
    s.inventory['seed_' + crop]--;
    if (SHOP.seeds[crop] && Math.random() < bonus.saveSeed) s.inventory['seed_' + crop]++;
    const rich = s.farm[i].rich;
    s.farm[i] = { state: 'sown', crop, growth: 0, bug: false, farmed: false };
    if (rich && !CROPS[crop].enrich) s.farm[i].rich = rich;           // 豌豆留下的肥田：第一晚用掉，連種豌豆沒有加成
    if (CROPS[crop].save > (s.version || 1)) s.version = CROPS[crop].save;
    return true;
  },
  // 播種：把空地種滿（受種子數量限制），回傳種了幾塊
  sow(s, crop, bonus = Dogs.partyStats(s)) { return this.empty(s).filter(i => this.plant(s, i, crop, bonus)).length; },
  // 旁邊（上下左右）的田：[塊的編號]
  beside(s, i) {
    const P = FIELD.plots(FIELD.level(s.farm.length)); if (!P[i]) return [];
    const [c, r] = P[i]; return P.slice(0, s.farm.length).map((p, k) => Math.abs(p[0] - c) + Math.abs(p[1] - r) === 1 ? k : -1).filter(k => k >= 0);
  },
  // 旁邊的向日葵讓這塊每晚多長幾點（不累加；向日葵自己不受影響）
  boost(s, i) {
    if (CROPS[s.farm[i].crop].boost) return 0;
    return Math.max(0, ...this.beside(s, i).map(k => { const t = s.farm[k]; return t.state !== 'empty' && CROPS[t.crop] && CROPS[t.crop].boost || 0; }));
  },
  needsCare(t) { return t.state === 'sown' && !t.farmed && (!CROPS[t.crop]?.hardy || !!t.bug); },
  remaining(s) { return s.farm.filter(t => this.needsCare(t)).length; },
  // 務農（耕田→澆水→捉蟲）：清除蟲害並標記今天已照顧
  // 本次務農實際處理的田：受農具等級限制，優先處理還沒照顧過的
  tendTargets(s, cap, skill = FieldSkill.info(s)) {
    const all = this.sown(s);
    const todo = all.filter(i => !s.farm[i].farmed).sort((a, b) => !!CROPS[s.farm[a].crop].hardy - !!CROPS[s.farm[b].crop].hardy);      // 冬甘藍不照顧也沒關係，排最後
    if (skill?.active && !skill.scout && todo.length > cap) {
      todo.sort((a,b) => FieldSkill.priority(s,a) - FieldSkill.priority(s,b));
    }
    return todo.concat(all.filter(i => s.farm[i].farmed)).slice(0, cap);
  },
  tend(s, list) {
    list.forEach(i => { s.farm[i].bug = false; s.farm[i].farmed = true; });
    return list.length;
  },
  // 值日小狗的早晨：各自照顧幾塊田（澆水＋捉蟲，等於玩家務農一次），有蟲害的先顧。睡覺換日後呼叫一次
  // 結果留在 s.help = { day, by: [[小狗id, 塊數, 捉到幾隻蟲]], left: 還沒照顧的塊數 }，給早上的提示和田邊的動作用
  help(s, preview = false) {
    const todo = this.sown(s).filter(i => this.needsCare(s.farm[i])).sort((a, b) => (s.farm[b].bug ? 1 : 0) - (s.farm[a].bug ? 1 : 0)), by = [];
    const helpers=Dogs.helpers(s);
    for (const id of (typeof Rota==='undefined'?helpers:Rota.workers(s,'farm',helpers))) {
      const list = todo.splice(0, Dogs.helpPlots(s, id)); if (!list.length) break;
      if (!preview) Dogs.together(s, id);
      const bugs = list.filter(i => s.farm[i].bug).length; this.tend(s, list); by.push([id, list.length, bugs]);
    }
    s.help = { day: `${s.year}-${s.month}-${s.day}`, by, left: todo.length };
    return s.help;
  },
  // 還會越長越多的作物（地瓜還沒長到最大）
  growing(s, i) { const t = s.farm[i]; return t.state === 'ready' && (t.fat || 0) < (CROPS[t.crop].fatten || 0); },
  // ---- 巨大作物 ----  選填欄位 farm[i].big＝左上角那塊的編號，四塊都一樣。舊版程式不認識，會當成四塊普通的收，不會壞
  giantOK: c => GIANT.CROPS.includes(c) && (typeof Art === 'undefined' || Art.have('farm_giant_' + c)),
  // 以第 i 塊為左上角的 2 × 2，四塊的編號；湊不滿就是 null
  square(s, i) {
    const P = FIELD.plots(FIELD.level(s.farm.length)).slice(0, s.farm.length); if (!P[i]) return null;
    const [c, r] = P[i], L = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([a, b]) => P.findIndex(p => p[0] === c + a && p[1] === r + b)); return L.includes(-1) ? null : L;
  },
  // 第 i 塊屬於哪一顆巨大作物：四塊的編號；不是，或資料不完整（舊版收走過其中一塊），就是 null
  bigOf(s, i) {
    const t = s.farm[i]; if (!t || !Number.isInteger(t.big) || t.state !== 'ready') return null;
    const L = this.square(s, t.big); return L && L.includes(i) && L.every(k => s.farm[k].big === t.big && s.farm[k].state === 'ready' && s.farm[k].crop === t.crop) ? L : null;
  },
  // 今晚剛湊齊的 2 × 2 抽一次。先隨機分成不重疊的組再抽，整片種滿時機會才不會被重疊的組合放大
  makeGiants(s, fresh) {
    const used = new Set(), at = s.farm.map((_, i) => i); for (let i = at.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [at[i], at[j]] = [at[j], at[i]]; }
    for (const i of at) {
      const c = s.farm[i].crop; if (s.farm[i].state !== 'ready' || !this.giantOK(c)) continue;
      const L = this.square(s, i); if (!L || L.some(k => used.has(k) || s.farm[k].state !== 'ready' || s.farm[k].crop !== c || this.bigOf(s, k)) || !L.some(k => fresh.has(k))) continue;
      L.forEach(k => used.add(k)); if (Math.random() < GIANT.CHANCE) L.forEach(k => { s.farm[k].big = i; });
    }
  },
  // 採第 i 塊：回傳 { crop, n 個數, again 還會再長 }；是巨大作物就四塊一起採，多回傳 big＝四塊的編號。bumper＝大豐收，多 1 份；extra＝連採多的份數
  pick(s, i, farmBonus = Dogs.partyStats(s), bumper = false, extra = 0, one = 0, note) {      // one：巨大作物裡的一塊，收成乘幾倍（只有自己呼叫時用）
    const t = s.farm[i]; if (!t || t.state !== 'ready') return null;
    const big = one ? null : this.bigOf(s, i); if (big) return { crop: t.crop, n: big.reduce((a, k) => a + this.pick(s, k, farmBonus, bumper, k === i ? extra : 0, GIANT.TIMES, note).n, 0), again: false, big };
    const c = t.crop, C = CROPS[c];
    let n = FARM.HARVEST_YIELD + (t.fat || 0) + (bumper ? 1 : 0);
    if (Math.random() < TOOLS.hoe.double[s.tools.hoe - 1]) n *= 2;                                                       // 秘銀農具：雙倍收成
    const rate = typeof farmBonus === 'number' ? farmBonus : farmBonus.farm + (t.cut ? farmBonus.repeat : 0);
    if (Math.random() < Math.min(.45, rate)) n++;
    if (one) n *= one;
    n += extra; s.inventory['crop_' + c] = (s.inventory['crop_' + c] || 0) + n;
    const again = C.times > 1 && (t.cut || 0) + 1 < C.times;      // 草莓：收完留在田裡再長
    s.farm[i] = again ? { state: 'sown', crop: c, growth: this.need(c) - C.regrow, bug: false, farmed: false, cut: (t.cut || 0) + 1 } : { state: 'empty' };
    if (C.enrich && !again) s.farm[i].rich = C.enrich;
    if (note) note(c,n); else if(typeof Meadow!=='undefined')Meadow.count(s,c,n);
    return { crop: c, n, again };
  },
  // 一次收全部：回傳 { crop: 數量 }。list 沒給就是所有成熟的
  harvest(s, farmBonus = Dogs.partyStats(s), bumper = false, list = this.ready(s)) {
    const got = {};
    for (const i of list) { const r = this.pick(s, i, farmBonus, bumper); if (r) got[r.crop] = (got[r.crop] || 0) + r.n; }
    return got;
  },
  // 成熟需要的成長點數；作物沒寫 grow 就用 FARM.RIPE_GROWTH
  need(crop) { return (CROPS[crop] && CROPS[crop].grow) || FARM.RIPE_GROWTH; },
  // 幾晚成熟：tended = 每天照顧，idle = 完全沒照顧（不算蟲害）
  nights(crop, hoeLv = 1) {
    const g = TOOLS.hoe.growth[hoeLv - 1], n = v => Math.ceil(this.need(crop) / (v * g) - 1e-9);
    return { tended: n(FARM.FARMED_GROWTH), idle: n(CROPS[crop].hardy ? FARM.FARMED_GROWTH : FARM.NORMAL_GROWTH) };
  },
  // 睡覺時結算成長
  nightly(s, preview = false) {
    const bonus = Dogs.partyStats(s);
    const fresh = new Set(), near = s.farm.map((t, i) => t.state === 'sown' ? this.boost(s, i) : 0);
    s.farm.forEach((t, i) => {
      if (t.state === 'ready' && this.growing(s, i)) t.fat = (t.fat || 0) + 1;
      if (t.state !== 'sown') return;
      if (!preview && !t.farmed && !t.bug && !CROPS[t.crop].noBug && Math.random() < FARM.BUG_CHANCE * (1 - bonus.pest)) t.bug = true;
      const early = !preview && !t.cut && !t.firstNight && !t.growth && !t.bug && Math.random() < bonus.grow;
      t.firstNight = true;
      if (!t.bug) t.growth += (early ? 2 : 1) * ((t.farmed || CROPS[t.crop].hardy ? FARM.FARMED_GROWTH : FARM.NORMAL_GROWTH) + near[i]) * TOOLS.hoe.growth[s.tools.hoe - 1];
      if (!t.bug && t.rich) { t.growth += t.rich; delete t.rich; }
      t.farmed = false;
      if (t.growth >= this.need(t.crop)) { t.state = 'ready'; fresh.add(i); }
    });
    if (!preview && fresh.size) this.makeGiants(s, fresh);
  },
  // 圖像階段 0 嫩芽 / 1 成長 / 2 開花 / 3 成熟
  stage(t) {
    if (t.state === 'ready') return 3;
    const k = t.growth / this.need(t.crop) + 1e-9;      // 依成長比例換圖
    return k >= 2 / 3 ? 2 : k >= 1 / 3 ? 1 : 0;
  }
};
