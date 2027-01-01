// 村莊介面：NPC 選單（自動對話、委託、交易）、雜貨商、鐵匠
const VillageUI = (() => {
  const $ = id => document.getElementById(id);
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text) Art.fill(e, text); return e; }
  function elH(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; e.innerHTML = html; return Art.dress(e); }   // html 只放設定檔裡的固定文字與 Art.ico 圖示
  const I = (code, emoji) => Art.ico(code, emoji);
  function open(node) { $('panel-body').innerHTML = ''; $('panel-body').appendChild(node); $('panel').classList.remove('hidden'); }
  function close() { $('panel').classList.add('hidden'); }
  function portrait(id) {
    const av = Art.avatar(id);                    // 有頭像美術（npc_<id>_avatar）就用，沒有就裁立繪第 1 格
    if (av) { const im = document.createElement('img'); im.className = 'npc-face'; im.src = av; im.alt = NPCS[id].name; return im; }
    const c = document.createElement('canvas'); c.width = c.height = 96; c.className = 'npc-face';
    const sh = Assets.get('npc_' + id), fw = sh.source.width / sh.frames;
    c.getContext('2d').drawImage(sh.source, 0, 0, fw, sh.source.height, 0, 0, 96, 96);
    return c;
  }
  // 顯示一個面板並等待按鈕：回傳按鈕的 value
  function ask(node, buttons) {
    return new Promise(res => {
      const row = el('div', 'v-row');
      buttons.forEach(b => {
        const btn = el('button', b.cls || '', b.label); btn.disabled = !!b.disabled;
        btn.onclick = () => res(b.value);
        row.appendChild(btn);
      });
      node.appendChild(row);
      open(node);
    });
  }
  // 購物、鍛造與交件只在寫入確認後更新場景。重繪後不再接受舊面板的按鈕。
  async function transact(s, box, keys, apply) {
    const active = () => s === Game.s && box.isConnected && !$('panel').classList.contains('hidden');
    if (!active() || box.inert) return null;
    box.inert = true;
    let r;
    try { r = await Game.change(s, keys, apply); }
    finally { box.inert = false; }
    if (!active()) return null;
    if (!r) { UI.toast('未能完成操作，已保留原有進度，請重試。'); return null; }
    Sound.play('coin'); Game.emit('res');
    return r;
  }

  // ---------- 用山產換傳奇小狗消息（每位村民都可以，消息種類依各自的專長） ----------
  async function clueTrade(id) {
    for (let told = null; ;) {
      const s = Game.s, fresh = Wild.freshClues(s, id).length, box = el('div', 'v-box');
      const head = el('div', 'v-head'); head.appendChild(portrait(id)); head.appendChild(el('b', '', NPCS[id].name)); box.appendChild(head);
      box.appendChild(el('div', 'v-bubble', told ? `哇，好香！那我告訴你…\n「${told.clue}」` : fresh ? `帶同一種山產 ${WILD.CLUE_COST} 份來，我就告訴你一個傳奇小狗的消息。` : '我知道的都告訴你了，去問問其他村民吧。'));
      if (told) box.appendChild(el('div', 'v-clue', '📖 新線索已記錄到「🐾 圖鑑」！'));
      const have = Object.keys(FORAGE).filter(k => s.inventory['forage_' + k]);
      if (!have.length) box.appendChild(el('div', 'sub', '背包裡沒有山產。白天到山林和莊園的空地找找看。'));
      const v = await ask(box, [...have.map(k=>{
        const {held,free}=Requests.stock(s,'forage_'+k);
        return {label:'[[forage_'+k+'|'+FORAGE[k].emoji+']] '+FORAGE[k].name+' ×'+WILD.CLUE_COST+'（可用 '+free+(held?'，委託預留 '+held:'')+'）',value:k,disabled:!fresh||free<WILD.CLUE_COST};
      }), { label: '返回', value: 'back', cls: 'cancel' }]);
      if (v === 'back') return;
      told = await transact(s, box, ['inventory','hints'], state => Wild.trade(state, id, v));
      if (s !== Game.s || !box.isConnected) return;
      if (told) Sound.play('sparkle');
    }
  }

  // ---------- 雜貨商 ----------
  async function grocer(npcId) {
    let filter='all',change=0;
    const SH = (NPCS[npcId] && NPCS[npcId].shop) || { buy: [], sell: true };
    for (;;) {
      const s = Game.s;
      const box = el('div', 'v-box wide');
      box.appendChild(el('h2', '', `🛒 ${NPCS[npcId].name}　🪙 ${s.gold}`));
      async function purchase(it, n) {
        const paid = await transact(s, box, ['gold','inventory','journal'], state => {
          if (!SH.buy.some(b => b.key === it.key && b.price === it.price) ||
              !Village.buy(state, it.key, n, it.price)) return false;
          if (it.price) Game.record('shopping', n * it.price);
          return true;
        });
        if (paid) { change = -n * it.price; box.dispatchEvent(new Event('redo')); }
      }
      if(change)box.append(el('output','trade-delta',(change>0?'出售 +':'購買 ')+change+' 金幣 · 餘額 '+s.gold));
      box.appendChild(el('h4', '', '購買'));
      const buy = el('div', 'v-list');
      const items = [];
      const C = k => k.startsWith('seed_') && CROPS[k.slice(5)] || {};      // 當季限定的種子只在那一季上架
      (SH.buy || []).filter(b => C(b.key).season === undefined || C(b.key).season === Wild.season(s)).forEach(b => { const inf = Village.itemInfo(b.key); items.push({ note: C(b.key).season === undefined ? C(b.key).tip || '' : `${CONFIG.SEASONS[C(b.key).season]}天限定・${C(b.key).tip}`, key: b.key, label: `${I(inf.code, inf.emoji)} ${inf.name}`, price: b.price, own: s.inventory[b.key] || 0 }); });
      if (!items.length) buy.appendChild(el('div', 'sub', '這裡沒有販售商品'));
      const seeds=items.filter(it=>it.key.startsWith('seed_') && it.key!=='seed_starberry' && it.price>0);
      if(seeds.length){
        const supply=Farming.supply(s), refill=el('div','refill'), select=el('select');
        select.setAttribute('aria-label','補貨品種');
        seeds.forEach(it=>select.add(new Option(Village.itemInfo(it.key).name+' · '+it.price,it.key)));
        const detail=el('small'), button=el('button','ok','補足空田');
        function quote(){
          const it=seeds[select.selectedIndex], gap=Farming.supply(s).gap;
          const n=Math.min(gap,Math.floor(s.gold/it.price)), total=n*it.price;
          detail.textContent=`買 ${n} 顆，共 ${total} 金幣，剩 ${s.gold-total} 金幣`+(gap>n?`，仍缺 ${gap-n} 顆`:'');
          button.disabled=!n;
          return {it,n};
        }
        select.onchange=quote;quote();
        button.onclick=async()=>{
          const {it,n}=quote();
          if(!n||s!==Game.s||!box.isConnected||!await SaveUI.ask(Village.itemInfo(it.key).name+' · '+detail.textContent+'，確定購買？')||s!==Game.s||!box.isConnected)return;
          await purchase(it, n);
        };
        refill.append(el('b','',supply.text),el('small','',`星莓保留 ${s.inventory.seed_starberry||0} 顆，過季種子另計`));
        if(supply.gap)refill.append(select,button,detail);
        box.append(refill);
      }
      if(seeds.length){
        const pick=el('select','shop-filter');
        pick.setAttribute('aria-label','商品分類');
        for(const [id,name] of Object.entries({all:'全部商品',season:'當季限定',fast:'照顧兩晚內成熟',multi:'多次收成',task:'委託作物'}))pick.add(new Option(name,id));
        pick.value=filter;
        pick.onchange=()=>{filter=pick.value;box.dispatchEvent(new Event('redo'))};
        box.append(pick);
        Meadow.add(box,'button','比較作物收益',()=>Meadow.guide(),'meadow-link');
      }
      items.forEach(it => {
        const c=C(it.key),id=it.key.slice(5),time=c.name&&Farming.nights(id,s.tools.hoe);
        if(filter!=='all'&&!(c.name&&({season:c.season!=null,fast:time.tended<=2,multi:c.times>1,task:Requests.ensure(s).list.some(q=>q.key==='crop_'+id)})[filter]))return;
        const row = el('div', 'v-item'); row.appendChild(elH('span', '', `${it.label}　🪙${it.price}　持有 ${it.own}` + (it.note ? `<small class="v-note">${it.note}</small>` : '')));
        [1, 5].forEach(n => {
          const b = el('button', '', `買 ${n}`); b.disabled = s.gold < it.price * n;
          b.onclick = () => purchase(it, n);
          row.appendChild(b);
        });
        if(c.name)row.firstChild.append(el('small','v-note','照顧 '+time.tended+' 晚 · 收 '+(c.times||1)+' 次 · 每個賣 '+Village.sellPrice('crop_'+id)+' 金幣'));
        if(c.name&&Meadow.profit(id)!=null)row.firstChild.append(el('small','v-note','基準淨收入 '+Meadow.profit(id)+' 金幣／株'));
        if(s.gold<it.price*5)row.firstChild.append(el('small','v-note',s.gold<it.price?'金幣不足':'最多買 '+Math.floor(s.gold/it.price)));
        const group=el('div','shop-card');
        group.append(row);
        if(s.gold>=it.price&&it.price>0){
          const more=el('details','bulk'), qty=el('input'), ok=el('button');
          qty.type='number';qty.min='1';qty.max=String(Math.floor(s.gold/it.price));qty.value='1';
          qty.setAttribute('aria-label','自訂購買數量');
          const update=()=>{
            const n=qty.valueAsNumber;
            ok.disabled=!Number.isSafeInteger(n)||n<1||n>+qty.max;
            ok.textContent=ok.disabled?'請輸入 1～'+qty.max:'買 '+n+' 個 · '+(n*it.price)+' 金幣';
          };
          qty.oninput=update;update();
          ok.onclick=()=>{update();if(!ok.disabled) return purchase(it,qty.valueAsNumber)};
          more.append(el('summary','','自訂數量'),qty,ok);group.append(more);
        }
        buy.appendChild(group);
      });
      if(!buy.childElementCount)buy.append(el('p','sub','本季沒有符合的商品，請切換分類。'));
      box.appendChild(buy);
      if (SH.sell !== false) {
      box.appendChild(el('h4', '', '出售'));
      const sell = el('div', 'v-list');
      const sk = Village.sellables(s, npcId);
      if(sk.some(k=>Requests.stock(s,k).held))box.append(el('p','reserve-help','已保留委託材料。想賣出預留的份數，可在「委託」解除預留。'));
      if (!sk.length) sell.appendChild(el('div', 'sub', '沒有可以出售的東西（作物、魚、畜產品）'));
      sk.forEach(k => {
        const have = s.inventory[k], price = Village.sellPrice(k, npcId);
        const item=Village.itemInfo(k), made=k.startsWith('made_'), name=(made?'':I(item.code,item.emoji)+' ')+item.name;
        const row = el('div', 'v-item'); row.appendChild(elH('span', '', `${name} × ${have}　<span class="v-sale-price">🪙${price}</span>`));
        const {held,personal,free}=Requests.forSale(s,k);
        row.dataset.sell=k;
        if(made)Art.product(row.firstChild,k);
        if(held||personal){
          row.classList.add('v-held');
          row.firstChild.append(el('small','reserve-count','委託預留 '+held+(personal?' · 個人保留 '+personal:'')+' · 可賣 '+free));
        }
        const sale=async n=>{
          if(!box.isConnected||box.inert||Game.s!==s||!n)return;
          box.inert=true;
          const result=await Game.commit(state=>{
            if(state!==s||!box.isConnected||Requests.forSale(s,k).free<n||Village.sellPrice(k,npcId)!==price)return;
            const {gold,inventory,journal}=s;
            const undo=()=>{s.gold=gold;s.inventory=inventory;if(journal)s.journal=journal;else delete s.journal};
            s.inventory={...inventory};
            try{
              const amount=Village.sell(s,k,n,npcId);
              if(amount!==n*price){undo();return}
              if(journal)s.journal={...journal};
              Game.record('sales',amount);
              return undo;
            }catch(e){undo();throw e}
          });
          box.inert=false;
          if(!box.isConnected||s!==Game.s)return;
          change=result==='ok'?n*price:0;
          if(change){Sound.play('coin');Game.emit('res')}
          else UI.toast('未能完成出售，物品與金幣已保留。');
          box.dispatchEvent(new Event('redo'));
        };
        const b1=el('button','','賣 1');b1.onclick=()=>sale(1);
        const b2=el('button','',held||personal?(free?'只賣多餘 '+free+' 份 ＋'+free*price+' 金幣':'已全數預留'):'全賣 +'+have*price);
        b2.onclick=()=>sale(free);
        b1.disabled=b2.disabled=!free;

        row.appendChild(b1); row.appendChild(b2); sell.appendChild(row);
      });
      box.appendChild(sell);
      }
      const redo = new Promise(r => box.addEventListener('redo', () => r('redo'), { once: true }));
      const v = await Promise.race([ask(box, [{ label: '離開', value: 'back', cls: 'cancel' }]), redo]);
      if (v === 'back') return;
    }
  }

  // ---------- 鐵匠：工具鍛造 + 莊園裝飾 ----------
  async function smith() {
    let tab = 'tools';
    for (;;) {
      const s = Game.s;
      const box = el('div', 'v-box wide');
      box.appendChild(el('h2', '', `🔨 鐵匠　🪙 ${s.gold}`));
      const mats = Object.keys(MATERIALS).map(k => I(k,MATERIALS[k].icon)+Requests.available(s,k)).join(' ');
      box.appendChild(elH('div', 'sub', '可用材料　' + mats));
      if(Object.keys(MATERIALS).some(k=>Requests.stock(s,k).held))box.append(el('small','reserve-count','不含委託預留，可在「委託」調整。'));
      const tabs = el('div', 'v-row');
      [['tools', '⚒️ 工具鍛造'], ['field', '🧑‍🌾 農田擴建'], ['deco', '🏡 莊園裝飾']].forEach(([k, t]) => {
        const b = el('button', tab === k ? 'on' : '', t); b.onclick = () => { tab = k; box.dispatchEvent(new Event('redo')); }; tabs.appendChild(b);
      });
      box.appendChild(tabs);
      async function forge(field, apply, message, sync) {
        if (!await transact(s, box, ['inventory','gold',field], apply)) return;
        sync?.(); box.dispatchEvent(new Event('redo'));
        UI.toast(message(), 3000); Sound.play('anvil');
      }
      if (tab === 'tools') {
        for (const id in TOOLS) {
          const T = TOOLS[id], lv = s.tools[id];
          const row = el('div', 'v-item col');
          if (id === 'rod' && s.flags.legendRod) {
            row.appendChild(elH('b', '', `${I('rod_4', '🎣✨')} 傳奇釣竿（已裝備・Lv.4）`));
            row.appendChild(el('span', 'sub', '判定框 +5 個百分點，非普通魚權重 +20%，釣魚時傳說犬出現率翻倍')); box.appendChild(row); continue;
          }
          row.appendChild(elH('b', '', `${I(id + '_' + lv, T.icon)} ${T.names[lv - 1]}　Lv.${lv}${lv >= T.maxLv ? (id === 'rod' ? '（可鍛造的最高級）' : '（已滿級）') : ''}`));
          row.appendChild(el('span', 'sub', `目前：${T.desc(lv)}`));
          if (lv < T.maxLv) {
            const c = T.cost[lv];
            row.appendChild(el('span', 'sub', `升級 Lv.${lv + 1} ${T.names[lv]}：${T.desc(lv + 1)}`));
            const b = el('button', '', `升級　${Village.costText(c)}`);
            b.disabled = !Village.canUpgrade(s, id);if(b.disabled){
 const cost=c,need=Object.entries(cost.items||{}).filter(([k,n])=>n>Requests.available(s,k)).map(([k,n])=>(MATERIALS[k]?.name||k)+' 缺 '+(n-Requests.available(s,k))+' · '+Meadow.source(k));
 if(cost.gold>s.gold)need.unshift('金幣缺 '+(cost.gold-s.gold));row.append(el('small','v-note',need.join('／')||'尚未達成建造條件'));
}
            b.onclick = () => forge('tools', state => state.tools[id] === lv && Village.upgrade(state, id),
              () => T.names[s.tools[id]-1] + '（Lv.' + s.tools[id] + '）完成！');
            row.appendChild(b);
          } else if (id === 'rod') row.appendChild(el('span', 'sub', 'Lv.4 傳奇釣竿：小狗大賽 10 連勝解鎖（不能鍛造）'));
          box.appendChild(row);
        }
      } else if (tab === 'field') {
        const lv = FIELD.level(s.farm.length), c = Village.fieldCost(s), row = el('div', 'v-item col');
        row.appendChild(el('b', '', `農田　${FIELD.size(lv)} 塊　Lv.${lv + 1} / ${FIELD.steps.length}`));
        if (c) {
          const n = FIELD.size(lv + 1);
          row.appendChild(el('span', 'sub', `擴建後：${n} 塊（多 ${n - FIELD.size(lv)} 塊），正在種的作物不受影響`));
          const b = el('button', '', `擴建　${Village.costText(c)}`); b.disabled = !Village.afford(s, c);
          b.onclick = () => forge('farm', state => Village.fieldCost(state) === c && Village.expandField(state),
            () => '農田擴建到 '+s.farm.length+' 塊了，回莊園看看！', () => World.syncFarm(s.farm));
          row.appendChild(b);
          const miss = Object.keys(c.items).filter(k => Requests.available(s,k) < c.items[k]).map(k => `[[${k}|${MATERIALS[k].icon}]]${MATERIALS[k].name} 還差 ${c.items[k] - Requests.available(s,k)} · ${Meadow.source(k)}`);
          if (s.gold < (c.gold || 0)) miss.unshift(`🪙金幣 還差 ${c.gold - s.gold}`);
          if (miss.length) row.appendChild(el('span', 'sub', miss.join('　')));
        } else row.appendChild(el('span', 'sub', '農田已經擴建到最大了'));
        box.appendChild(row);
      } else {
        for (const id in DECOS) {
          const D = DECOS[id], row = el('div', 'v-item col');
          row.appendChild(elH('b', '', `${I('deco_' + id, D.icon)} ${D.name}${s.deco[id] ? '（已建造）' : ''}`));
          row.appendChild(el('span', 'sub', D.desc));
          if (!s.deco[id]) {
            const b = el('button', '', `建造　${Village.costText(D.cost)}`); b.disabled = !Village.canBuild(s, id);if(b.disabled){
 const cost=D.cost,need=Object.entries(cost.items||{}).filter(([k,n])=>n>Requests.available(s,k)).map(([k,n])=>(MATERIALS[k]?.name||k)+' 缺 '+(n-Requests.available(s,k))+' · '+Meadow.source(k));
 if(cost.gold>s.gold)need.unshift('金幣缺 '+(cost.gold-s.gold));row.append(el('small','v-note',need.join('／')||'尚未達成建造條件'));
}
            b.onclick = () => forge('deco', state => Village.build(state, id),
            () => D.name+' 建好了，回莊園看看！', () => World.syncDeco(s.deco));
            row.appendChild(b);
          }
          box.appendChild(row);
        }
      }
      box.appendChild(el('p', 'hint', '材料可以在白天巡山取得：帶有鑑材能力的小狗，稀有與傳說材料權重最多提高 35%。'));
      const redo = new Promise(r => box.addEventListener('redo', () => r('redo'), { once: true }));
      const v = await Promise.race([ask(box, [{ label: '離開', value: 'back', cls: 'cancel' }]), redo]);
      if (v === 'back') return;
    }
  }

  // ---------- 伐木工：家具圖紙 ----------
  // 不花遊戲時間。規則和扣款在 home.js 的 buyPlan()；沒有房子可以看，不能買
  async function plans() {
    await HomeUI.load(); let at = 0;
    for (;;) {
      const s = Game.s, has = !!Home.def(s), box = el('div', 'v-box wide cf'), L = el('div', 'cf-list'), K = Home.plansFor(), left = K.filter(k => !Home.knows(s, k)).length; let pick = null, done; const act = new Promise(r => { done = r; });
      box.append(el('h2', '', `家具圖紙　🪙 ${s.gold.toLocaleString()}`), el('div', 'sub', !has ? '要先有自己的房子才能買圖紙。回農莊的小屋選「購買住宅」。' : left ? '買一次就永遠學會，回家選「製作家具」就能做很多件。' : '圖紙都學會了！'));
      K.forEach(k => {
        const f = HOME_ITEMS[k], r = HOME_RECIPES[k], ok = Home.knows(s, k), can = has && !ok && s.gold >= r.plan, row = el('div', 'cf-item' + (ok || can ? '' : ' no')), u = HomeUI.thumbOf(k), im = el(u ? 'img' : 'i'); row.dataset.plan = k; if (u) { im.src = u; im.alt = ''; }
        const mid = el('div', 'cf-mid'), need = el('div', 'cf-need'); mid.append(el('b', '', f.name), el('small', '', `占 ${f.w}×${f.d} 格`)); for (const m in r.items) { const i = Village.itemInfo(m); need.appendChild(el('span', '', `[[${i.code}|${i.emoji}]]${i.name} ×${r.items[m]}`)); } mid.appendChild(need);
        const side = el('div', 'cf-side'), b = el('button', '', ok ? '已學會' : `🪙 ${r.plan.toLocaleString()}`); b.type = 'button'; b.disabled = !can; b.onclick = () => { pick = k; done('buy'); }; side.append(b); if (has && !ok && !can) side.appendChild(el('small', '', `還差 ${(r.plan - s.gold).toLocaleString()}`)); row.append(im, mid, side); L.appendChild(row);
      });
      box.appendChild(L); requestAnimationFrame(() => { L.scrollTop = at; }); const v = await Promise.race([ask(box, [{ label: '返回', value: 'back', cls: 'cancel' }]), act]); at = L.scrollTop; if (v === 'back') return;
      const f = HOME_ITEMS[pick], c = HOME_RECIPES[pick].plan; if (!await UI.choose(`買下${f.name}的圖紙？\n花 ${c.toLocaleString()} 金幣，剩下 ${(s.gold - c).toLocaleString()} 金幣`, [{ label: '確定購買', value: true }])) continue;
      const why = await Home.buyPlan(pick); if (why) { Sound.play('error'); UI.toast(`⚠️ ${why}`, 4000); } else { Sound.play('coin'); Game.emit('res'); UI.toast(`學會${f.name}了！回家就能製作`, 2600); }
    }
  }

  // ---------- 村民委託 ----------
  // 「功能」裡的清單：內容、進度、回禮、剩幾天；小狗尋寶也列在這裡
  function requests(focusNpc) {
    const s = Game.s, R = Requests.ensure(s), box = el('div', 'v-box wide req'), head = el('div', 'bag-top');
    head.appendChild(el('h2', '', '📜 村民委託')); const x = el('button', 'bag-x', '✕'); x.setAttribute('aria-label', '關閉委託'); x.onclick = close; head.appendChild(x); box.appendChild(head);
    if (!R.list.length) box.appendChild(el('div', 'sub', '現在沒有委託。村民有事會在早上告訴你。'));
    Story.list(s).forEach(q => { const row = el('div', 'req-card' + (q.ready ? ' can' : '')), t = el('div', 'req-t'); row.appendChild(portrait(q.npc)); t.append(el('b', '', `${NPCS[q.npc].name}・${q.title}`), el('div', '', q.ask), el('div', 'req-need', (q.ready ? '✔ ' : '') + q.hint)); if(!q.ready){
      const a=el('details','story-guide');a.open=true;
      const tip=q.hint.includes('當季')?Object.keys(CROPS).filter(k=>CROPS[k].season===Wild.season(s)).map(k=>Meadow.source('crop_'+k)).join('／'):q.hint.includes('值日')?'從夥伴安排值日，留下一塊需要照顧的田再過夜。':q.hint.includes('比賽')?'每月十五日晚到村莊舞台。':q.hint.includes('巡山')?'安排隨行後，白天前往森林步道。':'到夥伴中心查看信賴與隨行隊伍。';
      a.append(el('summary','','達成方式'),el('div','',tip));t.append(a);
    }row.append(t, el('span', 'req-left', '不限時間')); box.appendChild(row); });
    if(R.list.some(q=>q.key))box.append(el('p','reserve-help','材料會優先留給先到期的委託，交件或到期後自動解除。可隨時調整，不花時間。'));
    R.list.forEach(q => {
      const ok = Requests.ready(s, q), row = el('div', 'req-card' + (ok ? ' can' : '')), t = el('div', 'req-t'); row.appendChild(portrait(q.npc));
      row.tabIndex=0;row.dataset.request=q.npc;
      const mark=()=>Daybook.remember('request',Schedule.signature(q));
      row.addEventListener('focusin',mark);row.addEventListener('click',mark);
      t.append(el('b', '', NPCS[q.npc].name), el('div', '', Requests.ask(q)), el('div', 'req-need', (ok ? '✔ ' : '') + Requests.need(s, q)), el('div', 'req-gift', '回禮：' + Requests.reward(q)));
      if(q.key){
        const {free,held}=Requests.stock(s,q.key),reserved=q.released!==true;
        const note=el('small','reserve-count','共預留 '+held+' · 可用 '+free);
        const toggle=el('button','req-reserve',reserved?'解除預留':'預留材料');
        toggle.type='button';toggle.dataset.npc=q.npc;
        toggle.setAttribute('aria-label',NPCS[q.npc].name+' · '+toggle.textContent);
        toggle.onclick=async()=>{
          if(box.inert||!box.isConnected||Game.s!==s)return;
          box.inert=true;
          const status=await Game.commit(state=>state===s&&Requests.setReserved(state,q,!reserved));
          box.inert=false;
          if(!box.isConnected||s!==Game.s||$('panel').classList.contains('hidden'))return;
          if(status!=='ok'){UI.toast('未能儲存，已保留原來的預留設定。');return}
          requests(q.npc);
        };
        t.append(note,toggle);
        const detail=el('details','source-guide');detail.open=!ok;
        detail.append(el('summary','','材料來源'),el('div','',Meadow.source(q.key)));t.append(detail);
      }else if(!ok)t.append(el('div','v-note','到夥伴選單安排符合條件的小狗隨行。'));
      row.append(t, el('span', 'req-left', Requests.left(s, q) > 1 ? `還有 ${Requests.left(s, q)} 天` : '今天為止')); box.appendChild(row);
    });
    box.appendChild(el('p', 'hint', '晚上到村莊找村民就能交件，不花時間。完成後，偶爾會聽到傳奇小狗的消息。可以不接，過期也沒關係。' + (R.done ? `目前完成了 ${R.done} 件。` : '')));
    const h = s.hunt && s.hunt.spot, n = s.hunt ? s.hunt.next - Requests.day(s) : 0;
    box.appendChild(el('h4', '', '🐾 小狗尋寶'));
    box.appendChild(el('div', 'sub', !s.party.length ? '有小狗之後，牠會帶你找寶物。' : h ? `${DOG_BY_ID[s.party[0]].name}聞到${h.a === 'forest' ? '山林' : '莊園'}裡有寶物。帶牠走走看：歪頭、低頭聞、叫出聲，越激動就越近。不急，找到之前都會在。` : n > 0 ? `再過 ${n} 天，牠會聞到新的寶物。` : '明天早上，牠會聞到新的寶物。'));
    const pos=$('panel-box').scrollTop;
    open(box);
    if(typeof focusNpc==='string'){
      $('panel-box').scrollTop=pos;
      box.querySelector('.req-reserve[data-npc="'+focusNpc+'"]')?.focus({preventScroll:true});
    }
  }
  // 村民短篇：聽完一段，拿一次謝禮
  async function story(id, panel) {
    const s = Game.s, r = await transact(s, panel, ['story','inventory'], state => Story.tell(state, id));
    if (!r) return;
    Sound.play('heart');
    const box = el('div', 'v-box'), head = el('div', 'v-head'); head.appendChild(portrait(id)); head.appendChild(el('b', '', NPCS[id].name)); box.appendChild(head); box.appendChild(el('div', 'v-bubble', r.say));
    let D = null; if (r.dog && Dogs.owned(s, r.dog)) { const w = el('div', 'req-dog'); D = Moments.dogNode(r.dog, 'look'); w.appendChild(D.node); box.appendChild(w); }
    box.appendChild(el('div', 'v-clue', `收到 ${Requests.itemText(r.gift[0])} ×${r.gift[1]}` + (r.last ? '　這個故事說完了' : ''))); await ask(box, [{ label: '謝謝你告訴我', value: 'ok' }]); if (D) D.stop(); UI.refresh(s);
  }
  async function deliver(id, q, panel) {
    const s = Game.s, index = s.req.list.indexOf(q);
    if (index < 0 || q.npc !== id || Requests.left(s,q) < 1) return;
    const r = await transact(s, panel, ['req','inventory','gold','hints','meadow'],
      state => Requests.deliver(state, state.req.list[index]));
    if (!r) return;
    Sound.play(r.dog ? 'heart' : 'win');
    const box = el('div', 'v-box'), head = el('div', 'v-head'); head.appendChild(portrait(id)); head.appendChild(el('b', '', NPCS[id].name)); box.appendChild(head);
    box.appendChild(el('div', 'v-bubble', REQ_DEFS[id].thanks + (r.clue ? `${r.extra ? '\n對了，還有一件事想告訴你…' : ''}\n「${DOG_BY_ID[r.clue].clue}」` : '')));
    let D = null; if (r.dog) { const w = el('div', 'req-dog'); D = Moments.dogNode(r.dog, 'tail'); w.appendChild(D.node); box.appendChild(w); }      // 帶來的小狗開心地轉圈
    if (r.clue) box.appendChild(el('div', 'v-clue', '📖 新線索已記錄到「🐾 圖鑑」！'));
    if (r.gold || r.gift) box.appendChild(el('div', 'v-clue', '收到 ' + (r.gold ? `🪙${r.gold}` : `${Requests.itemText(r.gift[0])} ×${r.gift[1]}`)));
    await ask(box, [{ label: '不客氣！', value: 'ok' }]); if (D) D.stop(); UI.refresh(s);
  }

  // ---------- NPC 選單 ----------
  // 打開就自動說一段話，下面是委託、短篇、交易。說話和交件免費；交易/強化進入時花 1 小時。
  async function npc(id) {
    const owner = Game.s;
    const say = await Game.change(owner, ['flags','hints'], s => Village.greet(s, id));
    if (!say) { UI.toast('未能保存對話，請再找村民交談。'); return; }
    if (say.clue) Sound.play('sparkle');
    const visited=new Set();
    for (;;) {
      const box = el('div', 'v-box');
      const head = el('div', 'v-head'); head.appendChild(portrait(id)); head.appendChild(el('b', '', NPCS[id].name)); box.appendChild(head);
      const st = Story.now(Game.s, id), q = Requests.of(Game.s, id), qok = q && Requests.ready(Game.s, q);
      box.appendChild(el('div', 'v-bubble', say.text));
      const life=Meadow.villageLife(Game.s,id);if(life)box.appendChild(el('div','v-bubble',life.text));
      if (say.clue) box.appendChild(el('div', 'v-clue', '📖 新線索已記錄到「🐾 圖鑑」！'));
      const isShop = !!NPCS[id].shop, isSmith = !!NPCS[id].smith;
      if (q) box.appendChild(el('div', 'req-line', `📜 委託：${Requests.ask(q)}\n${Requests.need(Game.s, q)}　回禮：${Requests.reward(q)}　${Requests.left(Game.s, q) > 1 ? `還有 ${Requests.left(Game.s, q)} 天` : '今天為止'}`));
      const opts = [];
      if(id==='mayor')opts.push({label:'村莊共建公告板',value:'civic'});
      const site=Civic.plans.findIndex(p=>p[2]===id),visit=Civic.activity(Game.s,site);
      if(visit)box.appendChild(el('div','v-bubble',Civic.plans[site][0]+' · '+visit));
      const festival=Fairs.current(Game.s),fair=Game.s.fairs?.[Game.s.month-1];
      if(festival.host===id){
        if(Fairs.ready(Game.s))opts.push({label:'參加'+festival.name,value:'townFestival',cls:'main'});
        else if(Fairs.done(Game.s))box.appendChild(el('div','v-bubble',festival.tales[fair.choice]));
        else if(Game.s.day<10)box.appendChild(el('div','v-clue',festival.name+' · 6 至 9 日晚上六點到八點，我會在廣場等你。'));
      }
      if (q) opts.push({ label: qok ? (q.key ? `📜 交給${NPCS[id].name}` : `📜 讓${NPCS[id].name}看看小狗`) : '📜 還沒湊齊', value: 'req', disabled: !qok, cls: 'main' });
      if (st) { box.appendChild(el('div', 'req-line', `[[icon_memory|📖]] ${st.title}：${st.ask}${st.ready ? '' : `\n${st.hint}`}`)); opts.splice(q ? 1 : 0, 0, { label: `[[icon_memory|📖]] ${st.title}`, value: 'story', disabled: !st.ready }); }
      opts.push({ label: '📖 用山產換傳奇小狗消息', value: 'clue' });
      if (isShop) opts.push({ label: '🛒 交易（-1 小時）', value: 'trade', disabled: !Game.canSpend() });
      if(id==='farmer')opts.push(...VillageDays.options(Game.s).filter(o=>!visited.has(o.value)));
      if (id === 'lumberjack') opts.push({ label: '家具圖紙', value: 'plans' });
      if (isSmith) opts.push({ label: '🔨 強化工具（-1 小時）', value: 'smith', disabled: !Game.canSpend() });
      opts.push({ label: '返回', value: 'back', cls: 'cancel' });
      const v = await ask(box, opts);
      if (v === 'back' || owner !== Game.s || !box.isConnected) { close(); return; }
      if(id==='farmer'&&VillageDays.events.some(e=>e.id===v)){
        close();const before=Game.s.villageDays?.[v];
        await VillageDays.visit(v);
        if(before!==Game.s.villageDays?.[v])visited.add(v);
        continue;
      }
      if(v==='civic'){close();LifeUI.open('村莊公告板',Civic.view());return}
      if(v==='townFestival'){close();FairsUI.show();return}
      if (v === 'story') await story(id, box);
      if (v === 'req') await deliver(id, q, box);
      if (v === 'clue') await clueTrade(id);
      if (v === 'plans') await plans();
      if (v === 'trade' || v === 'smith') {
        // 沿用進店收一次工時的規則，未能保存就不進店。
        if (!await Game.change(owner, ['hour'], s => {
          if (!Game.canSpend()) return false;
          s.hour += CONFIG.ACTION_HOURS; return true;
        })) { UI.toast('進店失敗，沒有扣除時間。'); continue; }
        Game.emit('time');
        await (v === 'trade' ? grocer(id) : smith());
        close();
        return;
      }
    }
  }

  return { npc, requests, grocer, close };
})();
