// 遊戲狀態、曆法與存檔
const Game = (() => {
  const C = CONFIG;
  const listeners = [];
  let state = null;

  function fresh() {
    return {
      version: 1,
      year: 1, month: 1, day: 1, cal: 2,   // month: 1~8（每季 2 個月），day: 1~15；cal：曆法版本，見 newCalendar()
      hour: C.DAY_START,
      gold: C.START_GOLD,
      shrines: { pool: 0, peak: 0 },
      divine: { peak:{given:0,home:false}, pool:{given:0,home:false} },
      inventory: {},               // key: seed_x / crop_x / fish_x
      farm: Array.from({ length: C.LAYOUT.farm.cols * C.LAYOUT.farm.rows }, () => ({ state: 'empty' })),
      dogs: [],                    // [{id, trust, honor}]
      activeDogId: null,           // 隊長（= party[0]）
      party: [],                   // 隨行小狗 id，最多 5 隻
      dogDaily: {},                // 今日已獲得的互動信賴度 { dogId: n }
      streak: 0,                   // 小狗大賽連勝月數
      contest: null,               // { absMonth, theme, done, won }
      tools: { hoe: 1, rod: 1 },   // 工具等級
      deco: {},                    // 已建造的莊園裝飾 { bench, cabin, lamp, fountain }
      fishLog: {},                 // 釣魚圖鑑 { 魚id: { n, min, max, last } }，見 fishlog.js
      hints: {},                   // 傳奇犬情報 { dogId: true }
      helpers: null,               // 值日小狗：null＝自動挑選，陣列＝玩家指定
      help: null,                  // 今天早上值日的結果，見 Farming.help
      trail: {},                   // 連續幾次沒遇到新狗 { farm, fish, patrol }，見 Dogs.followTrail
      trip: null,                  // 今天遇過的巡山事件 { day, seen: [] }
      album: {},                   // 紀念相簿 { 演出代號: { day: [年,月,日], dog, item, n 次數 } }，見 moments.js
      found: {},                   // 找到過的巡山材料 { 材料id: 1 }，第一次找到會慶祝
      sadDay: null,                // 今天播過的挫折圖 { day, seen: [] }
      req: null,                   // 村民委託，見 requests.js
      pals: {}, fun: null, story: {},      // 熟伴、趣味演出的次數、村民短篇，見 memories.js
      // home：住宅（選填，沒有這個欄位＝還沒買），見 home.js
      hunt: null,                  // 小狗尋寶 { next 第幾天開始, spot: { a, x, z } | null }，見 wild.js
      flags: {}
    };
  }

  function onChange(fn) { listeners.push(fn); }
  function emit(kind) { listeners.forEach(fn => fn(state, kind)); }

  // ---------- 存檔 ----------
  // 每個行動結束都會 save()；另外關閉、重新整理、切到別的分頁或 App 時由 flush() 立刻補存，平常每 20 秒也檢查一次。
  // 備份 _bak：每天第一次存檔時留下前一天的進度。主存檔讀不出來會改用備份，壞掉的那份另存 _broken，不會被新遊戲蓋掉。
  // 備份保留最近 3 份：_bak（最新）、_bak2、_bak3，每過一天輪替一次。
  // 主存檔讀不出來時不會自動蓋掉：recovery 不是 null 期間 save() 一律不寫入，等玩家在還原畫面選擇。
  // SAVE_VERSION：這支程式看得懂的存檔版本。只加選填欄位不用加；舊程式讀了會出錯或弄丟東西的改動才加 1。遇到更新的版本一律不寫入（recovery.newer）。
  // trial：匯入／還原時先試載，成功才寫入；rescued：這次開啟時有一份存檔讀不出來，已改用另一份。
  // 2（2026-12-27）：種過新作物的存檔才會變成 2（farming.js 的 plant），沒種過的維持 1，換回舊版也能玩。
  const SAVE_VERSION = 2;
  let storageOK = true, last = '', bakDay = '', recovery = null, trial = false, rescued = null, importError = '';
  let backupOK=true;
  // 每份存檔只由一個分頁寫入。先取得使用權才讀主檔與鏡像，切到背景不釋放。
  let slot = null;
  function pauseSlot() {
    if (slot && !slot.paused) {
      slot.paused = true;
      slot.release?.();
      slot.notify();
    }
    return false;
  }
  function canWrite() {
    if (!slot) return true; // 不經瀏覽器啟動流程的規則測試
    if (!slot.ready || slot.paused) return false;
    try {
      // 舊程式沒有分頁鎖。不要等 storage 事件才發現主檔已被別頁改寫。
      if (slot.fallback && localStorage.getItem(slot.key) !== slot.token) return pauseSlot();
      if (slot.raw !== undefined && localStorage.getItem(C.SAVE_KEY) !== slot.raw) return pauseSlot();
    } catch { if (slot.fallback) return pauseSlot(); }
    return true;
  }
  async function openSlot(notify) {
    if (slot) return canWrite();
    const key = C.SAVE_KEY + '_writer';
    slot = { key, notify, ready: false, paused: false };
    let held = null;
    try {
      if (navigator.locks?.request) {
        held = await new Promise((resolve, reject) => {
          navigator.locks.request(key, { ifAvailable: true }, lock => {
            if (!lock) { resolve(false); return; }
            return new Promise(release => { slot.release = release; resolve(true); });
          }).catch(reject);
        });
      }
    } catch { /* 不提供 Web Locks 的內嵌環境走下方保護 */ }
    if (held === false) return pauseSlot();
    if (!held) {
      // 無 Web Locks 時新頁接手。每次寫入（含離頁）前重查，不靠背景計時器。
      slot.token = Date.now() + '-' + Math.random();
      try {
        localStorage.setItem(key, slot.token);
        slot.fallback = true;
      } catch { slot.idbOnly = true; backupOK = false; }
    }
    try { slot.raw = localStorage.getItem(C.SAVE_KEY); } catch { /* 僅有鏡像 */ }
    slot.ready = true;
    window.addEventListener('storage', e => {
      if (e.key === key || e.key === C.SAVE_KEY || e.key === null) canWrite();
    });
    return canWrite();
  }
  // 無法取得本機標記時只在 IndexedDB 交易內寫入，不可拿共用同步碼上傳。
  function canWriteLocal() { return !slot?.idbOnly && canWrite(); }
  function writeMain(raw) {
    if (slot?.idbOnly) throw new Error('僅能使用 IndexedDB');
    localStorage.setItem(C.SAVE_KEY, raw);
    if (slot) slot.raw = raw;
  }
  const BAKS = ['_bak', '_bak2', '_bak3'], failFns = [];
  function rotateBackups(prev) {
    if (slot?.idbOnly) return;
    try {
      const K = C.SAVE_KEY;
      for (let i = BAKS.length - 1; i > 0; i--) { const v = localStorage.getItem(K + BAKS[i - 1]); if (v) localStorage.setItem(K + BAKS[i], v); }
      localStorage.setItem(K + BAKS[0], prev);
    } catch (e) { backupOK=false; }
  }
  function save() {
    if (recovery || trial || !canWrite()) return;
    if(typeof Meadow!=='undefined')Meadow.settle(state);
    if(typeof DogBoard!=='undefined')DogBoard.sync(state);
    const raw = JSON.stringify(state), day = `${state.year}-${state.month}-${state.day}`;
    const ts = Date.now();
    try {
      if (bakDay && bakDay !== day && last) rotateBackups(last);
      writeMain(raw); storageOK = true;
      try { localStorage.setItem(C.SAVE_KEY + '_ts', String(ts)); } catch (e) { /* 時間戳寫不進去就算了 */ }
    }
    catch (e) { backupOK=false; const was = storageOK; storageOK = !!db; if (was && !storageOK) failFns.forEach(f => f()); }          // localStorage 被禁止：有 IndexedDB 就靠它；兩邊都不行才警告，改用「存檔碼」手動備份
    last = raw; bakDay = day;
    if (!backupOK && db) {
      mirrorSure(raw,ts).then(ok=>{
        if(last!==raw)return;
        storageOK=ok || (()=>{try{return localStorage.getItem(C.SAVE_KEY)===raw;}catch{return false;}})();
        if(!storageOK)failFns.forEach(fn=>fn());
      });
    } else mirror(raw, ts);
  }
  // 要「全部成功或完全不變」的改動（買房、套用布置）：先改、馬上寫入並確認寫得進去，寫不進去就還原。
  // apply(state) 改資料並回傳「怎麼還原」的函式。回傳 'ok'、'fail'（已還原）、'busy'（上一筆還沒寫完）
  let committing = false;
  async function commit(apply) {
    if (committing) return 'busy'; if (recovery || trial || !canWrite()) return 'fail';
    committing = true; let undo = null;
    try {
      const target = state;
      const oldLog=typeof Meadow!=='undefined'?{...Meadow.ledger(state)}:null;
      const oldBoard=target.dogBoard;
      const revert=apply(state);if(!revert)return 'fail';
      undo=()=>{revert();if(oldLog)target.meadow.log=oldLog;if(oldBoard)target.dogBoard=oldBoard;else delete target.dogBoard};
      if(oldLog)Meadow.settle(state);
      if(typeof DogBoard!=='undefined')DogBoard.sync(state);
      const raw = JSON.stringify(state), day = `${state.year}-${state.month}-${state.day}`, ts = Date.now(), K = C.SAVE_KEY; let ok = false;
      try { if (bakDay && bakDay !== day && last) rotateBackups(last); writeMain(raw); ok = localStorage.getItem(K) === raw; if (ok) localStorage.setItem(K + '_ts', String(ts)); } catch (e) { /* 改看 IndexedDB */ }
      if (ok) mirror(raw, ts); else ok = await mirrorSure(raw, ts);
      if (!ok) { undo(); undo = null; emit('inv'); return 'fail'; }
      undo = null; if (state === target) { last = raw; bakDay = day; } emit('inv'); return 'ok';
    } catch (e) { console.warn('寫入失敗，已還原', e); if (undo) undo(); return 'fail'; }
    finally { committing = false; }
  }
  // 有變動才寫入：放著沒動的舊分頁，不會把別的分頁比較新的進度蓋掉
  function flush() { if (state && !recovery && !committing && JSON.stringify(state) !== last) api.save(); }
  // 只在玩家選擇更新時確認落盤。沿用平時的存檔路徑，不強制重寫閒置分頁。
  async function flushForUpdate() {
    if (!state || recovery || trial || committing || !canWrite()) return false;
    flush();
    const raw = JSON.stringify(state);
    if (last !== raw) return false;
    try { if (localStorage.getItem(C.SAVE_KEY) === raw) return true; } catch { /* 檢查鏡像 */ }
    const record = db && await idbGet();
    return record?.raw === raw && !committing && !trial && !recovery && JSON.stringify(state) === raw;
  }
  function autosave() {
    window.addEventListener('pagehide', flush); window.addEventListener('beforeunload', flush);
    // 往返快取會保留整個舊頁的記憶體。返回時必須重新讀檔。
    window.addEventListener('pagehide', e => { if (e.persisted) pauseSlot(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); });
    setInterval(flush, 20000);
  }
  // 把存檔資料整理成可用的狀態（讀檔與匯入共用）。中途出錯會丟出例外，並退回原本的進度，不會留下整理到一半的資料
  function hydrate(data) {
    const prev = state;
    if (data && Number(data.version) > SAVE_VERSION) throw Object.assign(new Error('這份存檔來自比較新的遊戲版本'), { newer: true });
    if (!data || (data.version!==undefined && data.version!==1 && data.version!==2) ||
        !Number.isSafeInteger(data.gold) || data.gold<0 ||
        !Number.isInteger(data.year) || data.year<1 ||
        !Number.isInteger(data.month) || data.month<1 || data.month>12 ||
        !Number.isInteger(data.day) || data.day<1 || data.day>C.DAYS_PER_MONTH ||
        !Number.isFinite(data.hour) || data.hour<0 || data.hour>24 ||
        !Array.isArray(data.farm) || !data.farm.length || data.farm.some(t=>!t || !['empty','sown','ready'].includes(t.state) || (t.state!=='empty' && !Object.hasOwn(CROPS,t.crop))) ||
        Array.isArray(data.inventory) || !Array.isArray(data.dogs) ||
        data.dogs.some(d=>!d || typeof d.id!=='string' || !d.id || !Number.isFinite(d.trust) || d.trust<0 || d.trust>100))
      throw new Error('日期、金幣或牧場資料不完整');
    try {
      fill(data);
      const w = state.walk;
      if (w && (!Array.isArray(w.seen) || !Number.isFinite(w.left) || !Number.isFinite(w.meters)
        || w.left < 0 || w.left > 60 || w.meters < 0 || w.meters > 21)) delete state.walk;
    } catch (e) { state = prev; throw e; }
  }
  // 這個版本不認識的小狗先收在 state.strayDogs（選填欄位），等程式認得牠時再放回來，不會弄丟
  function sortStrays() {
    const back = (Array.isArray(state.strayDogs) ? state.strayDogs : []).filter(d => d && d.id), away = [];
    state.dogs = state.dogs.filter(d => DOG_BY_ID[d.id] || (away.push(d), false));
    back.forEach(d => { if (!DOG_BY_ID[d.id]) { if (!away.some(x => x.id === d.id)) away.push(d); } else if (!Dogs.owned(state, d.id)) state.dogs.push(d); });
    if (away.length) state.strayDogs = away; else delete state.strayDogs;
  }
  // 2026-12-26 一季從 3 個月改成 2 個月。舊存檔（沒有 cal）換算日期：年份、季節、日都不變，每季第 3 個月併進第 2 個月。
  // 委託期限、尋寶、大賽都用「第幾天、第幾個月」記，少掉的月數記在 calAdd 補回去，倒數才不會亂
  function newCalendar() {
    const s = state, Y = C.MONTHS_PER_YEAR, conv = m => Math.floor((m - 1) / 3) * 2 + Math.min((m - 1) % 3, 1) + 1;
    if (!s.cal) {
      const day = d => { if (Array.isArray(d) && d.length === 3 && Number.isInteger(d[1]) && d[1] >= 1 && d[1] <= 12) d[1] = conv(d[1]); }, was = `${s.year}-${s.month}-${s.day}`, old = (s.year - 1) * 12 + s.month - 1;
      s.month = conv(Math.min(12, Math.max(1, s.month || 1))); s.cal = 2; const add = old - ((s.year - 1) * Y + s.month - 1); if (add) s.calAdd = add;
      [...s.dogs, ...(Array.isArray(s.strayDogs) ? s.strayDogs : [])].forEach(d => { if (!d) return; day(d.met); day(d.full); if (d.mem && typeof d.mem === 'object') Object.values(d.mem).forEach(day); });
      day(s.metSince); if (s.album && typeof s.album === 'object') Object.values(s.album).forEach(a => a && day(a.day)); if (s.home && s.home.before) day(s.home.before.day);
      const now = `${s.year}-${s.month}-${s.day}`, walk = o => { for (const k in o) if (o[k] === was) o[k] = now; else if (o[k] && typeof o[k] === 'object') walk(o[k]); }; if (now !== was) walk(s);      // 「今天做過了」的記號
    } else if (s.month > Y) { s.year += Math.floor((s.month - 1) / Y); s.month = (s.month - 1) % Y + 1; }      // 拿回舊版玩過，月份超過了
    const t = Requests.day(s); if (s.hunt && s.hunt.next > t + 30) s.hunt.next = t + 1; if (s.req && Array.isArray(s.req.list)) s.req.list.forEach(q => { if (q && q.until > t + 30) q.until = t + 2; });
  }
  function fill(data) {
    if (!data || typeof data !== 'object' || !Array.isArray(data.farm) || !Array.isArray(data.dogs) || !data.inventory || typeof data.inventory !== 'object') throw new Error('存檔內容不完整');
    state = Object.assign(fresh(), data);
    if(typeof Meadow!=='undefined')Meadow.restore(state);
    const progress = (k, max) => Math.max(0, Math.min(max, Math.floor(Number(data.shrines?.[k]) || 0)));
    state.shrines = { pool: progress('pool', 10), peak: progress('peak', 40) };
    state.divine = Divine.restore(state,data.divine);
    if (data.cal === undefined) delete state.cal; newCalendar();
    const need = C.LAYOUT.farm.cols * C.LAYOUT.farm.rows;     // 農田擴建後，舊存檔補上新增的空田
    while (state.farm.length < need) state.farm.push({ state: 'empty' });
    { const n = FIELD.size(FIELD.level(state.farm.length)); if (state.farm.length > n) state.farm.length = n; }      // 農田塊數一定是某一階的大小
    if (state.wood || state.ore) {        // 舊存檔：木材/礦物數字併入新的材料背包
      state.inventory.wood_common = (state.inventory.wood_common || 0) + (state.wood || 0);
      state.inventory.ore_common = (state.inventory.ore_common || 0) + (state.ore || 0);
    }
    delete state.wood; delete state.ore;
    // 2026-12-26 移除野味：手上的照原本的收購價換成金幣（soldGame＝還沒告訴玩家的金額），雜貨商還沒交的委託會由 Requests.ensure 拿掉
    if (state.inventory.game !== undefined) { const g = Math.max(0, Math.floor(Number(state.inventory.game) || 0)) * 60; delete state.inventory.game; if (g) { state.gold += g; state.flags.soldGame = (state.flags.soldGame || 0) + g; } }
    if (!state.deco) state.deco = {};
    giveStartSeeds();
    Contest.ensure(state);
    state.dogs.forEach(d => { if (!d.trait) Object.assign(d, Dogs.rollExtras()); });   // 舊存檔補上性格/異色
    { const p = state.flags.pendingDog; delete state.flags.pendingDog; if (p && p.id && !Dogs.owned(state, p.id)) Dogs.addDog(state, p.id, p.extras); }      // 登場畫面還沒看完就關掉遊戲的小狗
    sortStrays();
    if(typeof Ranch!=='undefined')Ranch.restore(state);
    if(typeof Kitchen!=='undefined')Kitchen.restore(state);
    if (!Array.isArray(data.party)) state.party = null;
    Dogs.fixParty(state);
    Dogs.presets(state);
    VillageDays.restore(state);
    for (const k of ['morningOff','eveningOff']) if (state.flags[k]!==true) delete state.flags[k];
    for (const k of ['newsDate','ripeSeen','storySeen']) if(typeof state.flags[k]!=='string'||state.flags[k].length>5000)delete state.flags[k];
    state.grew=Array.isArray(state.grew)?[...new Set(state.grew)].filter(id=>Dogs.owned(state,id)):[];
    const log=state.journal;
    delete state.journal;
    if(log?.date===Wild.dayKey(state)) for(const k of ['fish','harvest','sales','shopping','planted','tended','pests','parkBall','parkFind','butterflies']) {
      if(Number.isInteger(log[k]) && log[k]>0 && log[k]<=100000) record(k,log[k]);
    }
    for (const d of state.dogs) if (d.favorite !== true) delete d.favorite;
    state.dogs.forEach(d => Dogs.restoreDays(d)); // 舊檔從零開始，不從相遇日期推測。
    state.dogs.forEach(d => FieldSkill.restore(d));
    WorkSkill.restore(state);
    Pals.restore(state);
    Yearbook.restore(state);
    state.dogs.forEach(d => {TwigStory.restore(d);PromiseBook.restore(d);});
    if (state.helpers && !Array.isArray(state.helpers)) state.helpers = null;
    // 舊存檔可能缺少值日明細，避免日記或晨間動作讀到無效的小狗。
    const duty=state.help;
    if(duty?.day!==Wild.dayKey(state)||!Array.isArray(duty.by))state.help=null;
    else duty.by=duty.by.filter(row=>Array.isArray(row)&&Dogs.owned(state,row[0])&&
      Number.isInteger(row[1])&&row[1]>0&&row[1]<=state.farm.length);
    if (!state.trail || typeof state.trail !== 'object') state.trail = {};
    if (!data.found && state.dogs.length) { state.found = {}; for (const k in MATERIALS) state.found[k] = 1; state.metSince = [state.year, state.month, state.day]; }      // 更新前的存檔：材料當作都找過；以前沒有記相遇日期，之後的紀念日從這天算
    if (!state.album || typeof state.album !== 'object') state.album = {};
    if (state.flags.tripOpen) { delete state.flags.tripOpen; if (state.hour < C.DAY_END) state.hour += C.ACTION_HOURS; }      // 巡山途中關掉遊戲：東西留著，那 1 小時照扣（不能靠重開重抽）
    Wild.ensure(state); Wild.hunt(state);
    { const old = !state.req; Requests.ensure(state); if (old && state.dogs.length) Requests.add(state); }      // 更新前的存檔：馬上有第一件委託
    Outfits.ensure(state);
    if (typeof Home !== 'undefined') Home.ensure(state);      // 住宅：不認識的家具留著，位置不對的收回倉庫
    if(typeof DogBoard!=='undefined')DogBoard.restore(state);
    if(typeof Butterfly!=='undefined')Butterfly.restore(state);
    if(typeof Life!=='undefined')Life.restore(state);
  }
  // 回傳 'ok'（讀到了）、'none'（本來就沒有存檔，開新遊戲）、'failed'（有存檔但讀不出來，進入還原流程）
  function candidates() {
    // 候選存檔：localStorage 與 IndexedDB 鏡像，較新的排前面；前一個讀不出來就試下一個
    let lsRaw = null, lsTs = 0;
    try { lsRaw = localStorage.getItem(C.SAVE_KEY); lsTs = +localStorage.getItem(C.SAVE_KEY + '_ts') || 0; } catch (e) { /* 不能讀就只看 IndexedDB */ }
    const cands = [];
    if (lsRaw) cands.push({ raw: lsRaw, ts: lsTs });
    if (idbRec && idbRec.raw && idbRec.raw !== lsRaw) cands.push({ raw: idbRec.raw, ts: idbRec.ts || 0 });
    return cands.sort((a,b)=>b.ts-a.ts);
  }
  function load() {
    const cands=candidates();
    if (!cands.length) return 'none';
    let err = null, raw = '';
    const keep = () => { if (canWriteLocal()) try { localStorage.setItem(C.SAVE_KEY + '_broken', raw); } catch (x) { /* 存不下就算了 */ } };
    for (const c of cands) {
      try {
        hydrate(JSON.parse(c.raw));
        if (canWriteLocal()) try {
          const key=C.SAVE_KEY+'_comfort';
          const previous=C.SAVE_KEY+'_promise';
          if (!localStorage.getItem(previous) && !state.farm.some(t=>['pea','carrot','watermelon','cabbage'].includes(t.crop))) localStorage.setItem(previous,c.raw);
          if (!localStorage.getItem(key)) localStorage.setItem(key,c.raw);
        } catch {backupOK=false;}
        last = JSON.stringify(state); bakDay = `${state.year}-${state.month}-${state.day}`;
        if (err) { keep(); rescued = { broken: raw, error: String(err.message || err) }; save(); }      // 壞掉的那份先留底，再用讀得出來的蓋回去
        return 'ok';
      } catch (e) {
        if (e.newer) { recovery = { broken: c.raw, error: e.message, newer: true }; return 'failed'; }      // 存檔比程式新：沒有壞，只是不能用這個舊版頁面玩
        if (!err) { err = e; raw = c.raw; } console.warn('存檔讀取失敗', e);
      }
    }
    keep();
    recovery = { broken: raw, error: String(err && err.message || err) };
    return 'failed';
  }
  // ---------- IndexedDB 鏡像：每次存檔同步寫一份；讀檔時兩邊擇新，互為備援 ----------
  let db = null, idbRec = null;
  const idbOpen = () => new Promise(res => {
    setTimeout(() => res(null), 3000);      // 有些內嵌環境不會回應，別讓遊戲卡在載入
    try { const r = indexedDB.open('dog_story_save', 1); r.onupgradeneeded = () => r.result.createObjectStore('save'); r.onsuccess = () => res(r.result); r.onerror = r.onblocked = () => res(null); }
    catch (e) { res(null); }
  });
  const idbGet = () => new Promise(res => { setTimeout(() => res(null), 3000); try { const q = db.transaction('save').objectStore('save').get(C.SAVE_KEY); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); } catch (e) { res(null); } });
  function writeMirror(t, raw, ts) {
    const store = t.objectStore('save');
    const write = () => store.put({ raw, ts }, C.SAVE_KEY);
    if (!slot?.idbOnly) return write();
    // 無鎖且 localStorage 不可用時，在同一筆交易檢查鏡像的使用權。
    const q = store.get(slot.key);
    q.onsuccess = () => {
      if (q.result === slot.token && canWrite()) write();
      else { t.abort(); pauseSlot(); }
    };
  }
  function mirror(raw, ts) { if (!db) return; try { writeMirror(db.transaction('save', 'readwrite'), raw, ts); } catch (e) { /* 鏡像失敗不影響遊戲 */ } }
  // 寫進 IndexedDB 並等它真的寫完。等太久就中止這筆交易，免得說了失敗之後才寫進去
  const mirrorSure = (raw, ts) => new Promise(res => {
    if (!db) return res(false);
    try {
      const t = db.transaction('save', 'readwrite'), late = setTimeout(() => { try { t.abort(); } catch (e) { res(true); } }, 10000), end = v => { clearTimeout(late); res(v); };
      t.oncomplete = () => end(true); t.onerror = t.onabort = () => end(false); writeMirror(t, raw, ts);
    } catch (e) { res(false); }
  });
  // 開遊戲前先呼叫（在 init 之前）：開 IndexedDB、讀鏡像，並向瀏覽器要求「永久儲存」避免被自動清除
  async function prime() {
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { }); } catch (e) { /* 不支援就算了 */ }
    db = await idbOpen();
    if (db && slot?.idbOnly) {
      const claimed = await new Promise(resolve => {
        try {
          const t = db.transaction('save', 'readwrite');
          t.oncomplete = () => resolve(true);
          t.onabort = t.onerror = () => resolve(false);
          t.objectStore('save').put(slot.token, slot.key);
        } catch { resolve(false); }
      });
      if (!claimed) { pauseSlot(); return; }
    }
    if (db) idbRec = await idbGet();
    for (const {raw} of candidates()) {
      try {
        const data=JSON.parse(raw);
        if (Array.isArray(data?.dogs) && Array.isArray(data.farm)) return data;
      } catch { /* load 會處理壞檔和救援 */ }
    }
  }
  // 大改動（升級住宅）之前，把目前的完整進度另外留一份
  function keepCopy(key) { if (recovery || trial || !canWriteLocal()) return false; try { localStorage.setItem(C.SAVE_KEY + key, JSON.stringify(state)); return true; } catch (e) { return false; } }
  // 備份清單：[{ key, label, raw }]，讀得出來的才列出
  function backups() {
    const out = [];
    for (const b of [...BAKS, '_bakhome','_comfort','_promise','_cloud']) {
      try {
        const raw = localStorage.getItem(C.SAVE_KEY + b); if (!raw) continue;
        const d = JSON.parse(raw); if (!d || !Array.isArray(d.farm) || !Array.isArray(d.dogs)) continue;
        out.push({ key: b, raw, label: `${b === '_cloud' ? '雲端同步時沒選的那份　' : b === '_promise' ? '四季新作物更新前　' : b === '_comfort' ? '首次更新前　' : b === '_bakhome' ? '升級住宅前　' : ''}第${d.year}年 第${d.month}月${d.day}日（${d.dogs.length} 隻小狗、${d.gold || 0} 金幣）` });
      } catch (e) { /* 壞掉的備份不列出 */ }
    }
    return out;
  }
  // 換成另一份進度：先整理、先畫出畫面，都成功才寫入；失敗就退回原本的進度，回傳 false
  function adopt(data) {
    if(recovery?.newer || !canWrite())return false;
    const prev = state; importError = '';
    trial = true;
    try { hydrate(data); emit('init'); }
    catch (e) {
      importError = e.newer ? 'newer' : 'bad'; console.warn('存檔無法載入', e);
      if (state !== prev) { state = prev; try { emit('init'); } catch (x) { console.warn(x); } }
      return false;
    } finally { trial = false; }
    recovery = null; last = ''; bakDay = `${state.year}-${state.month}-${state.day}`; save();
    return true;
  }
  // 還原流程：還沒決定前不寫入主存檔。raw 為 null 表示重新開始
  function resolveRecovery(raw) {
    if (!recovery || recovery.newer || !canWrite()) return false;
    if (raw) { try { return adopt(JSON.parse(raw)); } catch (e) { return false; } }
    state = fresh(); Contest.ensure(state); Wild.ensure(state); giveStartSeeds();
    recovery = null; last = ''; bakDay = `${state.year}-${state.month}-${state.day}`;
    save(); emit('init');
    return true;
  }
  // ---------- 存檔碼（localStorage 不能用時的備案；也可以拿來換裝置） ----------
  function exportCode() { return btoa(unescape(encodeURIComponent(JSON.stringify(state)))); }
  function preview(code) {
    const prev=state;
    importError='bad';
    try {
      hydrate(JSON.parse(decodeURIComponent(escape(atob(code.trim())))));
      const label=summary(state);
      importError='';
      return label;
    } catch(e) {if(e.newer)importError='newer';return null;}
    finally {state=prev;}
  }
  function summary(s=state) {
    const names=s.party.map(id=>DOG_BY_ID[id]?.name).filter(Boolean);
    return dateText(s)+' · '+s.dogs.length+' 隻小狗 · '+s.gold+' 金幣'+(names.length?' · 隨行 '+names.join('、'):'');
  }
  function importCode(code) {
    importError = 'bad';
    try { return adopt(JSON.parse(decodeURIComponent(escape(atob(code.trim()))))); } catch (e) { return false; }
  }
  function giveStartSeeds() {
    if (state.flags.seedsGiven) return;
    for (const k in START_SEEDS) { if (k === 'game') continue; const key = (k in MATERIALS || k === 'treat' || k.includes('_')) ? k : 'seed_' + k; state.inventory[key] = (state.inventory[key] || 0) + START_SEEDS[k]; }
    state.flags.seedsGiven = true;
  }
  function newGame() {
    if(recovery?.newer || !canWrite())return;
    state = fresh(); recovery = null;
    Contest.ensure(state);
    Wild.ensure(state);
    giveStartSeeds();
    save();
    emit('reset');
  }
  function init() {
    if (!canWrite()) return;
    autosave();
    const r = load();
    if (r !== 'ok') { state = fresh(); Contest.ensure(state); Wild.ensure(state); giveStartSeeds(); if (r === 'none') save(); }   // 'failed'：先只放在記憶體裡，等玩家選擇
    emit('init');
  }

  // ---------- 曆法 ----------
  const seasonIndex = (s = state) => Math.floor((s.month - 1) / C.MONTHS_PER_SEASON) % 4;
  const seasonName = (s = state) => C.SEASONS[seasonIndex(s)];
  const monthInSeason = (s = state) => ((s.month - 1) % C.MONTHS_PER_SEASON) + 1;
  const isNight = (s = state) => s.hour >= C.NIGHT_START;
  const dateText = (s = state) => `第${s.year}年 ${seasonName(s)}季${monthInSeason(s)}月${s.day}日`;
  const clockText = (s = state) => String(Math.floor(s.hour)).padStart(2, '0') + ':00';

  function advanceDay() {
    state.day++;
    if (state.day > C.DAYS_PER_MONTH) {
      state.day = 1; state.month++;
      if (state.month > C.MONTHS_PER_YEAR) { state.month = 1; state.year++; }
    }
    state.hour = C.DAY_START;
  }

  // 嘗試消耗 n 小時。回傳 true 表示成功。超過 22:00 的行動不允許。
  function canSpend(n = C.ACTION_HOURS) { return state.hour + n <= C.DAY_END; }
  function spendHours(n = C.ACTION_HOURS) {
    if (!canSpend(n)) return false;
    const wasNight = isNight();
    state.hour += n;
    save();
    emit(!wasNight && isNight() ? 'nightfall' : 'time');
    return true;
  }

  // 睡覺：結算並跳到隔天 06:00
  function record(kind,n) {
    const date=Wild.dayKey(state);
    if(state.journal?.date!==date)state.journal={date};
    state.journal[kind]=(state.journal[kind]||0)+n;
  }
  function recap() {
    const date=Wild.dayKey(state), log=state.journal?.date===date?state.journal:{};
    const dogs=state.dogs.filter(d=>d.togetherLast===date||state.dogDaily[d.id]>0).length;
    const lines=[log.harvest && '收成 '+log.harvest+' 份', log.fish && '釣到 '+log.fish+' 尾魚', dogs && '和 '+dogs+' 隻小狗相處'].filter(Boolean);
    if(log.planted)lines.push('播種 '+log.planted+' 塊');
    if(log.tended)lines.push('照顧 '+log.tended+' 塊田');
    if(log.pests)lines.push('除蟲 '+log.pests+' 處');
    if(log.butterflies)lines.push('捕獲蝴蝶 '+log.butterflies+' 隻');
    if(log.parkBall)lines.push('公園接球 '+log.parkBall+' 次');
    if(log.parkFind)lines.push('公園尋寶成功 '+log.parkFind+' 次');
    if(state.ranch?.care?.day===date)lines.push((state.ranch.care.kind==='graze'?'放牧':'餵養')+' '+state.ranch.care.count+' 隻');
    if(state.kitchen?.day===date && state.kitchen.served.length)lines.push('餐館出餐 '+state.kitchen.served.length+' 份');
    if(log.sales)lines.push('賣出 +'+log.sales+' 金幣');
    if(log.shopping)lines.push('購物 −'+log.shopping+' 金幣');
    if(state.grew?.length)lines.push(state.grew.length+' 隻小狗有了新成長');
    return '晚安 · '+(lines.join('、')||'今天悠閒地過了一天');
  }
  function sleep() {
    if(typeof DogBoard!=='undefined')DogBoard.sync(state,true);
    if(typeof Life!=='undefined')Life.nightly(state);
    if(typeof Meadow!=='undefined')Meadow.record(state);
    delete state.grew;
    delete state.journal;
    Farming.nightly(state);
    if(typeof Ranch!=='undefined')Ranch.nightly(state);
    state.dogDaily = {};
    state.flags.moodDog = null;                       // 許願噴泉：每天早上讓一隻隨機小狗心情大好
    if (state.deco.fountain && state.dogs.length) state.flags.moodDog = state.dogs[Math.floor(Math.random() * state.dogs.length)].id;
    { const L = Pals.night(state); if (L.length) state.flags.newPals = L; else delete state.flags.newPals; }      // 常一起隨行的小狗變成熟伴
    Contest.endOfDay(state);
    advanceDay();
    if(typeof Kitchen!=='undefined')Kitchen.newDay(state);
    if(typeof Meadow!=='undefined')Meadow.deliver(state);
    if (Contest.ensure(state)) state.flags.newTheme = true;
    Wild.ensure(state); Wild.hunt(state);            // 新的挖掘點與山產、小狗尋寶
    state.flags.newReq = (Requests.morning(state) || {}).npc || null;      // 新的村民委託（早上的消息會提到）
    Surprise.morning(state); Memory.morning(state);  // 小狗送禮、相遇紀念日，第一次的記進回憶
    Farming.help(state);                             // 值日小狗先照顧農田
    save();
    emit('newday');
  }


  // ---------- 背包 ----------
  const count = key => state.inventory[key] || 0;
  function addItem(key, n = 1) {
    state.inventory[key] = Math.max(0, count(key) + n);
    save(); emit('inv');
  }

  // ---------- 小狗加成（Step 3 會擴充：選擇出戰小狗、信賴度等） ----------
  // 每隻小狗：{ id, name, fishBox, fishRarity, patrol, farm, trust }
  function activeDog() {
    const d = state.dogs;
    return d.find(x => x.id === state.activeDogId) || d[0] || null;
  }
  // 隊伍能力合併（遞減加總，見 dogs.js 的 PARTY）
  function bonuses() {

    return Dogs.partyStats(state);
  }
  const hasDog = () => state.party.length > 0;

  const api = {
    openSlot, canWrite, canWriteLocal, pauseSlot,
    summary, preview, get backupOK(){return backupOK;}, exportCode, importCode, flush, flushForUpdate, get storageOK() { return storageOK; },
    prime, get recovery() { return recovery; }, get rescued() { return rescued; }, get importError() { return importError; }, backups, keepCopy, resolveRecovery, onStorageFail: fn => failFns.push(fn),
    count, addItem, activeDog, bonuses, hasDog,
    init, newGame, save, commit, onChange, emit,
    get s() { return state; },
    seasonIndex, seasonName, monthInSeason, isNight, dateText, clockText,
    record, recap, canSpend, spendHours, sleep
  };
  return api;
})();
