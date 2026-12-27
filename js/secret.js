// 秘境只保存神龕進度與實得物品。離開即結束本次探索。
const Secret = (() => {
  const CHANCE = .05;      // 釣魚、巡山後找到秘境的機率（2026-12-27 使用者指定，原本 1%）
  const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
  async function discover(place, cast, random = Math.random) {
    const s = Game.s, id = s.party[0];
    if (!id || random() >= CHANCE) return;
    const pool = place === 'pool', name = DOG_BY_ID[id].name;
    const follow = await World.scoutDog(() => UI.choose(name + (pool ?
      '聽見石壁後的水聲，鑽進了垂藤！' : '嗅了嗅斷碑，沿著獸徑跑遠了！'),
      [{label:'跟上小狗', value:true}], '放棄'));
    if (!follow) return;
    if (!await Art.need('secret')) return UI.showOverlay('山徑消失了', '無法讀取秘境地圖，請檢查遊戲檔案。');
    const outfit = Outfits.list.find(o => o.place === place);
    const title = TITLE_DEFS.find(t => t.id === place);
    const root = document.createElement('section');
    root.id = 'secret';
    root.innerHTML = '<div class="glade"></div><div class="legend"><strong></strong><small></small><p aria-live="polite"></p><button>原路返回</button></div>';
    const map = root.firstChild, info = root.querySelector('p'), back = root.querySelector('button');
    map.style.backgroundImage = 'url("' + Art.icon('secret_' + place) + '")';
    root.querySelector('strong').textContent = pool ? '神秘水潭' : '未知深山';
    info.textContent = pool ? '碑上最後的刻年已是百餘年前。水下的石階，仍有魚群守候。' : '百年杉根穿過碎裂的犬像。石砌參道早已埋在苔下。';
    let busy = false, casts = 3, left = 7;
    function refresh() {
      root.querySelector('small').textContent = '時間靜止　' + (pool ? '免費釣魚 ' + casts + '/3' : '剩餘採集 ' + left + '/7') +
        '　' + (pool ? '傳說魚 ' : '星莓 ') + s.shrines[place] + '/' + outfit.need;
    }
    async function offer() {
      const remaining = outfit.need - s.shrines[place];
      const reward = '稱號「' + title.name + '」與「' + outfit.name + '」';
      if (!remaining) return ShrineStories.read(place);
      const keys = pool ? FISH.filter(f => f.rarity === 3).map(f => 'fish_' + f.id) : ['crop_starberry'];
      const choices = [];
      for (const key of keys) {
        const count = Game.count(key), max = Math.min(remaining, count);
        if (!max) continue;
        for (const n of new Set([1, max])) choices.push({
          label:'供奉 ' + Village.itemInfo(key).name + ' ×' + n + '（持有 ' + count + '）', value:{key,n}
        });
      }
      const prompt = title.hint + '（還差 ' + remaining + '）';
      if (!choices.length) return UI.showOverlay(prompt, '背包裡沒有可供奉的物品。可分次供奉，圓滿後獲得' + reward);
      const payment = await UI.choose(prompt, choices, '稍後再來');
      if (!payment) return;
      const {key,n} = payment;
      const result = await Game.commit(state => {
        const old = state.shrines[place], count = state.inventory[key] || 0;
        if (state !== s || count < n || old+n > outfit.need) return;
        state.inventory[key] = count-n;
        state.shrines[place] += n;
        return () => { state.inventory[key] = count; state.shrines[place] = old; };
      });
      if (result !== 'ok') { info.textContent = '供奉未保存，物品已保留。'; return; }
      refresh();
      info.textContent = '神龕泛出微光。已供奉 ' + s.shrines[place] + '/' + outfit.need;
      if (title.have(s)) {
        Sound.play('fanfare');
        await UI.showOverlay('神龕的回禮', '獲得' + reward + '，可到稱號頁與衣櫃換上。故事可在圖鑑的稱號頁重讀。', '翻開故事');
        await ShrineStories.read(place);
        Divine.appear(place,map,move,info);
      }
    }
    function actor(sheet, width) {
      const c = document.createElement('canvas');
      c.width = c.height = 256;
      c.style.width = width + '%';
      map.append(c);
      return (x,y,frame=0) => {
        c.style.left = x + '%'; c.style.top = y + '%';
        const g = c.getContext('2d'), src = sheet.source, w = src.width/sheet.frames;
        g.clearRect(0,0,256,256);
        g.drawImage(src, (frame % sheet.frames)*w,0,w,src.height,0,0,256,256);
      };
    }
    const hero = actor(Assets.get('outfit_' + Outfits.current(s).id) || Assets.get('hero'),19);
    const dog = actor(Assets.get(Assets.dogSheetName(id,Dogs.isShiny(Dogs.owned(s,id)))),14);
    hero(37,85); dog(52,84);
    async function move(x,y,action) {
      if (busy) return;
      busy = back.disabled = true;
      try {
        hero(x,y,1); dog(x>65 ? x-12 : x+12,y+3,1);
        await wait(420);
        hero(x,y); dog(x>65 ? x-12 : x+12,y+3);
        if (action) await action();
      } finally { hero(x,y); busy = back.disabled = false; refresh(); }
    }
    map.onclick = e => {
      if (e.target !== map) return;
      const rect = map.getBoundingClientRect();
      move(Math.max(16, Math.min(84,100*(e.clientX-rect.left)/rect.width)),
        Math.max(pool ? 58 : 43, Math.min(84,100*(e.clientY-rect.top)/rect.height)));
    };
    function spot(x,y,label,action,tx=x,ty=y+10) {
      const b = document.createElement('button');
      b.style.left = x+'%'; b.style.top = y+'%';
      Art.fill(b,label);
      b.onclick = () => move(tx,ty,()=>action(b,tx,ty));
      map.append(b);
    }
    if (pool) {
      spot(80,46,'魚神龕',offer,70,55);
      spot(30,42,'垂釣',async (b,x,y) => {
        if (!casts) return;
        casts--; refresh(); hero(x,y,3);
        info.textContent = '水面泛起漣漪…準備拉竿！';
        if (!casts) b.remove();
        info.textContent = await cast(true);
      },33,61);
    } else {
      spot(75,25,'破碎犬神龕',offer,48,48);
      for (const [x,y,type] of [[25,54],[50,67],[75,54],[16,73,'wood'],[37,42,'ore'],[63,42,'wood'],[84,73,'ore']]) {
        const key = type ? type + (Math.random()<.2 ? '_legend' : '_rare') : 'seed_starberry';
        spot(x,y,type ? '[['+key+'|'+MATERIALS[key].icon+']]' : '挖掘',async (b,x,y) => {
          if (!type) { hero(x,y,2); await wait(380); }
          const result = await Game.commit(state => {
            const old = state.inventory[key];
            state.inventory[key] = (old || 0)+1;
            return () => { if (old == null) delete state.inventory[key]; else state.inventory[key] = old; };
          });
          if (result !== 'ok') { info.textContent = '無法保存，請再試一次。'; return; }
          b.remove(); left--; Sound.play('sparkle');
          info.textContent = (type ? '撿到' : '挖到') + Village.itemInfo(key).name + ' ×1';
        });
      }
    }
    refresh();
    Divine.appear(place,map,move,info);
    document.body.append(root);
    try {
      await new Promise(resolve => {
        back.onclick = async () => {
          if (busy) return;
          busy = true;
          if ((pool ? casts : left) && !await UI.choose('離開後，本次剩餘機會將消失。',[{label:'原路返回',value:true}],'繼續探索')) { busy=false; return; }
          resolve();
        };
      });
    } finally { root.remove(); }
  }
  return {discover, CHANCE};
})();
