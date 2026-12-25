// 小驚喜：小狗送禮、換季第一天、相遇紀念日。玩家不用做任何事，睡醒時自己發生（純資料邏輯，訊息在 main.js 的 morningNews）
const SURPRISE = {
  TRUST: 80, CHANCE: 0.1,                                       // 信賴度多少以上的小狗會送禮、每天早上的機率
  GIFT: { forage: 45, mat: 22, seed: 18, flower: 8, sock: 7 },      // 送什麼（比重）
  JOKE: { flower: '一朵小花。牠把花放在你的枕頭上，看起來很得意。', sock: '一隻破襪子。不是你的，也不知道是誰的。牠非常驕傲。', shoe: '一隻舊鞋。不是你的，也不知道是誰的。牠非常驕傲。' },
  ANNIV: 1.1,                                                    // 相遇紀念日：當天全能力倍數
  SEASON: ['風裡有花的味道。把窗戶打開吧，春天來了！', '蟬開始叫了。今天的溪水一定很涼。', '葉子轉紅了，田裡和山裡都是好東西。', '呼——說話會冒白煙了。記得多摸摸小狗，牠們很暖。']
};
const Surprise = {
  // 早上結算：結果記在 s.flags.gift = { day, dog, key 或 joke } 和 s.flags.anniv = { day, ids }
  morning(s) {
    const day = Wild.dayKey(s), F = s.flags; delete F.gift; delete F.anniv;
    const near = s.dogs.filter(d => d.trust >= SURPRISE.TRUST);
    if (near.length && Math.random() < SURPRISE.CHANCE) {
      const dog = near[Math.floor(Math.random() * near.length)].id, kind = Wild.pick(SURPRISE.GIFT), any = L => L[Math.floor(Math.random() * L.length)], g = { day, dog };
      if (SURPRISE.JOKE[kind]) g.joke = kind;
      else {
        g.key = kind === 'forage' ? 'forage_' + any(Object.keys(FORAGE).filter(k => FORAGE[k].season === Wild.season(s))) : kind === 'mat' ? any(['wood_common', 'ore_common']) : 'seed_' + any(Object.keys(CROPS).filter(c => SHOP.seeds[c] && Farming.inSeason(s, c)));
        s.inventory[g.key] = (s.inventory[g.key] || 0) + 1;
      }
      F.gift = g;
    }
    const ids = s.dogs.filter(d => this.isAnniv(s, d)).map(d => d.id); if (ids.length) F.anniv = { day, ids };
  },
  // 滿一年（以後每年）的同一天。以前沒有記相遇日期的狗，從更新那天算
  isAnniv(s, d) { const m = Array.isArray(d.met) ? d.met : s.metSince; return Array.isArray(m) && s.year > m[0] && s.month === m[1] && s.day === m[2]; },
  today(s, k) { const x = s.flags[k]; return x && x.day === Wild.dayKey(s) ? x : null; },
  celebrating(s, id) { const x = s.flags && s.flags.anniv; return !!x && x.ids.includes(id) && x.day === Wild.dayKey(s); },
  seasonFirst: s => s.day === 1 && (s.month - 1) % CONFIG.MONTHS_PER_SEASON === 0
};
