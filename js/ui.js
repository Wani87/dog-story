// UI：HUD、按鈕、提示
const UI = (() => {
  const $ = id => document.getElementById(id);
  let toastTimer = null;
  let inVillage = false, area = 'farm';

  function toast(msg, ms = 2200, skip) {
    const t = $('toast');
    Art.fill(t, msg);
    t.classList.toggle('skippable',!!skip);
    t.onclick=skip?()=>{t.classList.remove('show');skip();}:null;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), ms);
  }

  function showOverlay(title, text, okText = '好的', html = false) {
    return new Promise(res => {
      Art.fill($('overlay-title'), title);
      if (html) $('overlay-text').innerHTML = text; else Art.fill($('overlay-text'), text);
      $('overlay-ok').textContent = okText;
      $('overlay').classList.remove('hidden');
      $('overlay-ok').onclick = () => { $('overlay').classList.add('hidden'); res(); };
    });
  }

  // 黑幕淡出入（睡覺轉場）
  function fade(inMs = 500, holdMs = 400, outMs = 600, midCb) {
    return new Promise(res => {
      const d = document.createElement('div');
      d.style.cssText = `position:fixed;inset:0;background:#05060f;opacity:0;z-index:20;pointer-events:all;transition:opacity ${inMs}ms`;
      document.body.appendChild(d);
      requestAnimationFrame(() => { d.style.opacity = 1; });
      setTimeout(() => {
        if (midCb) midCb();
        setTimeout(() => {
          d.style.transition = `opacity ${outMs}ms`;
          d.style.opacity = 0;
          setTimeout(() => { d.remove(); res(); }, outMs);
        }, holdMs);
      }, inMs);
    });
  }

  // 選單：options = [{label, value, disabled}]，回傳選到的 value（取消為 null）
  function choose(title, options, no = '取消') {
    return new Promise(res => {
      Art.fill($('choose-title'), title);
      const list = $('choose-list'); list.innerHTML = '';
      const done = v => { $('choose').classList.add('hidden'); res(v); };
      options.forEach(o => {
        const b = document.createElement('button');
        Art.fill(b, o.label); b.disabled = !!o.disabled;
        b.addEventListener('click', () => done(o.value));
        list.appendChild(b);
      });
      const c = document.createElement('button');
      c.textContent = no; c.className = 'cancel';
      c.addEventListener('click', () => done(null));
      list.appendChild(c);
      $('choose').classList.remove('hidden');
    });
  }

  // 背包（HTML 版，有圖示用圖示、沒有用表情符號）
  function inventoryHtml(s) {
    const inv = s.inventory, I = Art.ico, lines = [];
    for (const k in CROPS) if (inv['seed_' + k]) lines.push(`${I('seed_' + k, CROPS[k].emoji)} ${CROPS[k].name}種子 × ${inv['seed_' + k]}`);
    for (const k in CROPS) if (inv['crop_' + k]) lines.push(`${I('crop_' + k, CROPS[k].emoji)} ${CROPS[k].name} × ${inv['crop_' + k]}`);
    FISH.forEach(f => { if (inv['fish_' + f.id]) lines.push(`${I('fish_' + f.id, f.emoji)} ${f.name}（${RARITY[f.rarity].name}） × ${inv['fish_' + f.id]}`); });
    for (const k in MATERIALS) if (inv[k]) lines.push(`${I(k, MATERIALS[k].icon)} ${MATERIALS[k].name}（${MATERIALS[k].rarity}） × ${inv[k]}`);
    if (inv.treat) lines.push(`${I('treat', '🦴')} 高級狗零食 × ${inv.treat}`);
    if (s.flags.legendRod) lines.unshift(`${I('rod_4', '🎣')} 傳奇釣竿（已裝備）`);
    return lines.length ? lines.map(l => `<div class="inv-row">${l}</div>`).join('') : '背包是空的';
  }
  function inventoryText(s) {
    const inv = s.inventory, lines = [];
    for (const k in CROPS) if (inv['seed_' + k]) lines.push(`${CROPS[k].emoji} ${CROPS[k].name}種子 × ${inv['seed_' + k]}`);
    for (const k in CROPS) if (inv['crop_' + k]) lines.push(`${CROPS[k].emoji} ${CROPS[k].name} × ${inv['crop_' + k]}`);
    FISH.forEach(f => { if (inv['fish_' + f.id]) lines.push(`${f.emoji} ${f.name}（${RARITY[f.rarity].name}） × ${inv['fish_' + f.id]}`); });
    for (const k in MATERIALS) if (inv[k]) lines.push(`${MATERIALS[k].icon} ${MATERIALS[k].name}（${MATERIALS[k].rarity}） × ${inv[k]}`);
    if (s.flags.legendRod) lines.unshift('🎣✨ 傳奇釣竿（已裝備）');
    return lines.length ? lines.join('\n') : '背包是空的';
  }

  function refresh(s) {
    $('hud-date').textContent = Game.dateText(s);
    $('hud-clock').textContent = Game.clockText(s);
    const night = Game.isNight(s);
    const ph = $('hud-phase');
    Art.fill(ph, night ? '🌙 晚上' : '☀️ 白天');
    ph.classList.toggle('night', night);
    Art.fill($('hud-streak'), `🏆 小狗大賽連勝：${Math.min(s.streak, CONTEST.WIN_TARGET)} / ${CONTEST.WIN_TARGET}` + (s.flags.legendRod ? ' [[rod_4|🎣]]' : ''));
    const th = Contest.theme(s);
    Art.fill($('hud-theme'), `本月：${Contest.badge(th)}${th.name}` + (s.contest.done ? '（已結束）' : s.day === CONTEST.DAY ? '（今晚開賽！）' : `（${CONTEST.DAY - s.day} 天後）`));
    $('hud-contest').classList.toggle('today', s.day === CONTEST.DAY && !s.contest.done);
    $('fn-btn').classList.toggle('today', s.day === CONTEST.DAY && !s.contest.done);      // 比賽日：手機「功能」鈕亮紅點
    [['gold', '🪙'], ['wood', '🪵'], ['ore', '⛏️']].forEach(([k, e]) => { const n = $('res-ico-' + k); if (!n.firstChild) n.innerHTML = Art.ico('icon_' + k, e); });   // 資源列圖示
    Orchard.refresh(s);
    Meadow.balance(s);
    const sum = kind => Object.keys(MATERIALS).filter(k => MATERIALS[k].kind === kind).reduce((a, k) => a + (s.inventory[k] || 0), 0);
    $('res-wood').textContent = sum('wood');
    $('res-ore').textContent = sum('ore');
    const ranch=area==='ranch';
    $('day-actions').classList.toggle('hidden', night||ranch);
    $('night-actions').classList.toggle('hidden', !night || inVillage || ranch);
    $('ranch-actions').classList.toggle('hidden',!ranch);
    $('btn-ranch-map').textContent=ranch?'回莊園':'前往畜牧區';
    $('btn-ranch').textContent='畜牧手帳'+(s.ranch&&Ranch.total(s.ranch.basket)?' · 可收取':'');
    document.body.classList.toggle('at-ranch',ranch);
    $('village-actions').classList.toggle('hidden', !night || !inVillage);
    // 時間不足 1 小時的行動 disabled
    const can = Game.canSpend();
    document.querySelectorAll('#actions [data-action]').forEach(b => { b.disabled = !can || Busy.is(); });
    $('btn-sleep').disabled = Busy.is();
    [['patrol', '巡山冒險'], ['patrolquick', '快速巡山']].forEach(([k, t]) => {
      const pb = document.querySelector(`[data-action="${k}"]`); pb.classList.toggle('locked', !Game.hasDog());
      Art.fill(pb.querySelector('.lab'), (Game.hasDog() ? '⛰️ ' : '🔒 ') + t + ' ');
    });
    { const n = Requests.readyCount(s); Art.fill($('btn-req'), n ? `📜 可交件 ${n}` : '📜 委託'); $('btn-req').classList.toggle('on', n > 0); }      // 東西湊齊才提醒
    if (inVillage) document.querySelectorAll('#village-actions [data-npc]').forEach(b => { if (!b.dataset.n) b.dataset.n = b.textContent.trim().split(' ').pop(); const q = Requests.of(s, b.dataset.npc); Art.fill(b, `[[avatar:${b.dataset.npc}|]] ${b.dataset.n}${q && Requests.ready(s, q) ? ' 📜' : ''}`); });      // 村民按鈕用頭像
  }

  return { setArea(a) { area = a; inVillage = a === 'village'; }, get area() { return area; }, get inVillage() { return inVillage; }, $, toast, showOverlay, fade, refresh, choose, inventoryText, inventoryHtml };
})();

// 簡單的忙碌鎖：演出中不能再按其他按鈕
const Busy = (() => {
  let busy = false;
  return { is: () => busy, set(v) { busy = v; UI.refresh(Game.s); } };
})();
