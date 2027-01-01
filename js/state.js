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
  function pauseSlot(reason) {
    if (slot && !slot.paused) {
      slot.paused = true;
      slot.release?.();
      window.dispatchEvent(new Event('save-slot-paused'));
      slot.notify(reason);
    }
    return false;
  }
  // 撤銷網站權限不代表另一頁已經接手。保留原標記，恢復後仍須重新比對。
  const restricted = () => !!(slot?.noLocal || slot?.noMirror);
  function restrictStorage(field = 'noLocal') {
    if (!slot || slot.paused || slot[field]) return;
    slot[field] = true;
    window.dispatchEvent(new Event('save-slot-paused'));
    storageFns.forEach(fn => fn(storageOK));
  }
  // 有些瀏覽器撤權後仍能讀。同步備份、主檔寫入都要讓介面進入相同的重試流程。
  function localStorageError(e) {
    if (e.name === 'SecurityError') restrictStorage();
  }
  // 沒有 Web Locks 且讀不到本機分頁標記，連鏡像也不能動。
  const missingOwner = () => slot?.fallback && slot.noLocal;
  function canWrite() {
    if (!slot) return true; // 不經瀏覽器啟動流程的規則測試
    if (!slot.ready || slot.paused) return false;
    try {
      // 舊程式沒有分頁鎖。不要等 storage 事件才發現主檔已被別頁改寫。
      if (slot.fallback && localStorage.getItem(slot.key) !== slot.token) return pauseSlot();
      // 同一個網站可能混用 Web Locks 與替代標記。原生鎖擋不住只認標記的分頁。
      if (slot.release && localStorage.getItem(slot.key) !== null) return pauseSlot();
      if (slot.raw !== undefined && localStorage.getItem(C.SAVE_KEY) !== slot.raw) return pauseSlot();
    } catch { restrictStorage(); }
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
      } catch { slot.idbOnly = true; }
    }
    try {
      // 只有拿到原生鎖的新頁可撤下前頁的替代標記。不能沿用它，否則主檔相同時兩頁都能寫。
      if (held && localStorage.getItem(key) !== null) localStorage.removeItem(key);
      slot.raw = localStorage.getItem(C.SAVE_KEY);
    } catch { slot.noLocal = true; }
    if (slot.idbOnly && !slot.noLocal) backupOK = false;
    slot.ready = true;
    window.addEventListener('storage', e => {
      if (e.key === key || e.key === C.SAVE_KEY || e.key === null) canWrite();
    });
    return canWrite();
  }
  // 無法取得本機標記時只在 IndexedDB 交易內寫入，不可拿共用同步碼上傳。
  function canWriteLocal() { return canWrite() && !slot?.idbOnly && !slot?.noLocal; }
  // 重新整理可能中斷非同步鏡像。只認得新版自己寫的主檔，不能單看時間戳或長度。
  function mainStamp(raw, ts) {
    let sum = 2166136261;
    for (let i = 0; i < raw.length; i++) sum = Math.imul(sum ^ raw.charCodeAt(i), 16777619);
    return ts + ':' + raw.length + ':' + (sum >>> 0);
  }
  // 選檔已寫入主檔和備份，尚未完成鏡像時，記住玩家實際看過的兩份鏡像。
  let pendingChoice = false;
  // 連存時只記本頁已排入交易且能核對主檔的鏡像，包含主檔暫時額滿的那一筆。
  const pendingMirrors = new Set();
  function choiceStamp() {
    return [idbRec, protectedRec].map(r => r?.raw ? mainStamp(r.raw, r.ts) : '-').join('|');
  }
  function ownMain(c) {
    if (!slot || slot.idbOnly || c.raw !== slot.raw) return false;
    try {
      const stamp = localStorage.getItem(C.SAVE_KEY + '_stamp'), main = mainStamp(c.raw, c.ts);
      if (stamp === main) return !protectedRec?.unverifiedLocal && idbRec?.raw === protectedRec?.raw;
      if (!stamp?.startsWith(main + '|')) return false;
      const [expected, ...queued] = stamp.slice(main.length + 1).split(',');
      // 撤權前已寫妥主檔的交易，可能在撤權後才完成。兩格原文、時間與排隊紀錄都要吻合。
      pendingChoice = expected === choiceStamp() ||
        (idbRec?.raw && idbRec.raw === protectedRec?.raw &&
          idbRec.ts === protectedRec.ts && queued.includes(mainStamp(idbRec.raw, idbRec.ts)));
      return pendingChoice;
    }
    catch { return false; }
  }
  function writeMain(raw, ts) {
    if (slot?.idbOnly || slot?.noLocal) throw new Error('僅能使用 IndexedDB');
    try { localStorage.setItem(C.SAVE_KEY, raw); }
    catch (e) {
      localStorageError(e);
      throw e;
    }
    if (slot) {
      slot.raw = raw;
      delete slot.restoredMain;
      if (slot.loaded && slot.loaded.after !== raw) delete slot.loaded;
    }
    try {
      localStorage.setItem(C.SAVE_KEY + '_ts', String(ts));
      if (recovery?.tabs) pendingChoice = true;
      // 連存或時鐘倒退時，保留已看到的兩份鏡像及本頁仍在排隊的主檔標記。
      const remember = pendingChoice || pendingMirrors.size > 0 || ts < idbRec?.ts || protectedRec?.unverifiedLocal;
      const seen = remember ? [choiceStamp(), ...Array.from(pendingMirrors, r => r.stamp ??= mainStamp(r.raw, r.ts))] : [];
      localStorage.setItem(C.SAVE_KEY + '_stamp', mainStamp(raw, ts) + (remember ? '|' + seen.join(',') : ''));
    } catch { /* 空間不足時不依賴標記，若有分歧仍需選檔 */ }
  }
  const BAKS = ['_bak', '_bak2', '_bak3'], storageFns = [];
  function setStorageOK(ok) {
    if (ok === storageOK) return;
    storageOK = ok;
    storageFns.forEach(fn => fn(ok));
  }
  function rotateBackups(prev) {
    if (slot?.idbOnly || slot?.noLocal) return;
    try {
      const K = C.SAVE_KEY;
      for (let i = BAKS.length - 1; i > 0; i--) { const v = localStorage.getItem(K + BAKS[i - 1]); if (v) localStorage.setItem(K + BAKS[i], v); }
      localStorage.setItem(K + BAKS[0], prev);
    } catch (e) { backupOK=false; }
  }
  function snapshot() {
    if(typeof Meadow!=='undefined')Meadow.settle(state);
    if(typeof DogBoard!=='undefined')DogBoard.sync(state);
    return JSON.stringify(state);
  }
  function save() {
    if (recovery || trial || committing || !canWrite()) return;
    if (missingOwner()) { setStorageOK(false); return; }
    const raw = snapshot(), day = `${state.year}-${state.month}-${state.day}`;
    const ts = Date.now();
    try {
      if (bakDay && bakDay !== day && last) rotateBackups(last);
      writeMain(raw, ts); setStorageOK(true);
    }
    catch { if (!slot?.noLocal) backupOK=false; if (!db) setStorageOK(false); }
    last = raw; bakDay = day;
    if ((!backupOK || slot?.noLocal) && db) {
      mirrorSure(raw,ts).then(ok=>{
        if(last!==raw)return;
        setStorageOK(ok || (()=>{try{return localStorage.getItem(C.SAVE_KEY)===raw;}catch{return false;}})());
      });
    } else mirror(raw, ts);
  }
  // 要「全部成功或完全不變」的改動（買房、套用布置）：先改、馬上寫入並確認寫得進去，寫不進去就還原。
  // apply(state) 改資料並回傳「怎麼還原」的函式。回傳 'ok'、'fail'（已還原）、'busy'（上一筆還沒寫完）
  let committing = false;
  async function commit(apply) {
    if (committing) return 'busy'; if (recovery || trial || !canWrite() || missingOwner()) return 'fail';
    committing = true; let undo = null;
    function restoreLog(){
      if(careers===undefined)delete owner.careers;else owner.careers=careers;
      if(accounts===undefined)delete owner.accounts;else owner.accounts=accounts;
      if(outings===undefined)delete owner.outings;else owner.outings=outings;
      if(previous===undefined)delete owner.farmLog;else owner.farmLog=previous;
    }
    const owner=state, previous=state.farmLog, outings=state.outings,accounts=state.accounts,careers=state.careers;
    let stored=false;
    try {
      const target = state;
      const oldLog=typeof Meadow!=='undefined'?{...Meadow.ledger(state)}:null;
      const oldBoard=target.dogBoard,oldAgenda=target.agenda;
      const finishLog=typeof FarmLog!=='undefined'?FarmLog.capture(state):null;
      const recordMoney=typeof Books!=='undefined'?Books.begin(state):null;
      const recordWork=typeof Rota!=='undefined'?Rota.capture(state):null;
      const revert=apply(state);if(!revert)return 'fail';
      undo=()=>{revert();if(oldAgenda!==undefined)target.agenda=oldAgenda;if(oldLog)target.meadow.log=oldLog;if(oldBoard)target.dogBoard=oldBoard;else delete target.dogBoard};
      if(Array.isArray(oldAgenda)&&state.agenda===oldAgenda&&typeof Schedule!=='undefined'){
        const rows=Schedule.rows(state);
        if(rows.length===oldAgenda.length&&rows.some((t,i)=>t.done&&!oldAgenda[i].done))state.agenda=rows;
      }
      recordMoney?.();recordWork?.();
      finishLog?.();
      if(oldLog)Meadow.settle(state);
      if(typeof DogBoard!=='undefined')DogBoard.sync(state);
      const raw = JSON.stringify(state), day = `${state.year}-${state.month}-${state.day}`, ts = Date.now(), K = C.SAVE_KEY; let ok = false;
      try { if (bakDay && bakDay !== day && last) rotateBackups(last); writeMain(raw, ts); ok = localStorage.getItem(K) === raw; } catch (e) { /* 改看 IndexedDB */ }
      if (ok) mirror(raw, ts); else ok = await mirrorSure(raw, ts);
      if (!ok) { undo(); undo = null; restoreLog(); emit('inv'); return 'fail'; }
      stored=true;undo = null; if (state === target) { last = raw; bakDay = day; setStorageOK(true); } emit('inv'); return 'ok';
    } catch (e) { console.warn('寫入失敗，已還原', e); if (undo) undo(); return 'fail'; }
    finally {
      if(!stored)restoreLog();
      if(typeof Books!=='undefined')Books.cancel(owner);
      committing = false;
      // 交易中不更換連線，交付或復原後再處理期間收到的授權通知。
      if (restricted()) resumeStorage();
    }
  }
  // 保留既有規則對同一個 state 的操作，只複製本次會寫入的欄位。
  // 節點、讀檔或分頁變動後，舊操作不可套用到另一份進度。
  async function change(owner, keys, apply) {
    let value;
    const status = await api.commit(s => {
      if (owner !== s) return;
      const whole = keys === null;
      const original = whole && Object.getOwnPropertyDescriptors(s);
      if (whole) keys = Object.keys(s);
      const old = new Map(), copy = {};
      for (const key of keys) if (Object.hasOwn(s, key)) {
        const v = s[key];
        old.set(key, v);
        if (v && typeof v === 'object') copy[key] = JSON.parse(JSON.stringify(v));
      }
      const log = s.meadow?.log && {...s.meadow.log};
      const undo = () => {
        if (whole) {
          // 雲端與分頁會比對序列化原文，跨日刪掉的欄位也要回到原來順序。
          for (const key of Object.keys(s)) delete s[key];
          Object.defineProperties(s,original);
          if (log) s.meadow.log = log;
          return;
        }
        for (const key of keys) {
          if (old.has(key)) s[key] = old.get(key);
          else delete s[key];
        }
        if (log) s.meadow.log = log;
      };
      try {
        Object.assign(s, copy);
        value = apply(s);
        if (!value || !Number.isSafeInteger(s.gold) || s.gold < 0 ||
            (old.has('inventory') && Object.values(s.inventory).some(n => !Number.isSafeInteger(n) || n < 0))) {
          undo(); return;
        }
        return undo;
      } catch (e) { undo(); throw e; }
    });
    return status === 'ok' && owner === state ? value : null;
  }
  // 一次工作第一份成果就連同工時與隨行紀錄保存，後續同一批田地不再扣時。
  function work(owner, start, fields, apply, paid = false) {
    const keys = paid ? fields : [...fields, 'hour','dogs','grew'];
    return change(owner, keys, s => {
      if (s.hour !== start + (paid ? C.ACTION_HOURS : 0) || (!paid && !canSpend())) return;
      const result = apply(s);
      if (result && !paid) {
        for (const id of s.party) Dogs.together(s, id);
        s.hour += C.ACTION_HOURS;
      }
      return result;
    });
  }
  // 兩個位置都沒寫成時，記憶體裡的同一份進度仍須重試。save 會重新檢查分頁使用權。
  function flush() { if (state && !recovery && !committing && (!storageOK || JSON.stringify(state) !== last)) api.save(); }
  // 只在玩家選擇更新時確認落盤。沿用平時的存檔路徑，不強制重寫閒置分頁。
  async function flushForUpdate() {
    if (restricted()) await resumeStorage();
    if (!state || recovery || trial || committing || !canWrite()) return false;
    flush();
    const raw = JSON.stringify(state);
    if (last !== raw) return false;
    try { if (localStorage.getItem(C.SAVE_KEY) === raw) return true; } catch { /* 檢查鏡像 */ }
    const record = db && await idbGet();
    return record?.raw === raw && canWrite() && !committing && !trial && !recovery && JSON.stringify(state) === raw;
  }
  function autosave() {
    const resume = async () => {
      if (!canWrite()) return;
      if (restricted()) return resumeStorage();
      // 回到前景或重連時，先核對是否有其他頁只接手鏡像，不等同步回覆或下一次存檔。
      if (db && state && !recovery && !trial && !committing && !await checkStorage(db)) return;
      if (!storageOK) flush();
    };
    window.addEventListener('pageshow', resume);
    window.addEventListener('online', resume);
    document.addEventListener('freeze', flush);
    window.addEventListener('pagehide', flush); window.addEventListener('beforeunload', flush);
    // 往返快取會保留整個舊頁的記憶體。返回時必須重新讀檔。
    window.addEventListener('pagehide', e => { if (e.persisted) pauseSlot(); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) flush(); else resume(); });
    window.addEventListener('focus', resume);
    setInterval(() => {
      if (restricted() && !document.hidden) resumeStorage();
      flush();
    }, 20000);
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
      if(typeof Books!=='undefined')Books.validate(data);
      if(typeof Rota!=='undefined')Rota.validate(data);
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
    if(state.checkedShelf!==undefined)state.checkedShelf=Array.isArray(state.checkedShelf)?state.checkedShelf.filter(k=>typeof k==='string'):[];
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
    if(typeof FarmLog!=='undefined')FarmLog.restore(state);
  }
  // 回傳 'ok'（讀到了）、'none'（本來就沒有存檔，開新遊戲）、'failed'（有存檔但讀不出來，進入還原流程）
  function candidates() {
    // 候選存檔：localStorage 與 IndexedDB 鏡像，較新的排前面；前一個讀不出來就試下一個
    let lsRaw = null, lsTs = 0;
    if (!slot?.noLocal) try { lsRaw = localStorage.getItem(C.SAVE_KEY); lsTs = +localStorage.getItem(C.SAVE_KEY + '_ts') || 0; } catch (e) { /* 不能讀就只看 IndexedDB */ }
    const cands = [];
    if (lsRaw) cands.push({ raw: lsRaw, ts: lsTs });
    if (idbRec && idbRec.raw && idbRec.raw !== lsRaw) cands.push({ raw: idbRec.raw, ts: idbRec.ts || 0 });
    return cands.sort((a,b)=>b.ts-a.ts);
  }
  function load() {
    const cands=candidates();
    // 即使兩個一般位置都空了，也不能用新開局覆蓋僅剩的保護檔。
    if (!cands.length && protectedRec?.raw) cands.push(protectedRec);
    if (!cands.length) return 'none';
    // 時鐘倒退時，舊頁剛改寫的進度也可能排在第二。新版寫鏡像必定同時更新保護檔。
    // 若第二份是主檔，先比對上次標記，避免把容量不足留下的舊主檔當成另一頁進度。
    const previousMain = cands.length === 2 && protectedRec?.previousMain && protectedRec.raw === idbRec?.raw &&
      cands.find(c => c.raw !== protectedRec.raw && protectedRec.previousMain === mainStamp(c.raw, c.ts));
    if (previousMain) {
      // 主檔因空間不足未更新，兩份鏡像都已提交。只略過當時核對過的那份舊主檔。
      if (previousMain === cands[0]) cands.reverse();
    } else if (cands.length === 2 && cands[0].raw === protectedRec?.raw) {
      const other = cands[1];
      if (other.raw === idbRec?.raw) {
        if (!ownMain(cands[0])) cands.reverse();
      } else {
        // 較早的時間可能是裝置校時造成。標記缺失或無法讀取時，留下兩份讓玩家選擇。
        let stamp;
        try { stamp = localStorage.getItem(C.SAVE_KEY + '_stamp'); } catch { /* 視同沒有標記 */ }
        if (protectedRec.unverifiedLocal || stamp !== mainStamp(other.raw, other.ts)) cands.reverse();
      }
    }
    // 舊分頁可能剛寫入時間較晚的舊格式，不能因此蓋掉另一份較新版本。
    const otherCopies = new Set([cands[1]?.raw, protectedRec?.raw]);
    otherCopies.delete(cands[0].raw); // 第一份由 hydrate 檢查
    for (const copy of otherCopies) {
      if (!copy) continue;
      try {
        if (Number(JSON.parse(copy)?.version) > SAVE_VERSION) {
          recovery = {newer:true, error:'這份存檔來自比較新的遊戲版本'};
          return 'failed';
        }
      } catch { /* 壞檔交給下方救援 */ }
    }
    let err = null, raw = '';
    const keep = () => { if (canWriteLocal()) try { localStorage.setItem(C.SAVE_KEY + '_broken', raw); } catch (x) { /* 存不下就算了 */ } };
    for (const c of cands) {
      try {
        hydrate(JSON.parse(c.raw));
        // 舊頁即使只寫成功主檔或鏡像，也能取得較晚的時間戳。先讓玩家選擇。
        const confirmed = (protectedRec?.raw !== c.raw || idbRec?.raw !== c.raw) && ownMain(c);
        // 保護檔被清除時，主檔和鏡像仍可能分別來自兩個分頁。先保留兩份，不能只按時間取捨。
        const peer = protectedRec?.raw || (!err && cands[1]?.raw);
        if (!confirmed && peer && peer !== c.raw) {
          const current = state;
          try {
            hydrate(JSON.parse(peer));
            if (err) keep();
            const tabs = {protected: peer, other: c.raw};
            // 等待選檔期間舊頁又只寫了一邊，三個位置可能各有一份進度。
            const extra = cands.find(x => x !== c && x.raw !== peer);
            if (extra && !err) {
              try { hydrate(JSON.parse(extra.raw)); tabs.extra = extra.raw; }
              catch { /* 不提供無法載入的選項 */ }
            }
            recovery = {tabs, split: cands.length > 1, missingProtection: !protectedRec?.raw};
            return 'failed';
          } catch (e) {
            if (e.newer) { recovery = {newer:true, error:e.message}; return 'failed'; }
          } finally { state = current; }
        }
        if (canWriteLocal()) try {
          const key=C.SAVE_KEY+'_comfort';
          const previous=C.SAVE_KEY+'_promise';
          if (!localStorage.getItem(previous) && !state.farm.some(t=>['pea','carrot','watermelon','cabbage'].includes(t.crop))) localStorage.setItem(previous,c.raw);
          if (!localStorage.getItem(key)) localStorage.setItem(key,c.raw);
        } catch {backupOK=false;}
        // 只寫鏡像的分頁離開後，正常重開時補回主檔。沿用原文和時間，不把整理讀檔當成新進度。
        if (!err && previousMain && previousMain.raw === slot?.raw) {
          // 空間仍不足時保留已核對的舊主檔標記。其後即使撤權，重開仍能核對原文與時間。
          slot.restoredMain = protectedRec.previousMain;
          if (canWriteLocal()) try { writeMain(c.raw, c.ts); } catch { backupOK = false; }
        }
        last = JSON.stringify(state); bakDay = `${state.year}-${state.month}-${state.day}`;
        // 讀檔整理會補上隊伍、年鑑等預設值。只記住這一次正常讀檔前後的完整配對。
        if (slot && !err && c.raw === slot.raw && c.raw !== last) slot.loaded = {before:c.raw, after:last};
        if (err) { keep(); rescued = { broken: raw, error: String(err.message || err) }; save(); }      // 壞掉的那份先留底，再用讀得出來的蓋回去
        else if (c === protectedRec || (slot?.raw === null && canWriteLocal())) save();
        else if (confirmed || (cands.length === 1 && (!protectedRec?.raw || !idbRec?.raw))) mirror(c.raw, c.ts);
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
  let db = null, idbRec = null, protectedRec = null, tabMirror = null, mirrorClosed = false;
  const idbOpen = () => new Promise(res => {
    let finished = false;
    const finish = value => {
      if (finished) { value?.close(); return; }
      finished = true; clearTimeout(timer); res(value);
    };
    const timer = setTimeout(() => finish(null), 3000);
    try {
      const r = indexedDB.open('dog_story_save', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('save');
      r.onsuccess = () => {
        const connection = r.result;
        const closed = allowRebuild => {
          if (db !== connection) return;
          mirrorClosed = allowRebuild;
          restrictStorage('noMirror');
        };
        // 不阻擋其他頁刪除或升級。升級時不能用舊格式自建資料。
        connection.onversionchange = e => { connection.close(); closed(e.newVersion === null); };
        connection.onclose = () => closed(true);
        finish(connection);
      };
      r.onerror = r.onblocked = () => finish(null);
    }
    catch (e) { finish(null); }
  });
  function mirrorTransaction(connection = db, mode = 'readwrite') {
    try { return connection.transaction('save', mode); }
    catch (e) {
      if (connection === db && (e.name === 'InvalidStateError' || e.name === 'SecurityError')) restrictStorage('noMirror');
      throw e;
    }
  }
  const idbGet = (key = C.SAVE_KEY) => new Promise(res => { setTimeout(() => res(null), 3000); try { const q = mirrorTransaction(db,'readonly').objectStore('save').get(key); q.onsuccess = () => res(q.result || null); q.onerror = () => res(null); } catch (e) { res(null); } });
  // storage 事件看不到別頁只寫入 IndexedDB。每次在同一筆讀寫交易核對兩份內容，
  // 上一筆確實完成後才更新比對依據，這樣連續存檔和中止重試也能分辨。
  function checkedMirror(t, write, reason) {
    const store = t.objectStore('save');
    const reopening = reason === 'storage' && mirrorClosed;
    // 另一個不支援 Web Locks 的頁面可能只在新資料庫留下寫入標記。
    const owner = slot ? store.get(slot.key) : null;
    const backup = reopening && store.get(C.SAVE_KEY + '_tabMirror');
    const main = store.get(C.SAVE_KEY), safe = store.get(C.SAVE_KEY + '_protected');
    safe.onsuccess = () => {
      // 只在整個連線失效後重建。一般遊玩中少了一筆，仍走下方的衝突保護。
      if (reopening && main.result === undefined && safe.result === undefined && slot.raw && !slot.idbOnly) {
        try {
          if (!canResume()) { t.abort(); return; }
          // noLocal 可能仍記著撤權前的狀態。直接重讀主檔和標記，拒絕讀取時中止，等下次重試。
          if (!canWrite() || owner.result !== undefined || (slot.fallback && localStorage.getItem(slot.key) !== slot.token) ||
              localStorage.getItem(C.SAVE_KEY) !== slot.raw) { t.abort(); pauseSlot('storage'); return; }
          // 主檔可能還寫不回去。兩份已提交的鏡像若都指向這份舊主檔，第一筆交易就保留還原進度。
          const ts = +localStorage.getItem(C.SAVE_KEY + '_ts') || 0;
          const prior = protectedRec?.previousMain;
          const paired = prior && prior === idbRec?.previousMain && protectedRec.raw === idbRec.raw &&
            protectedRec.ts === idbRec.ts;
          // 原文相同但時間已被改過時，不能沿用舊標記或覆蓋任一方。等重建提交後停寫，重開再選。
          const conflict = paired && prior !== mainStamp(slot.raw, ts);
          if (paired) putMirror(t, protectedRec.raw, protectedRec.ts, {previousMain:prior, conflict});
          else putMirror(t, slot.raw, ts || Date.now());
          write(store, {backup:backup.result, conflict});
        } catch { t.abort(); }
        return;
      }
      if (!canWrite() || (owner && owner.result !== slot.mirrorOwner) ||
          main.result?.raw !== idbRec?.raw || safe.result?.raw !== protectedRec?.raw) {
        t.abort(); pauseSlot(reason); return;
      }
      if (missingOwner() && reason !== 'storage') { t.abort(); return; }
      try { write(store); } catch { try { t.abort(); } catch {} }
    };
  }
  // 單獨改寫鏡像或接手鏡像的分頁不會觸發 storage 事件。選檔與恢復權限共用核對。
  function checkStorage(connection, resume) {
    return new Promise(resolve => {
      try {
        const t = mirrorTransaction(connection, resume ? 'readwrite' : 'readonly');
        const timer = setTimeout(() => { try { t.abort(); } catch {} }, 5000);
        t.onabort = () => { clearTimeout(timer); resolve(false); };
        checkedMirror(t, (store, rebuilt) => {
          if (!rebuilt) resume?.();
          // 重建時等 putMirror 的完成通知，先換好比對依據再啟用新連線。
          t.oncomplete = () => {
            clearTimeout(timer);
            if (rebuilt) {
              slot.mirrorOwner = undefined;
              tabMirror = rebuilt.backup || null;
              if (rebuilt.conflict) { pauseSlot('storage'); resolve(false); return; }
              try { if (canWrite()) resume(); }
              catch { restrictStorage(); resolve(false); return; }
            }
            resolve(true);
          };
        }, resume ? 'storage' : undefined);
      } catch { resolve(false); }
    });
  }
  async function verifyWriter() {
    return canWriteLocal() && !restricted() && (!db || await checkStorage(db)) && canWriteLocal() && !restricted();
  }
  // 上傳回覆前換檔，可能來不及補寫同步紀錄就關頁。標記跟兩份鏡像一起提交，
  // 只記連線代號和原修訂，不在鏡像另存同步碼，也不放進玩家可匯出的存檔。
  let uploading = null, syncReview = null, alternateReview = null;
  // 只修復了其中一份鏡像時，另一份仍可能帶著舊連線的標記。核對成功才統一兩份。
  function matchesSyncReview(dev, rev, at) {
    const matches = marker => marker && marker.dev === dev && marker.rev === rev && marker.at === at;
    if (!matches(syncReview)) {
      if (!matches(alternateReview)) return false;
      syncReview = alternateReview;
    }
    alternateReview = null;
    return true;
  }
  function trackUpload(source, dev, rev, at) {
    const task = uploading = {source, marker:{dev,rev,at}};
    return () => { if (uploading === task) uploading = null; };
  }
  // 還原第一格同步備份會補齊舊欄位。只供備份輪替辨認原文，不作同步或選檔依據。
  let restoredBackup = null;
  async function backupId(raw) {
    if (!raw) return;
    try {
      const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
      return btoa(String.fromCharCode(...new Uint8Array(bytes)));
    } catch { /* 無法核對時照常保留兩份不同原文 */ }
  }
  function putMirror(t, raw, ts, {previousMain, conflict, origin} = {}) {
    const store = t.objectStore('save'), record = {raw,ts};
    if (uploading && uploading.source !== state) {
      syncReview = uploading.marker;
      alternateReview = null;
    }
    if (syncReview) record.syncReview = syncReview;
    // 原地存檔或補回一份鏡像時，只有完整進度不變才沿用已核對的還原來源。
    let source = null;
    if (origin?.id && origin.raw !== raw) source = {id:origin.id, before:origin.raw, after:raw};
    else if (!origin && restoredBackup?.after === raw) source = restoredBackup;
    if (source) record.backupId = source.id;
    // 從未核對過主檔就不能略過選擇。已核對的標記也只對同一份舊主檔有效。
    if (conflict) record.unverifiedLocal = true;
    else if (slot?.noLocal && slot.restoredMain && slot.raw !== raw) record.previousMain = slot.restoredMain;
    else if (slot?.noLocal) record.unverifiedLocal = true;
    else if (previousMain) record.previousMain = previousMain;
    // 尚未讀到同步紀錄就續存時，保留兩份候選，避免先寫入的舊標記遮住有效標記。
    const main = alternateReview ? {...record, syncReview:alternateReview} : record;
    store.put(main, C.SAVE_KEY);
    store.put(record, C.SAVE_KEY + '_protected');
    t.addEventListener('complete', () => {
      idbRec = main; protectedRec = record;
      restoredBackup = source;
      pendingChoice = false;
    });
  }
  function previousMainStamp(raw) {
    if (!slot?.raw || slot.raw === raw || slot.noLocal) return;
    try { return mainStamp(slot.raw, +localStorage.getItem(C.SAVE_KEY + '_ts') || 0); }
    catch { restrictStorage(); }
  }
  function writeMirror(t, raw, ts) {
    // 在排入交易時記下未更新的主檔，不能把排隊期間另一筆成功寫入的主檔當成舊檔。
    const previousMain = previousMainStamp(raw);
    if (slot && (slot.raw === raw || previousMain) && !slot.noLocal && !slot.idbOnly) {
      const entry = {raw, ts}, done = () => pendingMirrors.delete(entry);
      pendingMirrors.add(entry);
      t.addEventListener('complete', done);
      t.addEventListener('abort', done);
    }
    checkedMirror(t, () => putMirror(t, raw, ts, {previousMain}));
  }
  function mirror(raw, ts) { if (!db) return; try { writeMirror(mirrorTransaction(), raw, ts); } catch (e) { /* 鏡像失敗不影響遊戲 */ } }
  // 寫進 IndexedDB 並等它真的寫完。等太久就中止這筆交易，免得說了失敗之後才寫進去
  const mirrorSure = (raw, ts) => new Promise(res => {
    if (!db) return res(false);
    try {
      const t = mirrorTransaction(), late = setTimeout(() => { try { t.abort(); } catch (e) { res(true); } }, 10000), end = v => { clearTimeout(late); res(v); };
      t.oncomplete = () => end(true); t.onerror = t.onabort = () => end(false); writeMirror(t, raw, ts);
    } catch (e) { res(false); }
  });
  // 權限恢復不是新開分頁。先核對原本看不到的存檔，不搶別頁的標記。
  let resuming = null, resumeAgain = false;
  const canResume = () => restricted() && !slot.paused && state && !recovery && !committing && !trial;
  function resumeStorage() {
    if (!canResume()) return;
    // 上一筆讀寫已被拒絕，但交易還沒結束時可能剛好恢復權限。合併通知，失敗才補查。
    if (resuming) { resumeAgain = true; return resuming; }
    resuming = (async () => {
      try {
        do {
          resumeAgain = false;
          await verifyStorage();
        } while (resumeAgain && canResume());
      } finally { resuming = null; }
    })();
    return resuming;
  }
  async function verifyStorage() {
    try { localStorage.getItem(C.SAVE_KEY); } catch { return; }
    // 撤權後原本的連線可能已被瀏覽器關閉。用新連線驗證，通過才替換。
    const connection = await idbOpen();
    // 兩處原先都不可讀時，不能先寫一份帶有新版標記的主檔，否則可能蓋掉稍後才可讀的鏡像。
    if (!connection) return;
    const resume = () => {
      if (!canResume()) return;
      const raw = localStorage.getItem(C.SAVE_KEY);
      if (slot.raw !== undefined ? raw !== slot.raw : raw !== null && raw !== idbRec?.raw)
        return pauseSlot('storage');
      // 重建排入後，另一頁仍可能只更新主檔時間。提交完成後、補寫前再核對舊主檔；
      // 若第一次讀取被拒，下一次恢復也必須通過相同核對。
      const prior = protectedRec?.previousMain;
      if (mirrorClosed && raw && raw !== protectedRec?.raw && prior && prior === idbRec?.previousMain &&
          prior !== mainStamp(raw, +localStorage.getItem(C.SAVE_KEY + '_ts') || 0))
        return pauseSlot('storage');
      if (slot.idbOnly) {
        const owner = localStorage.getItem(slot.key);
        if (owner && owner !== slot.token) return pauseSlot();
        localStorage.setItem(slot.key, slot.token);
        if (localStorage.getItem(slot.key) !== slot.token) return pauseSlot();
        slot.fallback = true;
      }
      db?.close();
      db = connection;
      mirrorClosed = false;
      slot.raw = raw;
      slot.noLocal = slot.noMirror = slot.idbOnly = false;
      const wasSaved = storageOK;
      save();
      if (wasSaved && storageOK && !restricted()) storageFns.forEach(fn => fn(true));
    };
    try { await checkStorage(connection, resume); }
    finally { if (connection !== db) connection.close(); }
  }
  // 等候玩家選檔時，state 可能只是暫用的新開局。只讀取新庫，不能走一般恢復流程的 save()。
  const lostLocal = () => !!(slot?.noLocal && slot.raw !== undefined && !slot.idbOnly);
  async function recheckRecovery() {
    const rc = recovery;
    if (!rc) { await resumeStorage(); return verifyWriter(); }
    const reopening = !!slot?.noMirror;
    if (!reopening && !lostLocal()) return verifyWriter();
    if ((reopening && !mirrorClosed) || rc.newer || rc.linkBlocked || slot.idbOnly || slot.raw === undefined || !canWrite()) return false;
    // 開局時 IndexedDB 可能也被拒絕。首次連上仍須逐筆核對，不視為已知的空庫重建。
    const connection = db && !reopening ? db : await idbOpen();
    if (!connection) return false;
    try {
      return await new Promise(resolve => {
        const t = mirrorTransaction(connection,'readonly'), store = t.objectStore('save');
        const owner = store.get(slot.key), main = store.get(C.SAVE_KEY);
        const safe = store.get(C.SAVE_KEY + '_protected'), backup = store.get(C.SAVE_KEY + '_tabMirror');
        const timer = setTimeout(() => { try { t.abort(); } catch {} }, 5000);
        t.onabort = () => { clearTimeout(timer); resolve(false); };
        t.oncomplete = () => {
          clearTimeout(timer);
          if (recovery !== rc || !!slot.noMirror !== reopening || (reopening && !mirrorClosed) || !canWrite()) return resolve(false);
          // 核對按鈕也能接續剛恢復的網站權限。先確認原寫入者與主檔，不能只清除拒絕標記。
          try {
            const expected = slot.fallback ? slot.token : null;
            if (localStorage.getItem(slot.key) !== expected || localStorage.getItem(C.SAVE_KEY) !== slot.raw) {
              pauseSlot('storage'); resolve(false); return;
            }
          } catch { restrictStorage(); resolve(false); return; }
          // 單純恢復本機權限時，舊庫的寫入標記和鏡像即使變成空白也算衝突。
          const empty = reopening && main.result === undefined && safe.result === undefined;
          if (((!reopening || owner.result !== undefined) && owner.result !== slot.mirrorOwner) ||
              (!empty && (main.result?.raw !== idbRec?.raw || safe.result?.raw !== protectedRec?.raw))) {
            pauseSlot('storage'); resolve(false); return;
          }
          // 保留原選檔畫面中的快照供選擇或下載。已消失的自動備份則從清單移除。
          db = connection;
          slot.mirrorOwner = owner.result;
          idbRec = main.result; protectedRec = safe.result; tabMirror = backup.result;
          mirrorClosed = slot.noMirror = slot.noLocal = false;
          storageFns.forEach(fn => fn(storageOK));
          resolve(true);
        };
      });
    } catch { return false; }
    finally { if (connection !== db) connection.close(); }
  }
  // 開遊戲前先呼叫（在 init 之前）：開 IndexedDB、讀鏡像，並向瀏覽器要求「永久儲存」避免被自動清除
  async function prime() {
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { }); } catch (e) { /* 不支援就算了 */ }
    db = await idbOpen();
    // 前頁撤權時看不到本機標記，仍可能只寫鏡像。替代鎖的接手也必須在鏡像留下同一個標記。
    // 原生鎖只在開局撤下前頁的標記，權限恢復時仍須核對原值，不能重新搶回。
    const previousWriter = db && slot?.release ? await idbGet(slot.key) : null;
    if (db && slot && (slot.token || previousWriter != null)) {
      const claimed = await new Promise(resolve => {
        try {
          const t = db.transaction('save', 'readwrite');
          t.oncomplete = () => resolve(true);
          t.onabort = t.onerror = () => resolve(false);
          const store = t.objectStore('save');
          const owner = store.get(slot.key);
          owner.onsuccess = () => {
            if (!canWrite() || missingOwner()) { t.abort(); return; }
            if (slot.token) store.put(slot.token, slot.key);
            else if (owner.result === previousWriter) store.delete(slot.key);
            else t.abort();
          };
        } catch { resolve(false); }
      });
      if (!claimed) { pauseSlot(); return; }
      slot.mirrorOwner = slot.token;
    }
    if (db) [idbRec, protectedRec, tabMirror] = await Promise.all([
      idbGet(), idbGet(C.SAVE_KEY + '_protected'), idbGet(C.SAVE_KEY + '_tabMirror')
    ]);
    syncReview = protectedRec?.syncReview || idbRec?.syncReview || null;
    alternateReview = protectedRec?.syncReview && idbRec?.syncReview || null;
    restoredBackup = null;
    // 少一份鏡像時，主檔必須與僅存的鏡像逐字相符。兩份存在但彼此不符時不能猜。
    const copy = idbRec || protectedRec;
    const agrees = idbRec && protectedRec
      ? idbRec.raw === protectedRec.raw && idbRec.backupId === protectedRec.backupId
      : copy?.raw === slot?.raw;
    if (copy?.backupId && agrees) {
      try {
        const before = localStorage.getItem(C.SAVE_KEY + '_cloud');
        if (await backupId(before) === copy.backupId) restoredBackup = {id:copy.backupId, before, after:copy.raw};
      } catch { /* 無法讀取就不沿用 */ }
    }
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
    const labels = {
      _beforeChange:'取代進度前',_beforeRoom:'住宅方案變更前',_protected:'新版保護的進度', _bakhome:'升級住宅前', _comfort:'首次更新前',
      _promise:'四季新作物更新前', _cloud:'雲端同步時沒選的那份',
      _cloud2:'上一次雲端同步保留的進度',
      _tab:'分頁衝突時沒選的那份', _tab2:'分頁衝突時保留的第二份', _tabMirror:'分頁衝突時保留的鏡像'
    };
    const keys = [...BAKS, '_beforeChange','_beforeRoom','_bakhome','_comfort','_promise','_cloud','_cloud2','_tab','_tab2','_tabMirror'];
    if (recovery && !recovery.tabs && !recovery.newer) keys.unshift('_protected');
    for (const b of keys) {
      try {
        let raw = b === '_protected' ? protectedRec?.raw : b === '_tabMirror' ? tabMirror?.raw : localStorage.getItem(C.SAVE_KEY + b);
        if (!raw) continue;
        // 輪替兩格之間關頁：只在兩格都還是暫存所指的原文時讀回舊格。預覽與還原都不改寫備份。
        if (b === '_cloud2' && raw === localStorage.getItem(C.SAVE_KEY + '_cloud')) {
          const interrupted = JSON.parse(localStorage.getItem(C.SAVE_KEY + '_cloudPending'));
          if (interrupted?.prior !== raw || typeof interrupted.previous !== 'string' || interrupted.previous === raw) continue;
          raw = interrupted.previous;
        }
        const d = JSON.parse(raw); if (!d || !Array.isArray(d.farm) || !Array.isArray(d.dogs)) continue;
        out.push({ key: b, raw, label: `${labels[b] ? labels[b] + '　' : ''}第${d.year}年 第${d.month}月${d.day}日（${d.dogs.length} 隻小狗、${d.gold || 0} 金幣）` });
      } catch (e) { /* 壞掉的備份不列出 */ }
    }
    return out;
  }
  // 換成另一份進度：先整理、先畫出畫面，都成功才寫入；失敗就退回原本的進度，回傳 false
  function adopt(data, verifyMain = false, choiceTx = null, origin) {
    if(recovery?.newer || trial || committing || !canWrite())return false;
    const prev = state; importError = '';
    trial = true;
    try {
      hydrate(data); emit('init');
      // 分頁選檔及雲端接檔依賴本機備份與修訂紀錄。主檔未寫妥前，保留選項與原進度。
      if (verifyMain) {
        const raw = snapshot(), ts = Date.now();
        importError = 'store';
        if (!canWriteLocal()) throw new Error('分頁已停止寫入');
        writeMain(raw, ts);
        if (localStorage.getItem(C.SAVE_KEY) !== raw) throw new Error('主檔未寫入');
        if (choiceTx) {
          try { putMirror(choiceTx, raw, ts, {origin}); } catch { try { choiceTx.abort(); } catch {} }
        } else mirror(raw, ts);
        last = raw; setStorageOK(true); importError = '';
      }
    }
    catch (e) {
      if (!importError) importError = e.newer ? 'newer' : 'bad';
      console.warn('存檔無法載入', e);
      if (state !== prev) { state = prev; try { emit('init'); } catch (x) { console.warn(x); } }
      return false;
    } finally { trial = false; }
    recovery = null; bakDay = `${state.year}-${state.month}-${state.day}`;
    if (!verifyMain) { last = ''; save(); }
    return true;
  }
  function restoreBackup(b, active) { return restoreSelection(b.raw, active, b.key); }
  // 存檔碼和重新開始也要核對持有者。壞檔救援不能繞過寫入交易。
  function restoreCode(code, active) {
    try { return restoreSelection(decodeURIComponent(escape(atob(code.trim()))), active); }
    catch { return 'bad'; }
  }
  function restartRecovery(active,normal=false) {
    if ((!recovery&&!normal)||(recovery&&normal)||recovery?.tabs || recovery?.newer || recovery?.linkBlocked || trial || committing) return 'blocked';
    const previous = state;
    let raw;
    try {
      state = fresh(); Contest.ensure(state); Wild.ensure(state); giveStartSeeds();
      raw = JSON.stringify(state);
    } finally { state = previous; }
    return restoreSelection(raw, active);
  }
  // 連線收到刪除或升版要求時，已排隊的交易仍可能提交。讓未完成的選擇留在救援畫面。
  function selectionTransaction() {
    const t = mirrorTransaction();
    const cancel = () => { try { t.abort(); } catch {} };
    const clear = () => t.db.removeEventListener('versionchange', cancel);
    t.db.addEventListener('versionchange', cancel);
    t.addEventListener('abort', clear);
    t.addEventListener('complete', clear);
    return t;
  }
  // 畫面上的日期、金幣相同也可能是不同存檔。等候確認後，在寫入交易裡比對完整內容。
  async function restoreSelection(raw, active, key, onSaved) {
    const original = state, rc = recovery;
    if (rc?.tabs || rc?.newer || rc?.linkBlocked || trial || committing || !canWrite() || slot?.noMirror || lostLocal() || !active()) return 'blocked';
    let result = 'blocked';
    const matches = (mirror, before = state) => {
      if (!active() || before !== original || recovery !== rc || !canWrite() || slot?.noMirror || lostLocal()) return false;
      if (!key) return true;
      if (key === '_tabMirror') tabMirror = mirror;
      if (backups().some(entry => entry.key === key && entry.raw === raw)) return true;
      result = 'changed'; return false;
    };
    const origin = db && key === '_cloud' ? {raw, id:await backupId(raw)} : null;
    if (origin && (trial || committing || !matches())) return result;
    const apply = (t, mirror) => {
      if (!matches(mirror) || !canWriteLocal()) return;
      if(!rc&&!onSaved&&!keepCopy('_beforeChange')){result='store';return}
      result = adopt(JSON.parse(raw), true, t, origin) ? 'ok' : importError || 'blocked';
      if (result === 'ok') onSaved?.(last);
    };
    if (!db) {
      // 完全不支援本機儲存的內嵌畫面仍可手動貼碼遊玩，由介面提醒立即匯出。
      if (!rc && !key && !onSaved && !canWriteLocal()) return adopt(JSON.parse(raw)) ? 'ok' : importError || 'blocked';
      apply(null); return result;
    }
    if (slot?.idbOnly || slot?.noLocal) {
      const ok = await adoptMirror(raw, rc?null:{raw:JSON.stringify(original),ts:Date.now()}, matches, key, origin);
      if (ok) return 'ok';
      return result === 'blocked' && canWrite() && !missingOwner() && active() ? 'store' : result;
    }
    return new Promise(resolve => {
      try {
        const t = selectionTransaction(), timer = setTimeout(() => { try { t.abort(); } catch {} }, 10000);
        t.oncomplete = t.onabort = () => { clearTimeout(timer); resolve(result); };
        const mirror = key === '_tabMirror' && t.objectStore('save').get(C.SAVE_KEY + key);
        checkedMirror(t, () => apply(t, mirror?.result));
      } catch { resolve('blocked'); }
    });
  }
  // 同步接檔也要在同一筆交易核對鏡像寫入者。提交期間的新動作不算在這次同步裡。
  async function restoreCloud(raw, active) {
    let saved;
    const allowed = () => canWriteLocal() && !restricted() && !recovery && active();
    const result = await restoreSelection(raw, allowed, undefined, value => { saved = value; });
    return { result, saved };
  }
  // 停用 localStorage 時，選檔和備份都必須在同一筆鏡像交易完成。
  // 等待玩家選擇時，舊分頁可能又寫入，提交前要重新核對兩份內容和使用權。
  async function resolveTab(raw) {
    const tabs = recovery?.tabs;
    if (!tabs || trial || !canWrite() || !Object.values(tabs).includes(raw)) return false;
    if (!db) return false;
    if (!slot?.idbOnly && slot?.raw !== undefined) {
      // 核對、選檔及更新鏡像之間不讓舊頁插入寫入。主檔和備份已驗明時，
      // 即使鏡像交易中止，重開也能核對選檔標記後補寫。
      return new Promise(resolve => {
        let confirmed = false;
        try {
          const t = selectionTransaction();
          const timer = setTimeout(() => { try { t.abort(); } catch {} }, 10000);
          t.oncomplete = t.onabort = () => { clearTimeout(timer); resolve(confirmed); };
          checkedMirror(t, () => { confirmed = recovery?.tabs === tabs && resolveRecovery(raw, t); });
        } catch { resolve(false); }
      });
    }
    return adoptMirror(raw, {raw: raw === tabs.protected ? tabs.other : tabs.protected, ts: Date.now()});
  }
  async function adoptMirror(raw, backup, matches, key, origin) {
    const prev = state;
    let applied = false;
    trial = true;
    try {
      hydrate(JSON.parse(raw)); emit('init');
      const chosen = {raw: JSON.stringify(state), ts: backup?.ts || Date.now()};
      const ok = await new Promise(resolve => {
        const t = selectionTransaction();
        const timer = setTimeout(() => { try { t.abort(); } catch {} }, 10000);
        const end = value => { clearTimeout(timer); resolve(value); };
        t.oncomplete = () => end(true); t.onabort = () => end(false);
        const mirror = key === '_tabMirror' && t.objectStore('save').get(C.SAVE_KEY + key);
        checkedMirror(t, store => {
          if (matches && !matches(mirror?.result, prev)) { t.abort(); return; }
          if (backup) store.put(backup, C.SAVE_KEY + '_tabMirror');
          // 還原或貼碼只寫進鏡像時，重開仍須認得已核對的舊主檔。分頁衝突可能另有第三份。
          putMirror(t, chosen.raw, chosen.ts, {previousMain:matches && previousMainStamp(chosen.raw), origin});
        });
      });
      if (!ok || slot?.noMirror) return false;
      applied = true;
      if (backup) tabMirror = backup;
      recovery = null; last = chosen.raw; setStorageOK(true);
      bakDay = [state.year,state.month,state.day].join('-');
      return true;
    } catch { return false; }
    finally {
      trial = false;
      if (!applied && state !== prev) { state = prev; try { emit('init'); } catch {} }
    }
  }
  // 還原流程：還沒決定前不寫入主存檔。raw 為 null 表示重新開始
  function resolveRecovery(raw, choiceTx = null) {
    if (!recovery || recovery.newer || !canWrite()) return false;
    if (recovery.tabs) {
      const choices = Object.values(recovery.tabs);
      if (!choiceTx || !choices.includes(raw) || !canWriteLocal()) return false;
      const copies = choices.filter(value => value !== raw);
      try {
        for (const [i, backup] of copies.entries()) {
          const key = C.SAVE_KEY + (i ? '_tab2' : '_tab');
          localStorage.setItem(key, backup);
          if (localStorage.getItem(key) !== backup) return false;
        }
      } catch { return false; }
    }
    if (raw) { try { return adopt(JSON.parse(raw), !!recovery.tabs || ((recovery.missing || raw === protectedRec?.raw) && slot?.raw !== undefined && !slot.idbOnly), choiceTx); } catch (e) { return false; } }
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
  function importCode(code, verifyMain = false) {
    importError = 'bad';
    try { return adopt(JSON.parse(decodeURIComponent(escape(atob(code.trim())))), verifyMain); } catch (e) { return false; }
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
    if (r !== 'ok') {
      state = fresh(); Contest.ensure(state); Wild.ensure(state); giveStartSeeds();
      // 要先讓同步端撤下舊的上傳依據。只有備份時停在還原畫面，避免新開局參與同步。
      if (r === 'none') {
        if (slot && !window.dispatchEvent(new Event('save-slot-empty', {cancelable:true}))) recovery = {linkBlocked:true};
        else if (backups().length) recovery = {missing:true};
        else save();
      }
    }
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
  function settleDay() {
    if(Array.isArray(state.agenda)&&typeof Schedule!=='undefined')state.agenda=Schedule.rows(state);
    if(typeof DogBoard!=='undefined')DogBoard.sync(state,true);
    if(state.ranch?.care?.day===Wild.dayKey(state))record('yearCare',state.ranch.care.count);
    if(state.hive&&state.hive.age<3&&Hive.count(state,state.hive.source))record('flowerNight',1);
    if(typeof Life!=='undefined')Life.nightly(state);
    if(typeof Meadow!=='undefined')Meadow.record(state);
    delete state.grew;
    delete state.journal;
    Farming.nightly(state);
    if(typeof Ranch!=='undefined')Ranch.nightly(state);
    if(typeof Rota!=='undefined'){
      if(state.ranch?.last==='fed'&&state.ranch.herd.length)Rota.credit(state,'barn');
      if(state.home?.live?.length)Rota.credit(state,'home');
    }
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
    if(typeof Rota!=='undefined')Rota.credit(state,'farm','',state.help.by.map(x=>x[0]));
  }
  // 用戶操作先確認跨日已儲存，再進入新的一天。保留既有同步規則入口給開發工具。
  async function closeDay(owner) {
    const ok=await change(owner,null,()=>{settleDay();return true});
    if(ok)emit('newday');
    return !!ok;
  }
  function sleep() { settleDay(); save(); emit('newday'); }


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
    trackUpload, matchesSyncReview, get hasSyncReview() { return !!syncReview; },
    clearSyncReview() { syncReview = alternateReview = null; },
    loadedSource: raw => slot?.loaded && slot.loaded.after === raw ? slot.loaded.before : null,
    backupSource: raw => restoredBackup?.after === raw ? restoredBackup.before : null,
    openSlot, canWrite, canWriteLocal, verifyWriter, pauseSlot, get committing() { return committing || trial; },
    get storageRestricted() { return restricted(); },
    get mainOnly() { return !!slot?.noMirror && !slot.noLocal; },
    recheckRecovery, restoreCode, restartRecovery, restoreCloud, localStorageError,
    get mirrorStatus() { return slot?.noMirror ? (mirrorClosed ? 'closed' : 'reload') : lostLocal() ? 'permission' : ''; },
    summary, preview, get backupOK(){return backupOK;}, exportCode, importCode, flush, flushForUpdate, get storageOK() { return storageOK; },
    prime, get recovery() { return recovery; }, get rescued() { return rescued; }, get importError() { return importError; }, backups, keepCopy, resolveRecovery, resolveTab, restoreBackup,
    onStorageChange: fn => storageFns.push(fn), onStorageFail: fn => storageFns.push(ok => { if (!ok) fn(); }),
    count, addItem, activeDog, bonuses, hasDog,
    init, newGame, save, commit, change, work, onChange, emit,
    get s() { return state; },
    seasonIndex, seasonName, monthInSeason, isNight, dateText, clockText,
    record, recap, canSpend, spendHours, sleep, closeDay
  };
  return api;
})();
