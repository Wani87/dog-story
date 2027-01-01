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
  // 存放同步紀錄的空間也可能額滿。只在本頁為同一組碼、裝置及修訂保留待核對狀態。
  let pendingReview = null, uploading = null, stoppedReview = null;
  function needsReview(m) {
    if (!m) return false;
    // 鏡像裡的標記只認換檔當時的連線。另一次連上原碼也會換裝置代號。
    return (pendingReview && m.code === pendingReview.code && m.dev === pendingReview.dev && m.rev === pendingReview.rev) ||
      (Game.hasSyncReview && Game.matchesSyncReview(m.dev, m.rev, m.at));
  }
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
      if (needsReview(m)) { delete m.ut; m.recheck = true; }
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
  function saveReview() {
    // 重開後若網站儲存已恢復，在顯示選擇前補回本機同步紀錄。未寫成功時仍留著鏡像標記。
    if (!pendingReview && !Game.hasSyncReview) return;
    const now = meta();
    if (needsReview(now) && put(now)) {
      pendingReview = null;
      Game.clearSyncReview();
    }
  }
  const sameLink = (m, now = meta()) => m?.code === now?.code && m?.dev === now?.dev;
  // 確認視窗和連線預查都會跨過非同步等待。另一頁可能只在鏡像留下接手標記。
  async function verifyLink(m, source, panel) {
    const verified = await Game.verifyWriter();
    requireWriter();
    if (!verified || source !== Game.s || !sameLink(m) || (panel && !panel.isConnected)) {
      throw Object.assign(new Error('連線或進度已變更，請重新開啟存檔視窗。'), {kind:'store'});
    }
  }
  async function forget(m) {
    // 舊上傳可能在同碼預查斷線或被換檔打斷時才完成。只在本頁暫記文件識別，不保留原碼。
    const source = Game.s;
    const review = m.recheck || needsReview(m) || uploading?.code === m.code;
    const reminder = review ? await docId(m.code) : null;
    await verifyLink(m, source);
    try {
      localStorage.removeItem(KEY);
      if (localStorage.getItem(KEY) !== null) throw new Error();
    } catch {
      throw Object.assign(new Error('無法停止同步，請確認這台裝置能修改網站資料後再試。'), {kind:'store'});
    }
    stoppedReview = reminder;
    pendingReview = null;
    Game.clearSyncReview();
    retryAt = 0; lastPush = -Infinity; seenRaw = '';
  }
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
  async function call(path, body, keepalive, canSend) {
    // 準備上傳時，另一頁可能只改了 IndexedDB。最後一次非同步工作完成後，再核對選檔依據。
    const verified = !body || await Game.verifyWriter();
    requireWriter();
    if (!verified || (canSend && !canSend()))
      throw Object.assign(new Error('無法確認目前的進度與備份，請重新同步。'), {kind:'store'});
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
    catch (e) {
      // 讀取和上傳都可能在換手後中斷。交還操作前也要核對只接手鏡像的分頁。
      await Game.verifyWriter();
      throw e?.kind ? e : fail('net');
    }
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
  async function push(code, dev, raw, log, rev, ut, keepalive, canSend) {
    const z = await pack(code, { dev, raw, log }); if (z.length > 290000) throw fail('big');
    const r = await call(':commit', { writes: [{ update: { name: DB + '/saves/' + await docId(code), fields: { z: { stringValue: z }, rev: { integerValue: String(rev) }, ver: { integerValue: String(Game.s.version || 1) } } }, updateTransforms: [{ fieldPath: 'at', setToServerValue: 'REQUEST_TIME' }], currentDocument: ut ? { updateTime: ut } : { exists: false } }] }, keepalive && z.length < 60000, canSend);
    return r.writeResults[0].updateTime;
  }

  // ---------- 比對進度 ----------
  const rawNow = () => JSON.stringify(Game.s);
  // 留言、重排隊伍、旋轉家具、挖礦等操作不一定會花時間或改變背包。
  // 只比對玩家寫的留言，不把讀過標記、自動對話或空圖鑑當成新進度。
  const lifeKeys = ['ranch','kitchen','regulars','garden','hive','butterflies','mine','depths','stall','coast','pierReply','dogWear'];
  const hasData = value => value && (typeof value !== 'object' || Object.keys(value).length > 0);
  // 只收錄玩家決定的內容。略過未讀數、打開圖鑑產生的空欄位與自動邀請。
  // 舊檔沒有預設隊伍時，在副本上使用與讀檔相同的預設值。
  const sorted = a => Array.isArray(a) ? [...new Set(a)].sort() : [];
  const entries = o => Object.entries(o || {}).sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0);
  function choices(s) {
    const dogs = s.dogs || [], home = s.home || {};
    const teams = Dogs.presets({...s, dogs, party:s.party || []});
    const named = (field) => dogs.filter(d=>d[field]).map(d=>[d.id,d[field]]);
    return {
      ...(s.specialAwards?{特別篇紀念:[s.specialAwards]}:{}),
      ...(s.nature?{自然觀察:[s.nature]}:{}),
      ...(s.civic?{共建:[s.civic]}:{}),
      ...(s.orchard?{果園:[s.orchard]}:{}),
      ...(s.rota?{輪值:[s.rota]}:{}),...(s.careers?{履歷:[s.careers]}:{}),
      ...(s.accounts?{分類帳:[s.accounts]}:{}),...(s.savings?{儲蓄:[s.savings]}:{}),
      ...(Array.isArray(s.agenda)&&s.agenda.length?{行程:s.agenda}:{}),
      食譜收藏: sorted(s.recipeStars),
      小狗收藏: dogs.filter(d=>d.favorite).map(d=>d.id),
      預設隊伍: teams.map(t=>[t.name,t.ids]),
      委託解除預留: (s.req?.list || []).filter(q=>q.released===true).map(q=>[q.npc,q.key,q.until]),
      入住: home.live || [], 睡墊: entries(home.beds), 牆壁門洞: sorted((home.walls || []).map(w=>JSON.stringify(w))),
      工作本領: [...named('fieldSkill'), ...named('workSkill'), ...entries(s.workPrefs)],
      熟伴置頂: named('pinPal'),
      稱號: s.flags?.title || '', 服裝: s.wardrobe?.sel || 'auto',
      相簿: [sorted(s.bookStars),s.displayPage || ''],
      故事選擇: dogs.map(d=>{
        const t=d.twig || {};
        return [d.id,t.mark,t.play,t.end || false,t.decor ?? t.mark,t.habit ?? t.play,
          !!t.mute,d.after?.route,!!d.after?.end];
      }),
      常用加工品: sorted(s.craftStars), 個人保留: entries(s.personalKeep),
      住宅方案:entries(s.roomPlans),展櫃:s.homeShow||'',年度紀錄:entries(s.farmYears),
      經營手帳:[sorted(s.parcel?.days),sorted(s.gardenThemes),s.gardenScene,sorted(s.artifacts),s.exhibit,s.trailWeek],
      村民往來: entries(s.neighbors),共同約定: entries(s.vows),
      畜舍名字: (s.ranch?.herd||[]).flatMap((a,i)=>a.nickname?[[i,a.nickname]]:[]),
      行事曆: [...sorted(s.trackedGoals),...(s.skipDeadline?['off']:[])],
      牧場: [s.meadow?.name || '',entries(s.meadow?.choices),!!s.flags?.muteDogStories]
    };
  }
  function choiceInfo(local, remote) {
    const a = choices(local), b = choices(remote);
    const diff = [...new Set([...Object.keys(a),...Object.keys(b)])].filter(k=>JSON.stringify(a[k]) !== JSON.stringify(b[k]));
    const describe = side => diff.slice(0,3).map(k=>{
      const v=side[k]??[];
      const other=(side===a?b:a)[k];
      if (['食譜收藏','小狗收藏','入住'].includes(k)) {
        const id=v.find(id=>!other.includes(id)) || v.find((id,i)=>id!==other[i]);
        const name=id && (k==='食譜收藏' ? Kitchen.recipe(id)?.title : DOG_BY_ID[id]?.name);
        return k+' '+v.length+(name?'（'+name+'）':'');
      }
      if (k==='睡墊') {
        const bed=v.find(([mat,id])=>!other.some(([m,x])=>m===mat&&x===id));
        const name=bed && DOG_BY_ID[bed[1]]?.name;
        return k+' '+v.length+(name?'（'+name+'）':'');
      }
      if(k==='個人保留'){
        const pair=v.find(([id,n])=>!other.some(([a,b])=>a===id&&b===n));
        return '個人保留 '+(pair?Village.itemInfo(pair[0]).name+' × '+pair[1]:v.length+' 項');
      }
      if(k==='常用加工品'){
        const id=v.find(x=>!other.includes(x));
        return k+' '+v.length+(Processing.goods[id]?'（'+Processing.goods[id].name+'）':'');
      }
      if(k==='行事曆')return '追蹤 '+v.filter(k=>k!=='off').length+' 項，睡前提醒'+(v.includes('off')?'關':'開');
      if (k==='稱號') return '稱號 '+(Titles.byId(v)?.name || (v ? '已佩戴' : '未佩戴'));
      if (k==='服裝') return '服裝 '+(Outfits.list.find(o=>o.id===v)?.name || '自動');
      if (k==='預設隊伍') {
        const i=a[k].findIndex((team,i)=>JSON.stringify(team)!==JSON.stringify(b[k][i]));
        const dog=v[i][1].find((id,n)=>id!==other[i][1][n]);
        const name=dog&&DOG_BY_ID[dog]?.name;
        return '隊伍 '+v[i][0]+'（'+v[i][1].length+' 隻'+(name?'，'+name:'')+'）';
      }
      return ['故事選擇','相簿','牧場'].includes(k) ? k+'不同' : k+' '+v.length;
    }).join('、') + (diff.length>3 ? ' 等 '+diff.length+' 項' : '');
    return diff.length ? [describe(a),describe(b)] : ['',''];
  }
  const progress = s => JSON.stringify([
    s.year, s.month, s.day, s.hour, s.gold, s.dogs.map(d => [d.id, d.trust]),
    Object.keys(s.inventory).filter(k => s.inventory[k]).sort().map(k => [k, s.inventory[k]]),
    s.farm.map(t => [t.state, t.crop || '', t.growth || 0]), s.tools, s.deco,
    s.home ? [s.home.type, s.home.items || []] : 0, s.req?.done || 0,
    s.party || [], s.helpers, s.dogBoard?.notes || [],
    lifeKeys.map(k => hasData(s[k]) ? s[k] : null),
    // 即使取消最後一個收藏，也不可退回舊版比對結果而誤認本機沒有變動。
    2, choices(s)
  ]);
  // 第一天七點可能已種花、耕作。只有真正的初始狀態才可以略過選擇與備份。
  const fresh = s => !s.dogs.length && s.year === 1 && s.month === 1 && s.day === 1 &&
    s.hour === CONFIG.DAY_START && s.gold === CONFIG.START_GOLD && !s.home &&
    !s.dogBoard?.notes?.length && JSON.stringify(choices(s)) === JSON.stringify(choices({dogs:[]})) &&
    !lifeKeys.some(k => hasData(s[k])) && s.farm.every(t => t.state === 'empty');
  const code64 = raw => btoa(unescape(encodeURIComponent(raw)));
  const step = async s => (await digest(progress(s))).slice(0, 16), chain = async (log, s) => { const f = await step(s); return [...(log || []).filter(x => x !== f), f].slice(-40); };
  const replaced = () => Object.assign(new Error('同步期間已換檔。請再按「立刻同步」核對兩份進度。'), {kind:'record'});
  // 已送出的舊快照無法撤回。若玩家在等候期間貼碼或還原，不能把舊提交當成新存檔的共同起點。
  async function upload(m, raw, s, log, rev, source, prior, keepalive, canSend) {
    const release = Game.trackUpload(source, m.dev, m.rev, m.at);
    uploading = m;
    try {
      const ut = await push(m.code, m.dev, raw, log, rev, prior, keepalive,
        () => Game.s === source && sameLink(m) && (!canSend || canSend()));
      if (!sameLink(m)) return;
      lastPush = performance.now();
      await mark(m, rev, ut, raw, s, log, source);
    } catch (e) {
      if (Game.s === source || !sameLink(m)) throw e;
      pending = true;
      pendingReview = {code:m.code, dev:m.dev, rev:m.rev};
      const verified = await Game.verifyWriter();
      requireWriter();
      if (verified) saveReview();
      throw replaced();
    } finally {
      if (uploading === m) uploading = null;
      release();
    }
  }
  async function mark(m, rev, ut, raw, s, log, source) {      // 記下「這台和雲端第 rev 版一樣」
    const [r, f] = await Promise.all([digest(raw), step(s)]);
    // POST 已受理不代表這一頁仍可更新修訂號，另一頁可能只接手了鏡像。
    const verified = await Game.verifyWriter();
    requireWriter();
    if (!verified) {
      pending = true;
      throw Object.assign(new Error('暫時無法確認本機備份，請保留同步碼，稍後再同步。'), {kind:'record'});
    }
    if (source && Game.s !== source) throw replaced();
    const now = meta();
    if (!now || now.code !== m.code || now.dev !== m.dev || now.rev > rev) return;
    delete m.recheck;
    Object.assign(m, { rev, ut, raw: r, fp: f, day: Requests.day(s), log, at: Date.now() });
    const recorded = put(m);
    if (recorded) {
      stoppedReview = null;
      if (needsReview(now)) { pendingReview = null; Game.clearSyncReview(); }
    }
    if (!recorded) {
      pending = true;
      throw Object.assign(new Error('這台裝置無法儲存同步紀錄。請保留同步碼，清出空間後再按「立刻同步」。'), {kind:'record'});
    }
  }

  // ---------- 畫面 ----------
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  function pick(title, cards, last,raw) {
    return new Promise(res => {
      const ov = el('dialog', 'cloud-pick'), box = el('div', 'cloud-box'), heading = el('b', '', title);
      heading.id = 'cloud-choice-title'; heading.tabIndex = -1; heading.autofocus = true;
      ov.setAttribute('aria-labelledby', heading.id); box.append(heading);
      if(raw)SaveCheck.compare(box,raw);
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
  function keepCloudBackup(raw, loaded, restored) {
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
      if (prior && (prior === loaded || prior === restored)) raw = prior;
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
    const retained = !fresh(Game.s) && keepCloudBackup(before, Game.loadedSource?.(before), Game.backupSource?.(before));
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
  // 重試與上傳間隔只計算本頁經過的時間。顯示給玩家的同步日期仍用裝置時間。
  let running = null, leaving = null, status = '', later = false, lastPush = -Infinity, retryAt = 0;      // later：玩家選了「先不決定」，這次開遊戲不再自動詢問
  // ask：玩家自己按的（一定問到底、錯誤會顯示）。回傳 'same'、'up'、'down'、'wait'（要問但現在不方便）、'later'
  let resumeCount = 0;
  function sync(ask) {
    if (running) return running;
    // 還原備份或貼碼會替換整份狀態。舊請求和重連補讀不得替新存檔做決定。
    const source = Game.s, link = meta();
    running = (async () => {
      // 重連可能早於上次請求的錯誤。每輪只消耗這一輪期間的新通知，沒有新通知就退回一般重試排程。
      let unrecorded, repeatedRead = false, refreshed = false, reconnected = false;
      for (;;) {
        if (Game.s !== source || !sameLink(link)) return 'wait';
        const started = resumeCount;
        try {
          const result = await run(ask, unrecorded, started, source);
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
          if (Game.s !== source || !sameLink(link)) throw e;
          const resumed = started !== resumeCount && !later && !document.hidden && Game.canWriteLocal() && !Game.storageRestricted;
          if (unrecorded) {
            // 補查本身跨過一次斷線重連時，捨棄中斷前的回覆。只再讀一次，不能重送舊快照。
            if (!repeatedRead && e.kind === 'net' && resumed && navigator.onLine !== false && await Game.verifyWriter()) {
              repeatedRead = true; pending = false; continue;
            }
            pending = true;
            throw e.kind === 'tab' ? e : unrecorded;
          }
          if (!resumed || e.choiceRead) throw e;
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
    })().finally(() => {
      running = null;
      // 備份可能已輪替，之後才斷線或停寫。保留面板輸入，依實際落盤內容重繪。
      SaveUI.refresh?.();
    });
    return running;
  }
  async function run(ask, unrecorded, started, source) {
    requireWriter();
    const m = meta(); if (!m || !Game.s || Game.recovery) return 'same';      // 存檔讀不出來時不碰雲端
    // 送出後到收到回覆前，玩家可能繼續操作。比對、上傳和記錄都用同一份快照。
    const r = await pull(m.code);
    if (unrecorded && started !== resumeCount) throw fail('net');
    // 等待回應期間可能已經開啟料理、放牧或探險，不能在交易途中替換狀態。
    if (Game.s !== source || Game.committing || document.querySelector('dialog[open]') || (!ask && !idle())) return 'wait';
    const raw = rawNow(), s = JSON.parse(raw);
    // 查不到剛才的提交或只讀到舊版時，不以補查為由再送出一筆。
    if (unrecorded && (!r || (r.rev <= m.rev && r.raw !== raw))) throw unrecorded;
    const hash = await digest(raw), at = await step(s), log = await chain(m.log, s);
    const loaded = Game.loadedSource?.(raw);
    // 舊版同步紀錄沒有納入偏好。僅當原文吻合且讀檔未改動實質進度時承接。
    const sameBase = hash === m.raw || at === m.fp ||
      (loaded && await digest(loaded) === m.raw && await step(JSON.parse(loaded)) === at);
    const eligible = await Game.verifyWriter();
    requireWriter();
    if (!eligible || !sameLink(m) || Game.s !== source || Game.committing || document.querySelector('dialog[open]') || (!ask && !idle())) return 'wait';
    // 權限或空間已恢復時補記，讓玩家選擇「先不決定」後關頁重開也能核對。
    saveReview();
    if (started !== resumeCount) {
      if (unrecorded) throw fail('net');
      // 手動重選也要作廢切換前的讀取，避免用舊卡片或舊修訂直接換檔。
      return 'refresh';
    }
    const continued = r && r.log.includes(at) && !m.log?.includes(at);
    const moved = !sameBase && !continued;
    if (!r) {
      if (m.rev && !ask) throw fail('none');
      try { await upload(m, raw, s, log, 1, source); }
      catch (e) {
        // 首次提交可能已成功，回覆卻中斷。保留修訂 0 和原碼，重試時先讀同一份。
        if (m.rev || (e.kind && e.kind !== 'net')) throw e;
        pending = true;
        throw Object.assign(new Error('未收到上傳確認。請保留這組同步碼，連線恢復後按「立刻同步」。'), {kind:'record'});
      }
      return 'up';
    }
    // 分頁共用裝置代號。雲端修訂較新時，同一台裝置也必須比對內容與歷史。
    const linked = m.rev && m.ut;
    const back = linked && Requests.day(s) < m.day;      // 這台的日期倒退（還原備份、重新開始）：不能悄悄蓋掉雲端
    if (linked && r.rev === m.rev && !back) {
      // 本機只做了讀檔整理，且雲端仍是讀入的原文。不可單靠金幣、進度指紋或修訂號跳過上傳。
      const restored = r.ut === m.ut && sameBase && loaded === r.raw;
      if (hash === m.raw || r.raw === raw || restored) { await mark(m, r.rev, r.ut, raw, s, await chain(r.log, s)); return 'same'; }
      await upload(m, raw, s, log, r.rev + 1, source, r.ut); return 'up';
    }
    // 重選本機後 POST 已成功但回覆遺失。若本頁正是從這次提交的原文讀入，
    // 只補同步紀錄，避免 adopt 把玩家沒有選的那份備份換成自己的進度。
    const acknowledged = r.rev > m.rev && r.dev === m.dev && r.log.includes(at) && Game.loadedSource?.(raw) === r.raw;
    if (r.raw === raw || acknowledged) { await mark(m, r.rev, r.ut, raw, s, await chain(r.log, s)); return 'same'; }
    if (!m.recheck && !back && (linked ? !moved : fresh(s) || r.log.includes(at))) { if (!ask && !idle()) return 'wait'; if (rawNow() !== raw) return 'wait'; return adopt(m, r, ask); }
    if (!ask && (later || !idle())) return later ? 'later' : 'wait';
    // 選擇畫面可能在背景停留很久。按下選項時重讀一次，若另一台又前進，
    // 讓玩家看到新進度再選，不能拿舊卡片覆蓋本機或備份。
    let candidate = r, title = '兩邊的進度不一樣，要用哪一份？';
    for (;;) {
      const cloud = label(candidate.raw), remote = JSON.parse(candidate.raw);
      const notes = choiceInfo(s,remote);
      const info = data => ' · ' + data.hour + ' 時' + (s.dogBoard?.notes?.length || remote.dogBoard?.notes?.length ? ' · 我的留言 ' + (data.dogBoard?.notes?.length || 0) + ' 則' : '');
      const v = await pick(title, [
        { name: '這台裝置', text: Game.summary() + info(s) + (notes[0] ? ' · '+notes[0] : ''), act: '用這一份', value: 'here' },
        { name: '雲端（另一台裝置）', text: cloud + info(remote) + (notes[1] ? ' · '+notes[1] : ''), act: '用這一份', value: 'cloud' }], '先不決定',candidate.raw);
      requireWriter();
      if (!v) { later = true; return 'later'; }
      const unchanged = () => {
        const now = meta();
        return now?.code === m.code && now.dev === m.dev && now.rev === m.rev &&
          Game.s === source && !Game.committing && !Game.recovery && !document.hidden && rawNow() === raw &&
          !document.querySelector('dialog[open],.ask-box') && (ask || idle());
      };
      if (!unchanged()) return 'wait';
      // 以這次點選為準。第三台可能在核對途中接手，斷線前的回覆不再代表最新進度。
      // 每次選擇最多補讀一次，第二次又中斷就保留兩邊，等下次同步。
      let latest;
      for (let attempt = 0; ; attempt++) {
        const checking = resumeCount;
        let failed;
        try { latest = await pull(m.code); }
        catch (e) {
          if (e.kind !== 'net') throw e;
          failed = e;
        }
        // 等待回覆時別頁也可能只接手 IndexedDB。補讀、備份、換檔或上傳前再核對一次。
        const verified = await Game.verifyWriter();
        requireWriter();
        if (!verified || !unchanged() || navigator.onLine === false) return 'wait';
        // 這次讀取已自行處理重連。不可讓外層再拿較早的通知重播選檔。
        if (checking === resumeCount) {
          if (failed) throw Object.assign(failed, {choiceRead:true});
          break;
        }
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
      const canSend = () => epoch === resumeCount && unchanged() && retained();
      if (!verified || !canSend()) return 'wait';
      await upload(m, raw, s, log, latest.rev + 1, source, latest.ut, false, canSend); return 'up';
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
    if (!meta() || running || performance.now() < retryAt) return;
    try { const v = await sync(false); backgroundStatus(v === 'later' || v === 'wait' ? DONE[v] : ''); if (v === 'down') UI.toast('已接上另一台裝置的進度', 3200); retryAt = v === 'wait' ? 0 : performance.now() + RULE.MIN; }
    catch (e) { pending = true; backgroundStatus(e.kind ? e.message : WHY.net); retryAt = performance.now() + (e.kind === 'quota' ? 3600000 : e.kind === 'race' ? 5000 : RULE.EVERY); if (!e.kind) console.warn('雲端同步', e); }
  }
  // 平常只在有變動時上傳：換日、或距離上次超過 EVERY
  let seenDay = null, seenRaw = '';
  async function tick() {
    if (!Game.canWriteLocal()) return;
    const m = meta(); if (!m || !Game.s || running || Game.recovery || document.hidden) return;
    if (!m.rev || pending) { if (!idle() || performance.now() < retryAt) return; pending = false; await auto(); if (status === DONE.wait) pending = true; seenDay = Requests.day(Game.s); return; }
    const day = Requests.day(Game.s), raw = rawNow(), turn = seenDay !== null && day !== seenDay;
    if (raw === seenRaw && !turn) return;
    if (performance.now() - lastPush < (turn ? RULE.MIN : RULE.EVERY) || Busy.is()) return;
    if (await digest(raw) === m.raw) { seenRaw = raw; seenDay = day; return; }
    seenDay = day; await auto(); if (!status) seenRaw = raw;
  }
  // 離開頁面：直接以上次同步的那一份為基礎上傳，不先讀。別台已經改過就會被擋下，下次開遊戲再處理
  async function leave() {
    if (!Game.canWriteLocal()) return;
    const m = meta(); if (!m || !m.rev || !m.ut || !Game.s || running || leaving || Game.committing || Game.recovery || later || Requests.day(Game.s) < m.day) return;
    const origin = Game.s, raw = rawNow(), s = JSON.parse(raw);
    leaving = (async () => {
      if (await digest(raw) === m.raw || performance.now() < retryAt && status) return;
      const source = Game.loadedSource?.(raw);
      if (source && await digest(source) === m.raw) {
        const current = await step(s);
        if (current === m.fp || current === await step(JSON.parse(source))) return;
      }
      if (!await Game.verifyWriter()) { pending = true; return; }
      await upload(m, raw, s, await chain(m.log, s), m.rev + 1, origin, m.ut, true);
      SaveUI.refresh?.();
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
    const manual = async () => {
      const link = meta();
      if (leaving) await leaving;
      if (running) await running.catch(() => { });
      if (!sameLink(link)) return;
      const v = await sync(true);
      if (!sameLink(link)) return;
      status = v === 'later' ? DONE[v] : ''; pending = v === 'wait'; draw(DONE[v]);
    };
    function draw(text) {
      const m = meta(); box.replaceChildren(); say.textContent = text || status;
      if (!m) {
        const inp = el('input'); inp.placeholder = '輸入另一台的同步碼'; inp.autocapitalize = 'characters'; inp.autocomplete = 'off'; inp.spellcheck = false; inp.setAttribute('aria-label', '同步碼');
        const start = async (code, first) => {
          if (Game.recovery) throw fail('broken');
          const source = Game.s, rejoining = uploading?.code === code ||
            (stoppedReview && stoppedReview === await docId(code));
          if (!first && !await pull(code)) throw fail('none');
          await verifyLink(null, source, box);
          const link = { code, dev: newCode(), rev: 0 };
          if (rejoining) link.recheck = true;
          if (!put(link)) throw Object.assign(new Error('這個瀏覽器不能存資料，無法使用同步'), { kind: 'store' });
          try { await manual(); } catch (e) {
            if (e.kind === 'record') {
              draw(e.message);
              box.querySelector('button')?.before(say);
              say.scrollIntoView({block:'center'});
            } else if (sameLink(link) && meta()?.rev === 0) await forget(link);
            throw e;
          }
          if (sameLink(link) && meta()?.rev === 0) { await forget(link); draw('沒有連上，這台的進度沒有變動'); }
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
        button('停止同步', async () => { say.textContent = ''; if (await SaveUI.ask('這台裝置要停止同步嗎？\n進度會留在這台，之後可以用同步碼再連上。')) { await forget(m); status = ''; later = false; draw('已停止同步'); } }),
        el('div', 'sub', m.at ? '上次同步：' + new Date(m.at).toLocaleString() : '還沒同步過'), say);
    }
    draw();
  }
  boot();
  return { panel, sync, meta, usable, RULE, get busy() { return !!(running || leaving); } };
})();
