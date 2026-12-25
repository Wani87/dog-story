// 音效與背景音樂：全部用 Web Audio API 即時合成，不需要任何外部音檔。
// 之後想換成真正的音檔：改 Sound.play 內對應名稱的實作，或呼叫 Sound.loadFile(name, url)。
const Sound = (() => {
  const KEY = 'seasonal_dog_story_audio_v1';
  let ctx = null, master = null, sfxGain = null, bgmGain = null;
  let prefs = { music: true, sfx: true };
  try { Object.assign(prefs, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  const last = {};               // 每種音效的節流
  const files = {};              // 外部音檔 buffer（選用）
  let bgmTimer = null, bgmMode = 'day', nextNote = 0, step = 0;

  function savePrefs() { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (e) {} }

  // 瀏覽器規定要使用者操作之後才能發聲：第一次點擊/按鍵時建立
  function build() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const old = ctx; ctx = new AC();
    if (old) { old.onstatechange = null; try { const p = old.close(); if (p) p.catch(() => {}); } catch (e) { /* 已經關了 */ } }
    master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
    sfxGain = ctx.createGain(); sfxGain.gain.value = prefs.sfx ? 0.55 : 0; sfxGain.connect(master);
    bgmGain = ctx.createGain(); bgmGain.gain.value = prefs.music ? 0.16 : 0; bgmGain.connect(master);
    nextNote = ctx.currentTime + 0.1; clockAt = -1; frozen = 0; downSince = 0;
    ctx.onstatechange = () => { if (ctx.state !== 'running') wake(); };
    startBgm();
    return ctx;
  }
  function ensure(gesture) {
    if (!ctx) return build();
    if (ctx.state === 'closed') return build();
    if (ctx.state !== 'running') {
      // 叫不醒超過 1.5 秒，趁玩家點擊時整個重建（iPhone 只有在點擊當下才准新的聲音播放）
      if (gesture && downSince && performance.now() - downSince > 1500) return build();
      wake();
    }
    return ctx;
  }

  // ---------- 聲音被打斷後自動恢復 ----------
  // 其他 App 用麥克風（通話、語音聊天、語音輸入）、來電、換藍牙耳機時，系統會中斷網頁的聲音：
  // iPhone 的狀態是 'interrupted'，其他瀏覽器是 'suspended'，也可能顯示 'running' 但時鐘停住。遊戲本身不使用麥克風。
  let downSince = 0, clockAt = -1, frozen = 0;
  function wake() {
    if (!ctx || ctx.state === 'running' || ctx.state === 'closed') return;
    if (!downSince) downSince = performance.now();
    try { const p = ctx.resume(); if (p) p.catch(() => {}); } catch (e) { /* 還在被占用，稍後再試 */ }
  }
  function watch() {
    if (!ctx || document.hidden) { clockAt = -1; frozen = 0; return; }
    if (ctx.state !== 'running') { wake(); clockAt = -1; frozen = 0; return; }
    downSince = 0;
    frozen = ctx.currentTime === clockAt ? frozen + 1 : 0; clockAt = ctx.currentTime;
    if (frozen >= 3) build();                     // 顯示播放中，時鐘卻停了 3 秒：重建
  }
  setInterval(watch, 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
  ['focus', 'pageshow'].forEach(ev => window.addEventListener(ev, wake));
  try { navigator.mediaDevices.addEventListener('devicechange', () => setTimeout(wake, 300)); } catch (e) { /* 不支援就靠每秒檢查 */ }

  // ---------- 基本音源 ----------
  function tone(freq, t0, dur, { type = 'sine', vol = 0.3, slideTo = null, dest = null, attack = 0.005 } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(dest || sfxGain);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function noise(t0, dur, { vol = 0.25, freq = 1200, q = 1, type = 'bandpass', slideTo = null } = {}) {
    const n = Math.floor(ctx.sampleRate * dur), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t0); f.Q.value = q;
    if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(sfxGain);
    src.start(t0);
  }
  const N = { C4: 261.6, D4: 293.7, E4: 329.6, G4: 392, A4: 440, C5: 523.3, D5: 587.3, E5: 659.3, G5: 784, A5: 880, C6: 1046.5 };
  const arp = (notes, t, gap, opt) => notes.forEach((f, i) => tone(f, t + i * gap, 0.22, opt));

  // ---------- 音效庫 ----------
  const SFX = {
    click:   t => tone(660, t, 0.07, { type: 'triangle', vol: 0.18, slideTo: 880 }),
    coin:    t => { tone(988, t, 0.09, { type: 'square', vol: 0.12 }); tone(1319, t + 0.08, 0.25, { type: 'square', vol: 0.12 }); },
    splash:  t => { noise(t, 0.35, { freq: 900, slideTo: 3000, q: 0.8, vol: 0.3 }); tone(420, t, 0.18, { vol: 0.1, slideTo: 180 }); },
    cast:    t => { noise(t, 0.18, { freq: 4000, slideTo: 800, vol: 0.18, type: 'highpass' }); SFX.splash(t + 0.25); },
    bite:    t => { tone(880, t, 0.1, { type: 'square', vol: 0.15 }); tone(1100, t + 0.1, 0.18, { type: 'square', vol: 0.15 }); },
    bark:    t => { [0, 0.16].forEach(dt => { tone(520, t + dt, 0.12, { type: 'sawtooth', vol: 0.18, slideTo: 260 }); noise(t + dt, 0.08, { freq: 1500, vol: 0.12 }); }); },
    heart:   t => arp([N.E5, N.G5, N.C6], t, 0.07, { vol: 0.15 }),
    plant:   t => { noise(t, 0.12, { freq: 300, q: 0.6, vol: 0.25, type: 'lowpass' }); tone(330, t, 0.1, { vol: 0.12, slideTo: 440 }); },
    pick:    (t, n = 1) => { const f = 392 * Math.pow(2, [0, 2, 4, 7, 9][n % 5] / 12 + Math.min(2, Math.floor(n / 5))); tone(f * 0.7, t, 0.09, { type: 'triangle', vol: 0.24, slideTo: f * 1.5 }); },      // 採收、小動作的「啵」：n 越大音越高
    dig:     t => { noise(t, 0.1, { freq: 220, q: 0.7, vol: 0.3, type: 'lowpass' }); noise(t + 0.15, 0.1, { freq: 200, vol: 0.3, type: 'lowpass' }); },
    bug:     t => tone(1200, t, 0.1, { type: 'square', vol: 0.1, slideTo: 600 }),
    sparkle: t => arp([N.G5, N.C6, N.E5 * 2], t, 0.06, { vol: 0.14, type: 'triangle' }),
    rustle:  t => { noise(t, 0.4, { freq: 2500, slideTo: 1200, q: 0.4, vol: 0.22 }); noise(t + 0.45, 0.3, { freq: 2200, vol: 0.18 }); },
    win:     t => { arp([N.C5, N.E5, N.G5, N.C6], t, 0.1, { type: 'triangle', vol: 0.22 }); tone(N.C6, t + 0.4, 0.6, { type: 'triangle', vol: 0.2 }); },
    lose:    t => arp([N.G4, N.E4, N.C4], t, 0.18, { type: 'sine', vol: 0.22 }),
    fanfare: t => { arp([N.C5, N.C5, N.C5, N.G5, N.E5, N.G5, N.C6], t, 0.11, { type: 'square', vol: 0.12 }); tone(N.C6, t + 0.85, 0.8, { type: 'triangle', vol: 0.18 }); },
    anvil:   t => { tone(1800, t, 0.4, { type: 'triangle', vol: 0.2, slideTo: 1600 }); noise(t, 0.05, { freq: 3000, vol: 0.4 }); tone(900, t + 0.2, 0.3, { type: 'triangle', vol: 0.1 }); },
    night:   t => arp([N.A4, N.E4, N.C4], t, 0.25, { vol: 0.15 }),
    morning: t => arp([N.C5, N.E5, N.G5], t, 0.14, { type: 'triangle', vol: 0.16 }),
    error:   t => tone(180, t, 0.18, { type: 'square', vol: 0.12 })
  };
  const THROTTLE = { click: 40, heart: 120, splash: 150, plant: 120, dig: 120, bug: 150, sparkle: 120, pick: 45 };

  function play(name, arg) {
    if (!prefs.sfx) return;
    const c = ensure(); if (!c || c.state !== 'running' || !SFX[name]) return;
    const now = performance.now();
    if (last[name] && now - last[name] < (THROTTLE[name] || 60)) return;
    last[name] = now;
    try { SFX[name](c.currentTime + 0.01, arg); } catch (e) { console.warn('sfx', name, e); }
  }

  // ---------- 背景音樂：五聲音階的隨機旋律 + 簡單和弦墊底 ----------
  const SCALES = {
    day:   { notes: [261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3], bpm: 96, bass: [130.8, 196, 174.6, 196], wave: 'triangle' },
    night: { notes: [220, 261.6, 293.7, 329.6, 392, 440, 523.3], bpm: 62, bass: [110, 164.8, 130.8, 146.8], wave: 'sine' },
    village: { notes: [293.7, 329.6, 370, 440, 493.9, 587.3, 659.3], bpm: 110, bass: [146.8, 220, 196, 220], wave: 'triangle' }
  };
  let melIdx = 3;
  function scheduleBgm() {
    if (!ctx || ctx.state !== 'running') return;
    if (!prefs.music) { nextNote = ctx.currentTime + 0.1; return; }   // 音樂關閉時不排程
    const sc = SCALES[bgmMode], beat = 60 / sc.bpm / 2;      // 八分音符
    if (nextNote < ctx.currentTime - 0.5) nextNote = ctx.currentTime + 0.05;      // 中斷或背景節流後，不要把漏掉的音一次補完
    while (nextNote < ctx.currentTime + 0.4) {
      const t = Math.max(nextNote, ctx.currentTime + 0.02);
      if (step % 8 === 0) tone(sc.bass[(step / 8) % sc.bass.length], t, beat * 7.5, { type: 'sine', vol: 0.5, dest: bgmGain, attack: 0.05 });
      if (Math.random() < (bgmMode === 'night' ? 0.55 : 0.75)) {
        melIdx = Math.max(0, Math.min(sc.notes.length - 1, melIdx + [-2, -1, -1, 0, 1, 1, 2][Math.floor(Math.random() * 7)]));
        tone(sc.notes[melIdx], t, beat * (Math.random() < 0.3 ? 3 : 1.6), { type: sc.wave, vol: 0.45, dest: bgmGain, attack: 0.02 });
      }
      step++; nextNote += beat;
    }
  }
  function startBgm() {
    if (bgmTimer) return;
    nextNote = ctx.currentTime + 0.1;
    bgmTimer = setInterval(scheduleBgm, 150);
  }
  function setMode(m) { bgmMode = SCALES[m] ? m : 'day'; }

  function setMusic(on) {
    prefs.music = on; savePrefs();
    if (ctx) bgmGain.gain.setTargetAtTime(on ? 0.16 : 0, ctx.currentTime, 0.1);
  }
  function setSfx(on) {
    prefs.sfx = on; savePrefs();
    if (ctx) sfxGain.gain.setTargetAtTime(on ? 0.55 : 0, ctx.currentTime, 0.05);
  }

  // 第一次使用者操作後啟動音訊
  ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'].forEach(ev => window.addEventListener(ev, () => ensure(true), { passive: true, capture: true }));      // iPhone 只認放開手指的那一下

  return { play, setMode, setMusic, setSfx, ensure,
    get prefs() { return prefs; },
    get ctx() { return ctx; }, get mode() { return bgmMode; },
    loadFile(name, url) {          // 選用：載入外部音檔取代合成音效
      return fetch(url).then(r => r.arrayBuffer()).then(b => ensure().decodeAudioData(b)).then(buf => {
        files[name] = buf;
        SFX[name] = t => { const s = ctx.createBufferSource(); s.buffer = buf; s.connect(sfxGain); s.start(t); };
      });
    } };
})();
