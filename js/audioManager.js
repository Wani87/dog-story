// 原創樂曲按需載入。載入失敗時依場景選用合成配樂。
const Bgm = (() => {
  const names={"title":"故事從這裡開始","spring1":"花籬初晴","spring2":"小徑上的露珠","spring3":"蒲公英的約定","summer1":"追風的草帽","summer2":"樹蔭下的午睡","summer3":"汽水與浪花","autumn1":"金色收穫","autumn2":"落葉郵差","autumn3":"晚霞裡的麥田","winter1":"初雪的腳印","winter2":"窗邊的燈","winter3":"雪夜星光"};
  Object.assign(names,{"forest":"樹葉間的小秘密","fishing":"溪水慢慢流","village":"街角的小市集","home":"回家的燈光","park":"追著風跑","album":"我們一起走過的日子","contest":"向著冠軍前進","sleep":"晚安，我的小夥伴"});
  const fallback={forest:'forest',fishing:'night',village:'village',home:'night',park:'farm',album:'night',contest:'village',sleep:'night'};
  const FILES=Object.keys(names);
  const seasons=['spring','summer','autumn','winter'];
  const FADE=.85, AHEAD=.6;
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

  // 每季獨立洗牌。換場景再回來也避開本季最近兩首。
  const recent=new Map(), cache=new Map(),pending=new Map();
  let decks=[],want='title',zone='title',request=null,introDone=null,enabled=false;
  const current=()=>decks.find(d=>d.until===Infinity);
  // 全部曲目共用一條音樂匯流排，環境音和犬聲不經過這些濾波器。
  let mixer,mood;
  function buildMixer(c){
    const tone=c.createBiquadFilter(),cut=c.createBiquadFilter(),volume=c.createGain();
    tone.type='highshelf';tone.frequency.value=2800;
    cut.type='lowpass';cut.Q.value=-3;
    tone.connect(cut);cut.connect(volume);volume.connect(Sound.bgmOut);
    const delay=c.createDelay(.3),wet=c.createGain();
    delay.delayTime.value=.19;wet.gain.value=0;
    cut.connect(delay);delay.connect(wet);wet.connect(volume);
    const bed=c.createGain();bed.connect(tone);
    mixer={tone,cut,volume,wet,bed};mood=null;phrase=null;nextPet=0;
  }
  function updateMix(id){
    if(!Game.s||!mixer)return;
    const h=Game.s.hour,neutral=['title','album','contest'].includes(id);
    const phase=neutral?'':id==='sleep'||Game.isNight()?'夜晚':h<9?'清晨':h<16?'白天':'黃昏';
    const inside=id==='home'||id==='sleep';
    const weather=neutral||inside?'':Meadow.weather(Game.s);
    if(mood?.id===id&&mood.phase===phase&&mood.weather===weather)return;
    let [gain,cutoff,high]=({
      清晨:[.86,11500,-1.5],白天:[1,18000,0],黃昏:[.88,9500,-2.5],夜晚:[.76,7500,-3]
    })[phase]||[1,20000,0];
    let echo=0;
    if(inside){high-=2;cutoff*=.84}
    if(id==='forest'||id==='fishing')gain*=.88;
    if(weather==='雨'){gain*=.96;cutoff*=.85;high-=1}
    if(weather==='多雲'){gain*=.95;high-=1}
    if(weather==='雪'){gain*=.91;high+=1;echo=.085}
    const {tone,cut,volume,wet}=mixer;
    for(const [param,value] of [[tone.gain,high],[cut.frequency,cutoff],[volume.gain,gain],[wet.gain,echo]]){
      if(!mood)param.value=value;
      else param.setTargetAtTime(value,Sound.ctx.currentTime,.72);
    }
    mood={id,phase,weather,gain,cutoff,high,echo};
    if(current())showTrack(current());
  }
  // 八種生活個性。休止符用 0，速度與音程一起描述動作。
  const signatures={
    小饞嘴:[.15,64,64,0,67,62],愛睏鬼:[.32,69,67,0,62],
    小守衛:[.21,60,67,0,67,64],拔河高手:[.16,62,69,62,0,69],
    探險家:[.17,64,67,69,0,74],慢熟派:[.28,62,0,64,67],
    開心果:[.14,67,72,76,72,79],小跟班:[.24,69,67,64,67]
  };
  const endings={
    welcome:[67,72,76],trust:[72,76,79,0,76,72],champion:[67,72,0,76,79,84],
    legend:[69,72,76,0,81,79,76],fish:[62,69,74,76,0,81,74]
  };
  let phrase=null,nextPet=0;
  function stopPhrase(){
    if(!phrase)return;
    phrase.out.disconnect();phrase=null;
    const p=mixer.bed.gain,t=Sound.ctx.currentTime;
    p.cancelScheduledValues(t);p.setTargetAtTime(1,t,.08);
  }
  function cue(event,id){
    const c=Sound.ctx,pet=event==='pet';
    if(!mixer||!Sound.prefs.music||c?.state!=='running'||!Game.s)return false;
    const now=c.currentTime,d=id&&Dogs.owned(Game.s,id);
    if(pet&&(!d||now<nextPet||phrase&&phrase.end>now))return false;
    if(!pet&&!Object.hasOwn(endings,event))return false;
    const name=d?DogLife.habit(d).name:'';
    const [pace,...theme]=signatures[name]||[.2];
    const beat=pet?pace:event==='champion' ? .16:.22;
    const notes=pet?theme.concat(d.trust>=80?[0,72]:[]):
      theme.length?[...theme.slice(0,3),0,...endings[event]]:endings[event];
    if(pet)nextPet=now+8;
    // 重要事件可接替摸摸小節。短旋律也通過天氣濾波與音樂音量。
    if(phrase){
      const old=phrase.out;
      old.gain.setTargetAtTime(0,now,.025);
      setTimeout(()=>old.disconnect(),180);
    }
    const out=c.createGain(),start=now+(pet ? .26:.1),end=start+beat*notes.length+.45;
    out.connect(mixer.tone);
    phrase={event,name,end,out};
    const level=mixer.bed.gain;
    level.cancelScheduledValues(now);level.setTargetAtTime(pet ? .13:.08,now,.045);
    level.setTargetAtTime(1,end-.08,.22);
    notes.forEach((pitch,i)=>{
      if(!pitch)return;
      const last=i===notes.length-1;
      note(out,hz(pitch),start+i*beat,last ? .55:beat*.94,pet ? .29:.35,
        {shine:pet ? .08:.16,ring:last ? .32:.15,attack:.022});
      if(last&&!pet)note(out,hz(pitch-12),start+i*beat,.68,.17);
    });
    return true;
  }
  Sound.onMusicOff(stopPhrase);
  // 手選只在本次遊戲有效。保留目前場景，隨時可恢復自動配樂。
  let selected='';
  function selectTrack(key){
    if(key&&!FILES.includes(key))return;
    selected=key;
    if(want==='title'&&introDone)finishTitle();
    else play(want);
    document.dispatchEvent(new Event('music-selection'));
  }
  function choices(group){
    if(selected)return [selected];
    if(names[group])return [group];
    const last=recent.get(group)||[];
    const options=FILES.filter(k=>k.startsWith(group)&&!last.includes(k));
    for(let i=options.length-1;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [options[i],options[j]]=[options[j],options[i]];
    }
    // 僅在其餘曲目都失敗時，才回頭播放最近聽過的曲子。
    return options.concat([...last].reverse());
  }
  async function prepare(token){
    for(const key of choices(zone)){
      const buf=await load(key);
      if(request!==token)return;
      if(buf){token.key=key;token.buf=buf;break}
    }
    if(selected&&!token.buf){
      const failed=selected;
      selectTrack('');
      UI.toast('無法播放「'+names[failed]+'」，已恢復自動配樂');
      return;
    }
    token.done=true;tick();
  }
  function load(key){
    if(cache.has(key))return Promise.resolve(cache.get(key));
    if(pending.has(key))return pending.get(key);
    const bank=window.FarmMusic??={};
    const task=new Promise((ok,no)=>{
      if(bank[key])return ok(bank[key]);
      const tag=document.createElement('script');
      const timer=setTimeout(()=>finish(false),12000);
      function finish(success){
        clearTimeout(timer);tag.onload=tag.onerror=null;tag.remove();
        if(success&&bank[key])ok(bank[key]);else no(Error('音樂載入失敗'));
      }
      tag.src='js/music/'+key+'.js';
      tag.onload=()=>finish(true);tag.onerror=()=>finish(false);document.head.append(tag);
    }).then(raw=>{
      const bytes=Uint8Array.from(atob(raw),ch=>ch.charCodeAt(0));
      const OC=window.OfflineAudioContext||window.webkitOfflineAudioContext;
      const decoder=new OC(2,1,32000);
      return new Promise((ok,no)=>decoder.decodeAudioData(bytes.buffer,ok,no));
    }).then(buf=>{
      if(buf.duration<5)throw Error('音樂長度異常');
      cache.set(key,buf);
      if(cache.size>2)cache.delete(cache.keys().next().value);
      return buf;
    }).catch(e=>{delete bank[key];console.warn('配樂載入失敗',key,e.message);return null})
      .finally(()=>pending.delete(key));
    pending.set(key,task);return task;
  }
  function fade(d,to,seconds,delay=0){
    const p=d.bus.gain,now=Sound.ctx.currentTime,v=p.value;
    p.cancelScheduledValues(now);p.setValueAtTime(v,now);
    if(delay)p.setValueAtTime(v,now+delay);
    p.linearRampToValueAtTime(to,now+delay+seconds);
    d.until=to?Infinity:now+seconds;
  }
  function open(key,buf){
    const c=Sound.ctx,old=current(),now=c.currentTime;
    const fadeTime=old?Math.min(FADE,Math.max(.1,old.end-now)):.35;
    // 未對齊調性與拍點的兩首曲子分開淡出、淡入。快速連切也要等更早的尾音。
    if(old)fade(old,0,fadeTime);
    const waitForTail=except=>decks.reduce((wait,d)=>d===except?wait:Math.max(wait,d.until-now),0);
    // 場景在淡出結束前又切回來時，從原來的拍子接續。
    const previous=decks.find(d=>d!==old&&d.until>now&&d.group===zone&&
      (!buf?!d.src:d.src&&d.key===key&&d.end-now>FADE));
    if(previous){
      fade(previous,1,.42,waitForTail(previous));
      showTrack(previous);
      return;
    }
    const delay=waitForTail(null),start=now+delay;
    const d={id:want,key,group:zone,t:TRACKS[fallback[want]||want],bus:c.createGain(),step:0,first:0,next:start,end:Infinity};
    d.bus.gain.value=0;d.bus.connect(mixer.bed);
    if(buf){
      d.src=c.createBufferSource();d.src.buffer=buf;d.src.connect(d.bus);d.src.start(start);
      d.end=start+buf.duration;
      if(!selected&&want==='farm')recent.set(zone,[key,...(recent.get(zone)||[]).filter(k=>k!==key)].slice(0,2));
    }else{
      d.out=lowpass(c,d.t,d.bus);
      if(want==='title')d.end=start+12;
      if(want==='farm'||fallback[want])d.end=start+24;
    }
    decks.push(d);fade(d,1,.42,delay);
    showTrack(d);
  }
  function showTrack(d){
    const label=document.getElementById('music-now');
    const detail=[mood?.phase,mood?.weather].filter(Boolean).join(" · ");
    if(label)label.textContent='正在播放 · '+(d.src?names[d.key]:({farm:'莊園',forest:'森林',village:'村莊',night:'夜晚',title:'序曲'})[fallback[d.id]||d.id])+(detail?' ｜ '+detail:'');
  }
  function fill(d, now) {
    const e = 30 / d.t.bpm;
    if (!Sound.prefs.music) { d.next = now + 0.1; return; }      // 音樂關閉時不排音符，打開後從原處接著彈
    if (d.step === d.first && d.next < now) d.next = now + 0.05;
    while (d.next < now) { d.next += e; d.step++; }      // 遊戲卡住太久：跳過漏掉的音，拍子不亂
    while (d.next < Math.min(now + AHEAD, d.until)) { playStep(d.t, d.out, d.step, d.next); d.step++; d.next += e; }
  }
  function tick(){
    const c=Sound.ctx;if(!c||c.state!=='running')return;
    const now=c.currentTime;
    if(phrase&&now>phrase.end+.85)stopPhrase();
    decks=decks.filter(d=>{
      if(d.until>now)return true;
      if(d.src){d.src.stop();d.src.disconnect()}
      d.bus.disconnect();return false;
    });
    if(!Sound.prefs.music){
      const label=document.getElementById('music-now');
      if(label&&label.textContent!=='音樂已關閉')label.textContent='音樂已關閉';
      if(enabled){
        enabled=false;request=null;mood=null;
        decks.forEach(d=>fade(d,0,.15));
        if(want==='title')finishTitle();
      }
      return;
    }
    if(document.getElementById('start-overlay')?.classList.contains('hidden')===false)return;
    enabled=true;
    const cur=current();
    if(!selected&&cur?.group===zone&&want==='title'&&now>=cur.end-FADE){finishTitle();return}
    const change=!cur||cur.group!==zone;
    if(change||request||now>=cur.end-6){
      if(!selected&&want==='night'){if(change)open(want,null)}
      else{
        if(!request){
          request={key:want,at:now};
          prepare(request);
        }
        if(change||request.backup||now>=cur.end-FADE){
          if(request.done){
            const {buf,key,backup}=request;request=null;
            if(buf||!backup)open(key,buf);
          }else if(!request.backup&&((change&&now-request.at>1.5)||(cur&&now>=cur.end-.2))){
            request.backup=true;
            open(want,null);
          }
        }
      }
    }
    updateMix(selected?want:current()?.id||want);
    decks.forEach(d=>{if(!d.src)fill(d,now)});
  }
  function finishTitle(){
    const cb=introDone;introDone=null;
    if(cb)cb();else play('farm');
  }
  function startTitle(done){
    introDone=done;
    if(!Sound.prefs.music){finishTitle();return}
    play('title');
  }
  function play(id){
    if(!TRACKS[id]&&!fallback[id])id='farm';
    const group=selected?'pick:'+selected:id==='farm'?seasons[Game.seasonIndex()]:id;
    if(group===zone){want=id;return}
    if(id!=='title')introDone=null;
    const returning=id==='farm'&&['park','album','home'].includes(want);
    want=id;zone=group;request=null;
    if(returning&&Sound.prefs.music&&Sound.ctx?.state==='running'&&current()?.group!==zone){
      const now=Sound.ctx.currentTime;
      const back=decks.find(d=>d.group===zone&&d.src&&d.until>now&&d.end-now>FADE);
      if(back)open(back.key,back.src.buffer);
    }
    tick();
  }
  setInterval(tick,150);
  Sound.onBuild(()=>{buildMixer(Sound.ctx);decks=[];request=null;tick()});
  return {play,startTitle,TRACKS,FILES,cue,selectTrack,names,get selected(){return selected},
    get melody(){return phrase&&{event:phrase.event,name:phrase.name,level:mixer.bed.gain.value}},
    get mix(){return mood&&{...mood,actual:mixer.volume.gain.value}},
    get now(){const d=current();return d?{id:d.id,key:d.key,file:!!d.src,step:d.step}:null},
    get want() { return want; }, get levels() { return decks.map(d => [d.id, d.bus.gain.value]); },
    // 測試用：不出聲，直接算出一段音樂
    render(id, sec) { const c = new OfflineAudioContext(1, 44100 * sec, 44100), t = TRACKS[id], out = lowpass(c, t, c.destination), e = 30 / t.bpm; for (let i = 0; i * e < sec; i++) playStep(t, out, i, i * e); return c.startRendering(); } };
})();
