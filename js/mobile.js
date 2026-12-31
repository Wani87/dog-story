// 「功能」選單電腦、手機共用：背包、圖鑑、存檔、設定都在裡面，按鈕寫在 index.html 的 #fn-main／#fn-set。
// 手機／平板另有：左下搖桿、點地面走過去、雙指縮放，行動按鈕與大賽資訊也收進「功能」。
// 自動判斷觸控裝置；網址加 ?mobile=1 可以在電腦上強制預覽，?mobile=0 強制關閉
const Mobile = (() => {
  const $ = id => document.getElementById(id), q = new URLSearchParams(location.search).get('mobile');
  const on = q === '1' || (q !== '0' && !!window.matchMedia && matchMedia('(hover: none) and (pointer: coarse)').matches);
  const KEEP = ['btn-music', 'btn-sfx', 'btn-dog', 'btn-ambient', 'btn-quality','btn-hints','btn-motion','btn-large'];      // 按了之後選單不關（可以連續調）
  const isOpen = () => !$('fn-sheet').classList.contains('hidden');
  function close() { $('fn-sheet').classList.add('hidden'); }
  function open(tab='all') { Orchard.menu(tab); UI.refresh(Game.s); $('fn-sheet').classList.remove('hidden'); $('fn-box').scrollTop = 0; }

  function layout() {
    document.body.classList.add('touch');
    // 行動按鈕與大賽資訊整組搬進選單，功能與程式都不變
    $('fn-info').appendChild($('hud-contest')); $('fn-do').appendChild($('actions'));
    const root = document.documentElement, can = document.fullscreenEnabled && root.requestFullscreen;
    $('btn-full').classList.toggle('hidden', !can);
    $('btn-full').addEventListener('click', () => { const p = document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen(); if (p) p.catch(() => UI.toast('這個瀏覽器不能切換全螢幕')); });
    document.querySelector('#start-box .keys').innerHTML = '左下<b>搖桿</b>走動，或直接<b>點地面</b>走過去<br>從下方<b>行動</b>開始播種';
    document.querySelector('#fish-box p').textContent = '手指在畫面上左右滑，讓木框罩住魚，進度就會累積';
  }

  function menu() {
    $('fn-btn').addEventListener('click', () => (isOpen() ? close() : open()));
    $('fn-close').addEventListener('click', close);
    let from = null; $('fn-sheet').addEventListener('pointerdown', e => { from = e.target; }, true);      // 從音量拉桿拖到外面放開，不算點外面
    $('fn-sheet').addEventListener('click', e => {      // 先收起選單再執行按鈕；點選單外面也會收起
      const b = e.target.closest('button');
      if ((e.target === $('fn-sheet') && from === e.target) || (b && !b.disabled && !KEEP.includes(b.id) && !b.closest('#record-room'))) close();
    }, true);
    window.addEventListener('keydown', e => {
      if (document.querySelector('#meadow[open]') || e.repeat || e.defaultPrevented || /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      if (e.code === 'Escape') { if (isOpen()) close(); else if (World.canMove && World.canMove() && $('start-overlay').classList.contains('hidden')) open(); }
      else if (e.code === 'KeyD' && e.ctrlKey && e.altKey) { e.preventDefault(); document.querySelectorAll('#fn-set .dev').forEach(b => b.classList.toggle('hidden')); open(); }      // 開發用按鈕
    });
  }

  function stick() {
    const base = $('stick'), knob = $('stick-knob'); let id = null;
    const move = e => {
      const r = base.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / (R * 0.72), y = (e.clientY - r.top - R) / (R * 0.72);
      const m = Math.hypot(x, y); if (m > 1) { x /= m; y /= m; }
      knob.style.transform = `translate(${x * R * 0.6}px, ${y * R * 0.6}px)`;
      World.setStick(m <= 0.18 ? 0 : x, m <= 0.18 ? 0 : -y);
    };
    const end = e => { if (e && e.pointerId !== id) return; id = null; knob.style.transform = ''; base.classList.remove('on'); World.setStick(0, 0); };
    base.addEventListener('pointerdown', e => { e.preventDefault(); if (id !== null) return; id = e.pointerId; try { base.setPointerCapture(id); } catch (x) { /* 沒有也能用 */ } base.classList.add('on'); move(e); });
    base.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); });
    ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(k => base.addEventListener(k, end));
    for (const event of ['resize','pagehide']) window.addEventListener(event, () => { if (id!==null) end(); });
    window.addEventListener('blur', () => end()); document.addEventListener('visibilitychange', () => { if (document.hidden) end(); });
  }

  // 單指點地面：走過去。雙指：縮放
  function gestures() {
    const g = $('game'), P = new Map(); let d0 = 0, z0 = 1, pinched = false, moved = false, sx = 0, sy = 0;
    const dist = () => { const [a, b] = [...P.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
    g.addEventListener('pointerdown', e => { if (!P.size) { moved = false; sx = e.clientX; sy = e.clientY; } P.set(e.pointerId, [e.clientX, e.clientY]); if (P.size === 2) { d0 = dist(); z0 = World.zoom; moved = true; } });
    window.addEventListener('pointermove', e => { if (!P.has(e.pointerId)) return; P.set(e.pointerId, [e.clientX, e.clientY]); if (Math.hypot(e.clientX - sx, e.clientY - sy) > 14) moved = true; if (P.size === 2 && d0 > 10) { World.setZoom(z0 * d0 / Math.max(dist(), 1)); pinched = true; } });
    ['pointerup', 'pointercancel'].forEach(k => window.addEventListener(k, e => { P.delete(e.pointerId); if (pinched && P.size < 2) { pinched = false; saveScale(); } }));
    // 轉向之後指尖座標與縮放基準都已改變。這一輪放手不點選，也不沿用轉向前的指距。
    const interrupt=()=>{
      if(!P.size)return;
      if(pinched)saveScale();
      P.clear();pinched=false;moved=true;
    };
    window.addEventListener('resize',interrupt);
    window.addEventListener('blur',interrupt);
    window.addEventListener('pagehide',interrupt);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt()});
    // 畜牧區的拖曳由遊戲處理，避免瀏覽器把下一次點動物當成停止滑動。
    g.addEventListener('touchmove', e => {
      if (World.area === 'ranch' && moved && e.cancelable) e.preventDefault();
    }, { passive: false });
    // 放牧草場是手帳內動態建立的。只接管從草場開始的拖曳，
    // 讓放手後的第一下吠叫仍能點到，手帳其他地方照常捲動。
    const dragPasture = e => { if (e.cancelable) e.preventDefault(); };
    document.addEventListener('touchstart', e => {
      e.target.closest?.('.rn-field')?.addEventListener('touchmove', dragPasture, { passive: false });
    }, { passive: true });
    g.addEventListener('click', e => {
      if (moved) { e.stopImmediatePropagation(); return; }
      if (!World.canMove || !World.canMove() || World.pickDog(e.clientX, e.clientY) || (World.area === 'village' && World.pickNpc(e.clientX, e.clientY))) return;
      if (World.area === 'ranch' && World.pickStock(e.clientX, e.clientY)) return;
      if (World.pickDogBoard(e.clientX,e.clientY)) return;
      if (World.walkToScreen(e.clientX, e.clientY)) { const r = document.createElement('i'); r.className = 'tap-ring'; r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px'; document.body.appendChild(r); setTimeout(() => r.remove(), 500); }
    }, true);
    ['gesturestart', 'contextmenu'].forEach(k => document.addEventListener(k, e => { if (!/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) e.preventDefault(); }));
  }

  // 鏡頭遠近：每個場景單位占幾像素（越大越近），記住玩家上次調的
  const SCALE = 34, SK = 'farm_touch_scale';
  function loadScale() { let v = 0; try { v = +localStorage.getItem(SK); } catch (e) { /* 不能讀就用預設 */ } return v >= 5 && v <= 200 ? v : SCALE; }
  function saveScale() { try { localStorage.setItem(SK, World.touchScale.toFixed(1)); } catch (e) { /* 不能存就算了 */ } }

  function init() {
    menu();
    if (!on) { $('btn-full').remove(); return; }
    layout(); Orchard.dock(); stick(); gestures();
    World.setTouchScale(loadScale());
  }
  return { on, init, open, close };
})();
