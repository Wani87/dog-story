// 存檔碼介面：localStorage 不能用（例如某些網頁沙盒）或要換裝置時，手動備份/還原進度
const SaveUI = (() => {
  const $ = id => document.getElementById(id);
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text) Art.fill(e, text); return e; }
  function close() { $('panel').classList.add('hidden'); }
  // 遊戲內的確認視窗。claude.ai 的內嵌框架會擋掉瀏覽器的 confirm()，所以不能用它
  function ask(text,raw) {
    return new Promise(res => {
      const ov = el('div', 'ask-box save-confirm');
      const box = el('div', 'v-box');
      box.appendChild(el('div', '', text));
      if(raw)SaveCheck.compare(box,raw);
      const previous = document.activeElement;
      const end = v => { ov.remove(); previous?.focus({preventScroll:true}); res(v); };
      const yes = el('button', 'ok', '確定'), no = el('button', 'cp', '取消'); yes.onclick = () => end(true); no.onclick = () => end(false);
      ov.onkeydown = e => { e.stopPropagation(); if (e.key === 'Escape') end(false); };
      box.appendChild(no); box.appendChild(yes); ov.appendChild(box); document.body.appendChild(ov);
      no.focus({preventScroll:true});
    });
  }
  const why = text => Game.importError === 'newer' ? '這份存檔來自比較新的遊戲版本，請重新整理頁面後再試。' :
    Game.importError === 'store' ? '無法儲存。請清出空間後再試。' : text;
  async function approve(code,msg){
    const summary=Game.preview(code);
    if(!summary){msg.textContent=why('存檔碼無效，進度沒有變動。');return false;}
    msg.textContent='匯入預覽 · '+summary;
    const owner=Game.s,was=JSON.stringify(owner);
    return await ask('匯入預覽\n'+summary+'\n確定取代目前進度？',decodeURIComponent(escape(atob(code.trim()))))&&Game.s===owner&&JSON.stringify(owner)===was;
  }
  function saved(text){
    UI.toast(!Game.storageOK ? '已讀入，但儲存失敗。請立即匯出存檔碼。' :
      !Game.backupOK ? '備份空間不足，請另外下載存檔。' : text);
  }
  // 確認後仍要等寫入結果。只有鏡像可用時，交易中止必須留下輸入和原畫面。
  async function submitSelection(msg, redraw, active, finish, code) {
    if (!active() || offerRecheck(msg, redraw)) return;
    const result = code === undefined ? await Game.restartRecovery(active) : await Game.restoreCode(code, active);
    if (result === 'ok') { finish(); return; }
    if (!active() || offerRecheck(msg, redraw)) return;
    msg.textContent = result === 'store' ? '無法儲存。請保留存檔碼，清出空間後再試。' :
      result === 'blocked' ? '無法確認目前的存檔，請關閉其他分頁後再試。' : why('存檔碼無效，進度沒有變動。');
    msg.scrollIntoView({block:'nearest'});
  }
  // 同步完成後只更新匯出和還原清單，保留玩家正在貼上的文字。
  function refresh() { $('panel-body')?.querySelector('.save-progress')?.dispatchEvent(new Event('save-refresh')); }
  function downloadCode(code, name) {
    let url;
    try {
      const a = el('a');
      url = URL.createObjectURL(new Blob([code],{type:'text/plain'}));
      a.href = url; a.download = 'dog-story-' + name + '.txt'; a.click();
      return true;
    } catch { return false; }
    finally { if (url) setTimeout(() => URL.revokeObjectURL(url), 30000); }
  }
  // 瀏覽器無法取消已送出的複製。只允許一筆，過久、離頁或改操作其他欄位後不再採用回覆。
  let copying = false;
  async function copyText(code, owner) {
    if (copying) return 'busy';
    copying = true;
    let stale = document.hidden;
    const abandon = () => { stale = true; };
    const timer = setTimeout(abandon, 3000);
    const events = ['visibilitychange','pagehide','focusin','pointerdown','keydown'];
    for (const type of events) window.addEventListener(type, abandon, true);
    let result;
    try { await navigator.clipboard.writeText(code); result = 'ok'; }
    catch { result = 'denied'; }
    finally {
      clearTimeout(timer);
      for (const type of events) window.removeEventListener(type, abandon, true);
      copying = false;
      for (const next of document.querySelectorAll('.snapshot-copy button:disabled')) {
        next.disabled = false;
        if (next !== owner) next.parentElement.querySelector('[role=status]').textContent = '這份尚未複製。請確認後再按複製。';
      }
    }
    return stale || document.hidden || !owner.isConnected || owner.closest('.hidden,[hidden],dialog:not([open])') ? 'stale' : result;
  }
  // 瀏覽器可能默默取消下載。把同一份碼留在原按鈕旁，不覆寫貼到匯入欄的草稿。
  function downloadSnapshot(raw, name, button, caption) {
    const code = btoa(unescape(encodeURIComponent(raw)));
    const requested = downloadCode(code, name + '-' + Date.now());
    button.closest('.v-box').querySelector('.snapshot-copy')?.remove();
    const group = el('div','snapshot-copy');
    const note = el('div','',requested ? '請確認檔案已保存。若沒有，請複製下方存檔碼。' : '無法下載。請先複製下方存檔碼再離開。');
    note.setAttribute('role','status');
    const field = el('textarea','code'), copy = el('button','cp',caption || '複製這份存檔碼');
    field.readOnly = true; field.rows = 2; field.value = code;
    field.setAttribute('aria-label',button.textContent.replace('下載',''));
    copy.type = 'button'; group.tabIndex = -1;
    if (copying) {
      copy.disabled = true;
      note.textContent = '等待上次複製。可長按手動保存這份。';
    }
    copy.onclick = async () => {
      if (copying) return;
      copy.disabled = true;
      note.textContent = '複製中。也可長按手動複製或下載。';
      group.focus({preventScroll:true});
      const result = await copyText(code, copy);
      if (!group.isConnected) return;
      if (result === 'ok') {
        note.textContent = '已複製。請貼到安全的地方保存。';
      } else if (result === 'denied') {
        note.textContent = '已選取存檔碼，請長按或使用鍵盤手動複製。';
        field.focus({preventScroll:true}); field.select();
      } else {
        note.textContent = '請確認剪貼簿，或長按手動複製。';
        return;
      }
      group.scrollIntoView({block:'center'});
    };
    group.append(note,field,copy);
    (button.closest('.tab-option') || button).after(group);
    (copy.disabled ? group : copy).focus({preventScroll:true}); group.scrollIntoView({block:'center'});
  }
  function cachedDownload(b) {
    const dl = el('button','cp','下載原備份存檔碼');
    dl.onclick = () => downloadSnapshot(b.raw,'backup',dl);
    return dl;
  }
  // 整庫關閉不是空間不足。不對剛開啟的資料庫沿用上一次的確認。
  function offerRecheck(msg, redraw, selected) {
    if (!Game.mirrorStatus) return false;
    const box = msg.closest('.v-box');
    box.querySelector('.recheck-storage')?.parentElement.replaceChildren();
    msg.textContent = Game.mirrorStatus === 'permission' ? '儲存權限已變更。請允許網站儲存，再重新核對。' :
      '瀏覽器備份已關閉。請先核對存檔，再重新選擇。';
    if (Game.mirrorStatus === 'reload') {
      msg.textContent = '目前無法讀取這個版本的備份。請保留存檔碼，關閉其他分頁後重新整理。';
    } else {
      const retry = el('button','cp recheck-storage','重新核對');
      retry.type = 'button';
      retry.onclick = async () => {
        if (retry.disabled) return;
        retry.disabled = true;
        const ok = await Game.recheckRecovery();
        if (!msg.isConnected) return;
        if (ok) {
          redraw?.();
          msg.textContent = Game.recovery?.tabs ? '已核對。請從畫面保留的進度中重選。' :
            Game.backups().length ? '已核對。請重新選擇備份或載入存檔碼。' : '已核對。請貼上存檔碼來還原進度。';
        } else {
          msg.textContent = '尚無法核對。請先備份，再允許網站儲存資料並關閉其他分頁後重試。';
          if (Game.canWrite()) { retry.disabled = false; msg.appendChild(retry); }
          if (selected) msg.appendChild(cachedDownload(selected));
        }
        msg.scrollIntoView({block:'center'});
      };
      msg.appendChild(retry); retry.focus({preventScroll:true});
    }
    if (selected && (!Game.canWriteLocal() || Game.mirrorStatus === 'reload')) msg.appendChild(cachedDownload(selected));
    msg.scrollIntoView({block:'center'});
    return true;
  }
  // 只重畫備份清單，保留玩家貼到輸入框的內容。兩個入口共用同一套核對。
  function backupList(box, manual, finish) {
    const status = el('div', 'sub backup-notice'), list = el('div'), retained = el('div');
    status.setAttribute('role','status'); status.tabIndex = -1;
    box.append(el('h4','',manual ? '自動備份（最近 3 天與重要變更）' : '用備份繼續'), status, list, retained);
    let choosing = false, previous = [];
    const snapshots = new Map();
    function redraw() {
      list.replaceChildren();
      const entries = Game.backups();
      // 清庫可能移除最後一份鏡像。只提供手動匯出，不讓舊按鈕直接覆蓋新進度。
      for (const b of previous) {
        if ((!manual || b.key === '_tabMirror') && !entries.some(v => v.key === b.key) && !snapshots.has(b.key))
          snapshots.set(b.key, b);
      }
      previous = entries;
      retained.replaceChildren();
      for (const b of snapshots.values()) {
        if (entries.some(v => v.raw === b.raw)) continue;
        const row = el('div','sub','這份備份僅留在本頁。請在關頁前下載。');
        row.append(el('div','',b.label),cachedDownload(b)); retained.appendChild(row);
      }
      if (!entries.length) list.appendChild(el('div','sub',manual ? '還沒有備份。每過一天會自動留下前一天的進度。' : '沒有可用的備份。'));
      for (const b of entries) {
        const row = el('div','sub backup-row',b.label+' '), btn = el('button','cp','還原這份');
        btn.onclick = async () => {
          if (choosing) return;
          choosing = true;
          try {
            const owner=Game.s,was=JSON.stringify(owner);
            if (manual && (!await ask('用這份備份取代目前的進度？目前進度會消失。',b.raw)||Game.s!==owner||JSON.stringify(owner)!==was)) return;
            const active = () => box.isConnected && (!manual || !$('panel').classList.contains('hidden'));
            const result = await Game.restoreBackup(b, active);
            if (result === 'ok') { finish(); return; }
            if (!active()) return;
            if (offerRecheck(status, redraw, b)) return;
            if (result === 'changed') redraw();
            status.textContent = result === 'changed' ? '備份已變更或移除，請重新核對後再選。' :
              result === 'store' ? '無法儲存。請清出空間後再試。' :
              result === 'blocked' ? '無法確認目前的存檔，請關閉其他分頁後再試。' : why('這份備份無法使用。');
            status.focus({preventScroll:true}); status.scrollIntoView({block:'center'});
          } finally { choosing = false; }
        };
        row.appendChild(btn); list.appendChild(row);
      }
    }
    return redraw;
  }
  function open() {
    const box = el('div', 'v-box wide save-progress');
    box.appendChild(el('h2', '', '💾 存檔'));
    const notice = el('div','sub'), retry = el('button','cp save-retry','重試儲存');
    notice.setAttribute('role','status');
    box.append(notice,retry);
    SaveCheck.health(box);
    retry.onclick = async () => {
      if (retry.disabled) return;
      retry.disabled = true;
      try {
        const ok = await Game.flushForUpdate();
        if (Game.storageRestricted) { redraw(); return; }
        notice.textContent = ok ? '進度已儲存在這台裝置。' : '仍無法確認存檔。請先複製存檔碼或下載存檔檔案，再清出空間。';
      } finally { retry.disabled = false; }
    };
    const cloud = el('div'); box.appendChild(cloud);
    box.appendChild(el('h4', '', '我的存檔碼'));
    const summary = el('div','sub'); box.appendChild(summary);
    if(!Game.backupOK)box.appendChild(el('div','sub','備份空間不足，請另存檔案。'));
    const out = el('textarea', 'code'); out.readOnly = true; out.rows = 4; box.appendChild(out);
    const copy = el('button', 'cp', '複製存檔碼');
    copy.onclick = async () => {
      const code = Game.exportCode(); out.value = code;
      copy.textContent = '等待複製，可先手動保存或下載';
      const result = await copyText(code, copy);
      if (out.value !== code || !copy.isConnected) return;
      if (result === 'ok') copy.textContent = '✔ 已複製';
      else if (result === 'denied') { out.select(); copy.textContent = '請按 Ctrl+C 複製（已選取）'; }
      else copy.textContent = '複製存檔碼';
    };
    box.appendChild(copy);
    box.appendChild(el('h4', '', '載入存檔碼'));
    const inp = el('textarea', 'code'); inp.rows = 3; inp.placeholder = '把存檔碼貼在這裡'; box.appendChild(inp);
    const load = el('button', 'cp', '載入');
    const msg = el('div', 'sub', '');
    load.onclick = async () => {
      if (!inp.value.trim()) { msg.textContent = '請先貼上存檔碼'; return; }
      const code=inp.value;
      if (!await approve(code,msg)) return;
      await submitSelection(msg, redrawBackups, () => box.isConnected && !$('panel').classList.contains('hidden'),
        () => { if (box.isConnected) close(); World.teleportHeroHome(); saved('已載入並儲存進度'); }, code);
    };
    box.appendChild(load); box.appendChild(msg);
    const redrawBackups = backupList(box, true, () => { World.teleportHeroHome(); close(); saved('已還原備份'); });
    function redraw() {
      const restricted = Game.storageRestricted;
      if (Game.mainOnly && Game.storageOK) {
        notice.textContent = '主檔已儲存，瀏覽器備份暫時無法更新。請先下載存檔碼，再按「重試儲存」。';
      } else if (restricted) {
        notice.textContent = (Game.storageOK ? '目前只存在瀏覽器備份中。' : '進度尚未儲存。') +
          '請先下載或複製存檔碼。允許網站儲存資料後，再按「重試儲存」。';
      } else {
        notice.textContent = Game.storageOK ? '進度會自動存在這個瀏覽器裡，關閉或重新整理時也會馬上存。要換裝置或備份，可複製下面的存檔碼。' : '最新進度尚未儲存。請先複製存檔碼或下載檔案，清出空間後重試。';
        if (!cloud.childElementCount && typeof CloudSave !== 'undefined') CloudSave.panel(cloud);
      }
      cloud.hidden = restricted;
      retry.style.display = !restricted && Game.storageOK ? 'none' : 'block';
      summary.textContent = new Date().toLocaleDateString()+' · '+Game.summary();
      const code = Game.exportCode();
      if (out.value !== code) { out.value = code; copy.textContent = '複製存檔碼'; }
      redrawBackups();
    }
    redraw(); box.addEventListener('save-refresh',redraw);
    const dl = el('button', 'cp', '下載存檔檔案');
    dl.onclick = () => {
      const code = Game.exportCode();
      out.value = code; copy.textContent = '複製存檔碼';
      if (!downloadCode(code, 'save-' + new Date().toISOString().slice(0,10))) {
        copy.textContent = '無法下載，請複製存檔碼';
        copy.focus({preventScroll:true}); copy.scrollIntoView({block:'center'});
      }
    };
    if (window.self === window.top) box.appendChild(dl);      // 內嵌在 claude.ai 時瀏覽器不准下載，按了沒反應，改用存檔碼
    const c = el('button', 'ok', '關閉'); c.onclick = close; box.appendChild(c);
    $('panel-body').innerHTML = ''; $('panel-body').appendChild(box); $('panel').classList.remove('hidden');
  }
  // 主存檔讀不出來：蓋在最上層，玩家選擇前不會寫入任何存檔
  function recover() {
    const rc = Game.recovery; if (!rc) return;
    const ov = el('div', 'save-recovery');
    const box = el('div', 'v-box wide'); ov.appendChild(box);
    if (rc.linkBlocked) {
      box.classList.add('backup-recovery');
      box.appendChild(el('h2', '', '請先確認儲存空間'));
      box.appendChild(el('div', 'sub', '找不到本機進度，也無法更新同步紀錄。已暫停存檔與上傳。請允許網站儲存資料或清出空間後重新整理。'));
      const re = el('button', 'cp', '重新整理'); re.onclick = () => location.reload(); box.appendChild(re);
      document.body.appendChild(ov); return;
    }
    if (rc.newer) {      // 存檔比程式新：不提供備份和重新開始，免得舊版頁面蓋掉新進度
      box.appendChild(el('h2', '', '請更新遊戲頁面'));
      box.appendChild(el('div', 'sub', '你的存檔來自比較新的遊戲版本，這個頁面是舊版。進度沒有壞，也不會被改動，重新整理就能繼續玩。如果還是看到這個畫面，請關掉分頁再重新開啟遊戲。'));
      const re = el('button', 'cp', '重新整理'); re.onclick = () => location.reload(); box.appendChild(re);
      document.body.appendChild(ov); return;
    }
    if (rc.tabs) {
      const dialog = el('dialog','tab-recovery');
      dialog.setAttribute('aria-label','選擇分頁進度');
      dialog.oncancel = e => e.preventDefault();
      dialog.onkeydown = e => e.stopPropagation();
      dialog.appendChild(box);
      const three = !!rc.tabs.extra;
      if (three) dialog.classList.add('three-saves');
      const heading = el('h2', '', three ? '裝置上有三份不同的進度' : rc.split ? '裝置上有兩份不同的進度' : '兩個分頁的進度不同');
      heading.tabIndex = -1; heading.autofocus = true;
      box.appendChild(heading);
      box.appendChild(el('div', 'sub', '請先關閉其他遊戲分頁。沒選的進度會自動備份。'));
      const msg = el('div','sub',''); msg.setAttribute('role','status');
      let choosing = false;
      const options = rc.missingProtection
        ? [['protected','第一份進度','第一份'],['other','第二份進度','第二份']]
        : [['protected','新版保護的進度','新版'],['other',three ? '第二份進度' : rc.split ? '另一份進度' : '另一頁寫入的進度',three ? '第二份' : rc.split ? '另一份' : '另一頁']];
      if (three) options.push(['extra','第三份進度','第三份']);
      for (const [key, title, name] of options) {
        const group = el('div','tab-option');
        const raw = rc.tabs[key], data = JSON.parse(raw);
        const label = Game.dateText(data) + ' ' + data.hour + ' 時 · ' + data.gold + ' 金幣 · ' + data.dogs.length + ' 隻犬 · 花床 ' +
          (data.garden?.beds?.filter(Boolean).length || 0) + ' · 留言 ' + (data.dogBoard?.notes?.length || 0);
        const use = el('button','cp');
        use.append(el('strong','',title), document.createTextNode('　' + label));
        use.dataset.tabSave = key; use.type = 'button';
        use.onclick = async () => {
          if (choosing) return;
          if (offerRecheck(msg)) return;
          choosing = true;
          const ok = await Game.resolveTab(raw);
          choosing = false;
          if (!ok) {
            if (offerRecheck(msg)) return;
            msg.textContent = Game.canWrite() ? '無法安全備份或儲存。請先下載每份存檔碼，清出空間後再試。' : '另一頁已更動進度，請關閉其他分頁並重新載入。';
            msg.scrollIntoView({block:'nearest'});
            return;
          }
          dialog.close(); dialog.remove(); World.teleportHeroHome(); UI.toast('已選定進度，沒選的進度可從自動備份還原。');
        };
        group.appendChild(use);
        const details=el('details');details.append(el('summary','','比較進度'));
        SaveCheck.compare(details,raw,JSON.parse(Object.values(rc.tabs).find(x=>x!==raw)||raw));group.append(details);
        const dl = el('button','cp','下載' + name + '存檔碼');
        dl.onclick = () => downloadSnapshot(raw,key,dl,'複製' + name + '（' + data.gold + ' 金幣）');
        dl.dataset.tabDownload = key; group.appendChild(dl); box.appendChild(group);
      }
      box.appendChild(msg); document.body.appendChild(dialog); dialog.showModal(); return;
    }
    box.classList.add('backup-recovery');
    const title = el('h2', '', rc.missing ? '找到備份，請選擇進度' : '⚠️ 存檔讀取失敗');
    title.tabIndex = -1;
    box.appendChild(title);
    box.appendChild(el('div', 'sub', rc.missing
      ? '找不到主存檔。請核對日期和金幣，還原一份備份或貼上存檔碼。選擇前暫停存檔與同步。'
      : '主存檔讀不出來（' + rc.error + '）。在你選擇之前，遊戲不會寫入任何存檔，原本的資料也已另外保留。'));
    const msg = el('div', 'sub', '');
    msg.setAttribute('role','status');
    const submit = code => submitSelection(msg, redrawBackups, () => ov.isConnected && Game.recovery === rc,
      () => { ov.remove(); World.teleportHeroHome(); saved(code === undefined ? '已重新開始' : '已載入並儲存進度'); }, code);
    const redrawBackups = backupList(box, false, () => { ov.remove(); World.teleportHeroHome(); UI.toast('已還原存檔'); });
    redrawBackups();
    if (rc.broken) {
      box.appendChild(el('h4', '', '保留壞掉的存檔'));
      const t = el('textarea', 'code'); t.readOnly = true; t.rows = 3; t.value = rc.broken; box.appendChild(t);
      const cp = el('button', 'cp', '複製原始存檔內容');
      cp.onclick = async () => {
        cp.textContent = '等待複製，可先手動保存';
        const result = await copyText(rc.broken, cp);
        if (result === 'ok') cp.textContent = '✔ 已複製';
        else if (result === 'denied') { t.select(); cp.textContent = '請按 Ctrl+C 複製（已選取）'; }
        else cp.textContent = '複製原始存檔內容';
      };
      box.appendChild(cp);
    }
    box.appendChild(el('h4', '', '貼上存檔碼'));
    const inp = el('textarea', 'code'); inp.rows = 2; inp.placeholder = '把之前備份的存檔碼貼在這裡'; box.appendChild(inp);
    const ld = el('button', 'cp', '載入存檔碼');
    ld.onclick = async () => {
      const code = inp.value;
      if (!code.trim()) { msg.textContent = '請先貼上存檔碼'; return; }
      if (await approve(code,msg)) await submit(code);
    };
    box.appendChild(ld); box.appendChild(msg);
    box.appendChild(el('h4', '', '放棄舊進度'));
    const nw = el('button', 'cp', '重新開始新遊戲'); nw.onclick = async () => { if (await ask('確定放棄舊進度重新開始？')) await submit(); }; box.appendChild(nw);
    document.body.appendChild(ov); title.focus({preventScroll:true});
  }
  // 存檔寫入失敗：顯示提示並在 💾 按鈕加警示
  function watch() {
    // 直向轉成短橫向時維持核對按鈕可見，玩家已移往輸入框時不搶回捲動位置。
    window.addEventListener('resize', () => {
      if (document.activeElement?.matches('.snapshot-copy, .snapshot-copy button, .snapshot-copy textarea')) requestAnimationFrame(() => {
        const target = document.querySelector('.snapshot-copy:focus button, .snapshot-copy :focus');
        if (target) {
          const group = target.closest('.snapshot-copy');
          (group.offsetHeight <= target.closest('.v-box').clientHeight ? group : target).scrollIntoView({block:'center'});
        }
      });
      if (document.activeElement?.matches('.recheck-storage')) requestAnimationFrame(() => {
        document.querySelector('.recheck-storage:focus')?.parentElement.scrollIntoView({block:'center'});
      });
    });
    Game.onStorageChange(ok => queueMicrotask(() => {
      const b = $('btn-save'); if (b) b.classList.toggle('warn', !ok || Game.storageRestricted);
      refresh();
      if (!ok) UI.toast('⚠️ 無法自動存檔！請到' + Meadow.path('save') + ' 複製存檔碼或下載存檔檔案，避免進度遺失', 7000);
      else if (Game.storageRestricted) UI.toast((Game.mainOnly ? '備份暫時無法更新' : '網站儲存權限受限') + '，請到' + Meadow.path('save') + '備份或重試。', 6000);
    }));
  }
  return { open, recover, watch, ask, refresh, copyText };
})();
