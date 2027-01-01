// 村民委託：最多同時 3 件，每件留 3 天，過期不處罰，交件不花時間（純資料邏輯，畫面在 villageui.js）
// 存在 s.req = { list: [{ npc, key, n, gold, gift: [代號, 數量], clue, trust, season, line, until }], last 上一位委託的村民, done 完成幾件 }
//   key＝要交的東西；trust＝帶一隻信賴度夠的小狗來；season＝帶一隻那個季節的小狗來。until＝最後一天（連續天數）
const REQ = {
  MAX: 3, KEEP: 3, NEW: 0.7,      // 同時幾件、留幾天、每天早上多一件的機率
  FORAGE_GOLD: 78,                // 雜貨商收山產，一份多少金幣（山產不能直接賣）
  MULT: 1.3,                      // 可以賣錢的東西，照售價的幾倍收
  CLUE: 0.05,                     // 完成一件委託時，額外聽到傳奇小狗消息的機率（村長用消息當回禮的那種不算）。改完跑 dev_tools/pace.js
  TRUST: 50                       // 訓練師想看的信賴度
};
// 每位村民要什麼：make(s) 回傳委託內容，現在做不到的（沒有小狗、消息都聽過了）回傳 null。line 裡 {物}、{n}、{季} 會自動換掉
const REQ_DEFS = {
  farmer:     { line: ['今天想煮一大鍋湯，可以幫我帶 {n} 個{物}嗎？', '孫子說好久沒吃到{物}了，{n} 個就夠。'], thanks: '哎呀，長得真好！這些收下，路上小心喔。',
    make: s => Requests.pay(Requests.any(Object.keys(CROPS).filter(c => SHOP.seeds[c] && (!['pea','watermelon','carrot','cabbage'].includes(c) || s.inventory['crop_'+c]>=6) && Requests.fits(s, CROPS[c].season))), 'crop_', 3, 6) },
  fisher:     { line: ['我的魚簍還是空的…能不能分我 {n} 條{物}？', '老朋友要來作客，想請他吃{物}，{n} 條就好。'], thanks: '喔！這條的精神真好。你的手藝比我年輕時強。',
    make: s => Requests.pay(Requests.any(FISH.filter(f => f.rarity < 2 && Requests.fits(s, f.season)).map(f => f.id)), 'fish_', 1, 2) },
  merchant:   { line: ['鎮上的餐館在找山裡的{物}，幫我湊 {n} 份好嗎？'], thanks: '太好了，趕得上今晚的馬車！', make: s => s.dogs.length && Requests.daysLeft(s) >= REQ.KEEP ? { key: Wild.seasonForage(Wild.season(s)), n: 2, gold: REQ.FORAGE_GOLD * 2 } : null },
  lumberjack: { line: ['斧頭柄裂了，想找 {n} 根{物}來修。', '我想幫小狗們做張新床，需要 {n} 根{物}。'], thanks: '敲起來聲音很清脆，好木頭！這包飼料給你家小狗。', make: s => s.dogs.length ? { key: 'wood_common', n: Requests.roll(3, 5), gift: ['feed', 2] } : null },
  blacksmith: { line: ['爐火燒得正旺，就差 {n} 塊{物}。'], thanks: '嗯，好料！來，這盒零食是客人送的，給小狗吃吧。', make: s => s.dogs.length ? { key: 'ore_common', n: 3, gift: ['treat', 1] } : null },
  mayor:      { line: ['老夫年輕時常上山採{物}，好想再嚐嚐，有 {n} 份就夠了。'], thanks: '就是這個味道…作為謝禮，老夫告訴你一件事。',
    make: s => Requests.daysLeft(s) >= REQ.KEEP && Wild.freshClues(s, 'mayor').length ? { key: 'forage_' + Requests.any(Object.keys(FORAGE).filter(k => FORAGE[k].season === Wild.season(s))), n: 2, clue: 1 } : null },
  trainer:    { line: ['我在寫一本小狗的書，想看看和主人感情很好的小狗。帶一隻信賴度 {n} 以上的來好嗎？'], thanks: '你看牠一直偷偷看你！這就是我想寫的。',
    make: s => s.dogs.some(d => d.trust >= REQ.TRUST) ? { trust: REQ.TRUST, n: REQ.TRUST, gift: ['treat', 1] } : null },
  kid:        { line: ['我跟同學說我看過{季}天的小狗，他們都不信！可以帶一隻來給我看嗎？', '我想畫{季}天的小狗，可是我不記得牠的尾巴了…帶一隻來好不好？'], thanks: '哇——好可愛！這個給你，是我在山上撿到的喔！',
    make: s => { const L = [...new Set(s.dogs.map(d => DOG_BY_ID[d.id].season))]; return L.length ? { season: Requests.any(L), gift: ['forage_' + Requests.any(Object.keys(FORAGE).filter(k => FORAGE[k].season === Wild.season(s))), 2] } : null; } }
};
const Requests = {
  any: L => L[Math.floor(Math.random() * L.length)],
  roll: (a, b) => a + Math.floor(Math.random() * (b - a + 1)),
  day: s => ((s.year - 1) * CONFIG.MONTHS_PER_YEAR + s.month - 1 + (s.calAdd || 0)) * CONFIG.DAYS_PER_MONTH + s.day,      // 從第 1 年 1 月 1 日算起的第幾天（calAdd：換過曆法的舊存檔補的月數）
  daysLeft: s => CONFIG.DAYS_PER_MONTH * (CONFIG.MONTHS_PER_SEASON - (s.month - 1) % CONFIG.MONTHS_PER_SEASON) - s.day + 1,      // 這一季還有幾天（含今天）
  // 當季拿得到的才問；快換季時不問季節限定的，免得換季後就拿不到
  fits: (s, season) => season === undefined || (season === Wild.season(s) && Requests.daysLeft(s) >= REQ.KEEP),
  pay(id, pre, a, b) { const key = pre + id, n = this.roll(a, b); return { key, n, gold: Math.round(Village.sellPrice(key) * n * REQ.MULT) }; },
  ensure(s) { const r = s.req; if (!r || typeof r !== 'object' || !Array.isArray(r.list)) s.req = { list: [], last: null, done: 0 }; else r.list = r.list.filter(q => q && REQ_DEFS[q.npc] && (!q.key || Village.itemInfo(q.key).emoji !== '📦')); return s.req; },
  // 多一件新委託；回傳它，沒有合適的就是 null
  add(s) {
    const R = this.ensure(s); if (R.list.length >= REQ.MAX) return null;
    const ids = Object.keys(REQ_DEFS).filter(id => id !== R.last && !R.list.some(q => q.npc === id));
    while (ids.length) {
      const npc = ids.splice(Math.floor(Math.random() * ids.length), 1)[0], q = REQ_DEFS[npc].make(s); if (!q) continue;
      Object.assign(q, { npc, line: Math.floor(Math.random() * REQ_DEFS[npc].line.length), until: this.day(s) + REQ.KEEP - 1 }); R.list.push(q); R.last = npc; return q;
    }
    return null;
  },
  // 換日：過期的拿掉，再看今天有沒有新的。回傳新委託或 null。第一天先讓玩家熟悉環境
  morning(s) {
    const R = this.ensure(s), d = this.day(s); R.list = R.list.filter(q => q.until >= d);
    return d > 2 && (Math.random() < REQ.NEW || !R.list.length && !R.done) ? this.add(s) : null;
  },
  of(s, npc) { return this.ensure(s).list.find(q => q.npc === npc) || null; },
  // 帶來的小狗裡符合的那一隻
  dogFor(s, q) { return s.party.find(id => { const d = Dogs.owned(s, id); return d && (q.trust ? d.trust >= q.trust : DOG_BY_ID[id].season === q.season); }) || null; },
  // 不搬動背包。每次按期限分配，同日維持收到順序；舊委託沒有 released 時也會預留。
  stock(s,key) {
    const have=s.inventory[key]||0, today=this.day(s);
    let free=have;
    const entries=(Array.isArray(s.req?.list)?s.req.list:[])
      .filter(q=>key&&q?.key===key&&Number.isSafeInteger(q.n)&&q.n>0&&q.until>=today)
      .sort((a,b)=>a.until-b.until)
      .map(q=>{
        const held=q.released===true?0:Math.min(q.n,free);
        free-=held;
        return {q,held};
      });
    return {have,free,held:have-free,entries};
  },
  // 個人保留只約束加工與出售，不更動主動交件、餵食或料理。
  forSale(s,key) {
    const stock=this.stock(s,key),want=s.personalKeep?.[key];
    const personal=Number.isSafeInteger(want)&&want>0?Math.min(want,stock.free):0;
    return {...stock,personal,free:stock.free-personal};
  },
  available(s,key) { return this.stock(s,key).free; },
  // 已解除的委託仍能手動交件，但不可挪用其他委託的份額。
  portion(s,q) {
    const {free,entries}=this.stock(s,q.key);
    const item=entries.find(e=>e.q===q);
    if(!item)return s.req?.list?.includes(q)?0:Math.min(free,q.n);
    return q.released===true?Math.min(free,q.n):item.held;
  },
  setReserved(s,q,on) {
    if(!q?.key||!s.req?.list?.includes(q)||this.left(s,q)<1||typeof on!=='boolean')return;
    const previous=q.released;
    if(on)delete q.released;else q.released=true;
    return ()=>{if(previous===undefined)delete q.released;else q.released=previous};
  },
  ready(s, q) { return q.key ? this.portion(s,q) >= q.n : !!this.dogFor(s, q); },
  readyCount(s) { return this.ensure(s).list.filter(q => this.ready(s, q)).length; },
  left(s, q) { return q.until - this.day(s) + 1; },
  // 交件：回傳 { gold, gift, clue 傳說犬 id, extra＝消息是額外聽到的, dog 帶來的小狗 }，還沒湊齊就是 null
  deliver(s, q) {
    const R = this.ensure(s), i = R.list.indexOf(q); if (i < 0 || !this.ready(s, q)) return null;
    const out = { dog: q.key ? null : this.dogFor(s, q) };
    if (q.key) { s.inventory[q.key] -= q.n; if (!s.inventory[q.key]) delete s.inventory[q.key]; }
    if (q.gold) { if(typeof Books!=='undefined')Books.mark(s,'委託'); s.gold += q.gold; out.gold = q.gold; }
    let gift = q.gift;
    if (q.clue) { const L = Wild.freshClues(s, q.npc); if (L.length) { const d = this.any(L); Dogs.addHint(s, d.id); out.clue = d.id; } else gift = ['treat', 1]; }      // 這幾天剛好都聽過了，就改送零食
    if (!q.clue && Math.random() < REQ.CLUE) { const L = Wild.freshClues(s, q.npc); if (L.length) { out.clue = this.any(L).id; out.extra = true; Dogs.addHint(s, out.clue); } }
    if (gift) { s.inventory[gift[0]] = (s.inventory[gift[0]] || 0) + gift[1]; out.gift = gift; }
    if(typeof Meadow!=='undefined'&&s===Game.s)Meadow.completedJob(s);
    R.list.splice(i, 1); R.done = (R.done || 0) + 1; return out;
  },
  itemText(k) { const it = Village.itemInfo(k); return `[[${it.code}|${it.emoji}]]${k === 'treat' ? '高級狗零食' : it.name}`; },
  ask(q) { return REQ_DEFS[q.npc].line[q.line || 0].replace('{n}', q.n).replace(/{物}/g, q.key ? Village.itemInfo(q.key).name : '').replace(/{季}/g, q.season === undefined ? '' : CONFIG.SEASONS[q.season]); },
  // 進度：「番茄 2/5」「隊伍裡有春天的小狗」
  need(s, q) { return q.key ? `${this.itemText(q.key)} ${this.portion(s,q)}/${q.n}` : q.trust ? `隨行隊伍裡有信賴度 ${q.trust} 以上的小狗` : `隨行隊伍裡有${CONFIG.SEASONS[q.season]}天的小狗`; },
  reward(q) { return q.gold ? `🪙${q.gold}` : q.clue ? '📖 一則傳說小狗消息' : `${this.itemText(q.gift[0])} ×${q.gift[1]}`; }
};
