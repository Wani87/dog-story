// 小狗大賽介面：選狗 → 小遊戲（js/contestgame.js）或自動比賽 → 頒獎台比拚動畫 → 結果 / 10 連勝慶祝。舞台另外可以免費練習
const ContestUI = (() => {
  const $ = id => document.getElementById(id);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text) Art.fill(e, text); return e; }
  function open(node) { sweep(); $('panel-body').innerHTML = ''; $('panel-body').appendChild(node); $('panel').classList.remove('hidden'); }
  function close() { sweep(); $('panel').classList.add('hidden'); }

  let answer = null, dead = false;      // 等玩家按按鈕的時候按了脫困：當作取消，後面的視窗也不再打開
  const asking = make => dead ? Promise.resolve(null) : new Promise(res => { answer = v => { answer = null; res(v); }; make(answer); });
  const stars = p => '★'.repeat(Math.round(p * 5)) + '☆'.repeat(5 - Math.round(p * 5));

  function pickDog(s, practice) {
    return asking(res => {
      const th = Contest.theme(s);
      const box = el('div', 'v-box wide');
      box.appendChild(el('h2', '', practice ? '🏆 練習：選一隻小狗' : `${Contest.badge(th)} 本月小狗大賽：${th.name}`));
      box.appendChild(el('div', 'sub', practice ? '不花時間，也不影響成績' : `連勝紀錄 ${Math.min(s.streak, CONTEST.WIN_TARGET)} / ${CONTEST.WIN_TARGET}　選一隻小狗參賽：`));
      const list = el('div', 'v-list');
      box.classList.add('race-roster');
      DogRoster.mount(s,'contest',box,list,d=>{
        const def = DOG_BY_ID[d.id];
        const row = el('button', 'pick');
        row.appendChild(DogUI.thumb(d.id, 56, 0, d.shiny));
        const t = el('span', '', `${(d.favorite?'★ ':'')+Dogs.prefix(d)}${def.legend ? '⭐ ' : ''}${def.name} ${Dogs.traitText(d)}　信賴度 ${d.trust}` + (practice ? '' : `　預估戰力 ${Math.round(Contest.score(s, d.id, th.id, 0.5))}`));
        row.appendChild(t);
        row.onclick = () => { res(d.id); };
        list.appendChild(row);
      },{score:d=>Contest.score(s,d.id,th.id,0.5)});
      const later = el('button', 'cancel', practice ? '返回' : '先不參賽'); later.onclick = () => res(null);
      box.appendChild(el('div', 'v-row')).appendChild(later);
      open(box);
    });
  }

  // 標題、說明和一排按鈕；回傳按到的 value
  function menu(title, lines, buttons, dog, party) {
    return asking(res => {
      const box = el('div', 'v-box wide cg-menu'); box.appendChild(el('h2', '', title));
      if (dog) { const t = DogUI.thumb(dog, 96, 0, Dogs.owned(Game.s, dog).shiny); t.className = 'cg-who'; box.appendChild(t); }
      lines.forEach(t => box.appendChild(el('div', 'v-bubble', t)));
      const row = el('div', 'v-row'); buttons.forEach(([label, value, cls]) => { const b = el('button', cls || '', label); b.onclick = () => res(value); row.appendChild(b); });
      box.appendChild(row); open(box); if (party) confetti();
    });
  }
  // 小遊戲打得完美或慘兮兮：主角的演出。練習時一天最多一次，正式比賽一定會播
  async function review(p, practice) {
    const code = p >= 0.999 ? 'react_perfect' : p < 0.25 ? 'react_oops' : null; if (!code || practice && !Fun.take(Game.s, code)) return;
    Sound.play(code === 'react_perfect' ? 'win' : 'bug'); await Moments.show(code, { quiet: true, sub: code === 'react_perfect' ? '一次失誤都沒有！' : '沒關係，再試一次就好' });
  }
  // 練習一次以上，直到玩家按返回。不花時間、不影響比賽和小狗
  async function practice(theme, dog) {
    for (;;) {
      const p = await ContestGame.play(theme, dog, true); if (p === null) return;
      await review(p, true); if (dead) return;
      if (!await menu('練習結束', [`臨場表現　${stars(p)}　${Math.round(p * 100)}%\n比賽時分數會多 ${Math.round(p * Contest.maxPct(Dogs.owned(Game.s, dog), true) * 100)}%`], [['🔁 再練一次', true, 'main'], ['返回', false, 'cancel']], null, p >= 0.999)) return;
    }
  }
  // 比賽舞台：可以參賽就能選參賽，平常可以練習四種主題
  async function stage() {
    const s = Game.s; dead = false;
    for (;;) {
      const why = Contest.reason(s), th = Contest.theme(s), v = await menu('🏆 比賽舞台', ['連續 10 個月奪冠，可獲得傳奇釣竿。',`本月主題：${Contest.badge(th)} ${th.name}（${CGAME.INFO[th.id].name}）` + (why ? '\n' + why : '\n今晚可以參賽！')],
        [...(why ? [] : [['🏆 參賽', 'enter', 'main']]), ...(s.dogs.length ? [['🎯 免費練習', 'practice']] : []), ['離開', null, 'cancel']]);
      if (!v) { close(); return; }
      if (v === 'enter') { if (await run()) return; continue; }
      const t = await menu('🎯 練習哪一種？', [], [...CONTEST.THEMES.map(x => [`${Contest.badge(x)} ${x.name}：${CGAME.INFO[x.id].name}`, x.id, x.id === th.id ? 'main' : '']), ['返回', null, 'cancel']]); if (!t) continue;
      const d = s.dogs.length === 1 ? s.dogs[0].id : await pickDog(s, true); if (d) await practice(t, d);
    }
  }

  // 慶祝彩帶：在視窗後面，只從上緣和左右兩側露出來，不會碰到分數、文字和按鈕；播完、換頁、關掉視窗都會清掉
  const sweep = () => document.querySelectorAll('.cg-confetti').forEach(n => n.remove());
  function confetti() {
    const u = Art.icon('fx_confetti'); if (!u) return; sweep(); const c = el('div', 'cg-confetti'), r = $('panel-box').getBoundingClientRect(); c.setAttribute('aria-hidden', 'true');
    [[r.left + r.width * .5, r.top - 40, .5], [r.left + 40, r.top - 22, 0], [r.right - 40, r.top - 22, .12], [r.left - 6, r.top + r.height * .62, .25], [r.right + 6, r.top + r.height * .62, .35]].forEach(([x, y, d]) => { const im = el('img'); im.src = u; im.alt = ''; im.style.cssText = `left:${x}px;top:${y}px;animation-delay:${d}s`; c.appendChild(im); });
    $('panel').prepend(c); setTimeout(() => c.remove(), 2700);
  }
  async function race(s, r) {
    const th = CONTEST.THEMES.find(t => t.id === r.theme), def = DOG_BY_ID[r.dogId];
    const box = el('div', 'v-box wide contest');
    box.appendChild(el('h2', '', `${Contest.badge(th)} ${th.name}`));
    const max = Math.max(r.player, r.opp.score) * 1.05;
    function lane(label, thumbEl, score) {
      const l = el('div', 'lane');
      l.appendChild(thumbEl);
      const mid = el('div', 'lane-mid'); mid.appendChild(el('b', '', label));
      const bar = el('div', 'bar'), fill = el('i'); bar.appendChild(fill); mid.appendChild(bar); l.appendChild(mid);
      const num = el('span', 'num', '0'); l.appendChild(num);
      box.appendChild(l);
      return { fill, num, score };
    }
    const oppThumb = DogUI.thumb(r.opp.dog, 64, 1, false, { opponent: true });
    const a = lane(Dogs.prefix(Dogs.owned(s, r.dogId)) + def.name, DogUI.thumb(r.dogId, 64, 1, Dogs.owned(s, r.dogId).shiny), r.player);
    const b = lane(r.opp.name, oppThumb, r.opp.score);
    const status = el('div', 'v-bubble', '預備…開始！');
    box.appendChild(status);
    open(box);
    await wait(700);
    // 進度條動畫（約 2.5 秒），分數跳動
    const dur = 2500, t0 = performance.now();
    await new Promise(done => {
      function frame(now) {
        const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
        [a, b].forEach(x => { x.fill.style.width = (x.score * e / max * 100) + '%'; x.num.textContent = (x.score * e).toFixed(1); });
        if (p < 1) requestAnimationFrame(frame); else done();
      }
      requestAnimationFrame(frame);
    });
    Sound.play(r.win ? 'win' : 'lose');
    Art.fill(status, r.win ? '🏆 我們贏了！' : '💦 差一點點…下個月再加油！');
    status.style.fontSize = '20px'; status.style.textAlign = 'center';
    (r.win ? a : b).fill.classList.add('winner'); if (r.win) confetti();
    await wait(500);
    return box;
  }

  // 整個比賽流程：回傳 true 表示完成了比賽
  async function run() {
    const s = Game.s, why = Contest.reason(s); dead = false;
    if (why) { UI.toast(why, 3000); return false; }
    Sound.play('fanfare');
    let id, perf = null;
    for (;;) {
      id = await pickDog(s); if (!id) { close(); return false; }
      const th = Contest.theme(s), I = CGAME.INFO[th.id]; let go;
      while ((go = await menu(`${Contest.badge(th)} ${I.name}`, [`${I.how}（約 ${CGAME.SEC} 秒）\n表現越好分數越高，最多 +${Math.round(Contest.maxPct(Dogs.owned(s, id), true) * 100)}%`],
        [['🏁 開始比賽', 'play', 'main'], ['🎯 先練習', 'practice'], ['自動比賽（不玩小遊戲）', 'auto'], ['換一隻小狗', 'back', 'cancel']], id)) === 'practice') await practice(th.id, id);
      if (go === 'back') continue;
      if (!go) { close(); return false; }
      await Moments.show('react_contest_nervous', { quiet: true, sub: `${DOG_BY_ID[id].name}，我們上場囉` }); if (dead) { close(); return false; }      // 演出結束才開始計時
      if (go === 'play') { perf = await ContestGame.play(th.id, id, false); if (perf === null) { close(); return false; } }
      break;
    }
    const r = await Game.change(s, ['contest','farmYears','dogs','story','flags','streak','gold'], state => {
      if (dead || !Contest.canEnter(state) || !Dogs.owned(state,id)) return;
      const result = Contest.resolve(state, id, perf);
      if(result)FarmYears.race(state,result);
      if (result.newHonor) Memory.note(state, id, 'champion');
      Story.raced(state, id);
      return result;
    });
    if (!r || dead) {
      if (!dead) { close(); UI.toast('比賽結果未保存，已還原，可重新參賽。'); }
      return false;
    }
    Game.emit('res'); if (perf !== null) await review(perf, false);
    const box = await race(s, r);
    await Moments.show(r.win ? 'react_contest_win' : 'react_contest_lose', { dog: id, quiet: true, sub: `${DOG_BY_ID[id].name}　${r.player} 分` });
    const lines = [`得分 ${r.player}＝養成 ${r.parts.grow}${r.parts.title ? `＋稱號 ${r.parts.title}` : ''}＋臨場 ${Math.max(0, r.player - r.parts.grow - r.parts.title).toFixed(1)}`];
    if (r.perf !== null) lines.push(`臨場表現　${stars(r.perf)}　分數 +${Math.round(r.pct * 100)}%`);
    if (r.win) {
      lines.push(`🥇 勝利！獎金 🪙${r.gold}`);
      if (r.newHonor) lines.push(`👑 ${DOG_BY_ID[id].name} 獲得「榮譽小狗」稱號，工作能力永久提升 5%！`);
      lines.push(`目前連勝：${r.streak} / ${CONTEST.WIN_TARGET}`);
    } else {
      lines.push(`獲得參賽獎金 🪙${r.gold}`);
      lines.push(r.streakBefore ? `連勝紀錄中斷（原本 ${r.streakBefore} 連勝），歸零重新計算。` : '連勝紀錄：0');
      if (Dogs.owned(s, id).trust < 100) lines.push(`信賴度越高，養成分數越高（現在 ${Dogs.owned(s, id).trust}）。`);
    }
    box.appendChild(el('div', 'v-clue', lines.join('\n')));
    const ok = el('button', 'ok', '好的'); box.appendChild(ok); $('panel-box').scrollTop = 9999;      // 手機橫拿放不下時，直接看得到按鈕
    await asking(res => { ok.onclick = () => res(true); });
    close();
    if (r.rod) Sound.play('fanfare');
    if (r.rod) await UI.showOverlay('[[rod_4|🎣]] 傳奇釣竿！', `連續 ${CONTEST.WIN_TARGET} 個月拿下小狗大賽冠軍！\n村長親手頒給你終極神器「傳奇釣竿」：\n判定框 +5 個百分點，非普通魚權重 +20%，釣魚時傳說犬出現率翻倍！`, '太棒了');
    Game.emit('res');
    return true;
  }

  return { run, stage, practice, abort() { dead = true; sweep(); ContestGame.abort(); if (answer) answer(null); } };
})();
