// 小狗相關介面：野生小狗遇見事件、圖鑑與出戰選擇、夜間陪伴面板
const DogUI = (() => {
  const $ = id => document.getElementById(id);
  const SEASON_ICON = ['🌸 春', '☀️ 夏', '🍁 秋', '❄️ 冬'];

  function thumb(id, size = 72, frame = 0, shiny = false) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    const draw = () => {
      const sh = Assets.get(Assets.dogSheetName(id, shiny)), fw = sh.source.width / sh.frames, g = c.getContext('2d');
      g.clearRect(0, 0, size, size); g.drawImage(sh.source, frame * fw, 0, fw, sh.source.height, 0, 0, size, size);
    };
    if (Art.dogReady(id)) draw(); else Art.needDog(id).then(ok => { if (ok) draw(); });      // 圖還在下載就等到了再畫
    return c;
  }
  function statText(st) {
    const o = [];
    if (st.farm) o.push(`務農 +${Math.round(st.farm * 100)}%`);
    if (st.fishRarity) o.push(`釣魚稀有 +${Math.round(st.fishRarity * 100)}%`);
    if (st.fishBox) o.push(`判定框 +${Math.round(st.fishBox * 100)}%`);
    if (st.patrol) o.push(`巡山掉落 +${Math.round(st.patrol * 100)}%`);
    return o.join('　') || '—';
  }
  function open(html) { $('panel-body').innerHTML = ''; $('panel-body').appendChild(html); $('panel').classList.remove('hidden'); }
  function close() { $('panel').classList.add('hidden'); }
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text) Art.fill(e, text); return e; }

  // ---------- 野生小狗事件 ----------
  function encounter(def, extras = {}) {
    return new Promise(res => {
      const box = el('div', 'enc');
      box.appendChild(el('h2', '', '✨ 發現野生小狗！'));
      const t = thumb(def.id, 140, 2, extras.shiny); t.className = 'enc-dog'; box.appendChild(t);
      box.appendChild(el('div', 'enc-name', (extras.shiny ? '✨異色　' : '') + (def.legend ? '⭐ 傳奇犬　' : '') + def.name));
      if (extras.trait) box.appendChild(el('div', 'enc-sub', `性格：${TRAITS[extras.trait].icon}${TRAITS[extras.trait].name}（${TRAITS[extras.trait].desc}）`));
      box.appendChild(el('div', 'enc-sub', `${SEASON_ICON[def.season]}　${TRIGGER_NAMES[def.trigger]}時出現`));
      box.appendChild(el('div', 'enc-sub', statText(def.stats)));
      const b = el('button', 'ok', '🐾 收服！');
      b.onclick = () => { close(); res(); };
      box.appendChild(b);
      open(box);
    });
  }

  // ---------- 圖鑑 ----------
  let dexTab = 'dog';
  function dex(onChange) {
    const s = Game.s;
    const box = el('div', 'dex');
    const tabs = el('div', 'dex-tabs');
    [['dog', '🐾 小狗'], ['fish', '🎣 魚類'], ['title', '🏆 稱號']].forEach(([k, t]) => { const b = el('button', dexTab === k ? 'on' : '', t); b.onclick = () => { dexTab = k; dex(onChange); }; tabs.appendChild(b); });
    box.appendChild(tabs);
    if (dexTab === 'title') { TitleDexUI.render(box, () => dex(onChange)); const c = el('button', 'ok', '關閉'); c.onclick = close; box.appendChild(c); open(box); return; }
    if (dexTab === 'fish') { FishDexUI.render(box); const c = el('button', 'ok', '關閉'); c.onclick = close; box.appendChild(c); open(box); return; }
    box.appendChild(el('h2', '', `🐾 小狗圖鑑　${s.dogs.length} / ${DOGS.length}　　隨行隊伍 ${s.party.length} / ${PARTY.MAX}`));
    const grid = el('div', 'dex-grid');
    DOGS.forEach(def => {
      const mine = Dogs.owned(s, def.id);
      const card = el('div', 'dex-card' + (mine ? '' : ' locked') + (def.legend ? ' legend' : ''));
      const t = thumb(def.id, 72, 0, mine && mine.shiny); if (!mine) t.style.filter = 'brightness(0) opacity(.35)';
      card.appendChild(t);
      const info = el('div', 'dex-info');
      info.appendChild(el('b', '', mine ? Dogs.prefix(mine) + (def.legend ? '⭐ ' : '') + def.name : '？？？'));
      info.appendChild(el('div', 'sub', `${SEASON_ICON[def.season]}　${mine || s.hints[def.id] ? TRIGGER_NAMES[def.trigger] : '？？'}${def.legend ? '　傳奇' : ''}`));
      if (mine) {
        info.appendChild(el('div', 'sub', statText(Dogs.stats(s, def.id))));
        info.appendChild(el('div', 'sub', `性格：${Dogs.traitText(mine)}　${TRAITS[mine.trait] ? TRAITS[mine.trait].desc : ''}`));
        const bar = el('div', 'trust'); const f = el('i'); f.style.width = mine.trust + '%'; bar.appendChild(f); info.appendChild(bar);
        info.appendChild(el('div', 'sub', `信賴度 ${mine.trust}/100` + (mine.honor ? '　👑 榮譽小狗' : '')));
        const inP = Dogs.inParty(s, def.id);
        const b = el('button', inP ? 'on' : '', inP ? `✔ 隨行中${s.party[0] === def.id ? '（隊長）' : ''}・點擊留在家` : '帶牠一起出門');
        b.onclick = () => {
          const msg = Dogs.toggleParty(s, def.id);
          if (msg) { UI.toast(msg); return; }
          Game.save(); World.setParty(s.party); dex(onChange); if (onChange) onChange();
        };
        info.appendChild(b);
      } else if (def.legend) {
        info.appendChild(el('div', 'clue', s.hints[def.id] ? '線索：' + def.clue : '線索：尚未聽說（去村莊問問 NPC）'));
      }
      card.appendChild(info);
      grid.appendChild(card);
    });
    box.appendChild(grid);
    box.appendChild(el('p', 'hint', `最多帶 ${PARTY.MAX} 隻小狗隨行：能力加成採「遞減加總」（每項能力由高到低算 100%、50%、30%、20%、10%）。留在家的小狗白天在莊園散步，晚上睡在狗屋旁。`));
    const c = el('button', 'ok', '關閉'); c.onclick = close; box.appendChild(c);
    open(box);
  }

  // 摸摸（免費）：規則在 Dogs.pet
  function pat(id, then) {
    const p = World.dogPos(id), msg = Dogs.pet(Game.s, id);
    World.dogJump(id, 1.2); Sound.play('bark'); World.pop('💖', p.x, p.z, 1.6, 0.8);
    Game.save(); UI.refresh(Game.s); UI.toast(msg); if (then) then();
  }

  // ---------- 夜間陪伴面板 ----------
  // 每次互動花 1 小時；onSpent 由外部呼叫 Game.spendHours。回傳 Promise，面板關閉或時間用完時 resolve。
  function care(startId) {
    return new Promise(res => {
      const s = Game.s;
      if (!s.dogs.length) { UI.toast('還沒有小狗可以陪伴，白天去遇見牠們吧'); res(); return; }
      let sel = (startId && Dogs.owned(s, startId)) ? startId : (s.activeDogId || s.dogs[0].id), mode = 'main';
      const finish = () => { close(); res(); };

      async function interact(kind, feed) {
        const d = Dogs.owned(s, sel);
        if (!Game.canSpend()) { UI.toast('時間不夠了'); return; }
        let gain = 0, ignore = false, msg = '';
        if (kind === 'play') gain = DOG_RULES.PLAY, msg = '🎾 一起玩球！';
        if (kind === 'feed') { gain = Math.ceil(feed.gain * (d.trait === 'greedy' ? 1.5 : 1)); ignore = !!feed.ignoreCap; msg = `🍖 吃了${feed.label}！`; }
        if (!ignore && Dogs.remainingToday(s, sel) <= 0) { UI.toast('今天已經玩得很開心了，明天再來吧'); return; }
        if (d.trust >= 100) { UI.toast('信賴度已滿！'); return; }
        if (kind === 'feed') { s.inventory[feed.key]--; if (s.inventory[feed.key] <= 0) delete s.inventory[feed.key]; }
        const before = Math.floor(d.trust / 10);
        const g = Dogs.gainTrust(s, sel, gain, ignore);
        Game.save();
        const p = World.dogPos(sel);
        World.dogJump(sel, 1.6); Sound.play('bark');
        World.pop('💖', p.x, p.z, 1.6, 0.8);
        World.pop('💖', p.x + 0.4, p.z, 1.3, 0.55);
        const up = Math.floor(d.trust / 10) > before;
        UI.toast(`${msg} 信賴度 +${g}` + (up ? '　✨ 能力提升了！' : ''));
        Game.spendHours();
        Game.emit('inv');
        if (Game.s.hour >= CONFIG.DAY_END) return finish();
        mode = 'main'; render();
      }

      function render() {
        const d = Dogs.owned(s, sel), def = DOG_BY_ID[sel];
        const box = el('div', 'care');
        box.appendChild(el('h2', '', '🐶 陪伴小狗　' + Game.clockText()));
        const tabs = el('div', 'care-tabs');
        s.dogs.forEach(x => {
          const b = el('button', x.id === sel ? 'on' : ''); b.appendChild(thumb(x.id, 44, 0, x.shiny));
          b.title = DOG_BY_ID[x.id].name; b.onclick = () => { sel = x.id; mode = 'main'; render(); };
          tabs.appendChild(b);
        });
        box.appendChild(tabs);
        box.appendChild(el('div', 'enc-name', Dogs.prefix(d) + (def.legend ? '⭐ ' : '') + def.name));
        box.appendChild(el('div', 'sub', `性格：${Dogs.traitText(d)}　${TRAITS[d.trait] ? TRAITS[d.trait].desc : ''}`));
        const bar = el('div', 'trust big'); const f = el('i'); f.style.width = d.trust + '%'; bar.appendChild(f); box.appendChild(bar);
        box.appendChild(el('div', 'sub', `信賴度 ${d.trust}/100　今日還能獲得 ${Dogs.remainingToday(s, sel)} 點`));
        box.appendChild(el('div', 'sub', statText(Dogs.stats(s, sel))));
        const row = el('div', 'care-row');
        if (mode === 'main') {
          [['🎾 玩球', () => interact('play')], ['🍖 餵食', () => { mode = 'feed'; render(); }], ['🤚 摸摸（免費）', () => pat(sel, render), true]].forEach(([t, fn, free]) => {
            const b = el('button', '', free ? t : t + ' -1h'); b.disabled = !free && !Game.canSpend(); b.onclick = fn; row.appendChild(b);
          });
        } else {
          const opts = Dogs.feedOptions(s, sel);
          if (!opts.length) row.appendChild(el('div', 'sub', '背包裡沒有可以餵的東西（作物、魚、野味、山產）'));
          opts.forEach(o => { const b = el('button', '', `${o.label} × ${o.n}（+${o.gain}）`); b.onclick = () => interact('feed', o); row.appendChild(b); });
          const back = el('button', 'cancel', '返回'); back.onclick = () => { mode = 'main'; render(); }; row.appendChild(back);
        }
        box.appendChild(row);
        const c = el('button', 'ok', '結束陪伴'); c.onclick = finish; box.appendChild(c);
        open(box);
      }
      render();
    });
  }


  // ---------- 莊園裡點小狗：帶出門 / 留在家；晚上才能摸摸、陪伴 ----------
  function yard(id) {
    return new Promise(res => {
      const s = Game.s;
      const finish = v => { close(); res(v); };
      function render() {
        const d = Dogs.owned(s, id), def = DOG_BY_ID[id];
        const box = el('div', 'care');
        box.appendChild(el('h2', '', '🐶 ' + def.name));
        const t = thumb(id, 120, 0, d.shiny); t.className = 'enc-dog'; box.appendChild(t);
        box.appendChild(el('div', 'enc-name', Dogs.prefix(d) + (def.legend ? '⭐ ' : '') + def.name));
        box.appendChild(el('div', 'sub', `性格：${Dogs.traitText(d)}　${TRAITS[d.trait] ? TRAITS[d.trait].desc : ''}`));
        const bar = el('div', 'trust big'); const f = el('i'); f.style.width = d.trust + '%'; bar.appendChild(f); box.appendChild(bar);
        box.appendChild(el('div', 'sub', `信賴度 ${d.trust}/100　今日還能獲得 ${Dogs.remainingToday(s, id)} 點`));
        box.appendChild(el('div', 'sub', statText(Dogs.stats(s, id))));
        const row = el('div', 'care-row');
        if (Game.isNight()) { const pet = el('button', '', '🤚 摸摸（免費）'); pet.onclick = () => pat(id, render); row.appendChild(pet); }
        const inP = Dogs.inParty(s, id);
        const pb = el('button', inP ? 'on' : '', inP ? '✔ 隨行中・留在家' : '🐾 帶牠出門');
        pb.onclick = () => {
          const msg = Dogs.toggleParty(s, id);
          if (msg) { UI.toast(msg); return; }
          Game.save(); World.setParty(s.party); UI.refresh(s); render();
        };
        row.appendChild(pb);
        if (Game.isNight()) {
          const cb = el('button', '', '🌙 陪伴牠（玩球、餵食）'); cb.onclick = () => finish('care'); row.appendChild(cb);
        }
        box.appendChild(row);
        const c = el('button', 'ok', '關閉'); c.onclick = () => finish(null); box.appendChild(c);
        open(box);
      }
      render();
    });
  }

  return { encounter, dex, care, yard, pat, close, thumb };
})();
