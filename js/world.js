// 2.5D 場景：Three.js 等距（正交）攝影機 + 3D 地板 + Billboard 角色
// 四張地圖：畜牧區、莊園（農田、狗屋、小屋）、森林溪流（瀑布釣魚、巡山）、村莊市集。鏡頭跟著主角走。
const World = (() => {
  const L = CONFIG.LAYOUT, F = L.farm;
  const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
  const VILLAGE_OFF = V3(240, 0, -240), FOREST_OFF = V3(-240, 0, 240);
  const VO = VILLAGE_OFF, FO = FOREST_OFF;
  let renderer, scene, camera, sun, ambient, grassMat, forestGrassMat = null;
  const treeMats = [], waterMats = [];
  const TREE_SEASON = ['tree_spring', 'tree_summer', 'tree_autumn', 'tree_winter'];
  let curSeason = 0;
  let container;
  const farmTiles = [];
  const actors = {};          // hero, dog
  let displayHour = CONFIG.DAY_START;
  let targetHour = CONFIG.DAY_START;
  const clock = new THREE.Clock();
  const CAM_DIST = 30;
  let viewSize = 19;
  let area = 'farm';          // farm | forest | village | ranch
  let elderTree = null;       // 千年巨木：主角走到後面時變半透明
  let shoalMat = null;        // 森林岸邊的淺水，顏色跟著季節
  let shadowDirty = true; const shadowFocus = V3(0, 0, 0);
  const focus = V3(0, 0, 0);  // 鏡頭看的位置（跟著主角平滑移動）
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const fieldHalf = { x: (F.cols * F.tile + 0.5) / 2, z: (F.rows * F.tile + 0.5) / 2 };
  // 預設站位
  const LP = {   // 森林可被佈局檔（Layout）覆蓋的位置（相對森林中心）
    dock: Layout.pos('forest', 'dock', -2.4, -12), trail: Layout.pos('forest', 'trail', -19, 1), fexit: Layout.pos('forest', 'exit', 0, 21)
  };
  // 碰撞體：佈局檔有指定就用佈局檔的，否則用預設（def＝{kind:'rect'|'circle', ...}）
  function addCol(A, m, id, def, ox = 0, oz = 0) {
    const c = Layout.col(m, id, ox, oz) || def;
    if (!c || c.kind === 'none') return;
    (c.kind === 'rect' ? A.rects : A.circles).push(c);
  }
  const SPOTS = {
    home:     V3(L.home.x, 0, L.home.z),
    farm:     V3(F.x + fieldHalf.x + 0.6, 0, F.z + 0.5),
    gate:     V3(L.gate.x, 0, L.gate.z + 2.0),
    doghouse: V3(L.doghouse.x + 1.8, 0, L.doghouse.z + 0.8),
    dogBoard: V3(L.doghouse.x - 2.7, 0, L.doghouse.z + 1.1),
    sign:     V3(L.sign.x - 1.8, 0, L.sign.z),
    stream:   V3(FO.x + LP.dock.x, 0, FO.z + LP.dock.z - 0.4),     // 瀑布潭碼頭
    trail:    V3(FO.x + LP.trail.x, 0, FO.z + LP.trail.z),        // 巡山步道
    fexit:    V3(FO.x + LP.fexit.x, 0, FO.z + LP.fexit.z - 0.8),          // 森林出口
    vexit:    V3(VO.x + VILLAGE_LAYOUT.exit.x, 0, VO.z + VILLAGE_LAYOUT.exit.z)      // 村莊出口
  };

  // ---------- 小工具 ----------
  function mat(color) { return new THREE.MeshLambertMaterial({ color }); }
  function shadowed(mesh) { mesh.castShadow = true; mesh.receiveShadow = true; return mesh; }
  function lerpColor(a, b, t) { return new THREE.Color(a).lerp(new THREE.Color(b), t); }
  function rng(seed) {
    return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  }
  function add(mesh) { scene.add(mesh); return mesh; }
  function box(w, h, d, color, x, y, z, shadow = true) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
    m.position.set(x, y, z);
    if (shadow) shadowed(m); else m.receiveShadow = true;
    return add(m);
  }
  function distSeg(px, pz, a, b) {
    const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz;
    const t = l2 ? clamp(((px - a.x) * dx + (pz - a.z) * dz) / l2, 0, 1) : 0;
    return Math.hypot(px - (a.x + dx * t), pz - (a.z + dz * t));
  }
  // ---------- 立牌的日夜明暗 ----------
  // 立牌（Sprite）不受燈光影響，所以由這裡統一上色：每組共用同一個 Color，applyLighting 改一次全部生效
  const DAY_WHITE = new THREE.Color(0xffffff);
  const TINTS = {   // 群組 -> 入夜後的顏色
    scene: { c: new THREE.Color(0xffffff), night: new THREE.Color(0x5f6cae) },     // 樹、草、裝飾
    town:  { c: new THREE.Color(0xffffff), night: new THREE.Color(0x8d8cc0) },     // 房屋、攤位（村莊有燈，稍亮）
    actor: { c: new THREE.Color(0xffffff), night: new THREE.Color(0xb4b6e2) },     // 主角、村民、小狗（要看得清楚）
    // 樹的四種色調（同一張圖也不會每棵一模一樣）
    tree0: { c: new THREE.Color(), night: new THREE.Color(0x5f6cae), base: new THREE.Color(1, 1, 1) },
    tree1: { c: new THREE.Color(), night: new THREE.Color(0x5f6cae), base: new THREE.Color(0.84, 0.92, 0.84) },
    tree2: { c: new THREE.Color(), night: new THREE.Color(0x5f6cae), base: new THREE.Color(1, 0.93, 0.8) },
    tree3: { c: new THREE.Color(), night: new THREE.Color(0x5f6cae), base: new THREE.Color(0.76, 0.87, 0.82) }
  };
  const glowHalos = [];       // 路燈光暈與地面光圈
  // glow＝true：貼圖裡明亮的黃色（燈罩）不變暗
  function lit(material, group = 'scene', glow = false) {
    material.color = TINTS[group].c;
    if (glow) {
      material.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n{ vec3 px = sampledDiffuseColor.rgb; float g = step(0.88, px.r) * smoothstep(0.62, 0.78, px.g) * step(px.b, 0.62); diffuseColor.rgb = mix(diffuseColor.rgb, px, g); }'); };
      material.customProgramCacheKey = () => 'glow';
    }
    return material;
  }
  const litGroup = code => /^(house_|stall_|village_|farm_house)/.test(code) ? 'town' : 'scene';
  const isGlow = code => /^(deco_lamp|sign_village|sign_farm|town_tree_winter)$/.test(code);
  let haloTex = null;
  // 燈的光暈：hy＝燈的高度；ground＝地面光圈半徑
  function addHalo(x, z, hy, size, ground, parent, color = 0xffc873) {
    if (!haloTex) {
      const c = Assets.makeCanvas(128, 128), g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gr.addColorStop(0, 'rgba(255,255,255,.9)'); gr.addColorStop(0.35, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 128, 128); haloTex = Assets.toTexture(c);
    }
    const opt = { map: haloTex, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 };
    const k = 1.5;
    if (size) { const s = new THREE.Sprite(new THREE.SpriteMaterial(opt)); s.scale.set(size, size, 1); s.position.set(x + k, hy + 0.95 * k, z + k); s.visible = false; (parent || scene).add(s); glowHalos.push({ o: s, max: 0.6 }); }
    if (ground) { const m = new THREE.Mesh(new THREE.PlaneGeometry(ground * 2, ground * 2), new THREE.MeshBasicMaterial(opt)); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.16, z); m.visible = false; m.userData.keep = true; m.renderOrder = -1; (parent || scene).add(m); glowHalos.push({ o: m, max: 0.95 }); }
  }
  function applyNight(n) {
    for (const k in TINTS) { TINTS[k].c.copy(DAY_WHITE).lerp(TINTS[k].night, n); if (TINTS[k].base) TINTS[k].c.multiply(TINTS[k].base); }
    glowHalos.forEach(h => { h.o.visible = n > 0.02; h.o.material.opacity = h.max * n; });
  }

  // ---------- 平鋪材質 ----------
  // 依「世界座標」重算 UV（tile＝一張圖蓋幾格），相鄰或重疊的地面花紋會自然接起來
  const tileCache = {};
  function tileTex(code) {
    const sh = Assets.get(code); if (!sh) return null;
    if (!tileCache[code]) {
      const t = sh.texture.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 1); t.offset.set(0, 0);
      t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; t.needsUpdate = true; tileCache[code] = t;
    }
    return tileCache[code];
  }
  function worldUV(mesh, tile) {
    mesh.updateMatrixWorld(true);
    const g = mesh.geometry, p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, v = V3(0, 0, 0), m = V3(0, 0, 0);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld); m.fromBufferAttribute(n, i).transformDirection(mesh.matrixWorld);
      const ax = Math.abs(m.x), ay = Math.abs(m.y), az = Math.abs(m.z);
      if (ay >= ax && ay >= az) uv.setXY(i, v.x / tile, -v.z / tile); else if (az >= ax) uv.setXY(i, v.x / tile, v.y / tile); else uv.setXY(i, v.z / tile, v.y / tile);
    }
    uv.needsUpdate = true;
  }
  // 有美術就貼上材質（tint 用來壓低白天光照造成的過曝），沒有就維持原本的色塊
  function tiled(mesh, code, tile, tint = 0xffffff) {
    const t = tileTex(code); if (!t) return mesh;
    worldUV(mesh, tile); mesh.material.map = t; mesh.material.color.set(tint); mesh.material.needsUpdate = true;
    return mesh;
  }
  const TINT = { path: 0xd8d4cc, village: 0xc4c8c0, plaza: 0xd0d0d0, cliff: 0xc8c4c0, water: 0xc2c2c2 };
  const WATER_SEASON = ['forest_water_spring', 'forest_water_summer', 'forest_water_autumn', 'forest_water_winter'];
  const flowerSprites = [];
  // ---------- 換季材質／立牌 ----------
  function S4(p) { return ['spring', 'summer', 'autumn', 'winter'].map(k => p + k); }
  const GRASS4 = S4('ground_grass_'), VGRASS4 = ['village_ground', 'village_ground', 'village_ground_autumn', 'village_ground_winter'];
  const DIRT4 = ['path_dirt', 'path_dirt', 'path_dirt', 'path_dirt_winter'];
  const GRASS_TINT = 'grass', VGRASS_TINT = 'vgrass';
  const DIRT_TINT = 'dirt';
  // 草地與泥土路的目標色（春夏秋冬）：不管材質圖畫得深或淺，都會自動調到這個平均色。想改地面顏色改這裡
  const TARGET = {
    grass: [[129, 162, 57], [101, 137, 47], [179, 150, 77], [165, 183, 175]],
    vgrass: [[145, 176, 67], [120, 160, 60], [182, 163, 77], [169, 184, 167]],
    yard: [[198, 176, 142], [192, 172, 138], [190, 162, 126], [178, 176, 178]],
    dirt: [[181, 138, 97], [176, 135, 93], [176, 138, 98], [160, 134, 122]]
  };
  // 只調低畜牧區秋草的亮度，讓小鴨和淺色小狗的輪廓與草地分開。
  TARGET.ranchGrass=TARGET.grass.map((rgb,i)=>i===2?rgb.map(v=>v*.8):rgb);
  const groundAverages = new WeakMap();
  function groundAverage(image) {
    if (groundAverages.has(image)) return groundAverages.get(image);
    // 瀏覽器縮小圖片和縮小畫布的取樣方式不同，沿用原本的畫布取色，只保留平均值。
    const source = Assets.makeCanvas(image.width, image.height);
    source.getContext('2d').drawImage(image, 0, 0);
    const c = Assets.makeCanvas(16, 16), g = c.getContext('2d'), sum = [0, 0, 0]; g.imageSmoothingQuality = 'high';
    g.drawImage(source, 0, 0, 16, 16); const px = g.getImageData(0, 0, 16, 16).data;
    for (let i = 0; i < px.length; i += 4) for (let k = 0; k < 3; k++) sum[k] += px[i + k] / 256;
    groundAverages.set(image, sum);
    return sum;
  }
  function autoTint(code, target) {
    const sum = groundAverage(Assets.get(code).texture.image);
    return target.map((v, k) => clamp(v / Math.max(sum[k], 1), 0.5, 2.4));
  }
  const seasonMats = [], seasonSprites = [], bobbers = [], wintersOff = [], decals = [];
  function seasonal(mesh, codes, tile, tints, k = 1) {       // 缺任何一季就不啟用，維持原本做法
    if (!codes.every(Art.have)) return false;
    worldUV(mesh, tile);
    if (!seasonMats.some(m => m.mat === mesh.material)) seasonMats.push({ mat: mesh.material, codes, target: TARGET[tints], tints: [], k });
    return true;
  }
  function applySeasonArt(i) {
    seasonMats.forEach(m => {
      const t = tileTex(m.codes[i]); if (!t) return;      // 這一季的圖還在下載：先沿用原本的，載好會再呼叫一次
      if (!m.tints[i]) m.tints[i] = autoTint(m.codes[i], m.target[i]).map(v => v * m.k);
      m.mat.map = t; m.mat.color.setRGB(...m.tints[i]); m.mat.needsUpdate = true;
    });
    seasonSprites.forEach(o => { const sh = Assets.get(o.codes[i]); if (!sh) return; o.sp.material.map = sh.texture; o.sp.material.needsUpdate = true; });      // 巨木的冬季圖在 f3 包，載好會再呼叫一次
    wintersOff.forEach(sp => { sp.visible = i !== 3; });
    decals.forEach(d => { if (d.only !== undefined) d.m.visible = d.only === i; else if (d.noWinter) d.m.visible = i !== 3; });
  }
  // 場景小物：有圖才放。r＝碰撞半徑（0＝可以走過去）；位置已被佔用就不放（例如套用了自訂佈局）
  const NO_WINTER = ['forest_bluebell', 'forest_mushroom_big', 'deco_flowers', 'river_iris', 'river_lilypad', 'deco_mushroom', 'deco_grass_tall', 'farm_sunflower_row', 'farm_lavender_row', 'farm_duck', 'farm_chicks', 'farm_lamb', 'farm_dog_pool', 'farm_watering_can', 'farm_clothesline'].filter(c => !Art.have(c + '_winter'));
  function prop(name, code, x, z, width, r = 0, mirror = false, force = false) {
    const A = areas[name], four = code === 'town_tree' ? S4('town_tree_') : null;
    if (four ? !four.every(c => Assets.get(c)) : !Assets.get(code)) return null;
    if (!force && blockedIn(name, x, z)) return null;
    const sp = artSprite(four ? four[0] : code, x, z, width, null, !four && mirror, name==='ranch' && force);
    if (four) seasonSprites.push({ sp, codes: four });
    if (code === 'deco_lamp') addHalo(x, z, 2.3, 2.4, 3.2);
    if (NO_WINTER.includes(code)) wintersOff.push(sp);
    if (r > 0) A.circles.push({ x, z, r });
    return sp;
  }
  // 隨機散佈小物。list：[代號, 寬, 碰撞半徑, 數量]
  function scatter(name, seed, list, spot, ok, gap = 1.1) {
    const R = rng(seed), used = [];
    list.forEach(([code, w, r, n]) => {
      for (let i = 0, k = 0; i < 400 && k < n; i++) {
        const [x, z] = spot(R), q = 0.88 + R() * 0.28, mir = R() < 0.5;
        if (!ok(x, z) || !roomFor(name, x, z, Math.max(0.35, r)) || used.some(u => Math.hypot(u[0] - x, u[1] - z) < gap)) continue;
        if (prop(name, code, x, z, w * q, r, mir)) used.push([x, z]);
        k++;
      }
    });
  }
  // 小花叢：有美術時約每兩朵小球換成一叢，冬天不顯示
  function flower(x, z, r, color, n) {
    if (Assets.get('deco_flowers')) { if (n % 2 === 0) flowerSprites.push(artSprite('deco_flowers', x, z, 0.75 + (n % 3) * 0.12, null, n % 4 === 0)); return; }
    const f = new THREE.Mesh(new THREE.SphereGeometry(r, 6, 5), mat(color)); f.position.set(x, r + 0.01, z); scene.add(f);
  }
  // 石頭／倒木：有美術就用立牌取代 3D 佔位
  const rockArt = (mesh, x, z, r, mirror) => { if (artSprite('deco_rock', x, z, r * 2.9, null, mirror)) mesh.visible = false; };
  const logArt = (mesh, x, z, sc, mirror) => { if (artSprite('deco_log', x, z, 1.9 * sc, null, mirror)) mesh.visible = false; };

  // ---------- 自然邊緣的地面 ----------
  // 平滑雜訊（-1~1），同一位置永遠一樣
  const hash2 = (x, y) => { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); };
  function noise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y), f = t => t * t * (3 - 2 * t), u = f(x - xi), v = f(y - yi);
    return ((hash2(xi, yi) * (1 - u) + hash2(xi + 1, yi) * u) * (1 - v) + (hash2(xi, yi + 1) * (1 - u) + hash2(xi + 1, yi + 1) * u) * v) * 2 - 1;
  }
  function softMesh(pos, alpha, index, material, order) {
    const g = new THREE.BufferGeometry(), n = alpha.length, nor = new Float32Array(n * 3), col = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) { nor[i * 3 + 1] = 1; col.set([1, 1, 1, alpha[i]], i * 4); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 4)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); g.setIndex(index);
    material.transparent = true; material.vertexColors = true; material.depthWrite = false; material.side = THREE.DoubleSide; singleLayer(material);
    const m = new THREE.Mesh(g, material); m.receiveShadow = true; m.renderOrder = order; scene.add(m); return m;
  }
  // 沿曲線的帶狀面：hw＝半寬，feather＝邊緣淡出寬度，jit＝邊緣不規則程度
  function ribbon(points, hw, material, { y = 0.03, feather = 0.45, jit = 0.28, order = -5, fade = true } = {}) {
    const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal'), len = curve.getLength(), n = Math.max(4, Math.ceil(len / 0.3)), P = curve.getSpacedPoints(n);
    const pos = [], al = [], idx = [];
    P.forEach((p, i) => {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(n, i + 1)], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l;
      const wl = hw * (1 + jit * (0.7 * noise(p.x * 0.8 + 3, p.z * 0.8) + 0.45 * noise(p.x * 2.3, p.z * 2.3 + 5))), wr = hw * (1 + jit * (0.7 * noise(p.x * 0.8 - 40, p.z * 0.8 + 17) + 0.45 * noise(p.x * 2.3 + 60, p.z * 2.3))), e = fade ? Math.min(1, i / 2, (n - i) / 2) : 1;
      [[-wl, 0], [-Math.max(0.05, wl - feather), e], [Math.max(0.05, wr - feather), e], [wr, 0]].forEach(([o, q]) => { pos.push(p.x + nx * o, y, p.z + nz * o); al.push(q); });
      if (i) for (let k = 0; k < 3; k++) { const u = (i - 1) * 4 + k, v = i * 4 + k; idx.push(u, u + 1, v, u + 1, v + 1, v); }
    });
    return softMesh(pos, al, idx, material, order);
  }
  // 不規則的一塊：rx、rz 半徑；a＝中央不透明度
  function blob(cx, cz, rx, rz, material, { y = 0.025, feather = 0.35, jit = 0.18, order = -6, a = 1, seed = 0 } = {}) {
    const pos = [cx, y, cz], al = [a], idx = [], N = 40;
    for (let i = 0; i <= N; i++) {
      const t = i / N * Math.PI * 2, q = 1 + jit * noise(Math.cos(t) * 1.7 + seed, Math.sin(t) * 1.7 + seed * 1.3), c = Math.cos(t) * q, sn = Math.sin(t) * q;
      pos.push(cx + c * rx * (1 - feather), y, cz + sn * rz * (1 - feather)); al.push(a); pos.push(cx + c * rx, y, cz + sn * rz); al.push(0);
      if (i) { const p = i * 2 - 1, r = i * 2 + 1; idx.push(0, r, p, p, r, p + 1, p + 1, r, r + 1); }
    }
    return softMesh(pos, al, idx, material, order);
  }
  // 打散草地的重複花紋：同一張圖用三種擺法（原樣、左右鏡像、錯位）依雜訊混用；鏡頭拉遠時再降低細節對比
  const groundFar = { value: 0.3 };
  function breakTiling(material) {
    material.onBeforeCompile = sh => {
      sh.uniforms.uFar = groundFar;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform float uFar;
float gH(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float gN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(gH(i), gH(i + vec2(1.0, 0.0)), f.x), mix(gH(i + vec2(0.0, 1.0)), gH(i + vec2(1.0, 1.0)), f.x), f.y); }`)
        .replace('#include <map_fragment>', `#ifdef USE_MAP
  vec2 gU = vec2(-vUv.y, -vUv.x) * 0.87 + vec2(0.37, 0.61), gW = vUv * 1.13 + vec2(0.53, 0.29);
  float n1 = smoothstep(0.40, 0.60, gN(vUv * 1.7 + 3.0) * 0.8 + gN(vUv * 6.0) * 0.2), n2 = smoothstep(0.52, 0.68, gN(vUv * 1.3 + 40.0) * 0.8 + gN(vUv * 5.0 + 9.0) * 0.2);
  vec4 gC = mix(mix(texture2D(map, vUv), texture2D(map, gU), n1), texture2D(map, gW), n2);
  vec3 gA = texture2D(map, vUv, 7.0).rgb;
  vec3 gD = clamp(gC.rgb - gA, vec3(-0.19), vec3(0.23 - 0.11 * uFar));
  diffuseColor.rgb *= gA + gD * (0.75 - uFar * 0.42);
#endif`);
    };
    material.customProgramCacheKey = () => 'ground';
  }
  // 一整片連續的草地：沒有邊緣與厚度，用大範圍的明暗起伏打散重複花紋
  function bigGround(cx, cz, material, codes, tints, k = 1, y = 0, size = 260, dz = 0) {
    const g = new THREE.PlaneGeometry(size, size, 104, 104); g.rotateX(-Math.PI / 2); g.translate(cx, y, cz + dz);
    const p = g.attributes.position, col = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), v = 0.97 + 0.045 * noise(x * 0.085, z * 0.085) + 0.025 * noise(x * 0.27 + 9, z * 0.27), w = 0.017 * noise(x * 0.12 + 50, z * 0.12);
      col.set([v + w, v, v - w], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); material.vertexColors = true;
    const m = new THREE.Mesh(g, material); m.receiveShadow = true; scene.add(m);
    if (!seasonal(m, codes, 7, tints, k) && Assets.get(codes[0])) tiled(m, codes[0], 7, 0xc8c8c8);
    breakTiling(material);
    // 以正交投影反推地面可見範圍，只提交相交列，邊界多留一整列。
    // 沿用原索引、頂點顏色、UV 與材質。其他鏡頭或接近平視時繪製全圖。
    const pv = new THREE.Matrix4();
    const rows = g.parameters.heightSegments, stride = g.parameters.widthSegments * 6;
    m.onBeforeRender = (_, scene, cam) => {
      const e = pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).elements;
      const det = e[0]*e[9] - e[1]*e[8];
      if (!cam.isOrthographicCamera || Math.abs(det) < 1e-9) {
        g.setDrawRange(0, Infinity);
        return;
      }
      const centerZ = (e[1]*(e[12]+y*e[4]) - e[0]*(e[13]+y*e[5])) / det;
      const half = (Math.abs(e[0])+Math.abs(e[1])) / Math.abs(det);
      const row = (centerZ - cz - dz) * rows / size + rows / 2;
      const span = half * rows / size + 1;
      const first = clamp(Math.floor(row-span), 0, rows);
      const end = clamp(Math.ceil(row+span), 0, rows);
      g.setDrawRange(first * stride, (end-first) * stride);
    };
    return m;
  }
  // 草地上的泥土／碎石斑塊，讓地面有「草和石頭」的層次
  let patchMats = null;
  function patches(name, seed, n, spot, ok) {
    if (!patchMats) patchMats = { dirt: new THREE.MeshLambertMaterial({ color: 0xcaa26c }), stone: new THREE.MeshLambertMaterial({ color: 0xd8cbb0 }) };
    const R = rng(seed);
    for (let i = 0, k = 0; i < n * 6 && k < n; i++) {
      const [x, z] = spot(R), big = 0.8 + R() * 1.7, stone = !Art.have('decal_pebbles') && R() < 0.55, a = 0.18 + R() * 0.2, sd = R() * 90;
      if (!ok(x, z) || blockedIn(name, x, z)) continue;
      const m = blob(x, z, big * 1.25, big, stone ? patchMats.stone : patchMats.dirt, { a, feather: 0.6, jit: 0.4, seed: sd, y: 0.012, order: -8 });
      if (stone) tiled(m, 'river_bank', 3.2, 0xc4c2be); else if (!seasonal(m, DIRT4, 4, DIRT_TINT)) tiled(m, 'path_dirt', 4, TINT.path);
      k++;
    }
  }
  // 地面貼花（碎石、泥土、落葉）：平貼地面的圖，同一種合併成一次繪製。only＝只在某一季顯示
  function decalSet(name, code, seed, n, spot, ok, [w0, w1], { only, noWinter, tint = 0xffffff, order = -7, gap = 2.6, opacity = 1 } = {}) {
    if (!Art.have(code)) return false;
    const R = rng(seed), used = [], o = new THREE.Object3D(), mtl = new THREE.MeshLambertMaterial({ transparent: true, depthWrite: false, color: tint, opacity });
    for (let i = 0; i < n * 8 && used.length < n; i++) { const [x, z] = spot(R); if (!ok(x, z) || blockedIn(name, x, z) || used.some(u => Math.hypot(u[0] - x, u[1] - z) < gap)) continue; used.push([x, z, w0 + R() * (w1 - w0), R() * 6.28]); }
    if (!used.length) return true;
    const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2);
    const m = new THREE.InstancedMesh(g, mtl, used.length); m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = order;
    used.forEach(([x, z, w, a], i) => { o.position.set(x, 0.016 + i * 0.0001, z); o.rotation.y = a; o.scale.set(w, 1, w); o.updateMatrix(); m.setMatrixAt(i, o.matrix); });
    const paint = () => { mtl.map = Assets.get(code).texture; mtl.needsUpdate = true; };
    if (Assets.get(code)) paint(); else { mtl.opacity = 0; Art.needSeason(only).then(k => { if (k) { mtl.opacity = opacity; paint(); } }); }
    scene.add(m); m.userData.keep = true; decals.push({ m, only, noWinter }); return true;
  }
  // 一張地圖的貼花：碎石、泥土各一批，秋天的落葉落在樹旁
  function groundDecals(name, seed, n, spot, ok) {
    decalSet(name, 'decal_pebbles', seed, Math.round(n * 0.55), spot, ok, [1.3, 2.3], { tint: 0xd8d2c8, opacity: 0.66 });
    decalSet(name, 'decal_dirt', seed + 2, Math.round(n * 0.3), spot, ok, [2.4, 4.2], { tint: new THREE.Color(1.22, 1.16, 0.9), order: -8, gap: 5, noWinter: true, opacity: 0.56 });
    const T = areas[name].treeSp.map(t => t.userData.tree).filter(t => t.kind.id !== 'pine');
    if (T.length) decalSet(name, 'decal_leaves', seed + 1, n, R => { const t = T[Math.floor(R() * T.length)], a = R() * 6.28, d = 0.9 + R() * 1.3; return [t.x + Math.cos(a) * d, t.z + Math.sin(a) * d]; }, () => true, [1.5, 2.6], { only: 2, tint: 0xe0dcd4, gap: 1.8 });
  }
  // 小路：微微彎曲、邊緣不規則，路邊長草、散落小石頭
  function pathBetween(a, b, color = 0xd9bf8f, w = 2.0, road = false) {
    const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz) || 1, n = Math.max(2, Math.round(len / 4)), P = [];
    const bend = road ? 0 : Math.min(0.9, len * 0.06);
    for (let i = 0; i <= n; i++) { const t = i / n, o = bend * noise(a.x + i * 0.8, a.z + 5) * Math.sin(Math.PI * t); P.push(V3(a.x + dx * t - dz / len * o, 0, a.z + dz * t + dx / len * o)); }
    const m = ribbon(P, w / 2, mat(color), road ? { feather: 0.16, jit: 0.14, order: -5 } : { feather: 0.5, jit: 0.5 });
    if (road && Assets.get('village_road')) tiled(m, 'village_road', 5, 0xc0beba);
    else if (!seasonal(m, DIRT4, 4, DIRT_TINT)) tiled(m, 'path_dirt', 4, TINT.path);
    const R = rng(Math.round(a.x * 31 + b.z * 17) | 0);
    for (let d = 1; d < len - 1; d += road ? 2.6 : 1.25) {
      const sd = R() < 0.5 ? -1 : 1, off = sd * (w / 2 + (road ? 0.35 : 0.05) + R() * 0.5), t = d / len, x = a.x + dx * t - dz / len * off, z = a.z + dz * t + dx / len * off, q = R();
      if (q < 0.7) artSprite('deco_grass_tuft', x, z, 0.5 + R() * 0.4, null, R() < 0.5); else if (!road) artSprite('deco_rock', x, z, 0.4 + R() * 0.45, null, R() < 0.5);
    }
    return m;
  }

  // ---------- 地圖與碰撞 ----------
  // 每張地圖：bounds（可走範圍）、rects / circles / ells（障礙）、frees（障礙裡挖出的可走區，例如碼頭）、occ（會遮住角色的大型建築）
  const areas = {};
  // 農莊美術的占地（farm_art.js）。看不見的時候（冬天收起來的花、戲水池）就不擋路
  function hitPoly(o, x, z) {
    if (!o.sp.visible || x < o.b[0] || x > o.b[1] || z < o.b[2] || z > o.b[3]) return false;
    if (o.r) return (x - o.x) ** 2 + (z - o.z) ** 2 < o.r * o.r;
    let inside = false; const P = o.p; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) inside = !inside;
    return inside;
  }
  function newArea(name, bounds) {
    return (areas[name] = { name, bounds, rects: [], circles: [], ells: [], frees: [], occ: [], trees: [], treeSp: [], decor: [], polys: [], keep: [], spOf: {}, coarse: null, fine: null });
  }
  // 這個位置能不能站：只擋看得見的東西，空地與道路都能走
  function blockedIn(name, x, z, staticOnly = false) {
    const A = areas[name], b = A.bounds;
    if (x < b[0] || x > b[1] || z < b[2] || z > b[3]) return true;
    for (const r of A.frees) if (Math.abs(x - r.x) < r.hx && Math.abs(z - r.z) < r.hz) return false;
    for (const r of A.rects) {
      if (r.rot) { const dx = x - r.x, dz = z - r.z, c = Math.cos(r.rot), sn = Math.sin(r.rot); if (Math.abs(dx * c + dz * sn) < r.hx && Math.abs(-dx * sn + dz * c) < r.hz) return true; }   // 旋轉過的矩形（佈局檔）
      else if (Math.abs(x - r.x) < r.hx && Math.abs(z - r.z) < r.hz) return true;
    }
    for (const c of A.circles) { const dx = x - c.x, dz = z - c.z; if (dx * dx + dz * dz < c.r * c.r) return true; }
    for (const o of A.polys) if ((!staticOnly || !o.sp.userData.roaming) && hitPoly(o, x, z)) return true;
    for (const e of A.ells) { const dx = (x - e.x) / e.rx, dz = (z - e.z) / e.rz; if (dx * dx + dz * dz < 1) return true; }
    return false;
  }
  const blocked = (x, z) => blockedIn(area, x, z);
  const kept = (name, x, z) => areas[name].keep.some(k => (x - k[0]) ** 2 + (z - k[1]) ** 2 < k[2] * k[2]);
  // 這個點周圍 margin 內都沒東西（放樹、花用）
  function roomFor(name, x, z, margin) {
    if (blockedIn(name, x, z) || kept(name, x, z)) return false;
    for (let k = 0; k < 8; k++) if (blockedIn(name, x + Math.cos(k * 0.785) * margin, z + Math.sin(k * 0.785) * margin)) return false;
    return true;
  }

  const trees = [];
  // 樹種：有圖的才會用到。之後補上 tree_oak_*、tree_birch_*、tree_willow_*、tree_pine（_snow）就會自動混進來，不用改程式
  const TREE_KINDS = [
    { id: 'base', codes: TREE_SEASON, h: 3.6, weight: 0.45 },
    { id: 'oak', codes: S4('tree_oak_'), h: 4.8, weight: 1.2 },
    { id: 'birch', codes: S4('tree_birch_'), h: 4.8, weight: 1 },
    { id: 'pine', codes: ['tree_pine', 'tree_pine', 'tree_pine', 'tree_pine_snow'], h: 5.4, weight: 1 },
    { id: 'willow', codes: S4('tree_willow_'), h: 5.8, weight: 0, river: 1 },
    { id: 'young', codes: S4('tree_young_'), h: 2.9, weight: 0.45 },
    { id: 'fruit', codes: S4('tree_apple_'), h: 3.8, weight: 0 }      // 果園的蘋果樹，沒有圖時用 base
  ];
  const treeMatCache = {};
  function treeMat(kind, mirror, tone, faded) {
    const key = [kind.id, +mirror, tone, +faded].join();
    if (!treeMatCache[key]) {
      const m = lit(new THREE.SpriteMaterial({ transparent: true, alphaTest: 0.05 }), 'tree' + tone);
      if (faded) { m.opacity = 0.2; m.depthWrite = false; }
      m.userData = { kind, mirror }; seasonTree(m); treeMatCache[key] = m;
    }
    return treeMatCache[key];
  }
  function seasonTree(m) { const k = m.userData.kind.codes, sh = Assets.get(k[curSeason]) || (!m.map && k.map(c => Assets.get(c)).find(Boolean)); if (!sh) return; const t = sh.texture; m.map = m.userData.mirror ? mirrorTex(t) : t; m.needsUpdate = true; }
  const kindOK = k => k.codes.every(Art.have);
  function fixKinds() { TREE_KINDS.forEach(k => { if (k.id === 'pine' && !Art.have('tree_pine_snow')) k.codes = Array(4).fill('tree_pine'); }); }      // 積雪松樹還沒有圖時，冬天先用一般松樹
  function pickKind(x, z, river) {
    const ks = TREE_KINDS.filter(k => kindOK(k) && (river ? k.river || k.weight : k.weight)); if (!ks.length) return null;
    // 同一片林子以某種樹為主，看起來比平均混雜自然
    const v = (noise(x * 0.09 + 20, z * 0.09) + 1) / 2 * 0.65 + hash2(x, z) * 0.35, tot = ks.reduce((a, k) => a + (river && k.river ? 3 : k.weight), 0);
    let t = v * tot; for (const k of ks) { t -= river && k.river ? 3 : k.weight; if (t <= 0) return k; } return ks[ks.length - 1];
  }
  // solid＝false：只有畫面（邊界外的樹林、岩壁上的樹），不算碰撞
  function makeTree(A, x, z, scale = 1, rr = 0, mirror = false, { solid = true, y = 0, river = false, id = '' } = {}) {
    const kind = (id && (TREE_KINDS.find(k => k.id === id && kindOK(k)) || id === 'fruit' && TREE_KINDS[0])) || pickKind(x, z, river);
    if (kind) {
      const mir = solid && Layout.treesExplicit(A.name) ? mirror : hash2(x + 3, z) < 0.5, tone = kind.id === 'fruit' ? 0 : Math.floor(hash2(x, z + 7) * 4);
      const sp = new THREE.Sprite(treeMat(kind, mir, tone, false));
      sp.userData.tree = { kind, mir, tone, x, z, h: kind.h * scale };
      sp.center.set(0.5, 0.04); const h = kind.h * scale; sp.scale.set(h, h, 1);
      const k = 1.4; sp.position.set(x + k, y + 0.95 * k, z + k); sp.updateMatrix(); sp.matrixAutoUpdate = false;
      sp.userData.staticShadow = 1;
      scene.add(sp); if (!y) A.treeSp.push(sp);
    } else {
      const g = new THREE.Group(), trunk = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.28, 1.2, 8), mat(0x7b5230))); trunk.position.y = 0.6; g.add(trunk);
      const leafMat = mat(0x4fae56); treeMats.push(leafMat);
      for (let i = 0; i < 3; i++) { const cone = shadowed(new THREE.Mesh(new THREE.ConeGeometry(1.15 - i * 0.28, 1.3, 9), leafMat)); cone.position.y = 1.5 + i * 0.75; g.add(cone); }
      g.position.set(x, y, z); g.scale.setScalar(scale); scene.add(g);
    }
    if (!solid) return;
    const c = { x, z, r: rr > 0 ? rr : 0.45 * scale };      // 碰撞用（只有樹幹那麼大；佈局檔可指定半徑）
    A.circles.push(c); A.trees.push(c); trees.push(c);
  }
  // 擋住主角的樹變半透明：用樹圖的透明度逐點比對，只有枝葉真的蓋到主角身上才淡出；離開後慢慢恢復
  const FADE_TO = 0.34, treeMask = {};
  let fadeT = 0; const fading = new Set();
  function maskOf(kind) {
    return artMask(kind.codes[curSeason]);
  }
  function artMask(code) {
    const sh = Assets.get(code); if (!sh) return null;
    if (!treeMask[code]) { const c = Assets.makeCanvas(48, 48), g = c.getContext('2d'); g.drawImage(sh.texture.image, 0, 0, 48, 48); const d = g.getImageData(0, 0, 48, 48).data, a = new Uint8Array(48 * 48); for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3] > 110 ? 1 : 0; treeMask[code] = a; }
    return treeMask[code];
  }
  // 主角身體被這棵樹蓋住的比例（grow＝把身體範圍放大，用來判斷「已經離開」）
  function coverage(t, p, grow) {
    const ds = t.x + t.z - p.x - p.z, du = (t.x - t.z - p.x + p.z) * 0.707; if (ds <= 0.1 || ds * 0.3945 > t.h + 0.5 || Math.abs(du) > t.h * 0.5 + 1) return 0;
    const M = maskOf(t.kind); if (!M) { lastTreeArea = null; return 0; }
    let n = 0;
    for (let i = 0; i < 5; i++) for (let k = 0; k < 7; k++) {
      const px = (i / 4 - 0.5) * (0.8 + grow * 2), py = 0.15 - grow + k / 6 * (1.95 + grow * 2);
      let X = (px - du) / t.h + 0.5; const Y = (py + ds * 0.3945) / t.h + 0.04; if (t.mir) X = 1 - X;
      if (X >= 0 && X < 1 && Y > 0 && Y < 1 && M[Math.floor((1 - Y) * 47.99) * 48 + Math.floor(X * 48)]) n++;
    }
    return n / 35;
  }
  let lastTreeArea, treeX, treeZ;
  function fadeTrees(dt) {
    const A = areas[area], p = actors.hero.root.position; if (!A) return;
    if ((fadeT -= dt) <= 0) {
      fadeT = 0.08;
      const stationary = lastTreeArea === A && treeX === p.x && treeZ === p.z;
      lastTreeArea = A; treeX = p.x; treeZ = p.z;
      if (!stationary) for (const sp of A.treeSp) {
        const t = sp.userData.tree, on = t.want ? coverage(t, p, 0.3) > 0 : coverage(t, p, 0) >= 0.17;      // 進出門檻不同，站在邊界不會閃
        if (on === !!t.want) continue;
        lastTreeArea = null; // 下一輪仍須檢查淡入淡出的不同門檻
        t.want = on;
        if (on && !fading.has(sp)) { const base = treeMat(t.kind, t.mir, t.tone, false), m = base.clone(); m.userData = base.userData; m.color = base.color; m.depthWrite = false; t.op = 1; sp.material = m; fading.add(sp); }
      }
    }
    fading.forEach(sp => {
      const t = sp.userData.tree, goal = t.want ? FADE_TO : 1; t.op += (goal - t.op) * Math.min(1, dt * (t.want ? 7 : 4));
      if (!t.want && t.op > 0.985) { sp.material.dispose(); sp.material = treeMat(t.kind, t.mir, t.tone, false); fading.delete(sp); return; }
      sp.material.opacity = t.op;
    });
  }
  // 可走範圍外的樹林：取代地圖邊緣。靠鏡頭的兩側（南、東）先放矮灌木，免得擋住主角
  function forestBelt(A, seed, skip) {
    const R = rng(seed), [x0, x1, z0, z1] = A.bounds, D = 19, st = 2.75;
    const hides = (x, z, h) => A.keep.some(k => { const ds = x + z - k[0] - k[1]; return ds > 0 && ds * 0.3945 < h && Math.abs(x - z - k[0] + k[1]) * 0.7071 < h * 0.36; });      // 會擋住農莊擺設的位置不種大樹
    for (let x = x0 - D; x <= x1 + D; x += st) for (let z = z0 - D; z <= z1 + D; z += st) {
      const px = x + (R() - 0.5) * 2, pz = z + (R() - 0.5) * 2, sc = 1.05 + R() * 0.5, q = R();
      const out = Math.max(x0 - px, px - x1, z0 - pz, pz - z1); if (out < 0.4 || skip(px, pz)) continue;
      const near = Math.max(px - x1, pz - z1);
      if (near > 0 && (near < 3.6 || hides(px, pz, 5.4 * sc)) && Math.max(x0 - px, z0 - pz) < 0) {
        if (q < 0.42) artSprite('river_bush', px, pz, 1.5 + q * 1.6, null, q < 0.2); else if (q < 0.75) artSprite('deco_grass_tuft', px, pz, 0.8, null, q < 0.6); else artSprite('deco_rock', px, pz, 0.7 + q * 0.6, null, q < 0.88);
        continue;
      }
      makeTree(A, px, pz, sc, 0, false, { solid: false });
    }
  }

  function labelSprite(text, sx = 3, font = 30) {
    const c = Assets.makeCanvas(256, 64), g = c.getContext('2d'), F = `bold ${font}px sans-serif`;
    g.font = F;
    const parts = Art.split(text).map(p => { const im = p.code && (Art.img(p.code)||Art.img(Art.EMOJI[p.text])); return { im, text: p.text, w: im ? font * 1.35 : g.measureText(p.text).width }; }), tw = parts.reduce((a, p) => a + p.w, 0), w = tw + 30, W = Math.max(256, Math.ceil(w) + 8), mid = W / 2;
    if (W > 256) c.width = W;                      // 字比較長時加寬底圖，不然左右會被切掉
    g.font = F; g.textBaseline = 'middle'; g.fillStyle = 'rgba(255,248,232,.85)';
    g.beginPath(); g.roundRect ? g.roundRect(mid - w / 2, 8, w, 48, 14) : g.rect(mid - w / 2, 8, w, 48); g.fill();
    g.fillStyle = '#4a3a26'; g.textAlign = 'left'; let tx = mid - tw / 2;
    parts.forEach(p => { if (p.im) { const k = font * 1.3 / Math.max(p.im.naturalWidth, p.im.naturalHeight), iw = p.im.naturalWidth * k, ih = p.im.naturalHeight * k; g.drawImage(p.im, tx + (p.w - iw) / 2, 32 - ih / 2, iw, ih); } else g.fillText(p.text, tx, 33); tx += p.w; });
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: Assets.toTexture(c), transparent: true, depthTest: false }));
    s.scale.set(sx * W / 256, sx / 4, 1);
    s.renderOrder = 10;
    return s;
  }
  const labels = []; let labelsOn = true;
  function setLabels(v) { labelsOn = v; labels.forEach(s => { s.visible = v; }); }
  function addLabel(text, x, y, z) { const s = labelSprite(text); s.position.set(x, y, z); scene.add(s); labels.push(s); s.visible = labelsOn; return s; }

  // 美術插槽：如果有這個代號的美術（art_drop 放進去後由 build_art.py 做進 art_data.js），就畫成立牌（Billboard），回傳 sprite；沒有就回傳 null，呼叫端畫佔位 3D。
  // width＝世界座標寬度（高度依圖的比例），腳底在地面。parent 預設是場景。
  const mirrorCache = new Map();
  function mirrorTex(tex) {       // 左右鏡像的貼圖（Sprite 不吃負縮放，所以用 repeat=-1）
    let t = mirrorCache.get(tex);
    if (!t) { t = tex.clone(); t.repeat.x = -1; t.offset.x = 1; t.needsUpdate = true; mirrorCache.set(tex, t); }
    return t;
  }
  const spriteMats = {};
  // 斜放的大東西（穀倉、拱門、推車…）整張圖用同一個前後會排錯：照 farm_art.js 的接地線，把每一段推到自己踩的位置。只改深度，畫面位置不變
  const artGeo = {};
  function footGeometry(code, mirror, w) {
    const D = FARM_ART[code], key = code + mirror + w; if (artGeo[key]) return artGeo[key];
    const pos = [], uv = [], lift = [], idx = [], X = u => mirror ? 1 - u : u, at = v => -1.4887 * v * w;      // 地面上往後退多少，深度就退多少（鏡頭角度固定）
    const quad = (u0, u1, v0, v1, d00, d10, d01, d11, l0 = 0, l1 = 0) => { const n = lift.length; [[u0, v0, d00, l0], [u1, v0, d10, l1], [u0, v1, d01, l0], [u1, v1, d11, l1]].forEach(([u, v, d, l]) => { pos.push(X(u) - 0.5, v - 0.5, at(d)); uv.push(X(u), v); lift.push(l * w); }); idx.push(n, n + 1, n + 2, n + 2, n + 1, n + 3); };
    if (D.cells) D.cells.forEach(([u0, u1, v0, v1, a, b = a]) => quad(u0, u1, v0 + 0.04, v1 + 0.04, a, a, b, b)); else D.line.slice(1).forEach(([u, d], i) => { const [p, q] = D.line[i]; quad(p, u, 0, 1, q, d, q, d, q, d); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('lift', new THREE.Float32BufferAttribute(lift, 1)); g.setIndex(idx);
    g.computeBoundingSphere();
    // lift 已乘過物件寬度，Three 再乘最大軸時不能重複放大。保留原圖幾何供 Three 拾取。
    const rise = lift.reduce((v,l) => Math.max(v,Math.abs(l)),0) / Math.max(1,w);
    g.userData.shadowRise = rise;
    g.userData.originalRadius = g.boundingSphere.radius + g.boundingSphere.center.length();
    fitShadow(g);
    g.boundingSphere.center.set(0,0,0);
    return artGeo[key] = g;
  }
  // 立牌的每個格子都是單層平面，鏡像仍須雙面可見，但不需分兩次提交正反面。
  function slant(m) { m.side = THREE.DoubleSide; singleLayer(m); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('mvPosition.xy += rotatedPosition;', 'mvPosition.xy += rotatedPosition; mvPosition.z += position.z;'); }; m.customProgramCacheKey = () => 'slant'; return m; }
  // 占地換算成地圖座標：畫面往右 1 格＝(x+0.707, z-0.707)；在地面上，畫面往上 1 格＝(x-1.267, z-1.267)
  function artFoot(A, code, x, z, w, mirror, sp) {
    const D = FARM_ART[code]; if (!D) return;
    const at = (u, v) => { const U = ((mirror ? 1 - u : u) - 0.5) * w * 0.7071, V = v * w * 1.2674; return [x + U - V, z - U - V]; };
    if (D.cells) A.keep.push([...at(0.5, 0.14), w * 0.56]); else for (let u = 0.08; u < 1; u += 0.12) { const i = D.line.findIndex(q => q[0] >= u), [p, q] = [D.line[Math.max(0, i - 1)], D.line[i]], v = q[0] > p[0] ? p[1] + (q[1] - p[1]) * (u - p[0]) / (q[0] - p[0]) : q[1]; A.keep.push([...at(u, v), 0.55]); }      // 腳邊不撒野花、雜草
    if (!D.foot) return;
    D.foot.forEach(f => { if (typeof f[0] === 'number') { const [cx, cz] = at(f[0], f[1]), r = f[2]; A.polys.push({ x: cx, z: cz, r, sp, b: [cx - r, cx + r, cz - r, cz + r] }); } else { const p = f.map(q => at(...q)), xs = p.map(q => q[0]), zs = p.map(q => q[1]); A.polys.push({ p, sp, b: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] }); } });
  }
  // 冬季版：有「代號_winter」的圖就在冬天自動換上，不用改程式
  const winterArt = [], winterDone = {};
  function updateCampfire() {
    const i = Math.floor(performance.now()/120) % 6;
    const frame = Assets.get('forest_flame'+i+(winterOn ? '_winter' : ''));
    if (!frame) return;
    for (const w of winterArt) if (w.code === 'forest_campfire') {
      const tex = w.mirror ? mirrorTex(frame.texture) : frame.texture;
      if (w.m.map !== tex) w.m.map = tex;
    }
  }
  let winterOn = false;
  function applyWinter(on) {
    winterOn = on;
    winterArt.forEach(w => { const sh = on && Assets.get(w.code + '_winter'), t = sh ? w.tile ? tileTex(w.code + '_winter') : (w.mirror ? mirrorTex(sh.texture) : sh.texture) : w.base; if (w.m.map !== t) { w.m.map = t; w.m.needsUpdate = true; } });
    const ha = World._houseArt; if (ha) { const pick = (c, d) => { const sh = on && Assets.get(c); return sh ? (ha.mirror ? mirrorTex(sh.texture) : sh.texture) : d; }; ha.dayNow = pick((ha.code || 'farm_house') + '_winter', ha.day); ha.nightNow = pick((ha.code || 'farm_house') + '_night_winter', ha.night); }
  }
  // 住宅升級後，牧場上的小屋換成新外觀。圖另外打包，住進去才載入；還沒有圖就維持原本的小屋。只換圖和大小，碰撞、門口、玩家排的佈局都不動
  const HOUSE = { house: ['farm_house_medium', 'e2', 6.4], large: ['farm_house_large', 'e3', 7.4] };
  let houseWant = 'farm_house';
  async function setHouse(type) {
    const H = HOUSE[type === 'large' && !Art.have('farm_house_large') ? 'house' : type], ha = World._houseArt, code = H ? H[0] : 'farm_house'; if (!ha || houseWant === code) return; houseWant = code; if (H && (!Art.have(code) || !await Art.need(H[1]).catch(() => false))) { if (houseWant === code) houseWant = ''; if (!Art.have(code)) houseWant = code; return; } if (houseWant !== code) return;
    const tex = c => { const sh = Assets.get(c); return sh ? (ha.mirror ? mirrorTex(sh.texture) : sh.texture) : null; }, sh = Assets.get(code), w = H ? H[2] : 5.6; if (!sh) return; const old = ha.sp.scale.clone(), M = ha.sp.material, dark = !!ha.night && (M.map === ha.night || M.map === ha.nightNow);
    ha.code = code; ha.day = tex(code); ha.night = tex(code + '_night') || ha.day; ha.sp.scale.set(w, w / sh.aspect, 1); if (FARM_ART[code]) { const g = ha.sp.geometry; ha.sp.geometry = footGeometry(code, !!ha.mirror, w); ha.sp.children.forEach(m => { if (m.geometry === g) m.geometry = ha.sp.geometry; }); } ha.sp.children.forEach(m => { m.position.x *= old.x / w; m.position.y *= old.y / ha.sp.scale.y; }); applyWinter(winterOn); M.map = dark ? ha.nightNow || ha.night : ha.dayNow || ha.day; M.needsUpdate = true;      // 馬上換，不等下一次更新光線
  }
  // 立牌沿鏡頭推前過，投影要從原本的腳底出發。共用平面和材質，直接取當前季節或動畫格的透明度。
  // LIGHT_KEYS 的最低仰角決定投影向量長度上界，水平側移最多 20。
  const minElevation = Math.min(...LIGHT_KEYS.map(k => k.el));
  const shadowReach = Math.hypot(20, Math.SQRT2 * (12 - 4 * minElevation)) * .8 / (6 + 16 * minElevation);
  const shadowPlane = new THREE.PlaneGeometry(1, 1);
  // 投影會超出原平面的邊界，預留清晨與傍晚的長影。
  shadowPlane.boundingSphere = new THREE.Sphere(V3(0, 0, 0), 2);
  const shadowInk = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: {
      image: { value: null }, frame: { value: new THREE.Vector4() },
      size: { value: new THREE.Vector2() }, anchor: { value: new THREE.Vector2() },
      direction: { value: new THREE.Vector2() }, strength: { value: 0 },
      heightScale: { value: 1 }, cliffEdge: { value: 0 }
    },
    vertexShader: `
      uniform vec4 frame;
      uniform vec2 size, anchor, direction;
      uniform float heightScale, cliffEdge;
      #ifdef BATCH_SHADOW
        attribute vec3 origin;
        attribute vec4 footprint;
      #endif
      attribute float lift;      // 斜放的物件：這一段的接地處比圖底高多少（沒有就是 0）
      varying float edgeDistance;
      varying vec2 texCoord;
      void main() {
        texCoord = uv * frame.xy + frame.zw;
        #ifdef BATCH_SHADOW
          vec2 local = (uv - footprint.zw) * footprint.xy;
          vec3 base = origin;
        #else
          vec2 local = (uv - anchor) * size; local.y = (local.y - lift) * heightScale;
          vec3 base = modelMatrix[3].xyz; base.xz -= lift * 1.2674;
        #endif
        vec2 ground = base.xz + vec2(0.7071, -0.7071) * local.x + direction * local.y;
        edgeDistance = base.y > 1.0 ? cliffEdge - ground.y : 1.0;
        gl_Position = projectionMatrix * viewMatrix * vec4(ground.x, base.y + 0.055, ground.y, 1.0);
      }`,
    fragmentShader: `
      uniform sampler2D image;
      uniform float strength;
      varying float edgeDistance;
      varying vec2 texCoord;
      void main() {
        float opacity = strength * texture2D(image, texCoord).a * smoothstep(0.0, 0.45, edgeDistance);
        gl_FragColor = vec4(0.10, 0.08, 0.18, opacity);
      }`
  });
  shadowInk.forceSinglePass = true;
  // 同貼圖的樹木與地面小物共用一次繪圖。時間只改光線方向，換季或重建場景才更新位置。
  const batchInk = new THREE.ShaderMaterial({
    defines: { BATCH_SHADOW: 1 }, uniforms: shadowInk.uniforms,
    vertexShader: shadowInk.vertexShader, fragmentShader: shadowInk.fragmentShader,
    transparent: true, depthWrite: false, side: THREE.DoubleSide
  });
  batchInk.forceSinglePass = true;
  const shadowBatches = new THREE.Group();
  shadowBatches.matrixAutoUpdate = false;
  let clipShadows = false;
  function singleLayer(material) {
    material.userData.singleLayer = true;
    material.forceSinglePass = clipShadows;
    return material;
  }
  function setShadowClipping(enabled) {
    if (enabled === clipShadows) return;
    clipShadows = enabled;
    scene.traverse(o => {
      if (o.material?.userData?.singleLayer) o.material.forceSinglePass = enabled;
      if (o.userData.projectedShadow) o.frustumCulled = enabled;
    });
  }
  let batchesDirty = true;
  function bindShadowTexture(material, tex) {
    const u = material.uniforms;
    u.image.value = tex;
    u.frame.value.set(tex.repeat.x, tex.repeat.y, tex.offset.x, tex.offset.y);
    material.uniformsNeedUpdate = true;
  }
  function updateShadowBatches() {
    shadowBatches.visible = shadowInk.visible;
    if (!batchesDirty || !shadowBatches.visible) return;
    batchesDirty = false;
    for (const mesh of shadowBatches.children) mesh.geometry.dispose();
    shadowBatches.clear();
    const groups = new Map();
    areaGroup[area].traverseVisible(sp => {
      if (!sp.userData.staticShadow) return;
      const tex = sp.material.map;
      if (!groups.has(tex)) groups.set(tex, []);
      groups.get(tex).push(sp);
    });
    const pos = new THREE.Vector3();
    for (const [tex, sprites] of groups) {
      const origins = new Float32Array(sprites.length * 3);
      const footprints = new Float32Array(sprites.length * 4);
      sprites.forEach((sp, i) => {
        sp.getWorldPosition(pos);
        pos.x -= DEPTH_BIAS;
        pos.y -= 0.95 * DEPTH_BIAS;
        pos.z -= DEPTH_BIAS;
        pos.toArray(origins, i * 3);
        footprints.set([sp.scale.x, sp.scale.y * sp.userData.staticShadow,
          sp.center.x, sp.center.y + (sp.userData.tree ? 0 : 0.035)], i * 4);
      });
      const geometry = new THREE.InstancedBufferGeometry();
      geometry.setIndex(shadowPlane.index.clone());
      geometry.setAttribute('position', shadowPlane.attributes.position.clone());
      geometry.setAttribute('uv', shadowPlane.attributes.uv.clone());
      geometry.setAttribute('origin', new THREE.InstancedBufferAttribute(origins, 3));
      geometry.setAttribute('footprint', new THREE.InstancedBufferAttribute(footprints, 4));
      geometry.instanceCount = sprites.length;
      const mesh = new THREE.Mesh(geometry, batchInk);
      // 著色器把單位平面搬到每個實例的腳底，依全組位置及最長影子建立保守範圍。
      const bounds = new THREE.Box3();
      for (let i=0;i<sprites.length;i++) {
        const j=i*4;
        const dx=Math.abs(footprints[j])*Math.max(Math.abs(footprints[j+2]),Math.abs(1-footprints[j+2]));
        const dy=Math.abs(footprints[j+1])*Math.max(Math.abs(footprints[j+3]),Math.abs(1-footprints[j+3]));
        const radius=dx+shadowReach*dy+.06;
        pos.fromArray(origins,i*3);
        bounds.expandByPoint(pos.addScalar(-radius));
        bounds.expandByPoint(pos.addScalar(2*radius));
      }
      geometry.boundingSphere=bounds.getBoundingSphere(new THREE.Sphere());
      mesh.userData.projectedShadow = true;
      mesh.frustumCulled = clipShadows;
      mesh.renderOrder = -2;
      mesh.onBeforeRender = () => bindShadowTexture(batchInk, tex);
      // 實例位置已寫入 origin，整組的世界矩陣固定為單位矩陣。
      mesh.matrixAutoUpdate = false;
      shadowBatches.add(mesh);
    }
  }
  function addSunShadow(sp, { actorRoot, heightScale = 1, inset = 0, bias = DEPTH_BIAS } = {}) {
    const own = sp.geometry.attributes.lift && !sp.userData.cells, mesh = new THREE.Mesh(own ? sp.geometry : shadowPlane, shadowInk);
    if (own) {
      mesh.userData.projectedShadow = true;
      mesh.frustumCulled = clipShadows;
    }
    mesh.renderOrder = -2;
    if (actorRoot) {
      mesh.scale.setScalar(sp.scale.y);
      actorRoot.add(mesh);
    } else {
      mesh.position.set(-bias / sp.scale.x, -0.95 * bias / sp.scale.y, -bias);
      sp.add(mesh);
    }
    mesh.onBeforeRender = () => {
      const u = shadowInk.uniforms;
      bindShadowTexture(shadowInk, sp.material.map);
      u.size.value.set(sp.scale.x, sp.scale.y);
      u.anchor.value.copy(sp.center);
      u.anchor.value.y += inset;
      u.heightScale.value = heightScale;
    };
  }

  function artSprite(code, x, z, width, parent, mirror, ranchFixture = false) {
    const sh = Assets.get(code); if (!sh) return null;
    const own = ranchFixture || mobileFarmArt.test(code) || /^(farm_house|farm_doghouse|forest_dock|forest_elder|town_tree)/.test(code), key = code + (mirror ? '|m' : '');     // 會個別換圖的不共用
    const group = ranchFixture && /^(farm_|sign_)/.test(code) ? 'town' : litGroup(code);
    const material = (!own && spriteMats[key]) || lit(new THREE.SpriteMaterial({ map: mirror ? mirrorTex(sh.texture) : sh.texture, transparent: true, alphaTest: 0.05 }), group, isGlow(code));
    if (FARM_ART[code] && (own || !spriteMats[key])) slant(material);
    if (!own) spriteMats[key] = material;
    if (!winterArt.some(w => w.m === material) && !/^(farm_house|town_tree)/.test(code) && Art.have(code + '_winter')) winterArt.push({ m: material, code, mirror, base: material.map });
    const sp = new THREE.Sprite(material);
    sp.center.set(0.5, 0.04); sp.userData.mirror = !!mirror; if (FARM_ART[code]) { sp.geometry = footGeometry(code, !!mirror, width); sp.userData.cells = !!FARM_ART[code].cells; }
    sp.scale.set(width, width / sh.aspect, 1);
    const k = 1.4;                       // 同角色：沿攝影機方向推前，避免被地面切到
    sp.position.set(x + k, 0.95 * k, z + k);
    // 場景物件預設投影。低矮擺設的圖也包含俯視可見的頂面，縮短投影以貼近底座。
    if (code !== 'waterfall_splash' && code !== 'waterfall_mist' && !/^forest_(vines|bridge|step_stone)/.test(code)) {
      let heightScale = 1;
      if (/^(forest_dock|river_lilypad|river_boat|village_stage)/.test(code)) heightScale = 0.38;
      else if (/^farm_(duck|dog_pool)/.test(code)) heightScale = 0.3;
      else if (/^(deco_rock|deco_log|deco_grass|deco_flowers|river_stones|river_driftwood|town_flowerbed|farm_dog_bowl|farm_(gazebo|barn|water_trough|pond_bench|firewood|hay_bale|apple_crates|picnic_set|lavender_row|sunflower_row|dog_tunnel|hay_cart|wheelbarrow))/.test(code)) heightScale = 0.65;
      // 房屋和攤位的基座有透視深度，讓影子起點落在屋簷下。
      const inset = /^(house_|farm_house|farm_doghouse|deco_cabin|stall_)/.test(code) ? 0.12 : 0.035;
      if (/^(deco_(rock|grass|log|flowers|bush|stump|mushroom)|river_(bush|fern|reeds|stones)|town_tree|forest_elder|forest_bluebell)/.test(code)) {
        sp.userData.staticShadow = heightScale;
      } else addSunShadow(sp, { heightScale, inset });
    }
    (parent || scene).add(sp);
    return sp;
  }

  // ================= 莊園裝飾（在鐵匠鋪買了才會出現）=================
  let doghouseGroup = null, decoState = {}, bulbMat = null;
  const decoObjs = {};
  const FOUNTAIN = Layout.pos('farm', 'fountain', 17, -7), BENCH = Layout.pos('farm', 'bench', -9, 9.5);
  const LAMPS = [0.2, 0.45, 0.7].map(t => [L.home.x + (L.gate.x - L.home.x) * t + 1.9, L.home.z + (L.gate.z - L.home.z) * t]).concat([[15, 7.4], [24, 7.4], [33, 7.6], [3.2, -26], [-7, 3.4]]).map(([x, z], i) => { const p = Layout.pos('farm', 'lamp_' + i, x, z); return [p.x, p.z]; });
  function decoCols(id, kind, def) {      // 裝飾的碰撞體（佈局檔可覆蓋；買了才會生效）
    const c = Layout.col('farm', id);
    if (!c) return [[kind, def]];
    return c.kind === 'none' ? [] : [[c.kind, c]];
  }
  function buildDecoObjects() {
    const A = areas.farm, L2 = L.doghouse;
    const grp = (id, cols, label) => { const g = new THREE.Group(); g.visible = false; g.userData.keep = true; scene.add(g); decoObjs[id] = { g, cols, built: false, label }; return g; };
    const bx = (g, w, h, d, c, x, y, z) => { const m = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c))); m.position.set(x, y, z); g.add(m); return m; };
    // 長椅
    let g = grp('bench', decoCols('bench', 'rect', { x: BENCH.x, z: BENCH.z, hx: 1.1, hz: 0.45 }));
    bx(g, 2.0, 0.12, 0.6, 0xb98652, BENCH.x, 0.5, BENCH.z); bx(g, 2.0, 0.5, 0.1, 0xa8743f, BENCH.x, 0.85, BENCH.z - 0.28);
    [[-0.85, -0.2], [0.85, -0.2], [-0.85, 0.2], [0.85, 0.2]].forEach(([dx, dz]) => bx(g, 0.1, 0.5, 0.1, 0x6b4426, BENCH.x + dx, 0.25, BENCH.z + dz));
    // 原木小狗屋
    g = grp('cabin', []);
    bx(g, 2.1, 1.3, 1.9, 0xb07a45, L2.x, 0.65, L2.z);
    for (let i = 0; i < 4; i++) bx(g, 2.2, 0.08, 0.06, 0x8a5a30, L2.x, 0.2 + i * 0.3, L2.z + 0.97);
    const cr = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.01, 1.6, 1.0, 4), mat(0x5a3a2a))); cr.rotation.y = Math.PI / 4; cr.scale.set(1.15, 1, 1.05); cr.position.set(L2.x, 1.8, L2.z); g.add(cr);
    bx(g, 0.3, 0.7, 0.3, 0x6b6b6b, L2.x + 0.6, 2.05, L2.z - 0.3);
    const cd = new THREE.Mesh(new THREE.CircleGeometry(0.4, 20), new THREE.MeshBasicMaterial({ color: 0x2f1d12 })); cd.position.set(L2.x, 0.5, L2.z + 0.99); g.add(cd);
    // 路燈
    g = grp('lamp', [].concat(...LAMPS.map(([x, z], i) => decoCols('lamp_' + i, 'circle', { x, z, r: 0.3 }))));
    bulbMat = new THREE.MeshBasicMaterial({ color: 0xd8d2b8 });
    LAMPS.forEach(([x, z]) => {
      const p = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 2.3, 8), mat(0x2e2e33))); p.position.set(x, 1.15, z); g.add(p);
      const hd = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 10), bulbMat); hd.position.set(x, 2.4, z); g.add(hd);
      const ar = shadowed(new THREE.Mesh(new THREE.ConeGeometry(0.34, 0.2, 8), mat(0x2e2e33))); ar.position.set(x, 2.68, z); g.add(ar);
    });
    // 許願噴泉
    g = grp('fountain', decoCols('fountain', 'circle', { x: FOUNTAIN.x, z: FOUNTAIN.z, r: 1.75 }));
    const fb = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.8, 0.5, 24), mat(0xbdbdc4))); fb.position.set(FOUNTAIN.x, 0.25, FOUNTAIN.z); g.add(fb);
    const fwm = new THREE.MeshPhongMaterial({ color: 0x59b6ea, transparent: true, opacity: 0.9 }); waterMats.push(fwm);
    const fw = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 1.35, 0.1, 24), fwm); fw.position.set(FOUNTAIN.x, 0.52, FOUNTAIN.z); g.add(fw);
    const pil = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, 1.2, 10), mat(0xcfcfd6))); pil.position.set(FOUNTAIN.x, 1.0, FOUNTAIN.z); g.add(pil);
    const cry = new THREE.Mesh(new THREE.OctahedronGeometry(0.5), new THREE.MeshPhongMaterial({ color: 0x9fe8ff, emissive: 0x4fb8e8, shininess: 100 }));
    cry.position.set(FOUNTAIN.x, 2.0, FOUNTAIN.z); g.add(cry); decoObjs.fountain.crystal = cry;
    addHalo(FOUNTAIN.x, FOUNTAIN.z, 2.0, 0, 4.2, g, 0x6fc4ff);
    const lb = labelSprite('⛲ 許願噴泉', 2.4); lb.position.set(FOUNTAIN.x, Assets.get('deco_fountain') ? 5.4 : 3.4, FOUNTAIN.z); g.add(lb);
    LAMPS.forEach(([x, z]) => addHalo(x, z, 2.3, 2.4, 3.4, decoObjs.lamp.g));
    applyDecoArt();
  }
  // 莊園裝飾的美術（deco_*）：有圖就把該群組的 3D 佔位隱藏，改放立牌；燈光與文字標籤保留
  function applyDecoArt() {
    const put = (id, code, spots, width) => {
      if (!Assets.get(code)) return;
      const g = decoObjs[id].g;
      g.children.forEach(c => { if (c.isMesh && !c.userData.keep) c.visible = false; });
      spots.forEach(([x, z, m]) => artSprite(code, x, z, width, g, Layout.mirror('farm', m)));
    };
    put('bench', 'deco_bench', [[BENCH.x, BENCH.z, 'bench']], 2.6);
    put('cabin', 'deco_cabin', [[L.doghouse.x, L.doghouse.z, 'doghouse']], 3.2);
    put('lamp', 'deco_lamp', LAMPS.map(([x, z], i) => [x, z, 'lamp_' + i]), 1.4);

    put('fountain', 'deco_fountain', [[FOUNTAIN.x, FOUNTAIN.z, 'fountain']], 4.0);
  }
  function syncDeco(d) {
    decoState = d || {};
    const A = areas.farm;
    for (const id in decoObjs) {
      const o = decoObjs[id], on = !!decoState[id];
      o.g.visible = on;
      if (on === o.built) continue;
      o.built = on;
      o.cols.forEach(([kind, c]) => {
        const list = kind === 'rect' ? A.rects : A.circles;
        if (on) list.push(c); else { const i = list.indexOf(c); if (i >= 0) list.splice(i, 1); }
      });
      A.fine = A.coarse = null;                 // 碰撞改了，尋路格子要重算
    }
    if (doghouseGroup) doghouseGroup.visible = !decoState.cabin;
    shadowDirty = true;
  }

  // ================= 莊園 =================
  // 佈局檔裡的樹／石頭／倒木／隱形碰撞（block）。ox/oz＝地圖中心偏移
  function buildExtras(A, m, ox, oz, withTrees) {
    Layout.extras(m).forEach(o => {
      const x = ox + o.x, z = oz + o.z, sc = o.scale || 1, c = o.collider;
      if (o.type === 'tree') { if (withTrees) makeTree(A, x, z, sc, c && c.shape === 'circle' ? c.r : (c && c.shape === 'none' ? 0.001 : 0), Layout.mirror(m, o.id), { id: o.kind }); return; }
      if (o.type === 'decor') {
        const w = o.w || 2, mir = Layout.mirror(m, o.id), sp = prop(m, o.art, x, z, w, 0, mir, true);
        if (sp) {
          A.decor.push(o); A.spOf[o.id] = sp;
          if (m === 'farm') {
            artFoot(A, o.art, x, z, w, mir, sp);
            if (mobileFarmArt.test(o.art)) addFarmAnimal(A, sp, o.art, x, z, w);
            if (o.art === 'farm_beehive') addBees(sp, w, x);
          }
          const cc = Layout.col(m, o.id, ox, oz);
          if (cc && cc.kind !== 'none') (cc.kind === 'rect' ? A.rects : A.circles).push(cc);
        }
        return;
      }
      if (o.type === 'rock') { const k = shadowed(new THREE.Mesh(new THREE.DodecahedronGeometry(0.5 * sc), mat(0x9a9a96))); k.position.set(x, 0.4 * sc, z); scene.add(k); rockArt(k, x, z, 0.5 * sc, Layout.mirror(m, o.id)); }
      if (o.type === 'log') { const lg = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.22 * sc, 0.22 * sc, 1.6 * sc, 8), mat(0x7b5230))); lg.rotation.z = Math.PI / 2; lg.rotation.y = -(o.rot || 0) * Math.PI / 180; lg.position.set(x, 0.22 * sc, z); scene.add(lg); logArt(lg, x, z, sc, Layout.mirror(m, o.id)); }
      const cc = Layout.col(m, o.id, ox, oz);
      if (cc) { if (cc.kind !== 'none') (cc.kind === 'rect' ? A.rects : A.circles).push(cc); }
      else if (o.type === 'rock') A.circles.push({ x, z, r: 0.5 * sc });
      else if (o.type === 'log') { const q = (o.rot || 0) * Math.PI / 180; A.rects.push({ x, z, hx: 0.9 * sc, hz: 0.35 * sc, rot: q }); }
    });
  }

  // 待開墾的土地：圍欄裡還沒擴建到的格子鋪淺色土，放石頭、樹樁、雜草和農具；下一次會擴建到的格子顏色較深、已經整理乾淨。
  // 全部在開場做好一次，擴建時只切換顯示（看不見的就不擋路，見 hitPoly），不影響存檔
  const RESERVE_TOP = FIELD.steps.length - 1;
  // 農具：[代號, x, z, 寬, 擴建到第幾階就收起來, 左右翻轉]，座標從農田的東北角算（往西、往南）
  const RESERVE_PROPS = [['farm_haystack', 13.35, 4, 2.5, 5], ['farm_hay_bale', 12, 9.2, 1.9, 5], ['farm_firewood', 9.2, 9.4, 1.8, 3], ['farm_apple_crates', 6, 10, 1.6, 4], ['farm_hay_cart', 2.4, 9.7, 2.7, 2]];
  let reserve = null;
  function buildReserve(A) {
    const E = F.x + fieldHalf.x, N = F.z - fieldHalf.z, [mc, mr] = FIELD.steps[RESERVE_TOP], T = F.tile, H = [], soil = k => { const m = mat(0xd9bf8f); m.color.multiplyScalar(k); return m; };
    reserve = { items: [], steps: [], clear: soil(0.62), rough: soil(0.8) };
    const strip = (x0, x1, z0, z1, m, o) => { const L = []; for (let k = 0; k <= 8; k++) L.push(V3(x0 + (x1 - x0) * k / 8, 0, (z0 + z1) / 2)); return ribbon(L, (z1 - z0) / 2, m, o); };
    const dirt = (mesh, k) => { if (!seasonal(mesh, DIRT4, 4, DIRT_TINT, k)) tiled(mesh, 'path_dirt', 4, new THREE.Color(TINT.path).multiplyScalar(k)); };
    const base = strip(E - mc * T - 0.9, E + 0.4, N - 0.4, N + mr * T + 0.9, mat(0xd9bf8f), { y: 0.026, feather: 0.4, jit: 0.1, order: -7 }); dirt(base, 1); reserve.base = base;
    const show = (sp, off) => { if (sp) { sp.userData.field = true; reserve.items.push({ sp, off }); } return sp; }, all = FIELD.plots(RESERVE_TOP);
    const solid = (sp, x, z, r) => { if (sp) A.polys.push({ x, z, r, sp, b: [x - r, x + r, z - r, z + r] }); };
    for (let lv = 1, from = FIELD.size(0); lv <= RESERVE_TOP; from = FIELD.size(lv), lv++) {
      const pos = [], al = [], idx = [];      // 同一階的格子合成一片，少畫幾次
      all.slice(from, FIELD.size(lv)).forEach((q, i) => {
        const [x, z] = plotPos(q), h = T / 2 - 0.13, m = strip(x - h, x + h, z - h, z + h, reserve.rough, { feather: 0.12, jit: 0.08, fade: false }), g = m.geometry, b = pos.length / 3, c = g.attributes.color;
        pos.push(...g.attributes.position.array); for (let k = 0; k < c.count; k++) al.push(c.getW(k)); g.index.array.forEach(k => idx.push(k + b)); scene.remove(m); g.dispose();
        const near = RESERVE_PROPS.some(o => Math.hypot(E - o[1] - x, N + o[2] - z) < o[3] * 0.62), t = from + i, k = near || q[1] === 0 ? 4 : (t * 7 + 2) % 6;      // 最北邊一排是稻草人站的地方，只長草
        const put = (code, dx, dz, w, r = 0, flip = false) => { const sp = show(artSprite(code, x + dx, z + dz, w, null, flip), lv - 1); if (r) solid(sp, x + dx, z + dz, r); };
        if (near) return;
        if (k === 0) put('deco_rock', 0, 0, 0.95, 0.35); else if (k === 1) put('deco_stump', 0, 0, 1.2, 0.4); else if (k === 2) { put('deco_grass_tuft', -0.3, 0, 0.95); put('deco_grass_tuft', 0.45, 0.3, 0.7, 0, true); } else if (k === 3) put('deco_rock_b', 0, 0, 1, 0.35); else put('deco_grass_tuft', 0, 0, 0.9, 0, t % 2 === 0);
      });
      const m = softMesh(pos.map((v, i) => i % 3 === 1 ? 0.034 : v), al, idx, reserve.rough, -6); worldUV(m, 4); reserve.steps[lv] = m; H.push(m);
    }
    dirt(H[0], 0.8); reserve.clear.transparent = reserve.clear.vertexColors = true; reserve.clear.depthWrite = false; reserve.clear.side = THREE.DoubleSide; H[0].material = reserve.clear; dirt(H[0], 0.62); H[0].material = reserve.rough;
    RESERVE_PROPS.forEach(([code, dx, dz, w, off, flip]) => { const x = E - dx, z = N + dz, sp = show(artSprite(code, x, z, w, null, !!flip), off); if (sp) artFoot(A, code, x, z, w, !!flip, sp); });
  }
  function syncReserve(level) {
    reserve.base.visible = level < RESERVE_TOP; reserve.steps.forEach((m, lv) => { m.visible = lv > level; m.material = lv === level + 1 ? reserve.clear : reserve.rough; });
    reserve.items.forEach(o => { o.sp.visible = level < o.off; }); batchesDirty = shadowDirty = true;
  }

  // 農田：木框、圍籬、標籤、稻草人和碰撞都依階數（FIELD.steps）重建；田塊與作物只增加、不移動
  let fenceMat = null;      // 農田、牧草地的柵欄共用
  const field = { level: -1, own: null, rect: null, cx: F.x, cz: F.z, hx: 0, hz: 0, crow: null };
  // 東側田埂不隨擴建移位。木枝接在農田場景上，不建立碰撞區或占用田格。
  function buildTwigs(group, east) {
    const root = new THREE.Group();
    root.name = 'shiba-twigs';
    root.userData.keep = true; // 初次建圖時尚未解鎖，保留後續會顯示的木枝與配件。
    root.position.set(east + 0.18, 0, F.z - 1.35);
    group.add(root);
    const wood = mat(0x955328), red = mat(0xe6493e);
    function part(geo, material, x, y, z, lean) {
      const mesh = new THREE.Mesh(geo,material);
      mesh.position.set(x,y,z); mesh.rotation.z = lean;
      root.add(mesh); return mesh;
    }
    part(new THREE.CylinderGeometry(.052,.08,1.22,7),wood,0,.59,0,-.12);
    part(new THREE.CylinderGeometry(.026,.055,.4,6),wood,-.07,.91,0,.58);
    const short = part(new THREE.CylinderGeometry(.05,.074,.83,7),wood,0,.4,.45,.16);
    const stone = part(new THREE.DodecahedronGeometry(.24),mat(0xfff4df),.12,.105,.1,0);
    stone.scale.set(1,.6,.88);
    const knot = part(new THREE.SphereGeometry(.115,8,6),red,.035,.87,0,0);
    const ribbon = part(new THREE.BoxGeometry(.48,.15,.065),red,.27,.815,0,-.25);
    field.twigs = {root,short,stone,knot,ribbon};
    syncTwigs();
  }
  function syncTwigs() {
    const parts = field.twigs;
    if (!parts) return;
    const dog = Game.s && Dogs.owned(Game.s,TwigStory.id);
    const story = dog && TwigStory.status(dog);
    parts.root.position.z=F.z-1.35+(dog?.after?.route===1?F.tile*1.5:0);
    parts.root.visible = !!story && (story.done > 0 || story.stage >= 4);
    parts.short.visible = story?.done === 3;
    parts.stone.visible = story?.decor === 1;
    parts.knot.visible = parts.ribbon.visible = story?.decor === 0;
  }
  const plotPos = ([c, r]) => [F.x + (c - (F.cols - 1) / 2) * F.tile, F.z + (r - (F.rows - 1) / 2) * F.tile];
  function buildField(A, level) {
    if (level === field.level) return;
    const T = F.tile, [cols, rows] = FIELD.steps[level], w = cols * T + 0.5, d = rows * T + 0.5, east = F.x + fieldHalf.x, north = F.z - fieldHalf.z, cx = east - w / 2, cz = north + d / 2;
    if (field.own) { field.own.parent.remove(field.own); field.own.traverse(o => { if (o.geometry && !o.isSprite && o.geometry !== shadowPlane) o.geometry.dispose(); }); }
    const g = field.own = new THREE.Group(); g.userData.field = true;
    buildTwigs(g,east);
    const first = field.level < 0; Object.assign(field, { level, cx, cz, hx: w / 2, hz: d / 2 });
    const frame = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w, 0.18, d), mat(0x9a6b3f)));
    frame.position.set(cx, 0.09, cz); g.add(frame); tiled(frame, 'farm_bed_frame', 3, 0xb4dcff);
    FIELD.plots(level).forEach((p, i) => {
      if (farmTiles[i]) return;
      const [x, z] = plotPos(p), m = new THREE.Mesh(new THREE.BoxGeometry(T - 0.14, 0.12, T - 0.14), mat(0x7a5232));
      m.position.set(x, 0.22, z); m.receiveShadow = true; m.userData.field = true; (first ? scene : areaGroup.farm).add(m); farmTiles.push(m);
    });
    farmTiles.forEach((m, i) => { m.visible = i < FIELD.size(level); });
    const fenceArt = Assets.get('farm_fence');       // build_art 已把圍籬拉正成正面圖，貼在直立面上，由鏡頭產生正確斜度
    if (fenceArt) {
      const n = Math.max(2, Math.round(w / 3.25)), post = 0.1, P = w / (n - (n - 1) * post), pw = P * (1 - post);      // 每段重疊一根木樁的寬度
      for (let i = 0; i < n; i++) {
        const f = new THREE.Mesh(new THREE.PlaneGeometry(P, P / fenceArt.aspect), fenceMat || (fenceMat = singleLayer(lit(new THREE.MeshBasicMaterial({ map: fenceArt.texture, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide })))));
        f.position.set(cx + (i - (n - 1) / 2) * pw, P / fenceArt.aspect / 2, north - 0.1 - i * 0.01); g.add(f);
      }
    } else {
      const fenceMat = mat(0xd8b384), rail = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, 0.1), fenceMat)); rail.position.set(cx, 0.55, north - 0.1); g.add(rail);
    }
    // 碰撞：佈局檔可以微調開局大小的範圍，擴建後依實際大小
    const def = { kind: 'rect', x: cx, z: cz, hx: w / 2 + 0.1, hz: d / 2 + 0.1 }, c = (level === 0 && Layout.col('farm', 'field')) || def;
    A.rects = A.rects.filter(r => r !== field.rect); field.rect = c.kind === 'rect' ? c : null; if (c.kind !== 'none') (c.kind === 'rect' ? A.rects : A.circles).push(c);
    // 擴建範圍內的小草、石頭、灌木清掉
    if (level > 0) {
      const inside = (x, z, m) => Math.abs(x - cx) < w / 2 + m && Math.abs(z - cz) < d / 2 + m;
      A.circles = A.circles.filter(q => q === field.crow || !inside(q.x, q.z, 1.1));
      areaGroup.farm.children.filter(o => o.isSprite && !o.userData.field && !labels.includes(o) && inside(o.position.x - 1.4, o.position.z - 1.4, 1.1)).forEach(o => areaGroup.farm.remove(o));
    }
    // 標籤、稻草人
    if (!field.label) { addLabel('🌾 農田', cx, 1.8, north - 0.6); field.label = labels[labels.length - 1]; } else field.label.position.x = cx;
    A.circles = A.circles.filter(q => q !== field.crow); field.crow = { x: cx - w / 2 - 1.1, z: F.z - 1.4, r: 0.35 }; if (Assets.get('farm_scarecrow')) { artSprite('farm_scarecrow', field.crow.x, field.crow.z, 3.1, g); A.circles.push(field.crow); }
    (first ? scene : areaGroup.farm).add(g);
    if (!reserve) buildReserve(A); syncReserve(level);
    if (!first) { buildCropSprites(); A.fine = A.coarse = null; if (curSeason !== undefined) applySeason(curSeason); shadowDirty = true; if (area === 'farm' && actors.hero && blocked(actors.hero.root.position.x, actors.hero.root.position.z)) unstick(); }
  }
  // 主角離農田邊緣多遠（在裡面是 0）
  const fieldDist = (x, z) => Math.hypot(Math.max(0, Math.abs(x - field.cx) - field.hx), Math.max(0, Math.abs(z - field.cz) - field.hz));

  // 農莊的地形：小路、庭院、池塘、小溪、木柵欄都照 js/farm_map.js 畫
  function buildTerrain(A, M = FARM_MAP) {
    A.brook = [];
    const bank = () => mat(0xe3d3a4), wm = new THREE.MeshLambertMaterial({ color: 0x4aa8e0 }); waterMats.push(wm); wm.emissive.setRGB(0.012, 0.05, 0.075); const flows = [];
    M.streams.forEach(s => {
      const P = s.pts.map(([x, z]) => V3(x, 0, z)), b = ribbon(P, s.w + 0.9, bank(), { y: 0.02, feather: 0.5, jit: 0.3, order: -7 }); tiled(b, 'river_bank', 4, 0xc4c2be); flows.push(ribbon(P, s.w, wm, { y: 0.045, feather: 0.22, jit: 0.16, order: -6 }));
      const c = new THREE.CatmullRomCurve3(P, false, 'centripetal'); c.getSpacedPoints(Math.ceil(c.getLength() / 0.8)).forEach(p => { A.brook.push(p); A.circles.push({ x: p.x, z: p.z, r: s.w + 0.35 }); });
    });
    M.ponds.forEach((e, i) => { tiled(blob(e.x, e.z, e.rx + 1, e.rz + 1, bank(), { y: 0.02, feather: 0.16, jit: 0.16, order: -7, seed: i * 7 }), 'river_bank', 4, 0xc4c2be); flows.push(blob(e.x, e.z, e.rx, e.rz, wm, { y: 0.045, feather: 0.05, jit: 0.14, order: -6, seed: i * 7 })); A.ells.push({ x: e.x, z: e.z, rx: e.rx + 0.5, rz: e.rz + 0.5 }); });
    if (tileTex(WATER_SEASON[0])) { flows.forEach(f => worldUV(f, 5)); wm.userData.tiled = true; }
    M.yards.forEach((e, i) => { const m = blob(e.x, e.z, e.rx, e.rz, mat(0xd9bf8f), { y: 0.024, feather: 0.22, jit: 0.16, order: -6, seed: i * 5 + 2 }), YS = 'farm_yard_stone'; if (!(i === 0 && seasonal(m, [YS, YS, YS, YS + '_winter'], 5, 'yard')) && !seasonal(m, DIRT4, 4, DIRT_TINT)) tiled(m, 'path_dirt', 4, TINT.path); });
    M.paths.forEach(p => pathAlong(p.pts, p.w, M.yards));
    M.fences.forEach(f => f.pts.slice(1).forEach((q, i) => fenceLine(A, ...f.pts[i], ...q)));
    // 池塘上的小碼頭、睡蓮
    M.docks.forEach(d => { const sp = artSprite('forest_dock', d.x, d.z, d.w, null, !!d.flip); if (!sp) return; sp.center.set(0.5, 0.52); sp.renderOrder = -1; sp.material = sp.material.clone(); sp.material.color = TINTS.scene.c; sp.material.depthTest = sp.material.depthWrite = false; A.frees.push({ x: d.x, z: d.z, hx: d.hx, hz: d.hz }); });
    M.floats.forEach(([code, x, z, w, flip], i) => { const sp = prop(A.name, code, x, z, w, 0, !!flip, true); if (sp) bobbers.push({ sp, y: sp.position.y, t: i * 1.3 }); });
  }
  // 順著很多點走的小路
  function pathAlong(pts, w = 2, yards = FARM_MAP.yards) {
    const P = pts.map(([x, z]) => V3(x, 0, z)), m = ribbon(P, w / 2, mat(0xd9bf8f), { feather: 0.5, jit: 0.4 }); if (!seasonal(m, DIRT4, 4, DIRT_TINT)) tiled(m, 'path_dirt', 4, TINT.path);
    const c = new THREE.CatmullRomCurve3(P, false, 'centripetal'), n = Math.ceil(c.getLength() / 1.25), S = c.getSpacedPoints(n), R = rng(Math.round(pts[0][0] * 31 + pts[1][1] * 17) | 0);
    for (let i = 1; i < n; i++) { const a = S[i - 1], b = S[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, off = (R() < 0.5 ? -1 : 1) * (w / 2 + 0.05 + R() * 0.5), x = S[i].x - (b.z - a.z) / l * off, z = S[i].z + (b.x - a.x) / l * off, q = R(); if (yards.some(e => ((x - e.x) / e.rx) ** 2 + ((z - e.z) / e.rz) ** 2 < 0.9)) { R(); R(); } else if (q < 0.7) artSprite('deco_grass_tuft', x, z, 0.5 + R() * 0.4, null, R() < 0.5); else if (q < 0.86) artSprite('deco_rock', x, z, 0.4 + R() * 0.4, null, R() < 0.5); }
  }
  // 木柵欄：沿 x 或 z 走都可以，圖貼在直立面上，斜度由鏡頭產生。和立牌一樣沿鏡頭推前，前後遮擋才對
  // 每段重疊一根木樁，要往柵欄的正面（不是沿著柵欄）逐段錯開，不然重疊處在同一平面，鏡頭一動就會閃
  function fenceLine(A, x0, z0, x1, z1) {
    const art = Assets.get('farm_fence'), len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 2.9)), lap = 0.1, P = len / (n - (n - 1) * lap), step = P * (1 - lap), ux = (x1 - x0) / len, uz = (z1 - z0) / len, k = 1.4; if (!art || len < 0.5) return;
    fenceMat = fenceMat || singleLayer(lit(new THREE.MeshBasicMaterial({ map: art.texture, transparent: true, alphaTest: 0.4, side: THREE.DoubleSide })));
    for (let i = 0; i < n; i++) { const d = P / 2 + i * step, h = Math.min(1.05, P / art.aspect), f = new THREE.Mesh(new THREE.PlaneGeometry(P, h), fenceMat); f.position.set(x0 + ux * d + k + Math.abs(uz) * i * 0.01, h / 2 + 0.95 * k, z0 + uz * d + k + Math.abs(ux) * i * 0.01); f.rotation.y = -Math.atan2(uz, ux); scene.add(f); }
    A.rects.push({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: Math.abs(x1 - x0) / 2 + 0.2, hz: Math.abs(z1 - z0) / 2 + 0.2 });
  }

  function buildFarmArea() {
    const g = L.ground, A = newArea('farm', [-g.w / 2 + 0.5, g.w / 2 - 0.5, -g.d / 2 + 0.5, g.d / 2 - 0.5]);
    grassMat = mat(CONFIG.GRASS[0]);
    bigGround(0, 0, grassMat, GRASS4, GRASS_TINT);

    buildTerrain(A);

    // ---- 農田（大小看存檔，見 buildField）----
    buildField(A, 0);

    // ---- 狗屋 ----
    const dh = L.doghouse, dg = new THREE.Group();
    const body = shadowed(new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.2, 1.6), mat(0xe8b878))); body.position.y = 0.6; dg.add(body);
    const roof = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.01, 1.35, 0.9, 4, 1), mat(0xc0553c)));
    roof.rotation.y = Math.PI / 4; roof.scale.set(1.15, 1, 1.05); roof.position.y = 1.65; dg.add(roof);
    const door = new THREE.Mesh(new THREE.CircleGeometry(0.36, 20), new THREE.MeshBasicMaterial({ color: 0x3b2418 }));
    door.position.set(0, 0.45, 0.81); dg.add(door);
    dg.position.set(dh.x, 0, dh.z); scene.add(dg); doghouseGroup = dg;
    { const sp = artSprite('farm_doghouse', 0, 0, 3.2, dg, Layout.mirror('farm', 'doghouse')); if (sp) dg.children.forEach(c => { if (c !== sp) c.visible = false; }); }   // 有美術就隱藏佔位
    A.occ.push({ x: dh.x, z: dh.z, hx: 1.1, hz: 1.0, art: !!Assets.get('farm_doghouse') });
    addCol(A, 'farm', 'doghouse', { kind: 'rect', x: dh.x, z: dh.z, hx: 1.45, hz: 1.3 });
    addLabel('🏠 狗屋', dh.x, 2.9, dh.z);
    // 與狗屋使用同一份佈局座標，保留狗碗、球與夜間休息的位置。
    const spot=SPOTS.dogBoard, stand=new THREE.Group();
    scene.add(stand);
    A.circles.push({x:spot.x,z:spot.z,r:.58});
    const installBoard=()=>{
      if(!Assets.get('town_notice_board'))return;
      boardSprite=artSprite('town_notice_board',spot.x,spot.z,2.35,stand);
      shadowDirty=true;
    };
    if(Assets.get('town_notice_board'))installBoard();
    else Art.need('village').then(installBoard);
    // 狗碗、球
    const BOWL = Layout.pos('farm', 'dog_bowl', dh.x + 2.6, dh.z + 2.0), BALL = Layout.pos('farm', 'dog_ball', dh.x - 2.4, dh.z + 2.4);
    const bowl = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.2, 0.18, 14), mat(0xd05a4a))); bowl.position.set(BOWL.x, 0.09, BOWL.z); scene.add(bowl);
    if (artSprite('farm_dog_bowl', BOWL.x, BOWL.z, 0.85)) bowl.visible = false;
    farmBowl = { x: BOWL.x, z: BOWL.z };
    const ball = shadowed(new THREE.Mesh(new THREE.SphereGeometry(0.2, 12, 10), mat(0xe8d34a))); ball.position.set(BALL.x, 0.2, BALL.z); scene.add(ball);
    { const sp = artSprite('prop_ball', BALL.x, BALL.z, 0.6); if (sp) { ball.visible = false; farmBall = makeBall(sp, BALL.x, BALL.z); } }

    // ---- 小屋（窗戶夜晚亮燈）----
    const h = L.house, hg = new THREE.Group();
    const hb = shadowed(new THREE.Mesh(new THREE.BoxGeometry(3, 1.8, 2.4), mat(0xf2e2c2))); hb.position.y = 0.9; hg.add(hb);
    const hr = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.01, 2.4, 1.3, 4), mat(0x8c4a3a)));
    hr.rotation.y = Math.PI / 4; hr.scale.set(1.08, 1, 0.9); hr.position.y = 2.45; hg.add(hr);
    const winMat = new THREE.MeshBasicMaterial({ color: 0x6d7a88 });
    const win = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.6), winMat); win.position.set(0.7, 1.1, 1.21); hg.add(win);
    hg.position.set(h.x, 0, h.z); scene.add(hg);
    { const hm = Layout.mirror('farm', 'house'), sp = artSprite('farm_house', 0, 0, 5.6, hg, hm); if (sp) { hb.visible = hr.visible = win.visible = false; const ns = Assets.get('farm_house_night'); World._houseArt = { sp, mirror: hm, day: sp.material.map, night: ns ? (hm ? mirrorTex(ns.texture) : ns.texture) : null }; } }
    A.occ.push({ x: h.x, z: h.z, hx: 1.85, hz: 1.55, art: !!Assets.get('farm_house') });
    addCol(A, 'farm', 'house', { kind: 'rect', x: h.x, z: h.z, hx: 2.6, hz: 2.2 });
    World._windowMat = winMat;
    addHalo(h.x + 0.5, h.z + 2.0, 0, 0, 4.0);        // 窗戶透出來的光
    addLabel('🏠 小屋', h.x, 4.6, h.z);

    // ---- 通往森林溪流的入口（北邊）：沒有門，兩側的大樹、蕨類和草叢（佈局檔的 way_*）越走越密，把人引進去 ----
    addLabel('🌲 森林溪流', L.gate.x, 4.2, L.gate.z);

    // ---- 村莊告示牌（東邊）----
    const sg = L.sign;
    const sgPost = box(0.2, 1.6, 0.2, 0x8a5a33, sg.x, 0.8, sg.z);
    const board = box(1.5, 0.6, 0.15, 0xd8b384, sg.x, 1.5, sg.z); board.rotation.y = Math.PI / 4;
    const sgArt = artSprite('sign_village', sg.x, sg.z, 3.0);
    if (sgArt) { sgArt.center.set(0.63, 0.04); sgPost.visible = board.visible = false; }      // 柱子不在圖的正中間，錨點對到柱腳
    addCol(A, 'farm', 'sign', { kind: 'circle', x: sg.x, z: sg.z, r: 0.4 });
    addLabel('🏘️ 村莊（夜間開放）', sg.x, sgArt ? 3.5 : 2.6, sg.z);


    // ---- 樹：外圍樹帶 + 小樹林，留出農田擴建區、道路、建築周圍 ----
    const R = rng(11);
    const M = FARM_MAP, segs = M.paths.flatMap(p => p.pts.slice(1).map((q, i) => [{ x: p.pts[i][0], z: p.pts[i][1] }, { x: q[0], z: q[1] }]));
    const inEll = (x, z, e, m = 0) => ((x - e.x) / (e.rx + m)) ** 2 + ((z - e.z) / (e.rz + m)) ** 2 < 1;
    const wet = (x, z, d) => M.ponds.some(e => inEll(x, z, e, d)) || A.brook.some(p => Math.hypot(p.x - x, p.z - z) < 1.6 + d);
    const calm = (x, z) => M.calm.some(r => x > r[0] && x < r[1] && z > r[2] && z < r[3]) || M.yards.some(e => inEll(x, z, e, 0.3)) || wet(x, z, 0.8);      // 整理過的地方不撒石頭和雜草
    const keepClearNear = (x, z) => Math.hypot(x - FOUNTAIN.x, z - FOUNTAIN.z) < 2.4 || Math.hypot(x - BENCH.x, z - BENCH.z) < 1.8 || Math.hypot(x - L.home.x, z - L.home.z) < 1.5 || LAMPS.some(p => Math.hypot(x - p[0], z - p[1]) < 0.8);
    buildExtras(A, 'farm', 0, 0, true);
    if (Layout.extras('farm').some(o=>o.art==='farm_barn')) addLabel('畜牧區',RanchMap.farmGate.x-1.15,6.9,RanchMap.farmGate.z-1.15);
    // 花
    const flowerColors = [0xff8fa3, 0xffe066, 0xffffff, 0xb28dff];
    for (let i = 0, n = 0; i < 2400 && n < 300; i++) {
      const x = (R() - 0.5) * (g.w - 3), z = (R() - 0.5) * (g.d - 3);
      if (noise(x * 0.13, z * 0.13 + 70) < 0.12 || calm(x, z)) continue;          // 花成片開，不是平均撒
      if (blockedIn('farm', x, z) || kept('farm', x, z) || segs.some(([a, b]) => distSeg(x, z, a, b) < 1.5)) continue;
      flower(x, z, 0.09, flowerColors[n % 4], n); n++;
    }
    M.meadows.forEach((e, k) => {      // 花田：整片盛開，走得過去
      for (let i = 0, n = 0; i < e.n * 6 && n < e.n; i++) { const t = R() * 6.283, q = Math.sqrt(R()), x = e.x + Math.cos(t) * q * e.rx, z = e.z + Math.sin(t) * q * e.rz; if (blockedIn('farm', x, z) || kept('farm', x, z) || segs.some(([a, b]) => distSeg(x, z, a, b) < 1.5)) continue; flower(x, z, 0.09, flowerColors[n % 4], n * 2 + k); n++; }
    });
    M.rings.forEach(e => { for (let i = 0; i < e.n; i++) { const t = i / e.n * 6.283; flowerSprites.push(artSprite('deco_flowers', e.x + Math.cos(t) * e.r, e.z + Math.sin(t) * e.r, 0.8, null, i % 2 === 0)); } });
    const anywhere = R2 => [(R2() - 0.5) * (g.w - 2), (R2() - 0.5) * (g.d - 2)], wildPath = d => (x, z) => !segs.some(([a, b]) => distSeg(x, z, a, b) < d) && !keepClearNear(x, z) && !wet(x, z, 0.8), offPath = d => { const f = wildPath(d); return (x, z) => f(x, z) && !calm(x, z); };
    scatter('farm', 301, [['river_bush', 1.7, 0.5, 20], ['deco_rock', 1.5, 0.5, 6], ['deco_log', 2.1, 0.7, 3], ['river_stones', 1.3, 0.4, 7], ['deco_bush_b', 1.9, 0.5, 14], ['deco_rock_b', 2.0, 0.7, 4], ['deco_rock_c', 1.9, 0.65, 4]], anywhere, offPath(2.4), 3);
    { const f = wildPath(1.4); scatter('farm', 304, [['deco_grass_tuft', 0.75, 0, 210]], anywhere, (x, z) => f(x, z) && !M.yards.some(e => inEll(x, z, e)), 1.3); }; scatter('farm', 307, [['deco_rock', 0.55, 0, 16], ['deco_grass_tall', 1.35, 0, 60]], anywhere, offPath(1.4), 1.3);
    patches('farm', 305, 18, anywhere, offPath(2)); groundDecals('farm', 306, 34, anywhere, offPath(1.6));
    forestBelt(A, 306, (x, z) => segs.some(([a, b]) => distSeg(x, z, a, b) < 2.6) || wet(x, z, 1));
  }

  // 出口告示牌（sign_farm）：立在出口左側，取代黃色圓盤
  function exitSign(name, x, z, text, pad) {
    const sp = prop(name, 'sign_farm', x, z, 3.0, 0.35, false, true); if (!sp) return false;
    sp.center.set(0.63, 0.04); pad.visible = false; addLabel(text, x, 3.5, z); return true;
  }

  // ================= 森林溪流（瀑布 + 釣魚潭）=================
  const mists = [], splashes = [], fallTex = [];      // fallTex：[貼圖, 速度]
  // 會流動的瀑布貼圖：soft＝底層水幕，否則是上層的白色水花條
  function waterfallTexture(seed, soft) {
    const W = 256, H = 512, c = Assets.makeCanvas(W, H), g = c.getContext('2d'), R = rng(seed);
    if (soft) { g.fillStyle = '#58b4e6'; g.fillRect(0, 0, W, H); }
    const n = soft ? 150 : 70;
    for (let i = 0; i < n; i++) {
      const x = R() * W, y = R() * H, len = 90 + R() * 260, w = soft ? 3 + R() * 13 : 1.5 + R() * 6, a = soft ? 0.12 + R() * 0.3 : 0.25 + R() * 0.5;
      const col = soft ? (R() < 0.3 ? '40,130,200' : R() < 0.6 ? '150,215,245' : '225,245,255') : '255,255,255';
      for (const yy of [y, y - H]) {                 // 上下接得起來
        const gr = g.createLinearGradient(0, yy, 0, yy + len); gr.addColorStop(0, `rgba(${col},0)`); gr.addColorStop(0.35, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`);
        g.fillStyle = gr; g.beginPath(); g.ellipse(x, yy + len / 2, w / 2, len / 2, 0, 0, Math.PI * 2); g.fill();
      }
    }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }
  // 地形和擺設的位置在 js/forest_map.js。高地走不上去，主角永遠在 y＝0；高處的東西只是把立牌往上移
  function buildForestArea() {
    const o = FO, M = FOREST_MAP, w2 = L.forest.w / 2, A = newArea('forest', [o.x - w2, o.x + w2, o.z - 20.5, o.z + 25]);
    const CZ = o.z - 21.2, CH = M.low.h, UZ = o.z - 31, UH = CH + M.high.h;      // 下層、上層瀑布的岩壁位置與高度
    shadowInk.uniforms.cliffEdge.value = 1e6;                                     // 崖邊的東西改成個別不畫影子（staticShadow＝0）
    forestGrassMat = mat(0x3f8a47);
    bigGround(o.x, o.z, forestGrassMat, GRASS4, GRASS_TINT, 0.94);
    const W = pts => pts.map(([x, z]) => V3(o.x + x, 0, o.z + z)), curveOf = pts => new THREE.CatmullRomCurve3(W(pts), false, 'centripetal');

    // ---- 岩壁與高地：岩壁沿著曲線走，有起伏；高地從崖邊一直鋪到畫面外 ----
    const plateauMat = mat(0x3f8a47); let plateauReady = false;
    const cliffMat = mat(0x8b8f8a); cliffMat.vertexColors = true; { const moss = tileTex('forest_cliff_moss'), t = moss || tileTex('forest_cliff'); if (t) { cliffMat.map = t; if (moss) cliffMat.color.setRGB(2.05, 1.85, 1.68); else cliffMat.color.setRGB(1.3, 1.24, 1.16); } if (moss && Art.have('forest_cliff_moss_winter')) winterArt.push({ m: cliffMat, code: 'forest_cliff_moss', tile: true, base: moss }); }
    function terrace({ pts, h }, y0, seed) {
      const curve = curveOf(pts), n = Math.ceil(curve.getLength() / 0.8), P = curve.getSpacedPoints(n), NY = 8, pos = [], uv = [], col = [], idx = [], crest = []; let arc = 0;
      P.forEach((p, i) => {
        const a = P[Math.max(0, i - 1)], b = P[Math.min(n, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1, nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l, rx = p.x - o.x;
        if (i) arc += p.distanceTo(P[i - 1]);
        const calm = clamp(Math.abs(rx) / 4 - 0.7, 0, 1), edge = 0.55 + clamp((Math.abs(rx) - 2.8) / 3, 0, 1) * (0.5 * noise(arc * 0.45, 19 + seed) + 0.25 * noise(arc * 1.15, 7 + seed));
        for (let k = 0; k <= NY; k++) {
          const v = k / NY, y = v * h, bulge = 0.95 * noise(arc * 0.3 + seed, y * 0.5) + 0.4 * noise(arc * 0.85 + 9, y * 0.9 + seed), crown = clamp((v - 0.69) / 0.31, 0, 1), off = THREE.MathUtils.lerp((bulge + (1 - v) * 1.1) * calm, edge, crown);
          pos.push(p.x + nx * off, y0 + y, p.z + nz * off); uv.push(arc / 7, y / 7 + seed * 0.13); const c = 0.62 + 0.38 * Math.min(1, v * 1.7) + 0.07 * noise(arc * 0.5, y * 0.7 + 3); col.push(c, c, c * (0.97 + v * 0.03));
          if (i && k) { const q = (i - 1) * (NY + 1) + k - 1, r = q + NY + 1; idx.push(q, r, q + 1, q + 1, r, r + 1); }
        }
        crest.push([p.x + nx * edge, p.z + nz * edge, p.x, p.z]);
      });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, cliffMat); cliffMat.side = THREE.DoubleSide; m.receiveShadow = true; scene.add(m);
      // 高地
      const gp = [], gc = [], gi = [], back = o.z - 110, NZ = 30;
      crest.forEach(([x, z], i) => { for (let k = 0; k <= NZ; k++) { const q = (k / NZ) ** 1.7, zz = z + (back - z) * q, v = (0.97 + 0.05 * noise(x * 0.085, zz * 0.085)) * (k ? 1 : 1.1); gp.push(x, y0 + h, zz); gc.push(v, v, v); if (i && k) { const a = (i - 1) * (NZ + 1) + k - 1, b = a + NZ + 1; gi.push(a, b, a + 1, a + 1, b, b + 1); } } });
      const pg = new THREE.BufferGeometry(), up = new Float32Array(gp.length); for (let i = 1; i < up.length; i += 3) up[i] = 1;
      pg.setAttribute('position', new THREE.Float32BufferAttribute(gp, 3)); pg.setAttribute('normal', new THREE.BufferAttribute(up, 3)); pg.setAttribute('color', new THREE.Float32BufferAttribute(gc, 3)); pg.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(gp.length / 3 * 2), 2)); pg.setIndex(gi);
      plateauMat.vertexColors = true; plateauMat.side = THREE.DoubleSide; const pm = new THREE.Mesh(pg, plateauMat); pm.receiveShadow = true; scene.add(pm);
      if (!seasonal(pm, GRASS4, 7, GRASS_TINT, y0 ? 1.04 : 0.98)) tiled(pm, GRASS4[0], 7, 0xc8c8c8); if (!plateauReady) { breakTiling(plateauMat); plateauReady = true; }
      // 某個 x 的崖邊在哪裡（z 比它小就是在岩壁裡或高地上）
      const at = x => { let i = P.findIndex(p => p.x >= x); if (i < 1) i = i ? n : 1; const a = P[i - 1], b = P[i]; return a.z + (b.z - a.z) * clamp((x - a.x) / (b.x - a.x || 1), 0, 1); };
      return { P, crest, at, y: y0 + h };
    }
    const low = terrace(M.low, 0, 0), high = terrace(M.high, CH, 5), near = (T, x, z, d) => T.P.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < d * d);
    const behind = (x, z, d = 1.6) => z < low.at(x) || near(low, x, z, d);
    { const p = low.P.filter(q => Math.abs(q.x - o.x) < w2 + 6).map(q => [q.x, q.z]); p.push([o.x + w2 + 6, o.z - 60], [o.x - w2 - 6, o.z - 60]); A.polys.push({ sp: { visible: true, userData: {} }, p, b: [o.x - w2 - 7, o.x + w2 + 7, o.z - 61, o.z + 10] }); }
    low.P.forEach(p => { if (Math.abs(p.x - o.x) < w2 + 2) A.circles.push({ x: p.x, z: p.z, r: 1.5 }); });
    const RC = rng(61), raise = (sp, y, flat) => { if (sp) { sp.position.y += y; if (flat) sp.userData.staticShadow = 0; } return sp; };
    [low, high].forEach((T, ti) => {
      T.crest.forEach(([x, z, px, pz], i) => {                          // 崖頂邊緣的灌木與草，遮住生硬的稜線
        if (Math.abs(x - o.x) < 3.6 || Math.abs(x - o.x) > 62 || i % 2) return;
        const q = RC(), bx = x + (px - x) * 1.4, bz = z + (pz - z) * 1.4;
        raise(q < 0.4 ? artSprite('river_bush', bx, bz, 1.2 + RC() * 0.9, null, q < 0.2) : q < 0.72 ? artSprite('deco_grass_tuft', bx, bz, 0.8 + RC() * 0.4, null, q < 0.6) : q < 0.86 ? artSprite('river_fern', bx, bz, 1.2 + RC() * 0.4) : artSprite('deco_rock', bx, bz, 0.9 + RC() * 0.8), T.y, true);
      });
      T.P.forEach((p, i) => {                                            // 岩壁腳下的落石、蕨類
        if (Math.abs(p.x - o.x) < (ti ? 4.2 : 7.5) || Math.abs(p.x - o.x) > 56 || i % 2) return;
        const a = T.P[i - 1] || p, b = T.P[i + 1] || p, l = Math.hypot(b.x - a.x, b.z - a.z) || 1, d = 1.4 + RC() * 0.7, x = p.x - (b.z - a.z) / l * d, z = p.z + (b.x - a.x) / l * d, q = RC(), y = ti ? CH : 0;
        if (q < 0.5) raise(artSprite(['deco_rock', 'deco_rock_b', 'deco_rock_c'][Math.floor(q * 100) % 3], x, z, 1.1 + RC() * 1.5, null, q < 0.25), y); else if (q < 0.75) raise(artSprite('river_bush', x, z, 1.4 + RC() * 0.7, null, q < 0.62), y); else raise(artSprite('river_fern', x, z, 1.5), y);
      });
    });
    const treeId = (list, r) => { const id = list[Math.floor(r * list.length)]; return TREE_KINDS.some(k => k.id === id && kindOK(k)) ? id : ''; };
    for (let x = -60; x <= 60; x += 2.5) {                               // 高地上的樹：下層留出崖邊，上層是密林
      for (let k = 0; k < 4; k++) {
        const px = o.x + x + (RC() - 0.5) * 2, pz = low.at(px) - 3 - k * 2.5 - RC() * 1.5, q = RC(); if (Math.abs(px - o.x) < 4.4 || pz < high.at(px) + 2.6 || q < 0.22) continue;
        makeTree(A, px, pz, 0.85 + RC() * 0.35, 0, false, { solid: false, y: CH, id: treeId(['pine', 'pine', 'birch', 'young'], RC()) });
      }
      for (let k = 0; k < 4; k++) {
        const px = o.x + x + (RC() - 0.5) * 2, pz = high.at(px) - 2.8 - k * 2.8 - RC() * 1.6; if (Math.abs(px - o.x) < 3.8) continue;
        makeTree(A, px, pz, 1 + RC() * 0.45, 0, false, { solid: false, y: UH, id: treeId(['pine', 'pine', 'pine', 'oak'], RC()) });
      }
    }

    // ---- 地面明暗：樹林底下暗、空地亮 ----
    const floorMats = {}, floor = (e, k, a, i) => { const key = k.toFixed(2), m = floorMats[key] || (floorMats[key] = mat(0x3f8a47)), b = blob(o.x + e.x, o.z + e.z, e.rx * 1.3, e.rz * 1.3, m, { y: 0.008, feather: 0.6, jit: 0.3, order: -10, a, seed: i * 3 }); if (!seasonal(b, GRASS4, 7, GRASS_TINT, k)) b.visible = false; };
    M.groves.forEach((g, i) => floor(g, g.shade, 0.9, i)); M.glades.forEach((g, i) => floor(g, g.k, 0.85, i + 20));

    // ---- 水：瀑布潭、溪流、小池塘、細溪。岸邊有一圈淺水 ----
    const pool = { x: o.x + M.pool.x, z: o.z + M.pool.z, rx: M.pool.rx, rz: M.pool.rz }, pond = { x: o.x + M.pond.x, z: o.z + M.pond.z, rx: M.pond.rx, rz: M.pond.rz };
    const course = W(M.river.pts), brook = W(M.brook.pts), pts = curveOf(M.river.pts).getSpacedPoints(80), bpts = curveOf(M.brook.pts).getSpacedPoints(26);
    const bankMat = mat(0xe3d3a4), wm = new THREE.MeshLambertMaterial({ color: 0x4aa8e0 }), shoal = shoalMat = new THREE.MeshLambertMaterial({ color: 0x67b9cf }); waterMats.push(wm); wm.emissive.setRGB(0.012, 0.05, 0.075);
    const flows = [];
    [[course, M.river.w], [brook, M.brook.w]].forEach(([c, w]) => {
      tiled(ribbon(c, w + (w > 1 ? 1.25 : 0.55), bankMat, { y: 0.02, feather: 0.5, jit: 0.3, order: -8 }), 'river_bank', 4, 0xc4c2be);
      ribbon(c, w + 0.12, shoal, { y: 0.034, feather: 0.2, jit: 0.16, order: -7 }); flows.push(ribbon(c, w, wm, { y: 0.045, feather: w > 1 ? 0.75 : 0.35, jit: 0.16, order: -6 }));
    });
    [[pool, 2], [pond, 5]].forEach(([e, seed]) => {
      tiled(blob(e.x, e.z, e.rx + 1.3, e.rz + 1.2, bankMat, { y: 0.02, feather: 0.16, jit: 0.16, order: -8, seed }), 'river_bank', 4, 0xc4c2be);
      blob(e.x, e.z, e.rx + 0.1, e.rz + 0.1, shoal, { y: 0.034, feather: 0.05, jit: 0.12, order: -7, seed }); flows.push(blob(e.x, e.z, e.rx, e.rz, wm, { y: 0.045, feather: 0.16, jit: 0.12, order: -6, seed }));
    });
    if (tileTex(WATER_SEASON[0])) { flows.forEach(f => worldUV(f, 5)); wm.userData.tiled = true; }
    // 空氣牆：水面邊緣有不規則起伏，碰撞比畫面略大一圈，人物踏不進水裡（碼頭、橋、踏石用 frees 挖開，釣魚不受影響）
    A.ells.push({ x: pool.x, z: pool.z, rx: pool.rx + 0.5, rz: pool.rz + 0.4 }, { x: pond.x, z: pond.z, rx: pond.rx + 0.4, rz: pond.rz + 0.4 });
    pts.forEach(p => A.circles.push({ x: p.x, z: p.z, r: M.river.w + 0.4 })); bpts.forEach(p => A.circles.push({ x: p.x, z: p.z, r: M.brook.w + 0.25 }));
    A.rects.push({ x: o.x, z: CZ + 1.6, hx: 6.4, hz: 1.6 });       // 瀑布水幕與崖底：整段擋住
    const nearStream = (x, z, d = 4.2) => pts.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < d * d) || bpts.some(p => (p.x - x) ** 2 + (p.z - z) ** 2 < (d - 1) ** 2);
    const wet = (x, z, d) => nearStream(x, z, d + M.river.w) || [pool, pond].some(e => ((x - e.x) / (e.rx + d)) ** 2 + ((z - e.z) / (e.rz + d)) ** 2 < 1);

    // ---- 瀑布：兩層，水幕以不同速度往下流 ----
    // z0：崖面；y0：落到哪個高度；H：落差；wd：上緣寬
    function waterfall(z0, y0, H, wd, seed) {
      const top = y0 + H, prof = [];      // [z, y, 平段進度, 圓弧進度, 落下進度, 累積長度]。平的上游 → 圓弧翻過崖邊 → 往下落
      for (let k = 0; k <= 9; k++) prof.push([z0 - 1.8 + k * 0.27, top + 0.035, k / 9, 0, 0]);          // 平段要蓋過崖頂草地的邊緣（z0＋0.55）才能往下彎
      for (let k = 1; k <= 6; k++) { const a = k / 6 * Math.PI / 2; prof.push([z0 + 0.63 + Math.sin(a) * 0.4, top + 0.035 - (1 - Math.cos(a)) * 0.5, 1, k / 6, 0]); }
      for (let k = 1; k <= 14; k++) { const q = k / 14; prof.push([z0 + 1.03 + Math.sin(q * Math.PI / 2) * 0.45, y0 + (H - 0.465) * (1 - q) + 0.05, 1, 1, q]); }
      prof.forEach((p, k) => { p.push(k ? prof[k - 1][5] + Math.hypot(p[0] - prof[k - 1][0], p[1] - prof[k - 1][1]) : 0); });
      function sheet(material, w0, w1, lift, order, alpha, uv, sd) {
        const NX = 16, pos = [], al = [], idx = [], uvs = [];
        prof.forEach((p, k) => { for (let i = 0; i <= NX; i++) {
          const u = i / NX, x = (u - 0.5) * (w0 + (w1 - w0) * p[4]), edge = 0.15 + 0.08 * noise(p[5] * 0.9 + sd, i < NX / 2 ? 3 : 8);
          pos.push(o.x + x, p[1] + lift * 0.6, p[0] + lift); uvs.push(...uv(u, o.x + x, p)); al.push(alpha(p) * clamp(Math.min(u, 1 - u) / edge, 0, 1));
          if (i && k) { const a = (k - 1) * (NX + 1) + i - 1, b = a + 1, c = a + NX + 1, d = c + 1; idx.push(a, c, b, b, c, d); }
        } });
        const m = softMesh(pos, al, idx, material, order); m.geometry.attributes.uv.array.set(uvs); m.receiveShadow = false; return m;
      }
      [[0, wd, wd + 1, true, 0.42, 1], [0.08, wd - 0.5, wd + 0.5, false, 0.85, 0.9]].forEach(([lift, w0, w1, soft, v, op], li) => {
        const art = soft && Assets.get('waterfall_water'), strips = !soft && Assets.get('waterfall_foam'), t = art ? tileTex('waterfall_water').clone() : strips ? tileTex('waterfall_foam').clone() : waterfallTexture(31 + li, soft); if (art || strips) t.needsUpdate = true; if (!soft && Assets.get('waterfall_water')) op = strips ? 0.8 : 0.35;      // 有水幕圖時，上層白條淡一點
        fallTex.push([t, v]);
        const m = sheet(new THREE.MeshBasicMaterial({ map: t }), w0, w1, lift, -3 + li, p => clamp((1 - p[4]) / 0.12, 0, 1) * op * (soft ? p[3] : p[4] > 0 ? clamp(p[4] * 4, 0, 1) : 0), (u, x, p) => [u * 1.15 * wd / 5.3 + seed, 0.95 - p[5] / 6.7], li * 9 + seed);
        m.material.color = TINTS.scene.c;
      });
      sheet(wm, wd - 0.3, wd + 0.7, 0.1, -1, p => p[2] < 1 ? clamp(p[2] * 2, 0, 1) : p[3] < 1 ? 1 : (q => q * q * (3 - 2 * q))(clamp(1 - p[4] / 0.42, 0, 1)), (u, x, p) => [x / 5, -(z0 - 1.8 + p[5]) / 5], 4 + seed);
    }
    const topWater = (p, w, y) => { const m = ribbon(W(p), w, wm, { y: y + 0.03, feather: 0.4, jit: 0.12, order: -4, fade: false }); if (wm.userData.tiled) worldUV(m, 5); };
    topWater([[0, -29.6], [-1.6, -27.4], [0.9, -24.6], [0, -21.8]], 2.4, CH); topWater([[6, -70], [2, -56], [-2, -45], [0.8, -37], [0, -31.6]], 1.9, UH);
    waterfall(CZ, 0, CH, 5.3, 0); waterfall(UZ, CH, M.high.h, 3.9, 3);
    // 落水處的白沫與水霧
    const mist = (dx, z, y, w, k) => { const s = artSprite('waterfall_mist', o.x + dx, z, w, null, k % 2 > 0); if (!s) return; s.position.y += y; s.material = s.material.clone(); s.material.depthWrite = false; s.material.alphaTest = 0; mists.push({ s, t: k * 2.1, y: s.position.y - 0.12, k: 1.5 }); };
    if (Assets.get('waterfall_mist')) { [[-1.75, 1.5, 3.6], [0.15, 1.65, 4], [1.95, 1.55, 3.6]].forEach(([dx, dz, w], i) => mist(dx, CZ + dz, 0, w, i)); [[-1, 1.5, 2.6], [1.1, 1.5, 2.6]].forEach(([dx, dz, w], i) => mist(dx, UZ + dz, CH, w, i + 3)); }
    // 瀑布兩側與腳下的岩石
    [[0, CZ, 1], [CH, UZ, 0.72]].forEach(([y, z, k]) => {
      raise(artSprite('waterfall_rock_left', o.x - 3.9 * (k < 1 ? 0.8 : 1), z + 1.3, 6.9 * k), y); raise(artSprite('waterfall_rock_right', o.x + 4.2 * (k < 1 ? 0.78 : 1), z + 1.3, 6.9 * k), y);
      raise(artSprite('waterfall_rock_mid', o.x - 1.7 * k, z + 2.7 * k, 2.3 * k), y); raise(artSprite('waterfall_rock_mid', o.x + 1.9 * k, z + 3 * k, 1.9 * k, null, true), y);
      [[-3.3, 2.2, 0], [3.3, 2.3, 1], [-4.55, 1.5, 1], [4.6, 1.5, 0]].forEach(([dx, w, m]) => raise(artSprite('deco_rock', o.x + dx * (k < 1 ? 0.78 : 1), z + 0.2, w * k, null, !!m), y + (k < 1 ? M.high.h : CH) - 0.35, true));
    });
    const splash = (x, z, w, t, y = 0) => { const s = artSprite('waterfall_splash', x, z, w); if (s) { s.position.y += y; s.material = s.material.clone(); s.material.depthWrite = false; splashes.push({ s, w, t }); } };
    [[-1.75, 1.45, 3.3, 0], [0.1, 1.5, 3.0, 4.1], [1.85, 1.5, 3.2, 2.2], [-1.75, 2.45, 1.5, 1.1], [1.85, 2.75, 1.3, 3.1]].forEach(([dx, dz, w, t]) => splash(o.x + dx, CZ + dz, w, t)); [[-0.9, 1.5, 2.3, 1], [1, 1.5, 2.3, 3]].forEach(([dx, dz, w, t]) => splash(o.x + dx, UZ + dz, w, t, CH));
    [[-5.9, 2.2, 1.9, 0], [6.3, 2.3, 2.0, 1]].forEach(([dx, dz, w, m]) => artSprite('deco_rock_c', o.x + dx, CZ + dz, w, null, !!m)); [[-5.6, 2.8], [5.8, 2.9]].forEach(([dx, dz]) => artSprite('river_fern', o.x + dx, CZ + dz, 1.7));
    // 潭邊石頭
    for (let i = 0; i < 13; i++) {
      const a = i * 0.49 + 0.2, x = pool.x + Math.cos(a) * (pool.rx + 0.5), z = pool.z + Math.sin(a) * (pool.rz + 0.45);
      if (Math.sin(a) < -0.45 || nearStream(x, z, 2.2) || Math.hypot(x - o.x - LP.dock.x, z - o.z - LP.dock.z) < 2.4) continue;
      artSprite('deco_rock', x, z, 0.7 + (i % 3) * 0.35, null, i % 2 === 0);
    }

    // ---- 木碼頭（釣魚點）----
    const dk = { x: o.x + LP.dock.x, z: o.z + LP.dock.z, hx: 1.3, hz: 1.0 };
    // 碼頭、橋是「踩在上面」的東西：不寫深度、排在水面之後角色之前畫，角色永遠在上面
    const walkOn = (sp, code) => { sp.center.set(0.5, 0.52); sp.renderOrder = -1; const base = sp.material.map, mir = sp.userData.mirror; sp.material = sp.material.clone(); if (code && Art.have(code + '_winter')) winterArt.push({ m: sp.material, code, mirror: mir, base }); sp.material.color = TINTS.scene.c; sp.material.depthTest = sp.material.depthWrite = false; return sp; };
    const dockArt = artSprite('forest_dock', dk.x, dk.z, 4.8, null, true);
    if (dockArt) walkOn(dockArt); else box(dk.hx * 2, 0.14, dk.hz * 2, 0xb98652, dk.x, 0.17, dk.z);
    A.frees.push(dockArt ? { x: dk.x, z: dk.z, hx: 0.75, hz: 2.1 } : dk);
    addLabel('🎣 瀑布釣魚潭', dk.x, 2.9, dk.z + 0.7);

    // ---- 小路、木橋、踏石 ----
    M.paths.forEach(p => pathAlong(p.pts.map(([x, z]) => [o.x + x, o.z + z]), p.w));
    const segs = []; M.paths.forEach(p => { const c = curveOf(p.pts).getSpacedPoints(Math.ceil(curveOf(p.pts).getLength() / 2)); c.forEach((q, i) => { if (i) segs.push([c[i - 1], q]); }); });
    const offPath = (x, z, d) => !segs.some(([a, b]) => distSeg(x, z, a, b) < d);
    const B = { x: o.x + M.bridge.x, z: o.z + M.bridge.z, len: M.bridge.len, w: M.bridge.w }, bridgeArt = artSprite('forest_bridge', B.x, B.z, 7.6);
    if (bridgeArt) walkOn(bridgeArt, 'forest_bridge');
    else {                                                             // 還沒有圖：用木板和扶手的 3D 佔位
      const wood = mat(0xb98652), dark = mat(0x8a5a33), put = (w, h, d, x, y, z, m) => { const q = shadowed(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m)); q.position.set(x, y, z); scene.add(q); };
      for (let i = 0, n = 14; i < n; i++) put(B.len / n - 0.05, 0.1, B.w, B.x + (i + 0.5 - n / 2) * B.len / n, 0.1, B.z, i % 3 ? wood : dark);
      [-1, 1].forEach(s => { for (let i = 0; i < 4; i++) put(0.16, 0.8, 0.16, B.x + (i / 3 - 0.5) * B.len, 0.4, B.z + s * B.w / 2, dark); put(B.len, 0.1, 0.1, B.x, 0.72, B.z + s * B.w / 2, wood); });
    }
    A.frees.push({ x: B.x, z: B.z - 0.08, hx: B.len / 2 + 0.3, hz: 0.45 });      // 走橋面中間，腳不會踩到靠近鏡頭這側的繩欄
    M.steps.forEach((s, si) => { for (let i = 0; i < s.n; i++) {
      const t = i / (s.n - 1), x = o.x + s.from[0] + (s.to[0] - s.from[0]) * t, z = o.z + s.from[1] + (s.to[1] - s.from[1]) * t, st = artSprite('forest_step_stone', x, z, 1.5, null, i % 2 > 0);
      if (st) { walkOn(st, 'forest_step_stone'); st.renderOrder = -4; } else { const m = blob(x, z, 0.62, 0.5, mat(0xb9b4ac), { y: 0.075, feather: 0.12, jit: 0.2, order: -4, seed: i * 5 + si }); tiled(m, 'forest_cliff', 2.4, 0xffffff); }
    }
    const L = Math.hypot(s.to[0] - s.from[0], s.to[1] - s.from[1]), n = Math.ceil((L + 1.6) / 0.25);      // 可走範圍是連續的一條，兩頭各多一點接到岸上
    for (let i = 0; i <= n; i++) { const t = (i / n * (L + 1.6) - 0.8) / L; A.frees.push({ x: o.x + s.from[0] + (s.to[0] - s.from[0]) * t, z: o.z + s.from[1] + (s.to[1] - s.from[1]) * t, hx: 0.75, hz: 0.75 }); }
    });
    // ---- 出口、巡山步道 ----
    const exitP = V3(o.x + LP.fexit.x, 0, o.z + LP.fexit.z), tr = SPOTS.trail;
    const exitPad = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.06, 20), mat(0xf2d27a)); exitPad.position.set(exitP.x, 0.04, exitP.z); scene.add(exitPad);
    if (!exitSign('forest', exitP.x - 2, exitP.z, '🏡 回莊園', exitPad)) addLabel('🏡 回莊園', exitP.x, 2.0, exitP.z);
    const trArt = artSprite('sign_trail', tr.x - 1.2, tr.z - 1.4, 3.2); if (trArt) trArt.center.set(0.56, 0.04); else box(0.2, 1.7, 0.2, 0x8a5a33, tr.x - 1.2, 0.85, tr.z - 1.4);
    addCol(A, 'forest', 'trail', { kind: 'circle', x: tr.x - 1.2, z: tr.z - 1.4, r: 0.4 });
    addLabel('⛰️ 巡山步道', tr.x - 1.2, 3.7, tr.z - 1.4);

    // ---- 地標：千年巨木、蘑菇圈 ----
    const E = { x: o.x + M.elder.x, z: o.z + M.elder.z }, EL4 = S4('forest_elder_tree_'), elder = EL4.every(Art.have) && EL4.some(c => Assets.get(c)) ? artSprite(EL4.find(c => Assets.get(c)), E.x, E.z, M.elder.w) : null;
    if (elder) { seasonSprites.push({ sp: elder, codes: EL4 }); artFoot(A, EL4[0], E.x, E.z, M.elder.w, false, elder); elderTree = { sp: elder, x: E.x, z: E.z, w: M.elder.w }; } else makeTree(A, E.x, E.z, 1.75, M.elder.r, false, { id: 'oak' });
    const ring = { x: o.x + M.mushrooms.x, z: o.z + M.mushrooms.z };
    for (let i = 0; i < 11; i++) { const a = i / 11 * 6.283; prop('forest', 'deco_mushroom', ring.x + Math.cos(a) * M.mushrooms.r, ring.z + Math.sin(a) * M.mushrooms.r, 0.75 + (i * 7 % 5) * 0.12, 0, i % 2 > 0, true); }

    const HALO = { forest_lantern: [0.66, 0.7, 1.7, 2.4], forest_campfire: [0.32, 0.56, 2.6, 3.4] };      // 光暈對準圖上的玻璃罩、火焰：[左右, 上下（0～1）, 大小, 地上的光]
    M.decor.forEach(([code, x, z, w, r, m]) => { const sp = prop('forest', code, o.x + x, o.z + z, w, FARM_ART[code] ? 0 : r, !!m, !!FARM_ART[code]); if (sp) artFoot(A, code, o.x + x, o.z + z, w, !!m, sp); if (sp && HALO[code]) { const [u, v, size, ground] = HALO[code], q = (u - 0.5) * w * 0.7071; addHalo(o.x + x + q, o.z + z - q, (0.96 - v) * w / 0.83, size, ground); } });      // 還沒有圖的會自動略過
    // 藤蔓貼在岩壁的面上，上緣跟著崖頂的弧度；排在岩壁之後、立牌之前畫
    if (Assets.get('forest_vines')) {
      const base = Assets.get('forest_vines').texture, vm = lit(new THREE.MeshBasicMaterial({ map: base, transparent: true, alphaTest: 0.05, depthTest: false, depthWrite: false, side: THREE.DoubleSide }));
      if (Art.have('forest_vines_winter')) winterArt.push({ m: vm, code: 'forest_vines', base });
      M.vines.forEach(([x, w]) => {
        const c = low.crest, i0 = Math.max(0, c.findIndex(p => p[2] >= o.x + x)), pos = [], uv = [], idx = []; let l = 0;
        for (let i = i0; i < c.length; i++) {
          if (i > i0) l += Math.hypot(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1]); const u = Math.min(1, l / w), n = pos.length / 3; pos.push(c[i][0], CH + 0.12, c[i][1], c[i][0], CH + 0.12 - w * 1.15, c[i][1]); uv.push(u, 1, u, 0);
          if (n) idx.push(n - 2, n - 1, n, n, n - 1, n + 1); if (u >= 1) break;
        }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
        const m = new THREE.Mesh(g, vm); m.renderOrder = -1; scene.add(m);
      });
    }

    // ---- 樹林：一塊一塊的，小路、水邊、空地前面不種大樹，走到哪裡都看得到景 ----
    const views = []; segs.forEach(([a], i) => { if (i % 2 === 0) views.push([a.x, a.z, 1]); }); pts.forEach((p, i) => { if (i % 4 === 0) views.push([p.x, p.z, 0.72]); });
    [[pool.x, pool.z, 1], [pool.x - 3, pool.z + 2, 1], [pool.x + 4, pool.z + 1, 1], [dk.x, dk.z, 1.25], [pond.x, pond.z, 1], [pond.x + 2, pond.z, 1], [tr.x - 1.2, tr.z - 1.4, 1.25], [exitP.x - 2, exitP.z, 1.25], [ring.x, ring.z, 1], [E.x, E.z, 1.2], [o.x + M.log.x, o.z + M.log.z, 1.1], [o.x + M.log.x - 1.6, o.z + M.log.z + 0.6, 1.1]].concat(M.glades.map(g => [o.x + g.x, o.z + g.z, 1])).forEach(v => views.push(v));
    const hides = (x, z, h) => views.some(([vx, vz, k]) => { const ds = x + z - vx - vz; return ds > 0 && ds * 0.3945 < h * 0.78 * k && Math.abs(x - z - vx + vz) * 0.7071 < h * 0.34; });
    const inGlade = (x, z) => M.glades.some(g => ((x - o.x - g.x) / g.rx) ** 2 + ((z - o.z - g.z) / g.rz) ** 2 < 1);
    const free = (x, z, d) => !behind(x, z, 2.2) && !wet(x, z, d) && offPath(x, z, d + 1) && !inGlade(x, z) && Math.hypot(x - dk.x, z - dk.z) > 3.6 && Math.hypot(x - exitP.x, z - exitP.z) > 3.4 && Math.hypot(x - tr.x, z - tr.z) > 3 && Math.hypot(x - E.x, z - E.z) > 4 && Math.hypot(x - o.x - M.log.x, z - o.z - M.log.z) > 3.4;
    const R = rng(23), H = id => (TREE_KINDS.find(k => k.id === id) || TREE_KINDS[0]).h, planted = [];
    const plant = (x, z, id, sc, gap) => { if (planted.some(p => (p[0] - x) ** 2 + (p[1] - z) ** 2 < gap * gap) || !roomFor('forest', x, z, 0.8)) return false; planted.push([x, z]); makeTree(A, x, z, sc, 0, false, { id }); return true; };
    M.willows.forEach(([x, z, s]) => plant(o.x + x, o.z + z, treeId(['willow'], 0), s, 1));
    M.groves.forEach(g => { for (let i = 0, n = 0, want = Math.round(g.rx * g.rz * 0.36); i < 700 && n < want; i++) {
      const a = R() * 6.283, d = Math.sqrt(R()), x = o.x + g.x + Math.cos(a) * g.rx * d, z = o.z + g.z + Math.sin(a) * g.rz * d, sc = 0.86 + R() * 0.42; let id = treeId(g.kinds, R());
      if (Math.abs(x - o.x) > w2 || z > A.bounds[3] || !free(x, z, 0.9)) continue;
      if (hides(x, z, H(id) * sc)) { id = treeId(['young'], 0); if (R() < 0.5 || hides(x, z, H('young') * 0.8)) continue; if (plant(x, z, id, 0.8, 2)) n++; continue; }
      if (plant(x, z, id, sc, 2.1)) n++;
    } });
    buildExtras(A, 'forest', o.x, o.z, Layout.treesExplicit('forest'));

    // ---- 河岸 ----
    const R7 = rng(77), P7 = [];
    const bankSet = [['river_reeds', 2.2, 0], ['river_stones', 1.5, 0.4], ['river_iris', 1.35, 0], ['river_fern', 1.5, 0], ['deco_rock', 1.1, 0.35], ['river_reeds', 1.9, 0], ['river_bush', 1.7, 0.5], ['river_iris', 1.2, 0], ['deco_grass_tuft', 0.9, 0], ['deco_flowers', 0.9, 0]];
    let bi = 0;
    const putBank = (x, z) => {
      const [code, w, r] = bankSet[bi % bankSet.length];
      if (Math.hypot(x - dk.x, z - dk.z) < 3 || behind(x, z, 2) || (Math.abs(x - B.x) < 4.8 && z - B.z > -1.9 && z - B.z < 4) || P7.some(p => Math.hypot(p[0] - x, p[1] - z) < 1.05) || !offPath(x, z, 1.5)) return;
      const inside = !blockedIn('forest', x, z); if (!inside && z < A.bounds[3]) return;
      if (prop('forest', code, x, z, w * (0.88 + R7() * 0.26), inside ? r : 0, bi % 2 === 1, !inside)) { P7.push([x, z]); bi++; }
    };
    [[pts, M.river.w + 0.45, 1.3], [bpts, M.brook.w + 0.35, 0.7]].forEach(([Q, d0, d1]) => { for (let i = 1; i < Q.length - 1; i++) {
      const a = Q[i - 1], b = Q[i + 1], l = Math.hypot(b.x - a.x, b.z - a.z), nx = -(b.z - a.z) / l, nz = (b.x - a.x) / l;
      [-1, 1].forEach(sd => { for (let k = 0; k < 2; k++) { const off = sd * (d0 + R7() * d1); putBank(Q[i].x + nx * off + (R7() - 0.5) * 0.7, Q[i].z + nz * off + (R7() - 0.5) * 0.7); } });
    } });
    for (let an = 0.35; an < 3.4; an += 0.32) putBank(pool.x + Math.cos(an) * (pool.rx + 1.1 + R7() * 0.6), pool.z + Math.sin(an) * (pool.rz + 1.0 + R7() * 0.6));
    for (let an = 0; an < 6.28; an += 0.36) putBank(pond.x + Math.cos(an) * (pond.rx + 0.8 + R7() * 0.6), pond.z + Math.sin(an) * (pond.rz + 0.7 + R7() * 0.6));
    M.floats.forEach(([c, x, z, w], i) => { const sp = prop('forest', c, o.x + x, o.z + z, w, 0, i % 2 === 0 && i > 0, true); if (sp) bobbers.push({ sp, y: sp.position.y, t: i * 1.3 }); });       // 浮在水面，輕輕晃

    // ---- 花海、林地上的小東西 ----
    const open = d => (x, z) => !behind(x, z, 1.9) && !wet(x, z, 0.9) && offPath(x, z, d) && Math.hypot(x - dk.x, z - dk.z) > 3.2 && Math.hypot(x - exitP.x, z - exitP.z) > 2.2 && Math.hypot(x - tr.x, z - tr.z) > 2;
    const inside = g => R2 => { const a = R2() * 6.283, d = Math.sqrt(R2()); return [o.x + g.x + Math.cos(a) * g.rx * d, o.z + g.z + Math.sin(a) * g.rz * d]; };
    M.meadows.forEach((g, i) => scatter('forest', 330 + i, g.list.map(([c, w, n]) => [c, w, 0, n]), inside(g), open(1), 0.72));
    const anywhere = R2 => [o.x + (R2() - 0.5) * (w2 * 2 - 1), o.z - 19 + R2() * 43.5], wild = d => (x, z) => open(d)(x, z) && !inGlade(x, z), shade = R2 => inside(M.groves[Math.floor(R2() * M.groves.length)])(R2);
    scatter('forest', 302, [['deco_stump', 1.35, 0.45, 5], ['deco_log', 2.1, 0.7, 5], ['deco_rock', 1.6, 0.55, 10], ['river_bush', 1.8, 0.5, 26], ['deco_bush_b', 2.0, 0.5, 24], ['deco_rock_b', 2.2, 0.75, 5], ['deco_rock_c', 2.0, 0.7, 6]], anywhere, wild(1.7), 2.2);
    scatter('forest', 303, [['deco_mushroom', 0.85, 0, 24], ['river_fern', 1.4, 0, 80]], shade, wild(1.3), 1.1);
    scatter('forest', 305, [['deco_grass_tuft', 0.8, 0, 120], ['deco_flowers', 0.85, 0, 34], ['deco_rock', 0.55, 0, 26], ['deco_grass_tall', 1.4, 0, 40]], anywhere, wild(1.2), 1.2);
    patches('forest', 304, 14, anywhere, wild(1.6)); groundDecals('forest', 306, 48, anywhere, open(1.5));
    forestBelt(A, 308, (x, z) => behind(x, z, 2.4) || nearStream(x, z, 3.8) || !offPath(x, z, 2.6) || hides(x, z, 4));
  }


  // ================= 村莊市集 =================
  const npcActors = {};
  function buildVillageArea() {
    const o = VO, VL = VILLAGE_LAYOUT, W = VL.size.w, D = VL.size.d, bd = VL.bounds;
    const A = newArea('village', [o.x + bd[0], o.x + bd[1], o.z + bd[2], o.z + bd[3]]);
    bigGround(o.x, o.z, mat(0xb7d98a), VGRASS4, VGRASS_TINT);
    // 道路：橫貫村莊的大街＋房屋前的巷子＋通往各處的小路；大街兩頭與出口的路延伸進樹林
    const roads = [[-62, 0, 62, 0, 3.4], [0, -14, 0, 17, 2.6], [VL.exit.x, 0, VL.exit.x, 50, 2.6], [VL.stage.x, VL.stage.z, VL.stage.x, 0, 2.4], [-32, -12.6, 26, -12.6, 2.2], [-21, -12.6, -21, 0, 2.0], [21, -12.6, 21, 0, 2.0]];
    roads.forEach(([x1, z1, x2, z2, w]) => pathBetween(V3(o.x + x1, 0, o.z + z1), V3(o.x + x2, 0, o.z + z2), 0xe3d3ae, w, true));
    const onRoad = (x, z, m = 0) => roads.some(([x1, z1, x2, z2, w]) => distSeg(x, z, { x: x1, z: z1 }, { x: x2, z: z2 }) < w / 2 + m) || Math.hypot(x - VL.plaza.x, z - VL.plaza.z) < VL.plaza.r + m;
    const pz = VL.plaza;
    const plaza = blob(o.x + pz.x, o.z + pz.z, pz.r, pz.r, mat(0xd9c9a6), { feather: 0.07, jit: 0.05, order: -4, y: 0.035 }); tiled(plaza, 'village_plaza', 6, TINT.plaza);
    const fb = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.4, 0.5, 20), mat(0xb8b8b8))); fb.position.set(o.x + pz.x, 0.25, o.z + pz.z); scene.add(fb);
    const fw = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 0.1, 20), new THREE.MeshPhongMaterial({ color: 0x59b6ea })); fw.position.set(o.x + pz.x, 0.52, o.z + pz.z); scene.add(fw);
    addCol(A, 'village', 'plaza', { kind: 'circle', x: o.x + pz.x, z: o.z + pz.z, r: 1.5 }, o.x, o.z);
    { const sp = artSprite('village_fountain', o.x + pz.x, o.z + pz.z, 4.4, null, Layout.mirror('village', 'plaza')); if (sp) { fb.visible = false; fw.visible = false; } }
    // NPC 攤位
    for (const id in NPCS) {
      const n = NPCS[id], x = o.x + n.place[0], z = o.z + n.place[1];
      const counter = shadowed(new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.9, 1), mat(0xc79a62))); counter.position.set(x, 0.45, z + 1.2); scene.add(counter);
      const posts = [-1.3, 1.3].map(dx => { const p = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.3, 0.14), mat(0x8a5a33))); p.position.set(x + dx, 1.6, z - 0.6); p.scale.y = 1.4; scene.add(p); return p; });
      const aw = shadowed(new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.12, 1.6), mat(n.awning))); aw.position.set(x, 3.3, z - 0.5); aw.rotation.x = 0.18; scene.add(aw);
      { const sp = artSprite('stall_' + id, x, z + 0.6, 4.1, null, Layout.mirror('village', 'stall_' + id)); if (sp) [counter, aw, ...posts].forEach(m => { m.visible = false; }); }   // 有攤位美術就隱藏佔位
      const a = makeActor('npc_' + id, 2.0, x + 2.3, z + 1.4);     // 攤位美術的遮雨棚太矮，NPC 站在櫃台右側（站在後面會被擋住）
      a.sprite.userData.npc = id; npcActors[id] = a; a.sprite.position.set(DEPTH_BIAS, 0.95 * DEPTH_BIAS, DEPTH_BIAS);      // 和立牌推前相同距離，站在攤位前面才不會被遮住
     
      addLabel(n.name, x, 4.1, z + 0.3);
      addCol(A, 'village', 'stall_' + id, { kind: 'rect', x, z: z + 1.2, hx: 1.5, hz: 0.6 }, o.x, o.z);
    }
    // 房屋預留位（佔位小屋；美術完成後換成 art 代號的圖）
    VL.lots.forEach(l => {
      const hg = new THREE.Group();
      const body = shadowed(new THREE.Mesh(new THREE.BoxGeometry(l.w, l.h, l.d), mat(l.color))); body.position.y = l.h / 2; hg.add(body);
      const roof = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.01, Math.max(l.w, l.d) * 0.78, 1.5, 4), mat(l.roof)));
      roof.rotation.y = Math.PI / 4; roof.scale.set(l.w / Math.max(l.w, l.d) * 1.05, 1, l.d / Math.max(l.w, l.d) * 1.05); roof.position.y = l.h + 0.75; hg.add(roof);
      const door = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.5), new THREE.MeshBasicMaterial({ color: 0x6b4a2f })); door.position.set(0, 0.75, l.d / 2 + 0.02); hg.add(door);
      hg.position.set(o.x + l.x, 0, o.z + l.z); scene.add(hg);
      { const sp = artSprite(l.art, 0, 0, l.w * 1.25, hg, Layout.mirror('village', l.id)); if (sp) hg.children.forEach(c => { if (c !== sp) c.visible = false; }); }
      A.occ.push({ x: o.x + l.x, z: o.z + l.z, hx: l.w / 2, hz: l.d / 2, art: !!Assets.get(l.art) });
      addCol(A, 'village', l.id, { kind: 'rect', x: o.x + l.x, z: o.z + l.z, hx: l.w / 2 + 0.2, hz: l.d / 2 + 0.2 }, o.x, o.z);
      addLabel(l.name, o.x + l.x, l.h + 2.2, o.z + l.z);
    });
    addHalo(o.x + pz.x, o.z + pz.z, 0, 0, 13, null, 0xffb870);        // 廣場的整片暖光
    const exitPad = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.06, 20), mat(0xf2d27a)); exitPad.position.set(SPOTS.vexit.x, 0.04, SPOTS.vexit.z); scene.add(exitPad);
    if (!exitSign('village', SPOTS.vexit.x - 1.5, SPOTS.vexit.z, '🏡 莊園出口', exitPad)) addLabel('🏡 莊園出口', SPOTS.vexit.x, 2.0, SPOTS.vexit.z);
    const sp = VL.stage;
    const stage = shadowed(new THREE.Mesh(new THREE.BoxGeometry(sp.w, 0.5, sp.d), mat(0xd7a64b))); stage.position.set(o.x + sp.x, 0.25, o.z + sp.z); scene.add(stage);
    { const ss = artSprite('village_stage', o.x + sp.x, o.z + sp.z, sp.w * 1.3, null, Layout.mirror('village', 'stage')); if (ss) stage.visible = false; }
    addCol(A, 'village', 'stage', { kind: 'rect', x: o.x + sp.x, z: o.z + sp.z, hx: sp.w / 2, hz: sp.d / 2 }, o.x, o.z);
    addLabel('🏆 比賽舞台', o.x + sp.x, 1.9, o.z + sp.z);
    const exVil = Layout.treesExplicit('village');
    if (!exVil) VL.trees.forEach(([dx, dz], i) => makeTree(A, o.x + dx, o.z + dz, 1.45 + (i % 3) * 0.14));
    buildExtras(A, 'village', o.x, o.z, exVil);
    if (!Layout.decorExplicit('village')) (VL.decor || []).forEach(([code, x, z, w, r, mir], i) => { if (prop('village', code, o.x + x, o.z + z, w, r || 0, !!mir)) A.decor.push(Object.assign({ id: 'decor_' + (i + 1), type: 'decor', art: code, x, z, w }, mir ? { flip: true } : {}, { collider: r ? { shape: 'circle', r, dx: 0, dz: 0 } : { shape: 'none' } })); });      // 城鎮擺設（village_layout.js 的 decor）
    const inV = (x, z) => [x - o.x, z - o.z], any = R2 => [o.x + (R2() - 0.5) * W, o.z + (R2() - 0.5) * D];
    const built = (x, z) => x > -31 && x < 32 && z > -21 && z < 22;                       // 中央城鎮區
    const R = rng(88);
    for (let i = 0, n = 0; !exVil && i < 700 && n < 60; i++) {                                       // 外圍的樹：越靠邊越多
      const [x, z] = any(R), [lx, lz] = inV(x, z), sc = 1.05 + R() * 0.45;
      if (built(lx, lz) || onRoad(lx, lz, 1.8) || !roomFor('village', x, z, 1.5) || Math.hypot(lx - VL.exit.x, lz - VL.exit.z) < 4) continue;
      makeTree(A, x, z, sc); n++;
    }
    const free = m => (x, z) => { const [lx, lz] = inV(x, z); return !onRoad(lx, lz, m); };
    scatter('village', 302, [['river_bush', 1.7, 0.5, 26], ['deco_rock', 1.3, 0.45, 10], ['river_stones', 1.2, 0.4, 8], ['deco_bush_b', 1.9, 0.5, 14], ['deco_rock_c', 1.7, 0.6, 5]], any, free(1.2), 3);
    scatter('village', 303, [['deco_grass_tuft', 0.75, 0, 170], ['deco_flowers', 0.85, 0, 80], ['deco_rock', 0.5, 0, 18], ['deco_grass_tall', 1.25, 0, 36]], any, free(0.4), 1.4);
    patches('village', 304, 16, any, free(1.5)); groundDecals('village', 306, 40, any, free(1.2));
    forestBelt(A, 307, (x, z) => { const [lx, lz] = inV(x, z); return onRoad(lx, lz, 1.6); });
  }

  // ---------- 鏡頭與地圖切換 ----------
  // 滑動收成、播種時把鏡頭拉到看得見整片田。fn 回傳上下被介面蓋住幾像素 { top, bottom }；null＝回到平常
  let fieldFn = null, fieldK = 0, fieldGap = { top: 0, bottom: 0 };
  function fieldView(fn) {
    fieldFn = fn;
    [actors.hero, ...Object.values(dogActors)].forEach(a => { if (a) { a.sprite.material.transparent = true; a.sprite.material.opacity = fn ? 0.45 : 1; } });      // 主角和小狗變淡，才不會擋住田
  }
  // 每塊田在畫面上的位置（up＝離地多高的點），unit＝一個場景單位占幾像素
  function fieldPoints(up = 0) {
    const r = renderer.domElement.getBoundingClientRect(); camera.updateMatrixWorld();
    return { unit: r.height / viewSize, pts: farmTiles.slice(0, FIELD.size(field.level)).map(m => { const a = V3(m.position.x, 0.28 + up, m.position.z).project(camera); return { x: r.left + (a.x + 1) / 2 * r.width, y: r.top + (1 - a.y) / 2 * r.height }; }) };
  }
  // 各圍欄最外側相對門口的投影距離。正值在右，負值在左。
  // 草場西側的成羊會從原位再移動 1.55，連同身體半寬預留到 7.15，避免靠上搖桿。
  const penEdge={pasture:-7.15,pond:7.45,coop:4.2,cow:4.95};
  let ranchFrame=null, ranchCard=null;
  const focusScratch = new THREE.Vector3();
  function focusTarget() {                       // 跟著主角；靠近邊界時提早停下，不會照到樹林外面
    if (fieldFn) return focusScratch.set(field.cx, 0, field.cz);
    const h = actors.hero.root.position, b = areas[area].bounds, m = Math.min(5, viewMin * viewMin * 0.0425);   // 拉得很近時要貼著主角，否則主角會跑出畫面
    const t = focusScratch.set(clamp(h.x, b[0] + m, b[1] - m), 0, clamp(h.z, b[2] + m, b[3] - m));
    if(area==='ranch'&&touchPx){
      // 羊群和鴨群在停靠點的外側。窄畫面朝欄內帶一點，拉近時仍保留主角周圍的空間。
      const portrait=container.clientWidth<container.clientHeight;
      for(const q of RanchMap.stops){
        const edge=penEdge[q.id];
        if(!edge)continue;
        const k=clamp(1-Math.hypot(h.x-q.x,h.z-q.z)/4,0,1);
        if(!k)continue;
        let offset=q.id==='pond'||portrait&&q.id==='pasture'?Math.min(1.7,viewMin*.145):0;
        // 滿隊拉近時，外側留給互動提示及搖桿，不跟著每一隻游動的鴨子晃。
        if(ranchFrame){
          const margin=edge<0?ranchFrame.left:ranchFrame.right;
          offset=Math.max(offset,(Math.abs(edge)+margin-camera.right)*Math.SQRT1_2);
        }
        const shift=Math.sign(edge)*offset*k;
        t.x+=shift;t.z-=shift;
      }
    }
    if (area === 'forest') {                     // 走近水潭時，鏡頭往瀑布帶，讓整座瀑布入鏡
      const d = Math.hypot(h.x - FO.x, h.z - FO.z + 15), k = clamp((17 - d) / 8, 0, 1) * clamp((viewMin - 6) / 4.8, 0, 1);
      t.lerp(V3(FO.x - 0.5, 0, FO.z - 18.5), 0.62 * k * k * (3 - 2 * k));
      const e = FOREST_MAP.elder, q = clamp((10 - Math.hypot(h.x - FO.x - e.x, h.z - FO.z - e.z)) / 6, 0, 1) * clamp((viewMin - 6) / 4.8, 0, 1); t.lerp(V3(FO.x + e.x - 3, 0, FO.z + e.z - 3), 0.55 * q * q * (3 - 2 * q));      // 走近千年巨木也往上帶，看得到樹冠
    }
    return t;
  }
  function placeCamera() {
    camera.position.set(CAM_DIST + focus.x, CAM_DIST * 0.95, CAM_DIST + focus.z);
    camera.lookAt(focus.x, -1.5, focus.z);
  }
  function snapFocus() { focus.copy(focusTarget()); placeCamera(); applyLighting(displayHour); }
  function updateFocus(dt) {
    const t = focusTarget();
    focus.lerp(t, Math.min(1, dt * (fieldFn ? 7 : 4)));
    const k = clamp(fieldK + (fieldFn ? dt : -dt) * 3, 0, 1); if (k !== fieldK) { fieldK = k; applyView(); }
    placeCamera();
  }
  // 畜牧區。場地只建一次，放牧活動與實際飼養數量分開，沒有領養就不顯示家畜。
  function buildRanchArea() {
    const {ox,oz,halfX,halfZ,terrain,props,stops}=RanchMap;
    const A=newArea('ranch',[ox-halfX,ox+halfX,oz-halfZ,oz+halfZ]);
    bigGround(ox,oz,mat(CONFIG.GRASS[curSeason]),GRASS4,'ranchGrass');
    buildTerrain(A,terrain);
    A.stalls=[];A.fixtures=[];
    for(const [code,x,z,w,flip,r] of props){
      const sp=prop('ranch',code,ox+x,oz+z,w,r||0,!!flip,true);
      if(!sp)continue;
      artFoot(A,code,ox+x,oz+z,w,!!flip,sp);
      A.fixtures.push({code,x:ox+x,z:oz+z,sp});
    }
    A.signs=RanchMap.labels.map(([text,x,z,h])=>({text,sp:addLabel(text,ox+x,h,oz+z)}));
    const any=R=>[ox+(R()-.5)*29,oz+(R()-.5)*25];
    const segs=terrain.paths.flatMap(p=>p.pts.slice(1).map((v,i)=>[{x:p.pts[i][0],z:p.pts[i][1]},{x:v[0],z:v[1]}]));
    const pens=Object.values(RanchMap.slots).flat();
    const free=(x,z)=>!pens.some(([dx,dz])=>Math.hypot(x-ox-dx,z-oz-dz)<1.65)
      && !segs.some(([a,b])=>distSeg(x,z,a,b)<1.45)
      && !stops.some(q=>Math.hypot(x-q.x,z-q.z)<1.65)&&Math.hypot(x-ox,z-oz)>3.4;
    scatter('ranch',741,[['deco_flowers',1,0,39],['deco_grass_tuft',.8,0,50],['river_bush',1.55,0,14]],any,free,1.2);
    groundDecals('ranch',750,28,any,free);
    for(const [x,z,k] of [[-13,11,1.1],[-13.3,-11.5,1.06],[-1,-12.2,.94],[12.3,-10.5,1.15],[13,1.5,.84],[4.1,11.7,.78],[-5.5,11.7,.9],[-14,3,.81]]){
      makeTree(A,ox+x,oz+z,k);
    }
    forestBelt(A,754,(x,z)=>x-ox>11&&z-oz>10&&Math.abs(x-ox-z+oz-2)<1.8);
    // 各槽位重用動作圖，不為每次抵達、讀檔或長大新增場景物件。
    for(const [kind,locs] of Object.entries(RanchMap.slots)){
      const b=Ranch.breeds[kind],base={sheep:1.75,hen:1.05,cow:2.35,duck:1.15}[kind];
      locs.forEach(([dx,dz],slot)=>{
        for(const young of [true,false]){
          const code=young?Ranch.youngArt(b,Assets.get):b.art,x=ox+dx,z=oz+dz,w=base*(young ? .74 : 1),flip=slot===1;
          const sp=artSprite(code,x,z,w,null,flip);
          if(!sp)continue;
          lit(sp.material,'actor'); // 入夜仍和跟隨犬一樣清楚，保留動作圖與原本的深度。
          artFoot(A,code,x,z,w,flip,sp);
          addFarmAnimal(A,sp,code,x,z,w);
          sp.visible=false;
          A.stalls.push({sp,kind,slot,young});
        }
      });
    }
  }
  // 沿用樹木的透明遮罩，依照建物腳底線判斷前後。拱門中空處不會讓整座門淡出。
  function ranchCovers({code,x,z,sp}, actor) {
    const p=actor.root.position,w=sp.scale.x,h=sp.scale.y;
    const back=x+z-p.x-p.z,side=(p.x-p.z-x+z)*Math.SQRT1_2;
    // 犬橫向站立，頭比軀幹偏左或偏右。路燈和拱門同時擋住邊緣時，各自也要讓位。
    const half=actor.isDog?clamp(actor.baseW*.25,.32,.6):.32;
    if(back<=0||back*.395>h||Math.abs(side)>w*.5+half)return false;
    const mask=artMask(winterOn&&Assets.get(code+'_winter')?code+'_winter':code);
    if(!mask)return false;
    const line=FARM_ART[code]?.line;
    const height=actor.isDog?Math.min(actor.baseH,1.65):2.25;
    let covered=0;
    for(const dx of [-half,0,half]){
      let u=.5+(side+dx)/w;
      if(u<0||u>=1)continue;
      if(sp.userData.mirror)u=1-u;
      if(line){
        const i=line.findIndex(v=>v[0]>=u);
        if(i>0){
          const [a,b]=line[i-1],[c,d]=line[i];
          if(back<=2*1.2674*w*(b+(u-a)/(c-a)*(d-b)))continue;
        }
      }
      for(const f of [.2,.46,.7,.9]){
        const v=.04+(back*.3945+height*f)/h;
        if(v<1&&mask[Math.floor((1-v)*48)*48+Math.floor(u*47.99)])covered++;
      }
    }
    return covered>=(actor.isDog?2:3);
  }
  function ranchView(dt){
    const A=areas.ranch,party=[actors.hero,...partyIds.map(id=>dogActors[id])];
    // 靠近提示每 120 毫秒才刷新。剛關閉犬選單時，別讓「今日牧場」閃回來攔走下一次點擊。
    const p=actors.hero.root.position;
    const card=document.getElementById('today-card');
    const near=RanchMap.stops.some(q=>Math.hypot(p.x-q.x,p.z-q.z)<q.r);
    card?.classList.toggle('ranch-near',near);
    const bounds=ranchFrame&&!near&&card?.getBoundingClientRect();
    ranchCard=bounds?.width?bounds:!near&&ranchFrame?.entryCard;
    for(const item of A.fixtures){
      const {sp}=item;if(!sp.visible)continue;
      const m=sp.material,goal=party.some(a=>ranchCovers(item,a))?FADE_TO:1;
      if(m.opacity===goal)continue;
      m.opacity+=(goal-m.opacity)*Math.min(1,dt*10);
      if(Math.abs(goal-m.opacity)<.01)m.opacity=goal;
      m.depthWrite=m.opacity===1;
    }
    if(!labelsOn)return;
    // 地標固定在設施上方。排除遮住角色、家畜、介面或只剩半截字的標牌。
    const w=container.clientWidth,h=container.clientHeight,px=h/viewSize;
    camera.updateMatrixWorld();
    const avoid=[],point=V3(0,0,0);
    const project=p=>{
      point.copy(p).project(camera);
      return [(1+point.x)*w/2,(1-point.y)*h/2];
    };
    const protect=(p,s)=>{
      const [x,y]=project(p),half=s.scale.x*px*.37;
      avoid.push({left:x-half,right:x+half,top:y-s.scale.y*px*.93,bottom:y+2});
    };
    party.forEach(a=>protect(a.root.position,a.sprite));
    for(const {sp} of A.stalls)if(sp.visible)protect(sp.position,sp);
    for(const el of document.querySelectorAll('#hud>div,#fn-btn,#actions .action-row,#near-prompt,#stick,#farm-dock,#today-card,#toast.show,#dev-btn')){
      const r=el.getBoundingClientRect();
      if(r.width&&r.height)avoid.push(r);
    }
    const font=clamp(30*3*px/256,12,16),scale=font*256/(30*px);
    for(const {text,sp} of A.signs){
      sp.scale.set(scale,scale/4,1);
      const [x,y]=project(sp.position),half=(text.length+1)*font/2;
      const left=x-half-2,right=x+half+2,top=y-font,bottom=y+font;
      sp.visible=left>=0&&right<=w&&top>=0&&bottom<=h&&
        !avoid.some(r=>left<r.right&&right>r.left&&top<r.bottom&&bottom>r.top);
      if(sp.visible)avoid.push({left,right,top,bottom});
    }
  }
  // 依目前動作圖的透明度穿透空白處，鏡像與翻轉沿用貼圖設定。
  let stockPixel;
  function animalVisibleAt({object,uv}){
    if(!object.visible||!object.material.visible)return false;
    const {map,alphaTest}=object.material;
    if(!map?.image||!uv)return true;
    if(!stockPixel){
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=1;
      stockPixel=canvas.getContext('2d',{willReadFrequently:true});
    }
    const p=map.transformUv(uv.clone()),img=map.image;
    const x=clamp(Math.floor(p.x*img.width),0,img.width-1);
    const y=clamp(Math.floor(p.y*img.height),0,img.height-1);
    stockPixel.clearRect(0,0,1,1);
    stockPixel.drawImage(img,x,y,1,1,0,0,1,1);
    return stockPixel.getImageData(0,0,1,1).data[3]>=255*alphaTest;
  }
  // Three 的 Sprite 射線只看整張圖的平面。牛羊和鴨的貼圖還會依腳底線改變深度，
  // 用同一份 footGeometry 的頂點內插，鏡射後左右順序也和 slant 著色器一致。
  function ranchHitDistance({object,uv,distance}){
    if(!object.userData.roaming||!uv)return distance;
    const pos=object.geometry.attributes.position,x=uv.x-.5;
    for(let i=0;i<pos.count;i+=4){
      const a=pos.getX(i),b=pos.getX(i+1),t=(x-a)/(b-a);
      if(t>=0&&t<=1)return distance-((1-t)*pos.getZ(i)+t*pos.getZ(i+1));
    }
    return distance;
  }
  // 犬與家畜一起做射線檢查，先遇到的可見像素才能接到點擊。
  function ranchHit(x,y){
    const list=areas.ranch.stalls.filter(a=>a.sp.visible);
    const sprites=[...list.map(a=>a.sp),...dogSprites()];
    const at=(cx,cy)=>ray(cx,cy,sprites,hits=>{
      let front=null,near=Infinity;
      for(const hit of hits){
        if(!animalVisibleAt(hit))continue;
        const d=ranchHitDistance(hit);
        if(d<near){near=d;front=hit}
      }
      return front;
    });
    // 觸控事件可能只給整數座標。若剛好落在透明縫隙，補查同一個畫面像素的中心。
    // 已命中的前景、透過空隙選到的後排動物和非整數落點都沿用第一次的結果。
    const hit=at(x,y)||(touchPx&&Number.isInteger(x)&&Number.isInteger(y)&&at(x+.5,y+.5));
    if(!hit)return null;
    const dog=hit.object.userData.dogId;
    if(dog)return {dog};
    const slot=list.find(a=>a.sp===hit.object);
    return {stock:Game.s.ranch?.herd.filter(a=>a.kind===slot.kind)[slot.slot]};
  }
  // 移動中的動物可能在放開前離開指尖。只在同一次 click 分派期間共用按下時的結果，
  // 讓手機點地走路與主程式開選單用同一個目標。其他座標查詢仍讀取目前畫面。
  let ranchTap=null;
  function bindRanchTap(el){
    const dragged=(t,e)=>Math.hypot(e.clientX-t.x,e.clientY-t.y)>14; // 同手機手勢門檻
    el.addEventListener('pointerdown',e=>{
      if(area!=='ranch')return;
      if(!e.isPrimary){if(ranchTap)ranchTap.drag=true;return;}
      ranchTap=null;
      if(e.button!==0||!World.canMove?.())return;
      const {clientX:x,clientY:y,pointerId}=e;
      ranchTap={x,y,pointerId,hit:ranchHit(x,y)};
    });
    el.addEventListener('pointermove',e=>{
      const t=ranchTap;
      if(t&&!t.click&&t.pointerId===e.pointerId&&dragged(t,e))t.drag=true;
    });
    el.addEventListener('pointercancel',()=>{ranchTap=null;});
    el.addEventListener('click',e=>{
      const t=ranchTap;
      if(!t||t.click||area!=='ranch'||(e.pointerId>0&&e.pointerId!==t.pointerId))return;
      if(t.drag||dragged(t,e)){
        ranchTap=null;e.stopImmediatePropagation();return;
      }
      t.click=e;
    },true);
  }
  function ranchTarget(x,y){
    const e=ranchTap?.click;
    if(e&&e.currentTarget===container&&e.clientX===x&&e.clientY===y)return ranchTap.hit;
    return ranchHit(x,y);
  }
  function pickStock(x,y){
    if(area==='ranch')return ranchTarget(x,y)?.stock;
  }
  function syncRanch(s){
    const A=areas.ranch;
    if(!A)return;
    const byKind={};
    for(const a of s.ranch?.herd||[])(byKind[a.kind]??=[]).push(a);
    for(const {sp,kind,slot,young} of A.stalls){
      const a=byKind[kind]?.[slot];
      sp.visible=!!a&&(a.days<Ranch.breeds[kind].grow)===young;
    }
  }

  function placeParty(cx, cz) {
    const list = partyIds.length ? partyIds.map(id => dogActors[id]) : [actors.dog];
    list.forEach((a, i) => {
      let x = cx - 0.9 - (i % 3) * 0.5, z = cz + 0.7 + Math.floor(i / 3) * 0.6 + (i % 2) * 0.3;
      if(area==='ranch'&&list.length>1){
        const q=ranchPackSpot(a,true);
        if(q){x=q.x;z=q.z}
        a.idleT=2+Math.random()*2;
      }
      if (blockedIn(area, x, z)) { x = cx; z = cz; }
      a.root.position.set(x, 0, z); a.target = null; a.path = null; a.area = area;
    });
  }
  // ---------- 每張地圖一個群組：只畫目前所在的地圖；森林與村莊等美術載好才建 ----------
  const areaGroup = {}, builders = { ranch: buildRanchArea, farm: () => buildFarmArea(), forest: () => buildForestArea(), village: () => buildVillageArea() };
  // 正交平移時沿用外擴的候選區。Three.js 仍按當幀視錐裁切，鏡頭停下再收窄。
  // 不依 visible 或材質做快取，因此換季、樹木淡出仍依每一幀的原物件處理。
  function setupDecorView() {
    const vp = new THREE.Matrix4(), center = new THREE.Vector3();
    let active = null;
    scene.onBeforeRender = (_, s, cam) => {
      const decor = areaGroup[area]?.userData.fixedDecor;
      if (!decor || !clipShadows || cam !== camera || !cam.isOrthographicCamera) return;
      const projection = cam.projectionMatrix.elements;
      vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
      for (const entry of decor) {
        const { fixed, all, visible, previous } = entry;
        const a = previous.elements, b = vp.elements;
        // x/y 投影的線性部分或縮放有改變就重建；微小浮點差由 0.01 邊距涵蓋。
        const shift = Math.max(Math.abs(a[12]-b[12]), Math.abs(a[13]-b[13]));
        const moving = entry.x !== b[12] || entry.y !== b[13];
        entry.x = b[12]; entry.y = b[13];
        const changed = Math.abs(a[0]-b[0])+Math.abs(a[4]-b[4])+Math.abs(a[8]-b[8])+
          Math.abs(a[1]-b[1])+Math.abs(a[5]-b[5])+Math.abs(a[9]-b[9]) > 1e-10;
        if (!entry.valid || changed || shift > entry.pad || (!moving && entry.pad)) {
          previous.copy(vp);
          entry.pad = moving ? .12 : 0;
          const edge = 1.01 + entry.pad;
          visible.length = 0;
          for (const sp of all) {
            // 正交相機下未旋轉的平面以錨點展開，保留額外邊距，僅排除完全在畫面之外的圖。
            if (!sp.material.rotation && !sp.geometry.attributes.lift) {
              center.setFromMatrixPosition(sp.matrixWorld).applyMatrix4(vp);
              const w = projection[0] * sp.scale.x, h = projection[5] * sp.scale.y;
              if (center.x - w*sp.center.x > edge || center.x + w*(1-sp.center.x) < -edge ||
                  center.y - h*sp.center.y > edge || center.y + h*(1-sp.center.y) < -edge) continue;
            }
            visible.push(sp);
          }
          entry.valid = true;
        }
        fixed.children = visible;
      }
      active = decor;
    };
    scene.onAfterRender = () => {
      if (!active) return;
      for (const entry of active) entry.fixed.children = entry.all;
      active = null;
    };
  }
  function capture(name, fn) {
    const n0 = scene.children.length; fn();
    const G = areaGroup[name] || (areaGroup[name] = new THREE.Group());
    // 地圖本身不位移，角色、作物等動態子物件仍照常更新。
    G.matrixAutoUpdate = false;
    const fixed = new THREE.Group();
    scene.children.slice(n0).forEach(o => {
      if (o.isSprite && o.userData.staticShadow && !o.children.length && o.frustumCulled) {
        o.updateMatrix();
        o.matrixAutoUpdate = false;
        fixed.add(o);
      } else G.add(o);
    });
    if (fixed.children.length) {
      // 固定地表裝飾另組，影子仍在獨立投影層。換季、樹木淡出照常沿用原物件。
      G.add(fixed);
      fixed.matrixAutoUpdate = false;
      fixed.updateMatrixWorld(true);
      fixed.matrixWorldAutoUpdate = false;
      (G.userData.fixedDecor ||= []).push({fixed, all:fixed.children, visible:[], previous:new THREE.Matrix4()});
    }
    if (!G.parent) scene.add(G);
    const dead = [];                              // 已被美術取代的 3D 佔位（永遠不會再顯示）直接移除
    (function walk(o) { o.children.forEach(c => { if (c.userData.keep) return; if (!c.visible && !c.isSprite) dead.push(c); else walk(c); }); })(G);
    dead.forEach(o => { o.traverse(m => { if (m.geometry && !m.isSprite) m.geometry.dispose(); }); o.parent.remove(o); });
    showArea();
  }
  function showArea() { for (const k in areaGroup) { areaGroup[k].visible = k === area; areaGroup[k].matrixWorldAutoUpdate = k === area; } shadowDirty = true; }
  function ensureArea(name) {                     // 還沒建就建起來
    if (areas[name]) return;
    capture(name, builders[name]);
    applySeason(curSeason);
  }

  function enterArea(name) {
    ranchTap=null;
    ensureArea(name); clearEmotes(); for (const id in dogActors) if (!partyIds.includes(id)) DogLife.end(dogActors[id]);      // 換場：留守小狗的動作與特效都收掉
    const prev = area;
    if(prev!==name&&Game.s){
      DogLife.remember(Game.s,name);
      for(const id of partyIds){const a=dogActors[id];if(a?.company){a.company=null;a.act=null}}
    }
    if(prev==='ranch'&&name!==prev)document.getElementById('today-card')?.classList.remove('ranch-near');
    batchesDirty = batchesDirty || area !== name;
    area = name; showArea();
    let p;
    if (name === 'ranch') { syncRanch(Game.s); p = RanchMap.spawn; }
    else if (name === 'forest') p = V3(SPOTS.fexit.x, 0, SPOTS.fexit.z - 0.8);
    else if (name === 'village') p = V3(SPOTS.vexit.x + 1.6, 0, SPOTS.vexit.z - 0.6);
    else p = prev === 'ranch' ? RanchMap.farmGate : prev === 'forest' ? SPOTS.gate : prev === 'village' ? SPOTS.sign : SPOTS.home;
    const h = actors.hero;
    h.root.position.set(p.x, 0, p.z); h.target = null; h.path = null; h.pose = null; h.area = name;
    resize();
    snapFocus();
    ranchCard=ranchFrame?.entryCard;
    placeParty(p.x, p.z);
  }
  // ---------- 每天的挖掘點與山產（規則在 wild.js） ----------
  // 從入口走得到的格子
  function reachable(name) {
    const g = coarseGrid(name), seen = new Uint8Array(g.w * g.h), st = name === 'forest' ? SPOTS.fexit : SPOTS.home, q = [];
    const visit = (i, j) => { if (i < 0 || j < 0 || i >= g.w || j >= g.h) return; const k = j * g.w + i; if (!seen[k] && !g.cells[k]) { seen[k] = 1; q.push(k); } };
    const ci = Math.floor((st.x - g.x0) / g.R), cj = Math.floor((st.z - g.z0) / g.R);
    for (let r = 0; r < 12 && !q.length; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) visit(ci + di, cj + dj);
    for (let h = 0; h < q.length; h++) { const i = q[h] % g.w, j = (q[h] / g.w) | 0; visit(i + 1, j); visit(i - 1, j); visit(i, j + 1); visit(i, j - 1); }
    return (x, z) => !!seen[Math.floor((z - g.z0) / g.R) * g.w + Math.floor((x - g.x0) / g.R)];
  }
  // 會不會被前面的樹、建築擋住（鏡頭在 +x,+z 方向）
  function hiddenBehind(name, x, z) {
    const cover = (o, half, h) => { const dx = o.x - x, dz = o.z - z, along = (dx + dz) * 0.7071, side = Math.abs(dx - dz) * 0.7071; return along > -0.6 && along < h * 1.5 && side < half + 0.5; };
    return areas[name].treeSp.some(sp => cover(sp.userData.tree, sp.scale.x * 0.42, sp.scale.y)) || (name === 'farm' && (cover(L.house, 3.6, 5.5) || cover(L.doghouse, 2, 3) || cover(L.gate, 3, 4) || cover(L.sign, 1.5, 3)));
  }
  const wildOk = (name, x, z, canReach) => roomFor(name, x, z, 0.8) && canReach(x, z) && Object.values(SPOTS).every(p => Math.hypot(p.x - x, p.z - z) > 3.6) && (name !== 'farm' || fieldDist(x, z) > 2.2);
  const wildGroups = {}, twinkles = {};
  // 依 wild 的內容重畫目前地圖；還沒有位置（或位置被新東西佔住）的先找一塊空地。有排新位置時回傳 true
  // spot＝小狗尋寶的位置：只找空地、不畫任何記號，離入口遠一點
  function syncWild(w, spot) {
    treasure = spot || null;
    const name = area; if (!w || !areas[name] || name === 'village' || name === 'ranch') return false;
    const all = [...w.items, ...(w.dig ? [w.dig] : []), ...(spot ? [spot] : [])].filter(o => o.a === name), b = areas[name].bounds; let moved = false, canReach = null;
    all.forEach(o => {
      if (o.x !== undefined && roomFor(name, o.x, o.z, 0.3) && (name !== 'farm' || fieldDist(o.x, o.z) > 0.8)) return;
      canReach = canReach || reachable(name); delete o.x; delete o.z;
      for (let i = 0; i < 900; i++) {
        const x = b[0] + 2 + Math.random() * (b[1] - b[0] - 4), z = b[2] + 2 + Math.random() * (b[3] - b[2] - 4);
        if (!wildOk(name, x, z, canReach) || (i < 700 && hiddenBehind(name, x, z)) || all.some(p => p !== o && p.x !== undefined && Math.hypot(p.x - x, p.z - z) < 3)) continue;
        if (o === spot && i < 600 && Math.hypot(x - actors.hero.root.position.x, z - actors.hero.root.position.z) < 16) continue;
        o.x = +x.toFixed(2); o.z = +z.toFixed(2); break;
      }
      moved = true;
    });
    const G = wildGroups[name] || (wildGroups[name] = new THREE.Group()); if (G.parent !== areaGroup[name]) areaGroup[name].add(G);
    G.clear(); twinkles[name] = [];
    w.items.filter(o => o.a === name && o.x !== undefined).forEach(o => {
      const tw = makeEmojiSprite('✨', 0.4); tw.position.set(o.x + 0.2, 0.95, o.z - 0.2); G.add(tw); twinkles[name].push(tw);      // 閃光：在草叢裡比較好找
      if (artSprite('forage_' + o.id, o.x, o.z, 0.95, G)) return;
      const s = makeEmojiSprite(FORAGE[o.id].emoji, 0.85); s.material.depthTest = true; s.material.alphaTest = 0.05; s.center.set(0.5, 0.1); s.renderOrder = 0;      // 還沒有美術圖
      s.position.set(o.x + DEPTH_BIAS, 0.95 * DEPTH_BIAS, o.z + DEPTH_BIAS); G.add(s);
    });
    if (w.dig && w.dig.a === name && w.dig.x !== undefined) {
      const { x, z } = w.dig;
      if (!artSprite('dig_spot', x, z, 1.5, G) && Assets.get('decal_dirt')) {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), new THREE.MeshLambertMaterial({ map: Assets.get('decal_dirt').texture, transparent: true, depthWrite: false, color: 0xc9a27a }));
        m.rotation.x = -Math.PI / 2; m.position.set(x, 0.03, z); m.renderOrder = -4; m.receiveShadow = true; G.add(m);
      }
      const t = labelSprite('🐾 挖挖看', 2.2); t.position.set(x, 1.5, z); G.add(t);
    }
    shadowDirty = true; return moved;
  }
  const enterVillage = () => enterArea('village');
  const leaveVillage = () => enterArea('farm');

  // ---------- WASD 移動 ----------
  const keys = { u: false, d: false, l: false, r: false };
  const KEYMAP = { KeyW: 'u', ArrowUp: 'u', KeyS: 'd', ArrowDown: 'd', KeyA: 'l', ArrowLeft: 'l', KeyD: 'r', ArrowRight: 'r' };
  // 轉向、切 App 或凍結頁面時，瀏覽器不一定會送出 keyup 或 blur。
  const clearArrows = () => { keys.u = keys.d = keys.l = keys.r = false; };
  window.addEventListener('keydown', e => {
    const k = KEYMAP[Assist.code(e)];
    if (!k || e.ctrlKey || e.metaKey || e.defaultPrevented || document.hidden ||
        e.target.closest?.('input,textarea,select,[contenteditable="true"]') ||
        document.querySelector('dialog[open],.cloud-pick,.ask-box')) return;
    if (!e.repeat) { keys[k] = true; cancelApproach(); }
    if (e.code.startsWith('Arrow')) e.preventDefault();
  });
  window.addEventListener('keyup', e => { const k = KEYMAP[Assist.code(e)]; if (k) keys[k] = false; });
  for (const name of ['blur','resize','pagehide']) window.addEventListener(name, clearArrows);
  document.addEventListener('freeze',clearArrows);
  document.addEventListener('visibilitychange',clearArrows);
  const stick = { x: 0, y: 0 };                  // 手機搖桿：-1～1，y 向上為正
  let tookOver = false;
  function cancelApproach() {
    const h = actors.hero;
    if (!h?.target || !World.canSteer?.()) return;
    tookOver = true;
    h.target = h.path = h.onArrive = null;
    World.cancelRoute?.();
  }
  function setStick(x, y) {
    stick.x = x; stick.y = y;
    if (x || y) cancelApproach();
  }
  const MOVE_SPEED = CONFIG.HERO_SPEED || 4.6;
  function updateManualMove(dt) {
    if (World.canSteer && !World.canSteer()) return;
    const sx = (keys.r ? 1 : 0) - (keys.l ? 1 : 0) || stick.x, sy = (keys.u ? 1 : 0) - (keys.d ? 1 : 0) || stick.y;
    if (!sx && !sy) return;
    const h = actors.hero, len = Math.hypot(sx, sy), k = 0.7071, slow = Math.min(1, 0.35 + len * 0.7);      // 搖桿推一點就慢慢走
    // 螢幕右 = (1,0,-1)、螢幕上 = (-1,0,-1)（等距攝影機在 +x,+z 方向）
    const wx = (sx / len - sy / len) * k, wz = (-sx / len - sy / len) * k;
    const p = h.root.position, step = MOVE_SPEED * slow * dt;
    cancelApproach();
    h.pose = null;
    const nx = p.x + wx * step, nz = p.z + wz * step;
    if (area === 'ranch') slideRanch(p, nx, nz);
    else if (blocked(p.x, p.z)) { p.x = nx; p.z = nz; }          // 已經卡在障礙物裡（例如務農後站在田裡）：允許自由走出來
    else {
      if (!blocked(nx, p.z)) p.x = nx;
      if (!blocked(p.x, nz)) p.z = nz;
    }
    faceBy(h, wx, wz);
    h.manual = true;
  }

  // 脫困：把主角（和隊伍）移到最近的可站位置
  function unstick() {
    const h = actors.hero, p = h.root.position;
    h.target = null; h.path = null; h.onArrive = null; h.pose = null; h.root.visible = true;
    if (blocked(p.x, p.z)) {
      outer: for (let r = 0.4; r < 8; r += 0.4) {
        for (let k = 0; k < 16; k++) {
          const a = k / 16 * Math.PI * 2, x = p.x + Math.cos(a) * r, z = p.z + Math.sin(a) * r;
          if (!blocked(x, z)) { p.set(x, 0, z); break outer; }
        }
      }
      if (blocked(p.x, p.z)) { const d = area === 'village' ? V3(SPOTS.vexit.x + 1.6, 0, SPOTS.vexit.z - 0.6) : area === 'forest' ? SPOTS.fexit : area === 'ranch' ? RanchMap.spawn : SPOTS.home; p.copy(d); }
    }
    placeParty(p.x, p.z);
  }

  // ---------- 尋路（A* + 拉直）：自動走路與小狗都用 ----------
  function rasterize(name, R, off, w, h, pad) {
    const A = areas[name], [x0, , z0] = A.bounds, cells = new Uint8Array(w * h), circles = A.circles, polys = A.polys; A.circles = []; A.polys = [];      // 圓和多邊形只算自己附近的格子
    const bad = (x, z) => blockedIn(name, x, z) || (pad && (blockedIn(name, x + pad, z) || blockedIn(name, x - pad, z) || blockedIn(name, x, z + pad) || blockedIn(name, x, z - pad)));
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (bad(x0 + (i + off) * R, z0 + (j + off) * R)) cells[j * w + i] = 1;
    A.circles = circles; A.polys = polys;
    for (const o of polys) {
      if (o.sp.userData.roaming) continue; // 移動中的動物只做即時碰撞，不把起點烙在尋路格上
      const i0 = Math.max(0, Math.floor((o.b[0] - pad - x0) / R - off)), i1 = Math.min(w - 1, Math.ceil((o.b[1] + pad - x0) / R - off)), j0 = Math.max(0, Math.floor((o.b[2] - pad - z0) / R - off)), j1 = Math.min(h - 1, Math.ceil((o.b[3] + pad - z0) / R - off));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = x0 + (i + off) * R, z = z0 + (j + off) * R; if (!cells[j * w + i] && (hitPoly(o, x, z) || pad && (hitPoly(o, x + pad, z) || hitPoly(o, x - pad, z) || hitPoly(o, x, z + pad) || hitPoly(o, x, z - pad)))) cells[j * w + i] = 1; }
    }
    for (const c of circles) {
      const r = c.r + pad * 0.8, i0 = Math.max(0, Math.floor((c.x - r - x0) / R - off)), i1 = Math.min(w - 1, Math.ceil((c.x + r - x0) / R - off)), j0 = Math.max(0, Math.floor((c.z - r - z0) / R - off)), j1 = Math.min(h - 1, Math.ceil((c.z + r - z0) / R - off));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const x = x0 + (i + off) * R, z = z0 + (j + off) * R;
        if ((x - c.x) ** 2 + (z - c.z) ** 2 < r * r && !A.frees.some(f => Math.abs(x - f.x) < f.hx && Math.abs(z - f.z) < f.hz)) cells[j * w + i] = 1;
      }
    }
    return { x0, z0, R, w, h, cells };
  }
  function fineGrid(name) {
    const A = areas[name], R = 0.25, [x0, x1, z0, z1] = A.bounds;
    return A.fine || (A.fine = rasterize(name, R, 0, Math.ceil((x1 - x0) / R) + 1, Math.ceil((z1 - z0) / R) + 1, 0));
  }
  function coarseGrid(name) {
    const A = areas[name], R = 0.5, [x0, x1, z0, z1] = A.bounds;
    return A.coarse || (A.coarse = rasterize(name, R, 0.5, Math.ceil((x1 - x0) / R), Math.ceil((z1 - z0) / R), 0.22));       // 稍微外擴，走路不貼著障礙
  }
  // 畜牧區木欄比低幀率的一步還窄，牧草車的斜角也可能落在格點之間。
  // 尋路拉直和實際移動共用同一段腳底軌跡，直接比對地圖上現有的固定輪廓。
  function ranchLineFree(a, b, avoidStock=false) {
    const A=areas.ranch, dx=b.x-a.x, dz=b.z-a.z;
    if (blockedIn('ranch',b.x,b.z,true)) return false;
    const left=Math.min(a.x,b.x), right=Math.max(a.x,b.x), top=Math.min(a.z,b.z), bottom=Math.max(a.z,b.z);
    // 和一條起點 (x,z)、方向 (u,v) 的有限邊線相交。
    const crosses=(x,z,u,v)=>{
      const det=dx*v-dz*u;
      if (!det) return false;
      const t=((x-a.x)*v-(z-a.z)*u)/det, s=((x-a.x)*dz-(z-a.z)*dx)/det;
      return t>0 && t<1 && s>=0 && s<=1;
    };
    // 此區的矩形都是沿地圖軸向的柵欄，池塘沒有開放碼頭。
    for (const {x,z,hx,hz} of A.rects) {
      if (right<=x-hx || left>=x+hx || bottom<=z-hz || top>=z+hz) continue;
      if (crosses(x-hx,z-hz,2*hx,0) || crosses(x-hx,z+hz,2*hx,0) ||
          crosses(x-hx,z-hz,0,2*hz) || crosses(x+hx,z-hz,0,2*hz)) return false;
    }
    for (const c of A.circles) {
      if (right<c.x-c.r || left>c.x+c.r || bottom<c.z-c.r || top>c.z+c.r) continue;
      if (distSeg(c.x,c.z,a,b)<c.r) return false;
    }
    for (const o of A.polys) {
      if (!o.sp.visible || (!avoidStock && o.sp.userData.roaming) || right<o.b[0] || left>o.b[1] || bottom<o.b[2] || top>o.b[3]) continue;
      if (o.r) {
        if (distSeg(o.x,o.z,a,b)<o.r) return false;
      } else {
        for (let i=0,j=o.p.length-1;i<o.p.length;j=i++) {
          const [x,z]=o.p[j];
          if (crosses(x,z,o.p[i][0]-x,o.p[i][1]-z)) return false;
        }
      }
    }
    for (const e of A.ells) {
      const unit=p=>({x:(p.x-e.x)/e.rx,z:(p.z-e.z)/e.rz});
      if (distSeg(0,0,unit(a),unit(b))<1) return false;
    }
    return true;
  }
  // 鍵盤、搖桿與犬的側滑也要檢查整段。被走動中的家畜擠到時仍可離開。
  function slideRanch(p, nx, nz) {
    const crowded=blockedIn('ranch',p.x,p.z);
    const move=(x,z)=>{
      if ((x===p.x && z===p.z) || !ranchLineFree(p,{x,z}) || (!crowded && blockedIn('ranch',x,z))) return false;
      p.x=x; p.z=z; return true;
    };
    return move(nx,nz) || move(nx,p.z) || move(p.x,nz);
  }
  function lineFree(name, a, b) {
    if (name === 'ranch') return ranchLineFree(a,b);
    const g = fineGrid(name), len = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(len / 0.25));
    for (let i = 1; i <= n; i++) {
      const t = i / n, ix = Math.round((a.x + (b.x - a.x) * t - g.x0) / g.R), iy = Math.round((a.z + (b.z - a.z) * t - g.z0) / g.R);
      if (ix < 0 || iy < 0 || ix >= g.w || iy >= g.h || g.cells[iy * g.w + ix]) return false;
    }
    return true;
  }
  // 回傳從 from 走到 to 的路徑點（不含起點，最後一點是 to）
  // 尋路同步執行，工作區只保留最大地圖所需容量。路徑點仍由每次呼叫各自持有。
  let searchSpace;
  function findPath(name, from, to) {
    if (lineFree(name, from, to)) return [to.clone()];
    const g = coarseGrid(name), { x0, z0, R, w, h, cells } = g, N = w * h;
    const free = (i, j) => i >= 0 && j >= 0 && i < w && j < h && !cells[j * w + i];
    const nearest = p => {
      const ci = clamp(Math.floor((p.x - x0) / R), 0, w - 1), cj = clamp(Math.floor((p.z - z0) / R), 0, h - 1);
      // 靠近欄杆時，最近的空格可能在另一側。起、終點都要能連上格心。
      const connected=(i,j)=>free(i,j) && (name!=='ranch' || ranchLineFree(p,{x:x0+(i+.5)*R,z:z0+(j+.5)*R}));
      if (connected(ci, cj)) return cj * w + ci;
      let best = -1, bd = 1e9;
      for (let r = 1; r < 40 && best < 0; r++) {
        for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) {
          if (Math.max(Math.abs(di), Math.abs(dj)) !== r || !connected(ci + di, cj + dj)) continue;
          const d = di * di + dj * dj; if (d < bd) { bd = d; best = (cj + dj) * w + ci + di; }
        }
      }
      return best;
    };
    const s = nearest(from), e = nearest(to);
    if (s < 0 || e < 0) return [to.clone()];
    if (!searchSpace || searchSpace.gS.length < N) {
      searchSpace = { gS: new Float32Array(N), par: new Int32Array(N), stamp: new Int32Array(N), epoch: 0, hf: [], hi: [] };
    }
    const {gS, par, stamp, hf, hi} = searchSpace;
    // 正值是本輪候選，負值是已走訪；上一輪的成本及父節點不參與比較。
    if (searchSpace.epoch === 0x7fffffff) { stamp.fill(0); searchSpace.epoch = 0; }
    const epoch = ++searchSpace.epoch;
    hf.length = hi.length = 0;
    stamp[s] = epoch; par[s] = -1;
    const push = (f, i) => { let k = hf.length; hf.push(f); hi.push(i); while (k > 0) { const p = (k - 1) >> 1; if (hf[p] <= hf[k]) break; [hf[p], hf[k]] = [hf[k], hf[p]]; [hi[p], hi[k]] = [hi[k], hi[p]]; k = p; } };
    const pop = () => {
      const top = hi[0], lf = hf.pop(), li = hi.pop();
      if (hf.length) { hf[0] = lf; hi[0] = li; let k = 0; for (;;) { let l = 2 * k + 1, r = l + 1, m = k; if (l < hf.length && hf[l] < hf[m]) m = l; if (r < hf.length && hf[r] < hf[m]) m = r; if (m === k) break; [hf[m], hf[k]] = [hf[k], hf[m]]; [hi[m], hi[k]] = [hi[k], hi[m]]; k = m; } }
      return top;
    };
    const ei = e % w, ej = (e / w) | 0, hh = (i, j) => { const dx = Math.abs(i - ei), dz = Math.abs(j - ej); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
    gS[s] = 0; push(hh(s % w, (s / w) | 0), s);
    let found = false;
    while (hf.length) {
      const cur = pop(); if (stamp[cur] === -epoch) continue; stamp[cur] = -epoch;
      if (cur === e) { found = true; break; }
      const ci = cur % w, cj = (cur / w) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const ni = ci + di, nj = cj + dj;
        if (!free(ni, nj) || (di && dj && (!free(ci + di, cj) || !free(ci, cj + dj)))) continue;
        const nx = nj * w + ni, ng = gS[cur] + (di && dj ? 1.414 : 1);
        if (Math.abs(stamp[nx]) !== epoch || ng < gS[nx]) { if (stamp[nx] !== -epoch) stamp[nx] = epoch; gS[nx] = ng; par[nx] = cur; push(ng + hh(ni, nj), nx); }
      }
    }
    if (!found) return [to.clone()];
    const cellsPath = [];
    for (let c = e; c >= 0; c = par[c]) cellsPath.push(V3(x0 + ((c % w) + 0.5) * R, 0, z0 + (((c / w) | 0) + 0.5) * R));
    cellsPath.reverse();
    const pts = [from.clone(), ...cellsPath, to.clone()];
    const out = []; let idx = 0;                    // 拉直：能直走就跳過中間點
    while (idx < pts.length - 1) {
      let j = pts.length - 1;
      while (j > idx + 1 && !lineFree(name, pts[idx], pts[j])) j--;
      out.push(pts[j]); idx = j;
    }
    return out;
  }
  function walkTo(a, goal, cb) {
    const pts = findPath(a.area || area, a.root.position, goal);
    // 無路時 findPath 的直線備案不能穿過柵欄，也不能回報已抵達。
    if (a.area==='ranch' && pts.some((q,i)=>!ranchLineFree(i ? pts[i-1] : a.root.position,q))) {
      a.path=a.target=a.onArrive=null;
      if (cb) cb(false);
      return false;
    }
    a.path = pts.slice(1); a.target = pts[0]; a.onArrive = cb || null;
    return true;
  }
  // 小狗用：直線走得到就直走，否則（限頻）重新算路
  function steer(a, goal) {
    const A = a.area || area;
    if (lineFree(A, a.root.position, goal)) { a.path = null; a.target = goal; }
    else if ((a.replanT || 0) <= 0) { a.replanT = 0.5; const pts = findPath(A, a.root.position, goal); a.target = pts[0]; a.path = pts.slice(1); }
  }

  // 點擊 NPC / 小狗（射線偵測）
  function ray(clientX, clientY, list, select) {
    const r = renderer.domElement.getBoundingClientRect();
    const v = new THREE.Vector2(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
    const rc = new THREE.Raycaster(); rc.setFromCamera(v, camera);
    const hits=rc.intersectObjects(list, false);
    return (select ? select(hits) : hits[0]) || null;
  }
  // 點地面走過去（手機用）：螢幕座標 → 地面座標 → 尋路；點到走不到的地方就走到附近
  function walkToScreen(cx, cy) {
    const r = renderer.domElement.getBoundingClientRect(), rc = new THREE.Raycaster(), hit = V3(0, 0, 0), b = areas[area] && areas[area].bounds;
    rc.setFromCamera(new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1), camera);
    if (!b || !rc.ray.intersectPlane(new THREE.Plane(V3(0, 1, 0), 0), hit)) return false;
    hit.x = clamp(hit.x, b[0] + 0.5, b[1] - 0.5); hit.z = clamp(hit.z, b[2] + 0.5, b[3] - 0.5);
    if (blocked(hit.x, hit.z)) {
      let ok = false;
      outer: for (let d = 0.5; d < 5; d += 0.5) for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2, x = hit.x + Math.cos(a) * d, z = hit.z + Math.sin(a) * d; if (!blocked(x, z)) { hit.x = x; hit.z = z; ok = true; break outer; } }
      if (!ok) return false;
    }
    return heroGoToPos(hit);
  }
  function pickNpc(cx, cy) { const h = ray(cx, cy, Object.values(npcActors).map(a => a.sprite)); return h ? h.object.userData.npc : null; }
  function dogSprites() {
    return Object.values(dogActors).filter(a => a.root.visible && (a.area || 'farm') === area).map(a => a.sprite);
  }
  let boardSprite=null;
  function pickDogBoard(cx,cy,overDog=false){
    if(area!=='farm'||!boardSprite)return false;
    const hit=ray(cx,cy,[boardSprite]);
    // 隨行犬的透明邊緣也能被射線選中，保留木牌正中央可點擊。
    if(overDog)return !!hit && hit.uv.x>.2 && hit.uv.x<.8 && hit.uv.y>.32 && hit.uv.y<.83;
    return !!hit && hit.uv.x>.06 && hit.uv.x<.94 && hit.uv.y>.13 && hit.uv.y<.95;
  }
  function pickDog(cx, cy) {
    if(area==='ranch')return ranchTarget(cx,cy)?.dog??null;
    const h = ray(cx, cy, dogSprites()); return h ? h.object.userData.dogId : null;
  }
  // 附近的狗（含隨行的），由近到遠
  function dogsNear(x, z, r, onlyStay = true) {
    const out = [];
    for (const id in dogActors) {
      const a = dogActors[id];
      if ((a.area || 'farm') !== area || !a.root.visible || (onlyStay && partyIds.includes(id))) continue;
      const d = Math.hypot(a.root.position.x - x, a.root.position.z - z);
      if (d < r) out.push({ id, d });
    }
    return out.sort((p, q) => p.d - q.d);
  }

  // ---------- 角色（Billboard） ----------
  function makeActor(sheetName, height, x, z) {
    const sheet = Assets.get(sheetName);
    const tex = sheet.texture.clone();    // 每個角色獨立的 offset
    tex.needsUpdate = true;
    tex.repeat.set(1 / sheet.frames, 1);
    const sprite = new THREE.Sprite(lit(new THREE.SpriteMaterial({ map: tex, transparent: true, alphaTest: 0.05 }), 'actor'));
    sprite.center.set(0.5, 0.04);         // 以腳底為錨點
    height *= sheet.artScale || 1;        // 美術圖四周有留白，Art.apply 會設定放大倍率
    const w = height * sheet.aspect;
    sprite.scale.set(w, height, 1);
    const root = new THREE.Group();
    root.add(sprite);
    addSunShadow(sprite, { actorRoot: root });
    root.position.set(x, 0, z);
    scene.add(root);
    const a = { root, sprite, tex, frames: sheet.frames, baseW: w, baseH: height, facing: 1, area: 'farm',
      target: null, path: null, speed: 7.2, frame: 0, pose: null, t: 0, onArrive: null, bounce: 0 };
    setFrame(a, 0);
    return a;
  }
  // 左右翻轉：Three.js 的 Sprite 會忽略負的 scale，所以改成把貼圖水平反轉（repeat 取負、offset 對到格子右邊）
  function setFrame(a, i) {
    a.frame = i; const k = 1 / a.frames;
    if (a.facing < 0) { a.tex.repeat.x = -k; a.tex.offset.x = (i + 1) * k; }
    else { a.tex.repeat.x = k; a.tex.offset.x = i * k; }
  }
  function faceBy(a, dx, dz) {
    const sx = dx - dz;                    // 等距視角下的螢幕水平分量
    if (Math.abs(sx) > 0.001) a.facing = sx > 0 ? 1 : -1;
    setFrame(a, a.frame);
  }

  // 小狗的姿勢：換成專屬動作圖、旋轉、伸縮；c 為 null 時恢復原狀
  function poseDog(a, c) {
    const s = a.sprite, use = c && c.sheet;
    if (use) { if (!a.base) a.base = { tex: a.tex, frames: a.frames }; if (a.tex !== use.texture) { a.tex = use.texture; a.frames = use.frames; s.material.map = a.tex; } }
    else if (a.base) { a.tex = a.base.tex; a.frames = a.base.frames; a.base = null; s.material.map = a.tex; }
    s.material.rotation = c && c.rot || 0; s.scale.set(a.baseW * (c && c.sx || 1), a.baseH * (c && c.sy || 1), 1); a.posed = !!c;
  }
  let ropeTexture;
  function updateActor(a, dt) {
    a.t += dt;
    let moving = false;
    if (a.manual) { moving = true; a.manual = false; }
    if (a.target) {
      const p = a.root.position, dx = a.target.x - p.x, dz = a.target.z - p.z, dist = Math.hypot(dx, dz);
      // 畜牧區確實走到轉角才換目標，避免提早轉彎時切過障礙邊緣。
      if (dist < (a.area === 'ranch' ? 1e-6 : 0.08)) {
        a.target = null;
        if (a.path && a.path.length) a.target = a.path.shift();
        else { a.path = null; const cb = a.onArrive; a.onArrive = null; if (cb) cb(); }
      } else {
        const step = Math.min(dist, a.speed * dt), nx = p.x + dx / dist * step, nz = p.z + dz / dist * step;
        if (!a.isDog) { p.x = nx; p.z = nz; moving = true; }
        else if (a.area==='ranch') {
          const prevX=p.x,prevZ=p.z;
          moving=slideRanch(p,nx,nz);
          // 被家畜擋住時，沿單軸滑動的餘量會趨近於零，應重新找落點。
          if (!moving || Math.hypot(p.x-prevX,p.z-prevZ)<step*.02) {
            a.target=a.path=null; a.replanT=0;
          }
        }
        else {      // 小狗會被樹、建築擋住：滑過去或放棄
          const A = a.area || area;
          if (blockedIn(A, p.x, p.z) || !blockedIn(A, nx, nz)) { p.x = nx; p.z = nz; moving = true; }
          else if (!blockedIn(A, nx, p.z)) { p.x = nx; moving = true; }
          else if (!blockedIn(A, p.x, nz)) { p.z = nz; moving = true; }
          else { a.target = null; a.path = null; }
        }
        faceBy(a, dx, dz);
      }
    }
    if (a === actors.hero) {
      if (moving) { setFrame(a, Math.floor(a.t * 6) % 2 ? 1 : 0); a.sprite.position.y = Math.abs(Math.sin(a.t * 12)) * 0.12; }
      else if (a.pose === 'farm') { setFrame(a, 2); a.sprite.position.y = Math.abs(Math.sin(a.t * 8)) * 0.1; }
      else if (a.pose === 'fish') { setFrame(a, 3); a.sprite.position.y = 0; }
      else { setFrame(a, 0); a.sprite.position.y = 0; }
    } else { // dog：坐 / 跑 / 跳
      const g = moving && DogLife.gait(a), c = g || !moving && !(a.bounce > 0) && a.act;
      if (c || a.posed) poseDog(a, c || null);
      if (c) { setFrame(a, c.f || 0); a.stopT = g ? 0 : 1; a.sprite.position.y = c.y || 0; }
      else if (moving) { a.stopT = 0; setFrame(a, 1); a.sprite.position.y = Math.abs(Math.sin(a.t * 14)) * 0.1; }
      else if (a.bounce > 0) { a.stopT = 0; a.bounce -= dt; setFrame(a, 2); a.sprite.position.y = Math.abs(Math.sin(a.t * 10)) * 0.4; }
      else { a.stopT = (a.stopT || 0) + dt; setFrame(a, a.stopT < 1 ? 1 : 0); a.sprite.position.y = 0; }   // 停下 1 秒後才坐下，跟隨時不會一直坐下
    }
    applyDepthBias(a);
    if(a.doing==='toy'&&!partyIds.includes(a.dogId)){
      if(!a.rope){
        ropeTexture ||= new THREE.TextureLoader().load(Art.icon('brook_toy'));
        a.rope=new THREE.Sprite(new THREE.SpriteMaterial({map:ropeTexture,transparent:true,depthWrite:false,depthTest:false}));
        a.root.add(a.rope);a.rope.renderOrder=999;
      }
      const h=a.baseH;
      a.rope.visible=true;a.rope.scale.setScalar(.48*h);
      const mouth=Meadow.muzzle(a.tex.image,a.frames,a.frame);
      a.rope.center.set(.5-a.facing*(mouth.x-.5)*a.sprite.scale.x/(.48*h),.5);
      a.rope.position.copy(a.sprite.position);a.rope.position.y+=a.sprite.scale.y*(.96-mouth.y)/.83;
      a.rope.material.rotation=a.facing*.1*Math.sin(a.t*7);
    }else if(a.rope)a.rope.visible=false;
  }

  // 角色是「貼圖看板」，深度只看腳底，所以站在建築旁邊時會被屋頂蓋到頭。
  // 解法：沿著攝影機方向把看板往前推一點（正交攝影機下畫面位置不變，只改深度）。
  // 如果角色真的在建築/樹的「後面」，就不推，讓建築正常遮住他。
  const DEPTH_BIAS = 1.4;
  function isBehind(px, pz, o) {
    return px + pz < o.x + o.z - 0.25 * (o.hx + o.hz) && Math.abs((px - pz) - (o.x - o.z)) < o.hx + o.hz + 0.3;
  }
  function applyDepthBias(a) {
    const p = a.root.position, A = areas[a.area || area];
    let k = DEPTH_BIAS;
    // 立牌美術（art）和角色推前的距離相同，深度會自然排好，只有 3D 佔位才需要特別處理
    if (A && (A.occ.some(o => !o.art && isBehind(p.x, p.z, o)) || !Art.have('tree_spring') && A.trees.some(t => isBehind(p.x, p.z, { x: t.x, z: t.z, hx: t.r * 2.2, hz: t.r * 2.2 })))) k = 0;
    a.sprite.position.x = k; a.sprite.position.z = k; a.sprite.position.y += 0.95 * k;
  }

  // ---------- 對外：移動 / 姿勢 ----------
  function heroGoTo(spotName, cb) { const h = actors.hero; h.pose = null; walkTo(h, SPOTS[spotName], cb); }
  function heroGoToPos(pos, cb) { const h = actors.hero; h.pose = null; return walkTo(h, pos, cb); }
  function setHeroPose(p) { actors.hero.pose = p; }
  function dogBounce(sec = 1) { partyIds.forEach((id, i) => { if (dogActors[id]) dogActors[id].bounce = sec + i * 0.15; }); if (!partyIds.length) actors.dog.bounce = sec; }

  // ---------- 多隻小狗：隨行的跟著主角，其餘在整個莊園自由走動，晚上聚到狗屋旁睡覺 ----------
  const dogActors = {};      // id -> actor
  let partyIds = [];         // 隨行隊伍（最多 5 隻，第 1 隻是隊長）
  let defaultDog = null;
  function randomFarmSpot(cx, cz, rMin, rMax) {
    for (let k = 0; k < 14; k++) {
      let x, z;
      if (cx === undefined) { x = L.doghouse.x + (Math.random() - 0.5) * 44; z = L.doghouse.z - 6 + (Math.random() - 0.5) * 34; }
      else { const ang = Math.random() * Math.PI * 2, r = rMin + Math.random() * (rMax - rMin); x = cx + Math.cos(ang) * r; z = cz + Math.sin(ang) * r; }
      if (roomFor('farm', x, z, 0.45)) return V3(x, 0, z);
    }
    return V3(SPOTS.home.x, 0, SPOTS.home.z);
  }
  const nightNow = () => displayHour >= CONFIG.NIGHT_START;
  function dogHomeSpot() {
    if (decoState.bench && Math.random() < 0.5) return randomFarmSpot(BENCH.x, BENCH.z + 1.0, 0.2, 0.8);       // 長椅旁趴著
    return randomFarmSpot(L.doghouse.x + 1.4, L.doghouse.z + 2.4, 0.8, 3.2);
  }
  // 成犬肩高（cm）、走路第一格的肩線高度（基準格高 120px，已含 poseK）。
  // 衣帽與耳尖不算肩高。傳說犬依外形配對，來源和配對見 DOG_SIZE.md。
  // [犬種肩高 cm, 走路圖肩高 px, 放大倍率]：照真實比例小型犬在手機上太小，所以另外調整，分成小（身高 100～113）、中（122～128）、大（140 以上）三級，見 DOG_SIZE.md；沒寫倍率就是 1
  const dogMeasurements = {
    papillon_daisy: [24, 47, 1.672], // 小雛菊蝴蝶犬
    cocker_cherry: [40, 42, 1.124], // 櫻桃可卡犬
    westie_lily: [27, 46, 1.542], // 鈴蘭西高地
    sheltie_lavender: [37, 50, 1.347], // 薰衣草喜樂蒂
    chow_peach: [50, 51, 1.194], // 蜜桃松獅
    schnauzer_tulip: [33, 43, 1.235], // 鬱金香雪納瑞
    chihuahua_flower: [20, 46, 1.806], // 花仙子吉娃娃
    shiba_rain: [38, 48, 1.363], // 春雨柴犬
    collie_apple: [52, 46, 1.087], // 青蘋果邊牧
    oldenglish_cotton: [58, 50, 1.085], // 棉花糖古牧
    labrador_sprout: [58, 47, 1.07], // 綠芽拉布拉多
    bichon_rabbit: [27, 47, 1.495], // 白兔比熊
    dalmatian_wave: [54, 46, 1.049], // 海浪大麥町
    labrador_rescue: [58, 48, 1.138], // 救生員拉布拉多
    bullterrier_dive: [54, 49, 1.134], // 潛水員牛頭梗
    italiangreyhound_lemon: [35, 49, 1.526], // 檸檬義大利靈緹
    basset_hawaii: [34, 40, 1.062], // 夏威夷巴吉度
    boston_soda: [40, 47, 1.204], // 蘇打冰波士頓
    chihuahua_pineapple: [20, 44, 1.979], // 鳳梨短毛吉娃娃
    samoyed_sailor: [55, 50, 1.089], // 水手薩摩耶
    husky_ice: [55, 48, 1.058], // 冰棒哈士奇
    aussie_surf: [52, 49, 1.232], // 衝浪澳牧
    poodle_mango: [25, 42, 1.647], // 芒果雪酪貴賓
    dachshund_shell: [21.6, 40, 1.965], // 貝殼長毛臘腸
    kai_chestnut: [47, 50, 1.303], // 栗子土佐風甲斐犬
    bulldog_pumpkin: [38, 49, 1.403], // 南瓜英鬥
    roughcollie_wheat: [61, 49, 1.117], // 麥穗蘇格蘭牧羊犬
    scottie_mushroom: [25, 45, 1.632], // 蘑菇斯科特
    cocker_caramel: [37, 48, 1.449], // 焦糖可卡犬
    akita_ginkgo: [64, 49, 1.076], // 銀杏秋田犬
    saintbernard_maple: [73, 53, 1.076], // 楓糖聖伯納
    doberman_forest: [66, 50, 1.105], // 森林獵手杜賓
    cardigan_yam: [29, 42, 1.405], // 烤地瓜柯基
    rottweiler_coffee: [62, 53, 1.155], // 咖啡豆羅威納
    beagle_harvest: [36.5, 47, 1.456], // 豐收米格魯
    pomeranian_squirrel: [23, 49, 1.983], // 松鼠博美
    malamute_aurora: [61, 52, 1.032], // 極光阿拉斯加
    pyrenees_snow: [72, 47, 0.945], // 雪山大白熊
    newfoundland_hearth: [69, 51, 1.131], // 壁爐紐芬蘭
    bichon_snowman: [27, 46, 1.511], // 雪人比熊
    retriever_reindeer: [56, 50, 1.109], // 馴鹿黃金獵犬
    saintbernard_santa: [73, 50, 1.018], // 聖誕老人聖伯納
    gsd_cedar: [61, 49, 0.991], // 雪松德牧
    poodle_cocoa: [52, 47, 1.06], // 熱可可貴賓
    frenchie_penguin: [31, 45, 1.233], // 企鵝法鬥
    japanesespitz_ice: [34, 50, 1.347], // 雪精靈日本狐狸犬
    shihtzu_gingerbread: [25, 49, 1.575], // 薑餅西施犬
    yorkie_newyear: [20, 46, 2], // 跨年約克夏
    spirit_sakura: [64, 48, 0.982], // 櫻吹雪神犬（參照原型犬種）
    spirit_butterfly: [24, 47, 1.748], // 蝶夢精靈犬（參照原型犬種）
    spirit_ocean: [69, 50, 0.963], // 深海龍宮犬（參照原型犬種）
    spirit_sun: [50, 49, 1.184], // 太陽獅王犬（參照原型犬種）
    spirit_maple: [61, 47, 1.012], // 楓林守護犬（參照原型犬種）
    spirit_pumpkin: [25, 46, 1.691], // 幽夜南瓜犬（參照原型犬種）
    spirit_frost: [72, 53, 1.112], // 冰霜巨狼犬（參照原型犬種）
    spirit_galaxy: [37, 49, 1.469], // 銀河星塵犬（參照原型犬種）
    shiba_sakura: [38, 58, 1.42], // 櫻花柴犬
    corgi_straw: [27.5, 50, 1.46], // 草帽柯基
    poodle_wreath: [31.5, 52, 1.38], // 花環貴賓
    retriever_sun: [56, 50], // 向日葵黃金獵犬
    collie_basket: [52, 55, 1.13], // 竹簍邊境牧羊犬
    akita_leaf: [64, 54], // 楓葉秋田犬
    husky_scarf: [55, 50], // 紅圍巾哈士奇
    samoyed_snow: [55, 61, 1.14], // 雪球薩摩耶
    bichon_clover: [27, 46, 1.40], // 幸運草比熊
    shiba_bandana: [38, 54, 1.31], // 頭巾柴犬
    beagle_spring: [36.5, 47, 1.32], // 春日米格魯
    dachshund_spring: [21.6, 39, 1.64], // 春日臘腸犬
    maltese_spring: [22, 47, 1.63], // 春日瑪爾濟斯
    pomeranian_spring: [21, 51, 1.90], // 春日博美
    bichon_strawberry: [27, 50, 1.49], // 草莓比熊
    maltese_strawberry: [22, 48, 1.85], // 草莓瑪爾濟斯
    pug_bee: [29.2, 49, 1.32], // 小蜜蜂巴哥
    jrt_sailor: [27.5, 54, 1.63], // 水手傑克羅素
    frenchie_goggles: [29.5, 48, 1.22], // 護目鏡法鬥
    corgi_watermelon: [27.5, 48, 1.38], // 西瓜柯基
    beagle_acorn: [36.5, 49, 1.28], // 橡果米格魯
    bernese_barrel: [64, 62, 1.14], // 酒桶伯恩山
    cavalier_beret: [31.8, 46, 1.23], // 貝雷帽騎士查理王
    pomeranian_pinecone: [21, 56, 2.00], // 松果博美
    pomeranian_xmas: [21, 51, 1.97], // 聖誕博美
    schnauzer_earmuff: [32.5, 52, 1.34], // 耳罩迷你雪納瑞
    dachshund_plaid: [21.6, 40, 1.70], // 格紋臘腸犬
    rainbow_hound: [56, 49, 1.09], // ⭐ 彩虹獵犬
    moon_dog: [55, 46], // ⭐ 月光犬
    thunder_wolf: [64, 52], // ⭐ 雷霆狼犬
    deer_forest: [52, 51], // ⭐ 森林鹿靈犬
    unicorn_crystal: [31.5, 53, 1.42], // ⭐ 水晶獨角獸犬
    clockwork_astral: [52, 52, 1.09], // ⭐ 星軌發條犬
    qilin_crimson: [64, 51], // ⭐ 赤紅麒麟犬
    fox_three: [38, 52, 1.28], // ⭐ 三尾狐犬
  };
  const dogShoulder = id => { const p = dogMeasurements[id]; return p ? p[0] * (p[2] || 1) : 50; };      // 遊戲裡的肩高（cm），分體型用
  function dogActorHeight(id) {
    const pair = dogMeasurements[id];
    if (!pair) return 1.15;
    const [cm, shoulderPx, k = 1] = pair;
    // 每公分肩高換算為 0.018 場景單位。makeActor 另乘小狗圖的 1.45 留白補償。
    return cm * k * 0.018 * 120 / (shoulderPx * 1.45);
  }
  let dogGeneration = 0, addPartyActor;
  function syncDogs(s) {
    const generation = ++dogGeneration;
    stillT=0; inviteWait=0; lastVisitor=null;
    clearEmotes();
    for (const id in dogActors) DogLife.end(dogActors[id]);
    for (const id in dogActors) {
      const a = dogActors[id];
      scene.remove(a.root);
      // 只回收 makeActor 的獨立貼圖與名牌，姿勢貼圖由 DogLife 管理。
      (a.base?.tex || a.tex).dispose();
      a.sprite.material.dispose();
      a.tag.material.map.dispose();
      a.tag.material.dispose();
      delete dogActors[id];
    }
    const owned = s.dogs.concat(Divine.home(s));
    // 角色就緒才加入場景，舊讀檔的回呼不得改動現有隊伍。
    const current = () => generation === dogGeneration && s === Game.s;
    async function fillFarm() {
      while (current()) {
        const missing = owned.filter(d => !dogActors[d.id]);
        if (!missing.length) return;
        const priority = [...s.party, ...Dogs.helpers(s)];
        missing.sort((a,b) => Number(priority.includes(b.id))-Number(priority.includes(a.id)));
        for (let i=0; i<missing.length && current(); i+=2) {
          await Promise.all(missing.slice(i,i+2).map(d => Art.needDog(d.id)));
          if (!current()) return;
          missing.slice(i,i+2).forEach(d => addActor(d,owned.indexOf(d)));
          if (s.party.some(id => dogActors[id] && !partyIds.includes(id))) setParty(s.party);
          await new Promise(resolve => setTimeout(resolve, 40));
        }
        if (missing.some(d => !Art.dogReady(d.id))) await new Promise(resolve => setTimeout(resolve,5000));
      }
    }
    if (!owned.length) { partyIds = []; actors.dog = defaultDog; defaultDog.root.visible = false; return; }      // 重新開始後沒有小狗：隊伍要清空，不然主角回小屋時會出錯
    defaultDog.root.visible = false;
    const hp = actors.hero.root.position;
    function addActor(d,i) {
      if (!Art.dogReady(d.id) || dogActors[d.id]) return;
      const guardian = Divine.byId(d.id);
      if (guardian && !Assets.get('dog_'+d.id)) return;
      const inParty = !guardian && s.party.includes(d.id);
      const start = inParty ? V3(hp.x - 0.8 - s.party.indexOf(d.id) * 0.2, 0, hp.z + 0.6 + (i % 3) * 0.3) : (nightNow() ? dogHomeSpot() : randomFarmSpot());
      const a = makeActor(Assets.dogSheetName(d.id, d.shiny), dogActorHeight(d.id) * (guardian?.size || 1), start.x, start.z);
      a.isDog = true; a.area = inParty ? area : 'farm';
      a.sprite.userData.dogId = d.id; a.dogId = d.id; a.trait = d.trait; a.shiny = d.shiny; a.restT = Math.random() * 2.5;
      a.guardian = guardian;
      a.tag = labelSprite((guardian || DOG_BY_ID[d.id]).name, 1.9, 30);
      a.tag.position.set(0, a.baseH + 0.24, 0); a.tag.visible = false; a.root.add(a.tag);
      a.wanderT = Math.random() * 3; a.idleT = Math.random() * 3; a.slot = 0;
      dogActors[d.id] = a;
    }
    addPartyActor = id => { const i = owned.findIndex(d => d.id === id); if (i >= 0) addActor(owned[i],i); };
    owned.forEach(addActor);
    setTimeout(fillFarm, 150);
    setParty(s.party);
  }
  function setParty(ids) {
    const generation = dogGeneration;
    if (addPartyActor) ids.filter(id => !dogActors[id] && Art.dogReady(id)).forEach(addPartyActor);
    ids.filter(id => !Art.dogReady(id)).forEach(id => Art.needDog(id).then(ok => {
      if (ok && generation === dogGeneration && Game.s.party.includes(id) && !dogActors[id]) { addPartyActor(id); setParty(Game.s.party); }
    }));
    clearEmotes();
    for (const id in dogActors) DogLife.end(dogActors[id]);
    partyIds = ids.filter(id => dogActors[id] && !dogActors[id].guardian);
    if(area==='ranch')applyView();
    partyIds.forEach((id, i) => {
      const a=dogActors[id];
      a.slot=i;
      // 從「留在家」切回隨行時，犬還在莊園座標，不能從另一張地圖直接尋路。
      if(area==='ranch'&&a.area!==area){
        a.root.position.copy(ranchPackSpot(a,true)||actors.hero.root.position);
        a.path=a.target=null;a.replanT=0;a.idleT=2;
      }
      a.area=area;
    });
    for (const id in dogActors) {
      if (partyIds.includes(id)) continue;
      const a = dogActors[id];
      if (a.area !== 'farm' || !areas.farm || blockedIn('farm', a.root.position.x, a.root.position.z) && Math.abs(a.root.position.x) > 40) {
        const p = randomFarmSpot(); a.root.position.set(p.x, 0, p.z);     // 留在家的小狗回到莊園
      }
      a.area = 'farm'; a.target = null; a.path = null;
    }
    actors.dog = dogActors[partyIds[0]] || defaultDog;     // 隊長
  }
  const setActiveDog = id => setParty([id]);
  function dogPos(id) { const a = dogActors[id] || actors.dog; return a.root.position; }
  function dogJump(id, sec = 1.4) { const a = dogActors[id] || actors.dog; if (dogActors[id] && !partyIds.includes(id)) DogLife.attend(a); a.bounce = sec; }
  function dogFace(id, x, z) { const a = dogActors[id]; if (a && !partyIds.includes(id)) DogLife.attend(a); if (a) faceBy(a, x - a.root.position.x, z - a.root.position.z); }

  // 留守小狗要做的事在 js/doglife.js，這裡提供場景資訊與特效
  let farmBall = null, farmBowl = null;
  const clods = [], holes = [];
  DogLife.init({
    invite: offerVisit, emote, paws: pawTrack, steer: (a, g) => steer(a, V3(g.x, 0, g.z)), faceBy, pop, spot: (x, z, r0, r1) => randomFarmSpot(x, z, r0, r1), home: dogHomeSpot, hour: () => displayHour,
    hero: () => actors.hero.root.position,
    heroDist: p => Math.hypot(actors.hero.root.position.x - p.x, actors.hero.root.position.z - p.z),
    homeDist: p => Math.hypot(p.x - L.doghouse.x, p.z - L.doghouse.z),
    list: () => Object.keys(dogActors).filter(id => !partyIds.includes(id) && !dogActors[id].guardian).map(id => dogActors[id]),
    posts: () => [SPOTS.home, SPOTS.gate, SPOTS.sign, SPOTS.doghouse], fieldEdge: id => id===TwigStory.id && Dogs.owned(Game.s,id)?.after?.end && field.twigs ? field.twigs.root.position : SPOTS.farm, field: () => ({ x: F.x, z: F.z }),
    bowl: () => farmBowl, ball: () => farmBall, bench: () => decoState.bench ? BENCH : null,
    // 挖土：地上留一塊翻過的土，30 秒後慢慢消失；clod＝飛出去的小土塊。都用現有的泥土貼花
    dirt(x, z) {
      const sh = Assets.get('decal_dirt'), m = new THREE.Mesh(shadowPlane, new THREE.MeshBasicMaterial({ map: sh && sh.texture, color: sh ? 0xc8a888 : 0x7a5232, transparent: true, opacity: 0, depthWrite: false }));
      m.rotation.set(-Math.PI / 2, 0, Math.random() * 6); m.position.set(x, 0.05, z); m.renderOrder = -3; areaGroup.farm.add(m);
      const h = { m, t: 0, grow(k) { m.scale.setScalar(0.5 + 0.7 * Math.min(1, k)); h.o = Math.min(1, k * 1.5); } }; h.grow(0); holes.push(h); return h;
    },
    clod(x, z, side) {
      const sh = Assets.get('decal_dirt'); if (!sh || clods.length > 40) return;
      const s = new THREE.Sprite(spriteMats._clod || (spriteMats._clod = lit(new THREE.SpriteMaterial({ map: sh.texture, transparent: true, color: 0xb08a62 }), 'scene')));
      const k = 0.2 + Math.random() * 0.12; s.scale.set(k, k, 1); s.position.set(x + 1.4, 1.33 + 0.15, z + 1.4); areaGroup.farm.add(s);
      const v = 0.9 + Math.random() * 1.2; clods.push({ s, vx: side * v * 0.7, vz: -side * v * 0.7, vy: 2.2 + Math.random() * 1.4, t: 0 });
    }
  });
  function updateLifeFx(dt) {
    for (let i = clods.length - 1; i >= 0; i--) { const c = clods[i]; c.t += dt; c.vy -= 9 * dt; c.s.position.x += c.vx * dt; c.s.position.z += c.vz * dt; c.s.position.y += c.vy * dt; if (c.s.position.y < 1.36 || c.t > 2) { areaGroup.farm.remove(c.s); clods.splice(i, 1); } }
    for (let i = holes.length - 1; i >= 0; i--) { const h = holes[i]; h.t += dt; h.m.material.opacity = 0.85 * h.o * Math.min(1, Math.max(0, (36 - h.t) / 8)); if (h.t > 36) { areaGroup.farm.remove(h.m); h.m.material.dispose(); holes.splice(i, 1); } }
    if (farmBall) farmBall.roll(dt);
  }
  // 莊園的球：小狗會推著跑。離原位太遠就往回踢，撞到東西會彈開
  function makeBall(sp, x0, z0) {
    const up = sp.scale.y * 0.46; sp.center.set(0.5, 0.5); sp.position.y += up; if (sp.children[0]) sp.children[0].position.y -= up / sp.scale.y;      // 改以球心旋轉才像在滾，影子留在地上
    const b = { x: x0, z: z0, vx: 0, vz: 0, kick(from) {
      let dx = b.x - from.x, dz = b.z - from.z; if (Math.hypot(b.x - x0, b.z - z0) > 4) { dx = x0 - b.x; dz = z0 - b.z; }
      const d = Math.hypot(dx, dz) || 1, v = 4 + Math.random() * 1.5, r = (Math.random() - 0.5) * 0.9; dx /= d; dz /= d;
      b.vx = (dx * Math.cos(r) - dz * Math.sin(r)) * v; b.vz = (dx * Math.sin(r) + dz * Math.cos(r)) * v;
    }, roll(dt) {
      if (!b.vx && !b.vz) return;
      const nx = b.x + b.vx * dt, nz = b.z + b.vz * dt;
      if (blockedIn('farm', nx, b.z)) b.vx *= -0.6; else b.x = nx;
      if (blockedIn('farm', b.x, nz)) b.vz *= -0.6; else b.z = nz;
      const f = Math.exp(-1.7 * dt); b.vx *= f; b.vz *= f; if (Math.hypot(b.vx, b.vz) < 0.15) b.vx = b.vz = 0;
      sp.position.x = b.x + 1.4; sp.position.z = b.z + 1.4;
      sp.material.rotation -= (b.vx - b.vz) * dt * 1.6;
    } };
    return b;
  }

  let stillT = 0, inviteWait=0, lastVisitor=null;
  function offerVisit(a) {
    if(inviteWait>0 || area!=='farm' || heroMoving || nightNow() || !World.canMove?.() || !a.root.visible)return;
    const dog=Dogs.owned(Game.s,a.dogId);
    if(!dog||!World.onVisit?.(a.dogId))return;
    const h=DogLife.invitation(Game.s,dog);
    if(partyIds.includes(a.dogId)){
      a.company=null;a.act=null;a.idleT=11;
      const hp=actors.hero.root.position,p=a.root.position,d=p.distanceTo(hp);
      if(!a.onArrive){
        a.path=a.target=null;
        if(d>1.8){
          const side=p.clone().lerp(hp,1-1.25/d);
          if(!blocked(side.x,side.z)){a.speed=3;steer(a,side)}
        }
      }
    }
    inviteWait=65;
    lastVisitor=a.dogId;
    faceBy(a,actors.hero.root.position.x-a.root.position.x,actors.hero.root.position.z-a.root.position.z);
    emote(a,h.action==='care'?'fx_hungry':(h.action==='pet'||h.action==='quiet')?'fx_heart':'fx_play',2.5);
    if(h.action==='tug'||h.action==='toss')a.bounce=.8;
  }
  function idleVisit(){
    if(inviteWait>0){DogLife.event('stay');return;}
    const nearby=partyIds.map(id=>dogActors[id]).filter((a,i)=>a?.root.visible &&
      (i!==0 || (!scouting && !sniffing.tier)) &&
      a.root.position.distanceTo(actors.hero.root.position)<4.5);
    if(!nearby.length || (lastVisitor && partyIds.includes(lastVisitor))){
      if(DogLife.event('stay'))return;
    }
    if(nearby.length){
      const i=nearby.findIndex(a=>a.dogId===lastVisitor);
      offerVisit(nearby[(i+1)%nearby.length]);
    }
  }
  function updateWanderers(dt) {
    const hp = actors.hero.root.position, night = nightNow();
    // 主人在莊園停下來一陣子：附近一隻有空的狗會過來陪
    inviteWait=Math.max(0,inviteWait-dt);
    if (area !== 'farm' || heroMoving || night || !World.canMove?.()) stillT=0;
    else if ((stillT+=dt)>12){idleVisit();stillT=-30;}
    for (const id in dogActors) {
      const a = dogActors[id];
      a.replanT = (a.replanT || 0) - dt;
      if (partyIds.includes(id)) continue;
      a.area = 'farm';
      const here = area === 'farm';
      const dx = hp.x - a.root.position.x, dz = hp.z - a.root.position.z;
      a.tag.visible = here && dx*dx + dz*dz < 5.5*5.5 && a.root.visible && !(a.emo && !a.emo.nose);      // 頭頂有特效時先收起名字，不會疊在一起
      if (!here) { a.sprite.position.y = 0; continue; }            // 主角不在莊園時，留守的小狗不用演算
      DogLife.update(a, dt, night);
      if (a.guardian) a.tag.position.y=a.baseH*(a.act?.sy || 1)+.24;
      updateActor(a, dt);
    }
  }

  // ---------- 隨行小狗：跟著主角，停下來時各做各的事（坐、散步、聞聞、玩耍） ----------
  const lastHero = V3(0, 0, 0); let heroMoving = false;
  function freeSpot(cx, cz, rMin, rMax, dog) {
    const from=dog.root.position;
    for (let k = 0; k < 8; k++) {
      const ang = Math.random() * Math.PI * 2, r = rMin + Math.random() * (rMax - rMin);
      const x = cx + Math.cos(ang) * r, z = cz + Math.sin(ang) * r;
      if (blocked(x, z)) continue;
      if (area==='ranch') {
        // 兩端都有空位，途中仍可能繞到角色正後方。散步前連中間的投影一起檢查。
        if (!ranchLineFree(from,{x,z})) continue;
        const team=partyIds.length>1,hp=actors.hero.root.position;
        if(team&&(!ranchLineFree(hp,{x,z})||Math.hypot(x-hp.x,z-hp.z)>3.2))continue;
        const dx=x-from.x,dz=z-from.z,n=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.25));
        let i=1;
        for(;i<=n;i++){
          const u=from.x+dx*i/n,v=from.z+dz*i/n;
          if(!clearRanchSpot(u,v)||team&&ranchPackGap(dog,u,v,false)<(i===n?1.12:.88))break;
        }
        if(i<=n)continue;
      }
      return V3(x, 0, z);
    }
    return area==='ranch'?null:V3(cx, 0, cz);
  }
  // ---------- 小狗尋寶：隊長依照主角離寶物多近做反應 ----------
  let treasure = null;                 // { a, x, z }，由 syncWild 設定
  const sniffing = { tier: 0, best: 0, t: 0, lead: 0, cool: 0 };      // t＝走了幾秒還沒靠近；lead＝正在帶路
  function huntLeader(a, dt) {         // 回傳 true＝這一格由尋寶控制，不用跟著主角
    const H = sniffing, on = treasure && treasure.a === area && treasure.x !== undefined && World.canMove && World.canMove();
    if (!on) { H.tier = 0; H.lead = 0; a.act = null; if (!treasure || treasure.a !== area) H.best = H.t = 0; return false; }
    const hp = actors.hero.root.position, p = a.root.position, d = Math.hypot(hp.x - treasure.x, hp.z - treasure.z), keen = a.trait === 'keen';
    let tier = Wild.huntTier(d, keen); if (H.tier === 4 && d < WILD.HUNT.NEAR[3] * 1.8 * (keen ? WILD.HUNT.KEEN : 1)) tier = 4;      // 已經開始挖了，稍微走開一點也繼續挖
    if (tier > H.tier && tier <= 2) emote(a, tier === 1 ? 'fx_curious' : 'fx_sniff', 2);
    if (tier > H.tier && tier >= 3) { pop('❕', p.x, p.z, 1.9, 0.5); if (typeof Sound !== 'undefined') Sound.play('bark',a.dogId); }
    if (tier > H.best) { H.best = tier; if (World.onHunt) World.onHunt(tier, a.dogId); }
    H.tier = tier; H.t = tier >= 3 ? 0 : H.t + dt;
    const calm = () => { a.target = null; a.path = null; };
    if (tier === 4) {
      H.lead = 0; const far = Math.hypot(p.x - treasure.x, p.z - treasure.z);
      if (far > 0.45 && !a.target) { a.speed = 5; steer(a, V3(treasure.x, 0, treasure.z)); }
      if (far <= 0.45 || !a.target) { calm(); a.act = DogLife.huntPose(a, 4); if ((H.cool -= dt) < 0) { H.cool = 1.1; pop('✨', p.x, p.z, 1.2, 0.4); } } else a.act = null;
      return true;
    }
    if (H.t > WILD.HUNT.HELP && !H.lead) {      // 走很久還沒靠近：往寶物的方向跑一小段，再回頭看你
      H.t = WILD.HUNT.HELP - 25; const k = Math.min(1, WILD.HUNT.LEAD / Math.max(d, 0.1)); H.lead = 6; a.act = null; a.speed = 6;
      const pts = findPath(area, p, V3(treasure.x, 0, treasure.z)); let left = Math.max(WILD.HUNT.LEAD, d * k), at = p.clone(), L = [];
      for (const q of pts) { const s = Math.hypot(q.x - at.x, q.z - at.z); if (s >= left) { L.push(at.clone().lerp(q, left / s)); break; } L.push(q); left -= s; at = q.clone(); }
      a.target = L[0] || null; a.path = L.slice(1); if (typeof Sound !== 'undefined') Sound.play('bark',a.dogId); pop('❕', p.x, p.z, 1.9, 0.5); if (World.onHunt) World.onHunt('lead', a.dogId);
    }
    if (H.lead > 0) { H.lead -= dt; if (!a.target) { faceBy(a, hp.x - p.x, hp.z - p.z); a.act = DogLife.huntPose(a, 3); } if (H.lead <= 0 || Math.hypot(hp.x - p.x, hp.z - p.z) > 14) { H.lead = 0; a.act = null; } return true; }
    if (!tier || heroMoving || Math.hypot(hp.x - p.x, hp.z - p.z) > 3.4 || (a.target && a.speed > 3)) { a.act = null; return false; }      // 跟著走的時候照平常
    calm(); if (tier === 3) faceBy(a, treasure.x - p.x, treasure.z - p.z);
    a.act = DogLife.huntPose(a, tier); return true;
  }
  const huntReady = () => sniffing.tier === 4;

  let scouting = false;
  async function scoutDog(prompt) {
    const a = actors.dog, p = a.root.position, speed = a.speed;
    scouting = true;
    try {
      a.act = null; a.bounce = .45; a.speed = 6;
      for (let r = 4; r >= 1; r--) {
        for (let i = 0; i < 16; i++) {
          const angle = i * Math.PI / 8, q = V3(p.x + Math.sin(angle)*r, 0, p.z - Math.cos(angle)*r);
          if (!blockedIn(area,q.x,q.z) && lineFree(area,p,q)) {
            steer(a,q);
            await new Promise(resolve => setTimeout(resolve,850));
            return await prompt();
          }
        }
      }
      return await prompt();
    } finally { scouting = false; a.speed = speed; a.target = a.path = null; }
  }
  // 休息時別停在角色正後方，也別擋在小雞與幼羊前面。
  function clearRanchSpot(x,z,center=focus){
    const hp=actors.hero.root.position;
    const side=(x-z-center.x+center.z)*Math.SQRT1_2;
    if(touchPx&&Math.abs(side)>camera.right-(partyIds.length>1?1.08:.8))return false;
    if(ranchFrame){
      const {px,left,right}=ranchFrame;
      const foot=camera.top-1.22+(x+z-center.x-center.z)*.3945;
      if(ranchCard&&(camera.right+side-1.1)*px<ranchCard.right&&foot*px>ranchCard.top&&(foot-2.3)*px<ranchCard.bottom)return false;
      if(side<left-camera.right+1.15||side>camera.right-right-1.15)return false;
    }
    // 小螢幕五犬停在角色身後時，讓後排的臉避開角色肩膀及頭髮。
    const behindGap=ranchFrame && partyIds.length===5 ? 1.5 : 1.05;
    if(Math.abs(x-z-hp.x+hp.z)<behindGap&&hp.x+hp.z>x+z)return false;
    return !areas.ranch.stalls.some(({sp,young,kind})=>{
      if(!sp.visible)return false;
      const p=sp.position;
      // 幼畜容易被大型犬蓋住，夜間深色犬也容易和花斑乳牛重疊。手機依兩者的投影多留空間。
      const small=ranchFrame&&(young||kind==='hen'||kind==='duck');
      // 同一排的成羊連同羊毛較寬，別讓犬把臉藏在羊身後。
      const width=small?1.75:ranchFrame&&kind==='sheep'?2.15:1.15;
      const depth=small?4.8:ranchFrame&&kind==='cow'?4.15:3.2;
      return Math.abs(x-z-p.x+p.z)<width&&Math.abs(x+z-p.x-p.z+2*DEPTH_BIAS)<depth;
    });
  }
  // 牧犬小屋等停靠點旁有建築物。預定位置被擋住時，往兩側找同樣距離的空位。
  function ranchDogSpot(hp, ang, ring, beside=false) {
    for (const offset of [0,1,-1,2,-2,3,-3,4]) {
      const t=ang+offset*Math.PI/4;
      const q=V3(hp.x+Math.cos(t)*ring,0,hp.z+Math.sin(t)*ring);
      if(beside&&(Math.abs(q.x-q.z-hp.x+hp.z)<1.1||!clearRanchSpot(q.x,q.z)))continue;
      if (!blocked(q.x,q.z) && ranchLineFree(hp,q)) return q;
    }
    return beside?null:hp.clone();
  }
  // 等距鏡頭把前後距離壓短。停下時依隊序保留落點，散步時同時避開同伴和牠正走向的位置。
  function ranchPackGap(dog,x,z,forming){
    const h=actors.hero.root.position;
    // 手機遠景下，大犬站在前排時可能只留後排小犬的耳朵。腳底和身體中段都要留空間。
    const gap=(p,other)=>{
      const dy=(x+z-p.x-p.z)*.3945;
      const body=ranchFrame&&other?dy-(dog.baseH-other.baseH)*.5:dy;
      return Math.hypot((x-z-p.x+p.z)*Math.SQRT1_2,Math.min(Math.abs(dy),Math.abs(body)));
    };
    let space=gap(h);
    for(const id of partyIds){
      const other=dogActors[id];
      if(other===dog||forming&&other.slot>dog.slot)continue;
      const end=other.path?.at(-1)||other.target;
      if(end)space=Math.min(space,gap(end,other));
      if(!forming||!end)space=Math.min(space,gap(other.root.position,other));
    }
    return space;
  }
  function ranchPackSpot(dog,forming,moving=false){
    const h=actors.hero.root.position,p=dog.root.position,center=focusTarget();
    let best=null,score=-Infinity;
    // 欄口狹窄，停下後多找半個角度的空位。行進時維持原來的取樣量。
    const steps=ranchFrame&&!moving?48:24;
    for(const r of [1.35,2.1,2.95,3.2])for(let k=0;k<steps;k++){
      const t=2.4+k*2*Math.PI/steps,x=h.x+r*Math.cos(t),z=h.z+r*Math.sin(t);
      if(!clearRanchSpot(x,z,center))continue;
      const gap=ranchPackGap(dog,x,z,forming);
      const cost=moving ? .23 : ranchFrame ? .025 : .06;
      const value=Math.min(1.6,gap)-.05*r-cost*Math.min(6,Math.hypot(x-p.x,z-p.z));
      if(value<=score||blocked(x,z)||!ranchLineFree(h,{x,z}))continue;
      // 到站後選擇直達的落點時，避開移動中的家畜。若已被擠到仍可走出來。
      if(!moving&&!blocked(p.x,p.z)&&ranchLineFree(p,{x,z})&&!ranchLineFree(p,{x,z},true))continue;
      score=value;best=V3(x,0,z);
    }
    return best;
  }
  const partyActors = [];
  function updateParty(dt) {
    const hp = actors.hero.root.position;
    const wasMoving=heroMoving;
    heroMoving = hp.distanceToSquared(lastHero) > 0.000004;
    lastHero.copy(hp);
    const list = partyActors;
    list.length = partyIds.length || 1;
    if (!partyIds.length) list[0] = actors.dog;
    else for (let i = 0; i < partyIds.length; i++) list[i] = dogActors[partyIds[i]];
    list.forEach((a, i) => {
      a.area = area; a.isDog = true;
      if (a.tag) a.tag.visible = false;
      if(a.company&&(heroMoving||(a.target&&a.company.kind!=='quiet')||area!=='farm'||nightNow()||(i===0&&scouting))){
        a.company=null;a.act=null;
      }
      if (i === 0 && (scouting || partyIds.length && huntLeader(a, dt))) { updateActor(a, dt); return; }
      const dx = hp.x - a.root.position.x, dz = hp.z - a.root.position.z, d = Math.hypot(dx, dz);
      const ring = 1.0 + 0.3 * i;
      const team=area==='ranch'&&list.length>1;
      if(team&&heroMoving){
        // 轉彎時仍優先跟著隊伍走向，分散目標而不把同行犬當成擋路的牆。
        a.packT=(a.packT||0)-dt;
        if(!wasMoving||a.packT<=0){
          const q=ranchPackSpot(a,true,true)||ranchDogSpot(hp,i*1.26+2.4,ring);
          steer(a,q);a.speed=d>5?11:8.4;a.packT=.12;
        }
        updateActor(a,dt);return;
      }
      if(team&&!heroMoving&&dt>0&&!actors.hero.target){
        const p=a.root.position;
        if(wasMoving||!a.target&&(d>3.4||!clearRanchSpot(p.x,p.z)||!ranchLineFree(hp,p)||ranchPackGap(a,p.x,p.z,!ranchFrame)<(ranchFrame?1.1:.95))){
          const q=ranchPackSpot(a,wasMoving);
          if(q&&q.distanceToSquared(p)>.001){
            a.replanT=0;steer(a,q);a.speed=d>6?11:7.4;a.idleT=2+Math.random()*2;
          }
        }
        if(a.target){updateActor(a,dt);return}
      }
      const misplaced=area==='ranch' && !heroMoving && !a.target && (d<.55 || !ranchLineFree(hp,a.root.position));
      if (d > 3.4 || (heroMoving && d > ring + 0.5) || misplaced) {
        const ang = i * 1.26 + 2.4;
        a.speed = d > 6 ? 11 : 7.4; a.idleT = 0.6 + Math.random();
        if (area==='ranch') steer(a,ranchDogSpot(hp,ang,ring));
        else {
          const gx = hp.x + Math.cos(ang) * ring, gz = hp.z + Math.sin(ang) * ring;
          steer(a, blocked(gx, gz) ? hp.clone() : V3(gx, 0, gz));
        }
      } else if (!heroMoving) {
        // 腳底雖然分開，斜向投影仍會讓停在主角正後方的犬完全消失。
        if(area==='ranch'&&!a.target&&dt>0&&!clearRanchSpot(a.root.position.x,a.root.position.z)){
          const side=ranchDogSpot(hp,i*1.26+2.4,ring,true);
          if(side){a.target=side;a.speed=4;a.idleT=2;}
        }
        if(a.company&&!a.target&&DogLife.company(a,dt,hp)){updateActor(a,dt);return}
        a.idleT -= dt;
        if (a.idleT <= 0 && !a.target) {
          const r = Math.random();
          if(area==='farm'&&a.dogId&&!nightNow()&&r<.55&&!scouting&&!sniffing.tier){
            DogLife.settle(a,list);
          }else if (r < 0.35) { a.idleT = 2 + Math.random() * 3; }
          else if (r < 0.72) { a.target = freeSpot(hp.x, hp.z, 1.0, 2.8, a); a.speed = 1.9; a.idleT = 3 + Math.random() * 3; }
          else if (r < 0.9) { a.target = freeSpot(a.root.position.x, a.root.position.z, 0.4, 0.8, a); a.speed = 1.1; a.idleT = 2 + Math.random() * 2; }
          else { a.bounce = 1.2; a.idleT = 2.5; pop('🎾', a.root.position.x, a.root.position.z, 1.4, 0.5); }
        }
      }
      updateActor(a, dt);
    });
  }

  // ---------- 光影 / 季節 ----------
  function sampleLight(hour) {
    const ks = LIGHT_KEYS;
    if (hour <= ks[0].h) return ks[0];
    for (let i = 0; i < ks.length - 1; i++) {
      const a = ks[i], b = ks[i + 1];
      if (hour >= a.h && hour <= b.h) {
        const t = (hour - a.h) / (b.h - a.h);
        return {
          sun: lerpColor(a.sun, b.sun, t), sunI: a.sunI + (b.sunI - a.sunI) * t,
          amb: lerpColor(a.amb, b.amb, t), ambI: a.ambI + (b.ambI - a.ambI) * t,
          sky: lerpColor(a.sky, b.sky, t), el: a.el + (b.el - a.el) * t, h: hour
        };
      }
    }
    return ks[ks.length - 1];
  }
  const sunOffset = new THREE.Vector3();
  let litHour = null;
  // 影子水平偏移最多一幅圖，接地線每升高一單位，底部沿兩軸各退 1.2674。
  // 只在光照有變時更新共享幾何的局部包圍球；實際的頂點和貼圖不動。
  function fitShadow(g) {
    const length = shadowInk.uniforms.direction.value.length();
    g.boundingSphere.radius = Math.max(g.userData.originalRadius,
      1 + length + (1.8 + length) * g.userData.shadowRise);
  }
  function applyLighting(hour) {
    sun.target.position.copy(focus);
    if (hour === litHour && !shadowDirty) {
      sun.position.copy(sunOffset).add(focus);
      return;
    }
    litHour = hour;
    const k = sampleLight(hour);
    sun.color.set(k.sun); sun.intensity = k.sunI;
    ambient.color.set(k.amb); ambient.intensity = k.ambI;
    scene.background.set(k.sky);
    scene.fog.color.set(k.sky);
    const prog = Math.min(1, Math.max(0, (hour - 6) / 14));
    const ang = Math.PI * (0.85 - prog * 0.7);
    const r = 20, el = 6 + k.el * 16;
    // 以鏡頭的水平軸走日弧，正午太陽最高，保留朝前的短影。
    const side = Math.cos(ang) * r * Math.SQRT1_2;
    const back = 8 + 4 * (1 - k.el);
    sunOffset.set(side - back, el, -side - back);
    sun.position.copy(sunOffset).add(focus);
    const nightness = Math.min(1, Math.max(0, (hour - 17.5) / 1.5));
    shadowInk.uniforms.direction.value.set(back - side, back + side).multiplyScalar(0.8 / el);
    for (const key in artGeo) fitShadow(artGeo[key]);
    shadowInk.uniforms.strength.value = (0.22 + k.el * 0.06) * (1 - nightness);
    shadowInk.visible = QUALITY[quality].shadow && nightness < 1;
    applyNight(nightness);
    World._windowMat.color.set(lerpColor(0x6d7a88, 0xffd27a, nightness));
    { const ha = World._houseArt; if (ha && ha.night) { const dn = ha.dayNow || ha.day, nn = ha.nightNow || ha.night, m = nightness > 0.5 ? nn : dn; if (ha.sp.material.map !== m) { ha.sp.material.map = m; ha.sp.material.color = m === nn ? DAY_WHITE : TINTS.town.c; ha.sp.material.needsUpdate = true; } } }   // 農莊小屋：夜間亮燈版
    if (bulbMat) bulbMat.color.set(lerpColor(0xd8d2b8, 0xffe08a, nightness));
  }
  function applySeason(seasonIdx) {
    lastTreeArea = null;
    batchesDirty = true;
    litHour = null;
    grassMat.color.set(CONFIG.GRASS[seasonIdx]);
    if (forestGrassMat) forestGrassMat.color.set(CONFIG.GRASS[seasonIdx]).multiplyScalar(0.82);
    const leaf = [0x5cc063, 0x3f9c4a, 0xd9822b, 0x9fc3a8][seasonIdx];
    treeMats.forEach(m => m.color.set(leaf));
    curSeason = seasonIdx;
    if (GRASS4.some(c => c.endsWith(['spring', 'summer', 'autumn', 'winter'][seasonIdx]) && !Assets.get(c)) && Art.have(GRASS4[seasonIdx])) Art.needSeason(seasonIdx).then(ok => { if (ok && curSeason === seasonIdx) applySeason(seasonIdx); });
    else if (seasonIdx === 3 && Art.have('farm_barn_winter') && !Assets.get('farm_barn_winter')) Art.needSeason(3).then(ok => { if (ok && curSeason === 3 && Assets.get('farm_barn_winter')) applySeason(3); });      // 農莊冬季包比草地晚到
    applySeasonArt(seasonIdx); applyWinter(seasonIdx === 3); if (areas.forest) areas.forest.fine = areas.forest.coarse = null; if (areas.farm) { areas.farm.fine = areas.farm.coarse = null; if (area === 'farm' && actors.hero && blocked(actors.hero.root.position.x, actors.hero.root.position.z)) unstick(); }      // 冬天收起來的擺設不擋路，換季要重算
    if (areas.ranch) areas.ranch.fine=areas.ranch.coarse=null;
    if (seasonIdx === 3) ['forest', 'village'].forEach(a => { if (areas[a] && !winterDone[a]) Art.needWinter(a).then(ok => { if (ok && !winterDone[a]) { winterDone[a] = true; if (curSeason === 3) applySeason(3); } }); });
    for (const k in treeMatCache) seasonTree(treeMatCache[k]);
    fading.forEach(sp => seasonTree(sp.material));
    const wc = [0x4aa8e0, 0x2f8fd0, 0x4a8fa8, 0xa9d8ee][seasonIdx];
    const wt = tileTex(WATER_SEASON[seasonIdx]);
    waterMats.forEach(m => {
      if (wt && m.userData.tiled) { m.map = wt; m.color.set(TINT.water); m.needsUpdate = true; }   // 溪水美術：不透明，水流交疊處才不會看到接縫
      else m.color.set(wc);
    });
    flowerSprites.forEach(f => { f.visible = seasonIdx !== 3; });
    if (shoalMat) shoalMat.color.set([0x67b9cf, 0x4aa3d4, 0x86aeb0, 0xc6e4ee][seasonIdx]);
  }

  // ---------- 農田 ----------
  function setTileColor(i, hex) {
    const t = farmTiles[i]; if (!t) return;
    const sh = Assets.get(hex === 0x5e3d24 ? 'farm_tile_wet' : hex === 0x7a5232 ? 'farm_tile_dry' : '');   // 有田地美術就貼圖，沒有就上色
    if (sh) { t.material.map = sh.texture; t.material.color.set(0xffffff); } else { t.material.map = null; t.material.color.set(hex); }
    t.material.needsUpdate = true;
  }
  const cropSprites = [];       // 每塊田一張立牌，同品種、同階段共用材質。
  const cropMaterials = new Map(), GIANT_H = 3.9;      // GIANT_H：巨大作物的高度（整張圖）
  const bugSprites = [];
  function tilePos(i) { return farmTiles[i].position; }

  function buildCropSprites() {
    farmTiles.forEach((tile, i) => {
      if (cropSprites[i]) return;
      const home = areaGroup.farm || scene;
      const sp = new THREE.Sprite();
      sp.center.set(0.5, 0.12);
      sp.position.set(tile.position.x, 0.28, tile.position.z);
      addSunShadow(sp, { bias: 0, heightScale: 0.8 });
      sp.visible = false; sp.userData.field = true;
      home.add(sp);
      cropSprites[i] = sp;
      const bug = i ? bugSprites[0].clone() : makeEmojiSprite('🐛', 0.85);
      bug.position.set(tile.position.x + 0.62, 0.5, tile.position.z - 0.12);      // 放在作物右下的泥土上，綠色的蟲才不會混進葉子裡
      bug.visible = false; bug.userData.field = true; home.add(bug); bugSprites[i] = bug;
    });
  }
  function syncFarm(farm, only) {              // only：只更新這一塊（滑動收成、播種時）
    if (only == null) syncTwigs();
    if (areas.farm) buildField(areas.farm, FIELD.level(farm.length));      // 擴建、讀檔、重新開始時換成對應大小
    for (let i = farm.length; i < cropSprites.length; i++) {
      cropSprites[i].visible = false;
      bugSprites[i].visible = false;
    }
    farm.forEach((t, i) => {
      const sp = cropSprites[i];
      if (!sp || (only !== undefined && i !== only)) return;
      const wet = t.state !== 'empty', big = Farming.bigOf({ farm }, i), giant = big && Assets.get('farm_giant_' + t.crop);
      sp.visible = wet && (!giant || i === big[3]);      // 巨大作物：四塊只畫一張，借最前面那塊的立牌，放在正中間
      { const p = tilePos(i), q = giant ? tilePos(big[0]) : p; sp.position.set((p.x + q.x) / 2, 0.28, (p.z + q.z) / 2); }
      setTileColor(i, wet ? 0x5e3d24 : 0x7a5232);
      if (!wet && t.rich) farmTiles[i].material.color.set(farmTiles[i].material.map ? 0xa87848 : 0x5a3a1c);      // 豌豆留下的肥田，顏色深一點
      bugSprites[i].visible = t.state === 'sown' && !!t.bug;
      if (t.state === 'empty') return;
      if (giant) {
        const key = 'giant:' + t.crop; if (!cropMaterials.has(key)) cropMaterials.set(key, lit(new THREE.SpriteMaterial({ map: giant.texture, transparent: true, alphaTest: 0.05 })));
        sp.material = cropMaterials.get(key); sp.scale.set(GIANT_H * giant.aspect, GIANT_H, 1); return;
      }
      const st = Farming.stage(t);
      const k = [0.75, 0.9, 1.0, 1.1][st];
      const sh = Assets.get('crop_' + t.crop);
      const key = t.crop + ':' + st;
      if (!cropMaterials.has(key)) {
        const tex = sh.texture.clone();
        tex.offset.x = st / sh.frames;
        tex.needsUpdate = true;
        cropMaterials.set(key, lit(new THREE.SpriteMaterial({ map: tex, transparent: true, alphaTest: 0.05 })));
      }
      sp.material = cropMaterials.get(key);
      sp.scale.set(1.5 * sh.aspect * k, 1.5 * k, 1);
    });
  }

  // 浮動表情（愛心、水滴…）
  function makeEmojiSprite(ch, size = 0.8) {
    const c = Assets.makeCanvas(96, 96), g = c.getContext('2d');
    g.font = '64px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    const im = Art.img(Art.EMOJI[ch]); if (im) { const k = 84 / Math.max(im.naturalWidth, im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k; g.drawImage(im, 48 - w / 2, 48 - h / 2, w, h); } else if(!Art.EMOJI[ch]) g.fillText(ch, 48, 52);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: Assets.toTexture(c), transparent: true, depthTest: false }));
    s.scale.set(size, size, 1); s.renderOrder = 12;
    return s;
  }
  // ---------- 小狗情緒特效（fx_*，art 的 mb 包）：跟著小狗走，每隻頭上同時只有一個，換場、換隊伍就清掉 ----------
  const FX = { fx_happy: '🎵', fx_curious: '❔', fx_sweat: '💦', fx_angry: '💢', fx_dizzy: '💫', fx_hungry: '🦴', fx_play: '🎾', fx_friend: '💖', fx_sad: '🌧️', fx_excited: '❕', fx_sniff: '', fx_pawsteps: '' };      // 值＝圖還沒載入時用哪個表情，空的就不顯示
  const fxTex = {}, emotes = [], tracks = [];
  function fxTexture(code, flip) {
    const k = code + (flip ? '<' : ''); if (fxTex[k]) return fxTex[k]; const im = Art.img(code); if (!im) return null;
    const c = Assets.makeCanvas(128, 128), g = c.getContext('2d'); if (flip) { g.translate(128, 0); g.scale(-1, 1); } g.drawImage(im, 0, 0, 128, 128); return fxTex[k] = Assets.toTexture(c);
  }
  function dropEmote(e) { e.a.root.remove(e.s); e.s.material.dispose(); if (e.a.emo === e) e.a.emo = null; const i = emotes.indexOf(e); if (i >= 0) emotes.splice(i, 1); }
  function clearEmotes() { while (emotes.length) dropEmote(emotes[0]); while (tracks.length) { const t = tracks.pop(); scene.remove(t.s); t.s.material.dispose(); } }
  // code＝fx_*；sec＝停幾秒。fx_sniff 放在鼻尖前，其餘在頭頂
  function emote(a, code, sec = 1.7) {
    if (!a || !a.root.visible || !(code in FX)) return false; const p = a.root.position, nose = code === 'fx_sniff', tex = fxTexture(code, a.facing < 0);
    if (!tex) { if (FX[code]) pop(FX[code], p.x, p.z, 1.7, 0.5, true); return false; }
    if (a.emo) dropEmote(a.emo);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false })); s.renderOrder = 12; a.root.add(s);
    const e = { a, s, code, t: 0, sec, nose, k: nose ? 0.42 : 0.62 }; a.emo = e; emotes.push(e); placeEmote(e); return true;
  }
  function placeEmote(e) {
    const { a, s, t, code } = e, inn = Math.min(1, t / 0.18), out = Math.min(1, Math.max(0, (e.sec - t) / 0.3)), side = a.facing || 1; let k = e.k * (inn < 1 ? 0.6 + 0.5 * inn : 1), y = 0, r = 0;
    if (code === 'fx_curious') r = Math.sin(t * 5) * 0.22; else if (code === 'fx_dizzy') { r = Math.sin(t * 6) * 0.12; y = Math.cos(t * 6) * 0.03; } else if (code === 'fx_angry' || code === 'fx_excited') k *= 1 + Math.sin(t * 13) * 0.08; else if (code === 'fx_sweat') y = -Math.min(0.14, t * 0.12); else y = Math.sin(t * 3.4) * 0.05;
    s.material.rotation = r; s.material.opacity = Math.min(inn, out); s.scale.set(k, k, 1);
    // 頭在身體前側：往面向的方向偏一點（畫面右方是 +x、-z）
    const dx = (e.nose ? 0.36 : 0.16) * a.baseW * side; s.position.set(dx * Math.SQRT1_2, (e.nose ? 0.2 : 0.9) * a.baseH + (e.nose ? 0 : 0.26) + y, -dx * Math.SQRT1_2);
  }
  // 跑步時腳下的腳印：留在地上，1 秒淡掉
  function pawTrack(a) {
    const tex = tracks.length < 24 && fxTexture('fx_pawsteps', a.facing < 0); if (!tex) return; const p = a.root.position, b = 0.3 * a.baseW * (a.facing || 1);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.7 })); s.center.set(0.5, 0.25); s.scale.set(0.42, 0.42, 1); s.position.set(p.x - b * Math.SQRT1_2, 0.06, p.z + b * Math.SQRT1_2); scene.add(s); tracks.push({ s, t: 0 });
  }
  function updateEmotes(dt) {
    for (let i = emotes.length - 1; i >= 0; i--) { const e = emotes[i]; e.t += dt; if (e.t >= e.sec || !e.a.root.visible) dropEmote(e); else placeEmote(e); }
    for (let i = tracks.length - 1; i >= 0; i--) { const q = tracks[i]; q.t += dt; q.s.material.opacity = Math.max(0, 0.7 * (1 - q.t)); if (q.t >= 1) { scene.remove(q.s); q.s.material.dispose(); tracks.splice(i, 1); } }
  }
  const dogEmote = (id, code, sec) => emote(dogActors[id], code, sec);
  const pops = [];
  const POP_SOUND = { '💖': 'heart', '💧': 'splash', '⛏️': 'dig', '🐛': 'bug', '✨': 'sparkle', '🌱': 'plant' };
  function pop(ch, x, z, y = 1.2, size = 0.8, quiet = false) {
    if (POP_SOUND[ch] && !quiet) Sound.play(POP_SOUND[ch]);
    const s = makeEmojiSprite(ch, size);
    s.position.set(x, y, z);
    scene.add(s);
    pops.push({ s, t: 0, y });
  }
  function updatePops(dt) {
    for (let i = pops.length - 1; i >= 0; i--) {
      const p = pops[i]; p.t += dt;
      p.s.position.y = p.y + p.t * 0.9;
      p.s.material.opacity = Math.max(0, 1 - p.t / 1.1);
      if (p.t > 1.1) { scene.remove(p.s); p.s.material.map.dispose(); p.s.material.dispose(); pops.splice(i, 1); }
    }
  }
  function setHeroVisible(v) { actors.hero.root.visible = v; }
  // 換主角的服裝圖（outfits.js）：格數相同、貼圖獨立；高度不變，寬度依新圖比例
  function setHeroSheet(name) {
    const h = actors.hero, sh = Assets.get(name); if (!h || !sh || h.sheet === name || sh.frames !== h.frames) return;
    h.sheet = name; const tex = sh.texture.clone(); tex.needsUpdate = true; tex.repeat.set(1 / sh.frames, 1);
    h.tex = tex; h.sprite.material.map = tex; h.sprite.material.needsUpdate = true;
    h.baseW = h.baseH * sh.aspect; h.sprite.scale.set(h.baseW, h.baseH, 1); setFrame(h, h.frame);
  }

  // ---------- 初始化 / 主迴圈 ----------
  let zoom = 1;                                  // 滑鼠滾輪縮放（0.7 最近 ~ 1.35 最遠）
  // 手機改用「一個場景單位占幾像素」記遠近，直拿橫拿、不同大小的螢幕看到的狗一樣大
  const TOUCH_FAR = 1.35, nearPx = h => Math.min(110, h / 5.2);   // 最近 110 像素（比電腦最近的 90 再近一點），但畫面至少要裝得下主角全身（橫拿）；最遠和電腦一樣
  let touchPx = 0, viewMin = 12;                  // touchPx 0＝電腦；viewMin＝畫面短邊涵蓋幾個場景單位
  const fullView = () => { const a = container.clientWidth / container.clientHeight; return (area === 'village' ? 17.5 : 15.5) * Math.max(1, 1.5 / a); };   // 縮放 1 時畫面高度涵蓋的場景單位
  // 場景座標 → 畫面像素；top＝高 hgt 的東西頂端在哪（測試用）
  function toScreen(p, hgt = 1.6) { const r = renderer.domElement.getBoundingClientRect(), a = V3(p.x, 0, p.z).project(camera), y = v => r.top + (1 - v) / 2 * r.height; return { x: r.left + (a.x + 1) / 2 * r.width, y: y(a.y), top: y(a.y + 2 * hgt / viewSize) }; }
  function setTouchScale(px) { touchPx = px; resize(); }
  function setZoom(z) {
    if (touchPx) {
      const h = container.clientHeight, f = fullView();
      if (!h || !container.clientWidth) return;
      touchPx = h / f / clamp(z, h / f / nearPx(h), TOUCH_FAR);
      if (area==='ranch') {
        // 雙指移動只改投影，不重設尚在顯示的畫布。下一次縮放從目前可見倍率開始。
        applyView();
        touchPx=h/f/zoom;
        return;
      }
    }
    else zoom = clamp(z, 0.7, 1.35);
    resize();
  }
  function resize() {
    if (!renderer) return;
    const w = container.clientWidth, h = container.clientHeight;
    renderer.setSize(w, h);
    if (!w || !h) return;
    applyView();
  }
  function applyView() {
    const w = container.clientWidth, h = container.clientHeight, aspect = w / h, f = fullView(); if (!w || !h) return;
    // 直向遠景幾乎整張地圖都可見，保留原有投影順序與精度。
    setShadowClipping(w > h && !touchPx);
    const ranchPhone=area==='ranch'&&touchPx;
    const pack=ranchPhone&&partyIds.length>1;
    const scale=ranchPhone?Math.max(1,390/Math.min(w,h)):1;
    ranchFrame=null;
    let top,bottom;
    // 乳牛欄後排距門口約 2.41 投影單位，走到最遠再多 0.87，另留牛角、踏步和安全邊距。
    const headroom=5.55,footroom=1.9;
    if(pack){
      // 同時預留夜間時間列及後排家畜，避免入夜或回春時跳動。前排犬腳下方是提示或捷徑列。
      const css=getComputedStyle(document.body),inset=k=>parseFloat(css.getPropertyValue('--s'+k))||0;
      top=52+inset('t');
      bottom=(w>h&&h<=520?82:h<=520?238:h<=620?258:288)+inset('b');
      const sideControls=w>h&&h<=520;
      const left=inset('l')+(sideControls?104:0),right=inset('r')+(sideControls?112:0);
      const maxPx=Math.max(16,Math.min((w-left-right)/(sideControls?8.8:9.4),(h-top-bottom)/(headroom+footroom)));
      // 遠景要能在淺色泥地上辨識小型犬。極短橫向仍留出兩級差，不改玩家儲存的手勢倍率。
      const minPx=Math.min(24,Math.max(20,maxPx-2));
      const px=clamp(touchPx/scale,Math.min(minPx,maxPx),maxPx);
      zoom=clamp(h/f/scale/px,h/f/nearPx(h),TOUCH_FAR);
      // 換區初幀仍顯示上一站的提示，量不到卡片。先預留短橫向兩列的空間，顯示後以實際尺寸為準。
      const entryCard=sideControls?{right:inset('l')+188,top:top+3,bottom:top+93}:null;
      ranchFrame={px,left:left/px,right:right/px,entryCard};
    }else if(touchPx)zoom=clamp(h/f/touchPx,h/f/nearPx(h),TOUCH_FAR);
    viewSize = f * zoom * scale;
    let up = Math.max(0, (10.85 - viewSize) * 0.336);  // 主角原本在畫面中心上方約 2 單位，拉近後要把鏡頭往上帶，免得被切到
    if(area==='ranch'&&!touchPx&&h>=600)up=Math.max(up,1.15);
    // 短橫向把角色留在捷徑列上方，鏡頭多收進前方的畜舍屋頂與雞舍。
    if(area==='ranch'&&touchPx&&w>h&&h<=520)up=1.22+viewSize*.10;
    if(pack)up=clamp(up,1.22+(top/h-.5)*viewSize+headroom,1.22+(.5-bottom/h)*viewSize-footroom);
    else if(area==='ranch'&&partyIds.length>1)up=Math.max(-1.05,Math.min(up,1.22+(.5-265/h)*viewSize-1.8));
    if (fieldK) {                    // 看整片田：依田的大小和上下介面算出剛好放得下的範圍，再慢慢過去
      const m = fieldGap = fieldFn ? fieldFn() : fieldGap, W = (field.hx + field.hz) * 1.415 + 1.6, H = (field.hx + field.hz) * 0.79 + 2.4, k = fieldK * fieldK * (3 - 2 * fieldK);
      const size = Math.max(9, W / aspect, H / Math.max(0.35, 1 - (m.top + m.bottom) / h));
      viewSize += (size - viewSize) * k; up += (1.7 + (m.top - m.bottom) / 2 / h * size - up) * k;
    }
    viewMin = Math.min(viewSize, viewSize * aspect); groundFar.value = clamp((viewSize / f - 0.7) / 0.65, 0, 1);
    camera.left = -viewSize * aspect / 2; camera.right = viewSize * aspect / 2;
    camera.top = viewSize / 2 + up; camera.bottom = -viewSize / 2 + up;
    camera.updateProjectionMatrix();
  }

  function init(el) {
    container = el;
    bindRanchTap(el);
    renderer = new THREE.WebGLRenderer({ antialias: (window.devicePixelRatio || 1) < 1.5, powerPreference: 'high-performance' });     // 高解析度螢幕本身就夠細，不需要再做反鋸齒
    renderer.shadowMap.autoUpdate = false;      // 影子只在換地圖、時間或鏡頭移動夠多時重畫（見 updateShadow）
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    scene = new THREE.Scene();
    // r149 若根節點每幀重算矩陣，會強制重算整棵子樹，連隱藏地圖也不例外。
    scene.matrixAutoUpdate = false;
    setupDecorView();
    scene.background = new THREE.Color();
    scene.add(shadowBatches);
    scene.fog = new THREE.Fog(0xffffff, 70, 140);
    camera = new THREE.OrthographicCamera(-10, 10, 10, -10, 0.1, 200);

    ambient = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambient);
    sun = new THREE.DirectionalLight(0xffffff, 1);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -24; sc.right = 24; sc.top = 24; sc.bottom = -24; sc.near = 1; sc.far = 90;
    sun.shadow.bias = -0.0006;
    scene.add(sun);
    scene.add(sun.target);

    fixKinds();
    capture('farm', () => { buildFarmArea(); buildDecoObjects(); });      // 森林與村莊稍後由 ensureArea 建立

    actors.hero = makeActor('hero', 2.2, SPOTS.home.x, SPOTS.home.z);
    actors.hero.area = 'farm';
    capture('farm', buildCropSprites);
    defaultDog = actors.dog = makeActor('dog', 1.15, L.doghouse.x + 1.5, L.doghouse.z + 1.2);
    defaultDog.isDog = true;
    // 村莊的 NPC 要在 makeActor 可用之後才建（buildVillageArea 內呼叫）

    window.addEventListener('resize', resize);
    setQuality(quality);
    resize();
    snapFocus();
    loop();
  }

  let stopped = false, held = false;
  let lastInput = performance.now(), lastDraw = 0, auto = false;
  let sampleMs = 0, frames = 0, good = 0, cooldown = 0;
  function resetTiming() {
    lastFrame = lastInput = performance.now();
    sampleMs = frames = good = 0;
    hudTime = hudFrames = 0;
    clock?.getDelta();
  }
  document.addEventListener('visibilitychange', resetTiming);
  for (const event of ['pointerdown','keydown','pointermove','wheel'])
    window.addEventListener(event, () => lastInput = performance.now(), {passive:true});
  function adapt(gap, now) {
    if (!auto || now < cooldown || gap >= 500) return;
    sampleMs += gap;
    if (++frames < 90) return;
    const avg = sampleMs / frames;
    frames = sampleMs = 0;
    good = avg < 37 ? good+1 : 0;
    if ((quality === 'std' && avg > 46) || (quality === 'eco' && good >= 3)) {
      setQuality(quality === 'std' ? 'eco' : 'std');
      cooldown = now + 15000;
      good = 0;
      World.onQuality?.();
    }
  }
  function automatic(on) {
    auto = on;
    cooldown = 0;
    resetTiming();
  }
  // 擷取純場景，不包含 DOM 介面。保留開啟前的暫停狀態。
  function freezePhoto(){
    const prior=held,image=document.createElement('canvas'),src=renderer.domElement;
    const scale=Math.min(1,1920/Math.max(src.width,src.height));
    image.width=Math.max(1,Math.round(src.width*scale));image.height=Math.max(1,Math.round(src.height*scale));
    renderer.render(scene,camera);
    image.getContext('2d').drawImage(src,0,0,image.width,image.height);
    held=true;
    return {image,release(){image.width=image.height=0;held=prior;clock.getDelta();lastFrame=performance.now()}};
  }
  // 持續慢幀才簡化常駐陰影，本次遊戲不反覆切換。
  let hudFrames = 0, hudTime = 0, lightHud = false;
  function loop() {
    if (stopped) return;
    requestAnimationFrame(loop);
    if (held || document.hidden) return;                                        // 檢查模式暫停畫面用
    const now = performance.now(), Q = QUALITY[quality];
    if (now - lastFrame < 1000 / Q.fps - 3) return;          // 限制每秒張數：高更新率螢幕不白白多畫
    const gap = now - lastFrame; lastFrame = now;
    const dex = document.querySelector('#panel:not(.hidden) .dex');
    const idle = now-lastInput > 15000 && !heroMoving && !actors.hero.target && World.canMove?.();
    // 手帳蓋住場景時保留模擬、計時與輸入，只降低背景 WebGL 重繪頻率。
    const reading = dex || document.getElementById('meadow')?.open;
    const quiet = !Busy.is() && (reading || idle);
    const skip = quiet && now-lastDraw < (reading ? 200 : 65);
    if (!skip) lastDraw = now;
    if (!quiet) {
      if (!lightHud && quality === 'std' && gap < 100 && !document.body.classList.contains('touch')) {
        hudTime += gap;
        if (++hudFrames === 36) {
          lightHud = hudTime / hudFrames > 18;
          if (lightHud) document.body.classList.add('light-hud');
          hudTime = hudFrames = 0;
        }
      }
      adapt(gap, now);
    }
    step(Math.min(clock.getDelta(), 0.1), skip);
    if (watch && gap < 500) {                                 // 自動偵測：開始玩之後的前幾秒如果明顯太慢，通知外面
      watch.n++; watch.t += gap;
      if (watch.n >= 120) { const cb = watch.cb, avg = watch.t / watch.n; watch = null; cb(avg); }
    }
  }
  // ---------- 畫質 ----------
  const QUALITY = {
    eco:  { name: '省電', ratio: 1,   shadow: false, fps: 30 },
    std:  { name: '標準', ratio: 1.5, shadow: true,  fps: 60 },
    high: { name: '高畫質', ratio: 2, shadow: true,  fps: 60 }
  };
  let quality = 'std', lastFrame = 0, watch = null;
  function setQuality(q) {
    if (!QUALITY[q]) q = 'std';
    quality = q;
    document.body.classList.toggle('light-hud', lightHud && q !== 'high');
    if (!renderer) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, QUALITY[q].ratio));
    sun.castShadow = QUALITY[q].shadow; shadowDirty = true;
    resize();
  }
  const measureFps = cb => { watch = { n: 0, t: 0, cb }; };
  let shadowHour = -99;
  function updateShadow() {
    if (!shadowDirty && Math.abs(displayHour - shadowHour) < 0.12 && focus.distanceTo(shadowFocus) < 5) return;
    shadowDirty = false; shadowHour = displayHour; shadowFocus.copy(focus); renderer.shadowMap.needsUpdate = true;
  }

  function step(dt, noRender) {
    const diff = targetHour - displayHour;
    displayHour += Math.sign(diff) * Math.min(Math.abs(diff), dt * 3);
    updateFocus(dt);
    applyLighting(displayHour);
    updatePops(dt);
    const hero = actors.hero, pos = hero.root.position, x0 = pos.x, z0 = pos.z;
    const walking = World.canSteer?.(), target = hero.target;
    if (!Walk.paused) {
      updateManualMove(dt);
      updateActor(hero, dt);
    }
    // 接管和抵達優先，保留這幀走過的距離，下一次移動才判定。
    const moved = Math.hypot(pos.x-x0,pos.z-z0);
    const previousTier = sniffing.tier;
    updateParty(dt);
    if (walking && !document.hidden && World.walkTick) {
      if (tookOver || (target && !hero.target) || sniffing.tier > previousTier) Walk.defer(moved);
      else World.walkTick(moved,dt);
    }
    tookOver = false;
    if (area === 'forest') updateCampfire();
    DogLife.frame(dt); updateWanderers(dt); updateEmotes(dt);
    if (area==='farm' && Game.s && (dogActors.divine_cedar || dogActors.divine_lotus)) {
      Spirits.night(dt,Game.s,dogActors);
      SpiritFx.draw(dt,dogActors);
    } else SpiritFx.hide();
    if (area === 'farm') updateLifeFx(dt);
    fadeTrees(dt);
    if (area === 'village') {
      const tn = performance.now() / 1000, idle = [0, 1, 0, 2];
      let i = 0;
      for (const id in npcActors) {
        const a = npcActors[id];
        if(!(a._lifeT>tn)){a._life=Meadow.villageLife(Game.s,id);a._lifeT=tn+0.4;
          if(typeof Civic!=='undefined'){
            const site=Civic.plans.findIndex(p=>p[2]===id),p=Game.s.civic?.[site];
            a.civicOpen=p?.opened!==undefined;
            if(p){
              a.shelter=Meadow.weather(Game.s)==='雨';
              const code=!a.civicOpen?'farm_fence':Game.s.hour>=18?'deco_lamp':Civic.venue(Game.s)===Civic.plans[site][0]?'village_stage':Civic.plans[site][1];
              a.project??={};
              if(!a.project[code]){
                const sprite=artSprite(Assets.get(code)?code:'sign_village',-1.65,.25,1.05,a.root);
                if(sprite)a.project[code]=sprite;
              }
              for(const [k,sp] of Object.entries(a.project))if(sp)sp.visible=k===code&&!a._life;
            }else if(a.project)for(const sp of Object.values(a.project))if(sp)sp.visible=false;
          }
        }   // 活動狀態變化很慢，0.4 秒更新一次就夠，不用每幀重算
        const life=a._life;
        if(life&&!a.displayItem){
          const map=new THREE.TextureLoader().load(Art.icon(life.icon));
          const sp=a.displayItem=new THREE.Sprite(new THREE.SpriteMaterial({map,transparent:true,alphaTest:.05}));
          sp.scale.setScalar(1.15);sp.position.set(-2.3,1.45,.7);a.root.add(sp);
        }
        if(a.displayItem){
          a.displayItem.visible=!!life;
          const phase=life?.phase;
          a.displayItem.scale.setScalar(phase==='before'?.72:phase==='tomorrow'?.93:1.15);
          a.displayItem.position.y=1.45+(phase==='event'&&!document.documentElement.classList.contains('quiet')?.09*Math.sin(tn*3):0);
        }
        // 沿用原角色與互動點，舊事件優先。只在攤位旁小步移動。
        const walk=a.civicOpen&&!life&&!document.documentElement.classList.contains('quiet');
        const dest=VILLAGE_OFF.x+NPCS[id].place[0]+2.3+(life?.shift||(walk?(a.shelter?-.34:.32*Math.sin(tn+i)):0));
        a.root.position.x+=(dest-a.root.position.x)*Math.min(1,dt*3);
        if (a.frames > 1) setFrame(a, idle[Math.floor(tn * 1.6 + i * 0.7) % 4]);
        i++;
      }
    }
    if (area !== 'village') updateWater(dt);      // 農莊的池塘也會流動，鴨子和睡蓮輕輕晃
    if (area === 'farm' && decoObjs.fountain?.crystal) {
      const crystal = decoObjs.fountain.crystal;
      crystal.rotation.y += dt * 0.8;
      crystal.position.y = 2.0 + Math.sin(performance.now() / 400) * 0.12;
    }
    if (!noRender) {
      if(area==='ranch')ranchView(dt);
      updateShadowBatches(); updateShadow(); renderer.render(scene, camera);
    }
  }

  const mobileFarmArt = /^farm_(duck|duckling|cow|calf|sheep_stand|sheep_graze|lamb|hen_a|hen_b|chick|chicks)$/;
  const herd = [], bees = [];
  let hiveParts;
  function addBees(hive, w, seed) {
    // 原圖左緣的兩隻蜂各自取出，共用貼圖。座標以遊戲內 192px 圖為準。
    if (!hiveParts) {
      const sheet = Assets.get('farm_beehive');
      function part(y, size) {
        const c = document.createElement('canvas');
        c.width = c.height = size;
        const ctx = c.getContext('2d');
        ctx.drawImage(sheet.source, 0, -y, 192, 192);
        if (!y) ctx.clearRect(0, 62, 49, 84);
        else ctx.clearRect(0, 0, 49, 5);
        const t = new THREE.CanvasTexture(c);
        t.encoding = sheet.texture.encoding;
        return t;
      }
      hiveParts = [part(0, 192), part(59, 49), part(104, 49)];
    }
    hive.material.map = hive.userData.mirror ? mirrorTex(hiveParts[0]) : hiveParts[0];
    for (let i = 0; i < 2; i++) {
      const map = hiveParts[i + 1];
      const sp = new THREE.Sprite(lit(new THREE.SpriteMaterial({ map, alphaTest: 0.05 })));
      sp.scale.setScalar(w * 0.31);
      scene.add(sp);
      bees.push({ sp, map, hive, t: seed + i * Math.PI, speed: 1.6 + i * 0.42 });
    }
  }
  function addFarmAnimal(A, sp, code, x, z, w) {
    const bird = /hen|chick/.test(code);
    const pond = (code === 'farm_duck' || code === 'farm_duckling') && (A.name==='ranch'?RanchMap.terrain:FARM_MAP).ponds.find(p => ((x-p.x)/p.rx)**2 + ((z-p.z)/p.rz)**2 < 1);
    const foot = A.polys.find(o => o.sp === sp);
    const offsets = foot && (foot.p || [[foot.x, foot.z]]).map(([px, pz]) => [px-x, pz-z]);
    sp.userData.roaming = true;
    const frames = (pond ? [0, 1, 2, 1] : [0, 1]).map(i => Assets.get('farm_step_' + code.slice(5) + '_' + i)?.texture);
    const stop=A.name==='ranch'&&!pond&&RanchMap.stops.find(q=>q.id===(bird?'coop':(code==='farm_cow'||code==='farm_calf')?'cow':'pasture'));
    herd.push({ area:A.name, sp, code, w, x, z, homeX: x, homeZ: z, base: sp.position.clone(), bird, pond, foot, offsets, stop, initialFlip: sp.userData.mirror,
      idle: Assets.get(code).texture, frames, stride: 0,
      radius: w * 0.38, wait: Math.random() * 2, phase: x, angle: pond ? Math.atan2((z-pond.z)/pond.rz, (x-pond.x)/pond.rx) : 0 });
  }
  function faceFarmAnimal(a, dx) {
    const s = a.sp, flip = dx < 0;
    if (Math.abs(dx) < 0.001 || flip === s.userData.mirror) return;
    const old = s.geometry;
    s.userData.mirror = flip;
    s.geometry = footGeometry(a.code, flip, a.w);
    s.children.forEach(m => { if (m.geometry === old) m.geometry = s.geometry; });
  }
  // 動作格留白比待機多，依不透明輪廓對齊身形。小羊從坐姿站起時保留高度差。
  const stepScale = { cow: 1.19, calf: 1.19, duck: 1.16, duckling: 1.16, hen_a: 1.16, hen_b: 1.24, chick: 1, chicks: 1.2,
    sheep_stand: 1.21, sheep_graze: 1.16, lamb: 1 };
  function farmStepFrame(a, distance) {
    // 依實際位移換腳，停步或被擋住時恢復定稿。鴨蹼向前、向下、向後、收回。
    let map = a.idle;
    if (distance > 0) {
      const length = a.pond ? 0.16 : a.bird ? 0.115 : 0.11 * a.w;
      a.stride = (a.stride + distance / length) % a.frames.length;
      map = a.frames[Math.floor(a.stride)] || a.idle;
    }
    // 手機遠景下雞舍前的幼雞容易融進夜色。只調整畫面大小，不動移動半徑和落腳位置。
    const chick = touchPx && a.area==='ranch' && (a.code==='farm_chick'||a.code==='farm_hen_b');
    const visibleWidth = chick ? a.w*((ranchFrame ? clamp(22.56/ranchFrame.px,.86,.94) : .86)/.74) : a.w;
    const width = visibleWidth * (map === a.idle ? 1 : stepScale[a.code.slice(5)]);
    a.sp.scale.set(width, width, 1);
    if (a.pond) a.sp.center.y = map === a.idle ? 0.04 : 0.16; // 水線對齊池面，蹼在水線下
    a.sp.material.map = a.sp.userData.mirror ? mirrorTex(map) : map;
  }
  function walkFarmAnimal(a, dt) {
    if ((a.wait -= dt) > 0) return 0;
    if (!a.left) {
      const angle = Math.random() * Math.PI * 2, r = (a.bird ? 1.1 : 1.55) * Math.sqrt(Math.random());
      const dx = a.homeX + r * Math.cos(angle) - a.x, dz = a.homeZ + r * Math.sin(angle) - a.z;
      const len = Math.hypot(dx, dz);
      if (len < 0.42) return 0;
      // 先試走整段，避開雞舍、草堆與圍欄。
      for (let i = 1, n = Math.ceil(len / 0.35); i <= n; i++) {
        const x = a.x + dx*i/n, z = a.z + dz*i/n, r = a.radius;
        // 欄門的站位即使物理上沒撞到，沿等距鏡頭看仍可能整隻被角色蓋住。
        const q=a.stop;
        if(q&&Math.abs(x-z-q.x+q.z)*Math.SQRT1_2<1.05&&(q.x+q.z-x-z)*.3945<2.25){
          a.wait=.25;return 0;
        }
        if (blockedIn(a.area, x+r, z, true) || blockedIn(a.area, x-r, z, true) ||
            blockedIn(a.area, x, z+r, true) || blockedIn(a.area, x, z-r, true)) {
          a.wait = 0.25; return 0;
        }
      }
      a.vx = dx / len; a.vz = dz / len; a.left = len;
    }
    const step = Math.min(a.left, dt * (a.bird ? 0.62 : 0.43));
    const x = a.x + step * a.vx, z = a.z + step * a.vz, h = actors.hero.root.position;
    const near = (px, pz, r) => (x-px)**2 + (z-pz)**2 < r*r && (x-px)**2 + (z-pz)**2 < (a.x-px)**2 + (a.z-pz)**2;
    const crowded=b=>{
      if(b===a||!b.sp.visible||b.area!==a.area)return false;
      if(near(b.x,b.z,a.radius+b.radius+.15))return true;
      if(!a.stop||a.stop!==b.stop)return false;
      // 斜向排列時腳底有距離，畫面中的前一隻仍可能蓋住幼畜。容許已經靠近的動物走開。
      const gap=(dx,dz)=>.5*(dx-dz)**2+.156*(dx+dz)**2;
      const next=gap(x-b.x,z-b.z);
      // 雞舍中深色小雞站在白母雞後方時，夜色下特別難辨認。
      const spacing=(a.w+b.w)*(a.bird ? .5 : .32);
      return next<spacing**2&&next<gap(a.x-b.x,a.z-b.z);
    };
    if (near(h.x, h.z, a.radius + 0.35) || herd.some(crowded)) {
      a.left = 0; a.wait = 0.6; return 0;
    }
    faceFarmAnimal(a, a.vx - a.vz);
    a.x = x; a.z = z; a.left -= step;
    if (!a.left) a.wait = 1 + Math.random() * 3;
    if (a.foot) {
      // 等距鏡頭左右翻面時，腳底相對座標 x、z 對調。
      const f = a.foot, flip = a.initialFlip !== a.sp.userData.mirror;
      const b = f.b, r = f.r || 0;
      b[0] = b[2] = Infinity; b[1] = b[3] = -Infinity;
      for (let i = 0; i < a.offsets.length; i++) {
        const d = a.offsets[i], px = x + d[flip ? 1 : 0], pz = z + d[flip ? 0 : 1];
        if (f.p) { f.p[i][0] = px; f.p[i][1] = pz; }
        else { f.x = px; f.z = pz; }
        b[0] = Math.min(b[0], px-r); b[1] = Math.max(b[1], px+r);
        b[2] = Math.min(b[2], pz-r); b[3] = Math.max(b[3], pz+r);
      }
    }
    a.phase += step * (a.bird ? 22 : 12);
    return Math.abs(Math.sin(a.phase)) * (a.bird ? 0.052 : 0.038);
  }
  function updateFarmAnimals(dt) {
    for (const a of herd) {
      if (a.area!==area || !a.sp.visible) continue;
      const prevX = a.x, prevZ = a.z;
      let lift;
      if (a.pond) {
        const p = a.pond, t = a.angle += dt * 0.19;
        // 西岸碼頭伸入池面，靠近木樁時平滑地往池心收。
        const r = 0.73 + 0.05 * Math.sin(t * 3) - 0.23 * Math.max(0, -Math.cos(t + 0.2)) ** 6;
        const x = p.x + p.rx * r * Math.cos(t), z = p.z + p.rz * r * Math.sin(t);
        const k = Math.min(1, dt * 1.4);
        faceFarmAnimal(a, x - a.x - (z - a.z));
        a.x += (x - a.x) * k; a.z += (z - a.z) * k;
        lift = Math.sin(a.phase += dt * 2.8) * 0.035;
      } else lift = walkFarmAnimal(a, dt);
      farmStepFrame(a, Math.hypot(a.x - prevX, a.z - prevZ));
      a.sp.position.set(a.base.x + a.x - a.homeX, a.base.y + lift, a.base.z + a.z - a.homeZ);
    }
    if(area!=='farm')return;
    for (const b of bees) {
      b.sp.visible = curSeason !== 3 && b.hive.visible;
      if (!b.sp.visible) continue;
      const t = b.t += dt * b.speed, side = 0.74 * Math.sin(t), front = 0.36 + 0.26 * Math.cos(t);
      b.sp.position.copy(b.hive.position);
      b.sp.position.x += front + side; b.sp.position.z += front - side;
      b.sp.position.y += 1.32 + 0.42 * Math.sin(t * 2) + 0.09 * Math.cos(5 * t);
      b.sp.material.map = Math.cos(t) < 0 ? mirrorTex(b.map) : b.map;
    }
  }
  function updateWater(dt) {
    if (area === 'farm'||area==='ranch') updateFarmAnimals(dt);
    if (area === 'forest' && elderTree) {
      const e = elderTree, h = actors.hero.root.position, back = e.x + e.z - h.x - h.z, side = Math.abs(h.x - h.z - e.x + e.z) * 0.7071, m = e.sp.material;
      const want = back > 1.5 && back * 0.3945 < e.w * 0.85 && side < e.w * 0.42 ? FADE_TO + 0.1 : 1; m.opacity += (want - m.opacity) * Math.min(1, dt * 6);
    }
    const tt = performance.now() / 600;
    (twinkles[area] || []).forEach((s, i) => { const k = Math.max(0, Math.sin(tt * 2.4 + i * 1.7)); s.scale.set(0.42 * k + 0.001, 0.42 * k + 0.001, 1); });
    bobbers.forEach(b => { b.sp.position.y = b.y + Math.sin(tt * 0.8 + b.t) * 0.04; });
    waterMats.forEach((m, i) => { if (!m.userData.tiled) m.opacity = 0.88 + Math.sin(tt + i) * 0.04; });
    fallTex.forEach(([t, v]) => { t.offset.y = (t.offset.y + dt * v) % 1; });
    { const wt = tileCache[WATER_SEASON[curSeason]]; if (wt) { wt.offset.x = (wt.offset.x - dt * 0.02) % 1; wt.offset.y = (wt.offset.y + dt * 0.05) % 1; } }   // 溪水緩緩流動
    splashes.forEach(m => { m.t += dt * 5; const q = 1 + Math.sin(m.t) * 0.05; m.s.scale.set(m.w * (2 - q), m.w * q, 1); m.s.material.opacity = 0.8 + Math.sin(m.t * 1.3) * 0.15; });
    mists.forEach(m => { m.t += dt; m.s.position.y = m.y + Math.sin(m.t * 1.3) * 0.18; m.s.material.opacity = (0.5 + Math.sin(m.t * 1.7) * 0.2) * (0.55 + 0.45 * TINTS.scene.c.r) * m.k; });
  }

  function setTime(hour, snap = false) {
    targetHour = hour;
    if (snap) displayHour = hour;
  }

  // 把目前地圖（預設或已套用佈局檔）輸出成 farm-layout v1 JSON 物件，給地圖編輯器當預設佈局用
  function exportLayout() {
    ensureArea('forest'); ensureArea('village');
    const r2 = v => Math.round(v * 100) / 100;
    const rect = (hx, hz, dx = 0, dz = 0) => ({ shape: 'rect', hx: r2(hx), hz: r2(hz), dx: r2(dx), dz: r2(dz) });
    const circ = (r, dx = 0, dz = 0) => ({ shape: 'circle', r: r2(r), dx: r2(dx), dz: r2(dz) });
    const O = (id, type, x, z, collider, extra) => Object.assign({ id, type, x: r2(x), z: r2(z) }, extra || {}, collider ? { collider } : {});
    const fw = F.cols * F.tile + 0.5, fd = F.rows * F.tile + 0.5;
    const treesOf = (m, ox, oz) => areas[m].trees.map((t, i) => { const sc = r2(t.r / 0.45); return O('tree_' + (i + 1), 'tree', t.x - ox, t.z - oz, circ(t.r), { scale: sc }); });
    const farm = [
      O('hero_spawn', 'spawn', L.home.x, L.home.z), O('house', 'house', L.house.x, L.house.z, rect(2.6, 2.2)),
      O('doghouse', 'doghouse', L.doghouse.x, L.doghouse.z, rect(1.45, 1.3)), O('gate', 'gate', L.gate.x, L.gate.z, rect(1.6, 0.4)),
      O('sign', 'sign', L.sign.x, L.sign.z, circ(0.4)), O('field', 'field', F.x, F.z, rect(fw / 2 + 0.1, fd / 2 + 0.1)),
      O('dog_bowl', 'bowl', L.doghouse.x + 2.6, L.doghouse.z + 2.0), O('dog_ball', 'ball', L.doghouse.x - 2.4, L.doghouse.z + 2.4),
      O('bench', 'bench', BENCH.x, BENCH.z, rect(1.1, 0.45)), O('fountain', 'fountain', FOUNTAIN.x, FOUNTAIN.z, circ(1.75))
    ].concat(LAMPS.map(([x, z], i) => O('lamp_' + i, 'lamp', x, z, circ(0.3)))).concat(treesOf('farm', 0, 0));
    const forest = [
      O('exit', 'exit', LP.fexit.x, LP.fexit.z), O('trail', 'trail', LP.trail.x, LP.trail.z, circ(0.4, -1.2, -1.4)), O('dock', 'dock', LP.dock.x, LP.dock.z)
    ].concat(treesOf('forest', FO.x, FO.z));
    const VL = VILLAGE_LAYOUT, village = VL.lots.map(l => O(l.id, 'house', l.x, l.z, rect(l.w / 2 + 0.2, l.d / 2 + 0.2), { art: l.art }));
    for (const id in VL.places) village.push(O('stall_' + id, 'stall', VL.places[id][0], VL.places[id][1], rect(1.5, 0.6, 0, 1.2)));
    village.push(O('plaza', 'plaza', VL.plaza.x, VL.plaza.z, circ(1.5)), O('stage', 'stage', VL.stage.x, VL.stage.z, rect(VL.stage.w / 2, VL.stage.d / 2)), O('exit', 'exit', VL.exit.x, VL.exit.z));
    treesOf('village', VO.x, VO.z).forEach(t => village.push(t));
    [['farm', farm], ['forest', forest], ['village', village]].forEach(([m, arr]) => areas[m].decor.forEach(d => arr.push(JSON.parse(JSON.stringify(d)))));
    return { format: 'farm-layout', version: 1, mapVersion: 2, maps: { farm: { treesExplicit: true, objects: farm }, forest: { treesExplicit: true, objects: forest }, village: { treesExplicit: true, decorExplicit: true, objects: village } } };
  }
  // 效能數字（console 輸入 World.stats()）
  function stats() { const r = renderer.info; let objs = 0, vis = 0; scene.traverse(o => { objs++; if (o.visible) vis++; }); return { area, calls: r.render.calls, triangles: r.render.triangles, textures: r.memory.textures, geometries: r.memory.geometries, programs: r.programs.length, objs, pixelRatio: renderer.getPixelRatio() }; }
  return { freezePhoto, scoutDog, stats, dogActorHeight, dogShoulder, setTouchScale, get touchScale() { return touchPx; }, toScreen, setStick, walkToScreen, fadeInfo: () => [...fading].map(sp => ({ id: sp.id, op: sp.userData.tree.op, want: !!sp.userData.tree.want })), setHold(v) { held = !!v; clock.getDelta(); }, get canvas() { return renderer && renderer.domElement; }, automatic, adapt, setQuality, measureFps, ensureArea, QUALITY, get quality() { return quality; }, setZoom, setLabels, get zoom() { return zoom; }, exportLayout, init, resize, setTime, applySeason, applyLighting, heroGoTo, heroGoToPos, setHeroPose, setHeroSheet, dogBounce,
    syncRanch, pickStock, pickDogBoard, blocked, blockedIn, unstick, VILLAGE_OFF, FOREST_OFF, get area() { return area; }, get inVillage() { return area === 'village'; },
    canMove: null, onVisit:null, onHunt: null, syncDogs, setActiveDog, setParty, enterArea, enterVillage, leaveVillage, pickNpc, pickDog, dogsNear, dogActors, dogPos, dogJump, dogFace,
    setTileColor, SPOTS, tilePos, fieldView, fieldPoints, syncFarm, syncDeco, syncWild, huntReady, pop, dogEmote, clearEmotes, FX, get emotes() { return emotes; }, get tracks() { return tracks; }, setHeroVisible, step, actors, findPath, areas, hit: hitPoly,
    get farmTiles() { return farmTiles; }, fieldDist, syncTwigs,
    setHouse,
    teleportHeroHome() { const changed=area!=='farm'; if(changed)enterArea('farm'); const h = actors.hero; h.area = 'farm'; h.root.position.copy(SPOTS.home); h.target = null; h.path = null; h.pose = null; placeParty(SPOTS.home.x, SPOTS.home.z); resize(); snapFocus(); if(changed)World.onReturnHome?.(); },
    stop() { stopped = true; } };
})();
