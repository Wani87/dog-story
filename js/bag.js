// 🎒 背包：格子＋物品說明（敘述、用途、哪裡取得、價格）。文字在 items.js，其餘數字直接讀遊戲設定。
const BagUI = (() => {
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const TABS = [['all', '全部'], ['req','委託'], ['seed', '種子'], ['crop', '作物'], ['fish', '魚'], ['mat', '材料'], ['etc', '其他'], ['gear', '裝備']];
  const RAR = { 普通: '#7c8a96', 稀有: '#2f86c9', 珍稀: '#9350cf', 傳說: '#d98a10' };
  let tab = 'all', cur = null,scroll=0;
  const positions=new Map();
  const kindOf = k => k.startsWith('seed_') ? 'seed' : k.startsWith('crop_') ? 'crop' : k.startsWith('fish_') ? 'fish' : MATERIALS[k] ? 'mat' : 'etc';
  const KIND_NAME = { seed: '種子', crop: '作物', fish: '魚', mat: '材料', etc: '道具', gear: '裝備' };
  function order() {
    const o = [];
    if(typeof Ranch!=='undefined')o.push(...Object.keys(Ranch.goods));
    if(typeof Life!=='undefined')o.push(...Object.keys(Life.goods));
    for (const c in CROPS) o.push('seed_' + c); for (const c in CROPS) o.push('crop_' + c);
    FISH.forEach(f => o.push('fish_' + f.id)); for (const m in MATERIALS) o.push(m); for (const f in FORAGE) o.push('forage_' + f); o.push('feed', WILD.GEM.id, 'treat'); return o;
  }
  const buyers = k => Object.keys(NPCS).filter(id => NPCS[id].shop && NPCS[id].shop.sell !== false && Village.sellPrice(k, id) > 0).map(id => ({ name: NPCS[id].name, price: Village.sellPrice(k, id) }));
  const sellers = k => Object.keys(NPCS).filter(id => NPCS[id].shop).map(id => ({ id, b: (NPCS[id].shop.buy || []).find(b => b.key === k) })).filter(x => x.b).map(x => ({ name: NPCS[x.id].name, price: x.b.price }));
  // 這個材料可以拿去做什麼（工具只列還沒做的等級）
  function recipes(s, k) {
    const out = [];
    for (const t in TOOLS) TOOLS[t].cost.forEach((c, i) => { if (c && c.items && c.items[k] && s.tools[t] <= i) out.push({ name: TOOLS[t].names[i], need: c.items[k], where: '鍛造' }); });
    for (const d in DECOS) { const c = DECOS[d].cost; if (c.items && c.items[k] && !s.deco[d]) out.push({ name: DECOS[d].name, need: c.items[k], where: '莊園裝飾' }); }
    FIELD.cost.forEach((c, i) => { if (c.items[k] && FIELD.level(s.farm.length) <= i) out.push({ name: `農田擴建到 ${FIELD.size(i + 1)} 塊`, need: c.items[k], where: '農田擴建' }); });
    return out;
  }
  // 一件物品的完整資料
  function info(s, k) {
    const kind = kindOf(k), it = Village.itemInfo(k), n = s.inventory[k] || 0, o = { key: k, kind, code: it.code, emoji: it.emoji, name: k === 'treat' ? '高級狗零食' : it.name, n, rarity: '普通', text: ITEM_TEXT[k] || '', use: [], from: [] };
    const cap = DOG_RULES.DAILY_CAP + (s.deco.cabin ? DOG_RULES.CABIN_BONUS : 0), feed = g => `餵小狗，信賴度 +${g}（和其他互動共用每隻每天 ${cap} 點上限）`;
    if (kind === 'seed') {
      const c = CROPS[k.slice(5)], best = Village.sellPrice('crop_' + k.slice(5)), nt = Farming.nights(k.slice(5), s.tools.hoe);
      o.use.push(`白天到農田播種，一包種一塊空地`, `每天照顧 ${nt.tended} 晚成熟，沒照顧約 ${nt.idle} 晚；每株收成 ${FARM.HARVEST_YIELD} 個${c.name}（每個約賣 ${best} 金幣）`, c.hardy?'不需照顧也能正常成長，不會有蟲害。':c.noBug?'不會有蟲害，務農照顧能加快成長。':'當天「務農」照顧過，長得比較快，也不會有蟲害');
      if (c.tip && SHOP.seeds[k.slice(5)]) o.use.push(`特色：${c.tip}`); if (c.season !== undefined) { o.tag = `持有 ${n}・${CONFIG.SEASONS[c.season]}天限定`; o.from.push(`只有${CONFIG.SEASONS[c.season]}天才買得到、種得下去；沒種完可以留到明年`); }
      if (!SHOP.seeds[k.slice(5)]) { o.rarity = '珍稀'; o.from.push('買不到。讓小狗在挖掘點挖挖看，或在巡山冒險的深林、山頂和散步奇遇中碰運氣'); }
    } else if (kind === 'crop') { o.use.push(feed(CROPS[k.slice(5)].feed || DOG_RULES.FEED_CROP)); o.from.push(`在農田種下${CROPS[k.slice(5)].name}種子，成熟後收成`); }
    else if (kind === 'fish') {
      const f = FISH.find(f => f.id === k.slice(5)); o.rarity = RARITY[f.rarity].name; o.use.push(feed(DOG_RULES.FEED_FISH));
      o.from.push('白天在森林溪流的瀑布碼頭釣魚'); if (f.season !== undefined) o.from.push(`${CONFIG.SEASONS[f.season]}天限定，其他季節釣不到`); if (f.rarity > 0) o.from.push('越稀有越難遇到：強化釣竿、帶上有尋魚能力的小狗，機會更高');
    } else if (kind === 'mat') {
      const m = MATERIALS[k]; o.rarity = m.rarity; o.from.push('白天帶小狗到森林巡山');
      if (m.tier > 0) o.from.push(`${m.kind === 'wood' ? '春、夏' : '秋、冬'}比較容易找到；帶有鑑材能力的小狗，機會再提高`);
      o.recipes = recipes(s, k); if (!o.recipes.length) o.use.push('需要它的工具和裝飾都已經完成了');
    } else if (k.startsWith('forage_')) {
      const f = FORAGE[k.slice(7)], sn = CONFIG.SEASONS[f.season];
      o.use.push(`餵小狗：${sn}季的小狗信賴度 +${DOG_RULES.FEED_FORAGE_SEASON}，其他小狗 +${DOG_RULES.FEED_FORAGE}（共用每隻每天 ${cap} 點上限）`, `拿 ${WILD.CLUE_COST} 份給村民，換一則還沒聽過的傳奇小狗消息`);
      o.from.push(`${sn}天的山林和莊園空地，每天早上會重新長出來`, '白天帶小狗到森林巡山');
    } else if (k === 'feed') { o.use.push(feed(DOG_RULES.FEED_PET)); o.from.push('讓小狗在挖掘點挖挖看'); }
    else if (k === WILD.GEM.id) { o.rarity = '極稀有'; o.use.push('無法販賣。到「衣櫃」兌換「紅塵客棧」特殊服裝（兌換後這顆會用掉）'); o.from.push('讓小狗在挖掘點挖挖看，全遊戲只有一顆，機會極小'); const tt = Titles.worn(s); if (tt) o.use.push('🏆 稱號：' + tt.name); }
    else if (k === 'treat') o.use.push(`餵小狗，信賴度 +${DOG_RULES.TREAT_GAIN}，而且不受每天的上限限制`);
    if(typeof Life!=='undefined'&&Life.goods[k]){
      o.from.push(it.from);o.use.push(it.use);o.text=it.name;
      if(it.premium)o.rarity='稀有';
    }
    if(typeof Ranch!=='undefined'&&Ranch.goods[k]){
      const breed=Ranch.breeds[k.split('_')[1]];
      o.from.push('照顧'+it.breed+'滿 '+breed.grow+' 天開始生產，之後每照顧 '+breed.cycle+' 天生產一次，隔天從收成籃領取。');
      o.use.push('晚上到村莊找雜貨商出售。');
      o.text='親密度達 50 後會產出優質'+breed.good+'。';
      if(it.premium)o.rarity='稀有';
    }
    if(typeof Processing!=='undefined'){
      for(const g of Object.values(Processing.goods))if(g.key===k)o.use.push('農產加工房 · '+g.name+' 需 '+g.n+' 份，增值 '+g.extra+' 金幣。');
    }
    const stock=Requests.stock(s,k);
    if(stock.entries.length)o.request=stock;
    const base=Bistro.baseKey(k);
    if(Bistro.edible(k)){
      const dishes=Kitchen.recipes.filter(r=>r.items[base]).map(r=>r.title+' ×'+r.items[base]);
      if(dishes.length)o.use.push('餐館用料（每份所需）　'+dishes.join('、'));
      const saved=Object.keys(s.kitchen?.book||{}).filter(id=>id.startsWith('mix:')&&id.split(':').includes(base));
      const examples=saved.slice(0,2).map(id=>Bistro.resolve(id)?.title).filter(Boolean);
      o.use.push('自由配方可搭配另一種食材。'+(examples.length?'已研發 '+saved.length+' 道，含'+examples.join('、')+'。':''));
      if(Kitchen.premiumKey(base))o.use.push('同種蛋奶可選一般或優質，按實際用料計價。');
    }
    if(k==='crop_corn')o.use.push('畜牧區可用 1 個玉米磨成 5 份飼糧。');
    const material=k==='ranch_sheep_plus'?'ranch_sheep':k;
    for(const r of Object.values(Finery.recipes))if(r.cost[material]){
      o.use.push('犬飾工坊製作'+r.name+'需要 '+r.cost[material]+' 份'+(material==='ranch_sheep'?'羊毛，可混用一般和優質。':'。'));
    }
    if(k.startsWith('apiary_')&&Life.goods[k])o.use.push('加工 1 份蜂蜜凍比直接出售多賺 '+(Village.sellPrice('honey_jelly','merchant')-Village.sellPrice(k,'merchant'))+' 金幣。');
    sellers(k).forEach(x => o.from.push(`村莊的${x.name}有賣，一個 ${x.price} 金幣`));
    o.sell = buyers(k); return o;
  }
  function gear(s) {
    const out = [];
    for (const t in TOOLS) {
      const T = TOOLS[t], lv = s.tools[t], legend = t === 'rod' && s.flags.legendRod, i = legend ? 3 : lv - 1;
      const o = { key: 'gear_' + t, kind: 'gear', code: t + '_' + (i + 1), emoji: T.icon, name: legend ? '傳奇釣竿' : T.names[i], n: 0, tag: 'Lv.' + (i + 1), rarity: ['普通', '稀有', '珍稀', '傳說'][i], text: TOOL_TEXT[t][i] || '', use: [legend ? `判定框 +${Math.round(CONTEST.RODS.BOX * 100)} 個百分點，非普通魚權重 +20%，釣魚時傳說犬出現率翻倍` : T.desc(lv)], from: [], sell: [] };
      if (!legend && lv < T.maxLv) { const c = T.cost[lv]; o.next = { name: T.names[lv], desc: T.desc(lv + 1), gold: c.gold, items: c.items }; } else if (t === 'rod' && !legend) o.from.push('更高一級的傳奇釣竿，要靠小狗大賽連勝才能得到');
      out.push(o);
    }
    for (const d in DECOS) if (s.deco[d]) out.push({ key: 'gear_' + d, kind: 'gear', code: 'deco_' + d, emoji: DECOS[d].icon, name: DECOS[d].name, n: 0, tag: '已建造', rarity: '普通', text: '', use: [DECOS[d].desc], from: [], sell: [] });
    return out;
  }
  function list(s) {
    const items = order().filter(k => (s.inventory[k] || 0) > 0).map(k => info(s, k));
    return tab === 'gear' ? gear(s) : tab==='req'?items.filter(i=>i.request):items.filter(i => tab === 'all' || i.kind === tab);
  }
  const kind0 = o => o.kind === 'gear' && o.tag;      // 格子角落的小字：裝備顯示等級，其他顯示數量
  const pic = (o, cls) => { const u = Art.icon(o.code);
    if(!u&&o.code?.startsWith('made_')){
      const slot=el('span',cls+' emo',o.emoji);
      Art.pic(o.code).then(src=>{
        if(!src||!slot.isConnected)return;
        const img=el('img',cls);img.alt='';img.src=src;slot.replaceWith(img);
      });
      return slot;
    }
    if (!u) return el('span', cls + ' emo', o.emoji); const i = el('img', cls); i.src = u; i.alt = ''; return i; };
  function section(box, title, lines) { if (!lines.length) return; box.appendChild(el('h4', '', title)); const u = el('ul'); lines.forEach(t => u.appendChild(el('li', '', t))); box.appendChild(u); }
  function need(s, k, n) { const it = Village.itemInfo(k), have = Requests.available(s,k), r = el('span', 'bag-need' + (have >= n ? ' ok' : '')); r.append(pic({ code: it.code, emoji: it.emoji }, 'bag-mini'), `${it.name} ${have}/${n}`); return r; }
  function reserve(parent,s,key){
    const sale=Requests.forSale(s,key);
    const box=el('div','personal-reserve'),q=el('input'),b=el('button','','保存數量');
    q.type='number';q.min='0';q.max='999999';q.inputMode='numeric';
    q.setAttribute('aria-label','個人保留數量');q.value=String(s.personalKeep?.[key]||0);
    const refresh=()=>{b.disabled=!Number.isSafeInteger(q.valueAsNumber)||!q.validity.valid||q.valueAsNumber<0};
    q.oninput=refresh;
    b.onclick=async()=>{
      refresh();if(b.disabled||s!==Game.s||!b.isConnected||box.inert)return;
      box.inert=true;
      const n=q.valueAsNumber;
      const ok=await Game.change(s,['personalKeep'],v=>{
        if(!Number.isSafeInteger(n)||n<0||n>999999)return;
        const next={...v.personalKeep};if(n)next[key]=n;else delete next[key];
        v.personalKeep=next;return true;
      });
      box.inert=false;
      if(!box.isConnected||s!==Game.s)return;
      if(!ok){q.value=String(s.personalKeep?.[key]||0);UI.toast('未能儲存，已保留原本的數量。');return}
      render();UI.toast(n?'已設定個人保留 '+n+' 份。':'已取消個人保留。');
    };
    box.append(el('b','','個人保留'),q,b,el('small','','委託優先，另保留 '+sale.personal+' 份。適用於加工房、雜貨商與新上架商品。填 0 取消。'));
    parent.append(box);return sale;
  }

  function detail(s, o) {
    const d = el('div', 'bag-detail');
    if (!o) { d.appendChild(el('p', 'bag-empty', '點一個物品，看看它的說明。')); return d; }
    const head = el('div', 'bag-head'), t = el('div'); head.appendChild(pic(o, 'bag-big'));
    t.appendChild(el('h3', '', o.name)); const m = el('div', 'bag-meta'), r = el('span', 'bag-rar', o.rarity); r.style.background = RAR[o.rarity] || RAR['普通'];
    m.append(r, el('span', '', KIND_NAME[o.kind]), el('span', '', o.tag || `持有 ${o.n}`)); t.appendChild(m); head.appendChild(t); d.appendChild(head);
    if(o.kind==='seed')d.append(el('p','bag-text',Farming.inSeason(s,o.key.slice(5))?'本季可播 · 空田 '+Farming.empty(s).length+' 塊':'本季不能播種，可留到下一季適種時使用'));
    if(o.request){
      const {entries,free,held}=o.request;
      const summary=el('section','bag-request');
      summary.append(el('strong','','委託預留 '+held+' · 可用 '+free));
      for(const {q,held:n} of entries){
        const days=Requests.left(s,q);
        summary.append(el('div','',NPCS[q.npc].name+' · '+(q.released===true?'未預留，需 '+q.n:'已留 '+n+'／'+q.n)+' · '+(days===1?'今天為止':'還有 '+days+' 天')));
      }
      const change=el('button','req-reserve','查看與調整委託');
      change.onclick=()=>{close();VillageUI.requests()};
      summary.append(change);d.append(summary);
    }
    if (o.text) d.appendChild(el('p', 'bag-text', o.text));
    section(d, o.kind === 'gear' ? '效果' : '用途', o.use);
    if (o.recipes && o.recipes.length) {
      d.appendChild(el('h4', '', '拿去找鐵匠可以做')); const u = el('ul'); o.recipes.forEach(x => { const l = el('li', (o.request?.free??o.n) >= x.need ? 'ok' : '', `${x.name}：需要 ${x.need} 個（可用 ${o.request?.free??o.n}）`); u.appendChild(l); }); d.appendChild(u);
    }
    if (o.next) {
      d.appendChild(el('h4', '', '下一級：' + o.next.name)); d.appendChild(el('p', 'bag-next', o.next.desc)); const w = el('div', 'bag-needs');
      if (o.next.gold) w.appendChild(el('span', 'bag-need' + (s.gold >= o.next.gold ? ' ok' : ''), `金幣 ${s.gold}/${o.next.gold}`));
      for (const k in o.next.items || {}) w.appendChild(need(s, k, o.next.items[k])); d.appendChild(w);
    }
    section(d, '哪裡取得', o.from);
    const sale=o.sell.length&&reserve(d,s,o.key);
    if (sale) section(d, '出售', o.sell.map(x => `${x.name}收購，一個 ${x.price} 金幣${sale.held||sale.personal?'（可賣 '+sale.free+' 份，共 '+x.price*sale.free+' 金幣）':o.n > 1 ? `（全部 ${x.price * o.n}）` : ''}`));
    else if (o.kind === 'mat' || o.kind === 'seed' || o.key === 'treat') section(d, '出售', ['沒有人收購，留著自己用吧']);
    return d;
  }
  let query="";
  function render(updating=false) {
    const s = Game.s, box = el('div', 'bag'), items = list(s).filter(o=>o.name.includes(query.trim()));
    if (!items.some(i => i.key === cur)) cur = items.length ? items[0].key : null;
    const top = el('div', 'bag-top'); top.append(el('h2', '', '背包'), el('span', 'bag-gold', `金幣 ${s.gold}`)); const x = el('button', 'bag-x', '✕'); x.setAttribute('aria-label', '關閉背包'); x.onclick = close; top.appendChild(x); box.appendChild(top);
    const tb = el('div', 'bag-tabs'); TABS.forEach(([k, n]) => { const b = el('button', k === tab ? 'on' : '', n); b.onclick = () => { tab = k; render(); }; tb.appendChild(b); }); box.appendChild(tb);
    const search=el('input','farm-find');search.type='search';search.placeholder='搜尋此分類物品';search.setAttribute('aria-label',search.placeholder);search.value=query;
    search.oninput=()=>{query=search.value;render(true)};
    box.append(search);
    const body = el('div', 'bag-body'), grid = el('div', 'bag-grid');
    items.forEach(o => {
      const b = el('button', 'bag-cell' + (o.key === cur ? ' on' : '')); b.style.setProperty('--r', RAR[o.rarity] || RAR['普通']); b.title = o.name; b.setAttribute('aria-label', `${o.name} ${kind0(o) || o.n + ' 個'}`);
      if(o.key.startsWith('ranch_')||o.key.startsWith('apiary_'))b.classList.add('ranch-good');
      else if(/^(mine_|coast_|garden_|made_)/.test(o.code))b.classList.add('bag-find');
      b.dataset.item=o.key;
      if(o.request){
        const tag=o.request.held?'留 '+o.request.held:'委託';
        b.append(el('span','bag-reserved',tag));
        b.setAttribute('aria-label',b.getAttribute('aria-label')+'，委託預留 '+o.request.held+'，可用 '+o.request.free);
      }
      b.append(pic(o, 'bag-ico'), el('i', '', kind0(o) || String(o.n))); b.onclick = () => { cur = o.key; render(); const n = $('panel-body').querySelector('.bag-cell.on'); if (n) n.focus({ preventScroll: true }); }; grid.appendChild(b);
    });
    for (let i = items.length; i < Math.max(12, Math.ceil(items.length / 4) * 4); i++) grid.appendChild(el('div', 'bag-cell none'));
    body.append(grid, items.length ? detail(s, items.find(i => i.key === cur)) : (() => { const d = el('div', 'bag-detail'); d.appendChild(el('p', 'bag-empty', query.trim()?'查無物品，請換個名稱或分類。':{ all: '背包是空的。去種田、釣魚或巡山，帶點東西回來吧。', req:'背包裡還沒有委託要的材料。可到「委託」查看需求。', seed: '沒有種子了。村莊的雜貨商有賣。', crop: '還沒有收成的作物。先去農田播種吧。', fish: '還沒釣到魚。白天可以到瀑布碼頭試試手氣。', mat: '還沒有材料。帶小狗去巡山就找得到。', etc: '這裡還沒有東西。' }[tab] || '')); return d; })());
    grid.onscroll=()=>{if(grid.isConnected)positions.set(tab,grid.scrollTop)};
    if(updating){document.querySelector('.bag .bag-body').replaceWith(body);grid.scrollTop=positions.get(tab)||0;return}
    box.appendChild(body); const sc = $('panel-box').scrollTop; $('panel-body').innerHTML = ''; $('panel-body').appendChild(box); $('panel').classList.remove('hidden'); $('panel-box').scrollTop = sc||scroll;grid.scrollTop=positions.get(tab)||0;
    // 切換品項會重建整排分類；小螢幕把選中的分類捲回可視範圍。
    if(tb.scrollWidth>tb.clientWidth){
      const active=tb.querySelector('.on').getBoundingClientRect(),bar=tb.getBoundingClientRect();
      tb.scrollLeft=Math.max(0,active.right-bar.right+4);
    }
  }
  function close() { scroll=$('panel-box').scrollTop; $('panel').classList.add('hidden'); $('panel-body').innerHTML = ''; }
  const isOpen = () => !$('panel').classList.contains('hidden') && !!document.querySelector('#panel-body .bag');
  let lastOwner;
  function open() { if(lastOwner!==Game.s){lastOwner=Game.s;query="";tab='all';cur=null;positions.clear();scroll=0} render(); }
  return { open, close, isOpen, info };
})();
