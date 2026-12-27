// 素材管理：目前全部用 Canvas 繪製的佔位圖。
// 之後要換成 GPT 產圖＋Python 去背後的透明 PNG，只要呼叫：
//   Assets.loadSpriteSheet('assets/hero.png', { frames: 4, name: 'hero' })
// 或直接在 Assets.register(name, sheet) 覆寫即可，其餘程式不用改。
const Assets = (() => {
  const sheets = {}; // name -> { texture, frames, frameW, frameH }

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  function toTexture(canvas) {
    const t = new THREE.CanvasTexture(canvas);
    t.magFilter = THREE.LinearFilter;
    t.minFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    return t;
  }

  // 註冊一張橫向 Sprite Sheet（canvas 或 image 皆可）
  function register(name, source, frames) {
    const tex = toTexture(source);
    delete sheets[name + '_s'];            // 原圖換了，異色版要重新產生
    tex.repeat.set(1 / frames, 1);
    sheets[name] = { texture: tex, frames, aspect: (source.width / frames) / source.height, source };
    return sheets[name];
  }

  function drop(name) { const s = sheets[name]; if (s) { s.texture.dispose(); delete sheets[name]; } }      // 釋放不再用的圖

  // 外部 PNG 載入接口：載入完成後覆寫同名的佔位圖
  function loadSpriteSheet(url, { name, frames }) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const c = makeCanvas(img.width, img.height);
        c.getContext('2d').drawImage(img, 0, 0);
        resolve(register(name, c, frames));
      };
      img.onerror = () => reject(new Error('載入失敗: ' + url));
      img.src = url;
    });
  }

  function get(name) { return sheets[name]; }

  // ---------- 佔位圖繪製 ----------
  function blob(ctx, x, y, rx, ry, color) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  }

  // 主角：4 幀（站立 / 走路 / 務農 / 釣魚）
  function drawHero() {
    const F = 4, S = 128;
    const c = makeCanvas(S * F, S), g = c.getContext('2d');
    for (let i = 0; i < F; i++) {
      const ox = i * S, cx = ox + S / 2;
      const bob = i === 1 ? -3 : 0;
      // 腳
      const step = i === 1 ? 6 : 0;
      blob(g, cx - 10 - step, 118, 9, 6, '#6b4a2f');
      blob(g, cx + 10 + step, 118, 9, 6, '#6b4a2f');
      // 身體
      blob(g, cx, 88 + bob, 24, 28, '#4f9bd9');
      blob(g, cx, 98 + bob, 22, 16, '#3f86c4');
      // 頭
      blob(g, cx, 46 + bob, 28, 26, '#ffe0bd');
      // 草帽
      blob(g, cx, 28 + bob, 38, 9, '#e8c462');
      blob(g, cx, 20 + bob, 22, 14, '#f2d57a');
      g.fillStyle = '#d05a4a'; g.fillRect(cx - 22, 26 + bob, 44, 4);
      // 眼睛 / 腮紅
      g.fillStyle = '#3b2f22';
      g.beginPath(); g.arc(cx - 10, 50 + bob, 3.2, 0, 7); g.arc(cx + 10, 50 + bob, 3.2, 0, 7); g.fill();
      blob(g, cx - 18, 58 + bob, 5, 3.5, 'rgba(255,120,120,.5)');
      blob(g, cx + 18, 58 + bob, 5, 3.5, 'rgba(255,120,120,.5)');
      g.strokeStyle = '#3b2f22'; g.lineWidth = 2;
      g.beginPath(); g.arc(cx, 58 + bob, 5, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
      // 工具
      g.lineWidth = 5; g.lineCap = 'round';
      if (i === 2) { // 鋤頭
        g.strokeStyle = '#8a5a33'; g.beginPath(); g.moveTo(cx + 24, 100); g.lineTo(cx + 44, 56); g.stroke();
        g.strokeStyle = '#9aa3ad'; g.lineWidth = 7; g.beginPath(); g.moveTo(cx + 36, 56); g.lineTo(cx + 52, 62); g.stroke();
      } else if (i === 3) { // 釣竿
        g.strokeStyle = '#8a5a33'; g.beginPath(); g.moveTo(cx + 20, 96); g.lineTo(cx + 54, 22); g.stroke();
        g.strokeStyle = '#ddd'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(cx + 54, 22); g.lineTo(cx + 58, 80); g.stroke();
      }
    }
    return register('hero', c, F);
  }

  // 小狗：3 幀（坐 / 跑 / 跳）。def 為 DOGS 內的一筆（顏色與配件）；換成外部 PNG 時同名 'dog_<id>' 覆寫
  function drawDog(name, def) {
    const c0 = def ? def.c : { body: '#f0b46a', belly: '#fff0d4', ear: '#c47a3a', leg: '#f3c88a', tail: '#e8a85c' };
    const F = 3, S = 128;
    const c = makeCanvas(S * F, S), g = c.getContext('2d');
    for (let i = 0; i < F; i++) {
      const ox = i * S, cx = ox + S / 2;
      const jump = i === 2 ? -10 : 0;
      const sit = i === 0;
      const by = (sit ? 92 : 98) + jump;
      if (def && def.legend) {                       // 傳奇犬：金色光暈
        const gr = g.createRadialGradient(cx, 80, 10, cx, 80, 62);
        gr.addColorStop(0, 'rgba(255,230,120,.75)'); gr.addColorStop(1, 'rgba(255,230,120,0)');
        g.fillStyle = gr; g.fillRect(ox, 0, S, S);
      }
      blob(g, cx - 34, by - 10, 7, 14, c0.tail);
      const run = i === 1 ? 6 : 0;
      blob(g, cx - 16 - run, 118, 8, 7, c0.leg);
      blob(g, cx + 16 + run, 118, 8, 7, c0.leg);
      blob(g, cx - 4, by, 32, sit ? 26 : 20, c0.body);
      blob(g, cx - 4, by + 6, 22, 12, c0.belly);
      blob(g, cx + 14, by - 32, 26, 23, c0.body);
      blob(g, cx + 14, by - 24, 15, 11, c0.belly);
      blob(g, cx - 2, by - 48, 8, 14, c0.ear);
      blob(g, cx + 30, by - 48, 8, 14, c0.ear);
      g.fillStyle = '#3b2f22';
      if (i === 2) {
        g.strokeStyle = '#3b2f22'; g.lineWidth = 3;
        g.beginPath(); g.arc(cx + 6, by - 34, 5, Math.PI, 0); g.stroke();
        g.beginPath(); g.arc(cx + 24, by - 34, 5, Math.PI, 0); g.stroke();
      } else {
        g.beginPath(); g.arc(cx + 6, by - 34, 3.4, 0, 7); g.arc(cx + 24, by - 34, 3.4, 0, 7); g.fill();
      }
      blob(g, cx + 15, by - 27, 4, 3, '#3b2f22');
      if (def && def.acc) {                          // 季節配件（頭上）
        g.font = '34px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        const im=Art.img(Art.EMOJI[def.acc]); if(im)g.drawImage(im,cx-5,by-75,34,34);
      }
    }
    return register(name, c, F);
  }

  // 作物：4 幀（嫩芽 / 成長 / 開花 / 成熟），每種作物一張，換成外部 PNG 時同名覆寫 'crop_tomato' 等
  function drawCrop(id, fruit) {
    const F = 4, S = 96;
    const c = makeCanvas(S * F, S), g = c.getContext('2d');
    for (let i = 0; i < F; i++) {
      const cx = i * S + S / 2;
      blob(g, cx, 84, 26, 9, '#6b4526');             // 土堆
      blob(g, cx, 80, 20, 8, '#8a5a33');
      g.strokeStyle = '#3f9d3a'; g.lineCap = 'round';
      if (i === 0) {                                 // 小嫩芽
        g.lineWidth = 4; g.beginPath(); g.moveTo(cx, 78); g.lineTo(cx, 62); g.stroke();
        blob(g, cx - 6, 60, 7, 4, '#6fd05a'); blob(g, cx + 6, 58, 7, 4, '#6fd05a');
      } else {
        const h = [0, 44, 56, 62][i];
        g.lineWidth = 5; g.beginPath(); g.moveTo(cx, 80); g.lineTo(cx, 80 - h); g.stroke();
        for (let k = 0; k < 2 + i; k++) {
          const yy = 74 - k * (h / (2 + i)) , dx = k % 2 ? 11 : -11;
          blob(g, cx + dx, yy, 11, 6, '#58c24c');
        }
        if (i === 2) { [-10, 9, 0].forEach((dx, k) => blob(g, cx + dx, 40 + k * 7, 5, 5, '#fff2a8')); }
        if (i === 3) { [-14, 13, 0].forEach((dx, k) => { blob(g, cx + dx, 50 + k * 8, 9, 9, fruit); blob(g, cx + dx - 2, 47 + k * 8, 2.5, 2.5, 'rgba(255,255,255,.55)'); }); }
      }
    }
    return register('crop_' + id, c, F);
  }

  // 村莊 NPC：單幀立繪佔位圖（'npc_<id>'）
  function drawNpc(id, def) {
    const S = 128, c = makeCanvas(S, S), g = c.getContext('2d'), cx = S / 2;
    blob(g, cx - 10, 118, 9, 6, '#5a4630'); blob(g, cx + 10, 118, 9, 6, '#5a4630');
    blob(g, cx, 88, 24, 28, def.c.body);
    blob(g, cx, 48, 27, 25, def.c.skin);
    g.fillStyle = '#3b2f22';
    g.beginPath(); g.arc(cx - 10, 52, 3.2, 0, 7); g.arc(cx + 10, 52, 3.2, 0, 7); g.fill();
    g.strokeStyle = '#3b2f22'; g.lineWidth = 2; g.beginPath(); g.arc(cx, 60, 5, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
    blob(g, cx - 18, 60, 5, 3.5, 'rgba(255,120,120,.5)'); blob(g, cx + 18, 60, 5, 3.5, 'rgba(255,120,120,.5)');
    if (def.beard) { blob(g, cx, 76, 18, 10, def.beard); }          // 鬍子（村長白、鐵匠紅棕）
    g.font = '40px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const hat=Art.img(Art.EMOJI[def.hat]); if(hat)g.drawImage(hat,cx-20,0,40,40);
    return register('npc_' + id, c, 1);
  }

  // 異色小狗：把原圖色相旋轉（0 美術成本的色違），第一次用到時才生成
  function hueRotateCanvas(src, deg) {
    const c = makeCanvas(src.width, src.height), g = c.getContext('2d');
    g.drawImage(src, 0, 0);
    const img = g.getImageData(0, 0, c.width, c.height), d = img.data;
    const a = deg * Math.PI / 180, cos = Math.cos(a), sin = Math.sin(a);
    const m = [0.213 + cos * 0.787 - sin * 0.213, 0.715 - cos * 0.715 - sin * 0.715, 0.072 - cos * 0.072 + sin * 0.928,
               0.213 - cos * 0.213 + sin * 0.143, 0.715 + cos * 0.285 + sin * 0.140, 0.072 - cos * 0.072 - sin * 0.283,
               0.213 - cos * 0.213 - sin * 0.787, 0.715 - cos * 0.715 + sin * 0.715, 0.072 + cos * 0.928 + sin * 0.072];
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i], gg = d[i + 1], b = d[i + 2];
      d[i]     = Math.max(0, Math.min(255, m[0] * r + m[1] * gg + m[2] * b));
      d[i + 1] = Math.max(0, Math.min(255, m[3] * r + m[4] * gg + m[5] * b));
      d[i + 2] = Math.max(0, Math.min(255, m[6] * r + m[7] * gg + m[8] * b));
    }
    g.putImageData(img, 0, 0);
    return c;
  }
  // 取得某隻小狗要用的 sheet 名稱（異色版會自動生成）
  function dogSheetName(id, shiny) {
    const base = 'dog_' + id;
    if (!CONFIG.SHINY_ENABLED) shiny = false;           // 異色功能關閉時一律用原色
    if (!shiny || !Art.dogReady(id)) return base;      // 圖還沒載好時不要先做異色版，不然會一直是佔位圖
    const name = base + '_s';
    if (!sheets[name]) {
      const src = sheets[base];
      register(name, hueRotateCanvas(src.source, 150), src.frames);
      // 閃光點綴
      const g = sheets[name].source.getContext('2d');
      const fw = src.source.width / src.frames, fs = Math.round(fw * 0.17);
      g.font = fs + 'px sans-serif'; g.textAlign = 'center';
      for (let i = 0; i < src.frames; i++) { const m = Art.img('fx_sparkle'); if (m) g.drawImage(m, i * fw + fw * 0.68, fw * 0.12, fw * 0.2, fw * 0.2);  }
      sheets[name].texture.needsUpdate = true;
    }
    return name;
  }

  function init() {
    for (const k in NPCS) drawNpc(k, NPCS[k]);
    for (const k in CROPS) drawCrop(k, CROPS[k].color);
    drawHero();
    drawDog('dog');
    DOGS.forEach(d => drawDog('dog_' + d.id, d));
  }

  return { init, dogSheetName, register, drop, loadSpriteSheet, get, makeCanvas, toTexture };
})();
