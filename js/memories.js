// 小狗回憶、熟伴、主角趣味演出的次數、村民短篇（純資料邏輯，不碰畫面）。全部是選填的存檔欄位，舊存檔沒有也能玩：
//   dog.mem = { champion, anniversary, gift, adventure, friend: [年,月,日] }，friendOf 第一位熟伴；相遇和信賴滿沿用 dog.met、dog.full
//   s.pals  = { 'a+b': 點數 }（id 照字母排；到 PALS.NEED 就是熟伴）
//   s.fun   = { day, n 今天播了幾次, last: { 演出代號: 第幾天 } }
//   s.story = { 村民: { step 說到第幾段, from 第幾天之後可以繼續, dog, raced } }
const MEMORY = {
  meet:        { name: '初次相遇', emoji: '🌱', hint: '成為夥伴的那一天' },
  adventure:   { name: '共同冒險', emoji: '⛰️', hint: '第一次一起巡山' },
  gift:        { name: '第一份禮物', emoji: '🎁', hint: '信賴度 80 以上，早上偶爾會送禮' },
  friend:      { name: '結交好友', emoji: '🐾', hint: '一起玩或一起隨行，成為熟伴' },
  trust:       { name: '最好的朋友', emoji: '💖', hint: '信賴度到 100' },
  champion:    { name: '首次奪冠', emoji: '🏆', hint: '贏得一次小狗大賽' },
  anniversary: { name: '相遇週年', emoji: '🎂', hint: '一起生活滿一年' },
  legend:      { name: '傳說相遇', emoji: '⭐', hint: '傳說中的小狗', legend: 1 }
};
const Memory = {
  // 只記第一次；回傳 true＝這次是第一次
  note(s, id, key, more) {
    const d = Dogs.owned(s, id); if (!d) return false; const m = d.mem = d.mem && typeof d.mem === 'object' ? d.mem : {};
    if (m[key]) return false; m[key] = [s.year, s.month, s.day]; if (more) Object.assign(m, more); return true;
  },
  // 回憶簿的內容：[{ key, got, day }]。day 是 null＝確定發生過，但當時沒有記日期（畫面不寫日期，也不猜）
  list(s, id) {
    const d = Dogs.owned(s, id), m = d.mem || {}, arr = v => Array.isArray(v) ? v : null;
    return Object.keys(MEMORY).filter(k => !MEMORY[k].legend || DOG_BY_ID[id].legend).map(key => {
      const got = key === 'meet' || key === 'legend' ? true : key === 'trust' ? d.trust >= 100 || d.full !== undefined : key === 'champion' ? !!(m.champion || d.honor) : !!m[key];
      return { key, got, day: !got ? null : key === 'meet' || key === 'legend' ? arr(d.met) : key === 'trust' ? arr(d.full) : arr(m[key]) };
    });
  },
  // 早上：把當天的送禮、紀念日記進回憶（事件本身在 surprises.js）
  morning(s) { const g = Surprise.today(s, 'gift'), a = Surprise.today(s, 'anniv'); if (g) this.note(s, g.dog, 'gift'); if (a) a.ids.forEach(id => this.note(s, id, 'anniversary')); }
};

// 熟伴永久保留，預設只展示前三位。
const PALS = { NEED: 4, CHANCE: 0.6, SHOW: 3, KEEP: 240 };
const Pals = {
  key: (a, b) => a < b ? a + '+' + b : b + '+' + a,
  all(s) { if (!s.pals || typeof s.pals !== 'object' || Array.isArray(s.pals)) s.pals = {}; return s.pals; },
  points(s, a, b) { return (s.pals && s.pals[this.key(a, b)]) || 0; },
  isPal(s, a, b) { return this.points(s, a, b) >= PALS.NEED; },
  rank(d,id) { return id===d?.pinPal ? 5 : d?.recentPals?.includes(id) ? 4-d.recentPals.indexOf(id) : 0; },
  of(s,id) {
    const d=Dogs.owned(s,id);
    return s.dogs.filter(o=>o.id!==id).map(o=>({id:o.id,n:this.points(s,id,o.id)}))
      .filter(p=>p.n>0).sort((a,b)=>b.n-a.n || this.rank(d,b.id)-this.rank(d,a.id));
  },
  partner(s,d) {
    const peers=s.party.filter(id=>id!==d.id && this.isPal(s,d.id,id));
    return peers.includes(d.pinPal) ? d.pinPal : peers[0];
  },
  // 只記最近一次加深友情的日期與玩伴，舊存檔沒有日期就視為今天尚未玩過。
  played(s,d) { return d.palPlayDay === Wild.dayKey(s); },
  deepen(s,a,b) {
    const table=this.all(s), k=this.key(a,b);
    if(this.isPal(s,a,b)) return false;
    table[k]=(table[k]||0)+1;
    if(table[k]!==PALS.NEED)return false;
    Memory.note(s,a,'friend',{friendOf:b});
    Memory.note(s,b,'friend',{friendOf:a});
    return true;
  },
  playTogether(s,a,b) {
    const x=Dogs.owned(s,a), y=Dogs.owned(s,b);
    if(!x || !y || a===b || this.isPal(s,a,b) || this.played(s,x) || this.played(s,y))return false;
    x.palPlayDay=y.palPlayDay=Wild.dayKey(s);
    x.palPlayWith=b;
    y.palPlayWith=a;
    this.deepen(s,a,b);
    return true;
  },
  restore(s) {
    for(const d of s.dogs){
      if(!this.played(s,d)) delete d.palPlayDay;
      if(d.palPlayWith===d.id || typeof d.palPlayWith!=='string' || !Dogs.owned(s,d.palPlayWith))delete d.palPlayWith;
      const valid=id=>typeof id==='string' && id!==d.id && Dogs.owned(s,id) && this.isPal(s,d.id,id);
      if(!valid(d.pinPal)) delete d.pinPal;
      if(Array.isArray(d.recentPals)) d.recentPals=[...new Set(d.recentPals.filter(valid))].slice(0,3);
      else delete d.recentPals;
      if(d.teamDays && typeof d.teamDays==='object' && !Array.isArray(d.teamDays)){
        d.teamDays=Object.fromEntries(Object.entries(d.teamDays).filter(([id,v])=>valid(id)&&Array.isArray(v)&&[3,4].includes(v.length)&&v.every(Number.isSafeInteger)));
      }else delete d.teamDays;
    }
  },
  tales: [
    '一隻忙著抓蟲，另一隻沿著田埂，找出還需要照顧的作物。',
    '牠們各守一頭，把明天和後天會熟的作物都看了一遍。',
    '魚差點溜走。牠們一隻守著釣線，一隻盯住魚影。',
    '第一聲提醒剛過，另一對耳朵又聽見了水裡的轉向。',
    '背包一滑，兩隻小狗一起護住了珍貴的山產。',
    '一隻認出岔路，另一隻探了探前方，回頭告訴你該怎麼走。'
  ],
  cooperate(s,skill) {
    if(!skill?.pal) return;
    const a=skill.dog.id,b=skill.pal;
    const peer=Dogs.owned(s,b);
    const previous=skill.dog.fieldPair?.with===b ? skill.dog.fieldPair.day : peer.fieldPair?.with===a ? peer.fieldPair.day : null;
    const story={farm:0,fish:2,patrol:4}[skill.job]+Number(skill.second);
    if(!previous&&!skill.dog.teamDays?.[b]&&!peer.teamDays?.[a]&&typeof FarmLog!=='undefined'&&s===Game.s)
      FarmLog.note(s,'pair',DOG_BY_ID[a].name+'與'+DOG_BY_ID[b].name+'初次合作 · '+({farm:'務農',fish:'釣魚',patrol:'巡山'}[skill.job]));
    const first=skill.dog.teamDays?.[b] || peer.teamDays?.[a] || previous || [s.year,s.month,s.day,story];
    for(const [id,other] of [[a,b],[b,a]]){
      const d=Dogs.owned(s,id);
      d.recentPals=[other,...(d.recentPals||[]).filter(x=>x!==other)].slice(0,3);
      const dates=d.teamDays ||= {};
      dates[other] ||= first;
    }
  },
  count(s, id) { return this.of(s, id).filter(x => x.n >= PALS.NEED).length; },
  // 一天結束：回傳今天剛變成熟伴的 [[a, b]]
  night(s) {
    const P = this.all(s), L = s.party, fresh = [];
    for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
      const k = this.key(L[i], L[j]), n = P[k] || 0; if (n >= PALS.NEED || Math.random() >= PALS.CHANCE) continue;
      if(this.deepen(s,L[i],L[j])) fresh.push([L[i],L[j]]);
    }
    const ks=Object.keys(P).filter(k=>P[k]<PALS.NEED);
    if(ks.length>PALS.KEEP){
      // 每隻狗最多保護最近一次主動約玩的組合，避免當晚就清掉剛加的點數。
      const recent=new Set(s.dogs.filter(d=>d.palPlayWith).map(d=>this.key(d.id,d.palPlayWith)));
      ks.sort((a,b)=>Number(recent.has(a))-Number(recent.has(b)) || P[a]-P[b])
        .slice(0,ks.length-PALS.KEEP).forEach(k=>delete P[k]);
    }
    return fresh;
  }
};

// 四季演出：每季一張溫馨、一張滑稽。at＝什麼時候可能出現；p＝機率（還沒看過的那一次一定播，才不會解不開相簿）
//   forest 走進山林、home 巡山後回到莊園、noon 中午在田裡忙完、water 釣完魚、harvest 收成後、night 睡前、trail 巡山結束
const SEASONAL = {
  react_spring_flower:  { season: 0, at: 'forest',  p: 0.3 },  react_spring_sneeze:  { season: 0, at: 'home',  p: 0.3 },
  react_summer_melon:   { season: 1, at: 'noon',    p: 0.35 }, react_summer_splash:  { season: 1, at: 'water', p: 0.25 },
  react_autumn_harvest: { season: 2, at: 'harvest', p: 0.35 }, react_autumn_leaves:  { season: 2, at: 'trail', p: 0.3 },
  react_winter_warm:    { season: 3, at: 'night',   p: 0.35 }, react_winter_snow:    { season: 3, at: 'trail', p: 0.3 }
};
const SEASONAL_RULE = { EVERY: 6, FROM: 3 };      // 同一張隔幾天；開新遊戲的第幾天起才出現（先讓玩家熟悉環境）
// 主角的趣味演出不能一直跳：一天最多 CAP 次，每張各自隔 every 天，再抽一次機率
const FUN = { CAP: 2 };
const Fun = {
  take(s, code, p = 1, every = 1) {
    const day = Requests.day(s), F = s.fun && typeof s.fun === 'object' && s.fun.last ? s.fun : (s.fun = { day, n: 0, last: {} }); if (F.day !== day) { F.day = day; F.n = 0; }
    if (F.n >= FUN.CAP || F.last[code] && day - F.last[code] < every || Math.random() >= p) return false;
    F.n++; F.last[code] = day; return true;
  },
  // 這個時機要不要播四季演出：回傳代號或 null。四季演出一天最多一張，也算進上面的 CAP
  season(s, at) {
    const day = Requests.day(s), code = Object.keys(SEASONAL).find(k => SEASONAL[k].at === at && SEASONAL[k].season === Wild.season(s)); if (!code || day < SEASONAL_RULE.FROM || s.fun && s.fun.sday === day) return null;
    if (!this.take(s, code, s.album && s.album[code] ? SEASONAL[code].p : 1, SEASONAL_RULE.EVERY)) return null;
    s.fun.sday = day; return code;
  }
};

// 村民短篇：兩位村民各三段。不會過期、不占委託欄位、每段的謝禮只給一次。need(s, st)＝條件，回傳小狗 id 或 true；{狗} 會換成那隻狗的名字
const STORY = {
  GAP: 3,      // 說完一段後，隔幾天才有下一段
  trainer: [
    { title: '想認識的小狗', ask: '我一直在觀察小狗和主人怎麼變熟。可以讓我認識一隻跟你處得不錯的小狗嗎？', hint: '帶一隻信賴度 40 以上的小狗隨行', need: s => s.party.find(id => Dogs.owned(s, id).trust >= 40), keep: 1,
      say: '{狗}，你好呀。\n…你看，牠先回頭看了你一眼，才過來聞我的手。這就是信賴。我會記住牠的。', gift: ['treat', 1] },
    { title: '請牠示範', ask: '上次那隻{狗}，我一直想看牠走山路的樣子。你們一起巡過山之後，再帶牠來好嗎？', hint: '和{狗}一起巡山過，再帶牠隨行', need: (s, st) => { const d = st.dog && Dogs.owned(s, st.dog); return d && s.party.includes(st.dog) && d.mem && d.mem.adventure ? st.dog : null; },
      say: '原來牠會走在你前面一點點，然後停下來等你。\n我教了二十年小狗，這個可教不來。', gift: ['feed', 2] },
    { title: '臺下的位子', ask: '下次的小狗大賽，我想坐在臺下替{狗}加油。輸贏都沒關係，比完再來找我聊聊吧。', hint: '帶{狗}參加一次小狗大賽，輸贏都可以', need: (s, st) => st.raced ? st.dog : null,
      say: '我一眼就認出{狗}了！牠上臺前也是先回頭看你。\n我的書寫完了，第一頁畫的就是你們。', gift: ['treat', 2] }
  ],
  farmer: [
    { title: '幫忙看田的小狗', ask: '聽說你家的小狗早上會幫忙照顧田？我也養過一隻，叫阿福。', hint: '讓小狗在早上值日一次', need: s => s.help && s.help.by && s.help.by.length ? s.help.by[0][0] : null, keep: 1,
      say: '是{狗}呀，真能幹！阿福以前也是這樣，澆完水就趴在田邊，等我一起回家。', gift: ['feed', 2] },
    { title: '阿福喜歡的味道', ask: '阿福最愛聞當季的作物。你要是有收成，拿一個來給我聞聞看好嗎？看看就好，不用給我。', hint: '背包裡有一個當季限定的作物（不會收走）', need: s => Object.keys(CROPS).some(c => CROPS[c].season === Wild.season(s) && s.inventory['crop_' + c]) || null,
      say: '對，就是這個味道…\n牠每次都把鼻子埋進籃子裡，弄得滿臉都是土。', gift: ['treat', 1] },
    { title: '兩隻的影子', ask: '阿福後來老了，隔壁的小黑天天來陪牠。你家有沒有感情特別好的兩隻小狗？', hint: '帶一對熟伴一起隨行', need: s => { for (const a of s.party) for (const b of s.party) if (a < b && Pals.isPal(s, a, b)) return a; return null; },
      say: '看牠們靠在一起的樣子…真好。\n謝謝你，我今天會睡得很好。這些給牠們，兩隻都要分到喔。', gift: ['treat', 2] }
  ],
  // 季節小事：那一季第二個月的 2～5 日，村民打招呼時會提起。沒有小狗時用 no
  SEASON: [
    { npc: 'farmer', yes: '花瓣飄得到處都是，早上看見{狗}頂著一片花瓣到處跑，牠自己都不知道呢。', no: '花瓣飄得到處都是。這種天氣，最適合帶小狗散步了。' },
    { npc: 'fisher', yes: '天氣熱，{狗}昨天趴在溪邊看我釣魚，看著看著就睡著了。', no: '天氣熱，溪邊最涼快。要是有隻小狗作伴就更好囉。' },
    { npc: 'farmer', yes: '大家都在說今年秋收忙得過來，是因為{狗}每天早上都去看田。', no: '秋收忙得腰都直不起來。聽說小狗會幫忙看田，真羨慕。' },
    { npc: 'mayor', yes: '老夫早上掃雪，掃到一半多了一排小腳印。跟過去一看，是{狗}。', no: '老夫早上掃雪，雪地乾乾淨淨。要是有一排小腳印就熱鬧了。' }
  ]
};
const Story = {
  state(s, npc) { const T = s.story && typeof s.story === 'object' ? s.story : (s.story = {}); return T[npc] && typeof T[npc] === 'object' ? T[npc] : (T[npc] = { step: 0, from: 0 }); },
  fill(s, st, t, dog) { const d = DOG_BY_ID[dog || st.dog]; return t.replace(/{狗}/g, d ? d.name : '小狗'); },
  // 這位村民現在要說的那一段：{ i, title, ask, hint, ready }；沒有就是 null（沒有小狗、說完了、還沒到時間）
  now(s, npc) {
    const L = STORY[npc]; if (!Array.isArray(L) || npc === 'SEASON' || !s.dogs.length) return null; const st = this.state(s, npc), e = L[st.step]; if (!e || Requests.day(s) < st.from) return null;
    return { i: st.step, title: e.title, ask: this.fill(s, st, e.ask), hint: this.fill(s, st, e.hint), ready: !!e.need(s, st) };
  },
  // 說完一段：回傳 { say, gift, dog, last }，條件不夠就是 null。先前進再給謝禮，不會重複領
  tell(s, npc) {
    const c = this.now(s, npc); if (!c || !c.ready) return null; const st = this.state(s, npc), e = STORY[npc][st.step], r = e.need(s, st), dog = typeof r === 'string' ? r : st.dog || null;
    st.step++; st.from = Requests.day(s) + STORY.GAP; if (e.keep) st.dog = dog;
    s.inventory[e.gift[0]] = (s.inventory[e.gift[0]] || 0) + e.gift[1];
    return { say: this.fill(s, st, e.say, dog), gift: e.gift, dog, last: st.step >= STORY[npc].length };
  },
  raced(s, dog) { const st = this.state(s, 'trainer'); if (st.step === 2 && st.dog === dog) st.raced = 1; },
  list: s => ['trainer', 'farmer'].map(npc => ({ npc, ...Story.now(s, npc) })).filter(x => x.title),
  season(s, npc) {
    const e = STORY.SEASON[Wild.season(s)]; if (!e || e.npc !== npc || (s.month - 1) % CONFIG.MONTHS_PER_SEASON !== 1 || s.day < 2 || s.day > 5) return null;
    const dog = (s.help && s.help.by && s.help.by[0] && s.help.by[0][0]) || s.party[0]; return dog && DOG_BY_ID[dog] ? e.yes.replace('{狗}', DOG_BY_ID[dog].name) : e.no;
  }
};
