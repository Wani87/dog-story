// 田裡的滑動操作：收成（滑過成熟的作物，連續採有加成）和播種（選種子，滑過空地）。鏡頭會先拉到看得見整片田。
// 規則在 js/farming.js；這裡只有手勢和畫面。main.js 的 ACTIONS.harvest／sow 呼叫。
const FieldUI = (() => {
  const $ = id => document.getElementById(id), el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) Art.fill(e, text); return e; };
  let quit = null;
  // 打開畫面。hooks：{ can(i) 這塊能不能碰, touch(i, 畫面位置) 碰到時做什麼, crop 目標在作物上（否則在泥土上） }
  function open(node, hooks) {
    const ov = $('field-overlay'); ov.innerHTML = ''; ov.appendChild(node.top); ov.appendChild(node.bottom); ov.classList.remove('hidden'); document.body.classList.add('fielding');
    World.fieldView(() => ({ top: node.top.getBoundingClientRect().bottom, bottom: innerHeight - node.bottom.getBoundingClientRect().top }));
    const P = new Map(), far = (p, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, k = L ? Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.y - a[1]) * dy) / L)) : 0; return Math.hypot(p.x - a[0] - k * dx, p.y - a[1] - k * dy); };
    // 從 a 滑到 b：碰到的田依照距離起點的順序處理；剛按下去只挑最近的一塊
    const sweep = (a, b, first) => {
      const U = World.fieldPoints(hooks.crop ? 0.55 : 0), list = U.pts.map((p, i) => ({ i, p, d: far(p, a, b) })).filter(o => hooks.can(o.i) && o.d < U.unit * (first ? 1.15 : 0.8));
      if (first) list.sort((m, n) => m.d - n.d).splice(1); else list.sort((m, n) => Math.hypot(m.p.x - a[0], m.p.y - a[1]) - Math.hypot(n.p.x - a[0], n.p.y - a[1]));
      list.forEach(o => { if (hooks.can(o.i)) hooks.touch(o.i, o.p); });
    };
    const down = e => { if (e.button || e.target.closest('button')) return; const p = [e.clientX, e.clientY]; P.set(e.pointerId, p); sweep(p, p, true); };
    const move = e => { const a = P.get(e.pointerId); if (!a) return; const b = [e.clientX, e.clientY]; P.set(e.pointerId, b); sweep(a, b); trail(b); };
    const up = e => P.delete(e.pointerId);
    ov.addEventListener('pointerdown', down); window.addEventListener('pointermove', move); ['pointerup', 'pointercancel'].forEach(k => window.addEventListener(k, up));
    return () => { ov.removeEventListener('pointerdown', down); window.removeEventListener('pointermove', move); ['pointerup', 'pointercancel'].forEach(k => window.removeEventListener(k, up)); ov.classList.add('hidden'); ov.innerHTML = ''; document.body.classList.remove('fielding'); World.fieldView(null); };
  }
  function trail(b) { const d = el('i', 'fd-dot'); d.style.left = b[0] + 'px'; d.style.top = b[1] + 'px'; $('field-overlay').appendChild(d); setTimeout(() => d.remove(), 350); }
  // 圖示從田裡飛進上面的籃子
  function fly(code, emoji, p, to) {
    if(document.documentElement.classList.contains('quiet'))return;
    const u = Art.icon(code), n = el(u ? 'img' : 'span', 'fd-fly', u ? '' : emoji); if (u) { n.src = u; n.alt = ''; }
    const r = to.getBoundingClientRect(); n.style.left = p.x + 'px'; n.style.top = p.y + 'px'; $('field-overlay').appendChild(n);
    const dx = r.left + r.width / 2 - p.x, dy = r.top + r.height / 2 - p.y;
    if (n.animate) n.animate([{ transform: 'translate(-50%,-50%) scale(.7)' }, { transform: 'translate(-50%,-95%) scale(1.25)', offset: 0.3 }, { transform: `translate(calc(${dx}px - 50%), calc(${dy}px - 50%)) scale(.5)`, opacity: 0.6 }], { duration: 560, easing: 'ease-in' });
    setTimeout(() => n.remove(), 540);
  }
  // 手勢只改田地草稿。首格立刻存，連滑合併寫入，切背景或結束時補存。
  // 寫入中繼續滑動只會變更下一份草稿，失敗時保留最近成功的一批。
  function session() {
    const owner = Game.s, start = owner.hour, day = Wild.dayKey(owner);
    const draft = {...owner, farm:owner.farm.map(t=>({...t})), inventory:{...owner.inventory}, flags:{...owner.flags}};
    const notes = [], note = (crop,n) => notes.push([crop,n]);
    let saved = 0, pending, timer, queued = false, writing = 0;
    function flush() {
      clearTimeout(timer);
      if (pending) {
        if (notes.length > writing) queued = true;
        return pending;
      }
      if (saved === notes.length || owner !== Game.s || day !== Wild.dayKey(owner)) return;
      const end = notes.length;
      writing = end;
      pending = Game.work(owner, start, ['farm','inventory','flags','version','journal','meadow'], s => {
        s.farm = draft.farm.map(t=>({...t}));
        s.inventory = {...draft.inventory};
        s.version = draft.version;
        if (draft.flags.lastSeed) s.flags.lastSeed = draft.flags.lastSeed;
        for (let i=saved; i<end; i++) {
          const [crop,n] = notes[i];
          Meadow.count(s,crop,n);
          Game.record(n ? 'harvest' : 'planted', n || 1);
        }
        return true;
      }, saved > 0).then(ok => { if (ok) saved = end; return ok; }).finally(() => {
        pending = null;
        // 第一筆還在等鏡像時若收到切背景事件，接著補存這段期間新增的田格。
        if (queued) { queued = false; return flush(); }
      });
      return pending;
    }
    function changed() {
      clearTimeout(timer);
      if (!saved && !pending) flush();
      else timer = setTimeout(flush, 300);
    }
    const hide = () => { if (document.hidden) flush(); };
    document.addEventListener('visibilitychange',hide);
    window.addEventListener('pagehide',flush);
    async function finish(result) {
      document.removeEventListener('visibilitychange',hide);
      window.removeEventListener('pagehide',flush);
      clearTimeout(timer);
      if (pending) await pending;
      if (saved !== notes.length) await flush();
      if (owner !== Game.s) return null;
      if (saved === notes.length) return result;
      World.syncFarm(owner.farm);
      UI.toast(saved ? '部分田地未能保存，已回到最後成功的進度。' : '未能保存，田地、物品和時間已還原。', 4000);
      return saved ? {partial:true} : null;
    }
    return {draft,note,changed,finish};
  }
  const wait = ms => new Promise(r => setTimeout(r, ms));

  // 收成。o：{ bonus 務農加成, bumper 大豐收 }；回傳 { got, plots, extra, again }，一株都沒採就是 null
  function harvest(o) {
    const batch = session(), s = batch.draft, got = {}; let plots = 0, extra = 0, combo = 0, best = 0, at = 0, again = 0, ending = false;
    const all = Farming.ready(s), fat = all.filter(i => Farming.growing(s, i)); let keep = fat.length > 0 && fat.length < all.length;      // 還在長大的地瓜先不收（全部都是地瓜時才直接收）
    const can = i => !ending && s.farm[i] && s.farm[i].state === 'ready' && !(keep && Farming.growing(s, i)), left = () => s.farm.filter((t, i) => t.state === 'ready' && !(keep && Farming.growing(s, i))).length;
    const top = el('div', 'fd-top'), bag = el('div', 'fd-bag'), title = el('b'), cb = el('div', 'fd-combo'), bottom = el('div', 'fd-bottom'), hint = el('div', 'fd-hint', '手指滑過成熟的作物，一口氣採下來！'), row = el('div', 'fd-row');
    top.append(title, bag); const autoB = el('button', 'main', '全部收好'), endB = el('button', '', ''); row.append(autoB, endB); bottom.append(hint, row);
    const paint = () => {
      const n = left(); Art.fill(title, `🌾 收成　還有 ${n} 塊`); bag.innerHTML = ''; Object.keys(got).forEach(c => bag.appendChild(el('span', '', `[[crop_${c}|${CROPS[c].emoji}]] ${got[c]}`)));
      endB.textContent = plots ? '先收到這裡' : '取消'; autoB.disabled = !n;
    };
    let chip = null; if (fat.length) { chip = el('button', 'fd-chip'); const pc = () => { Art.fill(chip, keep ? '[[crop_sweetpotato|🍠]] 還在長大的地瓜：先不收' : '[[crop_sweetpotato|🍠]] 還在長大的地瓜：一起收'); chip.classList.toggle('on', !keep); }; chip.onclick = () => { keep = !keep; pc(); paint(); }; pc(); bottom.insertBefore(chip, row); }
    return new Promise(res => {
      const pick = (i, p, auto) => {
        const now = performance.now(); if (!auto) { combo = now - at < FARM.COMBO_MS ? combo + 1 : 1; at = now; best = Math.max(best, combo); }
        const plus = !auto && combo % FARM.COMBO === 0 ? 1 : 0, r = Farming.pick(s, i, o.bonus, o.bumper, plus, 0, batch.note); if (!r) return;
        batch.changed(); plots += r.big ? r.big.length : 1; extra += plus; if (r.again) again++; got[r.crop] = (got[r.crop] || 0) + r.n;
        (r.big || [i]).forEach(k => World.syncFarm(s.farm, k)); const q = World.tilePos(i); World.pop('✨', q.x, q.z, 0.9, 0.5); Sound.play('pick', auto ? 2 : combo); fly('crop_' + r.crop, CROPS[r.crop].emoji, p, top);
        if (!auto && combo > 1) { cb.className = 'fd-combo' + (plus ? ' plus' : ''); void cb.offsetWidth; cb.classList.add('go'); cb.textContent = plus ? `連採 ×${combo}　多 1 個！` : `連採 ×${combo}`; if (plus) World.dogBounce(0.7); }
        if (r.big) { cb.className = 'fd-combo plus'; void cb.offsetWidth; cb.classList.add('go'); cb.textContent = `巨大${CROPS[r.crop].name}！收成變 ${GIANT.TIMES} 倍`; World.dogBounce(0.7); }
        paint(); if (!left()) finish(r.big ? 1100 : 700);
      };
      const close = open({ top, bottom }, { can, touch: pick, crop: true }); $('field-overlay').appendChild(cb); paint();
      const finish = async ms => { if (ending) return; ending = true; quit = null; if (ms) await wait(ms); close(); res(await batch.finish(plots ? { got, plots, extra, again, best } : null)); };
      quit = () => finish(0);
      endB.onclick = () => finish(0);
      autoB.onclick = async () => { autoB.disabled = endB.disabled = true; const U = World.fieldPoints(0.55), list = s.farm.map((t, i) => i).filter(can); for (const i of list) { if (ending) return; pick(i, U.pts[i], true); await wait(Math.min(90, 1200 / list.length)); } };
    });
  }

  // 播種。回傳 { 作物: 幾塊 }，一顆都沒種就是 null
  function sow() {
    const batch = session(), s = batch.draft, bonus = Game.bonuses(), got = {}; let n = 0, ending = false, cur = Farming.seeds(s).includes(s.flags.lastSeed) && s.flags.lastSeed!=='starberry' ? s.flags.lastSeed : Farming.seeds(s).find(c=>c!=='starberry') || Farming.seeds(s)[0];      // 先選上次種的，種子用完或不是當季就換第一種
   
    const top = el('div', 'fd-top'), title = el('b'), tip = el('div', 'fd-tip'), chips = el('div', 'fd-chips'), bottom = el('div', 'fd-bottom'), row = el('div', 'fd-row'), autoB = el('button', 'main', ''), endB = el('button', '', '');
    top.append(title, tip); const plan=el('button','plan-area','選區');
    row.append(autoB,plan,endB); bottom.append(chips, row);
    const can = i => !ending && !!cur && s.farm[i] && s.farm[i].state === 'empty' && (s.inventory['seed_' + cur] || 0) > 0;
    const about = c => { const C = CROPS[c], nt = Farming.nights(c, s.tools.hoe); return `${C.name}：每天照顧 ${nt.tended} 晚成熟${C.tip && c !== 'starberry' ? '，' + C.tip : ''}${Farming.giantOK(c) ? '。種成 2 × 2，偶爾會長成一顆大的' : ''}`; };
    const paint = () => {
      const E = Farming.empty(s).length, S = Farming.seeds(s); if (!S.includes(cur)) cur = S.find(c=>c!=='starberry') || S[0];
      Art.fill(title, Farming.supply(s).text); tip.textContent = (s.inventory.seed_starberry ? '星莓 '+s.inventory.seed_starberry+' 顆另計。' : '') + (cur ? about(cur) + '。手指滑過空地就會種下' : '') + (s.farm.some(t => t.state === 'empty' && t.rich) ? '。深色的是肥田，長得更快' : '');
      chips.innerHTML = ''; S.concat(Farming.idleSeeds(s)).forEach(c => { const ok = S.includes(c), b = el('button', 'fd-seed' + (c === cur ? ' on' : ''), `[[seed_${c}|${CROPS[c].emoji}]]${CROPS[c].name} ×${s.inventory['seed_' + c]}`); if (!ok) { b.disabled = true; b.appendChild(el('small', '', `${CONFIG.SEASONS[CROPS[c].season]}天才能種`)); } b.onclick = () => { cur = c; paint(); }; chips.appendChild(b); });
      autoB.textContent = cur ? `全部種${CROPS[cur].name}` : '沒有種子了'; autoB.disabled = !cur || !E; endB.disabled=ending; endB.textContent = n ? '種好了' : '取消';
    };
    return new Promise(res => {
      const put = (i, p, grouped=false) => {
        if (!Farming.plant(s, i, cur, bonus, batch.note)) return; n++; s.flags.lastSeed = cur; got[cur] = (got[cur] || 0) + 1;
        if(!grouped)batch.changed();
        World.syncFarm(s.farm, i); const q = World.tilePos(i); World.pop('🌱', q.x, q.z, 0.8, 0.5); Sound.play('plant'); paint();
        if (!Farming.empty(s).length || !Farming.seeds(s).length) finish(650);
      };
      const close = open({ top, bottom }, { can, touch: put }); paint();
      const finish = async ms => { if (ending) return; ending = true; quit = null; if (ms) await wait(ms); close(); res(await batch.finish(n ? got : null)); };
      quit = () => finish(0);
      endB.onclick = () => finish(0);
      plan.onclick=()=>{
        const c=cur;
        if(!c||ending||autoB.disabled)return;
        planPlots(s,c,list=>{
          if(!row.isConnected||ending||cur!==c)return;
          const before=n;for(const i of list){if(cur!==c||!can(i))break;put(i,null,true)}
          if(n>before)batch.changed();
        });
      };
      autoB.onclick = async () => { const c = cur;
        if(c==='starberry' && !await SaveUI.ask('星莓種子無法購買，確定要用星莓種滿空田嗎？'))return;
        autoB.disabled = endB.disabled = true; for (const i of Farming.empty(s)) { if (ending || cur !== c || !can(i)) break; put(i); autoB.disabled = endB.disabled = true; await wait(Math.min(110, 1300 / s.farm.length)); } if (!ending) paint(); };
    });
  }
  return { harvest, sow, abort: () => { if (quit) quit(); } };
})();

// 在原播種工作階段中先選格，確認時交回同一批工作，不另扣工時。
function planPlots(s,crop,apply){
  const d=Meadow.sheet('農田規劃 · '+CROPS[crop].name),{add}=Meadow;
  d.classList.add('plot-plan');
  const cells=FIELD.plots(FIELD.level(s.farm.length)).slice(0,s.farm.length);
  const cols=[...new Set(cells.map(p=>p[0]))].sort((a,b)=>a-b);
  const rows=[...new Set(cells.map(p=>p[1]))].sort((a,b)=>a-b);
  const empty=Farming.empty(s),picked=new Set(),cap=s.inventory['seed_'+crop];
  const tools=add(d,'div','','','plan-tools');
  const grid=add(d,'div','','','plot-grid');
  grid.style.gridTemplateColumns='repeat('+cols.length+',minmax(0,1fr))';
  const info=add(d,'p'),detail=add(d,'small'),ok=add(d,'button','',()=>{
    if(!picked.size||picked.size>cap)return;
    ok.disabled=true;d.close();apply([...picked]);
  },'m-row plan-confirm');
  const select=list=>{focus=list[0]??focus;picked.clear();for(const k of list)if(empty.includes(k)&&picked.size<cap)picked.add(k);draw()};
  for(const [label,list] of [['首排',empty.filter(i=>cells[i][1]===rows[0])],['四方',empty.map(i=>Farming.square(s,i)).find(q=>q?.every(i=>empty.includes(i)))||[]],['隔格',empty.filter(i=>(cols.indexOf(cells[i][0])+rows.indexOf(cells[i][1]))%2===0)],['清空',[]]]){
    add(tools,'button',label,()=>select(list));
  }
  let focus=empty[0]??0;
  const buttons=cells.map(([x,y],i)=>{
    const b=add(grid,'button','',()=>{
      focus=i;if(empty.includes(i)){if(picked.has(i))picked.delete(i);else if(picked.size<cap)picked.add(i)}
      draw();
    });
    b.style.gridColumn=cols.indexOf(x)+1;b.style.gridRow=rows.indexOf(y)+1;return b;
  });
  function draw(){
    const draft={...s,farm:s.farm.map((t,i)=>picked.has(i)?{state:'sown',growth:0,crop,rich:CROPS[crop].enrich?0:t.rich}:t)};
    const large=new Set();
    draft.farm.forEach((t,i)=>{
      if(t.crop&&Farming.giantOK(t.crop)){
        const square=Farming.square(draft,i);
        if(square?.every(k=>draft.farm[k].crop===t.crop))square.forEach(k=>large.add(k));
      }
    });
    const sun=i=>Farming.beside(draft,i).some(k=>CROPS[draft.farm[k].crop]?.boost);
    buttons.forEach((b,i)=>{
      const t=draft.farm[i],name=CROPS[t.crop]?.name||'空';
      b.setAttribute('aria-pressed',String(picked.has(i)));
      b.textContent=(picked.has(i)?'✓':'')+name+'\n'+(sun(i)&&!CROPS[t.crop]?.boost?'日照':'')+(t.rich?'肥':'')+(large.has(i)?'巨':'');
      b.setAttribute('aria-label','第'+(i+1)+'格 '+b.textContent);
    });
    info.textContent='日照 向日葵加速範圍 · 肥 豌豆肥田 · 巨 有機會長成巨大作物。';
    const t=draft.farm[focus];
    let msg='點選空地預覽，也可以查看已種的作物。';
    if(t.state==='ready')msg='已成熟';
    if(t.state==='sown'){
      const fast=FARM.FARMED_GROWTH,slow=FARM.NORMAL_GROWTH,factor=TOOLS.hoe.growth[s.tools.hoe-1];
      const boost=Farming.boost(draft,focus),need=Farming.need(t.crop)-t.growth-(t.rich||0);
      const estimate=g=>{
        const first=((t.farmed||CROPS[t.crop].hardy?fast:g)+boost)*factor;
        const n=1+Math.max(0,Math.ceil((need-first)/((g+boost)*factor)-1e-9));
        const day=Life.day(s)+n;
        return n+' 晚（'+Game.dateText({year:1+Math.floor(day/120),month:1+Math.floor(day/15)%8,day:1+day%15})+'）';
      };
      msg=(t.bug?'先除蟲。':'')+'每天照顧約 '+estimate(fast)+(CROPS[t.crop].hardy?'，免照顧':'，自然生長約 '+estimate(slow))+'。依目前農具與鄰田粗估，不計蟲害、早熟和換季。';
    }
    detail.textContent='第 '+(focus+1)+' 格 · '+msg;
    ok.textContent=(crop==='starberry'?'珍稀種子 · ':'')+'確認播種 '+picked.size+' 格 ／ 庫存 '+cap;
    ok.disabled=!picked.size;
  }
  draw();
}
