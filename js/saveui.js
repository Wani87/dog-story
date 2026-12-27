// 存檔碼介面：localStorage 不能用（例如某些網頁沙盒）或要換裝置時，手動備份/還原進度
const SaveUI = (() => {
  const $ = id => document.getElementById(id);
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text) Art.fill(e, text); return e; }
  function close() { $('panel').classList.add('hidden'); }
  // 遊戲內的確認視窗。claude.ai 的內嵌框架會擋掉瀏覽器的 confirm()，所以不能用它
  function ask(text) {
    return new Promise(res => {
      const ov = el('div', 'ask-box'); ov.style.cssText = 'position:fixed;inset:0;z-index:70;background:rgba(10,12,30,.6);display:flex;align-items:center;justify-content:center;padding:16px';
      const box = el('div', 'v-box'); box.style.cssText = 'background:#fff8e8;color:#4a3524;border-radius:18px;padding:20px 24px;max-width:360px;white-space:pre-line';
      box.appendChild(el('div', '', text));
      const end = v => { ov.remove(); res(v); };
      const yes = el('button', 'ok', '確定'), no = el('button', 'cp', '取消'); yes.onclick = () => end(true); no.onclick = () => end(false);
      box.appendChild(no); box.appendChild(yes); ov.appendChild(box); document.body.appendChild(ov);
    });
  }
  const why = text => Game.importError === 'newer' ? '這份存檔來自比較新的遊戲版本，請重新整理頁面後再試。' : text;
  async function approve(code,msg){
    const summary=Game.preview(code);
    if(!summary){msg.textContent=why('存檔碼無效，進度沒有變動。');return false;}
    msg.textContent='匯入預覽 · '+summary;
    return ask('匯入預覽\n'+summary+'\n確定取代目前進度？');
  }
  function saved(text){
    UI.toast(!Game.storageOK ? '已讀入，但儲存失敗。請立即匯出存檔碼。' :
      !Game.backupOK ? '備份空間不足，請另外下載存檔。' : text);
  }
  function open() {
    const box = el('div', 'v-box wide');
    box.appendChild(el('h2', '', '💾 存檔'));
    box.appendChild(el('div', 'sub', Game.storageOK ? '進度會自動存在這個瀏覽器裡，關閉或重新整理時也會馬上存。要換裝置或備份，可複製下面的存檔碼。' : '這個環境無法自動存檔。請定期複製存檔碼，下次貼上就能繼續。'));
    if (typeof CloudSave !== 'undefined') CloudSave.panel(box);      // 雲端同步碼，只在 Pages 版出現
    box.appendChild(el('h4', '', '我的存檔碼'));
    box.appendChild(el('div','sub',new Date().toLocaleDateString()+' · '+Game.summary()));
    if(!Game.backupOK)box.appendChild(el('div','sub','備份空間不足，請另存檔案。'));
    const out = el('textarea', 'code'); out.readOnly = true; out.value = Game.exportCode(); out.rows = 4; box.appendChild(out);
    const copy = el('button', 'cp', '複製存檔碼');
    copy.onclick = async () => {
      try { await navigator.clipboard.writeText(out.value); copy.textContent = '✔ 已複製'; }
      catch (e) { out.select(); copy.textContent = '請按 Ctrl+C 複製（已選取）'; }
    };
    box.appendChild(copy);
    box.appendChild(el('h4', '', '載入存檔碼'));
    const inp = el('textarea', 'code'); inp.rows = 3; inp.placeholder = '把存檔碼貼在這裡'; box.appendChild(inp);
    const load = el('button', 'cp', '載入');
    const msg = el('div', 'sub', '');
    load.onclick = async () => {
      if (!inp.value.trim()) { msg.textContent = '請先貼上存檔碼'; return; }
      const code=inp.value; if(!await approve(code,msg))return; if (Game.importCode(code)) { World.teleportHeroHome(); close(); saved('已載入並儲存進度'); }
      else msg.textContent = why('存檔碼不正確，請確認有完整複製。') + '目前的進度沒有變動。';
    };
    box.appendChild(load); box.appendChild(msg);
    const baks = Game.backups();
    box.appendChild(el('h4', '', '自動備份（最近 3 天與重要變更）'));
    if (!baks.length) box.appendChild(el('div', 'sub', '還沒有備份。每過一天會自動留下前一天的進度。'));
    baks.forEach(b => {
      const row = el('div', 'sub', b.label + ' '), btn = el('button', 'cp', '還原這份');
      btn.onclick = async () => { if (!await ask('用這份備份取代目前的進度？目前進度會消失。')) return; if (Game.importCode(btoa(unescape(encodeURIComponent(b.raw))))) { World.teleportHeroHome(); close(); saved('已還原備份'); } else msg.textContent = why('這份備份無法使用。') + '目前的進度沒有變動。'; };
      row.appendChild(btn); box.appendChild(row);
    });
    const dl = el('button', 'cp', '下載存檔檔案');
    dl.onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([Game.exportCode()], { type: 'text/plain' })); a.download = 'dog-story-save-' + new Date().toISOString().slice(0, 10) + '.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
    if (window.self === window.top) box.appendChild(dl);      // 內嵌在 claude.ai 時瀏覽器不准下載，按了沒反應，改用存檔碼
    const c = el('button', 'ok', '關閉'); c.onclick = close; box.appendChild(c);
    $('panel-body').innerHTML = ''; $('panel-body').appendChild(box); $('panel').classList.remove('hidden');
  }
  // 主存檔讀不出來：蓋在最上層，玩家選擇前不會寫入任何存檔
  function recover() {
    const rc = Game.recovery; if (!rc) return;
    const ov = el('div'); ov.style.cssText = 'position:fixed;inset:0;z-index:60;background:rgba(10,12,30,.8);display:flex;align-items:center;justify-content:center;padding:16px;overflow:auto';
    const box = el('div', 'v-box wide'); box.style.cssText = 'background:#fff8e8;border-radius:18px;padding:20px 24px;max-height:90vh;overflow:auto'; ov.appendChild(box);      // 不在 #panel 裡，底板要自己畫
    if (rc.newer) {      // 存檔比程式新：不提供備份和重新開始，免得舊版頁面蓋掉新進度
      box.appendChild(el('h2', '', '請更新遊戲頁面'));
      box.appendChild(el('div', 'sub', '你的存檔來自比較新的遊戲版本，這個頁面是舊版。進度沒有壞，也不會被改動，重新整理就能繼續玩。如果還是看到這個畫面，請關掉分頁再重新開啟遊戲。'));
      const re = el('button', 'cp', '重新整理'); re.onclick = () => location.reload(); box.appendChild(re);
      document.body.appendChild(ov); return;
    }
    box.appendChild(el('h2', '', '⚠️ 存檔讀取失敗'));
    box.appendChild(el('div', 'sub', '主存檔讀不出來（' + rc.error + '）。在你選擇之前，遊戲不會寫入任何存檔，原本的資料也已另外保留。'));
    const msg = el('div', 'sub', '');
    const done = raw => { if (Game.resolveRecovery(raw)) { ov.remove(); World.teleportHeroHome(); UI.toast(raw ? '已還原存檔' : '已重新開始'); } else msg.textContent = '這份存檔也無法使用。'; };
    const baks = Game.backups();
    box.appendChild(el('h4', '', '用備份繼續'));
    if (!baks.length) box.appendChild(el('div', 'sub', '沒有可用的備份。'));
    baks.forEach(b => { const r = el('div', 'sub', b.label + ' '), btn = el('button', 'cp', '還原這份'); btn.onclick = () => done(b.raw); r.appendChild(btn); box.appendChild(r); });
    if (rc.broken) {
      box.appendChild(el('h4', '', '保留壞掉的存檔'));
      const t = el('textarea', 'code'); t.readOnly = true; t.rows = 3; t.value = rc.broken; box.appendChild(t);
      const cp = el('button', 'cp', '複製原始存檔內容'); cp.onclick = async () => { try { await navigator.clipboard.writeText(rc.broken); cp.textContent = '✔ 已複製'; } catch (e) { t.select(); cp.textContent = '請按 Ctrl+C 複製（已選取）'; } };
      box.appendChild(cp);
    }
    box.appendChild(el('h4', '', '貼上存檔碼'));
    const inp = el('textarea', 'code'); inp.rows = 2; inp.placeholder = '把之前備份的存檔碼貼在這裡'; box.appendChild(inp);
    const ld = el('button', 'cp', '載入存檔碼'); ld.onclick = async () => { if (!inp.value.trim()) { msg.textContent = '請先貼上存檔碼'; return; } const code=inp.value; if(!await approve(code,msg))return; if (Game.importCode(code)) { ov.remove(); World.teleportHeroHome(); saved('已載入並儲存進度'); } else msg.textContent = why('存檔碼不正確。'); };
    box.appendChild(ld); box.appendChild(msg);
    box.appendChild(el('h4', '', '放棄舊進度'));
    const nw = el('button', 'cp', '重新開始新遊戲'); nw.onclick = async () => { if (await ask('確定放棄舊進度重新開始？')) done(null); }; box.appendChild(nw);
    document.body.appendChild(ov);
  }
  // 存檔寫入失敗：顯示提示並在 💾 按鈕加警示
  function watch() {
    Game.onStorageFail(() => {
      const b = document.getElementById('btn-save'); if (b) b.classList.add('warn');
      UI.toast('⚠️ 無法自動存檔！請到' + Meadow.path('save') + ' 複製存檔碼或下載存檔檔案，避免進度遺失', 7000);
    });
  }
  return { open, recover, watch, ask };
})();
