// 背景音樂：五首曲子都用 Web Audio API 即時合成。聲音的總開關、音量、解鎖與切出分頁暫停在 js/audio.js，這裡只管播哪一首。
// 換成真正的音檔：把 mp3 放進 assets/audio/bgm/，再把曲目代號加進下面的 FILES，例如 ['farm', 'night']。讀不到就自動播合成版。
// 直接雙擊開啟的 html 讀不到音檔（瀏覽器的限制），一定是合成版。每首建議 90 秒以內，解碼後很占記憶體。
const Bgm = (() => {
  const DIR = 'assets/audio/bgm/', FILES = [];
  const FADE = 0.8, AHEAD = 0.6;      // 換曲淡出淡入的秒數；提前排好幾秒的音符
  const LEVEL = 0.65;                 // 合成曲的整體大小，不要蓋過音效

  // melody：一格是一個八分音符，- 是延長，. 是休止，| 分小節。chords 一小節一個。
  // arp、bass：一小節裡每格彈和弦的第幾個音（0 根音、1 三音、2 五音、3 高八度），. 不彈。
  // breathe：每隔一輪，前半段只留伴奏，聽久比較不膩。cut：低通濾波器的頻率，越低越柔。
  const TRACKS = {
    title: { name: '四季的約定', beats: 3, bpm: 120, cut: 2600, wave: 'sine', shine: 0.18, ring: 0.5, vol: 0.4, arp: '. . 1 . 2 .', bass: '0 . . . . .',
      chords: 'C Am F G C Em F G Am Em F C Dm G C C',
      melody: 'E5 - - - D5 C5 | C5 - - - A4 - | A4 - C5 - F5 - | E5 - D5 - - - | E5 - - - G5 - | G5 - - - E5 - | A5 - G5 - F5 - | D5 - - - - - | C5 - - - E5 - | B4 - - - G4 - | A4 - C5 - A4 - | G4 - - - - - | F5 - E5 - D5 - | B4 - D5 - G4 - | C5 - - - - - | . . . . . .' },
    farm: { name: '牧場的早晨', beats: 4, bpm: 92, cut: 2200, wave: 'triangle', ring: 0.45, vol: 0.4, breathe: true, arp: '0 . 1 . 2 . 1 .', bass: '0 . . . 2 . . .',
      chords: 'C C F G C Am F G F G Em Am F G C C',
      melody: 'G4 - C5 - E5 - D5 C5 | D5 - E5 - G4 - - - | A4 - C5 - F5 - E5 C5 | D5 - - - . . G4 - | G4 - C5 - E5 - G5 - | E5 - D5 C5 A4 - - - | A4 - C5 - D5 - C5 A4 | G4 - B4 - D5 - - - | F5 - - E5 C5 - A4 - | G5 - - F5 D5 - B4 - | E5 - - D5 B4 - G4 - | A4 - C5 - E5 - - - | F5 - E5 - C5 - A4 - | B4 - D5 - G5 - F5 D5 | C5 - - - G4 - - - | C5 - - - . . . .' },
    village: { name: '燈籠市集', beats: 4, bpm: 112, cut: 2400, wave: 'triangle', shine: 0.1, ring: 0.28, vol: 0.38, breathe: true, arp: '. . 1 2 . . 1 2', bass: '0 . . . 2 . . .',
      chords: 'F Bb C F F Dm Gm C Bb C Am Dm Gm C F F',
      melody: 'C5 . A4 C5 F5 - C5 - | D5 . D5 F5 D5 - Bb4 - | C5 . C5 D5 E5 - G4 - | F5 - C5 - A4 - - - | C5 . A4 C5 F5 - A5 - | F5 . E5 F5 D5 - A4 - | Bb4 . D5 G5 F5 - D5 - | E5 - D5 - C5 - - - | D5 - D5 F5 - D5 Bb4 - | C5 - C5 E5 - C5 G4 - | C5 - A4 C5 E5 - C5 - | D5 - F5 - A5 - - - | G5 - F5 D5 Bb4 - D5 - | C5 - E5 - G5 - E5 C5 | F5 - - - C5 - A4 - | F4 - - - . . . .' },
    forest: { name: '林間小徑', beats: 4, bpm: 98, cut: 1900, wave: 'triangle', ring: 0.35, vol: 0.42, breathe: true, arp: '0 . 2 3 . 2 1 .', bass: '0 . . 0 . . 2 .',
      chords: 'Dm G Dm C Dm G Am Dm F C G Dm F C Am Dm',
      melody: 'D5 - - A4 D5 - E5 - | D5 - B4 - G4 - - - | F5 - - E5 D5 - A4 - | C5 - D5 - E5 - - - | D5 - - A4 D5 - F5 - | G5 - F5 D5 B4 - D5 - | E5 - C5 - A4 - C5 - | D5 - - - . . . . | A4 - C5 - F5 - - - | E5 - D5 C5 G4 - - - | B4 - D5 - G5 - F5 - | D5 - - - A4 - - - | F5 - E5 - C5 - A4 - | G4 - C5 - E5 - D5 - | C5 - A4 - E4 - G4 - | D5 - - - . . . .' },
    night: { name: '月光水面', beats: 4, bpm: 64, cut: 1300, wave: 'sine', shine: 0.08, ring: 0.9, vol: 0.4, pad: 0.05, breathe: true, arp: '0 . 1 . 2 . 3 .', bass: '0 . . . . . . .',
      chords: 'Am F C G Am F G C F G Em Am Dm G C C',
      melody: 'E5 - - - C5 - - - | A4 - - - C5 - - - | G4 - - - E5 - D5 - | D5 - - - - - . . | C5 - - - E5 - - - | F5 - - - C5 - - - | D5 - - - B4 - G4 - | G4 - - - - - . . | A4 - C5 - F5 - - - | G5 - - - D5 - - - | E5 - - - B4 - - - | C5 - - - A4 - - - | F5 - E5 - D5 - - - | B4 - - - D5 - - - | C5 - - - G4 - - - | . . . . . . . .' }
  };

  // ---------- 把樂譜整理成好查的樣子 ----------
  const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, hz = m => 440 * 2 ** ((m - 69) / 12);
  const pc = s => PC[s[0]] + (s[1] === 'b' ? -1 : s[1] === '#' ? 1 : 0), cells = s => s.trim().split(/\s+/);
  for (const t of Object.values(TRACKS)) {
    const c = t.melody.split('|').flatMap(cells); t.bar = t.beats * 2; t.len = c.length;
    t.notes = c.map((x, i) => { if (x === '.' || x === '-') return null; let n = 1; while (c[i + n] === '-') n++; return [hz(pc(x) + 12 * (+x.slice(-1) + 1)), n]; });
    t.chord = cells(t.chords).map(x => { const r = 48 + pc(x) + (pc(x) < 5 ? 12 : 0); return [r, r + (x.endsWith('m') ? 3 : 4), r + 7, r + 12]; });
    t.arpAt = cells(t.arp); t.bassAt = cells(t.bass);
  }

  // ---------- 合成 ----------
  // 柔和起音，像音樂盒一樣慢慢變小，最後再放掉。ring 是餘音長短
  function note(out, freq, at, dur, vol, { wave = 'sine', attack = 0.015, ring = 0.4, shine = 0 } = {}) {
    const c = out.context, g = c.createGain(), end = at + dur, off = end + 0.6; vol *= LEVEL;
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vol, at + attack); g.gain.setTargetAtTime(vol * 0.25, at + attack, ring); g.gain.setTargetAtTime(0, end, 0.1); g.connect(out);
    const osc = (type, f, to) => { const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.connect(to); o.start(at); o.stop(off); };
    osc(wave, freq, g);
    if (shine) { const s = c.createGain(); s.gain.value = shine; s.connect(g); osc('sine', freq * 2, s); }
  }
  function playStep(t, out, step, at) {
    const e = 30 / t.bpm, i = step % t.len, k = i % t.bar, bar = Math.floor(i / t.bar), chord = t.chord[bar], m = t.notes[i];
    const quiet = t.breathe && Math.floor(step / t.len) % 2 === 1 && bar < 8;
    if (m && !quiet) note(out, m[0], at, m[1] * e * 0.95, t.vol, { wave: t.wave, ring: t.ring * 1.6, shine: t.shine });
    if (t.arpAt[k] !== '.') note(out, hz(chord[t.arpAt[k]]), at, e * 1.6, 0.15, { wave: 'triangle', ring: t.ring });
    if (t.bassAt[k] !== '.') note(out, hz(chord[t.bassAt[k]] - 12), at, e * (t.bar / 2) * 0.9, 0.3, { attack: 0.03, ring: 0.8 });
    if (t.pad && k === 0) chord.slice(0, 3).forEach(n => note(out, hz(n), at, e * t.bar * 0.9, t.pad, { wave: 'triangle', attack: 0.6, ring: 3 }));
  }
  function lowpass(c, t, to) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = t.cut; f.Q.value = 0.3; f.connect(to); return f; }

  // ---------- 播放與換曲 ----------
  // 一個 deck 是一首正在響的曲子；換曲時舊的還會繼續彈 0.8 秒，和新的交疊
  let decks = [], want = 'title';
  const current = () => decks.find(d => d.until === Infinity);
  function fade(d, to) { const p = d.bus.gain, now = Sound.ctx.currentTime, v = p.value; p.cancelScheduledValues(now); p.setValueAtTime(v, now); p.linearRampToValueAtTime(to, now + FADE); d.until = to ? Infinity : now + FADE; }
  function open(id, buf, step = 0) {
    const c = Sound.ctx, cur = current(); if (cur && cur.id === id) return;      // 同一首不重播
    if (cur) fade(cur, 0);
    let d = decks.find(x => x.id === id);      // 剛淡出又換回來：直接接回去
    if (!d) {
      d = { id, t: TRACKS[id], bus: c.createGain(), step, first: step, next: 0 }; d.bus.gain.value = 0; d.bus.connect(Sound.bgmOut);
      if (buf) { d.src = c.createBufferSource(); d.src.buffer = buf; d.src.loop = true; d.src.connect(d.bus); d.src.start(); } else d.out = lowpass(c, d.t, d.bus);
      decks.push(d);
    }
    fade(d, 1); tick();
  }
  function fill(d, now) {
    const e = 30 / d.t.bpm;
    if (!Sound.prefs.music) { d.next = now + 0.1; return; }      // 音樂關閉時不排音符，打開後從原處接著彈
    if (d.step === d.first && d.next < now) d.next = now + 0.05;
    while (d.next < now) { d.next += e; d.step++; }      // 遊戲卡住太久：跳過漏掉的音，拍子不亂
    while (d.next < Math.min(now + AHEAD, d.until)) { playStep(d.t, d.out, d.step, d.next); d.step++; d.next += e; }
  }
  function tick() {
    const c = Sound.ctx; if (!c || c.state !== 'running') return; const now = c.currentTime;
    decks = decks.filter(d => { if (d.until > now) return true; if (d.src) d.src.stop(); d.bus.disconnect(); return false; });
    decks.forEach(d => { if (!d.src) fill(d, now); });
  }

  // ---------- 外部音檔（選用） ----------
  const bad = new Set(), cache = new Map();      // 讀不到的不再重試；解碼後的音檔只留最近兩首
  async function load(id) {
    if (cache.has(id)) return cache.get(id);
    try { const buf = await Sound.decode(DIR + id + '.mp3'); cache.set(id, buf); if (cache.size > 2) cache.delete(cache.keys().next().value); return buf; }
    catch (e) { bad.add(id); console.warn('背景音樂讀不到，改用合成版：', id, e && e.message); return null; }
  }
  async function go(step = 0) {
    const id = want, c = Sound.ctx; if (!c) return;      // 還沒解鎖：等 Sound 建好再播
    const cur = current(); if (cur && cur.id === id) return;
    if (!FILES.includes(id) || bad.has(id)) { open(id, null, step); return; }
    const buf = await Promise.race([load(id), new Promise(r => setTimeout(r, 1500, null))]);      // 舊曲繼續播，最多等 1.5 秒；下載太慢這次先播合成版
    if (want === id && Sound.ctx === c) open(id, buf, step);
  }
  function play(id) { if (!TRACKS[id]) id = 'farm'; if (id === want) return; want = id; go(); }

  setInterval(tick, 150);
  Sound.onBuild(() => { const d = current(); decks = []; go(d && d.id === want ? d.step : 0); });      // 聲音被系統中斷而重建時，接著原來的地方彈

  return { play, TRACKS, FILES,
    get now() { const d = current(); return d ? { id: d.id, file: !!d.src, step: d.step } : null; },
    get want() { return want; }, get levels() { return decks.map(d => [d.id, d.bus.gain.value]); },
    // 測試用：不出聲，直接算出一段音樂
    render(id, sec) { const c = new OfflineAudioContext(1, 44100 * sec, 44100), t = TRACKS[id], out = lowpass(c, t, c.destination), e = 30 / t.bpm; for (let i = 0; i * e < sec; i++) playStep(t, out, i, i * e); return c.startRendering(); } };
})();
