// 小狗吃東西的定位：從進食圖（兩格：低頭、抬頭咀嚼）的輪廓量出嘴尖、腳底和兩格之間的位移，任何犬種都不用手填數字。
// 只看圖、算數字，不碰畫面和存檔。用的地方在 homeui.js 的 useItem()、drawDog()。
const HomeEat = (() => {
  const N = 192, memo = new Map();
  // 量不準的犬種才寫在這裡：id: { mx, my }（單位是圖高，原點在每格左上角）
  const FIX = {      // 嘴前面有長耳朵或前腳、輪廓分不出來的
    papillon_daisy: { mx: 0.742, my: 0.93 }, beagle_spring: { mx: 0.72, my: 0.906 }, cocker_cherry: { mx: 0.812, my: 0.898 },
    cocker_caramel: { mx: 0.72, my: 0.885 }, frenchie_penguin: { mx: 0.715, my: 0.867 }, spirit_sun: { mx: 0.703, my: 0.867 },
    malamute_aurora: { mx: 0.812, my: 0.906 }, schnauzer_tulip: { mx: 0.797, my: 0.859 }, shiba_rain: { mx: 0.78, my: 0.776 },
    akita_leaf: { mx: 0.76, my: 0.906 }, moon_dog: { mx: 0.775, my: 0.898 }, fox_three: { mx: 0.785, my: 0.906 },
    pomeranian_pinecone: { mx: 0.775, my: 0.885 }, pug_bee: { mx: 0.705, my: 0.906 }, qilin_crimson: { mx: 0.775, my: 0.911 },
    bernese_barrel: { mx: 0.735, my: 0.89 }, beagle_acorn: { mx: 0.74, my: 0.9 }, clockwork_astral: { mx: 0.75, my: 0.898 },
    rainbow_hound: { mx: 0.74, my: 0.905 }
  };
  // px＝兩格並排的 RGBA（寬 N*2、高 N）。回傳都以圖高為 1：
  //   mx、my 低頭那格的嘴巴最低點；foot 腳底線；dx、dy 第二格要平移多少，後半身才和第一格對齊；lift 第二格的嘴已經離開碗
  function measure(px, id) {
    const op = (f, x, y) => px[(y * N * 2 + f * N + x) * 4 + 3] > 100;
    const scan = f => { const bot = new Array(N).fill(-1), top = new Array(N).fill(N); let L = N, R = -1; for (let x = 0; x < N; x++) for (let y = 0; y < N; y++) if (op(f, x, y)) { bot[x] = y; top[x] = Math.min(top[x], y); L = Math.min(L, x); R = Math.max(R, x); } return { bot, top, L, R }; };
    const a = scan(0), b = scan(1), w = a.R - a.L + 1; if (w < 20) return null;
    const foot = s => { let m = 0; for (let x = s.L; x < s.L + w * 0.7; x++) m = Math.max(m, s.bot[x]); return m; }, fa = foot(a), fb = foot(b);
    // 嘴巴：從最前面往後掃輪廓下緣，第一個往下凸的地方；遇到往回縮（嘴和前腳之間的空隙）就停；離地太高的是耳朵，略過
    let my = -1, x0 = 0, x1 = 0; for (let x = a.R; x > a.R - w * 0.3; x--) { const v = a.bot[x]; if (v > my) { my = v; x1 = x; } if (v >= my - 1) x0 = x; if (v < my - 3 && my > fa - N * 0.15) break; }
    // 後半身對齊：比兩格左半邊的重疊
    let best = -1, dx = 0; const half = Math.round(a.L + w * 0.45);
    for (let s = -14; s <= 14; s++) { let n = 0, u = 0; for (let x = Math.max(0, a.L - 6); x < half; x += 1) for (let y = Math.round(fa - w * 0.55); y <= fa; y += 2) { const xx = x - s, yy = y + fb - fa, p = y >= 0 && op(0, x, y), q = xx >= 0 && xx < N && yy >= 0 && yy < N && op(1, xx, yy); if (p && q) n++; if (p || q) u++; } if (n / u > best) { best = n / u; dx = s; } }
    const r = { mx: (x0 + x1) / 2 / N, my: my / N, foot: fa / N, dx: dx / N, dy: (fa - fb) / N, fit: best };
    Object.assign(r, FIX[id]);
    let low = 0; for (let x = Math.round((r.mx - r.dx + 0.01) * N); x < N; x++) low = Math.max(low, b.bot[x]);
    r.lift = low / N + r.dy < r.my - 0.05; return r;      // 第二格嘴有沒有離開碗
  }
  function of(id, im) {
    if (memo.has(id)) return memo.get(id); let r = null;
    try { const c = document.createElement('canvas'); c.width = N * 2; c.height = N; const g = c.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, N * 2, N); r = measure(g.getImageData(0, 0, N * 2, N).data, id); } catch (e) { /* 讀不到像素就用一般站位 */ }
    memo.set(id, r); return r;
  }
  return { N, of, measure, FIX };
})();
