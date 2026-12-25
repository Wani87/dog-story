// 小狗大賽介面：選狗 → 頒獎台比拚動畫 → 結果 / 10 連勝慶祝
const ContestUI = (() => {
  const $ = id => document.getElementById(id);
  const wait = ms => new Promise(r => setTimeout(r, ms));
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text) Art.fill(e, text); return e; }
  function open(node) { $('panel-body').innerHTML = ''; $('panel-body').appendChild(node); $('panel').classList.remove('hidden'); }
  function close() { $('panel').classList.add('hidden'); }

  function pickDog(s) {
    return new Promise(res => {
      const th = Contest.theme(s);
      const box = el('div', 'v-box wide');
      box.appendChild(el('h2', '', `🏆 本月小狗大賽：${th.icon} ${th.name}`));
      box.appendChild(el('div', 'sub', `連勝紀錄 ${Math.min(s.streak, CONTEST.WIN_TARGET)} / ${CONTEST.WIN_TARGET}　選一隻小狗參賽：`));
      const list = el('div', 'v-list');
      s.dogs.forEach(d => {
        const def = DOG_BY_ID[d.id];
        const row = el('button', 'pick');
        row.appendChild(DogUI.thumb(d.id, 56, 0, d.shiny));
        const t = el('span', '', `${Dogs.prefix(d)}${def.legend ? '⭐ ' : ''}${def.name} ${Dogs.traitText(d)}　信賴度 ${d.trust}　預估戰力 ${Math.round(Contest.score(s, d.id, th.id, 0.5))}`);
        row.appendChild(t);
        row.onclick = () => { res(d.id); };
        list.appendChild(row);
      });
      box.appendChild(list);
      const later = el('button', 'cancel', '先不參賽'); later.onclick = () => res(null);
      box.appendChild(el('div', 'v-row')).appendChild(later);
      open(box);
    });
  }

  async function race(s, r) {
    const th = CONTEST.THEMES.find(t => t.id === r.theme), def = DOG_BY_ID[r.dogId];
    const box = el('div', 'v-box wide contest');
    box.appendChild(el('h2', '', `🏆 ${th.icon} ${th.name}`));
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
    const oppThumb = DogUI.thumb(r.opp.dog, 64, 1);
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
    (r.win ? a : b).fill.classList.add('winner');
    await wait(500);
    return box;
  }

  // 整個比賽流程：回傳 true 表示完成了比賽
  async function run() {
    const s = Game.s, why = Contest.reason(s);
    if (why) { UI.toast(why, 3000); return false; }
    Sound.play('fanfare');
    const id = await pickDog(s);
    if (!id) { close(); return false; }
    const r = Contest.resolve(s, id);
    Game.save(); Game.emit('res');
    const box = await race(s, r);
    await Moments.show(r.win ? 'react_contest_win' : 'react_contest_lose', { dog: id, quiet: true, sub: `${DOG_BY_ID[id].name}　${r.player} 分` });
    const lines = [];
    if (r.win) {
      lines.push(`🥇 勝利！獎金 🪙${r.gold}`);
      if (r.newHonor) lines.push(`👑 ${DOG_BY_ID[id].name} 獲得「榮譽小狗」稱號，全能力永久提升 20%！`);
      lines.push(`目前連勝：${r.streak} / ${CONTEST.WIN_TARGET}`);
    } else {
      lines.push(`獲得參賽獎金 🪙${r.gold}`);
      lines.push(r.streakBefore ? `連勝紀錄中斷（原本 ${r.streakBefore} 連勝），歸零重新計算。` : '連勝紀錄：0');
    }
    box.appendChild(el('div', 'v-clue', lines.join('\n')));
    const ok = el('button', 'ok', '好的'); box.appendChild(ok);
    await new Promise(res => { ok.onclick = res; });
    close();
    if (r.rod) Sound.play('fanfare');
    if (r.rod) await UI.showOverlay('[[rod_4|🎣]] 傳奇釣竿！', `連續 ${CONTEST.WIN_TARGET} 個月拿下小狗大賽冠軍！\n村長親手頒給你終極神器「傳奇釣竿」：\n釣魚判定框大幅加寬，稀有魚與傳奇犬出現率翻倍！`, '太棒了');
    Game.emit('res');
    return true;
  }

  return { run };
})();
