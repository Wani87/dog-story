// 音效，以及整個遊戲聲音的總開關、音量、解鎖與暫停。全部用 Web Audio API 即時合成，不需要任何外部音檔。背景音樂的曲子在 js/audioManager.js。
// 之後想換成真正的音檔：改 Sound.play 內對應名稱的實作，或呼叫 Sound.loadFile(name, url)。
const Sound = (() => {
  const KEY = 'seasonal_dog_story_audio_v1';
  let ctx = null, master = null, sfxGain = null, bgmGain = null;
  let prefs = { music: true, sfx: true, musicVol: 100, sfxVol: 100 };      // 音量 1～100，100 是原本的大小；關閉時保留上次的音量
  try { Object.assign(prefs, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) {}
  ['musicVol', 'sfxVol'].forEach(k => { const v = Math.round(+prefs[k]); prefs[k] = v >= 1 && v <= 100 ? v : 100; });      // 舊設定沒有音量，壞掉的值也用預設
  const loud = v => (v / 100) ** 2;      // 耳朵對小聲比較敏感，用平方拉桿才會均勻
  const bgmLevel = () => (prefs.music ? 0.16 * loud(prefs.musicVol) : 0), sfxLevel = () => (prefs.sfx ? 0.55 * loud(prefs.sfxVol) : 0);
  const last = {};               // 每種音效的節流
  const files = {};              // 外部音檔 buffer（選用）
  const builtFns = [];           // 聲音建好（或重建）時通知背景音樂
  const MAX_SAME = 3, MAX_ALL = 8;      // 同時發聲上限：同一種音效、全部音效
  let voices = [], voice = null;        // 正在響的音效；voice 是正在排程的那一個

  function savePrefs() { try { localStorage.setItem(KEY, JSON.stringify(prefs)); } catch (e) {} }

  // 瀏覽器規定要使用者操作之後才能發聲：第一次點擊/按鍵時建立
  function build() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const old = ctx; ctx = new AC();
    if (old) { old.onstatechange = null; try { const p = old.close(); if (p) p.catch(() => {}); } catch (e) { /* 已經關了 */ } }
    // 音效、音樂 → 壓縮器（只壓太大聲的部分）→ 主音量。壓縮器會自動把整體放大約 3.3 dB，主音量乘 0.684 抵銷，平常的音量不變
    master = ctx.createGain(); master.gain.value = 0.9 * 0.684; master.connect(ctx.destination);
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -6; comp.knee.value = 0; comp.ratio.value = 12; comp.attack.value = 0.003; comp.release.value = 0.2; comp.connect(master);
    sfxGain = ctx.createGain(); sfxGain.gain.value = sfxLevel(); sfxGain.connect(comp);
    bgmGain = ctx.createGain(); bgmGain.gain.value = bgmLevel(); bgmGain.connect(comp);
    voices = []; voice = null; clockAt = -1; frozen = 0; downSince = 0;
    ctx.onstatechange = () => { if (document.hidden) rest(); else if (ctx.state !== 'running') wake(); };
    builtFns.forEach(f => f());
    if (document.hidden) rest();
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
    if (!ctx || document.hidden || ctx.state === 'running' || ctx.state === 'closed') return;
    if (!downSince) downSince = performance.now();
    try { const p = ctx.resume(); if (p) p.catch(() => {}); } catch (e) { /* 還在被占用，稍後再試 */ }
  }
  // 切出分頁或鎖屏時暫停，時鐘一起停，回來從原處接著播
  function rest() {
    downSince = 0;
    if (!ctx || ctx.state !== 'running') return;
    try { const p = ctx.suspend(); if (p) p.catch(() => {}); } catch (e) { /* 已經停了 */ }
  }
  function watch() {
    if (!ctx || document.hidden) { clockAt = -1; frozen = 0; return; }
    if (ctx.state !== 'running') { wake(); clockAt = -1; frozen = 0; return; }
    downSince = 0;
    frozen = ctx.currentTime === clockAt ? frozen + 1 : 0; clockAt = ctx.currentTime;
    if (frozen >= 3) build();                     // 顯示播放中，時鐘卻停了 3 秒：重建
  }
  setInterval(watch, 1000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) rest(); else wake(); });
  ['focus', 'pageshow'].forEach(ev => window.addEventListener(ev, wake));
  try { navigator.mediaDevices.addEventListener('devicechange', () => setTimeout(wake, 300)); } catch (e) { /* 不支援就靠每秒檢查 */ }

  // ---------- 同時發聲上限 ----------
  // 滿了就讓最早的那個快速淡掉，讓新的先響：玩家剛做的動作一定聽得到
  function openVoice(name) {
    const now = ctx.currentTime;
    voices = voices.filter(v => v.end > now);
    const same = voices.filter(v => v.name === name);
    const old = same.length >= MAX_SAME ? same[0] : voices.length >= MAX_ALL ? voices[0] : null;
    if (old) { old.out.gain.setTargetAtTime(0, now, 0.01); voices.splice(voices.indexOf(old), 1); }
    const w = WOBBLE[name] || 0;
    voice = { name, out: ctx.createGain(), end: now, pitch: 1 + (Math.random() * 2 - 1) * w }; voice.out.connect(sfxGain); voices.push(voice);
  }
  const sfxOut = end => { if (!voice) return sfxGain; voice.end = Math.max(voice.end, end); return voice.out; };

  // 每次觸發的音高隨機偏移，連續響才不會像機關槍。有旋律的（過關、早晚、愛心…）不偏，免得走音；pick 是越採越高的音階，只偏一點
  const WOBBLE = { bark: 0.06, splash: 0.07, cast: 0.06, plant: 0.06, dig: 0.07, bug: 0.06, rustle: 0.07, anvil: 0.05, bite: 0.05, pick: 0.015 };
  const pitch = () => (voice ? voice.pitch : 1);

  // ---------- 基本音源 ----------
  function tone(freq, t0, dur, { type = 'sine', vol = 0.3, slideTo = null, attack = 0.005 } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain(), k = pitch(); freq *= k; if (slideTo) slideTo *= k;
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(sfxOut(t0 + dur));
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function noise(t0, dur, { vol = 0.25, freq = 1200, q = 1, type = 'bandpass', slideTo = null } = {}) {
    const k = pitch(); freq *= k; if (slideTo) slideTo *= k;
    const n = Math.floor(ctx.sampleRate * dur), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t0); f.Q.value = q;
    if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(sfxOut(t0 + dur));
    src.start(t0);
  }
  const N = { C4: 261.6, D4: 293.7, E4: 329.6, G4: 392, A4: 440, C5: 523.3, D5: 587.3, E5: 659.3, G5: 784, A5: 880, C6: 1046.5 };
  const arp = (notes, t, gap, opt) => notes.forEach((f, i) => tone(f, t + i * gap, 0.22, opt));

  // ---------- 音效庫 ----------
  const SFX = {
    cedarBell: t => {
      for (const offset of [0,.18]) {
        const f=offset?1046.5:784;
        [1,2.01,3.17].forEach((ratio,i)=>tone(f*ratio,t+offset,1.55-i*.32,{vol:.115/(1+i*2)}));
      }
      noise(t,.65,{vol:.034,freq:2400,slideTo:1200});
    },
    lotusDrop: t => {
      [.0,.19,.43].forEach((off,i)=>{
        const f=[440,659.3,880][i];
        tone(f,t+off,.13,{vol:.11,slideTo:f*1.88});
        tone(f*1.88,t+off+.09,.85,{vol:.045});
      });
      noise(t,.68,{vol:.035,freq:700,slideTo:2300});
    },
    click:   t => tone(660, t, 0.07, { type: 'triangle', vol: 0.18, slideTo: 880 }),
    coin:    t => { tone(988, t, 0.09, { type: 'square', vol: 0.12 }); tone(1319, t + 0.08, 0.25, { type: 'square', vol: 0.12 }); },
    splash:  t => { noise(t, 0.35, { freq: 900, slideTo: 3000, q: 0.8, vol: 0.3 }); tone(420, t, 0.18, { vol: 0.1, slideTo: 180 }); },
    cast:    t => { noise(t, 0.18, { freq: 4000, slideTo: 800, vol: 0.18, type: 'highpass' }); SFX.splash(t + 0.25); },
    bite:    t => { tone(880, t, 0.1, { type: 'square', vol: 0.15 }); tone(1100, t + 0.1, 0.18, { type: 'square', vol: 0.15 }); },
    bark:(t,id)=>{
      const v=typeof Meadow==='undefined'?{pitch:520,gap:.16,fall:.5,type:'sawtooth'}:Meadow.voice(id);
      [0,v.gap].forEach((dt,i)=>{const f=v.pitch*(i?.91:1);tone(f,t+dt,.12,{type:v.type,vol:.16,slideTo:f*v.fall});noise(t+dt,.075,{freq:f*3,vol:.10})});
    },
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
  const THROTTLE = { cedarBell:1200, lotusDrop:1200, click: 40, heart: 120, splash: 150, plant: 120, dig: 120, bug: 150, sparkle: 120, pick: 45 };

  function play(name, arg) {
    if (!prefs.sfx) return;
    const c = ensure(); if (!c || c.state !== 'running' || !SFX[name]) return;
    const now = performance.now();
    if (last[name] && now - last[name] < (THROTTLE[name] || 60)) return;
    last[name] = now;
    try { openVoice(name); SFX[name](c.currentTime + 0.01, arg); } catch (e) { console.warn('sfx', name, e); } finally { voice = null; }
  }

  // ---------- 開關與音量 ----------
  function setMusic(on) {
    prefs.music = on; savePrefs();
    if (ctx) bgmGain.gain.setTargetAtTime(bgmLevel(), ctx.currentTime, 0.1);
  }
  function setSfx(on) {
    prefs.sfx = on; savePrefs();
    if (ctx) sfxGain.gain.setTargetAtTime(sfxLevel(), ctx.currentTime, 0.05);
  }

  // 拉桿：0 等於關閉，並記得上一次的音量，再打開時還原
  const toVol = v => Math.max(0, Math.min(100, Math.round(+v) || 0));
  function setMusicVol(v) { v = toVol(v); if (v) prefs.musicVol = v; setMusic(v > 0); }
  function setSfxVol(v) { v = toVol(v); if (v) prefs.sfxVol = v; setSfx(v > 0); }

  // 第一次使用者操作後啟動音訊
  ['pointerdown', 'pointerup', 'touchstart', 'touchend', 'click', 'keydown'].forEach(ev => window.addEventListener(ev, () => ensure(true), { passive: true, capture: true }));      // iPhone 只認放開手指的那一下

  // 讀取並解碼外部音檔；只用來解碼，玩家還沒點擊也能先載。讀不到會丟出錯誤，由呼叫的人改用合成
  async function decode(url) {
    const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status);
    const OC = window.OfflineAudioContext || window.webkitOfflineAudioContext, data = await r.arrayBuffer();
    return new Promise((ok, no) => { const p = new OC(1, 1, 44100).decodeAudioData(data, ok, no); if (p) p.catch(no); });
  }

  return { play, decode, onBuild(f) { builtFns.push(f); if (ctx) f(); }, setMusic, setSfx, setMusicVol, setSfxVol, ensure,
    get prefs() { return prefs; },
    get ctx() { return ctx; }, get bgmOut() { return bgmGain; },
    // 選用：載入外部音檔取代合成音效。成功回傳 true；檔案不存在、格式不對時回傳 false 並沿用合成音，不會丟出錯誤
    async loadFile(name, url) {
      try {
        const buf = await decode(url);
        files[name] = buf;
        SFX[name] = t => { const s = ctx.createBufferSource(), k = pitch(); s.buffer = buf; s.playbackRate.value = k; s.connect(sfxOut(t + buf.duration / k)); s.start(t); };
        return true;
      } catch (e) { console.warn('音檔載入失敗，改用合成音效：', name, url, e && e.message); return false; }
    } };
})();
