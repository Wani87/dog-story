// 巡山小冒險的畫面：日誌＋選項按鈕（規則在 js/patrol.js 的 Trip）。play(快速) 結束時回傳這趟遇到小狗的機率倍數
const PatrolUI = (() => {
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) Art.fill(e, text); return e; };
  let skip = null, answer = null, dead = false;
  // 停一下讓玩家讀；點日誌任何地方就跳過
  const pause = ms => dead ? Promise.resolve() : new Promise(r => { const t = setTimeout(done, ms); function done() { clearTimeout(t); skip = null; r(); } skip = done; });
  const label = k => { const it = Village.itemInfo(k), m = MATERIALS[k]; return `[[${it.code}|${it.emoji}]]${it.name}${m && m.tier ? `（${m.rarity}）` : ''}`; };
  // 同樣的東西合併：['wood_common','wood_common'] → 結實原木 ×2
  const tally = list => { const n = {}; list.forEach(k => { n[k] = (n[k] || 0) + 1; }); return Object.keys(n).map(k => label(k) + (n[k] > 1 ? ` ×${n[k]}` : '')).join('、'); };
  function say(text, cls) { const d = el('div', cls || '', text), L = $('log-lines'); L.appendChild(d); L.scrollTop = L.scrollHeight; return d; }
  function bag(t) { Art.fill($('log-bag'), t.got.length ? '袋子裡：' + tally(t.got) : ''); }

  // 出現事件，等玩家選；回傳選項，選「回家」就是 null
  function ask(s, t, ev) {
    const box = $('log-opts'); box.innerHTML = '';
    return new Promise(r => {
      answer = v => { answer = null; box.innerHTML = ''; r(v); };
      Trip.options(s, t, ev).forEach(o => {
        const b = el('button', o.dog ? 'dog' : '');
        if (o.dog) b.appendChild(DogUI.thumb(o.dog, 40, 0, Dogs.owned(s, o.dog).shiny));
        const w = el('span', 'lo-t', o.t); b.appendChild(w);
        b.appendChild(el('span', 'lo-p', o.follow ? `不採集・遇到小狗的機會 ${o.follow} 倍` : `${ACT.NAME[o.act]}・${ActGame.level(o.p)}・${o.n} 件${o.rare ? '・較稀有' : ''}`));
        b.onclick = e => { e.stopPropagation(); answer && answer(o); }; box.appendChild(b);
      });
      if (!t.stage && t.fork) {
        const fork = el('button','route','認路 · 改走「'+t.fork.title+'」');
        const hint=t.skill.pal ? '穩妥走法 · '+ACT.NAME[Trip.options(s,t,t.fork).find(o=>o.key==='safe').act] : '免費一次';
        fork.appendChild(el('span','lo-p',hint));
        if(t.skill.pal) { Pals.cooperate(s,t.skill); Game.save(); }
        fork.onclick=e=>{ e.stopPropagation(); if (answer) answer({reroute:true}); };
        box.appendChild(fork);
      }
      const h = el('button', 'home', '🏡 見好就收，回家'); h.onclick = e => { e.stopPropagation(); answer && answer(null); }; box.appendChild(h);
      box.scrollTop = 0; $('log-lines').scrollTop = $('log-lines').scrollHeight;
    });
  }

  // 傳說材料、第一次找到的材料：跳出開心的演出
  async function wow(s, keys) {
    const h = Moments.treasure(s, keys); if (!h || dead) return;
    await pause(300); if (!dead) await Moments.show('react_patrol_rare', { item: h.key, sub: `${h.first ? '第一次找到' : '找到傳說材料'}${MATERIALS[h.key].name}！` });
  }

  async function play(quick) {
    const s = Game.s, ov = $('log-overlay'); dead = false;
    $('log-lines').innerHTML = ''; $('log-opts').innerHTML = ''; $('log-bag').textContent = ''; ov.classList.remove('hidden');
    Sound.play('rustle');
    const t = Trip.start(s, Game.bonuses(), Game.seasonIndex(), quick ? null : WorkSkill.pick(s,'patrol'));
    let preview = t.skill?.second ? Trip.nextEvent(s,t) : null;
    s.party.forEach(id => { Memory.note(s, id, 'adventure'); Dogs.together(s, id); });
    Game.save(); Game.emit('inv');      // 先全部收好並存檔，再慢慢播日誌
    say(`${s.party.map(id => DOG_BY_ID[id].name).join('、')} 在前面帶路，走進了山林…`);
    if (preview) say(DOG_BY_ID[t.skill.dog.id].name+'認得這條路，前方是「'+preview.title+'」。','lg-ok');
    await pause(650);
    say('找到了 ' + tally(t.got)); Sound.play('sparkle'); await wow(s, t.got);
    if (!quick) {
      bag(t); await pause(450);
      while (!t.over && !dead) {
        const ev = preview || Trip.nextEvent(s, t); preview=null; Game.save();
        say(`${t.stage ? '山頂' : '深林'}・${ev.title}`, 'lg-h'); say(ev.text);
        const o = await ask(s, t, ev); if (!o) { say('今天就到這裡，回家囉。'); break; }
        if (o.reroute) { preview=Trip.takeFork(s,t); continue; }
        Sound.play('rustle'); say('▸ ' + o.t, 'lg-me');
        let win; if (o.follow) await pause(500); else { win = await ActGame.play($('log-opts'), { kind: o.act, p: o.p, key: o.key, dog: o.dog || s.party[0] }); if (win === null || dead) break; }      // 小動作決定成不成功
        const r = Trip.resolve(s, t, ev, o, win);
        if(r.protectedItem) Pals.cooperate(s,t.skill);
        Game.save(); Game.emit('inv');
        say(r.text, r.ok ? 'lg-ok' : 'lg-no');
        if (r.items.length) { say('得到 ' + tally(r.items)); Sound.play(r.items.some(k => k === 'seed_starberry' || MATERIALS[k] && MATERIALS[k].tier) ? 'win' : 'sparkle'); }
        else if (r.follow) Sound.play('bark',o.dog||s.party[0]);
        if (!r.ok) {
          if (r.protectedItem) say(DOG_BY_ID[t.skill.pal].name+'護住了'+label(r.protectedItem)+'，掉了'+label(r.lost)+'。','lg-ok');
          else if (r.caught) say(DOG_BY_ID[t.skill.dog.id].name+'接住了'+label(r.caught)+'！','lg-ok');
          else say(r.lost ? `慌忙之中掉了 ${label(r.lost)}，其他的都還在。` : '還好東西都還在。');
          bag(t); await pause(350); if (dead || !await Moments.sad(Moments.PATROL_SAD, { dog: o.dog })) Sound.play('lose');
        }
        bag(t); if (r.items.length) await wow(s, r.items); await pause(t.over ? 1500 : 900);
      }
    }
    await pause(quick ? 900 : 700);
    if (!dead) ov.classList.add('hidden');
    delete s.flags.tripOpen;      // 接下來由行動流程扣 1 小時並存檔
    return t.mult;
  }
  // 🆘 脫困：畫面已經被關掉，讓流程自己走完
  function abort() { dead = true; ActGame.abort(); if (skip) skip(); if (answer) answer(null); }
  function init() { $('log-overlay').addEventListener('click', () => { if (skip) skip(); }); }
  return { play, abort, init };
})();
