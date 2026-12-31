// 小狗在正式住宅裡的自主活動（溫暖的新家 第 3 階段）。每隻一個 generator：yield 一次＝等下一格畫面。
// 這裡只決定「做什麼、做多久」；走路、姿勢、預約由 homeui.js 傳進來的 H 負責。不寫存檔、不加信賴、不扣東西。
//   w＝平常多常做；trait＝哪些性格更愛做；cool＝做完隔幾秒才會常做；can(a)＝現在能不能做；run 回傳 false＝做不成，換別的
const HomeLife = (() => {
  const R = (a, b) => a + Math.random() * (b - a), swap = (t, hz) => Math.floor(t * hz) % 2, breathe = (t, k = 0.012) => ({ sy: 1 + Math.sin(t * 2) * k });
  function create(H) {
    const { stay, pose, say, walk, slide, emo } = H, sit = () => pose(null);
    const stand = () => pose('walk', 0);
    function* lieDown(a, sec) { yield* stay(sec, t => pose('lie', t > sec * 0.5 ? 1 : 0, breathe(t))); }
    function* asleep(a, sec) { yield* stay(sec, t => pose('sleep', swap(t, 0.6), breathe(t, 0.015))); }
    function* stretch() { yield* stay(1.7, t => pose('stretch', t > 0.6 ? 1 : 0)); }
    const ACTS = {
      wander: { w: 1.3, trait: ['diligent'], *run(a) { say('在屋裡走走'); for (let i = 0, n = 1 + Math.floor(R(0, 2.4)); i < n; i++) { const c = H.cell(a); if (!c || !(yield* walk(c))) return i > 0; yield* stay(R(0.8, 2), sit); } return true; } },
      look: { w: 1.1, trait: ['keen'], *run(a) { say('停下來東張西望'); yield* stay(R(0.6, 1.4), sit); yield* stay(R(1.4, 2.4), () => pose('look', 0)); if (Math.random() < 0.4) emo('fx_curious'); if (Math.random() < 0.5) a.face = -a.face; yield* stay(R(1.2, 2.2), () => pose('look', 1)); return true; } },
      sit: { w: 0.9, *run() { say('坐著發呆'); yield* stay(R(3, 6), sit); return true; } },
      sniff: { w: 0.9, trait: ['keen', 'greedy'], *run(a) { say('聞聞周圍'); for (let i = 0; i < 2; i++) { if (!i) emo('fx_sniff', 1.4); yield* stay(R(1.3, 2), t => pose('sniff', swap(t, 2.2))); const c = i ? null : H.cell(a, a, 0.8, 1.8); if (c) yield* walk(c); } return true; } },
      lie: { w: 1, *run(a) { say('趴著休息'); yield* lieDown(a, R(5, 10)); return true; } },
      nap: { w: 0.5, *run(a) { say('在地板上打瞌睡'); yield* lieDown(a, 3); yield* asleep(a, R(8, 14)); if (Math.random() < 0.6) yield* stretch(); return true; } },
      scratch: { w: 0.5, cool: 20, *run() { say('抓抓癢'); yield* stay(0.4, sit); yield* stay(1.6, t => pose('scratch', swap(t, 8))); yield* stay(0.6, sit); return true; } },
      stretch: { w: 0.35, cool: 25, *run() { say('伸個懶腰'); yield* stay(0.4, stand); yield* stretch(); yield* stay(0.4, stand); return true; } },
      // —— 家具 ——
      bed: { w: 1.4, cool: 45, can: a => !!H.bedFor(a), *run(a) {
        const it = H.bedFor(a), mine = it && it.id === a.bed; if (!it || !H.claim(it.id, a)) return false; const c = H.beside(a, it); if (!c) return false;
        say(mine ? '走向自己的睡墊' : '走向空著的睡墊'); if (!(yield* walk(c))) return false; H.faceTo(a, it);
        say(mine ? '聞聞自己的睡墊' : '聞聞睡墊'); yield* stay(1.6, t => pose('sniff', swap(t, 2.2)));
        const [mx, my] = H.mid(it); say('站上睡墊'); a.z = 0.1; yield* slide(mx, my); say('轉個身'); for (let i = 0; i < 2; i++) { a.face = -a.face; yield* stay(0.35, stand); }
        a.rest = it.id; say('在睡墊上趴下'); if (mine) emo('fx_happy', 1.6); yield* stay(5, t => pose('lie', t > 2.6 ? 1 : 0, breathe(t))); say(mine ? '在自己的睡墊上睡著了' : '在睡墊上睡著了'); yield* asleep(a, R(16, 28) * a.pace);
        say('睡飽了，伸個懶腰'); yield* stretch(); a.rest = null; const out = H.beside(a, it) || c; yield* slide(out[0] + 0.5, out[1] + 0.5); a.z = 0; return true;
      } },
      bowl: { w: 0.9, cool: 40, trait: ['greedy'], can: a => H.free('eat', a).length > 0, *run(a) {
        const L = H.free('eat', a), it = L[Math.floor(Math.random() * L.length)]; if (!it || !H.claim(it.id, a)) return false; if (Math.random() < 0.5) emo('fx_hungry');
        const r = yield* H.eat(it); if (r !== null) { if (r) emo('fx_happy', 1.5); return r; }
        return yield* smell(a, it);      // 碗的左右站不下：聞一聞就好
      } },
      toy: { w: 0.9, cool: 40, trait: ['lucky'], can: a => H.free('sniff', a).length > 0, *run(a) {
        const L = H.free('sniff', a), it = L[Math.floor(Math.random() * L.length)]; if (!it || !H.claim(it.id, a) || !(yield* smell(a, it))) return false;
        if (Math.random() < (a.trait === 'lucky' ? 0.95 : 0.75) || a.play) yield* play(a, it); a.play = false; return true;
      } },
      yarn: { w: 0.8, cool: 45, trait: ['lucky', 'greedy'], can: a => H.free('yarn', a).length > 0, *run(a) {
        const L = H.free('yarn', a), it = L[Math.floor(Math.random() * L.length)]; if (!it || !H.claim(it.id, a) || !(yield* smell(a, it))) return false;
        yield* play(a, it); return true;
      } },
      // 狗屋：走到正面 → 聞一聞 → 進去趴著、睡一下 → 出來伸懶腰。太大隻的鑽不進去，趴在門口
      den: { w: 1.2, cool: 60, night: 1.6, can: a => H.free('den', a).length > 0, *run(a) {
        const L = H.free('den', a), it = L[Math.floor(Math.random() * L.length)]; if (!it || !H.claim(it.id, a)) return false; const q = H.door(it, a), c = H.beside(a, it, q.cells); if (!c) return false;
        say('走向狗屋'); if (!(yield* walk(c))) return false; H.faceTo(a, it); say('聞聞狗屋'); emo('fx_sniff', 1.4); yield* stay(1.4, t => pose('sniff', swap(t, 2.2)));
        if (!H.fits(a)) { say('太大隻了，趴在狗屋門口'); a.face = q.face; yield* lieDown(a, R(7, 12)); return true; }
        say('鑽進狗屋'); yield* slide(...q.sill); a.den = it.id; yield* slide(...q.bed); a.face = q.face; yield* stay(0.4, stand);
        say('在狗屋裡趴著'); yield* lieDown(a, R(5, 8)); say('在狗屋裡睡著了'); yield* asleep(a, R(12, 22) * a.pace); say('睡飽了，從狗屋出來'); yield* stay(0.5, stand);
        yield* slide(...q.sill); a.den = null; yield* slide(c[0] + 0.5, c[1] + 0.5); yield* stretch(); return true;
      } },
      // 壁爐：點火的時候（秋冬、晚上）才會來，最多兩隻一起
      warm: { w: 1.1, cool: 50, can: a => !!H.hearth(a), *run(a) {
        const h = H.hearth(a); if (!h || !H.claim(h.key, a)) return false; say('走向壁爐'); if (!(yield* walk(h.c))) return false; H.faceTo(a, h.it); emo('fx_happy', 1.7); say('在壁爐前取暖'); yield* stay(R(2, 3.5), sit); yield* lieDown(a, R(7, 11));
        if (Math.random() < 0.6) { say('在壁爐前睡著了'); yield* asleep(a, R(9, 16) * a.pace); yield* stretch(); } return true;
      } },
      // —— 陪伴 ——
      hero: { w: 0.8, cool: 25, *run(a) {
        const h = H.hero(), c = H.cell(a, h, 1, 2.3); if (!c) return false; say('走到你身邊'); if (!(yield* walk(c))) return false; const away = () => Math.hypot(h.x - a.x, h.y - a.y) > 3.6;
        H.facePoint(a, h.x, h.y); emo(a.trust >= 60 ? 'fx_happy' : 'fx_curious', 1.7); say('待在你旁邊'); for (let t = 0, n = R(6, 11); t < n && !away(); t += yield) if (t < 2.4) pose('look', 1); else if (t < 4) sit(); else pose('lie', t % 6 > 4 ? 1 : 0, breathe(t)); return true;
      } },
      friend: { w: 0.7, cool: 35, can: a => !!H.buddy(a), *run(a) {
        const b = H.buddy(a), c = b && H.cell(a, b, 1.2, 2.9, true); if (!c) return false; say(`去找${b.name}`); if (!(yield* walk(c))) return false; if (Math.hypot(b.x - a.x, b.y - a.y) > 4) return true; const pal = H.pals(a, b);
        H.facePoint(a, b.x, b.y); say(`和${b.name}打招呼`); yield* stay(1.8, t => pose('hello', swap(t, 2.4))); emo(pal ? 'fx_friend' : 'fx_curious'); say(pal ? `和${b.name}靠在一起休息` : `在${b.name}旁邊坐著`); if (pal) yield* lieDown(a, R(6, 11)); else yield* stay(R(2.5, 4), sit); return true;
      } }
    };
    function* smell(a, it) { const c = H.beside(a, it); if (!c) return false; say(`走向${H.nameOf(it)}`); if (!(yield* walk(c))) return false; H.faceTo(a, it); say(`聞聞${H.nameOf(it)}`); emo('fx_sniff', 1.4); yield* stay(1.8, t => pose('sniff', swap(t, 2.2))); return true; }
    // 玩球：先找一條地板夠長的直線，球只在這條線上滾，所以不會穿過家具或牆。沒有夠長的地方就不玩
    function* play(a, it) {
      const yarn = it.kind === 'yarn', up = yarn ? 0.35 : 1, n = H.lane(a, it, yarn ? 2.6 : 4.5); if (!n || !H.claim('ball', a)) return false; const [dx, dy] = n.dir, at = k => [n.x + dx * k, n.y + dy * k];
      say(yarn ? '撥弄毛線球' : '叼出一顆球'); if (yarn) H.ball(a, ...H.mid(it), 0, it.id); if (!(yield* walk(n.cell))) return false; H.facePoint(a, ...at(1)); const [mx, my] = H.mid(it), b0 = at(n.reach);
      emo('fx_play', 1.8); yield* stay(0.7, t => { const k = Math.min(1, t / 0.7); stand(); H.ball(a, mx + (b0[0] - mx) * k, my + (b0[1] - my) * k, (yarn ? 0 : 0.5) + Math.sin(k * Math.PI) * 0.9 * up - (yarn ? 0 : 0.5 * k)); }); H.ball(a, ...b0, 0);      // 球從玩具箱跳出來
      const hops = Math.min(4, Math.max(1, Math.round(n.travel / 1.1))), step = n.travel / hops; say(yarn ? '追著毛線球玩' : '玩球');
      for (let i = 0; i < hops; i++) {
        yield* stay(R(0.45, 0.75), () => pose('ball', 0)); const f = n.reach + step * i;
        yield* stay(0.55, t => { pose('ball', 1); const k = 1 - Math.pow(1 - Math.min(1, t / 0.55), 2); H.ball(a, ...at(f + step * k), Math.abs(Math.sin(k * Math.PI * 2)) * 0.12); }); H.ball(a, ...at(f + step), 0);
        if (i < hops - 1) { yield* slide(...at(step * (i + 1)), 2.4); H.facePoint(a, ...at(step * (i + 1) + 1)); }
      }
      emo('fx_happy', 1.8); yield* stay(1.6, sit); const e = at(n.reach + n.travel); yield* stay(0.7, t => { sit(); const k = Math.min(1, t / 0.7); H.ball(a, e[0] + (mx - e[0]) * k, e[1] + (my - e[1]) * k, Math.sin(k * Math.PI) * 1.1 * up + (yarn ? 0 : 0.5 * k)); }); H.ball(a, null); return true;      // 球跳回玩具箱；毛線球滾回原位
    }
    // 依性格、信賴、熟伴、剛做過什麼、另一隻在做什麼，決定下一件事。只改機率，不會完全排除
    function choose(a) {
      const L = Object.keys(ACTS).filter(k => !ACTS[k].can || ACTS[k].can(a)).map(k => {
        const d = ACTS[k]; let w = d.w * (a.taste[k] || 1); if (d.trait && d.trait.includes(a.trait)) w *= 2.2;
        const ago = a.t - (a.did[k] === undefined ? -1e9 : a.did[k]); if (ago < (d.cool || 10)) w *= 0.08; if (k === 'hero' && a.trust >= 60) w *= 1.8; if (k === 'bed' && H.night()) w *= 2; if (d.night && H.night()) w *= d.night; if (k === 'warm' && H.winter()) w *= 2;
        const same = H.others(a).filter(o => o.doing === k).length; if (same) w *= Math.pow(0.25, same); if (k === 'friend' && H.buddy(a) && H.pals(a, H.buddy(a))) w *= 2.4; return [k, w];
      });
      let x = Math.random() * L.reduce((s, e) => s + e[1], 0); for (const [k, w] of L) if ((x -= w) <= 0) return k; return 'sit';
    }
    function* live(a) {
      yield* stay(a.wait || 0, sit); a.wait = 0; let miss = 0;
      for (;;) {
        const k = a.want && ACTS[a.want] && (!ACTS[a.want].can || ACTS[a.want].can(a)) ? a.want : miss > 2 ? 'lie' : choose(a); a.want = null; a.doing = k;
        const r = yield* ACTS[k].run(a); H.release(a); a.did[k] = a.t; a.doing = null; miss = r === false ? miss + 1 : 0; yield* stay(r === false ? 0.3 : R(0.6, 2) * a.pace, sit);
      }
    }
    // 兩隻各用自己的動作時鐘，走到定位後才一起開始。
    function* duet(a,b,p,lead){
      a.doing='duet';
      H.facePoint(a,b.x,b.y);
      if(lead){
        say('去找'+b.name);
        if(!(yield* walk(p.cell))){p.done=true;return}
        a.goal=null;
        p.ready=true;
      }else{
        say('等'+b.name+'過來');
        while(!p.ready&&!p.done){
          H.facePoint(a,b.x,b.y);pose('look',1);yield;
        }
      }
      if(p.done)return;
      H.facePoint(a,b.x,b.y);
      say('和'+b.name+'碰鼻子');
      emo('fx_friend',1.8);
      yield* stay(2,t=>pose('hello',swap(t,2)));
      if(p.rest){
        say('和'+b.name+'一起打盹');
        yield* lieDown(a,2);
        yield* asleep(a,6);
        yield* stretch();
      }else{
        say(lead?'邀'+b.name+'一起伸懶腰':'跟著'+b.name+'伸懶腰');
        for(let i=0;i<2;i++){
          if(lead===(i===0))yield* stretch();
          else yield* stay(1.7,t=>pose('look',swap(t,1.4)));
        }
        emo('fx_happy',1.6);
        say('和'+b.name+'一起趴著休息');
        yield* lieDown(a,4);
      }
      p.done=true;
    }
    return { live, ACTS, duet };
  }
  // 每隻狗固定的小習慣：同一隻每次都一樣，不同隻節奏不同
  function habits(id) { let h = 7; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; const r = () => { h = (h * 1103515245 + 12345) >>> 0; return (h >>> 8) % 1000 / 1000; }; const taste = {}; ['wander', 'look', 'sit', 'sniff', 'lie', 'nap', 'scratch', 'hero'].forEach(k => { taste[k] = 0.65 + r() * 0.8; }); return { pace: 0.85 + r() * 0.35, taste }; }
  return { create, habits };
})();
