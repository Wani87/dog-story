// 資料覆蓋：讀取「角色／小狗／NPC 編輯器」匯出的 JSON（格式 farm-data v1），覆蓋預設資料。
// 來源（後者優先）：js/gamedata_data.js 的 GAME_DATA → localStorage 'farm_data_v1'（遊戲內 📝 按鈕貼上，方便先試玩）。
// 規則：每個條目（小狗、NPC、工具…）用「整筆淺層覆蓋」；沒寫的欄位維持預設。必須在 state.js / world.js 之前載入。
const GameData = (() => {
  const LS_KEY = 'farm_data_v1';
  let data = (typeof GAME_DATA !== 'undefined' && GAME_DATA) || null, source = data ? 'file' : 'none';
  try { const s = localStorage.getItem(LS_KEY); if (s) { const d = JSON.parse(s); if (d && d.format === 'farm-data') { data = d; source = 'local'; } } } catch (e) { /* 沙盒不能用 localStorage 就略過 */ }
  if (data && data.format !== 'farm-data') data = null;

  // NPC 預設商店：雜貨商賣種子與狗零食、可收購；鐵匠開鍛造
  const seedBuy = Object.keys(SHOP.seeds).map(c => ({ key: 'seed_' + c, price: SHOP.seeds[c] })).concat([{ key: 'treat', price: SHOP.treat }]);
  NPCS.merchant.shop = { buy: seedBuy, sell: true, sellMult: 1 };
  NPCS.blacksmith.smith = true;

  const merge = (target, src) => { if (target && src && typeof src === 'object') Object.assign(target, src); };
  const mergeEach = (table, src) => { if (src) for (const id in src) if (table[id]) merge(table[id], src[id]); };

  if (data) {
    // ---- 小狗：disabled=true 從圖鑑移除（開局小狗不能移除）----
    const dd = data.dogs || {};
    for (const id in dd) {
      const d = DOG_BY_ID[id]; if (!d) continue;
      const o = Object.assign({}, dd[id]); const off = o.disabled; delete o.disabled;
      merge(d, o);
      if (off && id !== DOG_RULES.STARTER) { const i = DOGS.indexOf(d); if (i >= 0) DOGS.splice(i, 1); delete DOG_BY_ID[id]; }
    }
    // ---- NPC ----
    mergeEach(NPCS, data.npcs);
    if (data.npcs) for (const id in data.npcs) if (NPCS[id] && data.npcs[id].lines) NPC_LINES[id] = data.npcs[id].lines;
    // ---- 一般規則表（只覆蓋數值欄位）----
    merge(SHOP, data.shop); merge(DOG_RULES, data.dogRules); merge(FARM, data.farm); merge(FISHING, data.fishing);
    merge(PATROL, data.patrol); merge(WILD, data.wild); merge(CONFIG, data.config);
    mergeEach(CROPS, data.crops); mergeEach(TRAITS, data.traits); mergeEach(DECOS, data.decos);
    if (data.fish) data.fish.forEach(o => { const f = FISH.find(x => x.id === o.id); if (f) merge(f, o); });
    if (data.tools) for (const id in data.tools) { const t = TOOLS[id], o = data.tools[id]; if (t) for (const k in o) if (Array.isArray(o[k]) || typeof o[k] === 'object') t[k] = o[k]; }
    if (data.party) merge(PARTY, data.party);
    if (data.hero) {
      if (typeof data.hero.gold === 'number') CONFIG.START_GOLD = data.hero.gold;
      if (typeof data.hero.speed === 'number') CONFIG.HERO_SPEED = data.hero.speed;
      if (data.hero.startItems) { for (const k in START_SEEDS) delete START_SEEDS[k]; Object.assign(START_SEEDS, data.hero.startItems); }
    }
  }
  function openPanel() {
    const $ = id => document.getElementById(id), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) Art.fill(e, text); return e; };
    const box = el('div', 'v-box wide');
    box.appendChild(el('h2', '', '📝 角色／小狗／NPC 資料'));
    box.appendChild(el('div', 'sub', source === 'none' ? '目前使用預設資料。' : source === 'file' ? '目前使用 js/gamedata_data.js 的資料檔。' : '目前使用你貼上的資料（存在這個瀏覽器）。'));
    box.appendChild(el('h4', '', '貼上編輯器匯出的 JSON，試玩看看（會重新載入；不影響存檔）'));
    const inp = el('textarea', 'code'); inp.rows = 6; inp.placeholder = '{"format":"farm-data",...}'; box.appendChild(inp);
    const msg = el('div', 'sub', '');
    const ok = el('button', 'cp', '✔ 套用並重新載入');
    ok.onclick = () => { try { const d = JSON.parse(inp.value); if (!d || d.format !== 'farm-data') throw new Error('格式不對（要有 format: "farm-data"）'); localStorage.setItem(LS_KEY, JSON.stringify(d)); location.reload(); } catch (e) { msg.textContent = '無法套用：' + e.message; } };
    const clr = el('button', 'cp', '↩ 還原預設資料');
    clr.onclick = () => { try { localStorage.removeItem(LS_KEY); } catch (e) { } location.reload(); };
    box.appendChild(ok); box.appendChild(clr); box.appendChild(msg);
    const c = el('button', 'ok', '關閉'); c.onclick = () => $('panel').classList.add('hidden'); box.appendChild(c);
    $('panel-body').innerHTML = ''; $('panel-body').appendChild(box); $('panel').classList.remove('hidden');
  }
  return { data, source, LS_KEY, openPanel };
})();
