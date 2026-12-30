// 雲端同步碼：手機和電腦共用進度（只在 Pages 版出現）。資料庫是 Firebase Firestore，直接用 REST API，不載入 SDK。
// 規則、申請步驟在專案根目錄的「四季牧犬物語_雲端同步碼_規劃與申請步驟.md」。
// 本機記在 localStorage 的 KEY：{ code 同步碼, dev 這台裝置的代號, rev 上次同步到第幾版, ut 那一版的更新時間, raw 那時整份存檔的雜湊, fp 那時進度的雜湊, day 那時是第幾天, log 這份進度一路走來的雜湊（最近 40 個）, at 上次成功的時間 }
// 雲端一份存檔一個文件：代號是同步碼的 SHA-256，內容先壓縮、再用同步碼加密。rev 每次只能加 1，兩台同時上傳時後到的會被擋下。
// log 跟著存檔一起上傳：這台現在的進度如果在雲端的 log 裡，就表示雲端是接著這台玩下去的，直接換上，不用問
const CloudSave = (() => {
  // apiKey 只用來辨識專案，本來就會公開；保護靠資料庫規則，不是靠藏它
  const API = 'AIzaSyAWkwrzjGecbDG2z8TlHbWc524IXwSTB_I', DB = 'projects/dog-story-333b0/databases/(default)/documents', URL_ = 'https://firestore.googleapis.com/v1/' + DB;
  const HOSTS = ['wani87.github.io', 'localhost', '127.0.0.1'];
  const KEY = 'dog_story_cloud_v1', ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', LEN = 20;      // 不用 0 O 1 I L，免得抄錯
  const RULE = { CHECK: 15000, MIN: 60000, EVERY: 300000, WAIT: 12000 };      // 多久看一次要不要上傳、兩次上傳至少隔多久、有變動時最久多久上傳一次、連線等多久（毫秒）
  const $ = id => document.getElementById(id), enc = new TextEncoder();
  const usable = () => HOSTS.includes(location.hostname) && window.self === window.top && !!(window.crypto && crypto.subtle) && !/_review$/.test(CONFIG.SAVE_KEY);

  // ---------- 本機紀錄 ----------
  const meta = () => { try { const m = JSON.parse(localStorage.getItem(KEY)); return m && clean(m.code) ? m : null; } catch (e) { return null; } };
  function requireWriter() {
    if (!Game.canWriteLocal()) throw Object.assign(new Error('這一頁無法安全同步，請先備份進度。'), {kind:'tab'});
  }
  const put = m => { requireWriter(); try { localStorage.setItem(KEY, JSON.stringify(m)); return true; } catch (e) { return false; } };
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
    const stop = new AbortController(), t = setTimeout(() => stop.abort(), RULE.WAIT); let r;
    try { r = await fetch(URL_ + path + '?key=' + API, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), signal: stop.signal, keepalive: !!keepalive, cache: 'no-store', referrerPolicy: 'strict-origin-when-cross-origin' }); }
    catch (e) { throw fail('net'); } finally { clearTimeout(t); }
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
    requireWriter();
    const now = meta();
    if (!now || now.code !== m.code || now.dev !== m.dev || now.rev > rev) return;
    Object.assign(m, { rev, ut, raw: r, fp: f, day: Requests.day(s), log, at: Date.now() }); put(m);
  }

  // ---------- 畫面 ----------
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  function pick(title, cards, last) {
    return new Promise(res => {
      const ov = el('div', 'cloud-pick'), box = el('div', 'cloud-box'); ov.setAttribute('role', 'dialog'); ov.setAttribute('aria-label', '選擇進度'); box.append(el('b', '', title));
      const end = v => { ov.remove(); res(v); };
      cards.forEach(c => { const b = el('button', 'cloud-card'); b.type = 'button'; b.append(el('b', '', c.name), el('span', '', c.text), el('i', '', c.act)); b.onclick = () => end(c.value); box.append(b); });
      const no = el('button', 'cp', last); no.type = 'button'; no.onclick = () => end(null); box.append(no); ov.append(box); document.body.append(ov);
    });
  }
  const idle = () => !Busy.is() && !document.querySelector('.cloud-pick,.ask-box,#twig-story') && !(typeof HomeUI !== 'undefined' && HomeUI.isOpen) && !$('secret');
  function label(raw) { const t = Game.preview(code64(raw)); if (!t) throw fail(Game.importError === 'newer' ? 'newer' : 'broken'); return t; }
  // 換成雲端的進度。原本的先留一份在自動備份裡
  async function adopt(m, r) {
    requireWriter();
    label(r.raw);
    if (!fresh(Game.s)) Game.keepCopy('_cloud');
    if (!Game.importCode(code64(r.raw))) throw fail(Game.importError === 'newer' ? 'newer' : 'broken');
    World.teleportHeroHome(); const raw = rawNow(), s = JSON.parse(raw); await mark(m, r.rev, r.ut, raw, s, await chain(r.log, s));
    const p = document.querySelector('#start-overlay:not(.hidden) #start-box p'); if (p) p.textContent = '已接上另一台裝置的進度：' + Game.dateText();
  }

  // ---------- 同步 ----------
  let running = null, leaving = null, status = '', later = false, lastPush = 0, retryAt = 0;      // later：玩家選了「先不決定」，這次開遊戲不再自動詢問
  // ask：玩家自己按的（一定問到底、錯誤會顯示）。回傳 'same'、'up'、'down'、'wait'（要問但現在不方便）、'later'
  function sync(ask) { return running || (running = run(ask).finally(() => { running = null; })); }
  async function run(ask) {
    requireWriter();
    const m = meta(); if (!m || !Game.s || Game.recovery) return 'same';      // 存檔讀不出來時不碰雲端
    // 送出後到收到回覆前，玩家可能繼續操作。比對、上傳和記錄都用同一份快照。
    const r = await pull(m.code), raw = rawNow(), s = JSON.parse(raw);
    const hash = await digest(raw), at = await step(s), log = await chain(m.log, s);
    requireWriter();
    const continued = r && r.log.includes(at) && !m.log?.includes(at);
    const moved = hash !== m.raw && at !== m.fp && !continued;
    if (!r) { if (m.rev && !ask) throw fail('none'); const ut = await push(m.code, m.dev, raw, log, 1); await mark(m, 1, ut, raw, s, log); return 'up'; }
    // 分頁共用裝置代號。雲端修訂較新時，同一台裝置也必須比對內容與歷史。
    const back = m.rev && Requests.day(s) < m.day;      // 這台的日期倒退（還原備份、重新開始）：不能悄悄蓋掉雲端
    if (r.rev === m.rev && !back) {
      if (hash === m.raw || r.raw === raw) { await mark(m, r.rev, r.ut, raw, s, await chain(r.log, s)); return 'same'; }
      const ut = await push(m.code, m.dev, raw, log, r.rev + 1, r.ut); lastPush = Date.now(); await mark(m, r.rev + 1, ut, raw, s, log); return 'up';
    }
    if (r.raw === raw) { await mark(m, r.rev, r.ut, raw, s, await chain(r.log, s)); return 'same'; }
    if (!back && (m.rev ? !moved : fresh(s) || r.log.includes(at))) { if (!ask && !idle()) return 'wait'; if (rawNow() !== raw) return 'wait'; await adopt(m, r); return 'down'; }
    if (!ask && (later || !idle())) return later ? 'later' : 'wait';
    const cloud = label(r.raw), remote = JSON.parse(r.raw);
    const info = data => ' · ' + data.hour + ' 時' + (s.dogBoard?.notes?.length || remote.dogBoard?.notes?.length ? ' · 我的留言 ' + (data.dogBoard?.notes?.length || 0) + ' 則' : '');
    const v = await pick('兩邊的進度不一樣，要用哪一份？', [
      { name: '這台裝置', text: Game.summary() + info(s), act: '用這一份', value: 'here' },
      { name: '雲端（另一台裝置）', text: cloud + info(remote), act: '用這一份', value: 'cloud' }], '先不決定');
    if (!v) { later = true; return 'later'; }
    requireWriter();
    later = false; const now = meta(); if (!now || now.code !== m.code || now.dev !== m.dev) return 'later';
    if (v === 'cloud') { await adopt(m, r); return 'down'; }
    try { localStorage.setItem(CONFIG.SAVE_KEY + '_cloud', r.raw); } catch (e) { /* 留不下來就算了，玩家已經選了 */ }      // 沒選的雲端那份也留一份
    const text = rawNow(), mine = JSON.parse(text), own = await chain(m.log, mine), ut = await push(m.code, m.dev, text, own, r.rev + 1, r.ut); lastPush = Date.now(); await mark(m, r.rev + 1, ut, text, mine, own); return 'up';
  }
  const DONE = { same: '已經是最新的進度', up: '這台的進度已上傳', down: '已換成雲端的進度', wait: '等你忙完會再同步', later: '還沒決定要用哪一份，先不同步' };
  async function auto() {
    if (leaving) await leaving;
    if (!meta() || running || Date.now() < retryAt) return;
    try { const v = await sync(false); status = v === 'later' || v === 'wait' ? DONE[v] : ''; if (v === 'down') UI.toast('已接上另一台裝置的進度', 3200); retryAt = v === 'wait' ? 0 : Date.now() + RULE.MIN; }
    catch (e) { status = e.kind ? e.message : WHY.net; retryAt = Date.now() + (e.kind === 'quota' ? 3600000 : e.kind === 'race' ? 5000 : RULE.EVERY); if (!e.kind) console.warn('雲端同步', e); }
  }
  // 平常只在有變動時上傳：換日、或距離上次超過 EVERY
  let seenDay = null, seenRaw = '';
  async function tick() {
    if (!Game.canWriteLocal()) return;
    const m = meta(); if (!m || !Game.s || running || Game.recovery || document.hidden) return;
    if (!m.rev || pending) { if ($('start-overlay').classList.contains('hidden') && !idle()) return; pending = false; await auto(); if (status === DONE.wait) pending = true; seenDay = Requests.day(Game.s); return; }
    const day = Requests.day(Game.s), raw = rawNow(), turn = seenDay !== null && day !== seenDay;
    if (raw === seenRaw && !turn) return;
    if (Date.now() - lastPush < (turn ? RULE.MIN : RULE.EVERY) || Busy.is()) return;
    if (await digest(raw) === m.raw) { seenRaw = raw; seenDay = day; return; }
    seenDay = day; await auto(); if (!status) seenRaw = raw;
  }
  // 離開頁面：直接以上次同步的那一份為基礎上傳，不先讀。別台已經改過就會被擋下，下次開遊戲再處理
  async function leave() {
    if (!Game.canWriteLocal()) return;
    const m = meta(); if (!m || !m.rev || !m.ut || !Game.s || running || leaving || Game.recovery || later || Requests.day(Game.s) < m.day) return;
    const raw = rawNow(), s = JSON.parse(raw);
    leaving = (async () => {
      if (await digest(raw) === m.raw || Date.now() < retryAt && status) return;
      const log = await chain(m.log, s), ut = await push(m.code, m.dev, raw, log, m.rev + 1, m.ut, true);
      lastPush = Date.now(); await mark(m, m.rev + 1, ut, raw, s, log);
    })().catch(() => { pending = true; }).finally(() => { leaving = null; });
  }
  let pending = true;      // 還要跟雲端對一次（剛開遊戲、從別的 App 回來）
  function boot() {
    if (!usable()) return;
    window.addEventListener('storage', e => {
      if (e.key === KEY && Game.s && Game.canWrite()) Game.pauseSlot();
    });
    const go = setInterval(() => {
      if ($('save-tab-warning')) { clearInterval(go); return; }
      if (!Game.s || $('start-btn').disabled) return;
      clearInterval(go); seenDay = Requests.day(Game.s); tick(); setInterval(tick, RULE.CHECK);
    }, 200);
    document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); else if (meta()) { pending = true; retryAt = Math.min(retryAt, Date.now()); tick(); } });
    window.addEventListener('pagehide', leave);
  }

  // ---------- 存檔視窗裡的那一區 ----------
  function panel(parent) {
    if (!usable()) return;
    const box = el('div', 'cloud'); parent.append(el('h4', '', '手機和電腦共用進度'), box);
    const say = el('div', 'sub'); say.setAttribute('role', 'status'); let busy = false;
    const button = (text, fn) => { const b = el('button', 'cp', text); b.type = 'button'; b.onclick = async () => { if (busy) return; busy = true; say.textContent = '連線中…'; try { await fn(b); } catch (e) { say.textContent = e.kind ? e.message : WHY.net; if (!e.kind) console.warn('雲端同步', e); } finally { busy = false; } }; return b; };
    const manual = async () => { if (leaving) await leaving; if (running) await running.catch(() => { }); const v = await sync(true); status = v === 'later' ? DONE[v] : ''; pending = false; draw(DONE[v]); };
    function draw(text) {
      const m = meta(); box.replaceChildren(); say.textContent = text || status;
      if (!m) {
        const inp = el('input'); inp.placeholder = '輸入另一台的同步碼'; inp.autocapitalize = 'characters'; inp.autocomplete = 'off'; inp.spellcheck = false; inp.setAttribute('aria-label', '同步碼');
        const start = async (code, first) => {
          if (Game.recovery) throw fail('broken');
          if (!first && !await pull(code)) throw fail('none');
          if (!put({ code, dev: newCode(), rev: 0 })) throw Object.assign(new Error('這個瀏覽器不能存資料，無法使用同步'), { kind: 'store' });
          try { await manual(); } catch (e) { if (meta()?.rev === 0) forget(); throw e; }
          if (meta()?.rev === 0) { forget(); draw('沒有連上，這台的進度沒有變動'); }
        };
        const row = el('div', 'cloud-row'); row.append(inp, button('連上', () => { const c = clean(inp.value); if (!c) throw Object.assign(new Error('同步碼是 20 個英文字母和數字，請再檢查一次'), { kind: 'typo' }); return start(c, false); }));
        box.append(el('div', 'sub', '在第一台按「建立同步碼」，再到另一台輸入同一組，之後就會自動同步。'), button('建立同步碼', () => start(newCode(), true)), row, say); return;
      }
      const code = el('div', 'cloud-code', show(m.code)), copy = button('複製同步碼', async b => { try { await navigator.clipboard.writeText(show(m.code)); say.textContent = '已複製，貼到另一台就能連上'; } catch (e) { const r = document.createRange(); r.selectNodeContents(code); const g = getSelection(); g.removeAllRanges(); g.addRange(r); say.textContent = '請手動複製上面選取的同步碼'; } });
      box.append(code, el('div', 'sub', '同步碼就像鑰匙，知道的人都能讀取和改動這份進度，請不要公開。請另外抄一份，忘記了就找不回來。'), copy, button('立刻同步', manual),
        button('停止同步', async () => { say.textContent = ''; if (await SaveUI.ask('這台裝置要停止同步嗎？\n進度會留在這台，之後可以用同步碼再連上。')) { forget(); status = ''; later = false; draw('已停止同步'); } }),
        el('div', 'sub', m.at ? '上次同步：' + new Date(m.at).toLocaleString() : '還沒同步過'), say);
    }
    draw();
  }
  boot();
  return { panel, sync, meta, usable, RULE, get busy() { return !!(running || leaving); } };
})();
