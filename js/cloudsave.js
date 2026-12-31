// 雲端同步碼：手機和電腦共用進度（只在 Pages 版出現）。資料庫是 Firebase Firestore，直接用 REST API，不載入 SDK。
// 規則、申請步驟在專案根目錄的「四季牧犬物語_雲端同步碼_規劃與申請步驟.md」。
// 本機記在 localStorage 的 KEY：{ code 同步碼, dev 這台裝置的代號, rev 上次同步到第幾版, ut 那一版的更新時間, raw 那時整份存檔的雜湊, fp 那時進度的雜湊, day 那時是第幾天, log 這份進度一路走來的雜湊（最近 40 個）, at 上次成功的時間 }
// 雲端一份存檔一個文件：代號是同步碼的 SHA-256，內容先壓縮、再用同步碼加密。rev 每次只能加 1，兩台同時上傳時後到的會被擋下。
// log 跟著存檔一起上傳：這台現在的進度如果在雲端的 log 裡，就表示雲端是接著這台玩下去的，直接換上，不用問
const CloudSave = (() => {
  // apiKey 只用來辨識專案，本來就會公開；保護靠資料庫規則，不是靠藏它
  const API = 'AIzaSyAWkwrzjGecbDG2z8TlHbWc524IXwSTB_I', DB = 'projects/dog-story-333b0/databases/(default)/documents', URL_ = 'https://firestore.googleapis.com/v1/' + DB;
  const HOSTS = ['wani87.github.io', 'localhost', '127.0.0.1'];
  const testing = typeof Dev !== 'undefined' && CONFIG.SAVE_KEY.endsWith('_devtest');
  const LEGACY = testing ? null : 'dog_story_cloud_v1';
  const KEY = testing ? 'dog_story_cloud_v2_devtest' : 'dog_story_cloud_v2', ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', LEN = 20;      // 不用 0 O 1 I L，免得抄錯
  const RULE = { CHECK: 15000, MIN: 60000, EVERY: 300000, WAIT: 12000 };      // 多久看一次要不要上傳、兩次上傳至少隔多久、有變動時最久多久上傳一次、連線等多久（毫秒）
  const $ = id => document.getElementById(id), enc = new TextEncoder();
  const usable = () => HOSTS.includes(location.hostname) && window.self === window.top && !!(window.crypto && crypto.subtle) && !/_review$/.test(CONFIG.SAVE_KEY);

  // ---------- 本機紀錄 ----------
  // b 版會在每一次離頁前重讀舊鍵，用別頁的修訂號送出自己的舊快照。
  // 只有取得使用權的頁面能遷移。驗證新鍵後才移除舊鍵，雲端文件及同步碼不變。
  function meta() {
    try {
      let m = JSON.parse(localStorage.getItem(KEY));
      if (LEGACY && Game.s && !Game.recovery && Game.canWriteLocal() && usable()) {
        const legacy = localStorage.getItem(LEGACY);
        if (legacy) {
          const old = JSON.parse(legacy);
          if (old && clean(old.code)) {
            if (!m) {
              // 舊頁可能還有讀取請求在路上。新上傳必須換裝置代號，
              // 否則 b 版會把讀到的新版進度當成它自己送出的存檔，跳過衝突選擇。
              m = { ...old, dev: newCode() };
              const migrated = JSON.stringify(m);
              localStorage.setItem(KEY, migrated);
              if (localStorage.getItem(KEY) !== migrated) return null;
            }
            if (m.code === old.code && localStorage.getItem(LEGACY) === legacy) localStorage.removeItem(LEGACY);
          }
        }
      }
      return m && clean(m.code) ? m : null;
    } catch { return null; }
  }
  function requireWriter() {
    if (!Game.canWriteLocal() || Game.storageRestricted) throw Object.assign(new Error('這一頁無法安全同步，請先備份進度。'), {kind:'tab'});
  }
  const put = m => {
    requireWriter();
    try {
      const raw = JSON.stringify(m);
      localStorage.setItem(KEY, raw);
      return localStorage.getItem(KEY) === raw;
    } catch { return false; }
  };
  const forget = () => { requireWriter(); localStorage.removeItem(KEY); };
  const clean = t => { const c = String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, ''); return c.length === LEN && [...c].every(x => ABC.includes(x)) ? c : ''; };
  const show = c => c.match(/.{1,5}/g).join('-');
  function newCode() {
    let c = ''; while (c.length < LEN) for (const b of crypto.getRandomValues(new Uint8Array(32))) if (b < 248 && c.length < LEN) c += ABC[b % ABC.length];      // 248 = 31 × 8，每個字機會一樣
    return c;
  }

  // ---------- 加密與壓縮 ----------
  const sha = t => crypto.subtle.digest('SHA-256', enc.encode(t)), hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  const digest = async t => hex(await sha(t));
  const docId = code => digest('dog-story-id:' + code);
  const cipher = async code => crypto.subtle.importKey('raw', await sha('dog-story-key:' + code), 'AES-GCM', false, ['encrypt', 'decrypt']);
  const pipe = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
  const b64 = u => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
  async function pack(code, data) {
    let body = enc.encode(JSON.stringify(data)), zip = 0; if (window.CompressionStream) { body = await pipe(body, new CompressionStream('gzip')); zip = 1; }
    const iv = crypto.getRandomValues(new Uint8Array(12)), out = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await cipher(code), body));
    const all = new Uint8Array(13 + out.length); all[0] = zip; all.set(iv, 1); all.set(out, 13); return b64(all);
  }
  async function unpack(code, z) {
    const all = Uint8Array.from(atob(z), c => c.charCodeAt(0)); let body;
    try { body = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.subarray(1, 13) }, await cipher(code), all.subarray(13))); } catch (e) { throw fail('broken'); }
    if (all[0]) { if (!window.DecompressionStream) throw fail('old'); body = await pipe(body, new DecompressionStream('gzip')); }
    return JSON.parse(new TextDecoder().decode(body));
  }

  // ---------- 連線 ----------
  const WHY = { net: '現在連不上雲端，進度還在這台裝置上，等一下會再試', quota: '今天的雲端同步次數用完了，明天會自動恢復。進度還在這台裝置上', deny: '雲端沒有接受這次同步，進度還在這台裝置上', race: '另一台裝置剛好也在同步，請再按一次', broken: '雲端的進度讀不出來，這台裝置的進度沒有變動', old: '這個瀏覽器太舊，讀不了雲端的進度。請更新瀏覽器', newer: '雲端的進度來自比較新的遊戲版本，請重新整理頁面後再試', none: '找不到這組同步碼，請確認有沒有打錯', big: '存檔太大，無法同步' };
  const fail = kind => Object.assign(new Error(WHY[kind]), { kind });
  async function call(path, body, keepalive) {
    requireWriter(); // 壓縮與加密後、真正送出請求前再確認一次
    // 收到標頭時內容可能尚未抵達。期限涵蓋讀完回覆，不依賴瀏覽器是否立即執行 abort。
    const stop = new AbortController();
    let timer;
    const deadline = new Promise((_, reject) => {
      timer = setTimeout(() => {
        reject(Object.assign(fail('net'), {timedOut:true}));
        stop.abort();
      }, RULE.WAIT);
    });
    try { return await Promise.race([request(path, body, keepalive, stop), deadline]); }
    catch (e) { throw e?.kind ? e : fail('net'); }
    finally { clearTimeout(timer); }
  }
  async function request(path, body, keepalive, stop) {
    const r = await fetch(URL_ + path + '?key=' + API, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), signal: stop.signal, keepalive: !!keepalive, cache: 'no-store', referrerPolicy: 'strict-origin-when-cross-origin' });
    if (r.ok) return r.json();
    if (r.status === 404 && !body) return null;
    const s = await r.json().then(x => x.error.status).catch(() => '');
    throw fail(r.status === 429 ? 'quota' : s === 'FAILED_PRECONDITION' || s === 'ALREADY_EXISTS' || s === 'ABORTED' || s === 'NOT_FOUND' ? 'race' : r.status === 403 ? 'deny' : 'net');
  }
  async function pull(code) {
    const d = await call('/saves/' + await docId(code)); if (!d) return null;
    const body = await unpack(code, d.fields.z.stringValue); return { rev: +d.fields.rev.integerValue, ut: d.updateTime, dev: body.dev, raw: body.raw, log: Array.isArray(body.log) ? body.log : [] };
  }
  // 上傳第 rev 版。ut＝以哪一份為基礎（沒有＝新建立）；那一份已經被別台換掉的話會被擋下（race）
  async function push(code, dev, raw, log, rev, ut, keepalive) {
    const z = await pack(code, { dev, raw, log }); if (z.length > 290000) throw fail('big');
    const r = await call(':commit', { writes: [{ update: { name: DB + '/saves/' + await docId(code), fields: { z: { stringValue: z }, rev: { integerValue: String(rev) }, ver: { integerValue: String(Game.s.version || 1) } } }, updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }], currentDocument: ut ? { updateTime: ut } : { exists: false } }] }, keepalive && z.length < 60000);
    return r.writeResults[0].updateTime;
  }

  // ---------- 比對進度 ----------
  const rawNow = () => JSON.stringify(Game.s);
  // 留言、重排隊伍、旋轉家具、挖礦等操作不一定會花時間或改變背包。
  // 只比對玩家寫的留言，不把讀過標記、自動對話或空圖鑑當成新進度。
  const lifeKeys = ['ranch','kitchen','regulars','garden','hive','butterflies','mine','depths','stall','coast','pierReply','dogWear'];
  const hasData = value => value && (typeof value !== 'object' || Object.keys(value).length > 0);
  const progress = s => JSON.stringify([
    s.year, s.month, s.day, s.hour, s.gold, s.dogs.map(d => [d.id, d.trust]),
    Object.keys(s.inventory).filter(k => s.inventory[k]).sort().map(k => [k, s.inventory[k]]),
    s.farm.map(t => [t.state, t.crop || '', t.growth || 0]), s.tools, s.deco,
    s.home ? [s.home.type, s.home.items || []] : 0, s.req?.done || 0,
    s.party || [], s.helpers, s.dogBoard?.notes || [],
    lifeKeys.map(k => hasData(s[k]) ? s[k] : null)
  ]);
  // 第一天七點可能已種花、耕作。只有真正的初始狀態才可以略過選擇與備份。
  const fresh = s => !s.dogs.length && s.year === 1 && s.month === 1 && s.day === 1 &&
    s.hour === CONFIG.DAY_START && s.gold === CONFIG.START_GOLD && !s.home &&
    !s.dogBoard?.notes?.length && !lifeKeys.some(k => hasData(s[k])) && s.farm.every(t => t.state === 'empty');
  const code64 = raw => btoa(unescape(encodeURIComponent(raw)));
  const step = async s => (await digest(progress(s))).slice(0, 16), chain = async (log, s) => { const f = await step(s); return [...(log || []).filter(x => x !== f), f].slice(-40); };
  async function mark(m, rev, ut, raw, s, log) {      // 記下「這台和雲端第 rev 版一樣」
    const [r, f] = await Promise.all([digest(raw), step(s)]);
    // POST 已受理不代表這一頁仍可更新修訂號，另一頁可能只接手了鏡像。
    const verified = await Game.verifyWriter();
    requireWriter();
    if (!verified) {
      pending = true;
      throw Object.assign(new Error('暫時無法確認本機備份，請保留同步碼，稍後再同步。'), {kind:'record'});
    }
    const now = meta();
    if (!now || now.code !== m.code || now.dev !== m.dev || now.rev > rev) return;
    Object.assign(m, { rev, ut, raw: r, fp: f, day: Requests.day(s), log, at: Date.now() });
    const recorded = put(m);
    SaveUI.refresh?.();
    if (!recorded) {
      pending = true;
      throw Object.assign(new Error('這台裝置無法儲存同步紀錄。請保留同步碼，清出空間後再按「立刻同步」。'), {kind:'record'});
    }
  }

  // ---------- 畫面 ----------
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  function pick(title, cards, last) {
    return new Promise(res => {
      const ov = el('dialog', 'cloud-pick'), box = el('div', 'cloud-box'), heading = el('b', '', title);
      heading.id = 'cloud-choice-title'; heading.tabIndex = -1; heading.autofocus = true;
      ov.setAttribute('aria-labelledby', heading.id); box.append(heading);
      ov.onkeydown = e => e.stopPropagation();
      ov.oncancel = e => { e.preventDefault(); end(null); };
      const cancel = () => end(null);
      const end = v => { window.removeEventListener('save-slot-paused', cancel); ov.close(); ov.remove(); res(v); };
      window.addEventListener('save-slot-paused', cancel);
      cards.forEach(c => { const b = el('button', 'cloud-card'); b.type = 'button'; b.append(el('b', '', c.name), el('span', '', c.text), el('i', '', c.act)); b.onclick = () => end(c.value); box.append(b); });
      const no = el('button', 'cp', last); no.type = 'button'; no.onclick = () => end(null); box.append(no); ov.append(box); document.body.append(ov); ov.showModal();
    });
  }
  const idle = () => !Game.committing && !document.hidden && !Busy.is() && !document.querySelector('dialog[open],.cloud-pick,.ask-box,#twig-story') && !(typeof HomeUI !== 'undefined' && HomeUI.isOpen) && !$('secret');
  function label(raw) { const t = Game.preview(code64(raw)); if (!t) throw fail(Game.importError === 'newer' ? 'newer' : 'broken'); return t; }
  // 換成雲端的進度。原本的先留一份在自動備份裡
  const noBackup = () => Object.assign(new Error('備份空間不足，未替換進度。請先下載存檔碼並清出空間。'), {kind:'store'});
  // 一次選檔後若另一台又前進，接檔不能直接抹去剛才沒選的進度。只保留最近兩份不同的原文。
  function keepCloudBackup(raw, loaded) {
    requireWriter();
    const key = CONFIG.SAVE_KEY + '_cloud', older = key + '2', pendingKey = key + 'Pending';
    let prior, previous, journal, staged = false, rotated = false;
    // storage 事件可能還在排隊。每一步都要在讀完兩格之後才核對寫入者，回復也一樣。
    const check = (first, second) => {
      if (localStorage.getItem(key) !== first || localStorage.getItem(older) !== second ||
          localStorage.getItem(pendingKey) !== journal)
        throw Object.assign(new Error('同步備份已變更，請先確認備份，再重新同步。'), {kind:'store'});
      requireWriter();
    };
    const clearJournal = () => {
      if (journal === null) return;
      localStorage.removeItem(pendingKey);
      journal = null;
    };
    const retained = () => {
      try { check(raw, rotated ? prior : previous); return true; }
      catch (e) { Game.localStorageError(e); return false; }
    };
    try {
      prior = localStorage.getItem(key);
      previous = localStorage.getItem(older);
      journal = localStorage.getItem(pendingKey);
      check(prior, previous);
      // 關頁重開後，若只是整理讀入的同一份原文，不能再輪替一次。
      if (prior && prior === loaded) raw = prior;
      if (prior === raw) {
        if (previous !== prior) clearJournal();
        return retained;
      }
      if (prior && previous !== prior) {
        // 先寫妥兩格原文。中途關頁或撤權時，即使無法回復，也能從清單選回舊格。
        if (previous) {
          journal = JSON.stringify({prior, previous});
          localStorage.setItem(pendingKey, journal);
          staged = true;
          check(prior, previous);
        }
        localStorage.setItem(older, prior);
        rotated = true;
        check(prior, prior);
      }
      localStorage.setItem(key, raw);
      check(raw, rotated ? prior : previous);
      clearJournal();
      return retained;
    } catch (e) {
      Game.localStorageError(e);
      // 新備份沒寫入時，僅在兩格仍是本次看見的內容、且沒有移交寫入權時還原舊格。
      try {
        if (rotated) {
          check(prior, prior);
          if (previous === null) localStorage.removeItem(older);
          else localStorage.setItem(older, previous);
        }
        // 暫存成功但第二格額滿，也要讓出空間。撤權或已由他頁接手時保留現狀。
        if (staged) {
          check(prior, previous);
          clearJournal();
        }
      } catch (err) { Game.localStorageError(err); }
      requireWriter();
      throw e.kind ? e : noBackup();
    }
  }
  async function adopt(m, r, ask) {
    requireWriter();
    label(r.raw);
    const before = rawNow(), epoch = resumeCount;
    const retained = !fresh(Game.s) && keepCloudBackup(before, Game.loadedSource?.(before));
    // 等候鏡像交易時可能已切換分頁、更新進度，或備份被另一頁換掉。
    const {result, saved} = await Game.restoreCloud(r.raw, () => {
      const now = meta();
      return now?.code === m.code && now.dev === m.dev && now.rev === m.rev &&
        epoch === resumeCount && !document.hidden && rawNow() === before &&
        !document.querySelector('dialog[open],.ask-box') && (ask || idle()) && (!retained || retained());
    });
    requireWriter();
    if (result !== 'ok') {
      if (result === 'blocked') return 'wait';
      if (result === 'store') throw Object.assign(new Error('這台裝置無法儲存，進度沒有變動。請確認儲存空間後再同步。'), {kind:'store'});
      throw fail(result === 'newer' ? 'newer' : 'broken');
    }
    World.teleportHeroHome(); const s = JSON.parse(saved); await mark(m, r.rev, r.ut, saved, s, await chain(r.log, s));
    const p = document.querySelector('#start-overlay:not(.hidden) #start-box p'); if (p) p.textContent = '已接上另一台裝置的進度：' + Game.dateText();
    return 'down';
  }

  // ---------- 同步 ----------
  let running = null, leaving = null, status = '', later = false, lastPush = 0, retryAt = 0;      // later：玩家選了「先不決定」，這次開遊戲不再自動詢問
  // ask：玩家自己按的（一定問到底、錯誤會顯示）。回傳 'same'、'up'、'down'、'wait'（要問但現在不方便）、'later'
  let resumeCount = 0;
  function sync(ask) {
    if (running) return running;
    running = (async () => {
      // 重連可能早於上次請求的錯誤。每輪只消耗這一輪期間的新通知，沒有新通知就退回一般重試排程。
      let unrecorded, repeatedRead = false, refreshed = false, reconnected = false;
      for (;;) {
        const started = resumeCount;
        try {
          const result = await run(ask, unrecorded, started);
          // 背景期間另一台可能已經前進。不要拿切換前的回覆標記修訂、替換存檔或上傳。
          if (result === 'refresh') {
            if (refreshed || reconnected || navigator.onLine === false || document.hidden || (!ask && !idle()) || !await Game.verifyWriter()) return 'wait';
            refreshed = true; pending = false; continue;
          }
          // 首次建立還沒有修訂號，不能讓外層把未核對完成的同步碼當成連線取消。
          if (unrecorded && !meta()?.rev) throw unrecorded;
          return result;
        }
        catch (e) {
          const resumed = started !== resumeCount && !later && !document.hidden && Game.canWriteLocal() && !Game.storageRestricted;
          if (unrecorded) {
            // 補查本身跨過一次斷線重連時，捨棄中斷前的回覆。只再讀一次，不能重送舊快照。
            if (!repeatedRead && e.kind === 'net' && resumed && navigator.onLine !== false && await Game.verifyWriter()) {
              repeatedRead = true; pending = false; continue;
            }
            pending = true;
            throw e.kind === 'tab' ? e : unrecorded;
          }
          if (!resumed) throw e;
          // 已送出但本機紀錄失敗，只補查一次。持續額滿或再次離線時保留原碼與提示。
          if (e.kind === 'record' && navigator.onLine !== false) unrecorded = e;
          else if (e.kind !== 'net') throw e;
          else {
            // 手動重選與回前景共用一次補讀。補讀再斷線就保留兩份進度，等玩家下次核對。
            // 自動同步仍可回應新的斷線重連，逾時不能再追加一次。
            if (refreshed || (reconnected && (ask || e.timedOut)) || navigator.onLine === false ||
                (!ask && !idle()) || !await Game.verifyWriter()) throw e;
            if (e.timedOut) refreshed = true;
            else reconnected = true;
          }
          pending = false;
        }
      }
    })().finally(() => { running = null; });
    return running;
  }
  async function run(ask, unrecorded, started) {
    requireWriter();
    const m = meta(); if (!m || !Game.s || Game.recovery) return 'same';      // 存檔讀不出來時不碰雲端
    // 送出後到收到回覆前，玩家可能繼續操作。比對、上傳和記錄都用同一份快照。
    const r = await pull(m.code);
    if (unrecorded && started !== resumeCount) throw fail('net');
    // 等待回應期間可能已經開啟料理、放牧或探險，不能在交易途中替換狀態。
    if (Game.committing || document.querySelector('dialog[open]') || (!ask && !idle())) return 'wait';
    const raw = rawNow(), s = JSON.parse(raw);
    // 查不到剛才的提交或只讀到舊版時，不以補查為由再送出一筆。
    if (unrecorded && (!r || (r.rev <= m.rev && r.raw !== raw))) throw unrecorded;
    const hash = await digest(raw), at = await step(s), log = await chain(m.log, s);
    const eligible = await Game.verifyWriter();
    requireWriter();
    if (!eligible || Game.committing || document.querySelector('dialog[open]') || (!ask && !idle())) return 'wait';
    if (started !== resumeCount) {
      if (unrecorded) throw fail('net');
      // 手動重選也要作廢切換前的讀取，避免用舊卡片或舊修訂直接換檔。
      return 'refresh';
    }
    const continued = r && r.log.includes(at) && !m.log?.includes(at);
    const moved = hash !== m.raw && at !== m.fp && !continued;
    if (!r) {
      if (m.rev && !ask) throw fail('none');
      let ut;
      try { ut = await push(m.code, m.dev, raw, log, 1); }
      catch (e) {
        // 首次提交可能已成功，回覆卻中斷。保留修訂 0 和原碼，重試時先讀同一份。
        if (m.rev || (e.kind && e.kind !== 'net')) throw e;
        pending = true;
        throw Object.assign(new Error('未收到上傳確認。請保留這組同步碼，連線恢復後按「立刻同步」。'), {kind:'record'});
      }
      await mark(m, 1, ut, raw, s, log); return 'up';
    }
    // 分頁共用裝置代號。雲端修訂較新時，同一台裝置也必須比對內容與歷史。
    const linked = m.rev && m.ut;
    const back = linked && Requests.day(s) < m.day;      // 這台的日期倒退（還原備份、重新開始）：不能悄悄蓋掉雲端
    if (linked && r.rev === m.rev && !back) {
      // 本機只做了讀檔整理，且雲端仍是讀入的原文。不可單靠金幣、進度指紋或修訂號跳過上傳。
      const restored = r.ut === m.ut && at === m.fp && Game.loadedSource?.(raw) === r.raw;
      if (hash === m.raw || r.raw === raw || restored) { await mark(m, r.rev, r.ut, raw, s, await chain(r.log, s)); return 'same'; }
      const ut = await push(m.code, m.dev, raw, log, r.rev + 1, r.ut); lastPush = Date.now(); await mark(m, r.rev + 1, ut, raw, s, log); return 'up';
    }
    // 重選本機後 POST 已成功但回覆遺失。若本頁正是從這次提交的原文讀入，
    // 只補同步紀錄，避免 adopt 把玩家沒有選的那份備份換成自己的進度。
    const acknowledged = r.rev > m.rev && r.dev === m.dev && r.log.includes(at) && Game.loadedSource?.(raw) === r.raw;
    if (r.raw === raw || acknowledged) { await mark(m, r.rev, r.ut, raw, s, await chain(r.log, s)); return 'same'; }
    if (!back && (linked ? !moved : fresh(s) || r.log.includes(at))) { if (!ask && !idle()) return 'wait'; if (rawNow() !== raw) return 'wait'; return adopt(m, r, ask); }
    if (!ask && (later || !idle())) return later ? 'later' : 'wait';
    // 選擇畫面可能在背景停留很久。按下選項時重讀一次，若另一台又前進，
    // 讓玩家看到新進度再選，不能拿舊卡片覆蓋本機或備份。
    let candidate = r, title = '兩邊的進度不一樣，要用哪一份？';
    for (;;) {
      const cloud = label(candidate.raw), remote = JSON.parse(candidate.raw);
      const info = data => ' · ' + data.hour + ' 時' + (s.dogBoard?.notes?.length || remote.dogBoard?.notes?.length ? ' · 我的留言 ' + (data.dogBoard?.notes?.length || 0) + ' 則' : '');
      const v = await pick(title, [
        { name: '這台裝置', text: Game.summary() + info(s), act: '用這一份', value: 'here' },
        { name: '雲端（另一台裝置）', text: cloud + info(remote), act: '用這一份', value: 'cloud' }], '先不決定');
      requireWriter();
      if (!v) { later = true; return 'later'; }
      const unchanged = () => {
        const now = meta();
        return now?.code === m.code && now.dev === m.dev && now.rev === m.rev &&
          !Game.committing && !Game.recovery && !document.hidden && rawNow() === raw &&
          !document.querySelector('dialog[open],.ask-box') && (ask || idle());
      };
      if (!unchanged()) return 'wait';
      // 以這次點選為準。第三台可能在核對途中接手，斷線前的回覆不再代表最新進度。
      // 每次選擇最多補讀一次，第二次又中斷就保留兩邊，等下次同步。
      let latest;
      for (let attempt = 0; ; attempt++) {
        const checking = resumeCount;
        try { latest = await pull(m.code); }
        catch (e) {
          if (e.kind !== 'net' || checking === resumeCount) throw e;
        }
        // 等待回覆時別頁也可能只接手 IndexedDB。補讀、備份、換檔或上傳前再核對一次。
        const verified = await Game.verifyWriter();
        requireWriter();
        if (!verified || !unchanged() || navigator.onLine === false) return 'wait';
        if (checking === resumeCount) break;
        if (attempt) return 'wait';
      }
      if (!latest) throw fail('none');
      if (latest.rev !== candidate.rev || latest.ut !== candidate.ut) {
        candidate = latest;
        title = '另一台裝置剛剛更新了進度，請再選一次。';
        continue;
      }
      later = false;
      if (v === 'cloud') return adopt(m, latest, ask);
      const epoch = resumeCount, retained = keepCloudBackup(latest.raw);
      const verified = await Game.verifyWriter();
      requireWriter();
      if (!verified || epoch !== resumeCount || !unchanged() || !retained()) return 'wait';
      const ut = await push(m.code, m.dev, raw, log, latest.rev + 1, latest.ut);
      lastPush = Date.now(); await mark(m, latest.rev + 1, ut, raw, s, log); return 'up';
    }
  }
  const DONE = { same: '已經是最新的進度', up: '這台的進度已上傳', down: '已換成雲端的進度', wait: '等你忙完會再同步', later: '還沒決定要用哪一份，先不同步' };
  // 切到背景時，存檔面板可能還顯示上一次成功。只更新提示，保留玩家輸入的內容。
  function backgroundStatus(message) {
    status = message;
    const say = document.querySelector('.cloud-code ~ [role=status]');
    if (say && say.textContent !== '連線中…') say.textContent = message;
  }
  async function auto() {
    if (leaving) await leaving;
    if (!meta() || running || Date.now() < retryAt) return;
    try { const v = await sync(false); backgroundStatus(v === 'later' || v === 'wait' ? DONE[v] : ''); if (v === 'down') UI.toast('已接上另一台裝置的進度', 3200); retryAt = v === 'wait' ? 0 : Date.now() + RULE.MIN; }
    catch (e) { pending = true; backgroundStatus(e.kind ? e.message : WHY.net); retryAt = Date.now() + (e.kind === 'quota' ? 3600000 : e.kind === 'race' ? 5000 : RULE.EVERY); if (!e.kind) console.warn('雲端同步', e); }
  }
  // 平常只在有變動時上傳：換日、或距離上次超過 EVERY
  let seenDay = null, seenRaw = '';
  async function tick() {
    if (!Game.canWriteLocal()) return;
    const m = meta(); if (!m || !Game.s || running || Game.recovery || document.hidden) return;
    if (!m.rev || pending) { if (!idle() || Date.now() < retryAt) return; pending = false; await auto(); if (status === DONE.wait) pending = true; seenDay = Requests.day(Game.s); return; }
    const day = Requests.day(Game.s), raw = rawNow(), turn = seenDay !== null && day !== seenDay;
    if (raw === seenRaw && !turn) return;
    if (Date.now() - lastPush < (turn ? RULE.MIN : RULE.EVERY) || Busy.is()) return;
    if (await digest(raw) === m.raw) { seenRaw = raw; seenDay = day; return; }
    seenDay = day; await auto(); if (!status) seenRaw = raw;
  }
  // 離開頁面：直接以上次同步的那一份為基礎上傳，不先讀。別台已經改過就會被擋下，下次開遊戲再處理
  async function leave() {
    if (!Game.canWriteLocal()) return;
    const m = meta(); if (!m || !m.rev || !m.ut || !Game.s || running || leaving || Game.committing || Game.recovery || later || Requests.day(Game.s) < m.day) return;
    const raw = rawNow(), s = JSON.parse(raw);
    leaving = (async () => {
      if (await digest(raw) === m.raw || Date.now() < retryAt && status) return;
      const source = Game.loadedSource?.(raw);
      if (source && await digest(source) === m.raw && await step(s) === m.fp) return;
      if (!await Game.verifyWriter()) { pending = true; return; }
      const log = await chain(m.log, s), ut = await push(m.code, m.dev, raw, log, m.rev + 1, m.ut, true);
      lastPush = Date.now(); await mark(m, m.rev + 1, ut, raw, s, log);
    })().catch(e => {
      pending = true;
      if (!Game.canWriteLocal() || meta()?.code !== m.code) return;
      backgroundStatus(e.kind && e.kind !== 'net' ? e.message : '未收到背景上傳確認，回到遊戲後會再核對進度。');
    }).finally(() => { leaving = null; });
  }
  let pending = true;      // 還要跟雲端對一次（剛開遊戲、從別的 App 回來）
  function boot() {
    if (!usable()) return;
    window.addEventListener('save-slot-empty', e => {
      // 本機進度已消失，舊修訂不能授權新開局直接覆寫雲端。保留同步碼及修訂號，
      // 只移除條件寫入所需的時間，離線關頁再開也須先比對。核對成功後由 mark 補回。
      const m = meta();
      if (!m?.ut) return;
      delete m.ut;
      try { if (!put(m)) e.preventDefault(); }
      catch { e.preventDefault(); }
    });
    window.addEventListener('storage', e => {
      if ((e.key === KEY || (LEGACY && e.key === LEGACY && e.newValue)) && Game.s && Game.canWrite()) Game.pauseSlot();
    });
    const go = setInterval(() => {
      if ($('save-tab-warning')) { clearInterval(go); return; }
      if (!Game.s || $('start-btn').disabled) return;
      clearInterval(go); seenDay = Requests.day(Game.s); tick(); setInterval(tick, RULE.CHECK);
    }, 200);
    const resume = () => {
      if (!Game.canWriteLocal() || !meta()) return;
      resumeCount++;
      if (later) return; // 手動重選仍需辨識重連，不主動再詢問
      pending = true;
      if (status !== WHY.quota) retryAt = 0;
      tick();
    };
    document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); else resume(); });
    window.addEventListener('online', resume);
    document.addEventListener('close', e => {
      if (e.target.id === 'meadow' && pending) setTimeout(tick, 0);
    }, true);
    window.addEventListener('pagehide', leave);
  }

  // ---------- 存檔視窗裡的那一區 ----------
  function panel(parent) {
    if (!usable()) return;
    const box = el('div', 'cloud'); parent.append(el('h4', '', '手機和電腦共用進度'), box);
    const say = el('div', 'sub'); say.setAttribute('role', 'status'); let busy = false;
    const button = (text, fn) => { const b = el('button', 'cp', text); b.type = 'button'; b.onclick = async () => { if (busy) return; busy = true; say.textContent = '連線中…'; try { await fn(b); } catch (e) { say.textContent = e.kind ? e.message : WHY.net; if (!e.kind) console.warn('雲端同步', e); } finally { busy = false; } }; return b; };
    const manual = async () => { if (leaving) await leaving; if (running) await running.catch(() => { }); const v = await sync(true); status = v === 'later' ? DONE[v] : ''; pending = v === 'wait'; draw(DONE[v]); };
    function draw(text) {
      const m = meta(); box.replaceChildren(); say.textContent = text || status;
      if (!m) {
        const inp = el('input'); inp.placeholder = '輸入另一台的同步碼'; inp.autocapitalize = 'characters'; inp.autocomplete = 'off'; inp.spellcheck = false; inp.setAttribute('aria-label', '同步碼');
        const start = async (code, first) => {
          if (Game.recovery) throw fail('broken');
          if (!first && !await pull(code)) throw fail('none');
          if (!put({ code, dev: newCode(), rev: 0 })) throw Object.assign(new Error('這個瀏覽器不能存資料，無法使用同步'), { kind: 'store' });
          try { await manual(); } catch (e) {
            if (e.kind === 'record') {
              draw(e.message);
              box.querySelector('button')?.before(say);
              say.scrollIntoView({block:'center'});
            } else if (meta()?.rev === 0) forget();
            throw e;
          }
          if (meta()?.rev === 0) { forget(); draw('沒有連上，這台的進度沒有變動'); }
        };
        const row = el('div', 'cloud-row'); row.append(inp, button('連上', () => { const c = clean(inp.value); if (!c) throw Object.assign(new Error('同步碼是 20 個英文字母和數字，請再檢查一次'), { kind: 'typo' }); return start(c, false); }));
        box.append(el('div', 'sub', '在第一台按「建立同步碼」，再到另一台輸入同一組，之後就會自動同步。'), button('建立同步碼', () => start(newCode(), true)), row, say); return;
      }
      const code = el('div', 'cloud-code', show(m.code)), copy = el('button','cp','複製同步碼');
      copy.type = 'button';
      copy.onclick = async () => {
        if (busy) return;
        const waiting = '等待複製，可先手動抄下同步碼。';
        say.textContent = waiting;
        const result = await SaveUI.copyText(show(m.code), copy);
        if (!copy.isConnected || say.textContent !== waiting || busy) return;
        if (result === 'ok') say.textContent = '已複製，貼到另一台就能連上';
        else if (result === 'denied') {
          const range = document.createRange(); range.selectNodeContents(code);
          const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range);
          say.textContent = '請手動複製上面選取的同步碼';
        } else say.textContent = '請確認剪貼簿或手動抄下同步碼。';
      };
      box.append(code, el('div', 'sub', '同步碼就像鑰匙，知道的人都能讀取和改動這份進度，請不要公開。請另外抄一份，忘記了就找不回來。'), copy, button('立刻同步', manual),
        button('停止同步', async () => { say.textContent = ''; if (await SaveUI.ask('這台裝置要停止同步嗎？\n進度會留在這台，之後可以用同步碼再連上。')) { forget(); status = ''; later = false; draw('已停止同步'); } }),
        el('div', 'sub', m.at ? '上次同步：' + new Date(m.at).toLocaleString() : '還沒同步過'), say);
    }
    draw();
  }
  boot();
  return { panel, sync, meta, usable, RULE, get busy() { return !!(running || leaving); } };
})();
