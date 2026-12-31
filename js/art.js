// 美術檔（js/art/*.js）載入後會呼叫 ART_PART(檔名, 內容)
const ART_LOADED = {};
// 分包只在載入時登記一次。重複代號沿用最先載入的圖，魚類仍優先用專屬縮圖。
const ART_ICONS=new Map();
let artRevision=0;
function ART_PART(name, data) {
  const replace=Object.hasOwn(ART_LOADED,name);
  ART_LOADED[name] = data;
  ++artRevision;
  if(replace)ART_ICONS.clear();
  for(const part of replace?Object.values(ART_LOADED):[data]){
    for(const k in part.icons)if(!ART_ICONS.has(k))ART_ICONS.set(k,part.icons[k]);
    for(const k in part.drop)if(!ART_ICONS.has(k))ART_ICONS.set(k,part.drop[k][0]);
  }
}
// 美術接入：把 art_data.js（由 tools/build_art.py 從美術資料夾產生）的圖註冊成同名的 Sprite Sheet，覆蓋 Assets 的佔位圖。
// 流程：preload()（載入圖片，非同步）→ Assets.init()（畫佔位圖）→ apply()（用美術覆蓋）。沒有美術的項目會保留佔位圖。
const Art = (() => {
  // 遊戲小狗 id -> 美術代號（新增的小狗在 dogs_art.js 用 def.art 指定）
  const DOG_MAP = {
    shiba_sakura: 'sakura-shiba', poodle_wreath: 'spring-poodle', corgi_straw: 'summer-corgi',
    retriever_sun: 'sunflower-golden-retriever', collie_basket: 'autumn-border-collie',
    husky_scarf: 'winter-husky', samoyed_snow: 'dandelion-samoyed'
    // akita_leaf（秋田犬）、rainbow_hound、moon_dog、thunder_wolf：美術裡沒有對應的圖，維持佔位圖
  };
  // ---------- 分批載入 ----------
  // 美術拆成 js/art/*.js（見 tools/split_art.py）：core＝開場的莊園、forest、village，小狗每隻一個檔。
  // 用 <script> 載入，雙擊 index.html（file://）和網頁版都能用。
  const M = typeof ART_MANIFEST === 'undefined' ? null : ART_MANIFEST;
  if(M)M.parts.meadow_story=[['meadow_story',448]];
  // 領航犬依原本的四類圖檔按需載入，完整清單重建後不重複登記。
  if (M && typeof Pilot !== 'undefined') {
    const {id, art} = Pilot.def;
    M.dogs[art] ??= ['dog-' + id, 66];
    if (!M.codes.includes(art)) M.codes.push(art);
    for (const kind of ['gait','life','night']) {
      const ids = M[kind] ??= [];
      if (!ids.includes(id)) ids.push(id);
    }
  }
  // 2B 家具可先買圖紙，進屋時再下載圖檔。
  if (M && M.parts.hm) {
    if (!M.parts.hm.some(([key]) => key === 'home2b')) M.parts.hm.push(['home2b', 668]);
    if (!M.parts.hm.some(([key]) => key === 'decor')) M.parts.hm.push(['decor', 299]);
    for (const code of ['home_desklamp','home_vase','home_photo_l','home_photo_r','home_walllamp','home_clock','home_picture','home_pennant',
      'home_doghouse_l','home_doghouse_r','home_doghouse_l_front','home_doghouse_r_front','home_fireplace_l','home_fireplace_r','home_fire','home_yarn'])
      if (!M.codes.includes(code)) M.codes.push(code);
  }
  if(M)for(const [n,kb] of [['brook',14],['meadow_prop',52]])if(!M.parts.core.some(([key])=>key===n))M.parts.core.push([n,kb]);
  // 用到才載，開場不等：2A 家具跟著室內包（進屋、看圖紙時），巨大作物進遊戲後在背景載；故事插圖和開始畫面背景一張一個檔，用 pic() 拿。
  // 代號要寫在這裡（或上面 2B、第三批那一段），have() 才知道已經有圖
  const LATER={hm:['spring_home',210,'home_basket home_doll home_bench_l home_bench_r home_screen_l home_screen_r home_showcase_l home_showcase_r'],giant:['spring_giant',204,'farm_giant_pumpkin farm_giant_watermelon farm_giant_cabbage']};
  if(M)for(const p in LATER){const [n,kb,codes]=LATER[p],L=M.parts[p]??=[];if(!L.some(([key])=>key===n))L.push([n,kb]);for(const c of codes.split(' '))if(!M.codes.includes(c))M.codes.push(c)}
  const PIC=/^(?:outfit_[a-z_]+_play|play_bg_(?:spring|summer|autumn|winter)|twig_plain|(?:meadow_title|brook_scene|spring_story|story_shiba_sakura)_\d+)$/;
  if (M && !M.parts.core.some(([n])=>n==='ui_icons')) M.parts.core.push(['ui_icons',297]);
  if (M && !M.parts.core.some(([name])=>name==='promise_crops')) M.parts.core.push(['promise_crops',295]);
  const used = [];                       // 已套用美術的 sheet 名稱
  const files = {};                      // 檔名 -> Promise
  const partP = {}, dogP = {}, dogOK = {};
  let live = false;                      // Assets.init 之後才能註冊
  const pending = [];
  const artKey = id => (M && M.dogs['dog_' + id]) ? 'dog_' + id : ((DOG_BY_ID[id] || {}).art || DOG_MAP[id]);
  function script(name, tries = 2) {
    if (files[name]) return files[name];
    return files[name] = new Promise((res, rej) => {
      if (ART_LOADED[name]) return res(name);
      const el = document.createElement('script'); el.src = 'js/art/' + name + '.js?v=' + ({"made_goods":"20261231e","dog-isle_lantern":"20261231a","gait-isle_lantern":"20261231a","life-isle_lantern":"20261231a","night-isle_lantern":"20261231a","meadow_dishes":"20261231c","meadow_garden":"20261231c","meadow_ranch":"20261231c","meadow_treasure":"20261231a","memo_pilot1":"20261231a","memo_pilot2":"20261231a","memo_pilot3":"20261231a","memo_pilot_sea":"20261231a","home2b":"20261227l","decor":"20261227l","brook":"20261227p","dog-divine_cedar":"20261226j","dog-divine_lotus":"20261226j","gait-divine_cedar":"20261226j","gait-divine_lotus":"20261226j","life-divine_cedar":"20261226j","life-divine_lotus":"20261226j","meadow_prop":"20261227k","meadow_story":"20261227k","meadow_title":"20261227k","night-divine_cedar":"20261226j","night-divine_lotus":"20261226j","promise_crops":"20261227k","secret1":"20261226i","spirit1":"20261226j","spring":"20261227k","ui_icons":"20261231c","wd1":"20261226j","brook_scene_0":"20261227p","brook_scene_1":"20261227p","brook_scene_2":"20261227p","brook_scene_3":"20261227p","brook_scene_4":"20261227p","brook_scene_5":"20261227p","brook_scene_6":"20261227p","brook_scene_7":"20261227p","brook_scene_8":"20261227p","brook_scene_9":"20261227p","brook_scene_10":"20261227p","brook_scene_11":"20261227p","spring_story_0":"20261227p","spring_story_1":"20261227p","spring_story_2":"20261227p","spring_story_3":"20261227p","spring_story_4":"20261227p","spring_story_5":"20261227p","spring_story_6":"20261227p","spring_story_7":"20261227p","spring_story_8":"20261227p","meadow_title_0":"20261227p","meadow_title_1":"20261227p","meadow_title_2":"20261227p","meadow_title_3":"20261227p","spring_home":"20261227p","spring_giant":"20261227p","outfit_autumn_play":"20261227q","outfit_cedar_play":"20261227q","outfit_dragon_koi_play":"20261227q","outfit_inn_red_play":"20261227q","outfit_koi_robe_play":"20261227q","outfit_legend_shepherd_play":"20261227q","outfit_moon_guard_play":"20261227q","outfit_rainbow_walk_play":"20261227q","outfit_spring_play":"20261227q","outfit_star_cape_play":"20261227q","outfit_summer_play":"20261227q","outfit_tide_play":"20261227q","outfit_winter_play":"20261227q","play_bg_autumn":"20261227q","play_bg_spring":"20261227q","play_bg_summer":"20261227q","play_bg_winter":"20261227q","cave_objects":"20261231c","cave_scenes":"20261231c","kitchen_bench":"20261231c","kitchen_ingredients":"20261231c","memo_shrine_peak":"20261231c","memo_shrine_pool":"20261231c","park_autumn":"20261231c","park_spring":"20261231c","park_summer":"20261231c","park_ui":"20261231c","park_winter":"20261231c","shore_dock":"20261231c","shore_objects":"20261231c","shore_scenes":"20261231c"}[name] || (/^memo_(fix|route)/.test(name)?'20261228a':/^(memo_|twig_plain|story_shiba)/.test(name)?'20261227r':'20261226f')); el.async = true;
      el.onload = () => ART_LOADED[name] ? res(name) : el.onerror();
      el.onerror = () => { el.remove(); delete files[name]; if (tries > 1) setTimeout(() => script(name, tries - 1).then(res, rej), 600); else rej(new Error('載入失敗：' + name)); };
      document.head.appendChild(el);
    });
  }
  const decode = (name, uri, frames) => new Promise(res => { const img = new Image(); img.onload = () => res({ name, frames, img }); img.onerror = () => res(null); img.src = uri; });
  function register(j) {
    if (!j) return;
    if (!live) { pending.push(j); return; }
    if (j.name === 'river_boat' && used.includes(j.name)) return;
    // 靜態美術直接共用解碼後的圖片，只有異色犬等需要改像素時才建立畫布。
    const sh = Assets.register(j.name, j.img, j.frames);
    sh.artScale = j.name === 'hero' || j.name.startsWith('outfit_') ? 1.3 : j.name.startsWith('npc_') ? 1.3 : j.name.startsWith('dog') ? 1.45 : 1;   // 留白較多，放大到和佔位圖視覺大小相近
    if (/^(deco_|decal_|tree_|waterfall_(?!water)|sign_|prop_|town_|river_(?!bank)|farm_(?!house|tile|yard)|forest_(way|paw))/.test(j.name)) { sh.texture.generateMipmaps = true; sh.texture.minFilter = THREE.LinearMipmapLinearFilter; }   // 在遊戲裡顯示得很小，縮圖才不會有鋸齒
    if (!used.includes(j.name)) used.push(j.name);
    // 舊版犬圖存放在 drop，並不經過 jobsOf 的 dogs 分支。共用原圖的犬也要取代佔位圖。
    if (j.name.startsWith('dog_')) for (const dog of DOGS) {
      if (dog.poseId && 'dog_'+dog.poseId===j.name) register({...j,name:'dog_'+dog.id});
    }
  }
  // 一個檔案的內容 -> 圖片工作清單
  function jobsOf(name) {
    const d = ART_LOADED[name], L = [];
    if (d.hero) L.push(['hero', d.hero, 4]);
    for (const k in d.npcs || {}) L.push(['npc_' + k, d.npcs[k], 3]);
    for (const k in d.crops || {}) L.push(['crop_' + k, d.crops[k], 4]);
    for (const k in d.drop || {}) L.push([k, d.drop[k][0], d.drop[k][1]]);
    for (const k in d.dogs || {}) { DOGS.forEach(x => { if (artKey(x.id) === k) L.push(['dog_' + x.id, d.dogs[k], 3]); }); if (k === 'sakura-shiba') L.push(['dog', d.dogs[k], 3]); }
    return L;
  }
  const take = name => script(name).then(() => Promise.all(jobsOf(name).map(a => decode(...a)))).then(r => { r.forEach(register); });
  // 這張地圖的擺設用到別包的圖時，那一包也要先載入（佈局檔裡的已由 split_art 併進 core，這裡處理遊戲內 🗺️ 貼上的佈局）
  function alsoNeed(part) {
    const at = M.at || {}, S = new Set();
    if (!['core', 'forest', 'village'].includes(part)) return [];      // 季節包、服裝包等沒有地圖擺設
    Layout.extras(part === 'core' ? 'farm' : part).forEach(o => { if (o.type !== 'decor') return; const p = at[o.art === 'town_tree' ? 'town_tree_spring' : o.art]; if (p && p !== part) S.add(p); });
    return [...S];
  }
  // 載入一包（core / forest / village），成功回傳 true，失敗回傳 false（下次呼叫會重試）
  function need(part, onFile) {
    if (!M) return Promise.resolve(true);
    return Promise.all([needPart(part, onFile), ...alsoNeed(part).map(p => needPart(p))]).then(r => r.every(Boolean));
  }
  function needPart(part, onFile) {
    if (!partP[part]) partP[part] = Promise.all(M.parts[part].map(([f, kb]) => take(f).then(() => { if (onFile) onFile(kb); }))).then(() => true, e => { console.warn(e); delete partP[part]; return false; });
    return partP[part];
  }
  // 備援只註冊到請求的犬，兩犬同場時不會互相蓋圖。
  async function loadDog(id, file) {
    const other = DOG_BY_ID[id]?.fallbackId;
    if (!other) return take(file);
    async function read(dog, name) {
      const row = jobsOf(await script(name)).find(([key]) => key === 'dog_' + dog);
      const image = row && await decode('dog_' + id, row[1], row[2]);
      if (!image) throw new Error('犬圖解碼失敗：' + name);
      return image;
    }
    let image;
    try { image = await read(id, file); }
    catch (e) {
      const backup = M.dogs[artKey(other)];
      if (!backup) throw e;
      image = await read(other, backup[0]);
    }
    register(image);
  }
  function needDog(id) {
    const k = M && artKey(id), f = k && M.dogs[k];
    if (!f) { dogOK[id] = true; return Promise.resolve(true); }
    if (!dogP[k]) dogP[k] = loadDog(id, f[0]).then(() => { dogOK[id] = true; DOGS.forEach(x => { if (artKey(x.id) === k) dogOK[x.id] = true; }); return true; }, e => { console.warn(e); delete dogP[k]; return false; });
    return dogP[k];
  }
  // 夜晚互動的專屬動作圖（night-<小狗id>.js，由 tools/build_night.py 產生）：打開互動畫面才載入。回傳 { eat, belly } 圖片，沒有就是 {}
  const nightP = {};
  function needNight(id) {
    id=DOG_BY_ID[id]?.poseId||id;
    if (!M || !(M.night || []).includes(id)) return Promise.resolve({});
    if (!nightP[id] && Object.keys(nightP).length >= 8) delete nightP[Object.keys(nightP)[0]];
    if (!nightP[id]) nightP[id] = needPoses('night', id).then(d => { const ks = Object.keys(d); return Promise.all(ks.map(k => decode(k, d[k], 2))).then(r => { const o = {}; r.forEach(j => { if (j) o[j.name] = j.img; }); return o; }); })
      .catch(e => { console.warn(e); delete nightP[id]; return {}; });      // 失敗就先用近似動作，下次打開再試
    return nightP[id];
  }
  // 莊園裡的日常動作圖：kind＝'gait'（走、跑）、'life'（其餘）、'night'（吃、翻肚子）。只載入檔案，回傳 { 動作: 圖片網址 }，要畫時才解碼
  async function needPoses(kind, id) {
    id = DOG_BY_ID[id]?.poseId || id;
    if (!M || !(M[kind] || []).includes(id)) return null;
    try {
      const file = await script(kind + '-' + id);
      return ART_LOADED[file].pose;
    } catch (e) {
      const other = DOG_BY_ID[id]?.fallbackId;
      if (!other) throw e;
      const poses = await needPoses(kind, other);
      if (!poses) throw e;
      return {...poses};  // DogLife 可能將解碼失敗的動作標成 null
    }
  }
  // 演出圖（react-<名稱>.js，由 tools/build_react.py 產生）：回傳 { uri, cells }，沒有圖或載入失敗就是 null
  const reactP = {};
  function needReact(code) {
    if (!M || !M.react) return Promise.resolve(null);
    const fish = code.startsWith('react_fish_legend_') && 'fish' in M.react ? script('react-fish').catch(() => null) : null;
    if (!M.react[code]) return Promise.resolve(null);
    if (!reactP[code]) reactP[code] = script('react-' + code.slice(6)).then(n => { const [uri, cells] = ART_LOADED[n].react, m = new Image(); m.src = uri; return m.decode().catch(() => null).then(() => ({ uri, cells })); }).catch(e => { console.warn(e); delete reactP[code]; return null; });
    return fish ? Promise.all([reactP[code], fish]).then(([art]) => art) : reactP[code];
  }
  // 釣獲演出仍優先用傳說魚大圖或森林的原尺寸圖。
  const bigIcon = k => ART_LOADED['react-fish']?.big?.[k] ||
    (/^fish_/.test(k) ? find(d => d.drop?.[k]?.[0]) : null);
  const TITLE_KB = 160;
  const dogReady = id => !M || !!dogOK[id];
  // 碼頭不必等五條航線的全景與物件。礦洞和海島都按需載入。
  const shorePart=code=>/^shore_(dock|night|boat|wreck)$/.test(code)?'shore_dock':
    /^shore_(beach|reef|grove|pirate|bay)$/.test(code)?'shore_scenes':'shore_objects';
  const activityPart=code=>/^park_(?:bush_)?(spring|summer|autumn|winter)$/.test(code)?code.replace('bush_',''):
    /^made_/.test(code)?'made_goods':
    /^kitchen_crop_/.test(code)?'kitchen_ingredients':
    /^kitchen_(room|board|knife|pot|pan|cake|ladle)$/.test(code)?'kitchen_bench':
    /^icon_(ambient(_off)?|pier)$/.test(code)?'park_ui':null;
  const pic = code => activityPart(code) ? script(activityPart(code)).then(()=>icon(code),()=>null) :
    /^shore_/.test(code) ? script(shorePart(code)).then(()=>icon(code),()=>null) :
    /^cave_/.test(code) ?
    script(/^cave_(entry|moss|crystal|lake|lava|ruin)$/.test(code)?'cave_scenes':'cave_objects').then(()=>icon(code),()=>null) :
    /^memo_[a-z0-9_]+_\d+$/.test(code) ?
    script(code.slice(0,-2)).then(()=>icon(code),()=>null) : icon(code) ? Promise.resolve(icon(code)) : PIC.test(code) ? script(code).then(() => icon(code), e => { console.warn(e); return null; }) : Promise.resolve(null);
  // 開場：core ＋ 預設小狗 ＋ 隊伍與值日犬。onProgress(0~1)
  function preload(onProgress = () => {}, snapshot) {
    if (!M) return Promise.resolve(true);
    let ids = [], season = 0;
    try { const d = snapshot || JSON.parse(localStorage.getItem(CONFIG.SAVE_KEY)); season = Math.floor((d.month - 1) / (d.cal ? CONFIG.MONTHS_PER_SEASON : 3)) % 4 || 0; if (!M.parts["s"+season]) season=0; /* 沒有 cal 的舊存檔還是一季 3 個月 */ } catch (e) { /* 沒有存檔就是春天 */ }
    const sp = 's' + season;
    try {
      const s = snapshot || JSON.parse(localStorage.getItem(CONFIG.SAVE_KEY));
      Dogs.fixParty(s);
      ids = s.party.slice();
      ids.push(...Dogs.helpers(s));
      if(s.divine)ids.push(...Divine.home(s).map(d => d.id));
    } catch (e) { /* 初次遊玩或損壞資料由 Game.init 處理 */ }
    ids = [...new Set(['shiba_sakura', ...ids])];
    const total = [...M.parts.core, ...(M.parts[sp] || []), ...(M.parts.fm || []), ...(season === 3 && M.parts.fw || [])].reduce((a, f) => a + f[1], TITLE_KB) + ids.reduce((a, id) => a + (M.dogs[artKey(id)] || [0, 0])[1], 0);
    const bg = pic('meadow_title_' + season).then(() => { add(TITLE_KB); });      // 開始畫面只要當季那張；沒載到就用原本的底色，不擋開場
    let got = 0; const add = kb => { got += kb; onProgress(Math.min(1, got / total)); };
    // 畜產品與幼畜是獨立美術。缺檔時保留物品文字、符號與縮小的成畜。
    const stock = take('meadow_ranch').catch(e => console.warn(e));
    // 背包、礦洞、海島、餐館和商店共用的介面圖，無需建立 3D 貼圖。
    const treasure = script('meadow_treasure').catch(e => console.warn(e));
    const garden = script('meadow_garden').catch(e => console.warn(e));
    // 池塘在第一次進莊園時便會建立，不等森林。開場只取小圖示及池塘船。
    const parkUI = take('park_ui').catch(e => console.warn(e));
    const farm = M.parts.fm ? needPart('fm', add) : Promise.resolve(true);      // 農莊的建築、動物、擺設：和 core 同時下載
    return Promise.all([need('core', add).then(ok => farm.then(f => ok && f)), needSeason(season, add), stock, treasure, garden, parkUI, ...ids.map(id => needDog(id).then(ok => { add((M.dogs[artKey(id)] || [0, 0])[1]); return ok; }))]).then(r => bg.then(() => r[0] && r[1]));
  }
  // 某一季的樹與草地（s0～s3）。開場載入當季，其餘在背景載入；換季時還沒好就先沿用上一季的圖
  function needSeason(i, onFile) { if (!M || !M.parts['s' + i]) return Promise.resolve(true); const p = needPart('s' + i, onFile); return i === 3 && M.parts.fw ? Promise.all([p, needPart('fw', onFile)]).then(r => r.every(Boolean)) : p; }
  // 只有森林（f3）或村莊（v3）用到的冬季圖：冬天且去過那張地圖才載入
  const needWinter = area => { const p = { forest: 'f3', village: 'v3' }[area]; return p && M && M.parts[p] ? needPart(p) : Promise.resolve(false); };
  // 開始畫面（tl＝標題字、tw＝橫式背景、tt＝直式背景）：不等其他美術，先載先顯示；轉向時再換另一張
  function title() {
    const ov = document.getElementById('start-overlay'), logo = document.getElementById('start-logo'); if (!M || !M.parts.tl) return;
    const get = (part, code) => { const f = (M.parts[part] || [])[0]; return f ? script(f[0]).then(() => ART_LOADED[f[0]].drop[code][0]) : Promise.reject(new Error(part)); };
    get('tl', 'ui_title_logo').then(u => { logo.src = u; ov.classList.add('has-logo'); }).catch(() => { /* 沒有就用文字標題 */ });
  }
  function apply() { live = true; pending.splice(0).forEach(register); }
  const find = f => { for (const n in ART_LOADED) { const v = f(ART_LOADED[n]); if (v) return v; } return null; };
  // 美術插槽：每個「還沒有美術」的項目都已經在遊戲裡留好位置（佔位圖或佔位 3D），代號對應如下。
  // 補圖方式：把 PNG 以「代號.png」為檔名放進 farm-game/art_drop/，執行 tools/build_art.py 重新產生美術檔，不用改程式。
  // （小狗：3 格橫排 724×724 每格；道具圖示：單張；建築／場景：單張透明背景。詳見 GPT_ART_LIST.md、art_drop/README.md）
  const SLOTS = {
    fish_zacco: '溪哥', fish_mandarin: '桃花鱖', fish_sakura: '櫻鮭', fish_ayu: '香魚', fish_firefly: '螢光燈魚', fish_maple: '楓葉鱸', fish_mooncat: '月光鯰', fish_smelt: '冰晶公魚', fish_snowchar: '雪花鮭鱒', fish_stardragon: '星河龍魚',
    dig_spot: '小狗挖掘點', item_feed: '寵物飼料（圖示）', gem_dustruby: '塵紅玉', forage_bamboo: '春筍', forage_strawberry: '野草莓', forage_blueberry: '野藍莓', forage_honey: '野蜂蜜', forage_matsutake: '松茸', forage_chestnut: '山栗子', forage_yam: '山藥', forage_radish: '雪地蘿蔔',
    dog_akita_leaf: '楓葉秋田犬（3 格）', dog_rainbow_hound: '彩虹獵犬（3 格）', dog_moon_dog: '月光犬（3 格）', dog_thunder_wolf: '雷霆狼犬（3 格）',
    village_stage: '比賽舞台', village_fountain: '村莊廣場噴泉', farm_house: '農莊小屋', farm_house_night: '農莊小屋（夜間亮燈）', farm_doghouse: '預設狗屋', gate_arch: '森林拱門',
    forest_waterfall: '森林瀑布', forest_dock: '森林木碼頭', deco_bench: '長椅', deco_cabin: '原木小狗屋', deco_lamp: '路燈', deco_fountain: '許願噴泉',
    tree_spring: '樹（春）', tree_summer: '樹（夏）', tree_autumn: '樹（秋）', tree_winter: '樹（冬）',
    seed_tomato: '番茄種子包', seed_corn: '玉米種子包', sign_village: '村莊告示牌', sign_trail: '巡山步道告示牌', farm_fence: '農田圍籬', deco_rock: '石頭', deco_log: '倒木', deco_flowers: '花叢',
    forest_cliff: '森林岩壁', path_dirt: '泥土小路', village_ground: '村莊草地', village_plaza: '廣場石板', forest_water_spring: '溪水（春）', forest_water_summer: '溪水（夏）', forest_water_autumn: '溪水（秋）', forest_water_winter: '溪水（冬）',
    ground_grass_spring: '草地（春）', ground_grass_summer: '草地（夏）', ground_grass_autumn: '草地（秋）', ground_grass_winter: '草地（冬）', village_ground_autumn: '村莊草地（秋）', village_ground_winter: '村莊草地（冬）',
    village_road: '村莊石板路', path_dirt_winter: '泥土小路（冬）', river_bank: '河岸沙石', river_reeds: '蘆葦叢', river_iris: '鳶尾花', river_lilypad: '睡蓮葉', river_stones: '河邊石頭堆', river_bush: '灌木', river_fern: '蕨類', river_boat: '小木船', river_driftwood: '漂流木',
    town_tree_spring: '街道樹（春）', town_tree_summer: '街道樹（夏）', town_tree_autumn: '街道樹（秋）', town_tree_winter: '街道樹（冬）', town_hedge: '矮樹籬', town_flowerbed: '石砌花圃', town_planter: '木桶盆栽',
    town_notice_board: '公佈欄', town_well: '水井', town_cart: '花車', town_crates: '貨物箱堆', town_barrels: '木桶堆', town_dog_statue: '小狗雕像', town_banner: '節慶旗串', town_mailbox: '信箱', town_dog_agility: '訓練器材',
    sign_farm: '回莊園告示牌', farm_dog_bowl: '狗碗', farm_scarecrow: '稻草人', deco_grass_tuft: '草叢', deco_stump: '樹樁', deco_mushroom: '蘑菇叢', deco_grass_tall: '高草叢', deco_rock_b: '扁平大石', deco_rock_c: '石頭群', deco_bush_b: '矮灌木', decal_pebbles: '地面碎石', decal_dirt: '地面泥土', decal_leaves: '地面落葉',
    waterfall_water: '瀑布水幕', waterfall_rock_left: '瀑布左岩', waterfall_rock_right: '瀑布右岩', waterfall_rock_mid: '瀑布水中岩石', waterfall_splash: '瀑布水花',
    farm_barn: '紅色穀倉', farm_windmill: '木造風車', farm_coop: '雞舍', forest_way_l: '山林入口左側植物群', forest_way_r: '山林入口右側植物群', forest_paw_stone: '腳印指路石', farm_haystack: '乾草堆', farm_hay_bale: '圓形乾草捲', farm_sunflower_row: '向日葵叢', farm_lavender_row: '薰衣草叢', farm_gazebo: '花田涼亭', farm_rose_arch: '玫瑰花拱門', farm_sheep_stand: '綿羊（站）', farm_sheep_graze: '綿羊（吃草）', farm_lamb: '小羊', farm_cow: '乳牛', farm_hen_a: '母雞（站）', farm_hen_b: '母雞（啄食）', farm_chicks: '三隻小雞', farm_duck: '鴨子', farm_water_trough: '飲水槽', farm_milk_cans: '牛奶罐', farm_hay_cart: '乾草推車', farm_beehive: '蜂箱', farm_clothesline: '晒衣繩', farm_picnic_set: '野餐桌椅', farm_firewood: '柴堆', farm_wheelbarrow: '花草手推車', farm_watering_can: '澆水壺', farm_pond_bench: '池邊原木長椅', farm_apple_crates: '蘋果木箱', farm_ladder: '採果梯', farm_dog_tunnel: '小狗隧道', farm_dog_pool: '小狗戲水池', farm_tire_swing: '輪胎鞦韆架', tree_apple_spring: '蘋果樹（春）', tree_apple_summer: '蘋果樹（夏）', tree_apple_autumn: '蘋果樹（秋）', tree_apple_winter: '蘋果樹（冬）', farm_yard_stone: '庭院石地', farm_yard_stone_winter: '庭院石地（冬）',
    farm_tile_dry: '農田土塊（乾）', farm_tile_wet: '農田土塊（濕）',
    fish_trout: '虹鱒（圖示）', fish_eel: '鰻魚（圖示）', item_game: '野味（圖示）', tool_hoe_lv2: '精鋼鋤頭（圖示）', tool_hoe_lv4: '秘銀鋤頭（圖示）'
  };
  VILLAGE_LAYOUT.lots.forEach(l => { SLOTS[l.art] = l.name + '（房屋）'; });
  for (const id in NPCS) SLOTS['stall_' + id] = NPCS[id].name + '的攤位';
  // 村民對話頭像（npc_<id>_avatar）：回傳 data URI 或 null
  const avatar = id => find(d => d.avatars && d.avatars[id]);
  const have = code => used.includes(code) || !!ART_LOADED[activityPart(code)]?.icons?.[code] || !!ART_LOADED.meadow_ranch?.icons?.[code] || !!ART_LOADED.meadow_dishes?.icons?.[code] || !!ART_LOADED.meadow_treasure?.icons?.[code] || (/^shore_/.test(code)&&!!ART_LOADED[shorePart(code)]?.icons?.[code]) || !!ART_LOADED.cave_scenes?.icons?.[code] || !!ART_LOADED.cave_objects?.icons?.[code] || !!ART_LOADED.meadow_garden?.icons?.[code] || !!(M && M.codes.includes(code));
  function todo() {      // 在 console 輸入 Art.todo() 可看到還沒有美術的清單
    return Object.keys(SLOTS).filter(c => !have(c)).map(c => c + ' ' + SLOTS[c]);
  }
  // 道具圖示（如果 art_drop 有放）：回傳 data URI 或 null，給之後背包／商店介面使用
  // 魚類圖鑑、背包、交易及料理都用同一份魚種縮圖，不受森林載入順序影響。
  const icon = code => (/^fish_/.test(code) && ART_LOADED.ui_icons?.icons?.['ui_'+code]) ||
    ART_ICONS.get(code) || null;
  // 加工成品延遲到第一次顯示時載入，斷線或切頁保留文字。
  function product(parent,key,cls='ico'){
    const img=new Image();img.alt='';img.className=cls;
    img.onerror=()=>img.remove();
    const src=icon(key);
    if(src)img.src=src;
    else{
      img.hidden=true;
      pic(key).then(url=>{
        if(!img.isConnected||!url)return img.remove();
        img.src=url;img.hidden=false;
      });
    }
    parent.prepend(img);
  }
  // 餐館專用。先保留圖位或砧板上的名稱，解碼後就地替換，不影響兩種食材的順序。
  async function kitchenCrop(parent,code,boardLabel=''){
    const img=new Image();
    img.alt=boardLabel;
    const slot=boardLabel?document.createTextNode(boardLabel):img;
    if(boardLabel)parent.append(slot);
    else{
      img.className='ico';
      img.style.visibility='hidden';
      parent.prepend(img);
    }
    const src=await pic('kitchen_'+code);
    if(!slot.isConnected)return;
    if(!src)return img.remove();
    img.src=src;
    try{await img.decode()}catch{return img.remove()}
    if(!slot.isConnected)return;
    if(boardLabel)slot.replaceWith(img);
    else img.style.visibility='';
  }
  // 介面用：先找指定圖示，再查通用圖示（HTML 字串，只放設定檔裡的固定文字）
  const ico = (code, emoji) => { const u = code && icon(code) || (EMOJI[emoji] && uriOf(EMOJI[emoji])); return u ? `<img class="ico" src="${u}" alt="">` : (emoji || ''); };
  // ---------- 表情符號換成美術圖 ----------
  // 文字裡的表情符號會自動換成下表的圖；還沒有圖的代號先維持表情符號，GPT 的圖放進 art_drop 重建後會自動換上，不用改程式。
  // 同一個符號在不同地方要用不同圖時，文字寫成 [[代號|表情符號]]，例如 [[fish_carp|🐟]]、[[avatar:mayor|👴]]。
  const EMOJI = {
    '📜': 'icon_ui_quest',
    '👗': 'icon_ui_dress',
    '⚠️': 'icon_ui_warning',
    '✔': 'icon_ui_check',
    '🔁': 'icon_ui_repeat',
    '↩': 'icon_ui_back',
    '▶': 'icon_ui_play',
    '🎁': 'icon_ui_gift',
    '🎂': 'icon_ui_cake',
    '📦': 'icon_ui_parcel',
    '🪓': 'icon_ui_axe',
    '🎯': 'icon_ui_target',
    '🏁': 'icon_ui_finish',
    '🌧️': 'icon_ui_rain',
    '🪨': 'icon_ui_rock',
    '🌼': 'icon_ui_daisy',
    '👒': 'icon_ui_strawhat',
    '🧺': 'icon_ui_basket',
    '🧣': 'icon_ui_scarf',
    '⛄': 'icon_ui_snowman',
    '🌈': 'icon_ui_rainbow',
    '⚡': 'icon_ui_bolt',
    '👓': 'icon_ui_glasses',
    '🥽': 'icon_ui_goggles',
    '🧢': 'icon_ui_cap',
    '👴': 'avatar:mayor',
    '🐕‍🦺': 'avatar:trainer',
    '🐟': 'fish_carp',
    '🍅': 'crop_tomato',
    '🌽': 'crop_corn',
    '🎃': 'crop_pumpkin',
    '🍓': 'crop_strawberry',
    '🌻': 'crop_sunflower',
    '🍠': 'crop_sweetpotato',
    '🥬': 'crop_radish',
    '🫛': 'crop_pea',
    '🍉': 'crop_watermelon',
    '🥕': 'crop_carrot',
    '🫐': 'crop_starberry',
    '🐠': 'fish_trout',
    '🐍': 'fish_eel',
    '🎏': 'fish_koi',
    '🐡': 'ui_fish_firefly',
    '🐉': 'ui_fish_stardragon',
    '🪵': 'icon_wood',
    '🌳': 'wood_rare',
    '🔮': 'ore_legend',
    '🥣': 'ui_farm_dog_bowl',
    '🪑': 'deco_bench',
    '🛖': 'deco_cabin',
    '🏮': 'deco_lamp',
    '🎋': 'forage_bamboo',
    '🍯': 'forage_honey',
    '🍄': 'forage_matsutake',
    '🌰': 'forage_chestnut',
    '💎': 'gem_dustruby',
    '❔': 'ui_fx_curious',
    '💢': 'ui_fx_angry',
    '💫': 'ui_fx_dizzy',
    '❗': 'fx_alert',
    '❌': 'icon_ui_error', '⏰': 'icon_ui_clock',
    '🛠': 'icon_smith',
    '🪙': 'icon_gold', '🏆': 'trophy', '🥇': 'icon_ui_medal', '🎾': 'prop_ball', '🎣': 'rod_1', '🦴': 'treat', '🍖': 'game', '⛏️': 'hoe_1', '⛲': 'deco_fountain',
    '🦋':'garden_wing_sky', '🌷':'garden_flower_0', '⛵':'icon_pier', '🍃':'icon_ambient',
    '🐛': 'fx_bug', '🌱': 'fx_sprout', '💧': 'fx_water', '💦': 'fx_water', '✨': 'fx_sparkle', '💖': 'fx_heart', '💗': 'fx_heart', '💕': 'icon_ui_hearts', '🧸': 'icon_toy', '💤': 'fx_sleep', '❕': 'fx_alert',
    '🧑‍🌾': 'icon_farm', '🌾': 'icon_harvest', '⛰️': 'icon_patrol', '🏘️': 'icon_village', '🏡': 'icon_home', '🏠': 'icon_home', '🌲': 'icon_forest', '🐶': 'icon_dog', '🌙': 'icon_sleep', '🔒': 'icon_lock',
    '🤚': 'icon_pet', '💬': 'icon_chat', '🛒': 'icon_shop', '🔨': 'icon_smith', '⚒️': 'icon_smith', '📖': 'icon_clue',
    '🌸': 'season_spring', '☀️': 'season_summer', '🍁': 'season_autumn', '❄️': 'season_winter',
    '⭐': 'icon_legend', '👑': 'icon_honor', '💪': 'trait_diligent', '👁️': 'trait_keen', '🍀': 'trait_lucky',
    '🆘': 'icon_unstick', '💾': 'icon_save', '📝': 'icon_data', '🗺️': 'icon_map', '🎵': 'icon_music', '🔇': 'icon_music_off', '🔊': 'icon_sfx', '🔈': 'icon_sfx_off', '🖥️': 'icon_quality', '🎒': 'icon_bag', '🐾': 'icon_dex', '⛶': 'icon_full'
  };
  // Match with or without the Unicode emoji presentation selector.
  for(const [key,value] of Object.entries(EMOJI)){
    const plain=key.replaceAll('️','');
    EMOJI[plain]=value;
    EMOJI[plain+'️']=value;
  }
  const RE = new RegExp('\\[\\[([\\w:]+)\\|([^\\]]*)\\]\\]|(' + Object.keys(EMOJI).sort((a, b) => b.length - a.length).join('|') + ')', 'g');
  const uriOf = code => code.startsWith('avatar:') ? avatar(code.slice(7)) : icon(code);
  // 把文字切成 [{ text }|{ code, text }]
  function split(text) {
    const out = []; let i = 0;
    for (const m of text.matchAll(RE)) { if (m.index > i) out.push({ text: text.slice(i, m.index) }); out.push({ code: m[1] || EMOJI[m[3]], text: m[1] ? m[2] : m[3] }); i = m.index + m[0].length; }
    if (i < text.length) out.push({ text: text.slice(i) });
    return out;
  }
  function nodes(text) {
    const f = document.createDocumentFragment();
    split(text).forEach(p => {
      const u = p.code && (uriOf(p.code) || (EMOJI[p.text] && uriOf(EMOJI[p.text])));
      if (u) { const im = document.createElement('img'); im.className = 'ico'; im.src = u; im.alt = ''; f.appendChild(im); } else f.appendChild(document.createTextNode(p.text));
    });
    return f;
  }
  // 設定元素文字並換圖。內容沒變就不重做（HUD 會一直呼叫）；多載入一包美術後會再做一次
  function fill(el, text) {
    const key = artRevision + '|' + text; if (el._art === key && el.firstChild) return el;
    el._art = key; el.replaceChildren(nodes(String(text))); return el;
  }
  // 把已經在頁面上的文字換圖（index.html 裡的按鈕、innerHTML 產生的內容）
  function dress(root) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), L = []; while (w.nextNode()) L.push(w.currentNode);
    L.forEach(n => { if (/^(SCRIPT|STYLE|TEXTAREA)$/.test(n.parentNode.tagName)) return; const p = split(n.data); if (p.some(x => x.code)) n.replaceWith(nodes(n.data)); });
    return root;
  }
  // Cover dynamic labels set by textContent, leaving editable content and save codes intact.
  function watchLabels(){
    const marked=/[\p{Extended_Pictographic}⛶]/u;
    function visit(n){
      if(n.nodeType===3){
        if(marked.test(n.data)&&n.isConnected&&!n.parentElement.closest('script,style,textarea,option,[contenteditable]')&&split(n.data).some(p=>p.code&&uriOf(p.code)))n.replaceWith(nodes(n.data));
      }else if(n.nodeType===1&&n.isConnected&&!/^(IMG|CANVAS|SCRIPT|STYLE|TEXTAREA|OPTION)$/.test(n.tagName)){
        const w=document.createTreeWalker(n,NodeFilter.SHOW_TEXT),list=[];
        while(w.nextNode())if(marked.test(w.currentNode.data))list.push(w.currentNode);
        list.forEach(visit);
      }
    }
    new MutationObserver(records=>{
      for(const r of records)if(r.type==='characterData')visit(r.target);else r.addedNodes.forEach(visit);
    }).observe(document.body,{childList:true,characterData:true,subtree:true});
    document.documentElement.style.setProperty('--care-heart','url("'+icon('fx_heart')+'")');
  }
  // 畫布用（場景標籤、浮動特效）：先解碼好，之後可以直接畫；沒有圖回傳 null
  const imgs = {};
  function img(code) { const m = imgs[code]; return m && m.complete && m.naturalWidth ? m : null; }
  // 開場先解碼會畫進犬隻縮圖與場景的五件配飾，其他圖示交由介面按需解碼。
  const charms = () => Object.keys(ART_LOADED.meadow_garden?.icons || {}).filter(c => /^garden_(wear_|pilot_bell$)/.test(c));
  function readyImgs(more = charms()) { return Promise.all([...new Set(Object.values(EMOJI).concat(more))].map(c => { const u = !imgs[c] && uriOf(c); if (!u) return null; const m = imgs[c] = new Image(); m.src = u; return m.decode().catch(() => null); })); }
  // 餐館成品僅供介面用，第一次開餐館才載入。沿用 script 的共用請求與失敗重試。
  const needDishes = () => script('meadow_dishes').then(() => true, () => false);
  return { title, pic, product, kitchenCrop, needDishes, watchLabels, EMOJI, split, fill, dress, img, readyImgs, preload, apply, need, needSeason, needWinter, have, needDog, needNight, needPoses, needReact, bigIcon, dogReady, used, DOG_MAP, todo, icon, ico, avatar, SLOTS };
})();
